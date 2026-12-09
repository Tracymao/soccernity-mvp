import { test, expect } from '@playwright/test';
import { randomUUID } from 'crypto';
import { api, db, getAdminToken, loginViaUi } from '../support/helpers';
import { restartApi } from '../support/api-process';
import { scheduleFor, type ContestMember } from '../support/contest-clock';
import {
  activate,
  createJourneyCycle,
  createMembers,
  freshToken,
  sceneInstant,
  seedFinalEntry,
  seedPodiumVotes,
  seedWeeklyEntry,
  waitForCycleStatus,
  type JourneyCycle,
} from '../support/contest-journey';

// CH-Q3 (QA). The week-4 settings: the exposure tolerance and per-viewer daily cap, the followers-excluded
// switch, the minimum tally, "No winner this month" and the 2,000 / 1,200 / 600 ledger rows. Three months are
// played one after another with the same people; follows made in the first month still stand in the later ones.

const HOUR = 3_600_000;

test.describe.configure({ mode: 'serial' });

// 0-3 are the finalists A-D; 4-6 follow A; 7-9 follow nobody; 10 and 11 only watch.
let m: ContestMember[];
const A = 0;
const B = 1;
const C = 2;
const D = 3;
const FOLLOWERS = [4, 5, 6];
const OTHERS = [7, 8, 9];

interface Final {
  cycle: JourneyCycle;
  entry: string[]; // final entry ids by finalist index
}

async function startFinal(monthKey: string, settings: Record<string, unknown>): Promise<Final> {
  await db().contestCycle.deleteMany({});
  const cycle = await createJourneyCycle(monthKey);
  await db().contestCycle.update({ where: { id: cycle.id }, data: settings });
  const voters = [...FOLLOWERS, ...OTHERS].map((i) => m[i]);
  // Weekly winners: A, B, C in weeks 1 and 3; A, B, D in week 2. So A-D are the finalists.
  const weeks: [1 | 2 | 3, [number, number, number]][] = [
    [1, [A, B, C]],
    [2, [A, B, D]],
    [3, [A, B, C]],
  ];
  for (const [week, winners] of weeks) {
    const ids = new Map<number, string>();
    for (const [n, i] of winners.entries()) ids.set(i, await seedWeeklyEntry(cycle, week, m[i], n));
    await seedPodiumVotes(cycle, week, voters, (i) => ids.get(i)!, winners);
  }
  const entry: string[] = [];
  for (const i of [A, B, C, D]) entry.push(await seedFinalEntry(cycle, m[i], i));
  await activate(cycle);
  await restartApi({ iso: sceneInstant('final_live', monthKey).toISOString(), advance: true });
  await waitForCycleStatus(cycle, 'final');
  return { cycle, entry };
}

async function likeFinal(liker: number, entryId: string): Promise<void> {
  const { postId } = await db().contestEntry.findUniqueOrThrow({ where: { id: entryId }, select: { postId: true } });
  const res = await api('POST', `/posts/${postId}/like`, { token: await freshToken(m[liker]) });
  expect([200, 201], JSON.stringify(res.body)).toContain(res.status);
}

/** The same likes every month: A 4 (three of them followers), B 3, C 2, D 1. */
async function giveLikes(entry: string[]): Promise<void> {
  const likes: [number, number[]][] = [
    [A, [...FOLLOWERS, OTHERS[0]]],
    [B, OTHERS],
    [C, [OTHERS[0], OTHERS[1]]],
    [D, [OTHERS[0]]],
  ];
  for (const [finalist, likers] of likes) for (const liker of likers) await likeFinal(liker, entry[finalist]);
}

async function crown(f: Final) {
  await restartApi({ iso: sceneInstant('crowned', f.cycle.monthKey).toISOString() });
  await waitForCycleStatus(f.cycle, 'completed');
  const [cycle, standings, ledger, entries] = await Promise.all([
    db().contestCycle.findUniqueOrThrow({ where: { id: f.cycle.id }, select: { noWinner: true } }),
    db().contestStanding.findMany({ where: { cycleId: f.cycle.id }, orderBy: { position: 'asc' }, select: { userId: true } }),
    db().pointsLedgerEntry.findMany({
      where: { source: 'contest_monthly_crown', refId: f.cycle.id, revokedAt: null },
      orderBy: { quarterPoints: 'desc' },
      select: { userId: true, quarterPoints: true },
    }),
    db().contestEntry.findMany({ where: { id: { in: f.entry } }, select: { id: true, finalTally: true } }),
  ]);
  return {
    noWinner: cycle.noWinner as boolean,
    placed: standings.map((s: any) => m.findIndex((x) => x.userId === s.userId)),
    points: ledger.map((l: any) => [m.findIndex((x) => x.userId === l.userId), l.quarterPoints / 4]),
    tallies: f.entry.map((id) => entries.find((e: any) => e.id === id)!.finalTally),
  };
}

test.describe('CH-Q3 Contest week 4 settings', () => {
  test.beforeAll(async () => {
    test.setTimeout(600_000);
    await db().contestCycle.deleteMany({});
    m = await createMembers(12);
    for (const i of FOLLOWERS) {
      const res = await api('POST', `/users/${m[A].userId}/follow`, { token: await freshToken(m[i]) });
      expect([200, 201], JSON.stringify(res.body)).toContain(res.status);
    }
  });
  test.afterAll(async () => {
    test.setTimeout(300_000);
    await db().contestCycle.deleteMany({});
    await restartApi({});
  });

  let april: Final;

  test('exposure: the per-viewer daily cap and the tolerance order the Final week carousel', async () => {
    test.setTimeout(900_000);
    april = await startFinal('2027-04', {
      minimumTally: 2,
      followersExcludedWeek4: false,
      exposureViewerDailyCap: 2,
      exposureTolerancePercent: 10,
    });
    const { entry, cycle } = april;
    const [viewer, fresh] = [m[10], m[11]];
    const impression = async (who: ContestMember, entryId: string) => {
      const res = await api('POST', `/contest/entries/${entryId}/impression`, {
        token: await freshToken(who),
        body: { eventId: randomUUID(), visibleRatio: 1, visibleMs: 1200 },
      });
      expect([200, 201], JSON.stringify(res.body)).toContain(res.status);
      return res.body.counted as boolean;
    };
    const carousel = async (who: ContestMember): Promise<string[]> => {
      const res = await api('GET', '/contest/final-week/carousel?limit=9', { token: await freshToken(who) });
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      return res.body.items.map((i: any) => i.entryId);
    };

    expect((await carousel(viewer)).sort()).toEqual([...entry].sort());
    expect([await impression(viewer, entry[A]), await impression(viewer, entry[A]), await impression(viewer, entry[A])]).toEqual([
      true,
      true,
      false,
    ]);
    // N = 2 views a day: A is no longer served to this viewer, the other three still are.
    expect((await carousel(viewer)).sort()).toEqual([entry[B], entry[C], entry[D]].sort());

    for (const i of [4, 5, 6]) {
      expect([await impression(m[i], entry[A]), await impression(m[i], entry[A])]).toEqual([true, true]);
    }
    // A has 8 impressions, the others none: far outside 10% of the mean, so A is served last.
    const order = await carousel(fresh);
    expect(order).toHaveLength(4);
    expect(order[3]).toBe(entry[A]);

    const admin = await api('GET', `/admin/contest/cycles/${cycle.id}/exposure`, { token: await getAdminToken() });
    expect(admin.status, JSON.stringify(admin.body)).toBe(200);
    expect(admin.body.settings).toEqual({ tolerancePercent: 10, viewerDailyCap: 2 });
    expect(admin.body.entries.map((e: any) => [e.entryId === entry[A], e.impressions, e.status])).toEqual([
      [false, 0, 'below'],
      [false, 0, 'below'],
      [false, 0, 'below'],
      [true, 8, 'above'],
    ]);

    // The next London day the cap starts again.
    const nextDay = new Date(sceneInstant('final_live', '2027-04').getTime() + 24 * HOUR);
    await restartApi({ iso: nextDay.toISOString(), advance: true });
    expect(await carousel(viewer)).toContain(entry[A]);
  });

  test('switch off: followers count, the minimum tally holds, and the ledger gets 2,000 / 1,200 / 600', async () => {
    test.setTimeout(900_000);
    await giveLikes(april.entry);
    const result = await crown(april);
    expect(result.tallies).toEqual([4, 3, 2, 1]);
    expect(result.placed).toEqual([A, B, C]); // D, below the minimum of 2, cannot place
    expect(result.points).toEqual([
      [A, 2000],
      [B, 1200],
      [C, 600],
    ]);
    expect(result.noWinner).toBe(false);
  });

  test('switch on: engagement from a finalist\'s followers is not counted', async () => {
    test.setTimeout(900_000);
    const may = await startFinal('2027-05', { minimumTally: 2, followersExcludedWeek4: true });
    await giveLikes(may.entry);
    const result = await crown(may);
    expect(result.tallies).toEqual([1, 3, 2, 1]); // A keeps only the non-follower's like
    expect(result.placed).toEqual([B, C]);
    expect(result.points).toEqual([
      [B, 2000],
      [C, 1200],
    ]);
  });

  test('nobody reaches the minimum tally: "No winner this month", and no tally is shown', async ({ page }) => {
    test.setTimeout(900_000);
    const june = await startFinal('2027-06', { minimumTally: 10, followersExcludedWeek4: false });
    await giveLikes(june.entry);
    const result = await crown(june);
    expect(result.placed).toEqual([]);
    expect(result.points).toEqual([]);
    expect(result.noWinner).toBe(true);

    for (const path of ['/contest/current', `/contest/cycles/${june.cycle.id}`]) {
      const res = await api('GET', path, { token: await freshToken(m[10]) });
      expect(res.status, path).toBe(200);
      // The minimum tally is admin-only. (finalRanking still carries each finalist's points; the pages do not draw it.)
      expect(JSON.stringify(res.body)).not.toMatch(/minimumTally|finalTally|"finalRank"/);
    }

    await loginViaUi(page, m[10].email, m[10].password);
    await page.waitForURL((url) => !/\/login$/.test(url.pathname));
    await page.goto('/leaderboard?tab=contest');
    const board = page.locator('.lb-contest');
    await expect(board.getByText('No winner this month.').first()).toBeVisible();
    expect(await board.innerText()).not.toMatch(/\btally\b|\bminimum\b|\blikes?\b|\bpoints?\b|\bcomments?\b/i);
    expect(scheduleFor('2027-06').final.monthEndAt.toISOString()).toBe('2027-06-30T23:00:00.000Z');
  });
});
