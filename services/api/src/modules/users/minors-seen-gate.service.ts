import { Injectable, Logger } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import { RedisService } from '../../redis/redis.service';
import { guardianContactCeilingFor } from './guardian-contact-ceiling.constants';

// One daily count of how many DIFFERENT under-18 people one adult account is shown, shared by every place that shows
// people to an adult: the club and Community Group member lists, other people's follower and following lists, and the
// guardian contact on a profile (guardian-contact-gate.service.ts asks this gate too). People search does not use it:
// it never shows an adult an under-18 (search/search.service.ts).
//
// Kept in a Redis sorted set per viewer (member = the under-18 person's id, score = when first shown): the same person
// shown again is not counted twice, and old entries drop out as the 24-hour window rolls. The set expires 24 hours
// after the last new id was added. The ceilings are the ones in guardian-contact-ceiling.constants.ts (50 for an
// account under 28 days old, 200 after).
//
// Past the ceiling the caller leaves those under-18 people out of the page. Nothing in a response says why. Adults in a
// list are never affected and a viewer who is themselves under 18 is never limited.
//
// The first time a viewer is refused in a UTC day one structured log line is written with the viewer's account id, and
// one Sentry message with the count only (no id, name or email). If Redis cannot be reached nobody under 18 is shown
// (fail closed) and the failure is reported to Sentry.

// This is Redis EVAL of a fixed, server-side Lua script (not JavaScript eval). The ids are passed as ARGV values and are
// never joined into the script text.
//
// KEYS[1] viewer's set, KEYS[2] "already reported today" marker
// ARGV: now (ms), window (ms), limit, window (s), then the ids in order
// Returns {allowed ids as a list, size, firstRefusalToday (1/0)}
const CHECK_AND_RECORD_BATCH = `
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', tonumber(ARGV[1]) - tonumber(ARGV[2]))
local limit = tonumber(ARGV[3])
local size = redis.call('ZCARD', KEYS[1])
local allowed = {}
local added = false
local refused = false
for i = 5, #ARGV do
  local id = ARGV[i]
  if redis.call('ZSCORE', KEYS[1], id) then
    allowed[#allowed + 1] = id
  elseif size < limit then
    redis.call('ZADD', KEYS[1], ARGV[1], id)
    size = size + 1
    added = true
    allowed[#allowed + 1] = id
  else
    refused = true
  end
end
if added then
  redis.call('EXPIRE', KEYS[1], ARGV[4])
end
local first = 0
if refused then
  if redis.call('SET', KEYS[2], '1', 'NX', 'EX', 86400) then
    first = 1
  end
end
return {allowed, size, first}
`;

export interface MinorsSeenViewer {
  id: string;
  createdAt: Date;
  isMinor: boolean;
}

interface EvalRedis {
  eval(script: string, numKeys: number, ...args: Array<string | number>): Promise<unknown>;
}

@Injectable()
export class MinorsSeenGate {
  private readonly logger = new Logger(MinorsSeenGate.name);

  constructor(private readonly redis: RedisService) {}

  /**
   * Of these under-18 people's ids, the ones this viewer may be shown now. Counts each new id against the viewer's
   * daily ceiling, in the order given, in one Redis call. A viewer who is under 18 is shown all of them, uncounted.
   */
  async allowedAmong(viewer: MinorsSeenViewer, minorIds: string[], now: Date = new Date()): Promise<Set<string>> {
    if (viewer.isMinor) return new Set(minorIds);
    if (minorIds.length === 0) return new Set();

    const ceiling = guardianContactCeilingFor(viewer.createdAt, now);
    const day = now.toISOString().slice(0, 10);
    try {
      const result = (await (this.redis as unknown as EvalRedis).eval(
        CHECK_AND_RECORD_BATCH,
        2,
        `guardian-contact:viewed:${viewer.id}`,
        `guardian-contact:ceiling-reported:${viewer.id}:${day}`,
        now.getTime(),
        ceiling.windowSeconds * 1000,
        ceiling.perDay,
        ceiling.windowSeconds,
        ...minorIds,
      )) as [string[], number, number];
      const allowed = new Set((result[0] ?? []).map(String));
      if (Number(result[2]) === 1) this.reportCeilingReached(viewer.id, Number(result[1]), ceiling.perDay);
      return allowed;
    } catch (err) {
      this.logger.error(`Under-18 daily count could not be checked: ${(err as Error)?.message ?? String(err)}`);
      Sentry.captureException(err, { tags: { minors_seen_gate: 'redis' } });
      return new Set();
    }
  }

  private reportCeilingReached(viewerId: string, count: number, limit: number): void {
    this.logger.warn(JSON.stringify({ event: 'minors_seen_ceiling_reached', viewerId, count, limit }));
    Sentry.captureMessage('Under-18 daily ceiling reached', { level: 'warning', extra: { count } });
  }
}
