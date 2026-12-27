import { ServiceUnavailableException } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import { RedisService } from '../../redis/redis.service';
import { FOLLOW_TOO_QUICKLY_MESSAGE } from './follow-pacing.constants';
import { FollowPacingExceeded, FollowPacingService } from './follow-pacing.service';

jest.mock('@sentry/nestjs', () => ({ captureException: jest.fn() }));

// A stand-in for the two Redis calls the service makes. It keeps the two sorted sets in memory and does what the Lua
// script does (drop old members, compare counts to the limits, add a member). The script itself runs against a real
// Redis in test/follow-requests.e2e-spec.ts.
function fakeRedis() {
  const sets = new Map<string, Array<{ member: string; score: number }>>();
  const eval_ = jest.fn(async (script: string, _numKeys: number, ...args: Array<string | number>) => {
    if (script.includes("redis.call('ZREM'")) {
      const [dayKey, hourKey, member] = args as string[];
      for (const key of [dayKey, hourKey]) sets.set(key, (sets.get(key) ?? []).filter((e) => e.member !== member));
      return 1;
    }
    const [dayKey, hourKey, now, perDay, perHour, record, member] = args as [string, string, number, number, number, string, string];
    const day = (sets.get(dayKey) ?? []).filter((e) => e.score > now - 24 * 3600 * 1000);
    const hour = (sets.get(hourKey) ?? []).filter((e) => e.score > now - 3600 * 1000);
    sets.set(dayKey, day);
    sets.set(hourKey, hour);
    if (day.length >= perDay) return [1, Math.max(1000, day[0].score + 24 * 3600 * 1000 - now)];
    if (hour.length >= perHour) return [2, Math.max(1000, hour[0].score + 3600 * 1000 - now)];
    if (record === '1') {
      day.push({ member, score: now });
      hour.push({ member, score: now });
    }
    return [0, 0];
  });
  return { redis: { eval: eval_ } as unknown as RedisService, eval: eval_, sets };
}

const NOW = new Date('2026-12-17T12:00:00.000Z');
const BRAND_NEW = new Date('2026-12-17T11:00:00.000Z'); // day 0: 20 a day, 10 an hour
const ESTABLISHED = new Date('2026-09-17T12:00:00.000Z'); // day 91: 25 an hour

describe('FollowPacingService', () => {
  beforeEach(() => jest.clearAllMocks());

  it('lets a new account follow up to its hourly limit, then answers 429 with the same words and a Retry-After', async () => {
    const { redis } = fakeRedis();
    const pacing = new FollowPacingService(redis);
    for (let i = 0; i < 10; i += 1) await pacing.reserve('u1', BRAND_NEW, NOW);

    const err = await pacing.assertUnderLimits('u1', BRAND_NEW, NOW).catch((e) => e);
    expect(err).toBeInstanceOf(FollowPacingExceeded);
    expect(err.getStatus()).toBe(429);
    expect(err.getResponse()).toEqual({ statusCode: 429, message: FOLLOW_TOO_QUICKLY_MESSAGE });
    expect(err.retryAfterSeconds).toBe(3600); // the oldest follow leaves the hour in 60 minutes
  });

  it('answers the same 429 when the atomic step loses (the counters were full by the time it ran)', async () => {
    const { redis } = fakeRedis();
    const pacing = new FollowPacingService(redis);
    for (let i = 0; i < 10; i += 1) await pacing.reserve('u1', BRAND_NEW, NOW);
    await expect(pacing.reserve('u1', BRAND_NEW, NOW)).rejects.toBeInstanceOf(FollowPacingExceeded);
  });

  it('uses the day limit for a new account that has spent its hours elsewhere in the day', async () => {
    const { redis } = fakeRedis();
    const pacing = new FollowPacingService(redis);
    // 20 follows spread over the previous 20 hours: no hour is full, but the day is.
    for (let i = 19; i >= 0; i -= 1) {
      await pacing.reserve('u1', BRAND_NEW, new Date(NOW.getTime() - (i + 1) * 60 * 60 * 1000 + 1000));
    }
    const err = await pacing.assertUnderLimits('u1', BRAND_NEW, NOW).catch((e) => e);
    expect(err).toBeInstanceOf(FollowPacingExceeded);
  });

  it('reading the counters records nothing', async () => {
    const { redis, sets } = fakeRedis();
    const pacing = new FollowPacingService(redis);
    for (let i = 0; i < 50; i += 1) await pacing.assertUnderLimits('u1', BRAND_NEW, NOW);
    expect([...sets.values()].every((s) => s.length === 0)).toBe(true);
  });

  it('gives a slot back on release', async () => {
    const { redis } = fakeRedis();
    const pacing = new FollowPacingService(redis);
    const tickets = [];
    for (let i = 0; i < 10; i += 1) tickets.push(await pacing.reserve('u1', BRAND_NEW, NOW));
    await pacing.release(tickets[0]);
    await expect(pacing.reserve('u1', BRAND_NEW, NOW)).resolves.toBeDefined();
  });

  it('counts each account separately, and uses the limits of the account age', async () => {
    const { redis } = fakeRedis();
    const pacing = new FollowPacingService(redis);
    for (let i = 0; i < 10; i += 1) await pacing.reserve('u1', BRAND_NEW, NOW);
    await expect(pacing.reserve('u2', BRAND_NEW, NOW)).resolves.toBeDefined();
    for (let i = 0; i < 25; i += 1) await pacing.reserve('u3', ESTABLISHED, NOW);
    await expect(pacing.reserve('u3', ESTABLISHED, NOW)).rejects.toBeInstanceOf(FollowPacingExceeded);
  });

  it('frees the hourly limit after an hour', async () => {
    const { redis } = fakeRedis();
    const pacing = new FollowPacingService(redis);
    for (let i = 0; i < 10; i += 1) await pacing.reserve('u1', BRAND_NEW, NOW);
    const later = new Date(NOW.getTime() + 60 * 60 * 1000 + 1);
    await expect(pacing.assertUnderLimits('u1', BRAND_NEW, later)).resolves.toBeUndefined();
  });

  it('answers a generic 503 and reports to Sentry when Redis cannot be reached', async () => {
    const redis = { eval: jest.fn().mockRejectedValue(new Error('connection refused')) } as unknown as RedisService;
    const pacing = new FollowPacingService(redis);
    for (const call of [
      () => pacing.assertUnderLimits('u1', BRAND_NEW, NOW),
      () => pacing.reserve('u1', BRAND_NEW, NOW),
    ]) {
      const err = await call().catch((e) => e);
      expect(err).toBeInstanceOf(ServiceUnavailableException);
      expect(err.getResponse()).toEqual({ statusCode: 503, message: 'Service Unavailable' });
    }
    expect(Sentry.captureException).toHaveBeenCalledTimes(2);
  });

  it('writes one structured line without personal data when a limit is hit', async () => {
    const { redis } = fakeRedis();
    const pacing = new FollowPacingService(redis);
    const warn = jest.spyOn((pacing as unknown as { logger: { warn: () => void } }).logger, 'warn').mockImplementation();
    for (let i = 0; i < 10; i += 1) await pacing.reserve('secret-user-id', BRAND_NEW, NOW);
    await pacing.assertUnderLimits('secret-user-id', BRAND_NEW, NOW).catch(() => undefined);
    expect(warn).toHaveBeenCalledTimes(1);
    const line = String((warn.mock.calls as unknown as string[][])[0][0]);
    expect(JSON.parse(line)).toEqual({ event: 'follow_pacing_limit_hit', tier: 'new', limit: 'hour' });
    expect(line).not.toContain('secret-user-id');
  });
});
