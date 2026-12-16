import { Inject, Injectable } from '@nestjs/common';
import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'crypto';
import { RedisService } from '../../../redis/redis.service';
import { InvalidResetTokenError } from './reset-token.errors';

// Same precedent B1 set in token/refresh-token.store.ts: Section 5.7 does
// not name a durable table for this token type at all (it only discusses
// RefreshToken storage), and no PasswordResetToken (or equivalent) model
// exists in prisma/schema.prisma. Rather than add a migration unilaterally
// in this PR, this follows B1's Redis precedent — same store, same
// swap-later note. See services/api/src/modules/auth/README.md for the
// Decision Log candidate this and B1's refresh-token store both raise.
//
// Narrow interface (rather than depending on ioredis's full client type)
// so unit tests can substitute a plain in-memory fake.
export interface ResetTokenRedisClient {
  set(key: string, value: string, mode: 'PX', ttlMs: number): Promise<unknown>;
  get(key: string): Promise<string | null>;
  // GETDEL (Redis 6.2+): read and delete in ONE step. The only way a token is consumed.
  getdel(key: string): Promise<string | null>;
  del(...keys: string[]): Promise<number>;
  // The per-account list of live links is a sorted set (member = token id, score = issue time in ms).
  zadd(key: string, score: number, member: string): Promise<unknown>;
  zcard(key: string): Promise<number>;
  zrange(key: string, start: number, stop: number): Promise<string[]>;
  zrem(key: string, ...members: string[]): Promise<number>;
  // Removes and returns the lowest-scored (oldest) member as [member, score]; [] when empty.
  zpopmin(key: string): Promise<string[]>;
  zremrangebyscore(key: string, min: number | string, max: number | string): Promise<number>;
  pexpire(key: string, ttlMs: number): Promise<number>;
}

interface StoredResetToken {
  userId: string;
  secretHash: string;
  // Set only on a lockout recovery link (see issueLockoutLink): using it also clears the sign-in lock.
  lockout?: true;
}

export interface IssuedResetToken {
  token: string;
  expiresAt: Date;
}

export interface ConsumedResetToken {
  userId: string;
  // true when the link was the one emailed when the account locked (a lockout recovery link).
  lockout: boolean;
}

// Which lock a lockout recovery link belongs to (see LoginLockoutNotifier): the account-and-IP pair lock, or the
// account-wide ceiling lock. One live link of each kind per account.
export type LockoutLinkKind = 'pair' | 'ceiling';

// W1-D (M2): an account may hold up to this many live "forgot password" links at once; a fourth drops the oldest.
export const MAX_LIVE_RESET_LINKS = 3;

// The default namespace is the User password reset's. TRN-4O1's staff reset subclasses this store with its OWN namespace
// (admin-staff-roles/admin-reset-token.store.ts), so a user token can never open a staff reset or the other way round.
export const USER_RESET_NAMESPACE = 'auth:password-reset';

// The secret half of a link is stored only as a salted scrypt hash (`scrypt$<salt hex>$<hash hex>`), never as the
// secret and never as a plain fast hash. The secret is 256 bits of randomness, so this is not about guessing; it keeps
// the stored value a password-grade hash, so a copy of Redis is of no use for checking a guessed link. The cost is paid
// only after the link's id has been found in Redis, and ids are random, so an anonymous caller cannot make the server
// do this work. A record written before this change (a plain SHA-256 hex string) no longer matches: a link emailed
// before the deploy simply stops working (they live an hour at most) and the owner asks for a new one.
const SCRYPT_KEY_BYTES = 32;
const SCRYPT_SALT_BYTES = 16;
const SCRYPT_PREFIX = 'scrypt$';

function scryptKey(secret: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(secret, salt, SCRYPT_KEY_BYTES, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

async function hashSecret(secret: string): Promise<string> {
  const salt = randomBytes(SCRYPT_SALT_BYTES);
  const key = await scryptKey(secret, salt);
  return `${SCRYPT_PREFIX}${salt.toString('hex')}$${key.toString('hex')}`;
}

async function secretMatchesHash(secret: string, stored: string): Promise<boolean> {
  if (!stored.startsWith(SCRYPT_PREFIX)) return false;
  const [saltHex, keyHex] = stored.slice(SCRYPT_PREFIX.length).split('$');
  if (!saltHex || !keyHex) return false;
  const expected = Buffer.from(keyHex, 'hex');
  if (expected.length !== SCRYPT_KEY_BYTES) return false;
  const candidate = await scryptKey(secret, Buffer.from(saltHex, 'hex'));
  return timingSafeEqual(candidate, expected);
}

function parseRawToken(rawToken: string): { id: string; secret: string } | null {
  const separatorIndex = rawToken.indexOf('.');
  if (separatorIndex <= 0 || separatorIndex === rawToken.length - 1) return null;
  return {
    id: rawToken.slice(0, separatorIndex),
    secret: rawToken.slice(separatorIndex + 1),
  };
}

@Injectable()
export class ResetTokenStore {
  constructor(@Inject(RedisService) private readonly redis: ResetTokenRedisClient) {}

  protected get namespace(): string {
    return USER_RESET_NAMESPACE;
  }

  // How many live links one owner may hold. A user may hold three (W1-D, M2); the staff reset (TRN-4O1) keeps its
  // own rule, one outstanding token, a new one replacing the old.
  protected get maxLiveLinks(): number {
    return MAX_LIVE_RESET_LINKS;
  }

  private tokenKey(id: string): string {
    return `${this.namespace}:token:${id}`;
  }

  // The owner's live links (sorted set). A NEW key name on purpose: the earlier single-id string key
  // (`...:user:<id>`) is left to expire on its own (60 minutes at most) rather than meeting a different type.
  private linksKey(userId: string): string {
    return `${this.namespace}:links:${userId}`;
  }

  private lockoutKey(userId: string, kind: LockoutLinkKind): string {
    return `${this.namespace}:lockout:${kind}:${userId}`;
  }

  // Withdraws EVERY token outstanding for this owner (nothing happens when there is none). Used when the email
  // carrying a token could not be sent, so no usable link is left behind (the staff reset, which holds one at most).
  async revokeFor(userId: string): Promise<void> {
    const ids = await this.redis.zrange(this.linksKey(userId), 0, -1);
    if (ids.length > 0) await this.redis.del(...ids.map((id) => this.tokenKey(id)));
    await this.redis.del(this.linksKey(userId));
    for (const kind of ['pair', 'ceiling'] as const) await this.revokeLockoutLink(userId, kind);
  }

  // Withdraws the lockout recovery link of one kind, if one is live.
  async revokeLockoutLink(userId: string, kind: LockoutLinkKind): Promise<void> {
    const id = await this.redis.get(this.lockoutKey(userId, kind));
    if (id) await this.redis.del(this.tokenKey(id));
    await this.redis.del(this.lockoutKey(userId, kind));
  }

  private async mint(userId: string, extra: Partial<StoredResetToken> = {}) {
    const id = randomUUID();
    const secret = randomBytes(32).toString('base64url');
    const record: StoredResetToken = { userId, secretHash: await hashSecret(secret), ...extra };
    return { id, secret, record };
  }

  // Issues a new single-use reset token for a user. W1-D (M2): it no longer invalidates the earlier unused links. The
  // owner may hold up to `maxLiveLinks` (three) at once, so an anonymous "forgot password" request cannot kill the
  // link already sitting in the owner's inbox; on one too many the OLDEST is dropped. Every link is still single use,
  // expires on its own TTL, and is never replaced by a request for the lockout recovery link (a separate slot).
  async issue(userId: string, ttlMinutes: number): Promise<IssuedResetToken> {
    const { id, secret, record } = await this.mint(userId);
    const ttlMs = ttlMinutes * 60 * 1000;
    const now = Date.now();

    await this.redis.set(this.tokenKey(id), JSON.stringify(record), 'PX', ttlMs);
    const key = this.linksKey(userId);
    // Entries older than the TTL belong to links that have expired by themselves: they must not take a slot.
    await this.redis.zremrangebyscore(key, '-inf', now - ttlMs);
    await this.redis.zadd(key, now, id);
    await this.redis.pexpire(key, Math.max(ttlMs, 1));
    await this.dropOldestBeyondLimit(key);

    return { token: `${id}.${secret}`, expiresAt: new Date(now + ttlMs) };
  }

  // Pops the oldest members while there are more than the limit, withdrawing each one's token. Safe under parallel
  // issues: each pop removes exactly one member, so the set only ever shrinks towards the limit.
  private async dropOldestBeyondLimit(key: string): Promise<void> {
    for (;;) {
      if ((await this.redis.zcard(key)) <= this.maxLiveLinks) return;
      const popped = await this.redis.zpopmin(key);
      if (popped.length === 0) return;
      await this.redis.del(this.tokenKey(popped[0]));
    }
  }

  // The password reset link emailed when an account locks (W1-D, M1). Kept OUT of the three-link pool, so a
  // forgot-password request can neither take its slot nor push it out, and it does not count against the
  // forgot-password request cap (it is not requested through that route at all). At most one per kind is live: the
  // caller issues one per lock (LoginLockoutNotifier claims it first); a repeat call replaces that kind's link.
  // Using it clears the sign-in lock (PasswordResetService.resetPassword).
  async issueLockoutLink(userId: string, kind: LockoutLinkKind, ttlSeconds: number): Promise<IssuedResetToken> {
    await this.revokeLockoutLink(userId, kind);
    const { id, secret, record } = await this.mint(userId, { lockout: true });
    const ttlMs = ttlSeconds * 1000;
    await this.redis.set(this.tokenKey(id), JSON.stringify(record), 'PX', ttlMs);
    await this.redis.set(this.lockoutKey(userId, kind), id, 'PX', ttlMs);
    return { token: `${id}.${secret}`, expiresAt: new Date(Date.now() + ttlMs) };
  }

  // Validates a raw token (exists, unexpired, matches its secret hash)
  // and, if valid, atomically retires it — the single-use half of
  // "single-use, time-limited reset token."
  //
  // W1-D: the secret is checked first (constant-time) and a wrong secret retires nothing; the retire itself is ONE
  // atomic GETDEL, so of two parallel uses of one link exactly one succeeds. A successful use also withdraws the
  // owner's OTHER live links (the password has just been set; an older emailed link must not set it again).
  async verifyAndConsume(rawToken: string): Promise<ConsumedResetToken> {
    const parsed = parseRawToken(rawToken);
    if (!parsed) throw new InvalidResetTokenError('Malformed reset token');
    const { id, secret } = parsed;

    const raw = await this.redis.get(this.tokenKey(id));
    if (!raw) throw new InvalidResetTokenError();

    const record = JSON.parse(raw) as StoredResetToken;
    if (!(await secretMatchesHash(secret, record.secretHash))) {
      throw new InvalidResetTokenError('Reset token secret mismatch');
    }

    // The winner of a parallel use gets the record back; every other caller gets null.
    const taken = await this.redis.getdel(this.tokenKey(id));
    if (taken === null) throw new InvalidResetTokenError();

    await this.revokeFor(record.userId);

    return { userId: record.userId, lockout: record.lockout === true };
  }
}
