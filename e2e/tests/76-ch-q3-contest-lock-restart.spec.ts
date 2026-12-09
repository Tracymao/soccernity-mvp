import { test, expect } from '@playwright/test';
import { api, db, getAdminToken } from '../support/helpers';
import { restartApi, stopApi } from '../support/api-process';
import { scheduleFor, waitFor, type ContestMember } from '../support/contest-clock';
import {
  activate,
  createJourneyCycle,
  createMembers,
  freshToken,
  seedPodiumVotes,
  seedWeeklyEntry,
  waitForRoundStatus,
  type JourneyCycle,
} from '../support/contest-journey';

// CH-Q3 (QA). The API is killed around the day-7 and day-14 20:00 locks and started again: no award twice, none
// missing. The lifecycle runs on the minute by the real clock, so week 1's API is killed just BEFORE the tick that
// would lock, and week 2's just AFTER the winners appear. A kill in the middle of the transaction cannot be timed
// from outside. Then a moderator removes a winning entry and the new first place gets 500.

const MONTH = '2027-07';
const sched = scheduleFor(MONTH);

test.describe.configure({ mode: 'serial' });

let m: ContestMember[];
let cycle: JourneyCycle;
const entry: Record<number, string[]> = {};

const winnersOf = async (week: number) =>
  (
    await db().contestRoundWinner.findMany({
      where: { roundId: cycle.roundId(week) },
      orderBy: { position: 'asc' },
      select: { entryId: true },
    })
  ).map((w: any) => w.entryId);

/** Live (not revoked) weekly-win points per member 0-2 for one week, and the number of live rows. */
async function awards(week: number) {
  const rows = await db().pointsLedgerEntry.findMany({
    where: { source: 'contest_weekly_win', refId: cycle.roundId(week), revokedAt: null },
    select: { userId: true, quarterPoints: true },
  });
  return {
    rows: rows.length,
    points: [0, 1, 2].map(
      (i) => rows.filter((r: any) => r.userId === m[i].userId).reduce((s: number, r: any) => s + r.quarterPoints, 0) / 4,
    ),
  };
}

const winNotices = (i: number) => db().notification.count({ where: { userId: m[i].userId, type: 'contest_win' } });

/** Waits out one full lifecycle tick. */
const oneMoreTick = () => new Promise((r) => setTimeout(r, 70_000));

test.describe('CH-Q3 Contest restart around the lock', () => {
  test.beforeAll(async () => {
    test.setTimeout(600_000);
    await db().contestCycle.deleteMany({});
    m = await createMembers(6);
    cycle = await createJourneyCycle(MONTH);
    for (const week of [1, 2] as const) {
      entry[week] = [];
      for (let i = 0; i < 3; i++) entry[week].push(await seedWeeklyEntry(cycle, week, m[i], i));
      await seedPodiumVotes(cycle, week, m, (i) => entry[week][i], [0, 1, 2]);
    }
    await activate(cycle);
  });
  test.afterAll(async () => {
    test.setTimeout(300_000);
    await db().contestCycle.deleteMany({});
    await restartApi({});
  });

  test('killed just before the lock tick: one award each after the restart', async () => {
    test.setTimeout(900_000);
    const lock = sched.weeks[0].votesLockAt.getTime();
    await restartApi({ iso: new Date(lock - 20 * 60_000).toISOString() });
    await waitForRoundStatus(cycle, 1, 'voting');

    await restartApi({ iso: new Date(lock + 1000).toISOString() });
    const toNextMinute = 60_000 - (Date.now() % 60_000);
    await new Promise((r) => setTimeout(r, Math.max(0, toNextMinute - 300)));
    await stopApi();
    const winnersAtKill = (await winnersOf(1)).length;
    console.log('KILL-BEFORE winners at the kill = %d', winnersAtKill);
    expect([0, 3]).toContain(winnersAtKill); // never a half-written podium

    await restartApi({ iso: new Date(lock + 2 * 60_000).toISOString() });
    await waitForRoundStatus(cycle, 1, 'judged');
    await oneMoreTick();
    expect(await winnersOf(1)).toEqual(entry[1]);
    expect(await awards(1)).toEqual({ rows: 3, points: [500, 300, 150] });
    expect([await winNotices(0), await winNotices(1), await winNotices(2)]).toEqual([1, 1, 1]);
  });

  test('killed just after the lock tick: nothing is awarded again', async () => {
    test.setTimeout(900_000);
    const lock = sched.weeks[1].votesLockAt.getTime();
    await restartApi({ iso: new Date(lock - 20 * 60_000).toISOString() });
    await waitForRoundStatus(cycle, 2, 'voting');

    await restartApi({ iso: new Date(lock + 1000).toISOString() });
    const started = Date.now();
    while ((await winnersOf(2)).length === 0) {
      expect(Date.now() - started, 'the lock never happened').toBeLessThan(150_000);
      await new Promise((r) => setTimeout(r, 50));
    }
    await stopApi();

    await restartApi({ iso: new Date(lock + 2 * 60_000).toISOString() });
    await oneMoreTick();
    expect(await winnersOf(2)).toEqual(entry[2]);
    expect(await awards(2)).toEqual({ rows: 3, points: [500, 300, 150] });
    expect(await awards(1)).toEqual({ rows: 3, points: [500, 300, 150] });
    expect([await winNotices(0), await winNotices(1), await winNotices(2)]).toEqual([2, 2, 2]);
  });

  test('a moderator removes the winning entry: the new first gets 500 and the removed award is reversed', async () => {
    test.setTimeout(600_000);
    const { postId } = await db().contestEntry.findUniqueOrThrow({ where: { id: entry[2][0] }, select: { postId: true } });
    const report = await api('POST', '/reports', {
      token: await freshToken(m[4]),
      body: { targetType: 'post', targetId: postId, reasonCategory: 'harassment_or_bullying', reason: 'QA report' },
    });
    expect([200, 201], JSON.stringify(report.body)).toContain(report.status);
    const act = await api('PATCH', `/admin/moderation/reports/${report.body.id}`, {
      token: await getAdminToken(),
      body: { action: 'content_removed' },
    });
    expect(act.status, JSON.stringify(act.body)).toBe(200);

    await waitFor('re-derive the podium', async () => (await winnersOf(2))[0] === entry[2][1], 150_000);
    expect(await winnersOf(2)).toEqual([entry[2][1], entry[2][2]]);
    expect((await awards(2)).points).toEqual([0, 500, 300]);
    const revoked = await db().pointsLedgerEntry.count({
      where: { source: 'contest_weekly_win', refId: cycle.roundId(2), userId: m[0].userId, revokedAt: { not: null } },
    });
    expect(revoked).toBeGreaterThanOrEqual(1);
    // Week 1 is untouched.
    expect(await awards(1)).toEqual({ rows: 3, points: [500, 300, 150] });
  });
});
