import { Injectable, Logger } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import { createHash } from 'node:crypto';
import { RedisService } from '../../redis/redis.service';
import {
  GUARDIAN_REQUEST_WINDOW_SECONDS,
  GUARDIAN_REQUESTS_PER_ADDRESS_PER_DAY,
  GUARDIAN_RESENDS_PER_REGISTRATION_PER_DAY,
  GUARDIAN_WITHDRAW_LINK_RESENDS_PER_REGISTRATION_PER_DAY,
} from './guardian-consent-history.constants';

// How often the platform may email one guardian a NEW consent request, whoever in a team or tournament asks:
//   - ADDRESS: at most GUARDIAN_REQUESTS_PER_ADDRESS_PER_DAY per guardian address per 24 hours, across every
//     tournament and roster (the address is kept only as a SHA-256 hash in the key);
//   - REGISTRATION (resends only): at most GUARDIAN_RESENDS_PER_REGISTRATION_PER_DAY per registration per 24 hours;
//   - WITHDRAW LINK: at most GUARDIAN_WITHDRAW_LINK_RESENDS_PER_REGISTRATION_PER_DAY new withdraw links per registration
//     per 24 hours, its own counter (it is not a consent request and does not touch the other two).
// The counters are checked and recorded in one step Redis cannot interleave, the same shape as GuardianLinkBudget
// (auth/guardian-consent/guardian-link-budget.service.ts). A refusal records nothing. Fixed windows starting at the
// first counted request.
//
// Fails closed: if Redis cannot be reached the answer is "no" (nothing is sent) and the failure goes to Sentry.
//
// Note on the word "eval" below: it is the Redis EVAL command (ioredis `redis.eval`), not JavaScript's eval(). The
// script is a constant in this file; the keys and limits travel as KEYS/ARGV values, which Redis treats as data.
//
// KEYS: one counter per limit. ARGV: window seconds, then the maximum for each key in order.
const RESERVE = `
for i = 1, #KEYS do
  if tonumber(redis.call('GET', KEYS[i]) or '0') >= tonumber(ARGV[i + 1]) then return 0 end
end
for i = 1, #KEYS do
  if redis.call('INCR', KEYS[i]) == 1 then redis.call('EXPIRE', KEYS[i], ARGV[1]) end
end
return 1
`;

// Gives a reservation back (the request turned out not to be sent). KEYS as above.
const RELEASE = `
for i = 1, #KEYS do
  if tonumber(redis.call('GET', KEYS[i]) or '0') > 0 then redis.call('DECR', KEYS[i]) end
end
return 1
`;

// Narrow Redis subset so a unit test can substitute a fake.
export interface GuardianRequestBudgetRedis {
  eval(script: string, numKeys: number, ...args: Array<string | number>): Promise<unknown>;
}

/** What a reservation was made against, to give it back if the request is not sent after all. */
export interface BudgetReservation {
  registrationId: string | null;
  guardianEmail: string;
}

@Injectable()
export class GuardianRequestBudget {
  private readonly logger = new Logger(GuardianRequestBudget.name);

  constructor(private readonly redis: RedisService) {}

  private addressKey(guardianEmail: string): string {
    return `guardian-request:address:${createHash('sha256').update(guardianEmail.trim().toLowerCase()).digest('hex')}`;
  }

  private registrationKey(registrationId: string): string {
    return `guardian-request:registration:${registrationId}`;
  }

  /** A new request: only the per-address limit. true: send, and the counter includes it. false: do not send. */
  async reserveNew(guardianEmail: string): Promise<BudgetReservation | null> {
    const ok = await this.run('reserve', RESERVE, [this.addressKey(guardianEmail)], [GUARDIAN_REQUESTS_PER_ADDRESS_PER_DAY]);
    return ok ? { registrationId: null, guardianEmail } : null;
  }

  /** A resend: the per-registration limit and the per-address limit, together. */
  async reserveResend(registrationId: string, guardianEmail: string): Promise<BudgetReservation | null> {
    const ok = await this.run(
      'reserve',
      RESERVE,
      [this.registrationKey(registrationId), this.addressKey(guardianEmail)],
      [GUARDIAN_RESENDS_PER_REGISTRATION_PER_DAY, GUARDIAN_REQUESTS_PER_ADDRESS_PER_DAY],
    );
    return ok ? { registrationId, guardianEmail } : null;
  }

  private withdrawLinkKey(registrationId: string): string {
    return `guardian-request:withdraw-link:${registrationId}`;
  }

  /** A new withdraw link for one registration: only the per-registration limit. true: go ahead, and the counter includes it. */
  async reserveWithdrawLink(registrationId: string): Promise<boolean> {
    return this.run('reserve', RESERVE, [this.withdrawLinkKey(registrationId)], [GUARDIAN_WITHDRAW_LINK_RESENDS_PER_REGISTRATION_PER_DAY]);
  }

  /** Gives back a withdraw-link reservation whose write did not commit. Never throws. */
  async releaseWithdrawLink(registrationId: string): Promise<void> {
    await this.run('release', RELEASE, [this.withdrawLinkKey(registrationId)], []);
  }

  // For a reserved request that was not sent after all (the write it depended on did not commit). Never throws.
  async release(reservation: BudgetReservation | null): Promise<void> {
    if (!reservation) return;
    const keys = [
      ...(reservation.registrationId ? [this.registrationKey(reservation.registrationId)] : []),
      this.addressKey(reservation.guardianEmail),
    ];
    await this.run('release', RELEASE, keys, []);
  }

  private async run(step: string, script: string, keys: string[], maxima: number[]): Promise<boolean> {
    try {
      const args = step === 'reserve' ? [GUARDIAN_REQUEST_WINDOW_SECONDS, ...maxima] : [];
      const result = await (this.redis as unknown as GuardianRequestBudgetRedis).eval(script, keys.length, ...keys, ...args);
      return Number(result) === 1;
    } catch (err) {
      // No address, no id: the message is the only thing logged.
      this.logger.error(`Guardian request budget ${step} failed: ${(err as Error)?.message ?? String(err)}`);
      Sentry.captureException(err, { tags: { guardian_request_budget: step } });
      return false;
    }
  }
}
