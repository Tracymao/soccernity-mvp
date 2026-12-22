import { test, expect } from '@playwright/test';
import { api, db, registerViaApi, verifiedAccount, type Account } from '../support/helpers';
import {
  FOLLOW_TOO_QUICKLY,
  MOBILE,
  ageAccount,
  expectInsideViewport,
  expectNoSidewaysScroll,
  expectTapTargets,
  followClearCounters,
  followCounters,
  followFillCounters,
  followRaw,
  followRequestRow,
  followRestrictedMinor,
  followRow,
  signedInPage,
} from '../support/q4-account';

// QA-Q4, area: follow pacing by account age (founder decision, build register 2026-12-17: every follow an account
// creates is paced by the age of the account). The numbers come from users/follow-pacing.constants.ts:
//
//   new               0 to 27 days     20 a day on day 0, rising to 100 on day 27     10 an hour
//   established       28 to 179 days   150 a day on day 28, rising to 200 on day 179  25 an hour
//   well established  180 days or more 200 a day on day 180, rising to 500 on day 365 50 an hour
//
// No flood: the limits are proven by putting the counters (two Redis sorted sets per account) one below the limit with
// a short helper, and by one real run of ten follows for the "new" hour. Test ids start with "j": j1 to j13.

const NO_SUCH_USER = '00000000-0000-4000-8000-000000000000';
const TOO_QUICKLY_BODY = { statusCode: 429, message: FOLLOW_TOO_QUICKLY };

let adults: Account[] = [];
let minorTarget: Awaited<ReturnType<typeof verifiedAccount>>;
let restrictedTarget: Account;

/** A new adult follower (a day-0 account). */
const follower = (label: string) => registerViaApi({ age: 30, label });
const idOf = (i: number) => adults[i].userId;

test.beforeAll(async () => {
  test.setTimeout(240_000);
  // Targets that only ever receive follows; every follower below is made by the test that uses it.
  adults = [];
  for (let i = 0; i < 12; i += 1) adults.push(await registerViaApi({ age: 30, label: `pacet${i}` }));
  minorTarget = await verifiedAccount('pacemin', 15);
  restrictedTarget = await followRestrictedMinor('pacerest');
});

/** One probe: set the age and the counters, follow target a, then target b, then undo both follows. */
async function probe(
  who: Account,
  ageDays: number,
  fill: { hour?: number; day?: number; ageSeconds?: number },
  a = idOf(0),
  b = idOf(1),
) {
  await ageAccount(who.userId, ageDays);
  await followFillCounters(who.userId, fill);
  const first = await followRaw(who.accessToken, a);
  const second = await followRaw(who.accessToken, b);
  const counters = await followCounters(who.userId);
  await followRaw(who.accessToken, a, 'DELETE');
  await followRaw(who.accessToken, b, 'DELETE');
  return { first, second, counters };
}
const ok = { status: 200, body: { following: true } };

test.describe('follow pacing', () => {
  test('j1: a new account really is stopped at its eleventh follow in an hour, with plain words and a wait time, whoever the target is', async () => {
    const who = await follower('pacenew');
    for (let i = 0; i < 10; i += 1) {
      expect(await followRaw(who.accessToken, idOf(i)), `follow ${i + 1}`).toMatchObject(ok);
    }
    expect(await followCounters(who.userId)).toEqual({ hour: 10, day: 10 });
    const eleventh = await followRaw(who.accessToken, idOf(10));
    expect(eleventh.status).toBe(429);
    expect(eleventh.body).toEqual(TOO_QUICKLY_BODY);
    expect(eleventh.retryAfter).toBeGreaterThanOrEqual(1);
    expect(eleventh.retryAfter).toBeLessThanOrEqual(3600);
    // The same answer for an adult, a person who does not exist, an account under 18 and one still waiting for its guardian.
    for (const target of [idOf(11), NO_SUCH_USER, minorTarget.userId, restrictedTarget.userId]) {
      const res = await followRaw(who.accessToken, target);
      expect(res.status, target).toBe(429);
      expect(res.body, target).toEqual(TOO_QUICKLY_BODY);
      expect(res.retryAfter, target).not.toBeNull();
    }
    // Nothing was created or counted by the refusals.
    expect(await db().follow.count({ where: { followerId: who.userId } })).toBe(10);
    expect(await followRequestRow(who.userId, minorTarget.userId)).toBeNull();
    expect(await followCounters(who.userId)).toEqual({ hour: 10, day: 10 });
    // Unfollowing does not give a slot back.
    expect((await followRaw(who.accessToken, idOf(0), 'DELETE')).status).toBe(200);
    expect(await followCounters(who.userId)).toEqual({ hour: 10, day: 10 });
    expect((await followRaw(who.accessToken, idOf(10))).status).toBe(429);
  });

  test('j2: the hourly limit is 10, 25 or 50 by the age of the account, and the tiers change on day 28 and day 180', async () => {
    const who = await follower('pacehour');
    // [days old, follows already in the last hour, answer to the next follow, answer to the one after]
    const table: Array<[number, number, number, number]> = [
      [0, 9, 200, 429],
      [0, 10, 429, 429],
      [27, 9, 200, 429],
      [27, 10, 429, 429],
      [27, 24, 429, 429], // day 27 is still "new": 25 would have been allowed on day 28
      [28, 10, 200, 200], // 10 is nothing for an established account
      [28, 24, 200, 429],
      [28, 25, 429, 429],
      [179, 24, 200, 429],
      [179, 25, 429, 429],
      [180, 25, 200, 200], // 25 is nothing for a well established account
      [180, 49, 200, 429],
      [180, 50, 429, 429],
      [365, 49, 200, 429],
      [900, 50, 429, 429],
    ];
    for (const [days, inHour, first, second] of table) {
      const r = await probe(who, days, { hour: inHour });
      const label = `${days} days old with ${inHour} in the hour`;
      expect(r.first.status, `${label}: first`).toBe(first);
      expect(r.second.status, `${label}: second`).toBe(second);
      for (const refused of [r.first, r.second].filter((x) => x.status === 429)) {
        expect(refused.body, label).toEqual(TOO_QUICKLY_BODY);
        // The hourly wait is at most an hour; the daily one would be near 24 hours.
        expect(refused.retryAfter, label).toBeGreaterThanOrEqual(1);
        expect(refused.retryAfter, label).toBeLessThanOrEqual(3600);
      }
    }
  });

  test('j3: the daily limit rises one step a day: 20 on day 0, 100 on day 27, 150 on day 28, 200 on day 179 and 180, 500 from day 365', async () => {
    const who = await follower('pacedays');
    // [days old, the limit that day]. Worked out from the table in follow-pacing.constants.ts (rounded down).
    const limits: Array<[number, number]> = [
      [0, 20],
      [1, 22],
      [13, 58],
      [26, 97],
      [27, 100],
      [28, 150],
      [100, 173],
      [179, 200],
      [180, 200],
      [181, 201],
      [270, 345],
      [365, 500],
      [500, 500],
    ];
    for (const [days, limit] of limits) {
      const below = await probe(who, days, { hour: 0, day: limit - 1 });
      expect(below.first.status, `day ${days}: one below the limit (${limit - 1})`).toBe(200);
      expect(below.second.status, `day ${days}: at the limit`).toBe(429);
      expect(below.second.body).toEqual(TOO_QUICKLY_BODY);
      // A daily refusal asks for a wait of up to 24 hours, far more than the hourly one.
      expect(below.second.retryAfter, `day ${days}: wait`).toBeGreaterThan(3600);
      const at = await probe(who, days, { hour: 0, day: limit });
      expect(at.first.status, `day ${days}: already at the limit (${limit})`).toBe(429);
      expect(at.first.retryAfter, `day ${days}: wait at the limit`).toBeGreaterThan(3600);
    }
  });

  test('j4: the tier is read from the age of the account at the moment of each follow', async () => {
    const who = await follower('pacelive');
    await ageAccount(who.userId, 27);
    await followFillCounters(who.userId, { hour: 10 });
    expect((await followRaw(who.accessToken, idOf(0))).status).toBe(429);
    await ageAccount(who.userId, 28);
    expect(await followRaw(who.accessToken, idOf(0))).toMatchObject(ok);
    await ageAccount(who.userId, 5);
    // 11 in the last hour now, and a new account may have 10.
    expect((await followRaw(who.accessToken, idOf(1))).status).toBe(429);
    expect(await followCounters(who.userId)).toEqual({ hour: 11, day: 11 });
  });

  test('j5: what counts: every follow that is made, a request to an under-18, and nothing that is refused, repeated, undone or answered', async () => {
    const who = await follower('pacecount');
    const young = await verifiedAccount('pacecmin', 15);
    // A direct follow counts one.
    expect(await followRaw(who.accessToken, idOf(0))).toMatchObject(ok);
    expect(await followCounters(who.userId)).toEqual({ hour: 1, day: 1 });
    // Pressing Follow again counts nothing.
    expect(await followRaw(who.accessToken, idOf(0))).toMatchObject(ok);
    expect(await followCounters(who.userId)).toEqual({ hour: 1, day: 1 });
    // A request to an account under 18 counts one; asking again counts nothing.
    expect(await followRaw(who.accessToken, young.userId)).toMatchObject({ status: 200, body: { following: false, requested: true } });
    expect(await followCounters(who.userId)).toEqual({ hour: 2, day: 2 });
    expect(await followRaw(who.accessToken, young.userId)).toMatchObject({ status: 200, body: { requested: true } });
    expect(await followCounters(who.userId)).toEqual({ hour: 2, day: 2 });
    // Refused for another reason (missing, itself, blocked, waiting for a guardian): nothing is counted.
    expect((await followRaw(who.accessToken, NO_SUCH_USER)).status).toBe(404);
    expect((await followRaw(who.accessToken, who.userId)).status).toBe(400);
    expect((await followRaw(who.accessToken, restrictedTarget.userId)).status).toBe(404);
    expect((await api('POST', `/users/${idOf(1)}/block`, { token: who.accessToken, body: {} })).status).toBe(200);
    expect((await followRaw(who.accessToken, idOf(1))).status).toBe(403);
    expect(await followCounters(who.userId)).toEqual({ hour: 2, day: 2 });
    // Undoing counts nothing and gives nothing back: unfollow, and cancelling a waiting request.
    expect((await followRaw(who.accessToken, idOf(0), 'DELETE')).status).toBe(200);
    expect((await followRaw(who.accessToken, young.userId, 'DELETE')).status).toBe(200);
    expect(await followCounters(who.userId)).toEqual({ hour: 2, day: 2 });
    // The young account answering (approve, then after asking again decline) changes nobody's counters.
    await followRaw(who.accessToken, young.userId);
    expect(await followCounters(who.userId)).toEqual({ hour: 3, day: 3 });
    const request = await followRequestRow(who.userId, young.userId);
    expect((await api('POST', `/users/me/follow-requests/${request.id}/approve`, { token: young.token })).status).toBe(200);
    expect(await followCounters(who.userId)).toEqual({ hour: 3, day: 3 });
    expect(await followCounters(young.userId)).toEqual({ hour: 0, day: 0 });
    // An account under 18 following an adult is a follow like any other, and is paced by its own age.
    expect(await followRaw(young.token, idOf(2))).toMatchObject(ok);
    expect(await followCounters(young.userId)).toEqual({ hour: 1, day: 1 });
    // A refusal for speed takes nothing either.
    await followFillCounters(who.userId, { hour: 10 });
    expect((await followRaw(who.accessToken, idOf(3))).status).toBe(429);
    expect(await followCounters(who.userId)).toEqual({ hour: 10, day: 10 });
    expect(await followRow(who.userId, idOf(3))).toBeNull();
  });

  test('j6: the windows roll: an hour-old follow stops counting for the hour, a day-old one for the day, and an empty counter starts again', async () => {
    const who = await follower('pacerolls');
    // Ten follows made 61 minutes ago: out of the hour (and still in the day).
    await followFillCounters(who.userId, { hour: 10, ageSeconds: 3660 });
    expect(await followRaw(who.accessToken, idOf(0))).toMatchObject(ok);
    expect(await followCounters(who.userId)).toEqual({ hour: 1, day: 11 });
    // Twenty follows made 25 hours ago: out of the day as well.
    await followFillCounters(who.userId, { hour: 0, day: 20, ageSeconds: 25 * 3600 });
    expect(await followRaw(who.accessToken, idOf(1))).toMatchObject(ok);
    expect(await followCounters(who.userId)).toEqual({ hour: 1, day: 1 });
    // Twenty follows made 23h 53m ago: still in the day; the wait asked for is the few minutes until the oldest leaves.
    await followFillCounters(who.userId, { hour: 0, day: 20, ageSeconds: 86_000 });
    const held = await followRaw(who.accessToken, idOf(2));
    expect(held.status).toBe(429);
    expect(held.body).toEqual(TOO_QUICKLY_BODY);
    expect(held.retryAfter).toBeGreaterThanOrEqual(300);
    expect(held.retryAfter).toBeLessThanOrEqual(500);
    // Wiping the counters (what waiting does) lets the follow through.
    await followClearCounters(who.userId);
    expect(await followRaw(who.accessToken, idOf(2))).toMatchObject(ok);
    expect(await followCounters(who.userId)).toEqual({ hour: 1, day: 1 });
  });

  test('j7: the hourly and the daily limit both apply, and the one that bites first is the one reported', async () => {
    const who = await follower('pacebothlim');
    // Day 0: 20 a day, 10 an hour. 15 in the day but none in the last hour: the hour is free.
    await ageAccount(who.userId, 0);
    await followFillCounters(who.userId, { hour: 0, day: 15 });
    expect(await followRaw(who.accessToken, idOf(0))).toMatchObject(ok);
    // 19 in the day and 5 in the hour: one more is allowed (the day reaches 20), and then the day stops it.
    await followFillCounters(who.userId, { hour: 5, day: 19 });
    expect(await followRaw(who.accessToken, idOf(1))).toMatchObject(ok);
    const dayFull = await followRaw(who.accessToken, idOf(2));
    expect(dayFull.status).toBe(429);
    expect(dayFull.retryAfter).toBeGreaterThan(3600);
    // Hour full and day not: the hourly wait.
    await followFillCounters(who.userId, { hour: 10, day: 12 });
    const hourFull = await followRaw(who.accessToken, idOf(2));
    expect(hourFull.status).toBe(429);
    expect(hourFull.retryAfter).toBeLessThanOrEqual(3600);
    expect(hourFull.body).toEqual(dayFull.body);
  });

  test('j8: desktop 1280, profile: Follow answers with the plain words, nothing is followed, and the button works again once the wait is over', async ({ browser }) => {
    const who = await verifiedAccount('paceui', 30);
    const target = await verifiedAccount('paceuit', 30);
    await followFillCounters(who.userId, { hour: 10 });
    const page = await signedInPage(browser, who, { path: `/users/${target.userId}` });
    const follow = page.getByRole('button', { name: 'Follow', exact: true });
    await follow.focus();
    await page.keyboard.press('Enter');
    const alert = page.getByRole('alert').filter({ hasText: FOLLOW_TOO_QUICKLY });
    await expect(alert).toBeVisible();
    await expect(alert).toHaveText(FOLLOW_TOO_QUICKLY);
    await expect(follow).toBeVisible();
    await expect(follow).toHaveAttribute('aria-pressed', 'false');
    expect(await followRow(who.userId, target.userId)).toBeNull();
    expect(await followCounters(who.userId)).toEqual({ hour: 10, day: 10 });
    // The words are the same for an account under 18, and no request is made.
    const young = await verifiedAccount('paceuim', 15);
    await page.goto(`/users/${young.userId}`);
    await page.getByRole('button', { name: 'Follow', exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: FOLLOW_TOO_QUICKLY })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Follow', exact: true })).toBeVisible();
    expect(await followRequestRow(who.userId, young.userId)).toBeNull();
    // The wait is over: the next press goes through and the words go away.
    await followClearCounters(who.userId);
    await page.goto(`/users/${target.userId}`);
    await page.getByRole('button', { name: 'Follow', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Following', exact: true })).toBeVisible();
    await expect(page.getByText(FOLLOW_TOO_QUICKLY)).toHaveCount(0);
    expect(await followRow(who.userId, target.userId)).not.toBeNull();
    await page.context().close();
  });

  test('j9: mobile 390, profile: the words fit on the screen, the Follow button is a full-size target, nothing scrolls sideways', async ({ browser }) => {
    const who = await verifiedAccount('pacemob', 30);
    const target = await verifiedAccount('pacemobt', 30);
    await followFillCounters(who.userId, { hour: 10 });
    const page = await signedInPage(browser, who, { viewport: MOBILE, path: `/users/${target.userId}` });
    const follow = page.getByRole('button', { name: 'Follow', exact: true });
    await expect(follow).toBeVisible();
    await expectTapTargets(follow, 44);
    await follow.click();
    const alert = page.getByRole('alert').filter({ hasText: FOLLOW_TOO_QUICKLY });
    await expect(alert).toBeVisible();
    await expectInsideViewport(page, alert);
    await expectNoSidewaysScroll(page);
    await expect(follow).toBeVisible();
    expect(await followRow(who.userId, target.userId)).toBeNull();
    await page.context().close();
  });

  test('j10: a request to an account under 18 uses a slot on the screen too: Requested, then the next follow is stopped', async ({ browser }) => {
    const who = await verifiedAccount('pacereq', 30);
    const young = await verifiedAccount('pacereqm', 15);
    const target = await verifiedAccount('pacereqt', 30);
    await followFillCounters(who.userId, { hour: 9 });
    const page = await signedInPage(browser, who, { path: `/users/${young.userId}` });
    await page.getByRole('button', { name: 'Follow', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Requested', exact: true })).toBeVisible();
    expect(await followCounters(who.userId)).toEqual({ hour: 10, day: 10 });
    await page.goto(`/users/${target.userId}`);
    await page.getByRole('button', { name: 'Follow', exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: FOLLOW_TOO_QUICKLY })).toBeVisible();
    expect(await followRow(who.userId, target.userId)).toBeNull();
    // Cancelling the request from the profile is not a follow: it is never refused for speed.
    await page.goto(`/users/${young.userId}`);
    await page.getByRole('button', { name: 'Requested', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Follow', exact: true })).toBeVisible();
    await expect(page.getByText(FOLLOW_TOO_QUICKLY)).toHaveCount(0);
    expect(await followRequestRow(who.userId, young.userId)).toBeNull();
    await page.context().close();
  });

  test('j11: the Suggested people list shows the same words on its own Follow button', async ({ browser }) => {
    const who = await verifiedAccount('pacesug', 30);
    await verifiedAccount('pacesugt', 30);
    await followFillCounters(who.userId, { hour: 10 });
    const page = await signedInPage(browser, who, { path: '/search' });
    const panel = page.getByRole('region', { name: 'Suggested' });
    const first = panel.getByRole('button', { name: /^Follow / }).first();
    await expect(first).toBeVisible();
    await first.click();
    await expect(panel.getByRole('alert').filter({ hasText: FOLLOW_TOO_QUICKLY })).toBeVisible();
    expect(await db().follow.count({ where: { followerId: who.userId } })).toBe(0);
    expect(await followCounters(who.userId)).toEqual({ hour: 10, day: 10 });
    await page.context().close();
  });

  test('j12: the follow route needs a sign-in, and the refusal body is only the plain words', async () => {
    expect((await api('POST', `/users/${idOf(0)}/follow`)).status).toBe(401);
    const who = await follower('pacebody');
    await followFillCounters(who.userId, { hour: 10 });
    const refused = await followRaw(who.accessToken, idOf(0));
    expect(refused.status).toBe(429);
    // Exactly the status and the words: no id, no name, no tier, no number of follows or minutes in the text.
    expect(Object.keys(refused.body).sort()).toEqual(['message', 'statusCode']);
    expect(refused.body.message).not.toMatch(/\d|tier|hour|day|minute|limit/i);
  });

  test('j13: every account is paced on its own counters', async () => {
    const a = await follower('pacesepa');
    const b = await follower('pacesepb');
    await followFillCounters(a.userId, { hour: 10 });
    expect((await followRaw(a.accessToken, idOf(0))).status).toBe(429);
    // Another account is paced on its own counters.
    expect(await followRaw(b.accessToken, idOf(0))).toMatchObject(ok);
    expect(await followCounters(b.userId)).toEqual({ hour: 1, day: 1 });
    expect(await followCounters(a.userId)).toEqual({ hour: 10, day: 10 });
  });
});
