import { Logger } from '@nestjs/common';
import {
  FIXTURE_REFRESH_MARKER_SECONDS,
  fixtureRefreshMarkerKey,
  FixtureRefreshService,
} from './fixture-refresh.service';

// R120: one match, one provider call, gated by a freshness marker and the day's remaining budget.

function setup(remaining = 100) {
  const keys = new Map<string, number>();
  let now = 0;
  const lock = {
    tryAcquire: jest.fn(async (key: string, ttl: number) => {
      if ((keys.get(key) ?? 0) > now) return false;
      keys.set(key, now + ttl);
      return true;
    }),
  };
  const sports = { refreshMatch: jest.fn().mockResolvedValue(undefined) };
  const budget = { dailyLimit: 100, getRemainingRequests: jest.fn().mockResolvedValue(remaining) };
  const service = new FixtureRefreshService(sports as never, lock as never, budget as never);
  return { service, sports, lock, advance: (seconds: number) => (now += seconds) };
}

beforeAll(() => {
  jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
});

it('calls the provider once per marker window, and again for the next 15-minute tick', async () => {
  const t = setup();
  await expect(t.service.refresh('m1', 'scheduled')).resolves.toBe('refreshed');
  t.advance(60);
  await expect(t.service.refresh('m1', 'submit')).resolves.toBe('recent');
  t.advance(15 * 60 - 60);
  await expect(t.service.refresh('m1', 'scheduled')).resolves.toBe('refreshed');
  expect(t.sports.refreshMatch).toHaveBeenCalledTimes(2);
  expect(t.lock.tryAcquire).toHaveBeenCalledWith(fixtureRefreshMarkerKey('m1'), FIXTURE_REFRESH_MARKER_SECONDS);
});

it.each([
  ['scheduled', 50, 'budget'],
  ['scheduled', 51, 'refreshed'],
  ['submit', 10, 'budget'],
  ['submit', 11, 'refreshed'],
] as const)('the %s refresh with %i of 100 requests left: %s', async (purpose, remaining, outcome) => {
  const t = setup(remaining);
  await expect(t.service.refresh('m1', purpose)).resolves.toBe(outcome);
  expect(t.sports.refreshMatch).toHaveBeenCalledTimes(outcome === 'refreshed' ? 1 : 0);
});

it('never throws: a failing provider answers failed', async () => {
  const t = setup();
  t.sports.refreshMatch.mockRejectedValue(new Error('502'));
  await expect(t.service.refresh('m1', 'submit')).resolves.toBe('failed');
});

it('gives up after the timeout', async () => {
  const t = setup();
  t.sports.refreshMatch.mockReturnValue(new Promise(() => undefined));
  await expect(t.service.refresh('m1', 'submit', 20)).resolves.toBe('failed');
});
