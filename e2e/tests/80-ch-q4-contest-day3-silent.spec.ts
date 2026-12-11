import { test, expect } from '@playwright/test';
import { restartApi } from '../support/api-process';
import { type ContestMember } from '../support/contest-clock';
import { createMembers, seedVideoPost, waitForCycleStatus } from '../support/contest-journey';
import { db } from '../support/helpers';
import {
  afterSweep,
  arrives,
  at,
  cycleFor,
  enter,
  expectNoForfeitPopup,
  london,
  memberGet,
  noticesOf,
  oneMoreTick,
  postCycle,
  shot,
  signIn,
  vote,
  type LateCycle,
} from '../support/late-start';

// CH-Q4 task 3 (day 3). A contest made on day 3 has no week 1: no notification, no forfeit, no points, no row.

const MONTH = '2027-06';
const day = (d: number, time: string) => london(`2027-06-${String(d).padStart(2, '0')}T${time}`);
const OPENS_2 = day(8, '08:00');

test.describe.configure({ mode: 'serial' });

let m: ContestMember[];
let cycle: LateCycle;

const nothingSent = async () => {
  for (const member of m) expect(await noticesOf(member)).toEqual([]);
};

test.describe('CH-Q4 a day-3 creation: week 1 stays silent', () => {
  test.beforeAll(async () => {
    test.setTimeout(600_000);
    await db().contestCycle.deleteMany({});
    m = await createMembers(3);
    await db().notification.deleteMany({ where: { userId: { in: m.map((x) => x.userId) } } });
    await at(day(3, '12:00'));
    const res = await postCycle(MONTH, [2, 3]);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    cycle = await cycleFor(MONTH);
  });
  test.afterAll(async () => {
    test.setTimeout(300_000);
    await db().contestCycle.deleteMany({});
    await restartApi({});
  });

  test('day 3: upcoming week 2, no pop-up, no weekly winners yet, week 1 entry refused', async ({ page }) => {
    test.setTimeout(600_000);
    const current = await memberGet(m[0], '/contest/current');
    expect(current.calendarState).toEqual({ kind: 'upcoming', opensAt: OPENS_2.toISOString() });
    expect(current.notRunWeeks).toEqual([1]);
    const refused = await enter(m[0], await seedVideoPost(m[0], day(3, '11:00'), 'week1'));
    expect(refused.body.code).toBe('contest_entries_closed');

    await signIn(page, m[0]);
    await expectNoForfeitPopup(page);
    await page.goto('/contest');
    await expect(page.getByRole('heading', { name: 'Week 2 opens at 08:00' })).toBeVisible();
    await page.goto('/leaderboard?tab=contest');
    const body = page.locator('body');
    await expect(body).toContainText('No weekly winners yet this month.');
    await expect(body).not.toContainText('Forfeited');
    await expect(body).not.toContainText(/Week 1\b/);
    await shot(page, 'day3-leaderboard');
  });

  test('day 7 19:00 and 20:00: no reminder, result or forfeit for week 1; vote refused', async () => {
    test.setTimeout(900_000);
    await at(day(7, '19:01'));
    const postId = await seedVideoPost(m[1], day(3, '11:00'), 'forced');
    const forced = await db().contestEntry.create({
      data: { cycleId: cycle.id, roundId: cycle.roundId(1), postId, userId: m[1].userId, submittedAt: day(3, '11:00'), pinnedUntil: day(30, '23:00'), qualified: true },
      select: { id: true },
    });
    const noVote = await vote(m[2], forced.id);
    expect(noVote.body.code).toBe('contest_entry_not_votable');
    await db().contestEntry.delete({ where: { id: forced.id } });
    await afterSweep();
    await nothingSent();

    await at(day(7, '20:01'));
    await oneMoreTick();
    await afterSweep();
    await nothingSent();
    expect((await memberGet(m[0], '/contest/current')).forfeitedWeeks).toEqual([]);
    expect(await db().contestRound.count({ where: { cycleId: cycle.id, forfeited: true } })).toBe(0);
  });

  test('day 8 08:00: only week 2 opens', async () => {
    test.setTimeout(900_000);
    await at(day(8, '08:01'));
    await afterSweep();
    for (const member of m) await arrives(member, 'contest_week_opens:2');
    for (const member of m) expect(await noticesOf(member)).toEqual(['contest_week_opens:2']);
  });

  test('month end: the past page says "Week 1 did not run." and does not list it', async ({ page }) => {
    test.setTimeout(900_000);
    await at(london('2027-07-01T02:00'));
    await waitForCycleStatus({ id: cycle.id, monthKey: MONTH, roundId: cycle.roundId }, 'completed');
    for (const member of m) expect((await noticesOf(member)).filter((n) => n.endsWith(':1'))).toEqual([]);
    await signIn(page, m[0]);
    await page.goto(`/contest/past/${cycle.id}`);
    await expect(page.getByTestId('past-not-run')).toHaveText('Week 1 did not run.');
    await expect(page.getByRole('heading', { name: 'Week 1', exact: true })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Week 2' })).toBeVisible();
    await shot(page, 'past-month-day3');
  });
});
