import { Injectable, Logger } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import { RedisService } from '../../redis/redis.service';
import { isEmailVerified } from '../auth/guards/email-verified.guard';
import { isProfileComplete } from '../auth/onboarding-state.util';
import { guardianContactCeilingFor } from './guardian-contact-ceiling.constants';

// Two brakes on showing ANOTHER person's guardian contact (GET /users/:id/public-profile -> guardianContact). Neither
// changes who may see a contact in principle; they slow down someone collecting them.
//
//   (a) The viewer's email must be verified AND their profile complete: the same two tests as EmailVerifiedGuard and
//       ProfileCompleteGuard (isEmailVerified, isProfileComplete).
//   (b) A daily ceiling on DIFFERENT minors' contacts shown to one viewer in a rolling 24 hours: 50 for an account under
//       28 days old, 200 after (guardian-contact-ceiling.constants.ts). Kept in a Redis sorted set per viewer (member =
//       the minor's id, score = when it was first shown), so the same minor shown again is not counted twice and old
//       entries drop out as the window rolls. The set expires 24 hours after the last new minor was added.
//
// When either says no, the caller returns guardianContact: null and the rest of the body is unchanged: nothing in the
// response says why. The first time a viewer reaches the ceiling in a UTC day one structured log line is written with
// the viewer's account id, and one Sentry message with the count only (no id, name or email). If Redis cannot be reached
// nothing is shown (fail closed) and the failure is reported to Sentry.
//
// The viewer's own profile and staff routes do not come through here.

// KEYS[1] viewer's set, KEYS[2] "already reported today" marker
// ARGV: now (ms), window (ms), limit, minor id, window (s)
// Returns {allowed (1/0), size, firstRefusalToday (1/0)}
const CHECK_AND_RECORD = `
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', tonumber(ARGV[1]) - tonumber(ARGV[2]))
if redis.call('ZSCORE', KEYS[1], ARGV[4]) then
  return {1, redis.call('ZCARD', KEYS[1]), 0}
end
local size = redis.call('ZCARD', KEYS[1])
if size >= tonumber(ARGV[3]) then
  local first = redis.call('SET', KEYS[2], '1', 'NX', 'EX', 86400)
  return {0, size, first and 1 or 0}
end
redis.call('ZADD', KEYS[1], ARGV[1], ARGV[4])
redis.call('EXPIRE', KEYS[1], ARGV[5])
return {1, size + 1, 0}
`;

export interface GuardianContactViewer {
  id: string;
  verificationStatus: string | null;
  username: string | null;
  createdAt: Date;
}

interface EvalRedis {
  eval(script: string, numKeys: number, ...args: Array<string | number>): Promise<unknown>;
}

@Injectable()
export class GuardianContactGate {
  private readonly logger = new Logger(GuardianContactGate.name);

  constructor(private readonly redis: RedisService) {}

  /** True when this viewer may be shown this minor's guardian contact now. Counts the minor against the ceiling. */
  async mayShow(viewer: GuardianContactViewer, minorId: string, now: Date = new Date()): Promise<boolean> {
    if (!isEmailVerified(viewer) || !isProfileComplete(viewer)) return false;

    const ceiling = guardianContactCeilingFor(viewer.createdAt, now);
    const day = now.toISOString().slice(0, 10);
    try {
      const result = (await (this.redis as unknown as EvalRedis).eval(
        CHECK_AND_RECORD,
        2,
        `guardian-contact:viewed:${viewer.id}`,
        `guardian-contact:ceiling-reported:${viewer.id}:${day}`,
        now.getTime(),
        ceiling.windowSeconds * 1000,
        ceiling.perDay,
        minorId,
        ceiling.windowSeconds,
      )) as [number, number, number];
      const allowed = Number(result[0]) === 1;
      if (!allowed && Number(result[2]) === 1) this.reportCeilingReached(viewer.id, Number(result[1]), ceiling.perDay);
      return allowed;
    } catch (err) {
      this.logger.error(`Guardian contact ceiling could not be checked: ${(err as Error)?.message ?? String(err)}`);
      Sentry.captureException(err, { tags: { guardian_contact_gate: 'redis' } });
      return false;
    }
  }

  private reportCeilingReached(viewerId: string, count: number, limit: number): void {
    this.logger.warn(JSON.stringify({ event: 'guardian_contact_ceiling_reached', viewerId, count, limit }));
    Sentry.captureMessage('Guardian contact daily ceiling reached', { level: 'warning', extra: { count } });
  }
}
