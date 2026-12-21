import { test, expect, type Page } from '@playwright/test';
import { api, db, loginViaUi, verifiedAccount, type Verified } from '../support/helpers';
import { addClub, join, RUN } from '../support/clubs-q5';
import {
  DESKTOP,
  MOBILE,
  expectInsideViewport,
  expectNoSidewaysScroll,
  expectTapTargets,
  followAsk,
  followBackdateDecision,
  followNotifications,
  followRaw,
  followRequestRow,
  followRestrictedMinor,
  followRow,
  followStubApi,
  q4Label,
  signedInPage,
} from '../support/q4-account';

// QA-Q4, area: /follow-requests. An adult who follows an account under 18 sends a request; the younger account
// approves or declines each one, on the page or on the notification row. The words come from the code
// (FollowRequestsPage.tsx, FollowRequestActions.tsx, OtherProfilePage.tsx, NotificationCentrePage.tsx); the behaviour is
// the founder's decision of 2026-12-17 (adults following under-18s become requests) and of 2026-12-19 (the Follow button
// reads "Requested" while a request waits and for 30 days after a decline, and a decline tells the person nothing).
// Test ids start with "i": i1 to i21.

const NONE_WAITING = 'You have no follow requests waiting.';
const INTRO =
  'These people asked to follow you. Someone you approve can see your posts as a follower. Someone you decline is not told.';
const NO_SUCH_USER = '00000000-0000-4000-8000-000000000000';

/** A verified adult and a verified under-18 account whose guardian has said yes. */
async function pair(label: string): Promise<{ adult: Verified; minor: Verified }> {
  const adult = await verifiedAccount(`${label}a`, 30);
  const minor = await verifiedAccount(`${label}m`, 15);
  return { adult, minor };
}
const requestsOf = (token: string) => api('GET', '/users/me/follow-requests', { token });
const rowOf = (page: Page, name: string) => page.locator('.follow-requests__row').filter({ hasText: name });
const approveButton = (page: Page, name: string) => page.getByRole('button', { name: `Approve follow request from ${name}` });
const declineButton = (page: Page, name: string) => page.getByRole('button', { name: `Decline follow request from ${name}` });
const profileFollowButton = (page: Page, label: 'Follow' | 'Requested' | 'Following') =>
  page.getByRole('button', { name: label, exact: true });
const needsApprovalNote = (page: Page, name: string) => page.getByText(`${name} needs to approve your request first.`);

test.describe('follow requests: the page', () => {
  test('i1: a young account with nothing waiting sees the heading, the intro and the empty line (desktop)', async ({ browser }) => {
    const minor = await verifiedAccount('emptym', 15);
    const page = await signedInPage(browser, minor, { path: '/follow-requests' });
    await expect(page.getByRole('heading', { name: 'Follow requests', level: 1 })).toBeVisible();
    await expect(page.getByText(INTRO)).toBeVisible();
    await expect(page.getByText(NONE_WAITING)).toBeVisible();
    await expect(page.locator('.follow-requests__row')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Load more' })).toHaveCount(0);
    await expectNoSidewaysScroll(page);
    await page.context().close();
  });

  test('i2: while the list is loading the page says "Loading…", then shows the answer', async ({ browser }) => {
    const { adult, minor } = await pair('load');
    await followAsk(adult.token, adult.userId, minor.userId);
    const page = await signedInPage(browser, minor);
    const slow = await followStubApi(page, /\/users\/me\/follow-requests$/, { methods: ['GET'], delayMs: 2500 });
    await page.goto('/follow-requests');
    await expect(page.locator('main.follow-requests').getByRole('status').filter({ hasText: 'Loading…' })).toBeVisible();
    await expect(page.getByText(NONE_WAITING)).toHaveCount(0);
    await expect(rowOf(page, adult.username)).toBeVisible();
    await expect(page.locator('main.follow-requests').getByText('Loading…')).toHaveCount(0);
    expect(slow.hits()).toBeGreaterThanOrEqual(1);
    await page.context().close();
  });

  test('i3: when the list cannot be loaded the page says so and "Try again" gets it', async ({ browser }) => {
    const { adult, minor } = await pair('err');
    await followAsk(adult.token, adult.userId, minor.userId);
    const page = await signedInPage(browser, minor);
    // Every list call fails until the stub is lifted: the dev server's StrictMode runs the page's first load twice.
    const broken = await followStubApi(page, /\/users\/me\/follow-requests$/, { methods: ['GET'], status: 500, body: {} });
    await page.goto('/follow-requests');
    const alert = page.getByRole('alert').filter({ hasText: 'Couldn’t load your follow requests.' });
    await expect(alert).toBeVisible();
    await expect(page.getByText(NONE_WAITING)).toHaveCount(0);
    await expect(rowOf(page, adult.username)).toHaveCount(0);
    expect(broken.hits()).toBeGreaterThanOrEqual(1);
    await broken.stop();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(rowOf(page, adult.username)).toBeVisible();
    await expect(alert).toHaveCount(0);
    await page.context().close();
  });

  test('i4: an adult presses Follow on an account under 18: the button reads Requested, nothing is followed, the young account is told once', async ({
    browser,
  }) => {
    const { adult, minor } = await pair('ask');
    const page = await signedInPage(browser, adult, { path: `/users/${minor.userId}` });
    await expect(profileFollowButton(page, 'Follow')).toBeVisible();
    await expect(needsApprovalNote(page, minor.username)).toHaveCount(0);
    await profileFollowButton(page, 'Follow').click();
    await expect(profileFollowButton(page, 'Requested')).toBeVisible();
    await expect(profileFollowButton(page, 'Requested')).toHaveAttribute('aria-pressed', 'true');
    await expect(needsApprovalNote(page, minor.username)).toBeVisible();
    // Data: one waiting request, no follow row, one follow_request notification for the young account.
    const request = await followRequestRow(adult.userId, minor.userId);
    expect(request).toMatchObject({ status: 'pending', decidedAt: null });
    expect(await followRow(adult.userId, minor.userId)).toBeNull();
    const notes = await followNotifications(minor.userId, 'follow_request');
    expect(notes).toHaveLength(1);
    expect(notes[0].payloadRefId).toBe(adult.userId);
    // The words survive a reload, and pressing Follow again over the API changes nothing.
    await page.reload();
    await expect(profileFollowButton(page, 'Requested')).toBeVisible();
    await expect(needsApprovalNote(page, minor.username)).toBeVisible();
    const again = await followRaw(adult.token, minor.userId);
    expect(again).toMatchObject({ status: 200, body: { following: false, requested: true } });
    expect(await db().followRequest.count({ where: { requesterId: adult.userId, targetId: minor.userId } })).toBe(1);
    expect(await followNotifications(minor.userId, 'follow_request')).toHaveLength(1);
    // Nobody is shown as a follower yet.
    const followers = await api('GET', `/users/${minor.userId}/followers`, { token: minor.token });
    expect(followers.body.items).toEqual([]);
    const profile = await api('GET', `/users/${minor.userId}/public-profile`, { token: adult.token });
    expect(profile.body).toMatchObject({ isFollowing: false, followRequested: true });
    await page.context().close();
  });

  test('i5: the young account approves from the page with the keyboard; the adult then follows and is told', async ({ browser }) => {
    const { adult, minor } = await pair('appr');
    await followAsk(adult.token, adult.userId, minor.userId);
    const page = await signedInPage(browser, minor, { path: '/follow-requests' });
    const row = rowOf(page, adult.username);
    await expect(row).toBeVisible();
    await expect(row.getByRole('link', { name: adult.username })).toHaveAttribute('href', `/users/${adult.userId}`);
    // Keyboard: Approve comes first, Tab reaches Decline, Shift+Tab goes back, Enter answers.
    await approveButton(page, adult.username).focus();
    await expect(approveButton(page, adult.username)).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(declineButton(page, adult.username)).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(approveButton(page, adult.username)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(row.getByRole('status').filter({ hasText: `${adult.username} now follows you.` })).toBeVisible();
    await expect(approveButton(page, adult.username)).toHaveCount(0);
    await expect(declineButton(page, adult.username)).toHaveCount(0);
    // Data.
    const request = await followRequestRow(adult.userId, minor.userId);
    expect(request.status).toBe('approved');
    expect(request.decidedAt).not.toBeNull();
    expect(await followRow(adult.userId, minor.userId)).not.toBeNull();
    const told = await followNotifications(adult.userId, 'follow_request_approved');
    expect(told).toHaveLength(1);
    expect(told[0].payloadRefId).toBe(minor.userId);
    expect((await requestsOf(minor.token)).body.items).toEqual([]);
    const followers = await api('GET', `/users/${minor.userId}/followers`, { token: minor.token });
    expect(followers.body.items.map((i: { id: string }) => i.id)).toEqual([adult.userId]);
    // A second answer to the same request is "not there".
    const requestId = request.id as string;
    expect((await api('POST', `/users/me/follow-requests/${requestId}/approve`, { token: minor.token })).status).toBe(404);
    expect((await api('POST', `/users/me/follow-requests/${requestId}/decline`, { token: minor.token })).status).toBe(404);
    await page.reload();
    await expect(page.getByText(NONE_WAITING)).toBeVisible();
    // The adult: the profile says Following, with no "needs to approve" line; the notification row says who approved.
    const adultPage = await signedInPage(browser, adult, { path: `/users/${minor.userId}` });
    await expect(profileFollowButton(adultPage, 'Following')).toBeVisible();
    await expect(needsApprovalNote(adultPage, minor.username)).toHaveCount(0);
    await adultPage.goto('/notifications');
    await expect(adultPage.locator('.notif-row').filter({ hasText: `${minor.username} approved your follow request` })).toBeVisible();
    await adultPage.context().close();
    await page.context().close();
  });

  test('i6: a decline is silent: the adult is told nothing and still sees Requested', async ({ browser }) => {
    const { adult, minor } = await pair('decl');
    await followAsk(adult.token, adult.userId, minor.userId);
    const adultNotesBefore = await db().notification.count({ where: { userId: adult.userId } });
    const page = await signedInPage(browser, minor, { path: '/follow-requests' });
    await expect(rowOf(page, adult.username)).toBeVisible();
    await declineButton(page, adult.username).click();
    await expect(rowOf(page, adult.username).getByRole('status').filter({ hasText: 'Request declined.' })).toBeVisible();
    await expect(approveButton(page, adult.username)).toHaveCount(0);
    const request = await followRequestRow(adult.userId, minor.userId);
    expect(request.status).toBe('declined');
    expect(request.decidedAt).not.toBeNull();
    expect(await followRow(adult.userId, minor.userId)).toBeNull();
    expect(await db().notification.count({ where: { userId: adult.userId } })).toBe(adultNotesBefore);
    await page.reload();
    await expect(page.getByText(NONE_WAITING)).toBeVisible();
    // The adult cannot tell a decline from a wait.
    const adultPage = await signedInPage(browser, adult, { path: `/users/${minor.userId}` });
    await expect(profileFollowButton(adultPage, 'Requested')).toBeVisible();
    await expect(needsApprovalNote(adultPage, minor.username)).toBeVisible();
    const again = await followRaw(adult.token, minor.userId);
    expect(again).toMatchObject({ status: 200, body: { following: false, requested: true } });
    expect((await followRequestRow(adult.userId, minor.userId)).status).toBe('declined');
    expect((await requestsOf(minor.token)).body.items).toEqual([]);
    await adultPage.context().close();
    await page.context().close();
  });

  test('i7: a declined request may be asked again only after 30 days (time moved in the database)', async () => {
    const { adult, minor } = await pair('thirty');
    const first = await followAsk(adult.token, adult.userId, minor.userId);
    await api('POST', `/users/me/follow-requests/${first.id}/decline`, { token: minor.token });
    // 29 days: still the same words, still declined, nothing new for the young account.
    await followBackdateDecision(first.id, 29);
    expect(await followRaw(adult.token, minor.userId)).toMatchObject({ status: 200, body: { following: false, requested: true } });
    expect((await followRequestRow(adult.userId, minor.userId)).status).toBe('declined');
    expect((await requestsOf(minor.token)).body.items).toEqual([]);
    const profileAt29 = await api('GET', `/users/${minor.userId}/public-profile`, { token: adult.token });
    expect(profileAt29.body.followRequested).toBe(true);
    // 31 days: asking again opens a new waiting request, and the profile still reads Requested.
    await followBackdateDecision(first.id, 31);
    const profileAt31 = await api('GET', `/users/${minor.userId}/public-profile`, { token: adult.token });
    expect(profileAt31.body.followRequested).toBe(false);
    expect(await followRaw(adult.token, minor.userId)).toMatchObject({ status: 200, body: { following: false, requested: true } });
    const reopened = await followRequestRow(adult.userId, minor.userId);
    expect(reopened).toMatchObject({ id: first.id, status: 'pending', decidedAt: null });
    const list = await requestsOf(minor.token);
    expect(list.body.items).toHaveLength(1);
    expect(list.body.items[0].requester.id).toBe(adult.userId);
    expect((await api('GET', `/users/${minor.userId}/public-profile`, { token: adult.token })).body.followRequested).toBe(true);
  });

  test('i8: pressing Requested cancels the waiting request; Follow asks again', async ({ browser }) => {
    const { adult, minor } = await pair('cancel');
    await followAsk(adult.token, adult.userId, minor.userId);
    const page = await signedInPage(browser, adult, { path: `/users/${minor.userId}` });
    await expect(profileFollowButton(page, 'Requested')).toBeVisible();
    await profileFollowButton(page, 'Requested').click();
    await expect(profileFollowButton(page, 'Follow')).toBeVisible();
    await expect(needsApprovalNote(page, minor.username)).toHaveCount(0);
    expect(await followRequestRow(adult.userId, minor.userId)).toBeNull();
    expect((await requestsOf(minor.token)).body.items).toEqual([]);
    await profileFollowButton(page, 'Follow').click();
    await expect(profileFollowButton(page, 'Requested')).toBeVisible();
    expect((await followRequestRow(adult.userId, minor.userId)).status).toBe('pending');
    expect((await requestsOf(minor.token)).body.items).toHaveLength(1);
    await page.context().close();
  });

  test('i9: the notification row carries Approve and Decline; the row text opens the list', async ({ browser }) => {
    const minor = await verifiedAccount('notem', 15);
    const adultA = await verifiedAccount('noteaa', 30);
    const adultB = await verifiedAccount('notebb', 30);
    await followAsk(adultA.token, adultA.userId, minor.userId);
    await followAsk(adultB.token, adultB.userId, minor.userId);
    const page = await signedInPage(browser, minor, { path: '/notifications' });
    const rowA = page.locator('.notif-row').filter({ hasText: `${adultA.username} asked to follow you` });
    const rowB = page.locator('.notif-row').filter({ hasText: `${adultB.username} asked to follow you` });
    await expect(rowA).toBeVisible();
    await expect(rowB).toBeVisible();
    await expect(approveButton(page, adultA.username)).toBeVisible();
    await expect(declineButton(page, adultB.username)).toBeVisible();
    await approveButton(page, adultA.username).click();
    await expect(rowA.getByRole('status').filter({ hasText: `${adultA.username} now follows you.` })).toBeVisible();
    await declineButton(page, adultB.username).click();
    await expect(rowB.getByRole('status').filter({ hasText: 'Request declined.' })).toBeVisible();
    expect((await followRequestRow(adultA.userId, minor.userId)).status).toBe('approved');
    expect(await followRow(adultA.userId, minor.userId)).not.toBeNull();
    expect((await followRequestRow(adultB.userId, minor.userId)).status).toBe('declined');
    expect(await followRow(adultB.userId, minor.userId)).toBeNull();
    expect(await followNotifications(adultA.userId, 'follow_request_approved')).toHaveLength(1);
    expect(await followNotifications(adultB.userId, 'follow_request_approved')).toHaveLength(0);
    // After a reload the answered rows have no buttons any more.
    await page.reload();
    await expect(page.locator('.notif-row').filter({ hasText: `${adultA.username} asked to follow you` })).toBeVisible();
    await expect(page.getByRole('button', { name: /follow request from/ })).toHaveCount(0);
    await page.context().close();
    // The row text of a waiting request opens /follow-requests.
    const second = await verifiedAccount('notem2', 15);
    const adultC = await verifiedAccount('notecc', 30);
    await followAsk(adultC.token, adultC.userId, second.userId);
    const page2 = await signedInPage(browser, second, { path: '/notifications' });
    await page2.locator('.notif-row__main').filter({ hasText: `${adultC.username} asked to follow you` }).click();
    await expect(page2).toHaveURL(/\/follow-requests$/);
    await expect(rowOf(page2, adultC.username)).toBeVisible();
    await page2.context().close();
  });

  test('i10: what an adult is refused: an adult has no list, and nobody but the addressee can answer', async ({ browser }) => {
    const { adult, minor } = await pair('role');
    const other = await verifiedAccount('rolemo', 15);
    const stranger = await verifiedAccount('rolead', 30);
    const request = await followAsk(adult.token, adult.userId, minor.userId);
    // An adult's list is empty (the rule applies only to an account under 18) and the page says so.
    expect(await requestsOf(adult.token)).toMatchObject({ status: 200, body: { items: [], nextCursor: null } });
    const page = await signedInPage(browser, adult, { path: '/follow-requests' });
    await expect(page.getByText(NONE_WAITING)).toBeVisible();
    await expect(page.locator('.follow-requests__row')).toHaveCount(0);
    await page.context().close();
    // The asker, another young account and another adult all get the same "not found"; nothing changes.
    for (const who of [adult, other, stranger]) {
      for (const answer of ['approve', 'decline']) {
        const res = await api('POST', `/users/me/follow-requests/${request.id}/${answer}`, { token: who.token });
        expect(res.status, `${who.username} ${answer}`).toBe(404);
      }
    }
    expect((await requestsOf(other.token)).body.items).toEqual([]);
    expect((await requestsOf(minor.token)).body.items).toHaveLength(1);
    expect(await followRequestRow(adult.userId, minor.userId)).toMatchObject({ status: 'pending', decidedAt: null });
    expect(await followRow(adult.userId, minor.userId)).toBeNull();
    // An id that does not exist is the same answer.
    expect((await api('POST', `/users/me/follow-requests/${NO_SUCH_USER}/approve`, { token: minor.token })).status).toBe(404);
  });

  test('i11: signed out: the page cannot load the list and says so; the routes refuse without a sign-in', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: DESKTOP });
    const page = await ctx.newPage();
    await page.goto('/follow-requests');
    await expect(page.getByRole('heading', { name: 'Follow requests', level: 1 })).toBeVisible();
    await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t load your follow requests.' })).toBeVisible();
    await expect(page.locator('.follow-requests__row')).toHaveCount(0);
    await expect(page.getByText(NONE_WAITING)).toHaveCount(0);
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t load your follow requests.' })).toBeVisible();
    await ctx.close();
    expect((await api('GET', '/users/me/follow-requests')).status).toBe(401);
    expect((await api('POST', `/users/me/follow-requests/${NO_SUCH_USER}/approve`)).status).toBe(401);
    expect((await api('POST', `/users/me/follow-requests/${NO_SUCH_USER}/decline`)).status).toBe(401);
  });

  test('i12: a young account still waiting for its guardian: no list, cannot be asked, cannot ask', async ({ browser }) => {
    const adult = await verifiedAccount('rpadult', 30);
    const restricted = await followRestrictedMinor('rpminor');
    // The list is empty and the page says so.
    expect(await requestsOf(restricted.accessToken)).toMatchObject({ status: 200, body: { items: [] } });
    const ctx = await browser.newContext({ viewport: DESKTOP });
    const page = await ctx.newPage();
    await loginViaUi(page, restricted.email);
    await expect(page).not.toHaveURL(/\/login/);
    await page.goto('/follow-requests');
    await expect(page.getByRole('heading', { name: 'Follow requests', level: 1 })).toBeVisible();
    await expect(page.getByText(NONE_WAITING)).toBeVisible();
    await ctx.close();
    // An adult asking to follow it gets the same answer as for an account that does not exist; no row is made.
    const asked = await followRaw(adult.token, restricted.userId);
    const missing = await followRaw(adult.token, NO_SUCH_USER);
    expect(asked.status).toBe(404);
    expect(asked.body).toEqual(missing.body);
    expect(await db().followRequest.count({ where: { targetId: restricted.userId } })).toBe(0);
    // It cannot follow anyone until the guardian has approved.
    const own = await followRaw(restricted.accessToken, adult.userId);
    expect(own.status).toBe(403);
    expect(own.body.code).toBe('guardian_consent_pending');
    expect(await followRow(restricted.userId, adult.userId)).toBeNull();
  });

  test('i13: following without a request: an adult an adult, an under-18 an adult or another under-18', async ({ browser }) => {
    const adultA = await verifiedAccount('dirada', 30);
    const adultB = await verifiedAccount('dirbdd', 30);
    const minorA = await verifiedAccount('dirma', 15);
    const minorB = await verifiedAccount('dirmb', 15);
    expect(await followRaw(adultA.token, adultB.userId)).toMatchObject({ status: 200, body: { following: true } });
    expect(await followRaw(minorA.token, adultB.userId)).toMatchObject({ status: 200, body: { following: true } });
    expect(await followRaw(minorA.token, minorB.userId)).toMatchObject({ status: 200, body: { following: true } });
    const ids = [adultA.userId, minorA.userId];
    expect(await db().followRequest.count({ where: { requesterId: { in: ids } } })).toBe(0);
    expect(await followRow(adultA.userId, adultB.userId)).not.toBeNull();
    expect(await followRow(minorA.userId, adultB.userId)).not.toBeNull();
    expect(await followRow(minorA.userId, minorB.userId)).not.toBeNull();
    // On the screen: an under-18 account follows an adult with one press, and there is no approval line.
    const adultC = await verifiedAccount('dircdd', 30);
    const page = await signedInPage(browser, minorB, { path: `/users/${adultC.userId}` });
    await profileFollowButton(page, 'Follow').click();
    await expect(profileFollowButton(page, 'Following')).toBeVisible();
    await expect(needsApprovalNote(page, adultC.username)).toHaveCount(0);
    expect(await followRow(minorB.userId, adultC.userId)).not.toBeNull();
    await page.context().close();
  });

  test('i14: someone who already followed stays a follower: no new request, and after Unfollow they must ask', async ({ browser }) => {
    const { adult, minor } = await pair('legacy');
    // A follow row that exists from before the rule (written directly, a time workaround).
    await db().follow.create({ data: { followerId: adult.userId, followeeId: minor.userId } });
    expect(await followRaw(adult.token, minor.userId)).toMatchObject({ status: 200, body: { following: true } });
    expect(await followRequestRow(adult.userId, minor.userId)).toBeNull();
    expect((await requestsOf(minor.token)).body.items).toEqual([]);
    const page = await signedInPage(browser, adult, { path: `/users/${minor.userId}` });
    await expect(profileFollowButton(page, 'Following')).toBeVisible();
    await profileFollowButton(page, 'Following').click();
    await expect(profileFollowButton(page, 'Follow')).toBeVisible();
    expect(await followRow(adult.userId, minor.userId)).toBeNull();
    await profileFollowButton(page, 'Follow').click();
    await expect(profileFollowButton(page, 'Requested')).toBeVisible();
    expect((await followRequestRow(adult.userId, minor.userId)).status).toBe('pending');
    await page.context().close();
  });

  test('i15: a block takes the waiting request away, in either direction, and unblocking does not bring it back', async ({ browser }) => {
    const { adult, minor } = await pair('blk');
    const request = await followAsk(adult.token, adult.userId, minor.userId);
    const page = await signedInPage(browser, minor, { path: '/follow-requests' });
    await expect(rowOf(page, adult.username)).toBeVisible();
    // The young account blocks the adult.
    expect((await api('POST', `/users/${adult.userId}/block`, { token: minor.token, body: {} })).status).toBe(200);
    expect(await followRequestRow(adult.userId, minor.userId)).toBeNull();
    expect((await requestsOf(minor.token)).body.items).toEqual([]);
    expect((await api('POST', `/users/me/follow-requests/${request.id}/approve`, { token: minor.token })).status).toBe(404);
    await page.reload();
    await expect(page.getByText(NONE_WAITING)).toBeVisible();
    // The adult can no longer ask: the same "not found" as for a missing account.
    const refused = await followRaw(adult.token, minor.userId);
    const missing = await followRaw(adult.token, NO_SUCH_USER);
    expect(refused.status).toBe(404);
    expect(refused.body).toEqual(missing.body);
    expect(await followRequestRow(adult.userId, minor.userId)).toBeNull();
    // Unblock: the old request is not restored; asking again makes a new one.
    expect((await api('DELETE', `/users/${adult.userId}/block`, { token: minor.token })).status).toBe(200);
    expect(await followRequestRow(adult.userId, minor.userId)).toBeNull();
    expect((await requestsOf(minor.token)).body.items).toEqual([]);
    expect(await followRaw(adult.token, minor.userId)).toMatchObject({ status: 200, body: { requested: true } });
    expect((await requestsOf(minor.token)).body.items).toHaveLength(1);
    await page.context().close();
    // The adult blocks the young account: the waiting request goes too.
    const second = await pair('blk2');
    await followAsk(second.adult.token, second.adult.userId, second.minor.userId);
    expect((await api('POST', `/users/${second.minor.userId}/block`, { token: second.adult.token, body: {} })).status).toBe(200);
    expect(await followRequestRow(second.adult.userId, second.minor.userId)).toBeNull();
    expect((await requestsOf(second.minor.token)).body.items).toEqual([]);
  });

  test('i16: at 18 the waiting requests lapse: no list, no answer; the row is left as it was (age changed in the database)', async () => {
    const { adult, minor } = await pair('eighteen');
    const request = await followAsk(adult.token, adult.userId, minor.userId);
    await db().user.update({ where: { id: minor.userId }, data: { isMinor: false } });
    expect((await requestsOf(minor.token)).body.items).toEqual([]);
    expect((await api('POST', `/users/me/follow-requests/${request.id}/approve`, { token: minor.token })).status).toBe(404);
    expect(await followRequestRow(adult.userId, minor.userId)).toMatchObject({ status: 'pending' });
    expect(await followRow(adult.userId, minor.userId)).toBeNull();
    // From now on an adult follows this account directly.
    const profile = await api('GET', `/users/${minor.userId}/public-profile`, { token: adult.token });
    expect(profile.body.followRequested).toBe(false);
    expect(await followRaw(adult.token, minor.userId)).toMatchObject({ status: 200, body: { following: true } });
  });

  test('i17: a long list: "Load more", its own "Loading…", and a failure that keeps what is shown', async ({ browser }) => {
    const { adult, minor } = await pair('more');
    const item = (id: string, name: string) => ({
      id,
      createdAt: new Date().toISOString(),
      requester: { id: adult.userId, publicName: name, picture: null },
    });
    const page = await signedInPage(browser, minor);
    // Synthetic pages: the real list holds 20 a page and creating 21 adults would only prove the same thing slowly.
    await followStubApi(page, /\/users\/me\/follow-requests$/, {
      methods: ['GET'],
      status: 200,
      body: { items: [item('syn-1', 'Synthetic One'), item('syn-2', 'Synthetic Two')], nextCursor: 'syn-cursor' },
    });
    const failing = await followStubApi(page, /\/users\/me\/follow-requests\?cursor=/, { methods: ['GET'], status: 500, body: {}, times: 1 });
    await page.goto('/follow-requests');
    await expect(rowOf(page, 'Synthetic One')).toBeVisible();
    await expect(rowOf(page, 'Synthetic Two')).toBeVisible();
    const more = page.getByRole('button', { name: 'Load more' });
    await expect(more).toBeVisible();
    await more.click();
    await expect(page.getByRole('alert').filter({ hasText: /Couldn.t load follow requests \(500\)\./ })).toBeVisible();
    await expect(rowOf(page, 'Synthetic Two')).toBeVisible();
    await expect(more).toBeVisible();
    await failing.stop();
    await followStubApi(page, /\/users\/me\/follow-requests\?cursor=/, {
      methods: ['GET'],
      status: 200,
      delayMs: 1200,
      body: { items: [item('syn-3', 'Synthetic Three')], nextCursor: null },
    });
    await more.click();
    await expect(page.getByRole('button', { name: 'Loading…' })).toBeDisabled();
    await expect(rowOf(page, 'Synthetic Three')).toBeVisible();
    await expect(page.getByRole('button', { name: /Load more|Loading…/ })).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.locator('.follow-requests__row')).toHaveCount(3);
    await page.context().close();
  });

  test('i18: answering: a request already withdrawn, a server error, and the buttons while the answer is being saved', async ({ browser }) => {
    const { adult, minor } = await pair('answ');
    await followAsk(adult.token, adult.userId, minor.userId);
    const page = await signedInPage(browser, minor, { path: '/follow-requests' });
    await expect(rowOf(page, adult.username)).toBeVisible();
    // (a) a server error keeps the buttons and says what went wrong; the next press works.
    const broken = await followStubApi(page, /\/users\/me\/follow-requests\/[^/]+\/approve$/, { methods: ['POST'], status: 500, body: {}, times: 1 });
    await approveButton(page, adult.username).click();
    await expect(rowOf(page, adult.username).getByRole('alert')).toHaveText(/Couldn.t approve that request \(500\)\./);
    await expect(approveButton(page, adult.username)).toBeEnabled();
    expect((await followRequestRow(adult.userId, minor.userId)).status).toBe('pending');
    expect(broken.hits()).toBe(1);
    await broken.stop();
    // (b) while the answer is saved, both buttons are off.
    const slow = await followStubApi(page, /\/users\/me\/follow-requests\/[^/]+\/decline$/, { methods: ['POST'], delayMs: 1500 });
    await declineButton(page, adult.username).click();
    await expect(approveButton(page, adult.username)).toBeDisabled();
    await expect(declineButton(page, adult.username)).toBeDisabled();
    await expect(rowOf(page, adult.username).getByRole('status').filter({ hasText: 'Request declined.' })).toBeVisible();
    expect(slow.hits()).toBe(1);
    await page.context().close();
    // (c) the adult takes the request back while the young account has the page open: "This request is no longer there."
    const late = await pair('answ2');
    await followAsk(late.adult.token, late.adult.userId, late.minor.userId);
    const page2 = await signedInPage(browser, late.minor, { path: '/follow-requests' });
    await expect(rowOf(page2, late.adult.username)).toBeVisible();
    expect((await followRaw(late.adult.token, late.minor.userId, 'DELETE')).status).toBe(200);
    await approveButton(page2, late.adult.username).click();
    await expect(rowOf(page2, late.adult.username).getByRole('alert')).toHaveText('This request is no longer there.');
    expect(await followRow(late.adult.userId, late.minor.userId)).toBeNull();
    await page2.context().close();
  });

  test('i19: the Requested label is on the club roster too, and the roster never lists someone already followed as requested', async () => {
    const club = await addClub(`Request Rovers ${RUN}${q4Label('c')}`);
    const adult = await verifiedAccount('clubad', 30);
    const minor = await verifiedAccount('clubmi', 15);
    expect((await join(adult, club.id)).status).toBe(200);
    expect((await join(minor, club.id)).status).toBe(200);
    const before = await api('GET', `/clubs/${club.id}/members`, { token: adult.token });
    expect(before.status).toBe(200);
    const minorRow = (list: any) => list.body.items.find((m: { id: string }) => m.id === minor.userId);
    expect(minorRow(before)).toMatchObject({ isFollowing: false, followRequested: false });
    await followAsk(adult.token, adult.userId, minor.userId);
    const waiting = await api('GET', `/clubs/${club.id}/members`, { token: adult.token });
    expect(minorRow(waiting)).toMatchObject({ isFollowing: false, followRequested: true });
    const requestId = (await followRequestRow(adult.userId, minor.userId)).id;
    await api('POST', `/users/me/follow-requests/${requestId}/decline`, { token: minor.token });
    const declined = await api('GET', `/clubs/${club.id}/members`, { token: adult.token });
    expect(minorRow(declined)).toMatchObject({ isFollowing: false, followRequested: true });
    // After 31 days, and asking again and being approved: Following, no longer requested.
    await followBackdateDecision(requestId, 31);
    await followRaw(adult.token, minor.userId);
    await api('POST', `/users/me/follow-requests/${requestId}/approve`, { token: minor.token });
    const approved = await api('GET', `/clubs/${club.id}/members`, { token: adult.token });
    expect(minorRow(approved)).toMatchObject({ isFollowing: true, followRequested: false });
  });

  test('i20: mobile 390: the list, the notification row and the profile fit; Approve and Decline are tall enough to tap', async ({ browser }) => {
    const { adult, minor } = await pair('mob');
    await followAsk(adult.token, adult.userId, minor.userId);
    const page = await signedInPage(browser, minor, { viewport: MOBILE, path: '/follow-requests' });
    await expect(rowOf(page, adult.username)).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectInsideViewport(page, page.locator('.follow-requests__row'));
    const buttons = page.getByRole('button', { name: /follow request from/ });
    await expect(buttons).toHaveCount(2);
    await expectTapTargets(buttons, 44);
    await expectInsideViewport(page, buttons);
    await page.goto('/notifications');
    await expect(page.locator('.notif-row').filter({ hasText: `${adult.username} asked to follow you` })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectTapTargets(page.getByRole('button', { name: /follow request from/ }), 44);
    await page.goto('/follow-requests');
    await approveButton(page, adult.username).click();
    await expect(page.getByRole('status').filter({ hasText: `${adult.username} now follows you.` })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await page.context().close();
    // The adult's side at the same width.
    const second = await pair('mob2');
    const adultPage = await signedInPage(browser, second.adult, { viewport: MOBILE, path: `/users/${second.minor.userId}` });
    await profileFollowButton(adultPage, 'Follow').click();
    await expect(profileFollowButton(adultPage, 'Requested')).toBeVisible();
    await expect(needsApprovalNote(adultPage, second.minor.username)).toBeVisible();
    await expectInsideViewport(adultPage, needsApprovalNote(adultPage, second.minor.username));
    await expectNoSidewaysScroll(adultPage);
    await adultPage.context().close();
  });

  test('i21: an account that is asked by many adults sees them newest first, and answering one leaves the others', async ({ browser }) => {
    const minor = await verifiedAccount('manym', 15);
    const first = await verifiedAccount('manyaa', 30);
    const second = await verifiedAccount('manybb', 30);
    const third = await verifiedAccount('manycc', 30);
    await followAsk(first.token, first.userId, minor.userId);
    await followAsk(second.token, second.userId, minor.userId);
    await followAsk(third.token, third.userId, minor.userId);
    const page = await signedInPage(browser, minor, { path: '/follow-requests' });
    await expect(page.locator('.follow-requests__row')).toHaveCount(3);
    await expect(page.locator('.follow-requests__name')).toHaveText([third.username, second.username, first.username]);
    await declineButton(page, second.username).click();
    await expect(rowOf(page, second.username).getByText('Request declined.')).toBeVisible();
    await expect(approveButton(page, first.username)).toBeEnabled();
    await expect(approveButton(page, third.username)).toBeEnabled();
    await page.reload();
    await expect(page.locator('.follow-requests__name')).toHaveText([third.username, first.username]);
    expect((await followRequestRow(first.userId, minor.userId)).status).toBe('pending');
    expect((await followRequestRow(third.userId, minor.userId)).status).toBe('pending');
    await page.context().close();
  });
});
