import { Inject, Injectable } from '@nestjs/common';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'crypto';
import { RedisService } from '../../../redis/redis.service';
import { REFRESH_TOKEN_REUSE_DETECTION_WINDOW_MS } from './token.constants';
import { InvalidRefreshTokenError, RefreshTokenReuseDetectedError } from './token.errors';

// Build Plan Section 5.7 flags that refresh-token revocability needs "a
// RefreshToken table or Redis set, not a stateless-only design." No
// RefreshToken (or equivalent) model exists in prisma/schema.prisma today
// — adding one is a Section 3 schema change, which is explicitly not this
// infra PR's call to make unilaterally (see the report accompanying this
// PR). Redis is already an approved, provisioned part of the stack
// (Section 5, docker-compose.yml), so this store uses it for now. If a
// durable RefreshToken table is added later, this is the one place that
// swap needs to happen.
//
// Narrow interface (rather than depending on ioredis's full client type)
// so unit tests can substitute an in-memory fake without needing a real
// Redis instance.
export interface RefreshTokenRedisClient {
  set(key: string, value: string, mode: 'PX', ttlMs: number): Promise<unknown>;
  get(key: string): Promise<string | null>;
  // GETDEL (Redis 6.2+): read and delete in ONE step. The only way a token is consumed, so of N parallel uses exactly
  // one gets the record back.
  getdel(key: string): Promise<string | null>;
  del(...keys: string[]): Promise<number>;
  sadd(key: string, member: string): Promise<number>;
  smembers(key: string): Promise<string[]>;
  expire(key: string, seconds: number): Promise<number>;
}

interface StoredRefreshToken {
  userId: string;
  role: string;
  familyId: string;
  secretHash: string;
  // B-245: "Stay signed in" -- carried across rotation so a rotated cookie keeps the
  // same lifetime kind (persistent vs session). Absent on older records = false.
  persistent?: boolean;
}

export interface IssuedRefreshToken {
  token: string;
  expiresAt: Date;
  familyId: string;
}

export interface ConsumedRefreshToken {
  userId: string;
  role: string;
  familyId: string;
  persistent: boolean;
}

const tokenKey = (id: string) => `auth:refresh:token:${id}`;
const usedTombstoneKey = (id: string) => `auth:refresh:used:${id}`;
const familyKey = (familyId: string) => `auth:refresh:family:${familyId}`;
// Set when a sign-in is signed out, so a rotation still in flight cannot add a token to it (see issue()).
const endedFamilyKey = (familyId: string) => `auth:refresh:ended-family:${familyId}`;
const userSessionsKey = (userId: string) => `auth:refresh:user:${userId}`;
// B-305: per-user "sessions revoked at" marker (whole seconds). See session-revocation.ts.
const userRevokedAtKey = (userId: string) => `auth:revoked-at:user:${userId}`;

function hashSecret(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}

function secretMatchesHash(secret: string, storedHashHex: string): boolean {
  const candidate = Buffer.from(hashSecret(secret), 'hex');
  const stored = Buffer.from(storedHashHex, 'hex');
  if (candidate.length !== stored.length) return false;
  return timingSafeEqual(candidate, stored);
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
export class RefreshTokenStore {
  constructor(@Inject(RedisService) private readonly redis: RefreshTokenRedisClient) {}

  // Issues a new refresh token. Pass an existing familyId when rotating
  // (see TokenService.rotateRefreshToken) so reuse detection can revoke
  // every token descended from the same original login.
  async issue(
    userId: string,
    role: string,
    ttlSeconds: number,
    familyId?: string,
    persistent = false,
  ): Promise<IssuedRefreshToken> {
    const id = randomUUID();
    const secret = randomBytes(32).toString('base64url');
    const resolvedFamilyId = familyId ?? randomUUID();
    const record: StoredRefreshToken = {
      userId,
      role,
      familyId: resolvedFamilyId,
      secretHash: hashSecret(secret),
      ...(persistent ? { persistent: true } : {}),
    };
    const ttlMs = ttlSeconds * 1000;

    await this.redis.set(tokenKey(id), JSON.stringify(record), 'PX', ttlMs);
    await this.redis.sadd(familyKey(resolvedFamilyId), id);
    await this.redis.expire(familyKey(resolvedFamilyId), ttlSeconds);
    await this.redis.sadd(userSessionsKey(userId), id);
    await this.redis.expire(userSessionsKey(userId), ttlSeconds);
    // A rotation that overlapped a sign-out gets a token that is already dead.
    if (familyId && (await this.redis.get(endedFamilyKey(familyId)))) await this.redis.del(tokenKey(id));

    return {
      token: `${id}.${secret}`,
      expiresAt: new Date(Date.now() + ttlMs),
      familyId: resolvedFamilyId,
    };
  }

  // Validates a refresh token and, if valid, atomically retires it (the
  // "rotating" half of "rotating refresh token"). The caller is
  // responsible for issuing the replacement in the same family. Reusing an
  // already-consumed token — a signal the token was stolen and both the
  // legitimate client and an attacker are now racing to use it — revokes
  // the whole family rather than just failing this one call.
  //
  // W1-D: (1) the SECRET is checked before anything is changed or revoked, for a live token and for a consumed one
  // alike (the id alone is not a credential, so knowing an id must not be enough to revoke a family). The compare is
  // constant-time (timingSafeEqual over the two digests). (2) The retire is ONE atomic GETDEL, so of two parallel
  // uses exactly one gets the record back. The tombstone is written BEFORE that GETDEL: whichever request loses it
  // finds the tombstone (its own write, or the winner's) and is treated as reuse, exactly as a later replay is.
  async verifyAndConsume(rawToken: string): Promise<ConsumedRefreshToken> {
    const parsed = parseRawToken(rawToken);
    if (!parsed) throw new InvalidRefreshTokenError('Malformed refresh token');
    const { id, secret } = parsed;

    const raw = await this.redis.get(tokenKey(id));
    if (!raw) {
      const tombstone = await this.redis.get(usedTombstoneKey(id));
      if (tombstone) {
        const used = JSON.parse(tombstone) as StoredRefreshToken;
        if (!secretMatchesHash(secret, used.secretHash)) {
          throw new InvalidRefreshTokenError('Refresh token secret mismatch');
        }
        await this.revokeFamily(used.familyId);
        throw new RefreshTokenReuseDetectedError();
      }
      throw new InvalidRefreshTokenError();
    }

    const record = JSON.parse(raw) as StoredRefreshToken;
    if (!secretMatchesHash(secret, record.secretHash)) {
      throw new InvalidRefreshTokenError('Refresh token secret mismatch');
    }

    await this.redis.set(usedTombstoneKey(id), raw, 'PX', REFRESH_TOKEN_REUSE_DETECTION_WINDOW_MS);
    const taken = await this.redis.getdel(tokenKey(id));
    if (taken === null) {
      // Another request consumed it between our read and our delete: same as a replay.
      await this.revokeFamily(record.familyId);
      throw new RefreshTokenReuseDetectedError();
    }

    return {
      userId: record.userId,
      role: record.role,
      familyId: record.familyId,
      persistent: record.persistent === true,
    };
  }

  // B-310 (Decision Log #500 follow-up): READ-ONLY look at a refresh token's "Stay signed in" flag. It consumes and
  // rotates nothing and writes nothing, so it is safe to call before a revocation that is about to delete the record.
  // Returns false (never throws for a bad token) when the token is malformed, unknown, its secret does not match, or
  // the record belongs to a different user: the caller then simply does not preserve a persistent session.
  async peekPersistent(rawToken: string, userId: string): Promise<boolean> {
    const parsed = parseRawToken(rawToken);
    if (!parsed) return false;
    const raw = await this.redis.get(tokenKey(parsed.id));
    if (!raw) return false;
    const record = JSON.parse(raw) as StoredRefreshToken;
    if (record.userId !== userId) return false;
    if (!secretMatchesHash(parsed.secret, record.secretHash)) return false;
    return record.persistent === true;
  }

  // Single-session logout: ends the whole sign-in the token belongs to, that is every token rotated from the same
  // login. The token may already have been rotated away (its tombstone still names the sign-in). The secret is
  // checked first, as in verifyAndConsume. Other sign-ins of the same account are not touched.
  async revokeToken(rawToken: string): Promise<void> {
    const parsed = parseRawToken(rawToken);
    if (!parsed) return;
    // Live record first: a rotation writes the tombstone BEFORE it removes the live record.
    const raw = (await this.redis.get(tokenKey(parsed.id))) ?? (await this.redis.get(usedTombstoneKey(parsed.id)));
    if (!raw) return;
    const record = JSON.parse(raw) as StoredRefreshToken;
    if (!secretMatchesHash(parsed.secret, record.secretHash)) return;
    // Marker BEFORE the family is read, so a token issued at the same moment is caught by one side or the other.
    await this.redis.set(endedFamilyKey(record.familyId), '1', 'PX', REFRESH_TOKEN_REUSE_DETECTION_WINDOW_MS);
    await this.revokeFamily(record.familyId);
  }

  // Revokes every token descended from one login (used on detected reuse,
  // and available for "log out this device chain" style flows later).
  async revokeFamily(familyId: string): Promise<void> {
    const ids = await this.redis.smembers(familyKey(familyId));
    if (ids.length > 0) {
      await this.redis.del(...ids.map(tokenKey));
    }
    await this.redis.del(familyKey(familyId));
  }

  // Logout-everywhere / admin-triggered revocation (e.g. a moderator
  // suspending an account per Build Plan Section 8.4) — kills every active
  // refresh token for a user regardless of family.
  async revokeAllForUser(userId: string): Promise<void> {
    const ids = await this.redis.smembers(userSessionsKey(userId));
    if (ids.length > 0) {
      await this.redis.del(...ids.map(tokenKey));
    }
    await this.redis.del(userSessionsKey(userId));
  }

  // B-305: records that every session of this user was revoked at `atSeconds`; access tokens issued before it
  // are refused by the guards. Expires on its own once no older access token can still be valid.
  async markSessionsRevoked(userId: string, atSeconds: number, ttlMs: number): Promise<void> {
    await this.redis.set(userRevokedAtKey(userId), String(atSeconds), 'PX', ttlMs);
  }

  // Raw marker value (whole seconds as a string) or null. Throws if Redis does; the caller decides what that means.
  async getSessionsRevokedAt(userId: string): Promise<string | null> {
    return this.redis.get(userRevokedAtKey(userId));
  }
}
