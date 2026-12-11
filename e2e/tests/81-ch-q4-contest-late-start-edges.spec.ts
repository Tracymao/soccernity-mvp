import { test, expect } from '@playwright/test';
import { adminPage } from '../support/admin-ui';
import { restartApi } from '../support/api-process';
import { waitFor, type ContestMember } from '../support/contest-clock';
import { createMembers, freshToken, seedVideoPost, waitForCycleStatus, waitForRoundStatus } from '../support/contest-journey';
import { api, db, getAdminToken } from '../support/helpers';
import {
  at,
  awards,
  cycleFor,
  enter,
  enterFinal,
  london,
  memberGet,
  postCycle,
  roundRows,
  shot,
  signIn,
  vote,
  winnerEntryIds,
  type LateCycle,
} from '../support/late-start';

// CH-Q4 task 4. Clock-change months, a run week with too few entries, no finalists, a minimum tally nobody meets,
// a moderator removal in a late-start month, and the admin banners.

test.describe.configure({ mode: 'serial' });

let m: ContestMember[];

const week3Instant = (month: string, d: number, time: string) => london(`${month}-${String(d).padStart(2, '0')}T${time}`);

/** Creates a day-9 month and enters `count` members in week 3 through the API. */
async function day9Week3(month: string, count: number, extra: Record<string, unknown> = {}) {
  await db().contestCycle.deleteMany({});
  await at(week3Instant(month, 9, '10:00'));
  const res = await postCycle(month, [3], extra);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  const cycle = await cycleFor(month);
  await at(week3Instant(month, 15, '09:00'));
  const entry: string[] = [];
  for (let i = 0; i < count; i++) {
    const r = await enter(m[i], await seedVideoPost(m[i], week3Instant(month, 15, `08:0${i + 1}`), `${month}-${i}`));
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    entry.push((await db().contestEntry.findFirstOrThrow({ where: { roundId: cycle.roundId(3), userId: m[i].userId } })).id);
  }
  return { cycle, entry, journey: { id: cycle.id, monthKey: month, roundId: cycle.roundId } };
}

test.describe('CH-Q4 late-start edge cases', () => {
  test.beforeAll(async () => {
    test.setTimeout(600_000);
    await db().contestCycle.deleteMany({});
    m = await createMembers(10);
  });
  test.afterAll(async () => {
    test.setTimeout(300_000);
    await db().contestCycle.deleteMany({});
    await restartApi({});
  });

  // The UTC instants are written out: March 2027 openings are GMT, October 2027 openings are BST.
  for (const [month, opens] of [
    ['2027-03', ['2027-03-01T08:00:00.000Z', '2027-03-08T08:00:00.000Z', '2027-03-15T08:00:00.000Z']],
    ['2027-10', ['2027-10-01T07:00:00.000Z', '2027-10-08T07:00:00.000Z', '2027-10-15T07:00:00.000Z']],
  ] as const) {
    test(`${month} (a clock-change month): exact 08:00 London on days 8 and 15`, async () => {
      test.setTimeout(900_000);
      await db().contestCycle.deleteMany({});
      const before = (iso: string) => new Date(Date.parse(iso) - 1000);

      await at(before(opens[1]));
      expect((await postCycle(month, [2, 3])).status).toBe(201);
      await db().contestCycle.deleteMany({});

      await at(new Date(opens[1]));
      expect((await postCycle(month, [2, 3])).status).toBe(400);
      expect((await postCycle(month, [3])).status).toBe(201);
      expect((await roundRows(month)).map((r: any) => r.opensAt.toISOString()).slice(0, 3)).toEqual([...opens]);
      expect((await memberGet(m[0], '/contest/current')).calendarState).toEqual({ kind: 'upcoming', opensAt: opens[2] });
      await db().contestCycle.deleteMany({});

      await at(before(opens[2]));
      expect((await postCycle(month, [3])).status).toBe(201);
      await db().contestCycle.deleteMany({});

      await at(new Date(opens[2]));
      const refused = await postCycle(month, [3]);
      expect(refused.body.code).toBe('contest_month_started');
    });
  }

  test('week 3 with two entries is forfeited; no finalist, so no final; weeks 1 and 2 stay unmentioned', async ({ page }) => {
    test.setTimeout(900_000);
    const { cycle, journey } = await day9Week3('2027-09', 2);
    await at(week3Instant('2027-09', 19, '02:00'));
    await waitFor('forfeit week 3', async () => (await db().contestRound.findUnique({ where: { id: cycle.roundId(3) } })).forfeited, 150_000);
    expect((await roundRows('2027-09')).map((r: any) => r.forfeited)).toEqual([false, false, true, false]);
    expect((await memberGet(m[0], '/contest/current')).forfeitedWeeks.map((w: any) => w.weekNumber)).toEqual([3]);

    await signIn(page, m[2]);
    await page.goto('/contest');
    await expect(page.getByTestId('forfeit-popup')).toContainText('Week 3 was forfeited');
    await page.getByRole('button', { name: 'OK' }).click();
    await expect(page.getByTestId('forfeit-popup')).toHaveCount(0);

    await at(week3Instant('2027-09', 22, '10:00'));
    await waitForRoundStatus(journey, 3, 'judged');
    const current = await memberGet(m[0], '/contest/current');
    expect(current.calendarState).toEqual({ kind: 'no_final' });
    expect(current.finalists).toEqual([]);
    expect(current.finalRanking).toBeNull();
    expect((await enterFinal(m[0])).status).toBeGreaterThanOrEqual(403);
    await page.goto('/leaderboard?tab=contest');
    await expect(page.locator('body')).toContainText('No final this month: no weekly winner came through.');
    await expect(page.locator('body')).not.toContainText(/Week [12]\b/);
    await shot(page, 'no-final-leaderboard');
  });

  test('a moderator removes the week 3 winner, then nobody reaches the minimum tally: no winner', async ({ page }) => {
    test.setTimeout(1_800_000);
    const month = '2027-11';
    const { cycle, entry, journey } = await day9Week3(month, 4, { minimumTally: 100 });
    await at(week3Instant(month, 19, '02:00'));
    await waitForRoundStatus(journey, 3, 'voting');
    for (const [voter, target] of [[4, 0], [5, 0], [6, 0], [7, 1], [8, 1], [9, 2]]) {
      expect((await vote(m[voter], entry[target])).status).toBe(200);
    }
    await at(week3Instant(month, 21, '20:01'));
    await waitForRoundStatus(journey, 3, 'judged');
    expect(await winnerEntryIds(cycle.roundId(3))).toEqual(entry.slice(0, 3));

    const { postId } = await db().contestEntry.findUniqueOrThrow({ where: { id: entry[0] } });
    const report = await api('POST', '/reports', {
      token: await freshToken(m[4]),
      body: { targetType: 'post', targetId: postId, reasonCategory: 'harassment_or_bullying', reason: 'QA report' },
    });
    const act = await api('PATCH', `/admin/moderation/reports/${report.body.id}`, { token: await getAdminToken(), body: { action: 'content_removed' } });
    expect(act.status, JSON.stringify(act.body)).toBe(200);
    await waitFor('re-derive the podium', async () => (await winnerEntryIds(cycle.roundId(3)))[0] === entry[1], 150_000);
    const after = await awards('contest_weekly_win', cycle.roundId(3), m.slice(0, 4));
    expect(after.points.slice(0, 3)).toEqual([0, 500, 300]);
    expect((await memberGet(m[4], '/contest/current')).finalists.map((f: any) => f.userId)).not.toContain(m[0].userId);

    await at(week3Instant(month, 22, '10:00'));
    expect((await enterFinal(m[1])).status).toBe(201);
    expect((await enterFinal(m[0])).status).toBe(403);
    await restartApi({ iso: week3Instant(month, 25, '00:01').toISOString(), advance: true });
    await waitForCycleStatus(journey, 'final');
    await at(london('2027-12-01T02:00'));
    await waitForCycleStatus(journey, 'completed');
    expect(await awards('contest_monthly_crown', cycle.id, m)).toMatchObject({ rows: 0 });
    for (const route of ['/contest/current', `/contest/cycles/${cycle.id}`]) {
      const body = await memberGet(m[4], route);
      expect(body.finalRanking, route).toBeNull();
      expect(body.finalOutcome ?? 'no_winner').toBe('no_winner');
    }
    await signIn(page, m[4]);
    await page.goto('/leaderboard?tab=contest');
    await expect(page.locator('body')).toContainText('No winner this month');
    await page.goto(`/contest/past/${cycle.id}`);
    await expect(page.locator('body')).toContainText('No winner this month.');
    await expect(page.getByTestId('past-not-run')).toHaveText('Weeks 1 and 2 did not run.');
    await shot(page, 'no-winner-past');
  });

  test('admin banners: day 1 08:00 to day 15, after the cutoff, and the day-20 banner for next month', async ({ browser }) => {
    test.setTimeout(1_500_000);
    await db().contestCycle.deleteMany({});
    const month = '2028-02';
    const scenes: [string, number | 'closed' | 'none'][] = [
      ['2028-02-01T07:59', 'none'],
      ['2028-02-01T08:00', 2],
      ['2028-02-08T08:00', 3],
      ['2028-02-15T07:59', 3],
      ['2028-02-15T08:00', 'closed'],
      ['2028-02-20T09:00', 'closed'],
    ];
    for (const [wall, expected] of scenes) {
      await at(london(wall));
      const page = await adminPage(browser);
      await page.goto('/contest');
      await page.waitForLoadState('networkidle');
      const open = page.getByTestId('warning-current-month');
      const closed = page.getByTestId('warning-current-month-closed');
      const next = page.getByTestId('warning-next-month');
      if (typeof expected === 'number') {
        await expect(open, wall).toContainText(
          `This month has no contest yet. You can still start it until 08:00 on day 15; it would begin with week ${expected}.`,
        );
        await expect(closed).toHaveCount(0);
      } else if (expected === 'closed') {
        await expect(closed, wall).toHaveText('This month has no contest. The cutoff for starting it has passed.');
        await expect(open).toHaveCount(0);
      } else {
        await expect(next, wall).toContainText('Create the February 2028 contest');
        await expect(open).toHaveCount(0);
      }
      if (wall.includes('-20T')) await expect(next).toContainText('Create the March 2028 contest');
      else if (expected !== 'none') await expect(next).toHaveCount(0);
      await shot(page, `banner-${wall.slice(8, 10)}-${wall.slice(11, 13)}${wall.slice(14)}`);
      await page.context().close();
    }
    // A contest that exists clears the current-month banner.
    await at(london('2028-02-09T10:00'));
    expect((await postCycle(month, [3])).status).toBe(201);
    const page = await adminPage(browser);
    await page.goto('/contest');
    await page.waitForLoadState('networkidle');
    await expect(page.getByTestId('warning-current-month')).toHaveCount(0);
    await page.context().close();
  });
});
