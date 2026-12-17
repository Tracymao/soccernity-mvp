import { HttpException, HttpStatus, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import { randomUUID } from 'crypto';
import { RedisService } from '../../redis/redis.service';
import {
  FOLLOW_PACING_DAY_MS,
  FOLLOW_PACING_HOUR_MS,
  FOLLOW_TOO_QUICKLY_MESSAGE,
  FollowLimits,
  followLimitsFor,
} from './follow-pacing.constants';

// Over a limit: 429 with the same words for every target, plus how long to wait (the interceptor sets Retry-After).
export class FollowPacingExceeded extends HttpException {
  constructor(readonly retryAfterSeconds: number) {
    super({ statusCode: HttpStatus.TOO_MANY_REQUESTS, message: FOLLOW_TOO_QUICKLY_MESSAGE }, HttpStatus.TOO_MANY_REQUESTS);
  }
}

// What reserve() hands back so the follow can give the slot back if it does not complete.
export interface FollowPacingTicket {
  userId: string;
  member: string;
}

// Note on the word "eval" below: this is the Redis EVAL command (ioredis `redis.eval`), not JavaScript's eval(). The
// script is a constant in this file; the user id, the times and the limits travel as KEYS/ARGV values, which Redis
// treats as data (the same way guardian-link-budget.service.ts runs its scripts).
//
// Two sorted sets per account (one for the rolling 24 hours, one for the rolling 60 minutes), each member a follow
// that was created, scored by the time. Old members are dropped on every call, so the count is always the number in
// the window. One script does the read and the write so two requests cannot both slip under a limit.
// KEYS: day set, hour set. ARGV: now ms, per-day limit, per-hour limit, 1 to record a follow (0 = read only), member.
// Returns [0, 0] under both limits, [1, ms] at the day limit, [2, ms] at the hour limit; ms = how long until the
// oldest counted follow leaves that window.
const CHECK_AND_RESERVE = `
local now = tonumber(ARGV[1])
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now - ${FOLLOW_PACING_DAY_MS})
redis.call('ZREMRANGEBYSCORE', KEYS[2], '-inf', now - ${FOLLOW_PACING_HOUR_MS})
if redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[2]) then
  local oldest = redis.call('ZRANGE', KEYS[1], 0, 0, 'WITHSCORES')
  return {1, math.max(1000, tonumber(oldest[2]) + ${FOLLOW_PACING_DAY_MS} - now)}
end
if redis.call('ZCARD', KEYS[2]) >= tonumber(ARGV[3]) then
  local oldest = redis.call('ZRANGE', KEYS[2], 0, 0, 'WITHSCORES')
  return {2, math.max(1000, tonumber(oldest[2]) + ${FOLLOW_PACING_HOUR_MS} - now)}
end
if ARGV[4] == '1' then
  redis.call('ZADD', KEYS[1], now, ARGV[5])
  redis.call('ZADD', KEYS[2], now, ARGV[5])
  redis.call('PEXPIRE', KEYS[1], ${FOLLOW_PACING_DAY_MS})
  redis.call('PEXPIRE', KEYS[2], ${FOLLOW_PACING_HOUR_MS})
end
return {0, 0}
`;

const RELEASE = `
redis.call('ZREM', KEYS[1], ARGV[1])
redis.call('ZREM', KEYS[2], ARGV[1])
return 1
`;

// Narrow Redis subset so a unit test can substitute a fake.
export interface FollowPacingRedis {
  eval(script: string, numKeys: number, ...args: Array<string | number>): Promise<unknown>;
}

const dayKey = (userId: string) => `follow-pacing:day:${userId}`;
const hourKey = (userId: string) => `follow-pacing:hour:${userId}`;

// Paces how many follows an account creates, by the account's age (follow-pacing.constants.ts).
//   assertUnderLimits  read the two counters; at or over either, 429. Runs BEFORE the target is looked at, so the
//                      answer cannot depend on who the target is.
//   reserve            at the moment a follow or a request is actually created: take a slot atomically; if another
//                      request took the last one first, the same 429.
//   release            give the slot back when the create did not finish.
// Redis unreachable: a generic 503 and a Sentry report. Nothing is created.
@Injectable()
export class FollowPacingService {
  private readonly logger = new Logger(FollowPacingService.name);

  constructor(private readonly redis: RedisService) {}

  async assertUnderLimits(userId: string, accountCreatedAt: Date, now: Date = new Date()): Promise<void> {
    await this.run(userId, accountCreatedAt, now, false, 'unused');
  }

  async reserve(userId: string, accountCreatedAt: Date, now: Date = new Date()): Promise<FollowPacingTicket> {
    const member = `${now.getTime()}:${randomUUID()}`;
    await this.run(userId, accountCreatedAt, now, true, member);
    return { userId, member };
  }

  async release(ticket: FollowPacingTicket): Promise<void> {
    try {
      await (this.redis as unknown as FollowPacingRedis).eval(
        RELEASE,
        2,
        dayKey(ticket.userId),
        hourKey(ticket.userId),
        ticket.member,
      );
    } catch (err) {
      this.reportFailure('release', err);
    }
  }

  private async run(userId: string, createdAt: Date, now: Date, record: boolean, member: string): Promise<void> {
    const limits = followLimitsFor(createdAt, now);
    let reply: unknown;
    try {
      reply = await (this.redis as unknown as FollowPacingRedis).eval(
        CHECK_AND_RESERVE,
        2,
        dayKey(userId),
        hourKey(userId),
        now.getTime(),
        limits.perDay,
        limits.perHour,
        record ? '1' : '0',
        member,
      );
    } catch (err) {
      this.reportFailure(record ? 'reserve' : 'check', err);
      throw new ServiceUnavailableException();
    }
    const [code, waitMs] = Array.isArray(reply) ? (reply as number[]) : [0, 0];
    if (Number(code) === 0) return;
    this.logLimitHit(limits, Number(code) === 1 ? 'day' : 'hour');
    throw new FollowPacingExceeded(Math.max(1, Math.ceil(Number(waitMs) / 1000)));
  }

  // One structured line, no personal data: which tier and which limit.
  private logLimitHit(limits: FollowLimits, limit: 'day' | 'hour'): void {
    this.logger.warn(JSON.stringify({ event: 'follow_pacing_limit_hit', tier: limits.tier, limit }));
  }

  private reportFailure(step: string, err: unknown): void {
    // No user id in the message.
    this.logger.error(`Follow pacing ${step} failed: ${(err as Error)?.message ?? String(err)}`);
    Sentry.captureException(err, { tags: { follow_pacing: step } });
  }
}
