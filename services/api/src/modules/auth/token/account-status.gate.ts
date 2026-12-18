import { Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { RedisService } from '../../../redis/redis.service';

// The account states whose holders must not keep using an access token that is still within its lifetime. A suspension
// and a deletion request both revoke the person's sessions when they are made; this is the second line, for a token
// that got past that (for example while Redis could not be read, or issued in the same second as the revocation).
export const ACCOUNT_STATUSES_BLOCKED_FROM_API: ReadonlySet<string> = new Set(['suspended', 'pending_deletion']);

// How long one status read is reused. A suspension or deletion request is therefore honoured within this long even if
// nothing else stops the token; keep it at 30 seconds or less.
export const ACCOUNT_STATUS_CACHE_SECONDS = 30;

const statusKey = (userId: string) => `auth:account-status:${userId}`;
// What is cached for an id with no row, so a missing account is also read once per window. It is not a blocked state.
const MISSING = 'missing';

const REPORT_INTERVAL_MS = 60 * 1000;

// Reads the account status behind an access token: Redis first (a short cache), the database when Redis has nothing or
// cannot be read. Redis being down must not lock anyone out, so a Redis failure only means one database read per
// request until it is back. A database failure propagates (the request would fail on its own queries anyway).
@Injectable()
export class AccountStatusGate {
  private readonly logger = new Logger(AccountStatusGate.name);
  private lastReportedAt = 0;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(RedisService) private readonly redis: Pick<RedisService, 'get' | 'set' | 'del'>,
  ) {}

  /** True when this user's account is in a state that may not use the API. An unknown user is not blocked here. */
  async isBlocked(userId: string): Promise<boolean> {
    let status: string | null = null;
    try {
      status = await this.redis.get(statusKey(userId));
    } catch (err) {
      this.reportRedisProblem(err);
    }

    if (status === null) {
      const row = await this.prisma.user.findUnique({ where: { id: userId }, select: { accountStatus: true } });
      status = row?.accountStatus ?? MISSING;
      try {
        await this.redis.set(statusKey(userId), status, 'EX', ACCOUNT_STATUS_CACHE_SECONDS);
      } catch (err) {
        this.reportRedisProblem(err);
      }
    }

    return ACCOUNT_STATUSES_BLOCKED_FROM_API.has(status);
  }

  /**
   * Drops the cached status so the next request reads the database. Called when sessions are issued (a person who has
   * just signed in must never be refused on a status read from before they were reinstated) and when sessions are
   * revoked (a status change is picked up at once). Never throws.
   */
  async forget(userId: string): Promise<void> {
    try {
      await this.redis.del(statusKey(userId));
    } catch (err) {
      this.reportRedisProblem(err);
    }
  }

  // At most one line a minute, so a Redis outage does not write one per request. Never throws.
  private reportRedisProblem(err: unknown): void {
    const now = Date.now();
    if (now - this.lastReportedAt < REPORT_INTERVAL_MS) return;
    this.lastReportedAt = now;
    this.logger.warn(
      `Could not use the account-status cache; reading the database instead: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}
