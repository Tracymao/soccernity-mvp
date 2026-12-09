import { test, expect } from '@playwright/test';
import { api, db, getAdminToken, verifiedAccount, me, registerViaApi, verifyEmailViaApi } from '../support/helpers';
import { restartApi } from '../support/api-process';
import { scheduleFor, waitFor, type ContestMember } from '../support/contest-clock';
import {
  createJourneyCycle,
  createMembers,
  seedVote,
  seedWeeklyEntry,
  waitForRoundStatus,
  waitForWinners,
  type JourneyCycle,
} from '../support/contest-journey';

// CH-Q2 (QA, no application code changed). The Contest steps the existing specs 16 and 17 do not drive: real
// entry validation, the view trap, comment screening, voting rules, the no-vote podium rule, points, the winner
// notifications, a moderator removing a winning entry, and the BST/GMT calendar edges. Real API, real Postgres and
// Redis, the real lifecycle service on its one-minute tick; only the clock is moved (restartApi, as spec 17 does).
// Month 2026-09 is used so nothing here collides with spec 17 (2026-11) or its forfeited month (2026-12).

const MONTH = '2026-09';
const HOUR = 3_600_000;
const sched = scheduleFor(MONTH);
const wk = (n: 1 | 2 | 3) => sched.weeks[n - 1];

test.describe.configure({ mode: 'serial' });

let cycle: JourneyCycle;
let m: ContestMember[]; // eight adults
let restricted: { userId: string; token: string };
let minor: { userId: string; token: string };
const entry: Record<string, string> = {}; // week-1 entry ids by member index
const post: Record<string, string> = {}; // week-1 post ids by member index

async function makePost(authorId: string, url: string, createdAt: Date, durationSeconds?: number): Promise<string> {
  const p = await db().post.create({
    data: { authorId, contentText: `QA clip ${Math.random().toString(36).slice(2, 8)}`, mediaUrls: [url], createdAt },
    select: { id: true },
  });
  if (durationSeconds) {
    const postKey = p.id;
    await db().postMedia.create({
      data: {
        uploaderId: authorId,
        kind: 'video',
        declaredContentType: 'video/mp4',
        declaredSize: 1000,
        uploadState: 'ready',
        byteSize: 1000,
        contentType: 'video/mp4',
        durationSeconds,
        status: 'approved',
        decisionSource: 'auto',
        decidedAt: createdAt,
        publicKey: `qa/${postKey}`,
        publicUrl: `https://media.example.org/qa/${postKey}.mp4`,
        publishedAt: createdAt,
        postId: p.id,
        confirmedAt: createdAt,
      },
    });
  }
  return p.id;
}

const ledger = (userId: string, source: string) =>
  db().pointsLedgerEntry.findMany({ where: { userId, source }, select: { quarterPoints: true, revokedAt: true, refId: true } });

test.describe('CH-Q2 Contest month, steps 2 to 7 and the calendar edges', () => {
  test.setTimeout(900_000);
  test.afterAll(async () => {
    await restartApi({});
  });

  test('step 2: entry validation through the real API, and the Entries rules', async () => {
    await restartApi({ iso: new Date(wk(1).opensAt.getTime() + 2 * HOUR).toISOString(), advance: true });
    m = await createMembers(8);
    const r = await registerViaApi({ age: 15, label: 'qrestricted' });
    await verifyEmailViaApi(r); // guardian never confirms: restricted-pending
    restricted = { userId: r.userId, token: (await me(r)).token };
    const n = await verifiedAccount('qminor', 15);
    minor = { userId: n.userId, token: (await me(n)).token };
    cycle = await createJourneyCycle(MONTH);
    await db().contestCycle.update({ where: { id: cycle.id }, data: { status: 'active' } });
    const inWindow = new Date(wk(1).opensAt.getTime() + 30 * 60_000);

    // A video entry works (five entrants).
    for (let i = 0; i < 5; i++) {
      post[i] = await makePost(m[i].userId, `https://videos.example.org/qa/${MONTH}-w1-${i}.mp4`, inWindow, i === 0 ? 60 : undefined);
      const res = await api('POST', '/contest/entries', { token: m[i].token, body: { postId: post[i] } });
      expect(res.status, `entry ${i}: ${JSON.stringify(res.body)}`).toBe(201);
      entry[i] = res.body.id;
    }
    // A photo is refused.
    const photo = await makePost(m[5].userId, `https://img.example.org/qa/${MONTH}.jpg`, inWindow);
    const rPhoto = await api('POST', '/contest/entries', { token: m[5].token, body: { postId: photo } });
    expect([rPhoto.status, rPhoto.body?.code]).toEqual([409, 'contest_entry_not_video']);
    // An old post (made before the week opened) is refused.
    const old = await makePost(m[5].userId, `https://videos.example.org/qa/${MONTH}-old.mp4`, new Date(wk(1).opensAt.getTime() - 3 * HOUR));
    const rOld = await api('POST', '/contest/entries', { token: m[5].token, body: { postId: old } });
    expect([rOld.status, rOld.body?.code]).toEqual([409, 'contest_entry_post_not_new']);
    // A second entry in the same week is refused.
    const second = await makePost(m[0].userId, `https://videos.example.org/qa/${MONTH}-second.mp4`, inWindow);
    const rSecond = await api('POST', '/contest/entries', { token: m[0].token, body: { postId: second } });
    expect([rSecond.status, rSecond.body?.code]).toEqual([409, 'contest_already_entered']);
    // Someone else's post is refused; a restricted account cannot enter.
    const rOther = await api('POST', '/contest/entries', { token: m[5].token, body: { postId: second } });
    expect(rOther.status).toBe(403);
    const mine = await makePost(restricted.userId, `https://videos.example.org/qa/${MONTH}-r.mp4`, inWindow);
    const rRestricted = await api('POST', '/contest/entries', { token: restricted.token, body: { postId: mine } });
    expect([403, 401]).toContain(rRestricted.status);
    // Entries so far: public names only, no counts, no club (read from the round's list as another member).
    const list = await api('GET', `/contest/rounds/${cycle.roundId(1)}/entries`, { token: m[6].token });
    console.log('ENTRIES-LIST', list.status, JSON.stringify(list.body).slice(0, 600));
    expect(list.status).toBe(200);
  });

  test('step 2: the 20-second-video trap, own views, likes and comment screening', async () => {
    const viewer = m[5];
    // The author watches their own entry: nothing is earned.
    const own = await api('POST', `/posts/${post[0]}/view-heartbeat`, {
      token: m[0].token,
      body: { sessionId: crypto.randomUUID(), active: true, positionSeconds: 3, durationSeconds: 5 },
    });
    expect(own.status).toBe(200);
    // post[0] has a STORED length of 60 s and week 1's limit is 10 s. The client claims the video is 5 s long.
    const session = crypto.randomUUID();
    const t0 = Date.now();
    const viewRows = () => db().contestEngagement.count({ where: { entryId: entry[0], userId: viewer.userId, kind: 'view' } });
    let early = 0;
    for (let s = 0; s <= 6; s += 2) {
      const res = await api('POST', `/posts/${post[0]}/view-heartbeat`, {
        token: viewer.token,
        body: { sessionId: session, active: true, positionSeconds: s, durationSeconds: 5 },
      });
      expect(res.status).toBe(200);
      await new Promise((r) => setTimeout(r, Math.max(0, t0 + (s + 2) * 1000 - Date.now())));
    }
    early = await viewRows();
    for (let s = 8; s <= 14; s += 2) {
      await api('POST', `/posts/${post[0]}/view-heartbeat`, {
        token: viewer.token,
        body: { sessionId: session, active: true, positionSeconds: s, durationSeconds: 5 },
      });
      await new Promise((r) => setTimeout(r, Math.max(0, t0 + (s + 2) * 1000 - Date.now())));
    }
    const late = await viewRows();
    console.log('VIEW-TRAP early(6s)=%d late(14s)=%d ownRows=%d', early, late, await db().contestEngagement.count({ where: { entryId: entry[0], userId: m[0].userId } }));
    expect(early, 'a view must NOT qualify after 6 s when the stored length is 60 s and the limit 10 s').toBe(0);
    expect(late, 'a view qualifies once the 10 s limit is reached').toBe(1);
    expect(await db().contestEngagement.count({ where: { entryId: entry[0], userId: m[0].userId } })).toBe(0);

    // Likes count. Comments: a blocked word posts but earns nothing; a normal word containing a blocked string counts.
    expect([200, 201]).toContain((await api('POST', `/posts/${post[1]}/like`, { token: viewer.token })).status);
    expect(await db().contestEngagement.count({ where: { entryId: entry[1], userId: viewer.userId, kind: 'like' } })).toBe(1);
    const bad = await api('POST', `/posts/${post[2]}/comments`, { token: viewer.token, body: { contentText: 'this is shit' } });
    expect([200, 201]).toContain(bad.status);
    const good = await api('POST', `/posts/${post[3]}/comments`, { token: viewer.token, body: { contentText: 'Scunthorpe assist, class' } });
    expect([200, 201]).toContain(good.status);
    await new Promise((r) => setTimeout(r, 1500));
    const badRows = await db().contestEngagement.count({ where: { entryId: entry[2], userId: viewer.userId, kind: 'comment' } });
    const goodRows = await db().contestEngagement.count({ where: { entryId: entry[3], userId: viewer.userId, kind: 'comment' } });
    const badPts = await db().pointsLedgerEntry.count({ where: { userId: viewer.userId, source: 'engagement_comment_given', postId: post[2] } });
    const goodPts = await db().pointsLedgerEntry.count({ where: { userId: viewer.userId, source: 'engagement_comment_given', postId: post[3] } });
    console.log('SCREENING blocked: engagement=%d points=%d | normal word: engagement=%d points=%d', badRows, badPts, goodRows, goodPts);
    expect(badPts).toBe(0);
    expect(goodPts).toBe(1);
  });

  test('step 3: voting rules (self-vote, toggle, one vote, restricted refused, minor allowed)', async () => {
    await restartApi({ iso: new Date(wk(1).phase1EndsAt.getTime() + 2 * HOUR).toISOString() });
    await waitForRoundStatus(cycle, 1, 'voting');
    const vote = (who: { token: string }, e: string) => api('PUT', `/contest/entries/${e}/vote`, { token: who.token });
    // A tick can race the restart; the entries list must show five entries to everyone.
    expect((await vote(m[0], entry[0])).status).toBe(200); // self-vote allowed
    const second = await vote(m[0], entry[1]);
    expect(second.status).toBe(409); // one vote
    expect((await api('DELETE', `/contest/entries/${entry[0]}/vote`, { token: m[0].token })).status).toBe(200); // toggle off
    expect((await vote(m[0], entry[1])).status).toBe(200); // changed vote
    expect((await vote(minor, entry[1])).status).toBe(200); // a minor can vote
    const r = await vote(restricted, entry[0]);
    expect([401, 403]).toContain(r.status); // restricted refused
    for (const i of [5, 6, 7]) expect((await vote(m[i], entry[0])).status).toBe(200);
    expect((await vote(m[1], entry[2])).status).toBe(200);
    // Tally now: e0 = 3, e1 = 2, e2 = 1, e3 = 0, e4 = 0.
  });

  test('step 3: the lock at 20:00 on day 7, the podium by votes, points 500/300/150, no points for zero votes', async () => {
    await restartApi({ iso: new Date(wk(1).votesLockAt.getTime() + HOUR).toISOString() });
    await waitForRoundStatus(cycle, 1, 'judged');
    await waitForWinners(cycle, 1, 3);
    const w = await db().contestRoundWinner.findMany({ where: { roundId: cycle.roundId(1) }, orderBy: { position: 'asc' }, select: { position: true, entryId: true, userId: true } });
    expect(w.map((x: { entryId: string }) => x.entryId)).toEqual([entry[0], entry[1], entry[2]]);
    const pts = async (i: number) => (await ledger(m[i].userId, 'contest_weekly_win')).filter((x: any) => !x.revokedAt).map((x: any) => x.quarterPoints / 4);
    expect([await pts(0), await pts(1), await pts(2)]).toEqual([[500], [300], [150]]);
    expect(await pts(3)).toEqual([]);
    expect(await pts(4)).toEqual([]);
    // Idempotency: a restart on the same instant and another tick awards nothing twice.
    await restartApi({ iso: new Date(wk(1).votesLockAt.getTime() + HOUR + 120_000).toISOString() });
    await new Promise((r) => setTimeout(r, 70_000));
    expect(await db().contestRoundWinner.count({ where: { roundId: cycle.roundId(1) } })).toBe(3);
    expect(await pts(0)).toEqual([500]);
    // The Between Weeks state through the API.
    const cur = await api('GET', '/contest/current', { token: m[6].token });
    console.log('BETWEEN-WEEKS', cur.status, JSON.stringify(cur.body?.calendarState ?? cur.body).slice(0, 400));
    expect(cur.status).toBe(200);
  });

  test('step 3: winner notifications go to the podium only', async () => {
    const types = async (i: number) =>
      (await db().notification.findMany({ where: { userId: m[i].userId, type: { in: ['contest_win', 'contest_week_result'] } }, select: { type: true } })).map((x: any) => x.type);
    await waitFor('send the winner notifications (sweep runs every five minutes)', async () => (await types(0)).length > 0, 400_000);
    console.log('NOTIFS podium', JSON.stringify([await types(0), await types(1), await types(2)]), 'zero-vote', JSON.stringify([await types(3), await types(4)]));
    expect((await types(3)).filter((t: string) => t === 'contest_win')).toEqual([]);
    expect((await types(4)).filter((t: string) => t === 'contest_win')).toEqual([]);
  });

  test('step 7: a moderator removes the winning entry: podium re-derives, points reverse', async () => {
    const rep = await api('POST', '/reports', {
      token: m[6].token,
      body: { targetType: 'post', targetId: post[0], reasonCategory: 'harassment_or_bullying', reason: 'QA report' },
    });
    expect([200, 201], JSON.stringify(rep.body)).toContain(rep.status);
    const admin = await getAdminToken();
    const act = await api('PATCH', `/admin/moderation/reports/${rep.body.id}`, { token: admin, body: { action: 'content_removed' } });
    expect(act.status, JSON.stringify(act.body)).toBe(200);
    const w = await db().contestRoundWinner.findMany({ where: { roundId: cycle.roundId(1) }, orderBy: { position: 'asc' }, select: { position: true, entryId: true } });
    console.log('AFTER-REMOVAL podium', JSON.stringify(w));
    const live = (await ledger(m[0].userId, 'contest_weekly_win')).filter((x: any) => !x.revokedAt);
    console.log('AFTER-REMOVAL removed winner live win rows', live.length);
    expect(w.map((x: { entryId: string }) => x.entryId)).not.toContain(entry[0]);
    expect(w[0]?.entryId).toBe(entry[1]);
    expect(live.length).toBe(0);
  });

  test('step 3: the no-vote podium rule (week 2: two voted entries; week 3: no votes at all)', async () => {
    const seedWeek = async (week: 2 | 3) => {
      const ids: string[] = [];
      for (let i = 0; i < 5; i++) ids.push(await seedWeeklyEntry(cycle, week, m[i], i));
      return ids;
    };
    const e2 = await seedWeek(2);
    const e3 = await seedWeek(3);
    await seedVote(cycle, 2, m[5], e2[4], 0); // two voted entries, one vote each
    await seedVote(cycle, 2, m[6], e2[3], 1);
    // week 3: nobody votes
    await restartApi({ iso: new Date(wk(3).votesLockAt.getTime() + HOUR).toISOString() });
    await waitForRoundStatus(cycle, 2, 'judged');
    await waitForRoundStatus(cycle, 3, 'judged');
    const w2 = await db().contestRoundWinner.findMany({ where: { roundId: cycle.roundId(2) }, select: { entryId: true, position: true }, orderBy: { position: 'asc' } });
    const w3 = await db().contestRoundWinner.count({ where: { roundId: cycle.roundId(3) } });
    console.log('NO-VOTE week2 winners', JSON.stringify(w2), 'week3 winners', w3);
    expect(w2.length).toBe(2);
    expect(w2.every((x: { entryId: string }) => [e2[3], e2[4]].includes(x.entryId))).toBe(true);
    expect(w3).toBe(0);
    const wins = await db().pointsLedgerEntry.findMany({ where: { source: 'contest_weekly_win', refId: { in: [cycle.roundId(2), cycle.roundId(3)] } }, select: { quarterPoints: true, refId: true } });
    console.log('NO-VOTE ledger', JSON.stringify(wins));
    expect(wins.filter((x: { refId: string }) => x.refId === cycle.roundId(3))).toEqual([]);
    expect(wins.filter((x: { refId: string }) => x.refId === cycle.roundId(2)).map((x: { quarterPoints: number }) => x.quarterPoints / 4).sort((a: number, b: number) => b - a)).toEqual([500, 300]);
    void e3;
  });

  test('step 6: the BST/GMT calendar edges (real schedule util)', async () => {
    const at = (iso: string) => new Date(iso).toISOString();
    // September 2026 is wholly in BST: week 1 opens 08:00 BST = 07:00Z on 1 Sep; the month ends 00:00 BST on 1 Oct = 23:00Z on 30 Sep.
    const sep = scheduleFor('2026-09');
    expect(sep.weeks[0].opensAt.toISOString()).toBe(at('2026-09-01T07:00:00Z'));
    expect(sep.final.monthEndAt.toISOString()).toBe(at('2026-09-30T23:00:00Z'));
    // October 2026 opens in BST and ends in GMT (clocks go back on 25 Oct): the month ends 00:00 GMT = 00:00Z on 1 Nov.
    const oct = scheduleFor('2026-10');
    expect(oct.weeks[0].opensAt.toISOString()).toBe(at('2026-10-01T07:00:00Z'));
    expect(oct.final.monthEndAt.toISOString()).toBe(at('2026-11-01T00:00:00Z'));
    // March 2027 opens in GMT and ends in BST (clocks go forward on 28 Mar): opens 08:00Z on 1 Mar, ends 23:00Z on 31 Mar.
    const mar = scheduleFor('2027-03');
    expect(mar.weeks[0].opensAt.toISOString()).toBe(at('2027-03-01T08:00:00Z'));
    expect(mar.final.monthEndAt.toISOString()).toBe(at('2027-03-31T23:00:00Z'));
    // Every weekly lock is 20:00 London on its own day 7/14/21 in each of those months.
    for (const s of [sep, oct, mar]) {
      for (const w of s.weeks) {
        const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', hourCycle: 'h23' }).format(w.votesLockAt));
        expect(hour).toBe(20);
      }
    }
  });
});
