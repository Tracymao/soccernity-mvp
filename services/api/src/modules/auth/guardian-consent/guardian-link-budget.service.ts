import { Injectable, Logger } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import { createHash } from 'crypto';
import { RedisService } from '../../../redis/redis.service';

// W1-C: how often the platform may email a guardian a link, when the request came from the minor's email address
// alone (the three anonymous routes: consent resend, withdrawal request, reinstatement request) or from the signed-in
// minor reopening a declined request.
//
// Three limits, checked and recorded together, in one step Redis cannot interleave:
//   - GAP: at most one email of a kind per minor every 15 minutes (the last one is remembered for that long);
//   - MINOR: at most 5 guardian emails per minor per 24 hours, across the three kinds;
//   - ADDRESS: at most 10 per guardian address per 24 hours, across every minor and every kind. The address is kept
//     only as a SHA-256 hash in the key.
// A refusal records nothing. The routes answer the same words whether or not the budget allowed the send, so a caller
// cannot tell. Fixed windows starting at the first counted email, like GuardianEmailChangeLimiter.
//
// Fails closed: if Redis cannot be reached the answer is "no" (nothing is sent) and the failure goes to Sentry. That
// costs a guardian a delayed email during an outage and costs nobody a spam burst.
export type GuardianLinkKind = 'consent' | 'withdrawal' | 'reinstatement';

export const GUARDIAN_LINK_MIN_GAP_SECONDS = 15 * 60;
export const GUARDIAN_LINKS_PER_MINOR_PER_DAY = 5;
export const GUARDIAN_LINKS_PER_ADDRESS_PER_DAY = 10;
export const GUARDIAN_LINK_WINDOW_SECONDS = 24 * 60 * 60;

// Note on the word "eval" below: this is the Redis EVAL command (ioredis `redis.eval`), not JavaScript's eval(). The
// two Lua scripts are constants in this file; nothing a caller sends is ever part of the script text. The minor id,
// the address hash and the limits travel as KEYS/ARGV values, which Redis treats as data. The repo already runs a
// constant Lua script the same way (competition-scheduler.service.ts, RELEASE_IF_MINE). Lua is used because the
// check and the three writes must happen as one step.
//
// KEYS: gap, minor, address. ARGV: gap seconds, window seconds, minor max, address max.
const RESERVE = `
if redis.call('EXISTS', KEYS[1]) == 1 then return 0 end
if tonumber(redis.call('GET', KEYS[2]) or '0') >= tonumber(ARGV[3]) then return 0 end
if tonumber(redis.call('GET', KEYS[3]) or '0') >= tonumber(ARGV[4]) then return 0 end
redis.call('SET', KEYS[1], '1', 'EX', ARGV[1])
if redis.call('INCR', KEYS[2]) == 1 then redis.call('EXPIRE', KEYS[2], ARGV[2]) end
if redis.call('INCR', KEYS[3]) == 1 then redis.call('EXPIRE', KEYS[3], ARGV[2]) end
return 1
`;

// Gives a reservation back (the email turned out not to be sent). KEYS as above.
const RELEASE = `
redis.call('DEL', KEYS[1])
if tonumber(redis.call('GET', KEYS[2]) or '0') > 0 then redis.call('DECR', KEYS[2]) end
if tonumber(redis.call('GET', KEYS[3]) or '0') > 0 then redis.call('DECR', KEYS[3]) end
return 1
`;

// Narrow Redis subset so a unit test can substitute a fake.
export interface GuardianLinkBudgetRedis {
  eval(script: string, numKeys: number, ...args: Array<string | number>): Promise<unknown>;
}

@Injectable()
export class GuardianLinkBudget {
  private readonly logger = new Logger(GuardianLinkBudget.name);

  constructor(private readonly redis: RedisService) {}

  private keys(kind: GuardianLinkKind, minorUserId: string, guardianEmail: string): [string, string, string] {
    const addressHash = createHash('sha256').update(guardianEmail.trim().toLowerCase()).digest('hex');
    return [
      `guardian-link:gap:${kind}:${minorUserId}`,
      `guardian-link:minor:${minorUserId}`,
      `guardian-link:address:${addressHash}`,
    ];
  }

  // true: send, and the three counters now include this email. false: do not send; nothing was recorded.
  async reserve(kind: GuardianLinkKind, minorUserId: string, guardianEmail: string): Promise<boolean> {
    try {
      const result = await (this.redis as unknown as GuardianLinkBudgetRedis).eval(
        RESERVE,
        3,
        ...this.keys(kind, minorUserId, guardianEmail),
        GUARDIAN_LINK_MIN_GAP_SECONDS,
        GUARDIAN_LINK_WINDOW_SECONDS,
        GUARDIAN_LINKS_PER_MINOR_PER_DAY,
        GUARDIAN_LINKS_PER_ADDRESS_PER_DAY,
      );
      return Number(result) === 1;
    } catch (err) {
      this.reportFailure('reserve', err);
      return false;
    }
  }

  // For a reserved email that was not sent after all (the write it depended on lost a race). Never throws.
  async release(kind: GuardianLinkKind, minorUserId: string, guardianEmail: string): Promise<void> {
    try {
      await (this.redis as unknown as GuardianLinkBudgetRedis).eval(
        RELEASE,
        3,
        ...this.keys(kind, minorUserId, guardianEmail),
      );
    } catch (err) {
      this.reportFailure('release', err);
    }
  }

  private reportFailure(step: string, err: unknown): void {
    // No address, no user id: the message is the only thing logged.
    this.logger.error(`Guardian link budget ${step} failed: ${(err as Error)?.message ?? String(err)}`);
    Sentry.captureException(err, { tags: { guardian_link_budget: step } });
  }
}
