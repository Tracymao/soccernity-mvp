import { test, expect } from '@playwright/test';
import { api, db } from '../support/helpers';
import { restartApi } from '../support/api-process';
import { scheduleFor, type ContestMember } from '../support/contest-clock';
import {
  activate,
  createJourneyCycle,
  createMembers,
  freshToken,
  seedVideoPost,
  seedWeeklyEntry,
  waitForRoundStatus,
  type JourneyCycle,
} from '../support/contest-journey';

// CH-Q3 (QA). Phase 1's top-ten cut with its tie rule, and the edges of the entry window. Real API, real
// engagement (likes through POST /posts/:id/like) and the real lifecycle service; only the clock is moved.
// February 2027 is wholly GMT, so London times are UTC.

const MONTH = '2027-02';
const sched = scheduleFor(MONTH);
const week1 = sched.weeks[0];
const HOUR = 3_600_000;

test.describe.configure({ mode: 'serial' });

let m: ContestMember[];
let cycle: JourneyCycle;

async function like(liker: ContestMember, entryId: string): Promise<void> {
  const { postId } = await db().contestEntry.findUniqueOrThrow({ where: { id: entryId }, select: { postId: true } });
  const res = await api('POST', `/posts/${postId}/like`, { token: await freshToken(liker) });
  expect([200, 201], JSON.stringify(res.body)).toContain(res.status);
}

const enter = async (member: ContestMember, postId: string) => {
  const res = await api('POST', '/contest/entries', { token: await freshToken(member), body: { postId } });
  return [res.status, res.status === 201 ? null : res.body?.code];
};

test.describe('CH-Q3 Contest Phase 1 cut and entry window', () => {
  test.beforeAll(async () => {
    test.setTimeout(600_000);
    await db().contestCycle.deleteMany({});
    m = await createMembers(12);
  });
  test.afterAll(async () => {
    test.setTimeout(300_000);
    await db().contestCycle.deleteMany({});
    await restartApi({});
  });

  test('twelve entrants: the top ten qualify, and a tie at the cut goes to whoever reached the tally first', async () => {
    test.setTimeout(600_000);
    // The clock runs on from here, so each like is later than the one before it.
    await restartApi({ iso: new Date(week1.opensAt.getTime() + 2 * HOUR).toISOString(), advance: true });
    cycle = await createJourneyCycle(MONTH);
    await activate(cycle);
    const entry: string[] = [];
    for (let i = 0; i < 12; i++) entry.push(await seedWeeklyEntry(cycle, 1, m[i], i));


    // Entries 0-8 get 11 down to 3 likes: ranks 1-9 are clear.
    for (let i = 0; i < 9; i++) for (let liker = 0; liker < 11 - i; liker++) await like(m[liker], entry[i]);
    // The tie for 10th, on two likes each. Entry 9 was submitted BEFORE entry 10 and got its first like first,
    // but entry 10 reaches two likes first. Spec section 7: the earliest to reach the tied total wins.
    await like(m[0], entry[9]);
    await like(m[0], entry[10]);
    await like(m[1], entry[10]);
    await like(m[1], entry[9]);
    await like(m[0], entry[11]); // one like: 12th

    // Phase 1: the real response to a member carries no like, comment or vote count (CH-Q3).
    const phaseOne = await api('GET', `/contest/rounds/${cycle.roundId(1)}/entries`, { token: await freshToken(m[11]) });
    expect(phaseOne.status).toBe(200);
    expect(phaseOne.body.items).toHaveLength(12);
    for (const item of phaseOne.body.items) {
      expect(item.post).not.toHaveProperty('likeCount');
      expect(item.post).not.toHaveProperty('commentCount');
      expect(item.voteCount).toBeNull();
    }

    await restartApi({ iso: new Date(week1.phase1EndsAt.getTime() + 2 * HOUR).toISOString() });
    await waitForRoundStatus(cycle, 1, 'voting');

    const rows = await db().contestEntry.findMany({
      where: { roundId: cycle.roundId(1) },
      select: { id: true, qualified: true, phase1Rank: true },
    });
    const byId = new Map<string, { qualified: boolean; phase1Rank: number }>(rows.map((r: any) => [r.id, r]));
    expect(rows.filter((r: any) => r.qualified)).toHaveLength(10);
    expect(entry.map((id) => byId.get(id)!.phase1Rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 10, 12]);
    expect(entry.map((id) => byId.get(id)!.qualified)).toEqual([true, true, true, true, true, true, true, true, true, false, true, false]);

    const list = await api('GET', `/contest/rounds/${cycle.roundId(1)}/entries`, { token: await freshToken(m[11]) });
    expect(list.status).toBe(200);
    expect(list.body.items.map((i: any) => i.entryId)).toEqual([...entry.slice(0, 9), entry[10]]);
    // The counts the Voting page needs are there once voting is open.
    expect(list.body.items[0].voteCount).toBe(0);
    const refused = await api('PUT', `/contest/entries/${entry[9]}/vote`, { token: await freshToken(m[11]) });
    expect(refused.status, JSON.stringify(refused.body)).toBeGreaterThanOrEqual(400);
  });

  test('the entry window: 07:59:59 / 08:00:01 on day 1, and 23:59:59 on day 4 / 00:00:00 on day 5', async () => {
    test.setTimeout(600_000);
    await db().contestCycle.deleteMany({});
    cycle = await createJourneyCycle(MONTH);
    await activate(cycle);
    const opens = week1.opensAt.getTime();
    const ends = week1.phase1EndsAt.getTime();
    expect(new Date(opens).toISOString()).toBe('2027-02-01T08:00:00.000Z');
    expect(new Date(ends).toISOString()).toBe('2027-02-05T00:00:00.000Z');

    await restartApi({ iso: new Date(opens - 1000).toISOString() });
    const early = await seedVideoPost(m[0], new Date(opens - 1000), 'before-opening');
    expect(await enter(m[0], early)).toEqual([409, 'contest_entries_closed']);

    await restartApi({ iso: new Date(opens + 1000).toISOString() });
    // The window is open, but a post made a second before it opened is still too old.
    expect(await enter(m[0], early)).toEqual([409, 'contest_entry_post_not_new']);
    expect(await enter(m[0], await seedVideoPost(m[0], new Date(opens + 500), 'after-opening'))).toEqual([201, null]);

    await restartApi({ iso: new Date(ends - 1000).toISOString() });
    expect(await enter(m[1], await seedVideoPost(m[1], new Date(ends - 2000), 'last-second'))).toEqual([201, null]);

    await restartApi({ iso: new Date(ends).toISOString() });
    expect(await enter(m[2], await seedVideoPost(m[2], new Date(ends - 3000), 'too-late'))).toEqual([409, 'contest_entries_closed']);
    expect(await db().contestEntry.count({ where: { roundId: cycle.roundId(1) } })).toBe(2);
  });
});
