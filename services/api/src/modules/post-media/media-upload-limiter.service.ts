import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import { RedisService } from '../../redis/redis.service';

// Per-account limits on the upload flow, kept in Redis so that they do not depend on what happens to the database
// row afterwards (a discarded or removed upload used to take its own count with it).
//
//   reserveAttempt   an upload LINK was asked for: counts the attempt, whatever becomes of the upload. Rolling window.
//   releaseAttempt   gives that slot back only when no link could be issued at all (the store was unavailable).
//   reserveConfirm   a confirm is about to run: at most N at the same time per account (each slot is leased, so a
//                    process that dies cannot hold one for longer than the lease).
//   releaseConfirm   the confirm finished, whatever the outcome.
//   reserveVideo     a video is about to go to ffmpeg: at most N per account in a rolling hour. The attempt is the unit.
//
// Note on the word "eval": this is the Redis EVAL command (ioredis `redis.eval`), not JavaScript's eval(). The
// scripts are constants in this file; account ids, times and limits travel as KEYS/ARGV values, which Redis treats as
// data (the same way follow-pacing.service.ts runs its script).
//
// Redis unreachable: a generic 503 and a Sentry report, and nothing is started.

/** Narrow Redis subset so a unit test can substitute a fake. */
export interface MediaLimiterRedis {
  eval(script: string, numKeys: number, ...args: Array<string | number>): Promise<unknown>;
}

// KEYS[1] set. ARGV: now ms, window ms, max, member. Returns 1 when taken, 0 when the window is full.
const RESERVE_WINDOW = `
local now = tonumber(ARGV[1])
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now - tonumber(ARGV[2]))
if redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[3]) then
  return 0
end
redis.call('ZADD', KEYS[1], now, ARGV[4])
redis.call('PEXPIRE', KEYS[1], tonumber(ARGV[2]))
return 1
`;

// KEYS[1] set of running confirms, each scored by the time its lease ends. ARGV: now ms, lease ms, max, member.
const RESERVE_SLOT = `
local now = tonumber(ARGV[1])
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now)
if redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[3]) then
  return 0
end
redis.call('ZADD', KEYS[1], now + tonumber(ARGV[2]), ARGV[4])
redis.call('PEXPIRE', KEYS[1], tonumber(ARGV[2]))
return 1
`;

const REMOVE_MEMBER = `
redis.call('ZREM', KEYS[1], ARGV[1])
return 1
`;

const HOUR_MS = 60 * 60 * 1000;

export interface AttemptTicket {
  member: string;
}

@Injectable()
export class MediaUploadLimiter {
  private readonly logger = new Logger(MediaUploadLimiter.name);
  private sequence = 0;

  constructor(private readonly redis: RedisService) {}

  private member(now: Date): string {
    this.sequence += 1;
    return `${now.getTime()}:${process.pid}:${this.sequence}:${Math.random().toString(36).slice(2, 10)}`;
  }

  private client(): MediaLimiterRedis {
    return this.redis as unknown as MediaLimiterRedis;
  }

  private fail(action: string, err: unknown): never {
    this.logger.error(`Upload limiter: ${action} failed (${err instanceof Error ? err.message : String(err)})`);
    Sentry.captureException(err);
    throw new ServiceUnavailableException("Uploads aren't available right now. Please try again later.");
  }

  /** Counts one upload attempt. Returns a ticket, or null when the account is over its limit. */
  async reserveAttempt(userId: string, now: Date, max: number, windowSeconds: number): Promise<AttemptTicket | null> {
    const member = this.member(now);
    try {
      const reply = await this.client().eval(RESERVE_WINDOW, 1, `media-upload:attempts:${userId}`, now.getTime(), windowSeconds * 1000, max, member);
      return Number(reply) === 1 ? { member } : null;
    } catch (err) {
      return this.fail('reserveAttempt', err);
    }
  }

  async releaseAttempt(userId: string, ticket: AttemptTicket): Promise<void> {
    try {
      await this.client().eval(REMOVE_MEMBER, 1, `media-upload:attempts:${userId}`, ticket.member);
    } catch (err) {
      this.logger.warn(`Upload limiter: releaseAttempt failed (${err instanceof Error ? err.message : String(err)})`);
    }
  }

  /** Takes a confirm slot for `leaseMs`. Returns a ticket, or null when the account already has `max` confirms running. */
  async reserveConfirm(userId: string, now: Date, max: number, leaseMs: number): Promise<AttemptTicket | null> {
    const member = this.member(now);
    try {
      const reply = await this.client().eval(RESERVE_SLOT, 1, `media-upload:confirming:${userId}`, now.getTime(), leaseMs, max, member);
      return Number(reply) === 1 ? { member } : null;
    } catch (err) {
      return this.fail('reserveConfirm', err);
    }
  }

  async releaseConfirm(userId: string, ticket: AttemptTicket): Promise<void> {
    try {
      await this.client().eval(REMOVE_MEMBER, 1, `media-upload:confirming:${userId}`, ticket.member);
    } catch (err) {
      this.logger.warn(`Upload limiter: releaseConfirm failed (${err instanceof Error ? err.message : String(err)}); the lease will expire.`);
    }
  }

  /** Counts one video about to go to ffmpeg. False when the account has already started `max` in the last hour. */
  async reserveVideo(userId: string, now: Date, max: number): Promise<boolean> {
    const member = this.member(now);
    try {
      const reply = await this.client().eval(RESERVE_WINDOW, 1, `media-upload:videos:${userId}`, now.getTime(), HOUR_MS, max, member);
      return Number(reply) === 1;
    } catch (err) {
      return this.fail('reserveVideo', err);
    }
  }
}
