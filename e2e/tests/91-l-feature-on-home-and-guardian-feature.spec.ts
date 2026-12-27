import { test, expect, type Browser, type Page } from '@playwright/test';
import { api, createQaAdmin, db, emailsFor, me, registerViaApi, userByEmail, verifiedAccount, type Verified } from '../support/helpers';
import {
  DESKTOP,
  FEATURE_MEDIA_HOST,
  MOBILE,
  URLS,
  contactTag,
  expectInsideViewport,
  expectNoSidewaysScroll,
  expectTapTargets,
  featureApiState,
  featureConsentRow,
  featureGuardianLink,
  featurePost,
  featureServeVideo,
  featureSet,
  featureSlow,
  featureStub,
  featureUrl,
  featureWeekStart,
  signedInPage,
} from '../support/q4-account';

// Q4: "Feature on Home" (Decision Log #649): the author's switch on /feature-on-home/:postId, the guardian's public page
// /guardian-consent/feature for an author under 16, the emails between them, and what the logged-out Home page then shows.
//
// Posts are written straight to the database with an approved, published video of a stated length (the real upload and
// the fake check are covered by spec 18). The harness cannot read an email's subject (support/email-capture.js records
// the template, the address and the data), so the subject and body wording are not asserted here.

const TAG = contactTag(6);
const GUARDIAN_PAGE_HEADING = (username: string) => new RegExp(`Allow @${username}.s clip on the homepage\\?`);
const FEATURE_HEADING = 'Your clip could be featured on the Soccernity homepage. Allow it?';

const fresh = async (who: Verified): Promise<Verified> => ({ ...who, token: (await me(who)).token });
const under16 = (label: string) => verifiedAccount(label, 14);
const consentEvents = async (postId: string): Promise<string[]> =>
  (await db().guardianConsentEvent.findMany({ where: { kind: 'talents', subjectId: postId }, orderBy: { createdAt: 'asc' } })).map(
    (e: { event: string }) => e.event,
  );

/** Turns the switch on for an author under 16 and returns the guardian's emailed link. */
async function askGuardian(author: Verified, postId: string) {
  const before = emailsFor(author.guardianEmail!, 'guardian-feature-request').length;
  const res = await featureSet(await fresh(author), postId, true);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return featureGuardianLink(author.guardianEmail!, before + 1);
}
// The guardian link routes allow 20 calls a minute from one address (a fixed limit on the routes), and the page reads the
// link twice in the dev server. This keeps a count of the calls made here and waits when the next ones would go past it.
const guardianCalls: number[] = [];
async function guardianBudget(calls: number): Promise<void> {
  for (;;) {
    const now = Date.now();
    while (guardianCalls.length > 0 && now - guardianCalls[0] > 75_000) guardianCalls.shift();
    if (guardianCalls.length + calls <= 18) break;
    await new Promise((resolve) => setTimeout(resolve, Math.max(500, guardianCalls[0] + 75_000 - now)));
  }
  const at = Date.now();
  for (let i = 0; i < calls; i += 1) guardianCalls.push(at);
}
async function guardianPage(browser: Browser, linkPath: string, viewport: { width: number; height: number } = DESKTOP): Promise<Page> {
  await guardianBudget(2);
  const page = await (await browser.newContext({ viewport })).newPage();
  await featureServeVideo(page);
  await page.goto(linkPath);
  return page;
}
const guardianView = async (token: string) => {
  await guardianBudget(1);
  return api('GET', '/public/talents/guardian-feature', { headers: { 'x-consent-token': token } });
};
const guardianDecide = async (token: string, decision: 'approve' | 'decline') => {
  await guardianBudget(1);
  return api('POST', '/public/talents/guardian-feature', { body: { token, decision } });
};

let adult: Verified;
let other: Verified;

test.describe.serial('Q4 l: Feature on Home and the guardian page', () => {
  test.describe.configure({ timeout: 240_000 });
  test.beforeAll(async () => {
    test.setTimeout(120_000);
    adult = await verifiedAccount('ladult', 30);
    other = await verifiedAccount('lother', 30);
  });

  test('l1: signed out, the page asks the person to sign in and offers no switch; the routes refuse without a token', async ({ browser }) => {
    const postId = await featurePost(adult);
    const page = await (await browser.newContext()).newPage();
    await page.goto(featureUrl(postId));
    await expect(page.getByRole('heading', { name: FEATURE_HEADING })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
    await expect(page.getByRole('link', { name: 'Back to notifications' })).toHaveAttribute('href', '/notifications');
    await expect(page.getByRole('switch')).toHaveCount(0);
    await page.context().close();
    expect((await api('GET', `/posts/${postId}/feature-on-home`)).status).toBe(401);
    expect((await api('PUT', `/posts/${postId}/feature-on-home`, { body: { enabled: true } })).status).toBe(401);
    expect((await api('POST', `/posts/${postId}/feature-on-home/withdraw`, { body: {} })).status).toBe(401);
    expect(await featureConsentRow(postId)).toBeNull();
  });

  test('l2: an adult turns the switch on and off by mouse and by keyboard; the state, the row and every reload agree; no email goes anywhere', async ({ browser }) => {
    const postId = await featurePost(adult);
    const page = await signedInPage(browser, adult, { path: featureUrl(postId) });
    await featureServeVideo(page);
    await expect(page.getByRole('heading', { name: FEATURE_HEADING })).toBeVisible();
    await expect(page.getByText('Editors can show this clip on the Soccernity homepage with your username. You can turn this off at any time.')).toBeVisible();
    const sw = page.getByRole('switch', { name: 'Feature on Home' });
    await expect(sw).toBeEnabled();
    await expect(sw).not.toBeChecked();
    expect((await featureApiState(adult, postId)).body).toEqual({ available: true, enabled: false, guardian: 'not_needed' });

    await sw.click();
    await expect(sw).toBeChecked();
    // An adult needs nobody's approval: no waiting or approved line.
    await expect(page.getByText(/Waiting for your guardian|Your guardian approved|Your guardian did not allow/)).toHaveCount(0);
    const on = await featureApiState(await fresh(adult), postId);
    expect(on.body).toEqual({ available: true, enabled: true, guardian: 'not_needed' });
    const row = await featureConsentRow(postId);
    expect(row.withdrawnAt).toBeNull();
    expect(row.grantedAt).toBeTruthy();
    expect(row.guardianStatus).toBeNull();
    expect(row.guardianTokenHash).toBeNull();
    expect(await consentEvents(postId), 'an adult makes no guardian request').toEqual([]);

    await page.reload();
    await expect(page.getByRole('switch', { name: 'Feature on Home' })).toBeChecked();

    // Keyboard: Space turns it off, Space turns it on again.
    const sw2 = page.getByRole('switch', { name: 'Feature on Home' });
    await expect(sw2).toBeEnabled();
    await sw2.focus();
    await page.keyboard.press('Space');
    await expect(sw2).not.toBeChecked();
    expect((await featureConsentRow(postId)).withdrawnAt).toBeTruthy();
    expect((await featureApiState(await fresh(adult), postId)).body.enabled).toBe(false);
    // The switch is off-limits while a save runs; put the focus back on it before the second key press.
    await expect(sw2).toBeEnabled();
    await sw2.focus();
    await page.keyboard.press('Space');
    await expect(sw2).toBeChecked();
    expect((await featureConsentRow(postId)).withdrawnAt).toBeNull();
    await page.context().close();
  });

  test('l3: a picture post, a clip under 10 seconds and one over 60 cannot be featured: switch off and disabled, the words shown, the API answers 409, nothing is written', async ({ browser }) => {
    const picture = await featurePost(adult, { kind: 'image' });
    const tooShort = await featurePost(adult, { seconds: 5 });
    const tooLong = await featurePost(adult, { seconds: 61 });
    const a = await fresh(adult);
    for (const postId of [picture, tooShort, tooLong]) {
      const state = await featureApiState(a, postId);
      expect(state.status).toBe(200);
      expect(state.body).toEqual({ available: false, enabled: false, guardian: 'not_needed' });
      const refused = await featureSet(a, postId, true);
      expect(refused.status).toBe(409);
      expect(refused.body.message).toBe('Only a video of 10 to 60 seconds can be featured.');
      expect(await featureConsentRow(postId)).toBeNull();
    }
    const page = await signedInPage(browser, adult, { path: featureUrl(picture) });
    await expect(page.getByText('This is not available for this video.')).toBeVisible();
    await expect(page.getByRole('switch', { name: 'Feature on Home' })).toBeDisabled();
    await page.context().close();
  });

  test('l4: a clip whose length is not known yet can still be switched on (the public page applies the full rules on every read)', async () => {
    const postId = await featurePost(adult, { seconds: null });
    const a = await fresh(adult);
    expect((await featureApiState(a, postId)).body.available).toBe(true);
    const on = await featureSet(a, postId, true);
    expect(on.status).toBe(200);
    expect(on.body.enabled).toBe(true);
    const wk = await api('GET', '/public/talents/weekend-clips');
    expect(wk.status).toBe(200);
    expect((wk.body.items as Array<{ username: string }>).map((i) => i.username), 'nothing is public until an editor publishes a slate').not.toContain(adult.username);
  });

  test('l5: someone else’s post, a post that does not exist and a removed post answer "Post not found." on every route; the page shows it and the switch stays disabled', async ({ browser }) => {
    const theirs = await featurePost(other);
    const removed = await featurePost(adult);
    await db().post.update({ where: { id: removed }, data: { removedByModerationAt: new Date() } });
    const a = await fresh(adult);
    for (const postId of [theirs, '00000000-0000-4000-8000-000000000000', 'not-a-real-id', removed]) {
      for (const res of [
        await featureApiState(a, postId),
        await featureSet(a, postId, true),
        await featureSet(a, postId, false),
      ]) {
        expect(res.status, postId).toBe(404);
        expect(res.body.message).toBe('Post not found.');
      }
    }
    expect(await featureConsentRow(theirs)).toBeNull();
    const page = await signedInPage(browser, adult, { path: featureUrl(theirs) });
    await expect(page.getByText('Post not found.')).toBeVisible();
    await expect(page.getByRole('switch', { name: 'Feature on Home' })).toBeDisabled();
    await page.context().close();
  });

  test('l6: a restricted-pending under-18 account may read the state and withdraw, but is refused turning it on; nothing is written, nobody is emailed', async ({ browser }) => {
    // Still waiting for the guardian: the account cannot set a username yet, so it is made without one.
    const restricted = await registerViaApi({ age: 15, label: 'lpend' });
    const pending = { ...restricted, token: restricted.accessToken, username: '' } as Verified;
    const postId = await featurePost(pending);
    const p = await fresh(pending);
    expect((await featureApiState(p, postId)).status).toBe(200);
    const refused = await featureSet(p, postId, true);
    expect(refused.status).toBe(403);
    expect(await featureConsentRow(postId)).toBeNull();
    expect(emailsFor(pending.guardianEmail!, 'guardian-feature-request')).toHaveLength(0);
    expect((await featureSet(p, postId, false)).status, 'turning it off needs only a sign-in').toBe(200);

    const page = await signedInPage(browser, pending, { path: featureUrl(postId) });
    const sw = page.getByRole('switch', { name: 'Feature on Home' });
    await expect(sw).toBeEnabled();
    await sw.click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(sw).not.toBeChecked();
    expect(await featureConsentRow(postId)).toBeNull();
    await page.context().close();
  });

  test('l7: a 16-year-old needs no guardian: the switch turns on, no guardian email is sent', async ({ browser }) => {
    const m16 = await verifiedAccount('l16', 16);
    const postId = await featurePost(m16);
    const page = await signedInPage(browser, m16, { path: featureUrl(postId) });
    const sw = page.getByRole('switch', { name: 'Feature on Home' });
    await expect(sw).toBeEnabled();
    await sw.click();
    await expect(sw).toBeChecked();
    await expect(page.getByText(/Waiting for your guardian|Your guardian approved|Your guardian did not allow/)).toHaveCount(0);
    expect((await featureApiState(await fresh(m16), postId)).body).toEqual({ available: true, enabled: true, guardian: 'not_needed' });
    expect((await featureConsentRow(postId)).guardianStatus).toBeNull();
    expect(emailsFor(m16.guardianEmail!, 'guardian-feature-request')).toHaveLength(0);
    await page.context().close();
  });

  // The guardian's journey for one clip, in order: ask, open, allow, open again, withdraw.
  let m14: Verified;
  let m14Post: string;
  let m14Link: { path: string; token: string };

  test('l8: an author under 16 turns the switch on: "Waiting for your guardian’s approval.", one email to the guardian with a link whose token is after #, and a second request is not sent while one waits', async ({ browser }) => {
    m14 = await under16('l14a');
    m14Post = await featurePost(m14);
    const page = await signedInPage(browser, m14, { path: featureUrl(m14Post) });
    const sw = page.getByRole('switch', { name: 'Feature on Home' });
    await expect(sw).toBeEnabled();
    expect((await featureApiState(m14, m14Post)).body.guardian).toBe('needed');
    await sw.click();
    await expect(page.getByText('Waiting for your guardian’s approval.')).toBeVisible();
    await expect(sw).toBeChecked();

    const mail = await featureGuardianLink(m14.guardianEmail!, 1);
    m14Link = mail;
    expect(mail.mail.to.toLowerCase()).toBe(m14.guardianEmail!.toLowerCase());
    const username = (await userByEmail(m14.email)).username as string;
    expect(mail.mail.data.minorDisplayName).toBe(`@${username}`);
    expect(mail.path).toMatch(/^\/guardian-consent\/feature#/);
    expect(mail.token.startsWith(`${m14Post}.`)).toBe(true);
    const row = await featureConsentRow(m14Post);
    expect(row.guardianStatus).toBe('pending');
    const days = (row.guardianTokenExpiresAt.getTime() - Date.now()) / 86_400_000;
    expect(days, 'the link lasts 14 days').toBeGreaterThan(13.9);
    expect(days).toBeLessThan(14.1);
    expect(row.guardianTokenHash).not.toContain(mail.token);
    expect(await consentEvents(m14Post)).toEqual(['requested']);

    // Off and on again while the request waits: no second email, still pending.
    await sw.click();
    await expect(sw).not.toBeChecked();
    expect(await consentEvents(m14Post)).toEqual(['requested', 'cancelled']);
    await sw.click();
    await expect(sw).toBeChecked();
    await expect(page.getByText('Waiting for your guardian’s approval.')).toBeVisible();
    expect(emailsFor(m14.guardianEmail!, 'guardian-feature-request'), 'no second email while one waits').toHaveLength(1);
    expect((await featureApiState(await fresh(m14), m14Post)).body).toEqual({ available: true, enabled: true, guardian: 'pending' });
    await page.context().close();
  });

  test('l9: the guardian opens the link with no sign-in: the question, the clip, the words; opening changes nothing and the token leaves the address bar; Allow records the answer', async ({ browser }) => {
    const username = (await userByEmail(m14.email)).username as string;
    const page = await guardianPage(browser, m14Link.path);
    await expect(page.getByRole('heading', { name: GUARDIAN_PAGE_HEADING(username) })).toBeVisible();
    await expect(page.getByText('Anyone can see that page, including people who are not signed in.')).toBeVisible();
    await expect(page.getByText('It never shows age, club, location or real name.')).toBeVisible();
    await expect(page.getByText('Our editors check every clip before it appears. You can withdraw approval at any time.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Allow this clip' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Do not allow' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Withdraw approval' })).toHaveCount(0);
    expect(page.url(), 'the token is taken out of the address bar').not.toContain('token');
    expect((await featureConsentRow(m14Post)).guardianStatus, 'opening changes nothing').toBe('pending');

    await guardianBudget(1);
    await page.getByRole('button', { name: 'Allow this clip' }).click();
    await expect(page.getByRole('heading', { name: 'Thank you. This clip can be featured' })).toBeVisible();
    await expect(page.getByText('You can withdraw approval at any time using the link in our email.')).toBeVisible();
    const row = await featureConsentRow(m14Post);
    expect(row.guardianStatus).toBe('approved');
    expect(row.guardianDecidedAt).toBeTruthy();
    expect(await consentEvents(m14Post)).toEqual(['requested', 'cancelled', 'given']);
    await page.context().close();

    // The same link later: the answer is shown, Allow is gone, Withdraw is offered.
    const again = await guardianPage(browser, m14Link.path);
    await expect(again.getByText('You allowed this clip.')).toBeVisible();
    await expect(again.getByRole('button', { name: 'Allow this clip' })).toHaveCount(0);
    await expect(again.getByRole('button', { name: 'Withdraw approval' })).toBeVisible();
    await again.context().close();

    // The author sees it.
    const author = await signedInPage(browser, m14, { path: featureUrl(m14Post) });
    await expect(author.getByText('Your guardian approved this clip.')).toBeVisible();
    expect((await featureApiState(await fresh(m14), m14Post)).body).toEqual({ available: true, enabled: true, guardian: 'approved' });
    await author.context().close();
  });

  test('l10: the guardian takes the approval back: the clip is not featured, the author sees it and cannot ask again for this clip', async ({ browser }) => {
    const page = await guardianPage(browser, m14Link.path);
    await guardianBudget(1);
    await page.getByRole('button', { name: 'Withdraw approval' }).click();
    await expect(page.getByRole('heading', { name: 'This clip will not be featured' })).toBeVisible();
    await expect(page.getByText('Nothing else changes on the account.')).toBeVisible();
    await page.context().close();
    expect((await featureConsentRow(m14Post)).guardianStatus).toBe('declined');
    expect((await consentEvents(m14Post)).at(-1)).toBe('withdrawn');
    const author = await signedInPage(browser, m14, { path: featureUrl(m14Post) });
    await expect(author.getByText('Your guardian did not allow this clip.')).toBeVisible();
    await author.context().close();
    // Approving the same link again is refused: only a new request can be approved.
    const again = await guardianDecide(m14Link.token, 'approve');
    expect(again.status).toBe(409);
    expect(again.body.message).toBe('This request can no longer be approved.');
    // The author switching it on again is refused with the guardian's answer.
    const m = await fresh(m14);
    await featureSet(m, m14Post, false);
    const retry = await featureSet(m, m14Post, true);
    expect(retry.status).toBe(409);
    expect(retry.body.message).toBe('Your guardian did not allow this clip.');
    expect(emailsFor(m14.guardianEmail!, 'guardian-feature-request'), 'no new email').toHaveLength(1);
  });

  test('l11: a guardian who declines straight away: "This clip will not be featured", the link then shows the answer and offers nothing', async ({ browser }) => {
    const m = await under16('l14b');
    const postId = await featurePost(m);
    const link = await askGuardian(m, postId);
    const page = await guardianPage(browser, link.path);
    await guardianBudget(1);
    await page.getByRole('button', { name: 'Do not allow' }).click();
    await expect(page.getByRole('heading', { name: 'This clip will not be featured' })).toBeVisible();
    expect((await featureConsentRow(postId)).guardianStatus).toBe('declined');
    expect(await consentEvents(postId)).toEqual(['requested', 'declined']);
    await page.context().close();
    const again = await guardianPage(browser, link.path);
    await expect(again.getByText('You did not allow this clip.')).toBeVisible();
    await expect(again.getByRole('button', { name: 'Allow this clip' })).toHaveCount(0);
    await expect(again.getByRole('button', { name: 'Do not allow' })).toHaveCount(0);
    await again.context().close();
    expect((await guardianDecide(link.token, 'approve')).status).toBe(409);
    expect((await featureConsentRow(postId)).guardianStatus).toBe('declined');
  });

  test('l12: a link that is missing, unknown, half-formed or for another clip shows "This link is not valid." with no buttons; the routes answer 404 and the answer is never cached', async ({ browser }) => {
    const bad = [
      { label: 'missing token', hash: '' },
      { label: 'unknown token', hash: '#token=abc.def' },
      { label: 'real clip, wrong secret', hash: `#token=${m14Post}.wrongsecret` },
    ];
    for (const b of bad) {
      const page = await guardianPage(browser, `/guardian-consent/feature${b.hash}`);
      await expect(page.getByRole('alert'), b.label).toHaveText('This link is not valid.');
      await expect(page.getByRole('button', { name: /allow|do not allow|withdraw/i }), b.label).toHaveCount(0);
      await page.context().close();
    }
    expect((await guardianView('abc.def')).status).toBe(404);
    expect((await guardianView('')).status).toBe(404);
    expect((await guardianDecide('abc.def', 'approve')).status).toBe(404);
    expect((await guardianDecide(`${m14Post}.wrongsecret`, 'decline')).status).toBe(404);
    expect((await guardianDecide(m14Link.token, 'maybe' as 'approve')).status, 'an answer that is not approve or decline').toBe(400);
    // A link still carrying the token in ?token= (links already sent) works too, and the page is never cached.
    const legacy = await guardianPage(browser, `/guardian-consent/feature?token=${encodeURIComponent(m14Link.token)}`);
    await expect(legacy.getByText('You did not allow this clip.')).toBeVisible();
    expect(legacy.url()).not.toContain('token');
    await legacy.context().close();
    await guardianBudget(1);
    const res = await fetch(`${URLS.api}/public/talents/guardian-feature`, { headers: { 'x-consent-token': m14Link.token } });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toMatch(/no-store/);
    const body = await res.json();
    expect(Object.keys(body).sort()).toEqual(['expired', 'mediaUrl', 'name', 'status', 'withdrawnByAuthor']);
  });

  test('l13: an expired request cannot be approved (words shown, Allow gone, API 409) but can be declined; asking again sends a new link and the old one stops working', async ({ browser }) => {
    const m = await under16('l14c');
    const postId = await featurePost(m);
    const first = await askGuardian(m, postId);
    await db().postFeatureConsent.update({ where: { postId }, data: { guardianTokenExpiresAt: new Date(Date.now() - 1000) } });
    const page = await guardianPage(browser, first.path);
    await expect(page.getByText('This request can no longer be approved.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Allow this clip' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Do not allow' })).toBeVisible();
    await page.context().close();
    const refused = await guardianDecide(first.token, 'approve');
    expect(refused.status).toBe(409);
    expect(refused.body.message).toBe('This request can no longer be approved.');
    expect((await featureConsentRow(postId)).guardianStatus).toBe('pending');
    expect((await featureApiState(await fresh(m), postId)).body.guardian, 'an expired request counts as not asked').toBe('needed');

    // The author asks again: a new email, a new link; the first link is dead, the second works.
    await featureSet(await fresh(m), postId, false);
    const second = await askGuardian(m, postId);
    expect(second.token).not.toBe(first.token);
    expect(emailsFor(m.guardianEmail!, 'guardian-feature-request')).toHaveLength(2);
    expect((await guardianView(first.token)).status).toBe(404);
    const view = await guardianView(second.token);
    expect(view.status).toBe(200);
    expect(view.body.status).toBe('pending');
    expect(view.body.expired).toBe(false);
  });

  test('l14: when the author turns the switch off while the guardian has not answered, the link says the request can no longer be approved and approving is refused', async ({ browser }) => {
    const m = await under16('l14d');
    const postId = await featurePost(m);
    const link = await askGuardian(m, postId);
    await featureSet(await fresh(m), postId, false);
    expect(await consentEvents(postId)).toEqual(['requested', 'cancelled']);
    const page = await guardianPage(browser, link.path);
    await expect(page.getByText('This request can no longer be approved.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Allow this clip' })).toHaveCount(0);
    await page.context().close();
    expect((await guardianView(link.token)).body.withdrawnByAuthor).toBe(true);
    const refused = await guardianDecide(link.token, 'approve');
    expect(refused.status).toBe(409);
    expect((await featureConsentRow(postId)).guardianStatus).toBe('pending');
  });

  test('l15: if the guardian on the account is replaced, the old link stops working and the new guardian is the one asked', async () => {
    const m = await under16('l14e');
    const postId = await featurePost(m);
    const link = await askGuardian(m, postId);
    const guardianId = (await userByEmail(m.email)).guardian.id as string;
    const replacement = `replacement.${TAG}@qa.soccernity.test`;
    await db().guardian.update({ where: { id: guardianId }, data: { email: replacement } });
    expect((await guardianView(link.token)).status).toBe(404);
    expect((await guardianDecide(link.token, 'approve')).status).toBe(404);
    expect((await featureApiState(await fresh(m), postId)).body.guardian).toBe('needed');
    await featureSet(await fresh(m), postId, false);
    const res = await featureSet(await fresh(m), postId, true);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const fresher = await featureGuardianLink(replacement, 1);
    expect((await guardianView(fresher.token)).status).toBe(200);
    expect(emailsFor(m.guardianEmail!, 'guardian-feature-request'), 'the old address is not asked again').toHaveLength(1);
  });

  test('l16: the notification "Your clip could be featured…" opens this page for that clip', async ({ browser }) => {
    const postId = await featurePost(adult);
    await db().notification.create({
      data: { userId: adult.userId, type: 'talents_feature_ask', payloadRefId: postId, dedupeKey: `talents_feature_ask:q4:${postId}` },
    });
    const page = await signedInPage(browser, adult, { path: '/notifications' });
    const row = page.getByRole('link', { name: /could be featured on the Soccernity homepage/ }).first();
    await expect(row).toBeVisible();
    await expect(row).toHaveAttribute('href', featureUrl(postId));
    await row.click();
    await expect(page).toHaveURL(new RegExp(`${featureUrl(postId)}$`));
    await expect(page.getByRole('heading', { name: FEATURE_HEADING })).toBeVisible();
    await expect(page.getByRole('switch', { name: 'Feature on Home' })).toBeEnabled();
    await page.context().close();
  });

  test('l17: a load that fails says so and leaves the switch off; a save that fails says so and leaves it as it was; a slow load keeps the switch disabled until it arrives', async ({ browser }) => {
    const postId = await featurePost(adult);
    const apiGlob = `${URLS.api}/posts/${postId}/feature-on-home`;
    const a = await signedInPage(browser, adult);
    await featureStub(a, apiGlob, (method) => (method === 'GET' ? { status: 500 } : null));
    await a.goto(featureUrl(postId));
    await expect(a.getByRole('alert')).toHaveText("Couldn't load this right now. Please try again.");
    await expect(a.getByRole('switch', { name: 'Feature on Home' })).toBeDisabled();
    await a.context().close();

    const b = await signedInPage(browser, adult);
    await featureStub(b, apiGlob, (method) => (method === 'PUT' ? { status: 500 } : null));
    await b.goto(featureUrl(postId));
    const sw = b.getByRole('switch', { name: 'Feature on Home' });
    await expect(sw).toBeEnabled();
    await sw.click();
    await expect(b.getByRole('alert')).toHaveText("Couldn't save that.");
    await expect(sw).not.toBeChecked();
    expect(await featureConsentRow(postId)).toBeNull();
    await b.context().close();

    const c = await signedInPage(browser, adult);
    await featureSlow(c, apiGlob, 1500);
    await c.goto(featureUrl(postId));
    await expect(c.getByRole('switch', { name: 'Feature on Home' })).toBeDisabled();
    await expect(c.getByRole('switch', { name: 'Feature on Home' })).toBeEnabled({ timeout: 10_000 });
    await c.context().close();
  });

  test('l18: the guardian page says "Couldn’t save your answer." when the save fails and still offers both buttons', async ({ browser }) => {
    const m = await under16('l14f');
    const postId = await featurePost(m);
    const link = await askGuardian(m, postId);
    const page = await (await browser.newContext()).newPage();
    await featureServeVideo(page);
    await featureStub(page, `${URLS.api}/public/talents/guardian-feature`, (method) => (method === 'POST' ? { status: 500 } : null));
    await guardianBudget(2);
    await page.goto(link.path);
    await page.getByRole('button', { name: 'Allow this clip' }).click();
    await expect(page.getByRole('alert')).toHaveText("Couldn't save your answer.");
    await expect(page.getByRole('button', { name: 'Allow this clip' })).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Do not allow' })).toBeEnabled();
    expect((await featureConsentRow(postId)).guardianStatus).toBe('pending');
    await page.context().close();
  });

  test('l19: both pages fit a phone (390) and a desktop (1280): nothing cut off, no sideways scroll, the guardian buttons are at least 44px', async ({ browser }) => {
    const m = await under16('l14g');
    const postId = await featurePost(m);
    const link = await askGuardian(m, postId);
    for (const viewport of [DESKTOP, MOBILE]) {
      const author = await signedInPage(browser, m, { viewport, path: featureUrl(postId) });
      await expect(author.getByRole('switch', { name: 'Feature on Home' })).toBeEnabled();
      await expect(author.getByText('Waiting for your guardian’s approval.')).toBeVisible();
      await expectNoSidewaysScroll(author);
      await expectInsideViewport(author, author.locator('main').first());
      await author.context().close();

      const page = await guardianPage(browser, link.path, viewport);
      await expect(page.getByRole('button', { name: 'Allow this clip' })).toBeVisible();
      await expectNoSidewaysScroll(page);
      await expectInsideViewport(page, page.getByRole('button'));
      if (viewport.width === MOBILE.width) await expectTapTargets(page.getByRole('button'), 44);
      await page.context().close();
    }
  });

  test('l20: Home: a clip appears on the logged-out Home page only while the author’s switch is on (and, under 16, the guardian allows it); each change takes it off at once', async ({ browser }) => {
    test.setTimeout(240_000);
    const editor = await createQaAdmin('editor', 'Sam Editor');
    const m16 = await verifiedAccount('lhome16', 16);
    const m = await under16('lhome14');
    const adultHome = await verifiedAccount('lhomeadult', 30);
    const posts = {
      adult: await featurePost(adultHome),
      m16: await featurePost(m16),
      m14: await featurePost(m),
    };
    const usernames = {
      adult: adultHome.username,
      m16: m16.username,
      m14: m.username,
    };
    expect((await featureSet(adultHome, posts.adult, true)).status).toBe(200);
    expect((await featureSet(await fresh(m16), posts.m16, true)).status).toBe(200);
    const link = await askGuardian(m, posts.m14);

    // The editor builds and publishes this week's slate.
    const week = featureWeekStart();
    const put = await api('PUT', `/admin/talents/weeks/${week}/source`, { token: editor.token, body: { source: 'community' } });
    expect(put.status, JSON.stringify(put.body)).toBe(200);
    // The clip whose guardian has not answered does not qualify yet.
    const early = await api('POST', `/admin/talents/weeks/${week}/items`, { token: editor.token, body: { postId: posts.m14, headline: 'Not yet' } });
    expect(early.status).toBe(409);
    expect((await guardianDecide(link.token, 'approve')).status).toBe(200);
    const headlines = { adult: 'Weekend clip adult', m16: 'Weekend clip sixteen', m14: 'Weekend clip fourteen' };
    for (const key of ['adult', 'm16', 'm14'] as const) {
      const res = await api('POST', `/admin/talents/weeks/${week}/items`, { token: editor.token, body: { postId: posts[key], headline: headlines[key] } });
      expect(res.status, `${key}: ${JSON.stringify(res.body)}`).toBe(201);
    }
    expect((await api('GET', '/public/talents/weekend-clips')).body.items, 'a draft is never public').toEqual([]);
    const published = await api('POST', `/admin/talents/weeks/${week}/publish`, { token: editor.token, body: { checked: true } });
    expect(published.status, JSON.stringify(published.body)).toBe(200);

    const listed = await api('GET', '/public/talents/weekend-clips');
    expect(listed.status).toBe(200);
    expect(listed.body.source).toBe('community');
    expect((listed.body.items as Array<{ username: string }>).map((i) => i.username).sort()).toEqual(
      [usernames.adult, usernames.m16, usernames.m14].sort(),
    );
    for (const item of listed.body.items) {
      expect(Object.keys(item).sort(), 'no age, club, location or real name').toEqual(
        ['durationSeconds', 'headline', 'mediaUrl', 'position', 'slotType', 'sourceLabel', 'sponsorName', 'username'],
      );
      expect(item.mediaUrl.startsWith(FEATURE_MEDIA_HOST)).toBe(true);
    }

    const showsOnHome = async (viewport: { width: number; height: number } = DESKTOP) => {
      const page = await (await browser.newContext({ viewport })).newPage();
      await featureServeVideo(page);
      await page.goto('/');
      return page;
    };
    const home = await showsOnHome();
    await expect(home.getByRole('heading', { name: 'Clips from this weekend' })).toBeVisible();
    for (const h of Object.values(headlines)) await expect(home.getByText(h)).toBeVisible();
    await expect(home.getByText(`@${usernames.m14}`)).toBeVisible();
    await home.context().close();
    const mobile = await showsOnHome(MOBILE);
    await expect(mobile.getByRole('heading', { name: 'Clips from this weekend' })).toBeVisible();
    await expectNoSidewaysScroll(mobile);
    await mobile.context().close();

    const publicNames = async () => ((await api('GET', '/public/talents/weekend-clips')).body.items as Array<{ username: string }>).map((i) => i.username);

    // 1. The adult switches off: the clip leaves the public list at once.
    await featureSet(adultHome, posts.adult, false);
    expect(await publicNames()).not.toContain(usernames.adult);
    expect(await publicNames()).toHaveLength(2);
    const afterOff = await showsOnHome();
    await expect(afterOff.getByRole('heading', { name: 'Clips from this weekend' })).toBeVisible();
    await expect(afterOff.getByText(headlines.adult)).toHaveCount(0);
    await expect(afterOff.getByText(headlines.m16)).toBeVisible();
    await afterOff.context().close();

    // 2. The guardian takes the approval back: the under-16 clip leaves.
    const g = await guardianPage(browser, link.path);
    await guardianBudget(1);
    await g.getByRole('button', { name: 'Withdraw approval' }).click();
    await expect(g.getByRole('heading', { name: 'This clip will not be featured' })).toBeVisible();
    await g.context().close();
    expect(await publicNames()).toEqual([usernames.m16]);

    // 3. The last author switches off: nothing is public and the Home section is gone.
    await featureSet(await fresh(m16), posts.m16, false);
    const none = await api('GET', '/public/talents/weekend-clips');
    expect(none.body).toEqual({ source: null, items: [] });
    const empty = await showsOnHome();
    await expect(empty.getByRole('heading', { name: 'Clips from this weekend' })).toHaveCount(0);
    await empty.context().close();
  });
});
