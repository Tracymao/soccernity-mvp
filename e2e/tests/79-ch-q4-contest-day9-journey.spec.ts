import { test, expect, type Page } from '@playwright/test';
import { adminPage } from '../support/admin-ui';
import { restartApi, stopApi } from '../support/api-process';
import { waitFor, type ContestMember } from '../support/contest-clock';
import {
  createMembers,
  freshToken,
  seedVideoPost,
  waitForCycleStatus,
  waitForRoundStatus,
} from '../support/contest-journey';
import { api, db } from '../support/helpers';
import {
  afterSweep,
  arrives,
  at,
  awards,
  cycleFor,
  enter,
  enterFinal,
  expectNoForfeitPopup,
  london,
  memberGet,
  noticesOf,
  oneMoreTick,
  postCycle,
  shot,
  signIn,
  vote,
  winnerEntryIds,
  type LateCycle,
} from '../support/late-start';

// CH-Q4 tasks 2, 3 (day 9) and 5: the founder's example. A contest made on day 9 runs week 3 (from day 15) and the
// final. Members 0-3 enter week 3; 4-9 vote and like. 0, 1 and 2 win it, so they are the finalists.

const MONTH = '2027-05'; // wholly BST
const day = (d: number, time: string) => london(`2027-05-${String(d).padStart(2, '0')}T${time}`);
const OPENS_3 = day(15, '08:00');
const LOCK_3 = day(21, '20:00');

test.describe.configure({ mode: 'serial' });

let m: ContestMember[];
let cycle: LateCycle;
const entry: string[] = [];

const nothingSent = async () => {
  for (const member of m) expect(await noticesOf(member)).toEqual([]);
};
const count = async (member: ContestMember, notice: string) => (await noticesOf(member)).filter((n) => n === notice).length;

/** Both public reads carry the final ranking only while the final is live (task 5). */
async function finalRankings(): Promise<unknown[]> {
  return [(await memberGet(m[4], '/contest/current')).finalRanking, (await memberGet(m[4], `/contest/cycles/${cycle.id}`)).finalRanking];
}

/** No count leaves the entries endpoint for a member; voteCount only for a weekly round in or after voting. */
async function expectNoCounts(week: number, votes: boolean): Promise<void> {
  const body = await memberGet(m[4], `/contest/rounds/${cycle.roundId(week)}/entries`);
  for (const item of body.items) {
    expect(item).not.toHaveProperty('likeCount');
    expect(item).not.toHaveProperty('commentCount');
    if (!votes) expect(item.voteCount ?? null).toBeNull();
  }
}

async function composer(page: Page): Promise<void> {
  await page.goto('/community?compose=contest');
  await expect(page.getByRole('tab', { name: /Contest/ })).toBeVisible();
}

test.describe('CH-Q4 a day-9 creation through to the final', () => {
  test.beforeAll(async () => {
    test.setTimeout(600_000);
    await db().contestCycle.deleteMany({});
    m = await createMembers(10);
    await db().notification.deleteMany({ where: { userId: { in: m.map((x) => x.userId) } } });
    await at(day(9, '10:00'));
    const res = await postCycle(MONTH, [3]);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    cycle = await cycleFor(MONTH);
  });
  test.afterAll(async () => {
    test.setTimeout(300_000);
    await db().contestCycle.deleteMany({});
    await restartApi({});
  });

  test('day 9: upcoming week 3, entries refused, no pop-up, no weekly winners yet', async ({ page }) => {
    test.setTimeout(600_000);
    const current = await memberGet(m[0], '/contest/current');
    expect(current.calendarState).toEqual({ kind: 'upcoming', opensAt: OPENS_3.toISOString() });
    expect(current.notRunWeeks).toEqual([1, 2]);
    expect(current.forfeitedWeeks).toEqual([]);
    expect(current.finalRanking).toBeNull();

    const refused = await enter(m[0], await seedVideoPost(m[0], day(9, '09:00'), 'too-early'));
    expect(refused.status).toBe(409);
    expect(refused.body.code).toBe('contest_entries_closed');
    for (const week of [1, 2]) {
      expect((await memberGet(m[0], `/contest/rounds/${cycle.roundId(week)}/entries`)).items).toEqual([]);
    }

    await signIn(page, m[0]);
    await expectNoForfeitPopup(page);
    await page.goto('/contest');
    await expect(page.getByRole('heading', { name: 'Week 3 opens at 08:00' })).toBeVisible();
    await shot(page, 'day9-contest-upcoming');
    await page.goto('/leaderboard?tab=contest');
    const main = page.locator('body');
    await expect(main).toContainText('No weekly winners yet this month.');
    await expect(main).toContainText('Week 3 opens at 08:00');
    await expect(main).not.toContainText('Forfeited');
    await expect(main).not.toContainText(/Week [12]\b/);
    await shot(page, 'day9-leaderboard');
  });

  test('day 14: nothing for week 2 (no reminder, result or forfeit notice), entry and vote refused', async () => {
    test.setTimeout(900_000);
    await at(day(14, '19:01'));
    const refused = await enter(m[1], await seedVideoPost(m[1], day(14, '18:00'), 'week2'));
    expect(refused.body.code).toBe('contest_entries_closed');

    // No entry can exist in a not-run week; one is forced in by hand to reach the vote endpoint.
    const postId = await seedVideoPost(m[2], day(9, '09:00'), 'forced');
    const forced = await db().contestEntry.create({
      data: { cycleId: cycle.id, roundId: cycle.roundId(2), postId, userId: m[2].userId, submittedAt: day(9, '09:00'), pinnedUntil: day(31, '23:00'), qualified: true },
      select: { id: true },
    });
    const noVote = await vote(m[4], forced.id);
    expect(noVote.status).toBe(409);
    expect(noVote.body.code).toBe('contest_entry_not_votable');
    await db().contestEntry.delete({ where: { id: forced.id } });

    await afterSweep();
    await nothingSent();

    await at(day(14, '20:01'));
    await oneMoreTick();
    await afterSweep();
    await nothingSent();
    const current = await memberGet(m[0], '/contest/current');
    expect(current.calendarState.kind).toBe('upcoming');
    expect(current.forfeitedWeeks).toEqual([]);
    expect(await db().contestRound.count({ where: { cycleId: cycle.id, forfeited: true } })).toBe(0);
    expect(await db().pointsLedgerEntry.count({ where: { refId: { in: [cycle.roundId(1), cycle.roundId(2)] } } })).toBe(0);
  });

  test('day 15 08:00: week 3 opens, one notification each, none twice after a restart; four entries', async () => {
    test.setTimeout(900_000);
    await at(new Date(OPENS_3.getTime() + 30_000));
    await afterSweep();
    for (const member of [m[0], m[4]]) await arrives(member, 'contest_week_opens:3');
    await at(new Date(OPENS_3.getTime() + 60_000));
    await afterSweep();
    for (const member of m) expect(await noticesOf(member)).toEqual(['contest_week_opens:3']);

    for (let i = 0; i < 4; i++) {
      const res = await enter(m[i], await seedVideoPost(m[i], new Date(OPENS_3.getTime() + (i + 1) * 5_000), `week3-${i}`));
      expect(res.status, JSON.stringify(res.body)).toBe(201);
      entry.push((await db().contestEntry.findFirstOrThrow({ where: { roundId: cycle.roundId(3), userId: m[i].userId } })).id);
    }
    await expectNoCounts(3, false);
  });

  test('day 19 to 21: Phase 1 ended on day 18, votes, then the closing reminder to non-voters only', async () => {
    test.setTimeout(900_000);
    await at(day(19, '00:00'));
    const late = await enter(m[5], await seedVideoPost(m[5], day(18, '23:00'), 'late'));
    expect(late.body.code).toBe('contest_entries_closed');
    await waitForRoundStatus({ id: cycle.id, monthKey: MONTH, roundId: cycle.roundId }, 3, 'voting');

    for (const [voter, target] of [[4, 0], [5, 0], [6, 0], [7, 1], [8, 1], [9, 2]]) {
      const res = await vote(m[voter], entry[target]);
      expect(res.status, JSON.stringify(res.body)).toBe(200);
    }
    await expectNoCounts(3, true);

    await at(day(21, '19:01'));
    await afterSweep();
    await arrives(m[0], 'contest_votes_closing:3');
    for (const voter of m.slice(4)) expect(await noticesOf(voter)).not.toContain('contest_votes_closing:3');
  });

  test('day 21 20:00: killed around the lock; podium, 500 / 300 / 150 once, finalists are week 3 winners only', async () => {
    test.setTimeout(900_000);
    await at(new Date(LOCK_3.getTime() + 1000));
    const started = Date.now();
    while ((await winnerEntryIds(cycle.roundId(3))).length === 0) {
      expect(Date.now() - started, 'the lock never happened').toBeLessThan(150_000);
      await new Promise((r) => setTimeout(r, 50));
    }
    await stopApi();
    await at(new Date(LOCK_3.getTime() + 2 * 60_000));
    await oneMoreTick();
    await afterSweep();
    await at(new Date(LOCK_3.getTime() + 3 * 60_000));
    await afterSweep();

    expect(await winnerEntryIds(cycle.roundId(3))).toEqual(entry.slice(0, 3));
    expect(await awards('contest_weekly_win', cycle.roundId(3), m.slice(0, 4))).toEqual({ rows: 3, points: [500, 300, 150, 0] });
    for (const member of m) expect(await count(member, 'contest_week_result:3')).toBe(1);
    for (const [i, member] of m.entries()) {
      expect(await count(member, 'contest_win')).toBe(i < 3 ? 1 : 0);
      expect(await count(member, 'contest_finalist')).toBe(i < 3 ? 1 : 0);
    }
    const current = await memberGet(m[4], '/contest/current');
    expect(current.finalists.map((f: any) => f.userId).sort()).toEqual(m.slice(0, 3).map((x) => x.userId).sort());
    expect(await finalRankings()).toEqual([null, null]);
    expect(await db().pointsLedgerEntry.count({ where: { refId: { in: [cycle.roundId(1), cycle.roundId(2)] } } })).toBe(0);
  });

  test('days 22 to 24: only finalists upload, hidden; the 12:00 day-24 reminder to the one who has not', async () => {
    test.setTimeout(900_000);
    await at(day(22, '10:00'));
    const outsider = await enterFinal(m[3]);
    expect(outsider.status).toBe(403);
    expect(outsider.body.code).toBe('contest_not_finalist');
    for (const i of [0, 1]) {
      const res = await enterFinal(m[i]);
      expect(res.status, JSON.stringify(res.body)).toBe(201);
    }
    expect((await memberGet(m[4], `/contest/rounds/${cycle.roundId(4)}/entries`)).items).toEqual([]);
    expect(await finalRankings()).toEqual([null, null]);

    await at(day(24, '12:01'));
    await afterSweep();
    await arrives(m[2], 'contest_upload_reminder');
    for (const i of [0, 1, 3]) expect(await noticesOf(m[i])).not.toContain('contest_upload_reminder');
    const res = await enterFinal(m[2]);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
  });

  test('day 25 00:00: the reveal, the ranking, the carousel, no counts and no "1" badge', async ({ page }) => {
    test.setTimeout(900_000);
    await restartApi({ iso: day(25, '00:01').toISOString(), advance: true });
    await waitForCycleStatus({ id: cycle.id, monthKey: MONTH, roundId: cycle.roundId }, 'final');
    await afterSweep();
    for (const member of [m[0], m[4]]) await arrives(member, 'contest_reveal');

    // Likes: 5 for A, 4 for B, 3 for C (the minimum tally is 3).
    for (const [i, likers] of [[0, [3, 4, 5, 6, 7]], [1, [4, 5, 6, 7]], [2, [8, 9, 4]]] as [number, number[]][]) {
      const { postId } = await db().contestEntry.findFirstOrThrow({ where: { roundId: cycle.roundId(4), userId: m[i].userId } });
      for (const liker of likers) {
        const res = await api('POST', `/posts/${postId}/like`, { token: await freshToken(m[liker]) });
        expect([200, 201], JSON.stringify(res.body)).toContain(res.status);
      }
    }
    for (const ranking of (await finalRankings()) as any[]) {
      expect(ranking.map((r: any) => [r.userId, r.points])).toEqual([[m[0].userId, 5], [m[1].userId, 4], [m[2].userId, 3]]);
    }
    await expectNoCounts(4, false);
    await expectNoCounts(3, true);
    const carousel = await memberGet(m[8], '/contest/final-week/carousel?limit=9');
    expect(carousel.items).toHaveLength(3);

    await signIn(page, m[8]);
    await page.goto('/community');
    await expect(page.getByTestId('final-week-carousel')).toBeVisible();
    await shot(page, 'day25-carousel');
    await composer(page);
    await page.getByRole('tab', { name: /Contest/ }).click();
    await expect(page.locator('body')).toContainText(/contest entries closed/i);
    await expect(page.locator('.composer__tab-badge')).toHaveCount(0);
    await shot(page, 'day25-closed-tab');
  });

  test('month end: 2,000 / 1,200 / 600, no ranking in the member reads, the past page says weeks 1 and 2 did not run', async ({ page, browser }) => {
    test.setTimeout(900_000);
    await at(london('2027-06-01T02:00'));
    await waitForCycleStatus({ id: cycle.id, monthKey: MONTH, roundId: cycle.roundId }, 'completed');
    await afterSweep();
    await waitFor('final result notice', async () => (await noticesOf(m[4])).some((n) => n.startsWith('contest_final_result')), 420_000);
    expect(await awards('contest_monthly_crown', cycle.id, m.slice(0, 3))).toEqual({ rows: 3, points: [2000, 1200, 600] });
    expect(await finalRankings()).toEqual([null, null]);

    // Across the whole month, nothing was ever sent for weeks 1 or 2.
    for (const member of m) expect((await noticesOf(member)).filter((n) => /:[12]$/.test(n))).toEqual([]);

    await signIn(page, m[4]);
    await page.goto(`/contest/past/${cycle.id}`);
    await expect(page.getByTestId('past-not-run')).toHaveText('Weeks 1 and 2 did not run.');
    await expect(page.getByRole('heading', { name: 'Week 3' })).toBeVisible();
    for (const week of [1, 2]) await expect(page.getByRole('heading', { name: `Week ${week}`, exact: true })).toHaveCount(0);
    await shot(page, 'past-month-day9');

    const admin = await adminPage(browser);
    await admin.goto('/contest/history');
    await expect(admin.locator('body')).toContainText('Did not run');
    await shot(admin, 'admin-history');
    await admin.context().close();
  });
});
