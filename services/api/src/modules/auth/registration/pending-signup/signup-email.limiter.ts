import { Injectable, Logger } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import { createHash } from 'crypto';
import { RedisService } from '../../../../redis/redis.service';

// How often a sign-up address may be emailed by the sign-up routes: the confirmation link, a resent confirmation link, and
// the "you already have an account" notice all count. At most one email every 10 minutes and at most 3 in 24 hours
// per address. The address is kept only as a SHA-256 hash in the key.
//
// One step, so two requests cannot both pass: the gap and the daily count are checked and recorded together in Redis. The
// same function answers for an address with no account and one that has an account, so the limits cannot tell them apart.
// A refusal records nothing. Fails closed: if Redis cannot be reached the answer is "no" (nothing is sent) and the
// failure goes to Sentry; the route still gives its usual answer.
export const SIGNUP_EMAIL_MIN_GAP_SECONDS = 10 * 60;
export const SIGNUP_EMAIL_MAX_PER_DAY = 3;
export const SIGNUP_EMAIL_WINDOW_SECONDS = 24 * 60 * 60;

// The Redis EVAL command (a constant Lua script; the address hash and limits travel as KEYS/ARGV data), used so the check
// and the two writes are one step. KEYS: gap, count. ARGV: gap seconds, window seconds, daily max.
const RESERVE = `
if redis.call('EXISTS', KEYS[1]) == 1 then return 0 end
if tonumber(redis.call('GET', KEYS[2]) or '0') >= tonumber(ARGV[3]) then return 0 end
redis.call('SET', KEYS[1], '1', 'EX', ARGV[1])
if redis.call('INCR', KEYS[2]) == 1 then redis.call('EXPIRE', KEYS[2], ARGV[2]) end
return 1
`;

export interface SignupEmailLimiterRedis {
  eval(script: string, numKeys: number, ...args: Array<string | number>): Promise<unknown>;
}

@Injectable()
export class SignupEmailLimiter {
  private readonly logger = new Logger(SignupEmailLimiter.name);

  constructor(private readonly redis: RedisService) {}

  private keys(email: string): [string, string] {
    const hash = createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
    return [`signup-email:gap:${hash}`, `signup-email:count:${hash}`];
  }

  // true: send, and this email is now counted. false: do not send; nothing was recorded.
  async reserve(email: string): Promise<boolean> {
    try {
      const result = await (this.redis as unknown as SignupEmailLimiterRedis).eval(
        RESERVE,
        2,
        ...this.keys(email),
        SIGNUP_EMAIL_MIN_GAP_SECONDS,
        SIGNUP_EMAIL_WINDOW_SECONDS,
        SIGNUP_EMAIL_MAX_PER_DAY,
      );
      return Number(result) === 1;
    } catch (err) {
      // No address: the message is the only thing logged.
      this.logger.error(`Sign-up email limiter failed: ${(err as Error)?.message ?? String(err)}`);
      Sentry.captureException(err, { tags: { signup_email_limiter: 'reserve' } });
      return false;
    }
  }
}
