import {
  CONTEST_SWEEP_KEY,
  computeAdminContestWarnings,
  readLastSweep,
  recordSweepSucceeded,
  reminderTargetMonth,
} from './contest-admin-warnings.util';

// CH-H51 task 8. London time: November is GMT, October 2026 is BST until the 25th.
const at = (s: string) => new Date(s);
const keys = (...k: string[]) => new Set(k);

describe('reminderTargetMonth', () => {
  it.each([
    ['day 19, no reminder yet', '2026-11-19T12:00:00Z', null],
    ['day 20 at 00:00 London, the next month', '2026-11-20T00:00:00Z', '2026-12'],
    ['day 28', '2026-11-28T23:00:00Z', '2026-12'],
    ['December rolls to January', '2026-12-21T09:00:00Z', '2027-01'],
    ['day 1 before 08:00 London, the current month', '2026-12-01T07:59:59Z', '2026-12'],
    ['day 1 at 08:00, no reminder', '2026-12-01T08:00:00Z', null],
    ['mid month, none', '2026-12-10T12:00:00Z', null],
  ])('%s', (_n, now, expected) => expect(reminderTargetMonth(at(now))).toBe(expected));

  it('reads the London clock, not UTC: 23:30 UTC on 30 Sept is already day 1 in London in October (BST)', () => {
    // 2026-09-30T23:30Z is 00:30 BST on 1 October, before 08:00.
    expect(reminderTargetMonth(at('2026-09-30T23:30:00Z'))).toBe('2026-10');
  });
});

describe('computeAdminContestWarnings: next month not created', () => {
  it('warns from day 20 when next month has no contest, and names the month', () => {
    const w = computeAdminContestWarnings({ now: at('2026-11-20T10:00:00Z'), existingMonthKeys: keys('2026-11'), lastSweepAt: undefined });
    expect(w.nextMonthMissing).toEqual({ monthKey: '2026-12' });
  });

  it('clears once the next month\'s contest exists', () => {
    const w = computeAdminContestWarnings({ now: at('2026-11-20T10:00:00Z'), existingMonthKeys: keys('2026-11', '2026-12'), lastSweepAt: undefined });
    expect(w.nextMonthMissing).toBeNull();
  });

  it('does not warn before day 20', () => {
    const w = computeAdminContestWarnings({ now: at('2026-11-19T10:00:00Z'), existingMonthKeys: keys(), lastSweepAt: undefined });
    expect(w.nextMonthMissing).toBeNull();
  });

  it('on day 1 before 08:00 it warns when the CURRENT month has none, and clears when it exists', () => {
    const now = at('2026-12-01T06:00:00Z');
    expect(computeAdminContestWarnings({ now, existingMonthKeys: keys(), lastSweepAt: undefined }).nextMonthMissing).toEqual({ monthKey: '2026-12' });
    expect(computeAdminContestWarnings({ now, existingMonthKeys: keys('2026-12'), lastSweepAt: undefined }).nextMonthMissing).toBeNull();
  });
});

describe('computeAdminContestWarnings: sweep overdue', () => {
  const now = at('2026-11-10T12:00:00Z');
  const month = keys('2026-11');

  it('is quiet when the last sweep was within 10 minutes (exactly 10 is still fine)', () => {
    expect(computeAdminContestWarnings({ now, existingMonthKeys: month, lastSweepAt: at('2026-11-10T11:50:00Z') }).sweepStale).toBeNull();
    expect(computeAdminContestWarnings({ now, existingMonthKeys: month, lastSweepAt: at('2026-11-10T11:59:30Z') }).sweepStale).toBeNull();
  });

  it('warns past 10 minutes and carries the time of the last sweep', () => {
    const w = computeAdminContestWarnings({ now, existingMonthKeys: month, lastSweepAt: at('2026-11-10T11:49:59Z') });
    expect(w.sweepStale).toEqual({ lastSweepAt: '2026-11-10T11:49:59.000Z' });
  });

  it('warns with no time when no sweep was ever recorded', () => {
    expect(computeAdminContestWarnings({ now, existingMonthKeys: month, lastSweepAt: null }).sweepStale).toEqual({ lastSweepAt: null });
  });

  it('does not warn in a month with no contest', () => {
    expect(computeAdminContestWarnings({ now, existingMonthKeys: keys(), lastSweepAt: at('2026-10-01T00:00:00Z') }).sweepStale).toBeNull();
  });

  it('does not guess when the sweep status could not be read', () => {
    expect(computeAdminContestWarnings({ now, existingMonthKeys: month, lastSweepAt: undefined }).sweepStale).toBeNull();
  });
});

describe('the sweep record (Redis)', () => {
  it('writes the instant with a long TTL, reads it back, and survives a Redis failure', async () => {
    const store = new Map<string, string>();
    const redis = {
      set: jest.fn(async (k: string, v: string) => void store.set(k, v)),
      get: jest.fn(async (k: string) => store.get(k) ?? null),
    };
    expect(await readLastSweep(redis)).toBeNull();
    await recordSweepSucceeded(redis, at('2026-11-10T12:00:00Z'));
    expect(redis.set).toHaveBeenCalledWith(CONTEST_SWEEP_KEY, '2026-11-10T12:00:00.000Z', 'EX', 30 * 24 * 3600);
    expect(await readLastSweep(redis)).toEqual(at('2026-11-10T12:00:00Z'));

    const broken = { set: jest.fn().mockRejectedValue(new Error('down')), get: jest.fn().mockRejectedValue(new Error('down')) };
    await expect(recordSweepSucceeded(broken, at('2026-11-10T12:00:00Z'))).resolves.toBeUndefined();
    expect(await readLastSweep(broken)).toBeUndefined();
    expect(await readLastSweep(undefined)).toBeUndefined();
    await expect(recordSweepSucceeded(undefined, new Date())).resolves.toBeUndefined();
  });
});

// ---- wired into the lifecycle sweep and the admin read -------------------------------------------------------
import { ContestLifecycleService } from './contest-lifecycle.service';
import { ContestAdminService } from './contest-admin.service';

describe('ContestLifecycleService.handleCron records the sweep', () => {
  function build(redis: unknown, runOnceImpl: () => Promise<unknown>) {
    const prisma = { contestCycle: { findMany: jest.fn().mockResolvedValue([]) } };
    const clock = { now: () => at('2026-11-10T12:00:00Z') };
    const service = new ContestLifecycleService(prisma as never, clock as never, redis as never);
    jest.spyOn(service, 'runOnce').mockImplementation(runOnceImpl as never);
    return service;
  }

  it('stores the time after a tick that ran to the end', async () => {
    const redis = { set: jest.fn().mockResolvedValue('OK') };
    await build(redis, async () => ({ phase1Closed: 0, weeksLocked: 0, finalistsSelected: 0, revealed: 0, completed: 0 })).handleCron();
    expect(redis.set).toHaveBeenCalledWith(CONTEST_SWEEP_KEY, '2026-11-10T12:00:00.000Z', 'EX', expect.any(Number));
  });

  it('records nothing when the tick throws', async () => {
    const redis = { set: jest.fn() };
    await build(redis, async () => {
      throw new Error('db down');
    }).handleCron();
    expect(redis.set).not.toHaveBeenCalled();
  });

  it('a Redis failure does not break the sweep', async () => {
    const redis = { set: jest.fn().mockRejectedValue(new Error('redis down')) };
    await expect(build(redis, async () => ({ phase1Closed: 0, weeksLocked: 0, finalistsSelected: 0, revealed: 0, completed: 0 })).handleCron()).resolves.toBeUndefined();
  });
});

describe('ContestAdminService.getCurrentContestForAdmin carries the warnings', () => {
  it('with no contest at all: the reminder (day 20) and no sweep warning', async () => {
    const prisma = {
      contestCycle: { findMany: jest.fn().mockResolvedValue([]), findUnique: jest.fn().mockResolvedValue(null), findFirst: jest.fn().mockResolvedValue(null) },
    };
    const redis = { get: jest.fn().mockResolvedValue(null) };
    const service = new ContestAdminService(prisma as never, {} as never, {} as never, { now: () => at('2026-11-21T10:00:00Z') } as never, redis as never);
    const res = await service.getCurrentContestForAdmin();
    expect(res.cycle).toBeNull();
    // day 21 with no contest for November: the cutoff (08:00 on day 15) has passed (CH-H54)
    expect(res.warnings).toEqual({
      nextMonthMissing: { monthKey: '2026-12' },
      currentMonthMissing: { monthKey: '2026-11', cutoffPassed: true, cutoffAt: '2026-11-15T08:00:00.000Z' },
      sweepStale: null,
    });
    expect(prisma.contestCycle.findMany).toHaveBeenCalledWith({ where: { monthKey: { in: ['2026-11', '2026-12'] } }, select: { monthKey: true } });
  });
});
