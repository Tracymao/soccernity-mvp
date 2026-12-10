import { planContestNotifications, PlannerCycle, PlannerRound } from '../contest-notifications/contest-notification-plan';
import { computeAdminContestWarnings, currentMonthMissingWarning } from './contest-admin-warnings.util';
import { computeEditability } from './contest-editability.util';
import { ContestLifecycleService } from './contest-lifecycle.service';
import { ContestReadModel } from './contest-read-model.service';
import { isWeeklyRoundDecided, resolveFinalistUserIds, ROUND_STATUS_NOT_RUN } from './contest-removal.rules';
import {
  buildContestSchedule,
  CONTEST_LATE_START_CUTOFF_DAY,
  deriveCalendarState,
  firstRunningWeekAt,
  lateStartCutoffAt,
  weeksNotRun,
} from './contest-schedule.util';
import { ContestService } from './contest.service';
import { ContestVotingService } from './contest-voting.service';

// CH-H54 (founder decisions 2026-12-10): the LATE START. Pure rules and mocked-database services only; the same flow
// against real Postgres is for the CH-Q4 run. Invented names and ids only.
//
// Real calendar instants used below (Europe/London, hand-derived):
//   November 2026 is GMT (UTC+0): weeks open 1, 8, 15, 22 Nov at 08:00Z; Phase 1 ends 5, 12, 19 at 00:00Z; locks 7, 14, 21 at 20:00Z.
//   October 2027 is BST (UTC+1) until the clocks go back on 31 Oct: weeks open at 07:00Z.
//   March 2027 is GMT until the clocks go forward on 28 Mar: weeks open at 08:00Z.
//   April 2027 is BST: weeks open at 07:00Z.

const t = (s: string) => new Date(s);
const NOV = buildContestSchedule(2026, 11);

describe('the cutoff and the first running week (the three creation windows, November 2026, GMT)', () => {
  it('names the cutoff: 08:00 on day 15, the opening of week 3', () => {
    expect(CONTEST_LATE_START_CUTOFF_DAY).toBe(15);
    expect(lateStartCutoffAt(NOV)).toEqual(t('2026-11-15T08:00:00Z'));
    expect(lateStartCutoffAt(NOV)).toEqual(NOV.weeks[2].opensAt);
  });

  it.each([
    ['any time before the month', '2026-10-20T12:00:00Z', 1],
    ['the last millisecond before 08:00 on day 1', '2026-11-01T07:59:59.999Z', 1],
    ['exactly 08:00 on day 1: week 1 has opened', '2026-11-01T08:00:00Z', 2],
    ['day 3, inside week 1 Phase 1 (never mid-week)', '2026-11-03T12:00:00Z', 2],
    ['day 6, inside week 1 voting', '2026-11-06T12:00:00Z', 2],
    ['the last millisecond before 08:00 on day 8', '2026-11-08T07:59:59.999Z', 2],
    ['exactly 08:00 on day 8', '2026-11-08T08:00:00Z', 3],
    ['day 9', '2026-11-09T12:00:00Z', 3],
    ['the last millisecond before 08:00 on day 15', '2026-11-15T07:59:59.999Z', 3],
    ['exactly 08:00 on day 15: the cutoff has passed', '2026-11-15T08:00:00Z', null],
    ['day 20', '2026-11-20T12:00:00Z', null],
    ['after the month', '2026-12-02T12:00:00Z', null],
  ])('%s -> first running week %s', (_name, now, expected) => {
    expect(firstRunningWeekAt(NOV, t(now))).toBe(expected);
  });

  it('the weeks that did not run are always the prefix before the first running week', () => {
    expect(weeksNotRun(1)).toEqual([]);
    expect(weeksNotRun(2)).toEqual([1]);
    expect(weeksNotRun(3)).toEqual([1, 2]);
  });

  describe('either side of the BST and GMT changes', () => {
    it('October 2027 (BST): 07:00Z is 08:00 London', () => {
      const oct = buildContestSchedule(2027, 10);
      expect(firstRunningWeekAt(oct, t('2027-10-01T06:59:59.999Z'))).toBe(1);
      expect(firstRunningWeekAt(oct, t('2027-10-01T07:00:00Z'))).toBe(2);
      expect(firstRunningWeekAt(oct, t('2027-10-08T06:59:59.999Z'))).toBe(2);
      expect(firstRunningWeekAt(oct, t('2027-10-08T07:00:00Z'))).toBe(3);
      expect(firstRunningWeekAt(oct, t('2027-10-15T06:59:59.999Z'))).toBe(3);
      expect(firstRunningWeekAt(oct, t('2027-10-15T07:00:00Z'))).toBeNull();
      expect(lateStartCutoffAt(oct)).toEqual(t('2027-10-15T07:00:00Z'));
    });

    it('March 2027 (GMT, before the clocks go forward on 28 March): 08:00Z', () => {
      const mar = buildContestSchedule(2027, 3);
      expect(firstRunningWeekAt(mar, t('2027-03-01T07:59:59.999Z'))).toBe(1);
      expect(firstRunningWeekAt(mar, t('2027-03-01T08:00:00Z'))).toBe(2);
      expect(firstRunningWeekAt(mar, t('2027-03-15T07:59:59.999Z'))).toBe(3);
      expect(firstRunningWeekAt(mar, t('2027-03-15T08:00:00Z'))).toBeNull();
      // the rest of the calendar is untouched: the final opens on day 22 at 08:00 GMT and reveals at 00:00 on day 25
      expect(mar.final.opensAt).toEqual(t('2027-03-22T08:00:00Z'));
      expect(mar.final.revealAt).toEqual(t('2027-03-25T00:00:00Z'));
      // and the month ends when the clocks have gone forward: 00:00 BST on 1 April is 23:00Z on 31 March
      expect(mar.final.monthEndAt).toEqual(t('2027-03-31T23:00:00Z'));
    });

    it('April 2027 (BST, the month after the March change): 07:00Z', () => {
      const apr = buildContestSchedule(2027, 4);
      expect(firstRunningWeekAt(apr, t('2027-04-01T06:59:59.999Z'))).toBe(1);
      expect(firstRunningWeekAt(apr, t('2027-04-01T07:00:00Z'))).toBe(2);
      expect(firstRunningWeekAt(apr, t('2027-04-15T06:59:59.999Z'))).toBe(3);
      expect(firstRunningWeekAt(apr, t('2027-04-15T07:00:00Z'))).toBeNull();
    });

    it('November 2027 (GMT, the month after the October change): 08:00Z', () => {
      const nov = buildContestSchedule(2027, 11);
      expect(firstRunningWeekAt(nov, t('2027-11-08T07:59:59.999Z'))).toBe(2);
      expect(firstRunningWeekAt(nov, t('2027-11-08T08:00:00Z'))).toBe(3);
      expect(firstRunningWeekAt(nov, t('2027-11-15T08:00:00Z'))).toBeNull();
    });
  });
});

describe('deriveCalendarState with weeks that did not run', () => {
  const rounds = (notRun: number[]) => [1, 2, 3].map((n) => ({ weekNumber: n, forfeited: false, notRun: notRun.includes(n) }));

  it('an ordinary contest is unchanged: upcoming until week 1 opens', () => {
    expect(deriveCalendarState(NOV, rounds([]), 0, t('2026-11-01T07:59:59Z'))).toEqual({
      kind: 'upcoming',
      opensAt: NOV.weeks[0].opensAt,
    });
    expect(deriveCalendarState(NOV, rounds([]), 0, t('2026-11-01T08:00:00Z')).kind).toBe('week_entries');
  });

  it('created on day 3 (week 1 did not run): upcoming with WEEK 2\'s opening through the whole of week 1, then week 2 as usual', () => {
    const r = rounds([1]);
    for (const now of ['2026-11-01T08:00:00Z', '2026-11-03T12:00:00Z', '2026-11-05T12:00:00Z', '2026-11-07T20:00:00Z', '2026-11-08T07:59:59Z']) {
      expect(deriveCalendarState(NOV, r, 0, t(now))).toEqual({ kind: 'upcoming', opensAt: NOV.weeks[1].opensAt });
    }
    expect(deriveCalendarState(NOV, r, 0, t('2026-11-08T08:00:00Z'))).toMatchObject({ kind: 'week_entries', weekNumber: 2 });
  });

  it('created on day 9 (weeks 1 and 2 did not run): upcoming with WEEK 3\'s opening, never "between weeks", never forfeited', () => {
    const r = rounds([1, 2]);
    for (const now of ['2026-11-09T12:00:00Z', '2026-11-12T12:00:00Z', '2026-11-14T20:00:00Z', '2026-11-15T07:59:59Z']) {
      expect(deriveCalendarState(NOV, r, 0, t(now))).toEqual({ kind: 'upcoming', opensAt: NOV.weeks[2].opensAt });
    }
    expect(deriveCalendarState(NOV, r, 0, t('2026-11-15T08:00:00Z'))).toMatchObject({ kind: 'week_entries', weekNumber: 3 });
    expect(deriveCalendarState(NOV, r, 0, t('2026-11-19T00:00:00Z'))).toMatchObject({ kind: 'week_voting', weekNumber: 3 });
    expect(deriveCalendarState(NOV, r, 0, t('2026-11-21T20:00:00Z'))).toMatchObject({ kind: 'between_weeks', afterWeek: 3, nextWeek: 4 });
    expect(deriveCalendarState(NOV, r, 3, t('2026-11-22T08:00:00Z')).kind).toBe('final_upload');
    expect(deriveCalendarState(NOV, r, 3, t('2026-11-25T00:00:00Z')).kind).toBe('final_live');
    expect(deriveCalendarState(NOV, r, 3, t('2026-12-01T00:00:00Z')).kind).toBe('completed');
  });
});

describe('finalists come from the weeks that ran, and a week that did not run counts as decided', () => {
  const winners = (...ids: string[]) => ids.map((userId, i) => ({ userId, position: i + 1 }));
  const lateCycle = (week3Status: string, week3Winners = winners('u7', 'u8', 'u9')) => ({
    finalistsFrozenAt: null,
    finalists: [],
    rounds: [
      { weekNumber: 1, status: ROUND_STATUS_NOT_RUN, winners: [] },
      { weekNumber: 2, status: ROUND_STATUS_NOT_RUN, winners: [] },
      { weekNumber: 3, status: week3Status, winners: week3Winners },
    ],
  });

  it('only week 3 ran: its three winners are the finalists (fewer than nine)', () => {
    expect(resolveFinalistUserIds(lateCycle('judged'))).toEqual(['u7', 'u8', 'u9']);
  });

  it('week 3 undecided: not knowable yet', () => {
    expect(resolveFinalistUserIds(lateCycle('voting'))).toEqual([]);
  });

  it('week 3 forfeited (no winners) after two that did not run: no finalists, so no final', () => {
    expect(resolveFinalistUserIds(lateCycle('judged', []))).toEqual([]);
  });

  it('weeks 2 and 3 ran (created on day 3): winners of both, distinct, in podium order', () => {
    const c = {
      finalistsFrozenAt: null,
      finalists: [],
      rounds: [
        { weekNumber: 1, status: ROUND_STATUS_NOT_RUN, winners: [] },
        { weekNumber: 2, status: 'judged', winners: winners('u4', 'u5', 'u6') },
        { weekNumber: 3, status: 'judged', winners: winners('u4', 'u8', 'u9') },
      ],
    };
    expect(resolveFinalistUserIds(c)).toEqual(['u4', 'u5', 'u6', 'u8', 'u9']);
  });

  it('isWeeklyRoundDecided: judged and not_run are decided; open and voting are not', () => {
    expect(['judged', 'not_run'].map(isWeeklyRoundDecided)).toEqual([true, true]);
    expect(['open', 'voting'].map(isWeeklyRoundDecided)).toEqual([false, false]);
  });
});

describe('locking after launch: "launch" is the first week that runs', () => {
  it('a contest created on day 9 is fully editable until week 3 opens; the not-run weeks have nothing to edit', () => {
    const day9 = t('2026-11-09T12:00:00Z');
    const e = computeEditability(NOV, day9, [1, 2]);
    expect(e.beforeLaunch).toBe(true);
    expect(e.minimumTally).toBe(true);
    expect(e.taskByWeek).toEqual({ 1: false, 2: false, 3: true, 4: true });
    expect(e.watchLimitByWeek).toEqual({ 1: false, 2: false, 3: true });
  });

  it('from 08:00 on day 15 it has launched: tally and week-3 settings lock; the week-4 settings lock at day 22 as today', () => {
    const e = computeEditability(NOV, t('2026-11-15T08:00:00Z'), [1, 2]);
    expect(e).toMatchObject({ beforeLaunch: false, minimumTally: false, placementPoints: false, followersExcludedWeek4: true });
    expect(e.taskByWeek[3]).toBe(false);
    expect(computeEditability(NOV, t('2026-11-22T08:00:00Z'), [1, 2]).followersExcludedWeek4).toBe(false);
  });

  it('with no weeks missing it is exactly the old rule', () => {
    expect(computeEditability(NOV, t('2026-11-01T08:00:00Z'))).toEqual(computeEditability(NOV, t('2026-11-01T08:00:00Z'), []));
    expect(computeEditability(NOV, t('2026-11-01T07:59:59Z')).beforeLaunch).toBe(true);
  });
});

describe('admin warnings for the current month', () => {
  const none = new Set<string>();
  const warn = (now: string, existing: string[] = []) =>
    computeAdminContestWarnings({ now: t(now), existingMonthKeys: new Set(existing), lastSweepAt: undefined });

  it('before 08:00 on day 1 the day-1 reminder covers it; the late-start warning is not shown', () => {
    expect(warn('2026-11-01T07:00:00Z').currentMonthMissing).toBeNull();
    expect(warn('2026-11-01T07:00:00Z').nextMonthMissing).toEqual({ monthKey: '2026-11' });
  });

  it('from 08:00 on day 1 until the cutoff: it can still be started, naming the week it would begin with (from the real clock)', () => {
    expect(warn('2026-11-01T08:00:00Z').currentMonthMissing).toEqual({
      monthKey: '2026-11',
      cutoffPassed: false,
      firstWeek: 2,
      cutoffAt: '2026-11-15T08:00:00.000Z',
    });
    expect(warn('2026-11-08T07:59:59Z').currentMonthMissing).toMatchObject({ cutoffPassed: false, firstWeek: 2 });
    expect(warn('2026-11-08T08:00:00Z').currentMonthMissing).toMatchObject({ cutoffPassed: false, firstWeek: 3 });
    expect(warn('2026-11-15T07:59:59Z').currentMonthMissing).toMatchObject({ cutoffPassed: false, firstWeek: 3 });
  });

  it('from the cutoff on: the cutoff has passed', () => {
    expect(warn('2026-11-15T08:00:00Z').currentMonthMissing).toEqual({
      monthKey: '2026-11',
      cutoffPassed: true,
      cutoffAt: '2026-11-15T08:00:00.000Z',
    });
    expect(warn('2026-11-28T12:00:00Z').currentMonthMissing).toMatchObject({ cutoffPassed: true });
  });

  it('the day-20 "next month" warning is unchanged and independent', () => {
    const w = warn('2026-11-20T12:00:00Z', ['2026-11']);
    expect(w.nextMonthMissing).toEqual({ monthKey: '2026-12' });
    expect(w.currentMonthMissing).toBeNull();
  });

  it('no warning once the month has a contest', () => {
    expect(warn('2026-11-09T12:00:00Z', ['2026-11']).currentMonthMissing).toBeNull();
    expect(none.size).toBe(0);
  });

  it('follows BST: October 2027 cutoff is 07:00Z', () => {
    expect(currentMonthMissingWarning('2027-10', t('2027-10-15T06:59:59.999Z'))).toMatchObject({ cutoffPassed: false, firstWeek: 3 });
    expect(currentMonthMissingWarning('2027-10', t('2027-10-15T07:00:00Z'))).toMatchObject({ cutoffPassed: true });
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// The notification plan
// ---------------------------------------------------------------------------------------------------------------------

describe('notifications for a late-start contest', () => {
  const round = (week: number, over: Partial<PlannerRound> = {}): PlannerRound => ({
    id: `round-${week}`,
    weekNumber: week,
    status: 'open',
    judgedAt: null,
    winnerUserIds: [],
    ...over,
  });
  // Created on day 9: weeks 1 and 2 did not run.
  const late = (over: Partial<PlannerCycle> = {}): PlannerCycle => ({
    id: 'cycle-1',
    startsAt: t('2026-11-15T08:00:00Z'),
    status: 'active',
    crownedAt: null,
    rounds: [round(1, { status: 'not_run' }), round(2, { status: 'not_run' }), round(3)],
    ...over,
  });
  const dueAt = (c: PlannerCycle, now: string) => planContestNotifications([c], t(now)).map((p) => `${p.event}${p.week ? `:${p.week}` : ''}`);

  it('sends nothing for a week that did not run at any moment of that week: no week opens, votes closing, result or forfeit', () => {
    // every 20 minutes across weeks 1 and 2 (days 1 to 14), well inside every catch-up window
    for (let ms = t('2026-11-01T00:00:00Z').getTime(); ms < t('2026-11-15T08:00:00Z').getTime(); ms += 20 * 60 * 1000) {
      expect(planContestNotifications([late()], new Date(ms))).toEqual([]);
    }
  });

  it('the first running week sends its "week opens" as usual, to everyone, and its reminder at 19:00 on day 21', () => {
    expect(dueAt(late(), '2026-11-15T08:00:00Z')).toEqual(['week_opens:3']);
    expect(dueAt(late(), '2026-11-21T19:30:00Z')).toEqual(['votes_closing:3']);
  });

  it('week 3\'s result, then the finalist notice, follow as usual; the other weeks add nothing', () => {
    const judged = late({
      rounds: [
        round(1, { status: 'not_run' }),
        round(2, { status: 'not_run' }),
        round(3, { status: 'judged', judgedAt: t('2026-11-21T20:00:00Z'), winnerUserIds: ['u7', 'u8', 'u9'] }),
      ],
    });
    expect(dueAt(judged, '2026-11-21T20:00:00Z').sort()).toEqual(['finalist', 'week_result:3']);
    // at the final's opening the week-3 notices are still inside their catch-up window; the new one is week 4's opening
    expect(dueAt(judged, '2026-11-22T08:00:00Z')).toContain('week_opens:4');
    expect(dueAt(judged, '2026-11-22T08:00:00Z').filter((e) => /:[12]$/.test(e))).toEqual([]);
  });

  it('a late-start contest created on day 3 (only week 1 did not run) still sends weeks 2 and 3', () => {
    const c: PlannerCycle = { ...late(), startsAt: t('2026-11-08T08:00:00Z'), rounds: [round(1, { status: 'not_run' }), round(2), round(3)] };
    expect(dueAt(c, '2026-11-01T08:30:00Z')).toEqual([]);
    expect(dueAt(c, '2026-11-08T08:00:00Z')).toEqual(['week_opens:2']);
    expect(dueAt(c, '2026-11-15T08:00:00Z')).toEqual(['week_opens:3']);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// The lifecycle sweep
// ---------------------------------------------------------------------------------------------------------------------

describe('ContestLifecycleService with weeks that did not run', () => {
  function setup(roundStatuses: Record<number, string>) {
    const prisma = {
      contestCycle: {
        findMany: jest.fn().mockResolvedValue([{ id: 'c1' }]),
        findUnique: jest.fn().mockResolvedValue({ id: 'c1', monthKey: '2026-11', finalistsSelectedAt: null }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      contestRound: {
        findUnique: jest.fn(async ({ where }: { where: { cycleId_weekNumber: { weekNumber: number } } }) => {
          const status = roundStatuses[where.cycleId_weekNumber.weekNumber];
          return status ? { id: `r${where.cycleId_weekNumber.weekNumber}`, status } : null;
        }),
        findMany: jest.fn(async () =>
          [1, 2, 3].map((n) => ({
            status: roundStatuses[n],
            judgedAt: roundStatuses[n] === 'judged' ? new Date('2026-11-21T20:00:00Z') : null,
          })),
        ),
      },
    };
    const service = new ContestLifecycleService(prisma as never, { now: () => new Date() });
    const closePhase1 = jest.spyOn(service, 'closePhase1').mockResolvedValue('ranked');
    const lockWeek = jest.spyOn(service, 'lockWeek').mockResolvedValue(true);
    // the later steps are exercised elsewhere; here they are stubs so only the weekly loop and the stamp are under test
    jest.spyOn(service as never, 'freezeFinalists').mockResolvedValue(undefined as never);
    jest.spyOn(service as never, 'reveal').mockResolvedValue(false as never);
    jest.spyOn(service as never, 'complete').mockResolvedValue(false as never);
    return { service, prisma, closePhase1, lockWeek };
  }

  it('never closes Phase 1, forfeits, locks, awards or notifies for a not-run week, even long after its calendar time', async () => {
    const { service, closePhase1, lockWeek } = setup({ 1: 'not_run', 2: 'not_run', 3: 'open', 4: 'open' });
    // 21 Nov 20:00Z: past week 1 and 2's Phase 1 ends and locks, and week 3's Phase 1 end
    const result = await service.runOnce(t('2026-11-21T20:00:00Z'));
    expect(closePhase1).toHaveBeenCalledTimes(1);
    expect(closePhase1.mock.calls[0][0]).toBe('r3');
    expect(lockWeek).not.toHaveBeenCalled(); // week 3 is still 'open' as read, so only its Phase 1 close runs
    expect(result.weeksForfeited).toBe(0);
  });

  it('a not-run week at its lock instant does nothing; the running week locks as usual', async () => {
    const { service, closePhase1, lockWeek } = setup({ 1: 'not_run', 2: 'not_run', 3: 'voting', 4: 'open' });
    const result = await service.runOnce(t('2026-11-21T20:00:00Z'));
    expect(closePhase1).not.toHaveBeenCalled();
    expect(lockWeek).toHaveBeenCalledTimes(1);
    expect(lockWeek.mock.calls[0][0]).toBe('r3');
    expect(result.weeksLocked).toBe(1);
  });

  it('the finalist stamp is taken once the one running week is judged (not-run weeks count as decided), and is idempotent', async () => {
    const { service, prisma } = setup({ 1: 'not_run', 2: 'not_run', 3: 'judged', 4: 'open' });
    const first = await service.runOnce(t('2026-11-21T20:00:01Z'));
    expect(first.finalistsSelected).toBe(1);
    expect(prisma.contestCycle.updateMany).toHaveBeenCalledWith({
      where: { id: 'c1', finalistsSelectedAt: null },
      // the decision instant of the week that ran, not a not-run week (judgedAt null)
      data: { finalistsSelectedAt: new Date('2026-11-21T20:00:00Z') },
    });
    // a repeat tick: the claim matches nothing, so nothing is counted twice
    prisma.contestCycle.updateMany.mockResolvedValue({ count: 0 });
    expect((await service.runOnce(t('2026-11-21T20:01:01Z'))).finalistsSelected).toBe(0);
  });

  it('no finalist stamp while the running week is undecided', async () => {
    const { service, prisma } = setup({ 1: 'not_run', 2: 'not_run', 3: 'voting', 4: 'open' });
    await service.runOnce(t('2026-11-20T12:00:00Z'));
    expect(prisma.contestCycle.updateMany).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// The read model: not-run weeks, and finalRanking only while the final is live (clean-up A)
// ---------------------------------------------------------------------------------------------------------------------

describe('ContestReadModel', () => {
  const dates = (week: number) => ({
    opensAt: NOV.weeks[week - 1]?.opensAt ?? NOV.final.opensAt,
    closesAt: NOV.weeks[week - 1]?.votesLockAt ?? NOV.final.revealAt,
    judgedAt: null,
    viewWatchLimitSeconds: null,
    forfeited: false,
    forfeitReason: null,
    winners: [],
  });
  const user = (username: string) => ({ username, displayName: 'Hidden Real Name' });

  function lateCycle(over: Record<string, unknown> = {}) {
    return {
      id: 'c1',
      title: 'November Challenge',
      description: null,
      monthKey: '2026-11',
      status: 'active',
      startsAt: NOV.weeks[2].opensAt,
      endsAt: NOV.final.monthEndAt,
      finalOpenedAt: null,
      crownedAt: null,
      followersExcludedWeek4: false,
      finalistsFrozenAt: null,
      finalists: [],
      standings: [],
      rounds: [
        { id: 'r1', weekNumber: 1, status: 'not_run', task: null, ...dates(1) },
        { id: 'r2', weekNumber: 2, status: 'not_run', task: null, ...dates(2) },
        { id: 'r3', weekNumber: 3, status: 'open', task: 'Finishing', ...dates(3) },
        { id: 'r4', weekNumber: 4, status: 'open', task: 'Best goal', ...dates(4) },
      ],
      ...over,
    };
  }

  function model(entries: unknown[] = []) {
    const prisma = {
      guardian: { findMany: jest.fn().mockResolvedValue([]) },
      contestEntry: { findMany: jest.fn().mockResolvedValue(entries) },
      contestEngagement: { findMany: jest.fn().mockResolvedValue([]) },
    };
    return { rm: new ContestReadModel(prisma as never), prisma };
  }

  it('carries the weeks that did not run as a plain list, never as forfeits, with the upcoming state of the first running week', async () => {
    const { rm } = model();
    const parts = await rm.build(lateCycle() as never, t('2026-11-10T12:00:00Z'), 'public');
    expect(parts.notRunWeeks).toEqual([1, 2]);
    expect(parts.forfeitedWeeks).toEqual([]);
    expect(parts.calendarState).toEqual({ kind: 'upcoming', opensAt: NOV.weeks[2].opensAt });
    expect(parts.rounds.map((r) => [r.weekNumber, r.notRun, r.forfeited])).toEqual([
      [1, true, false],
      [2, true, false],
      [3, false, false],
      [4, false, false],
    ]);
    expect(parts.weeklyWinners).toEqual([]);
    expect(parts.finalOutcome).toBe('pending');
  });

  it('an ordinary contest has no not-run weeks', async () => {
    const { rm } = model();
    const c = lateCycle({
      rounds: [1, 2, 3, 4].map((n) => ({ id: `r${n}`, weekNumber: n, status: 'open', task: 'x', ...dates(n) })),
    });
    expect((await rm.build(c as never, t('2026-11-02T12:00:00Z'), 'public')).notRunWeeks).toEqual([]);
  });

  it('the phase counts a not-run week as decided: one running week judged is "all three decided"', async () => {
    const { rm } = model();
    const c = lateCycle({
      rounds: lateCycle().rounds.map((r) => (r.weekNumber === 3 ? { ...r, status: 'judged', judgedAt: NOV.weeks[2].votesLockAt } : r)),
    });
    expect((await rm.build(c as never, t('2026-11-22T12:00:00Z'), 'public')).phase).toBe('weeks_1_3');
  });

  describe('finalRanking (clean-up A): only while the final is live', () => {
    // Week 3 is the one week that ran, and u1 won it, so there is a finalist and a final.
    const week3Judged = () =>
      lateCycle().rounds.map((r) =>
        r.weekNumber === 3
          ? {
              ...r,
              status: 'judged',
              judgedAt: NOV.weeks[2].votesLockAt,
              winners: [{ position: 1, userId: 'u1', entryId: 'w1', user: user('first_one'), entry: { postId: 'wp1' } }],
            }
          : r,
      );
    const entry = { id: 'e1', postId: 'p1', userId: 'u1', submittedAt: t('2026-11-23T10:00:00Z'), finalTally: 7, finalRank: 1, user: user('first_one') };
    const liveCycle = () => lateCycle({ status: 'final', rounds: week3Judged() });
    const endedCycle = (standings: unknown[]) => lateCycle({ status: 'completed', standings, rounds: week3Judged() });

    it('while the final is live (day 25 to the month end) a member gets each finalist\'s points', async () => {
      const { rm } = model([entry]);
      const parts = await rm.build(liveCycle() as never, t('2026-11-26T12:00:00Z'), 'public');
      expect(parts.finalRanking).toEqual([expect.objectContaining({ rank: 1, publicName: 'first_one', points: 0 })]);
    });

    it('for an ended month the response carries none, so the admin-only minimum tally cannot be inferred', async () => {
      const { rm, prisma } = model([entry]);
      const winners = await rm.build(endedCycle([{ position: 1, userId: 'u1', user: user('first_one') }]) as never, t('2026-12-02T12:00:00Z'), 'public');
      expect(winners.finalRanking).toBeNull();
      const noWinner = await rm.build(endedCycle([]) as never, t('2026-12-02T12:00:00Z'), 'public');
      expect(noWinner.finalRanking).toBeNull();
      expect(noWinner.finalOutcome).toBe('no_winner');
      // not even loaded
      expect(prisma.contestEntry.findMany).not.toHaveBeenCalled();
    });

    it('is also null before the reveal, and an admin still sees the stored result of an ended month', async () => {
      const { rm } = model([entry]);
      expect((await rm.build(liveCycle() as never, t('2026-11-23T12:00:00Z'), 'public')).finalRanking).toBeNull();
      const adminView = await rm.build(endedCycle([{ position: 1, userId: 'u1', user: user('first_one') }]) as never, t('2026-12-02T12:00:00Z'), 'admin');
      expect(adminView.finalRanking).toEqual([expect.objectContaining({ rank: 1, points: 7 })]);
    });
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Entry and vote guards
// ---------------------------------------------------------------------------------------------------------------------

describe('a week that did not run is never open', () => {
  it('submitEntry refuses it even while its calendar window is "now" (a contest created on day 3 has no week 1)', async () => {
    const prisma = {
      contestCycle: { findUnique: jest.fn().mockResolvedValue({ id: 'cy', monthKey: '2026-11' }) },
      contestRound: { findUnique: jest.fn().mockResolvedValue({ id: 'r1', status: 'not_run' }) },
      post: { findUnique: jest.fn() },
    };
    const service = Object.create(ContestService.prototype) as ContestService;
    Object.assign(service as unknown as Record<string, unknown>, { prisma });
    await expect(service.submitEntry('me', 'p1', t('2026-11-03T12:00:00Z'))).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'contest_entries_closed' }),
    });
    expect(prisma.post.findUnique).not.toHaveBeenCalled();
  });

  it('a vote on an entry of a not-run round is refused as not votable, even inside week 1\'s voting window', async () => {
    const prisma = {
      contestEntry: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'e1',
          roundId: 'r1',
          qualified: true,
          round: { weekNumber: 1, status: 'not_run', forfeited: false, cycle: { monthKey: '2026-11' } },
        }),
      },
    };
    const service = new ContestVotingService(prisma as never, {} as never, { now: () => new Date() });
    await expect(service.castVote('v1', 'e1', t('2026-11-06T12:00:00Z'))).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'contest_entry_not_votable' }),
    });
    await expect(service.retractVote('v1', 'e1', t('2026-11-06T12:00:00Z'))).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'contest_entry_not_votable' }),
    });
  });

  it('GET /contest/rounds/:id/entries lists nothing for a not-run round and carries no vote count', async () => {
    const cycle = {
      id: 'c1',
      title: 'T',
      description: null,
      monthKey: '2026-11',
      status: 'active',
      startsAt: NOV.weeks[2].opensAt,
      endsAt: NOV.final.monthEndAt,
      finalOpenedAt: null,
      crownedAt: null,
      followersExcludedWeek4: false,
      finalistsFrozenAt: null,
      finalists: [],
      standings: [],
      rounds: [
        { id: 'r1', weekNumber: 1, status: 'not_run', task: null, opensAt: NOV.weeks[0].opensAt, closesAt: NOV.weeks[0].votesLockAt, judgedAt: null, viewWatchLimitSeconds: null, forfeited: false, forfeitReason: null, winners: [] },
        { id: 'r3', weekNumber: 3, status: 'open', task: 'x', opensAt: NOV.weeks[2].opensAt, closesAt: NOV.weeks[2].votesLockAt, judgedAt: null, viewWatchLimitSeconds: 10, forfeited: false, forfeitReason: null, winners: [] },
      ],
    };
    const prisma = {
      contestRound: { findUnique: jest.fn().mockResolvedValue({ id: 'r1', weekNumber: 1, status: 'not_run', forfeited: false, cycle }) },
      contestEntry: { findMany: jest.fn() },
      contestVote: { groupBy: jest.fn(), findFirst: jest.fn().mockResolvedValue(null) },
      guardian: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new ContestService(prisma as never, {} as never, new ContestReadModel(prisma as never), { now: () => new Date() });
    const res = await service.listRoundEntries('r1', 'me', {} as never, t('2026-11-10T12:00:00Z'));
    expect(res.items).toEqual([]);
    expect(prisma.contestEntry.findMany).not.toHaveBeenCalled();
    expect(prisma.contestVote.groupBy).not.toHaveBeenCalled();
  });
});
