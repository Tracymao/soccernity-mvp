import { test, expect, type Browser, type Page } from '@playwright/test';
import {
  allEmails,
  api,
  createQaAdmin,
  db,
  emailsFor,
  guardianDeclineViaApi,
  heldAccessToken,
  linkPath,
  linkToken,
  loginViaUi,
  me,
  userLogin,
  waitForEmail,
  ownHeading,
} from '../support/helpers';
import {
  DESKTOP,
  MOBILE,
  USER_PASSWORD,
  aAdminSetStatus,
  aClearGuardianLinkBudget,
  aConfirmedMinor,
  aDeleteViaApi,
  aEnableTwoFactor,
  aFailApiCall,
  aGuardianDeclinesInBrowser,
  aMoveDeletionClock,
  aQuietWindow,
  aRefusedChild,
  aRestrictedMinor,
  aRow,
  aSlowApiCall,
  aTemplates,
  adult,
  expectInsideViewport,
  expectNoSidewaysScroll,
  expectTapTargets,
  restartApiWithEnv,
  restoreApi,
} from '../support/q4-account';

// QA-Q4 (91-b): the 30-day deletion wait and the three guardian declines, end to end.
//
// Decision Log #944/#946 (the wait; signing in cancels it for an adult), A33 (the "Welcome back" banner and the email),
// #389/#395 B2 (only the third explicit decline is final), CH-H34 (the guardian's reinstatement link, 30 days from the
// day the account was closed). Wording comes from the code. Time workarounds are labelled in the support file:
// `aMoveDeletionClock` writes the date the wait started, `aClearGuardianLinkBudget` clears the 15-minute gap and the
// daily caps on emails to a guardian. The reinstatement pages are throttled to 5 a quarter hour per address, so that
// part of the file runs against an API restarted with a high limit (and one test with a low one).

// Several tests here make a refused child through the API (three declines, three emails) or several accounts.
test.describe.configure({ timeout: 180_000 });

const WRONG_PASSWORD = 'Not-the-right-pass-1';
const MISMATCH = "That email and password don't match.";
// Decision Log #1064: the right password, for an account that signing in cannot bring back.
const CLOSED = 'This account is closed. Check your inbox for our email about it.';
const WELCOME_BACK = 'Welcome back. Your account deletion is cancelled and everything is as you left it.';
const REINSTATE = '/guardian-consent/reinstate';

/** An adult whose account is waiting to be deleted (started the way a person does: the real route, password and all). */
async function waitingAdult(label: string) {
  const who = await adult(label);
  const del = await aDeleteViaApi(who.token);
  expect(del.status, JSON.stringify(del.body)).toBe(200);
  const row = await aRow(who.email);
  expect(row.accountStatus).toBe('pending_deletion');
  expect(row.pendingDeletionAt).not.toBeNull();
  return { who, startedAt: row.pendingDeletionAt! };
}

/** The wait is exactly as it was: same status, same start date. */
async function expectWaitUntouched(email: string, startedAt: Date) {
  const row = await aRow(email);
  expect(row.accountStatus).toBe('pending_deletion');
  expect(row.pendingDeletionAt!.getTime()).toBe(startedAt.getTime());
}

/** The signed-in guardian-side steps after decline 1 or 2: the child reopens the request, a new email goes to the guardian. */
async function reopenRequest(child: { email: string; guardianEmail?: string }, userId: string, mailNumber: number) {
  await aClearGuardianLinkBudget(userId, child.guardianEmail!);
  const { token } = await me(child);
  const res = await api('POST', '/auth/guardian-consent/reopen', { token });
  expect(res.status, JSON.stringify(res.body)).toBeLessThan(300);
  return waitForEmail(child.guardianEmail!, 'guardian-consent', mailNumber);
}

async function guardianRow(userId: string) {
  return db().guardian.findUnique({ where: { minorUserId: userId } });
}

async function freshWindow(browser: Browser, viewport: { width: number; height: number } = DESKTOP): Promise<Page> {
  const ctx = await browser.newContext({ viewport });
  return ctx.newPage();
}

/** Opens an emailed link as a real page load (going from one address to the same address with a different # would not reload). */
async function openLink(page: Page, link: string) {
  await page.goto('about:blank');
  await page.goto(linkPath(link));
}

async function askForLinkViaApi(email: string) {
  return api('POST', '/auth/guardian-consent/reinstate/request', { body: { email } });
}

// ============================================================================================================
test.describe('91-b sign-in cancels an adult’s deletion wait (A33)', () => {
  test('b1: signing in with the right password cancels the wait: banner, no second step, account active, one email with the first name only', async ({ page }) => {
    const { who } = await waitingAdult('b1');
    await loginViaUi(page, who.email);
    await expect(page).toHaveURL(/\/community$/, { timeout: 15_000 });

    const banner = page.getByTestId('deletion-cancelled-banner');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText(WELCOME_BACK);
    await expect(banner.getByRole('button', { name: 'Close' })).toBeVisible();
    expect(await heldAccessToken(page)).not.toBeNull();

    const row = await aRow(who.email);
    expect(row.accountStatus).toBe('active');
    expect(row.pendingDeletionAt).toBeNull();

    const mail = await waitForEmail(who.email, 'account-deletion-cancelled');
    expect(mail.data.firstName).toBe('Quinn');
    expect(mail.data.resetLink).toContain('/forgot-password');
    expect(Object.keys(mail.data).sort()).toEqual(['firstName', 'resetLink']);
    // The first name only: the surname of the display name is nowhere in what the template receives.
    expect(JSON.stringify(mail.data)).not.toContain('Player');
    await aQuietWindow();
    expect(emailsFor(who.email, 'account-deletion-cancelled')).toHaveLength(1);
  });

  test('b2: the API says so (deletionCancelled: true) with a working session; a normal sign-in after that does not say it', async () => {
    const { who } = await waitingAdult('b2');
    const first = await userLogin(who.email);
    expect([200, 201]).toContain(first.status);
    expect(first.body.deletionCancelled).toBe(true);
    expect(typeof first.body.accessToken).toBe('string');
    const mine = await api('GET', `/users/${who.userId}`, { token: first.body.accessToken });
    expect(mine.status).toBe(200);

    const second = await userLogin(who.email);
    expect([200, 201]).toContain(second.status);
    expect(second.body.deletionCancelled).toBeUndefined();
    await aQuietWindow();
    expect(emailsFor(who.email, 'account-deletion-cancelled')).toHaveLength(1);
  });

  test('b3: the banner can be closed; it is kept in memory only, so a reload and a later sign-in do not bring it back', async ({ page, browser }) => {
    const { who } = await waitingAdult('b3');
    await loginViaUi(page, who.email);
    await expect(page).toHaveURL(/\/community$/, { timeout: 15_000 });
    const banner = page.getByTestId('deletion-cancelled-banner');
    await expect(banner).toBeVisible();

    // Nothing about it is written to the browser's storage.
    const stored = await page.evaluate(() => JSON.stringify([window.localStorage, window.sessionStorage, document.cookie]));
    expect(stored.toLowerCase()).not.toContain('deletion');
    expect(stored).not.toContain('Welcome back');

    await banner.getByRole('button', { name: 'Close' }).click();
    await expect(banner).toHaveCount(0);
    expect((await aRow(who.email)).accountStatus).toBe('active');

    // A second wait, then a second sign-in in a fresh window shows it again; a reload of that window takes it away.
    const again = await me(who);
    const del = await aDeleteViaApi(again.token);
    expect(del.status).toBe(200);
    const other = await freshWindow(browser);
    await loginViaUi(other, who.email);
    await expect(other).toHaveURL(/\/community$/, { timeout: 15_000 });
    await expect(other.getByTestId('deletion-cancelled-banner')).toBeVisible();
    await other.reload();
    await expect(other.getByTestId('deletion-cancelled-banner')).toHaveCount(0);
    await other.context().close();

    // A plain sign-in afterwards: no banner.
    const plain = await freshWindow(browser);
    await loginViaUi(plain, who.email);
    await expect(plain).toHaveURL(/\/community$/, { timeout: 15_000 });
    await expect(plain.getByTestId('deletion-cancelled-banner')).toHaveCount(0);
    await plain.context().close();
    await aQuietWindow();
    expect(emailsFor(who.email, 'account-deletion-cancelled')).toHaveLength(2);
  });

  test('b4: a wrong password does not cancel: the usual message, the wait and its date as they were, no email; the right one then still cancels', async ({ page }) => {
    const { who, startedAt } = await waitingAdult('b4');
    await loginViaUi(page, who.email, WRONG_PASSWORD);
    await expect(page.getByText(MISMATCH)).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByTestId('deletion-cancelled-banner')).toHaveCount(0);
    expect(await heldAccessToken(page)).toBeNull();

    const api401 = await userLogin(who.email, WRONG_PASSWORD);
    expect(api401.status).toBe(401);
    expect(api401.body.message).toBe('Invalid credentials');
    expect(api401.body.deletionCancelled).toBeUndefined();

    await expectWaitUntouched(who.email, startedAt);
    await aQuietWindow();
    expect(emailsFor(who.email, 'account-deletion-cancelled')).toHaveLength(0);

    await loginViaUi(page, who.email);
    await expect(page).toHaveURL(/\/community$/, { timeout: 15_000 });
    await expect(page.getByTestId('deletion-cancelled-banner')).toBeVisible();
    expect((await aRow(who.email)).accountStatus).toBe('active');
  });

  test('b5: just inside day 30 it still cancels; just past day 30 it does not (the same generic refusal, nothing written)', async ({ page }) => {
    const inside = await waitingAdult('b5in');
    await aMoveDeletionClock(inside.who.userId, 29.9);
    const ok = await userLogin(inside.who.email);
    expect([200, 201]).toContain(ok.status);
    expect(ok.body.deletionCancelled).toBe(true);
    expect((await aRow(inside.who.email)).accountStatus).toBe('active');

    const past = await waitingAdult('b5out');
    const movedTo = await aMoveDeletionClock(past.who.userId, 30.05);
    const refused = await userLogin(past.who.email);
    expect(refused.status).toBe(401);
    expect(refused.body.message).toBe('This account is closed.');
    await loginViaUi(page, past.who.email);
    await expect(page.getByText(CLOSED)).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByTestId('deletion-cancelled-banner')).toHaveCount(0);
    await expectWaitUntouched(past.who.email, movedTo);
    await aQuietWindow();
    expect(emailsFor(past.who.email, 'account-deletion-cancelled')).toHaveLength(0);
  });

  test('b6: a suspended account is not cancelled; lifting the suspension puts the wait back with the same date, sends nothing, and then sign-in cancels it', async ({ page }) => {
    const { who, startedAt } = await waitingAdult('b6');
    const suspended = await aAdminSetStatus(who.userId, 'suspended');
    expect(suspended.status, JSON.stringify(suspended.body)).toBeLessThan(300);
    const held = await aRow(who.email);
    expect(held.accountStatus).toBe('suspended');
    expect(held.pendingDeletionAt!.getTime()).toBe(startedAt.getTime());

    const refused = await userLogin(who.email);
    expect(refused.status).toBe(401);
    expect(refused.body.message).toBe('Invalid credentials');
    await loginViaUi(page, who.email);
    await expect(page.getByText(MISMATCH)).toBeVisible();
    await expect(page.getByTestId('deletion-cancelled-banner')).toHaveCount(0);
    expect((await aRow(who.email)).accountStatus).toBe('suspended');

    const lifted = await aAdminSetStatus(who.userId, 'active');
    expect(lifted.status, JSON.stringify(lifted.body)).toBeLessThan(300);
    await expectWaitUntouched(who.email, startedAt);
    await aQuietWindow();
    expect(emailsFor(who.email, 'account-deletion-cancelled')).toHaveLength(0);

    await loginViaUi(page, who.email);
    await expect(page).toHaveURL(/\/community$/, { timeout: 15_000 });
    await expect(page.getByTestId('deletion-cancelled-banner')).toBeVisible();
    expect((await aRow(who.email)).accountStatus).toBe('active');
    await waitForEmail(who.email, 'account-deletion-cancelled');
  });

  test('b7: an admin cannot set a waiting account to Active (409 account_deletion_pending, nothing written)', async () => {
    const { who, startedAt } = await waitingAdult('b7');
    const mod = await createQaAdmin('moderator', 'Sam Moderator');
    const res = await api('PATCH', `/admin/users/${who.userId}`, { token: mod.token, body: { status: 'active' } });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('account_deletion_pending');
    await expectWaitUntouched(who.email, startedAt);
    await aQuietWindow();
    expect(aTemplates(who.email)).not.toContain('account-deletion-cancelled');
    // The way back stays the person's own: sign-in.
    const back = await userLogin(who.email);
    expect(back.body.deletionCancelled).toBe(true);
  });

  test('b8: with two-factor on, the password alone cancels nothing: a wrong code leaves the wait, a right code cancels it (banner, one email)', async ({ page }) => {
    const who = await adult('b8');
    const factor = await aEnableTwoFactor(who);
    const del = await aDeleteViaApi(who.token);
    expect(del.status, JSON.stringify(del.body)).toBe(200);
    const startedAt = (await aRow(who.email)).pendingDeletionAt!;

    await loginViaUi(page, who.email);
    await expect(page.getByRole('heading', { name: 'Enter the 6-digit code' })).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
    await expectWaitUntouched(who.email, startedAt);
    expect(await heldAccessToken(page)).toBeNull();

    await page.getByRole('button', { name: 'Use a backup code instead' }).click();
    await page.getByLabel('Backup code').fill('WRONG-CODE1');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('alert')).toHaveText('That code didn’t work. Check your backup code and try again.');
    await expectWaitUntouched(who.email, startedAt);
    await aQuietWindow();
    expect(emailsFor(who.email, 'account-deletion-cancelled')).toHaveLength(0);

    await page.getByLabel('Backup code').fill(factor.backupCodes[0]);
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page).toHaveURL(/\/community$/, { timeout: 15_000 });
    await expect(page.getByTestId('deletion-cancelled-banner')).toBeVisible();
    const row = await aRow(who.email);
    expect(row.accountStatus).toBe('active');
    expect(row.pendingDeletionAt).toBeNull();
    await waitForEmail(who.email, 'account-deletion-cancelled');
    await aQuietWindow();
    expect(emailsFor(who.email, 'account-deletion-cancelled')).toHaveLength(1);
  });

  test('b9: two-factor through the API: the password step is a challenge and cancels nothing; the code step cancels and says so; a code that arrives after day 30 cancels nothing', async () => {
    const who = await adult('b9');
    const factor = await aEnableTwoFactor(who);
    expect((await aDeleteViaApi(who.token)).status).toBe(200);
    const startedAt = (await aRow(who.email)).pendingDeletionAt!;

    const step1 = await userLogin(who.email);
    expect(step1.status).toBe(200);
    expect(step1.body.twoFactorRequired).toBe(true);
    expect(step1.body.accessToken).toBeUndefined();
    await expectWaitUntouched(who.email, startedAt);

    // Past day 30 by the time the code arrives: the code step re-checks every rule, so nothing is cancelled.
    const moved = await aMoveDeletionClock(who.userId, 30.05);
    const late = await api('POST', '/auth/login/two-factor', {
      body: { challengeToken: step1.body.challengeToken, code: factor.backupCodes[0] },
    });
    expect(late.status).toBe(401);
    await expectWaitUntouched(who.email, moved);

    // A fresh wait: the full path works.
    await db().user.update({ where: { id: who.userId }, data: { pendingDeletionAt: new Date() } });
    const step1b = await userLogin(who.email);
    expect(step1b.body.twoFactorRequired).toBe(true);
    const done = await api('POST', '/auth/login/two-factor', {
      body: { challengeToken: step1b.body.challengeToken, code: factor.backupCodes[1] },
    });
    expect(done.status, JSON.stringify(done.body)).toBe(200);
    expect(done.body.deletionCancelled).toBe(true);
    expect((await aRow(who.email)).accountStatus).toBe('active');
  });

  test('b10: an under-18 whose guardian has approved cancels their own wait by signing in; the email goes to the child’s own address, not the guardian’s', async ({ page }) => {
    const kid = await aConfirmedMinor('b10', 16);
    expect((await aDeleteViaApi(kid.token)).status).toBe(200);
    await loginViaUi(page, kid.email);
    await expect(page).toHaveURL(/\/community$/, { timeout: 15_000 });
    await expect(page.getByTestId('deletion-cancelled-banner')).toBeVisible();
    const row = await aRow(kid.email);
    expect(row.accountStatus).toBe('active');
    expect(row.pendingDeletionAt).toBeNull();
    const mail = await waitForEmail(kid.email, 'account-deletion-cancelled');
    expect(mail.data.firstName).toBe('Quinn');
    await aQuietWindow();
    expect(emailsFor(kid.guardianEmail!, 'account-deletion-cancelled')).toHaveLength(0);
  });

  test('b11: an under-18 still waiting for the guardian who deletes their own account cannot cancel by signing in (decision #944): the generic refusal, nothing changes', async ({ page }) => {
    const kid = await aRestrictedMinor('b11', 14);
    await loginViaUi(page, kid.email);
    await expect(page).toHaveURL(/\/guardian-consent$/);
    await page.goto('/settings/account/delete');
    await page.getByLabel('Enter your password to confirm').fill(USER_PASSWORD);
    await page.getByRole('button', { name: 'Delete account' }).click();
    await expect(page).toHaveURL(/\/login$/, { timeout: 15_000 });
    const startedAt = (await aRow(kid.email)).pendingDeletionAt!;
    expect((await aRow(kid.email)).accountStatus).toBe('pending_deletion');

    await loginViaUi(page, kid.email);
    await expect(page.getByText(CLOSED)).toBeVisible();
    await expect(page.getByTestId('deletion-cancelled-banner')).toHaveCount(0);
    const refused = await userLogin(kid.email);
    expect(refused.status).toBe(401);
    expect(refused.body.message).toBe('This account is closed.');
    await expectWaitUntouched(kid.email, startedAt);
    await aQuietWindow();
    expect(emailsFor(kid.email, 'account-deletion-cancelled')).toHaveLength(0);
  });
});

// ============================================================================================================
test.describe('91-b three guardian declines', () => {
  test('b12: declines 1 and 2 are recorded and leave the account open; the third closes the child and starts the 30-day wait (pages and database)', async ({ browser, page }) => {
    const child = await aRestrictedMinor('b12', 14);
    const userId = (await aRow(child.email)).id;

    // Decline 1: the guardian's own page.
    const first = await waitForEmail(child.guardianEmail!, 'guardian-consent', 1);
    await aGuardianDeclinesInBrowser(browser, first.data.link);
    let g = await guardianRow(userId);
    expect(g.consentStatus).toBe('declined');
    expect(g.declineCount).toBe(1);
    expect(g.refusalDeletionAt).toBeNull();
    let row = await aRow(child.email);
    expect(row.accountStatus).toBe('active');
    expect(row.pendingDeletionAt).toBeNull();
    // The child still signs in and is shown the guardian view (the decline page inside the account).
    await loginViaUi(page, child.email);
    await expect(page).toHaveURL(/\/guardian-consent$/);

    // Decline 2: the child asks again; the guardian declines again (through the API).
    await reopenRequest(child, userId, 2);
    await guardianDeclineViaApi(child, 2);
    g = await guardianRow(userId);
    expect(g.declineCount).toBe(2);
    row = await aRow(child.email);
    expect(row.accountStatus).toBe('active');
    expect(row.pendingDeletionAt).toBeNull();
    await aQuietWindow();
    expect(emailsFor(child.email, 'guardian-consent-declined')).toHaveLength(0);
    expect(emailsFor(child.email, 'account-deletion-requested')).toHaveLength(0);

    // Decline 3: the guardian's page, with the way back offered on it.
    const third = await reopenRequest(child, userId, 3);
    const gp = await freshWindow(browser);
    await gp.goto(linkPath(third.data.link));
    await gp.getByRole('button', { name: 'I do not consent' }).click();
    await expect(gp.getByRole('heading', { name: 'Your decision has been recorded' })).toBeVisible();
    await expect(gp.getByText('If this account has now been closed, you can reinstate it within 30 days.')).toBeVisible();
    await gp.getByRole('link', { name: 'Reinstate an account' }).click();
    await expect(gp).toHaveURL(/\/guardian-consent\/reinstate$/);
    await expect(ownHeading(gp, { name: 'Reinstate an account' })).toBeVisible();
    await gp.context().close();

    g = await guardianRow(userId);
    expect(g.consentStatus).toBe('declined');
    expect(g.declineCount).toBe(3);
    expect(g.consentDeclineSource).toBe('guardian_explicit');
    row = await aRow(child.email);
    expect(row.accountStatus).toBe('pending_deletion');
    expect(row.pendingDeletionAt).not.toBeNull();
    // The refusal date and the deletion date are the same moment: that is what marks it as the guardian's refusal.
    expect(g.refusalDeletionAt.getTime()).toBe(row.pendingDeletionAt!.getTime());

    // One email, to the child; not the self-service "deletion requested" one.
    const mail = await waitForEmail(child.email, 'guardian-consent-declined');
    expect(mail.data.graceDays).toBe('30');
    expect(mail.data.minorDisplayName).toBe('Quinn Player');
    expect(mail.data.reinstateLink).toContain(REINSTATE);
    await aQuietWindow();
    expect(emailsFor(child.email, 'guardian-consent-declined')).toHaveLength(1);
    expect(emailsFor(child.email, 'account-deletion-requested')).toHaveLength(0);
    // The session the child held is over.
    expect((await api('GET', `/users/${userId}`, { token: child.accessToken })).status).toBe(401);
  });

  test('b13: signing in does NOT cancel a refused child’s wait: the generic refusal every time, no banner, no email, nothing written; the old consent link no longer approves', async ({ page }) => {
    const { child, userId } = await aRefusedChild('b13', 14);
    const startedAt = (await aRow(child.email)).pendingDeletionAt!;
    const before = await guardianRow(userId);

    for (let round = 0; round < 2; round += 1) {
      await loginViaUi(page, child.email);
      await expect(page.getByText(CLOSED)).toBeVisible();
      await expect(page).toHaveURL(/\/login$/);
      await expect(page.getByTestId('deletion-cancelled-banner')).toHaveCount(0);
      expect(await heldAccessToken(page)).toBeNull();
    }
    const api401 = await userLogin(child.email);
    expect(api401.status).toBe(401);
    expect(api401.body.message).toBe('This account is closed.');
    expect(api401.body.deletionCancelled).toBeUndefined();
    const react = await api('POST', '/auth/reactivate-account', { body: { email: child.email, password: USER_PASSWORD } });
    expect(react.status).toBe(401);

    await expectWaitUntouched(child.email, startedAt);
    const after = await guardianRow(userId);
    expect(after.consentStatus).toBe('declined');
    expect(after.declineCount).toBe(3);
    expect(after.refusalDeletionAt.getTime()).toBe(before.refusalDeletionAt.getTime());
    await aQuietWindow();
    expect(emailsFor(child.email, 'account-deletion-cancelled')).toHaveLength(0);

    // The third consent link, used again, does not approve: it says the account was declined and points at the reinstatement page.
    const old = await waitForEmail(child.guardianEmail!, 'guardian-consent', 3);
    const approve = await api('POST', '/auth/guardian-consent', { body: { consentToken: linkToken(old.data.link) } });
    expect(approve.status).toBe(400);
    expect(String(approve.body.message)).toContain('declined or withdrawn');
    expect(String(approve.body.message)).toContain(REINSTATE);
    await expectWaitUntouched(child.email, startedAt);
  });

  test('b14: an admin cannot set a refused child to Active either (409 account_deletion_pending); the guardian’s link is the way back', async () => {
    const { child, userId } = await aRefusedChild('b14', 14);
    const startedAt = (await aRow(child.email)).pendingDeletionAt!;
    const boss = await createQaAdmin('superadmin', 'Sam Super', { vetted: true });
    const res = await api('PATCH', `/admin/users/${userId}`, { token: boss.token, body: { status: 'active' } });
    expect(res.status, JSON.stringify(res.body)).toBe(409);
    expect(res.body.code).toBe('account_deletion_pending');
    await expectWaitUntouched(child.email, startedAt);
  });
});

// ============================================================================================================
test.describe.serial('91-b the guardian reinstates the account (/guardian-consent/reinstate)', () => {
  test.beforeAll(async () => {
    test.setTimeout(240_000); // a restart waits for the API's health check
    // The two reinstatement routes allow 5 calls per quarter hour per address; this file makes many.
    await restartApiWithEnv({ GUARDIAN_WITHDRAWAL_RATE_LIMIT_MAX: '100000' });
  });
  test.afterAll(async () => {
    test.setTimeout(240_000);
    await restoreApi();
  });

  test('b15: the request form: its words, an empty or odd address is told so without a request, the busy state, Enter sends, and an unknown address gets the same answer as any other', async ({ page }) => {
    const unknown = `nobody-b15-${Date.now()}@soccernity.test`;
    const seen: string[] = [];
    page.on('request', (r) => {
      if (r.url().includes('/guardian-consent/reinstate/request') && r.method() === 'POST') seen.push(r.method());
    });
    await page.goto(REINSTATE);
    await expect(ownHeading(page, { name: 'Reinstate an account' })).toBeVisible();
    await expect(page.getByText(/you can give consent again within 30 days of the account being closed/)).toBeVisible();
    const field = page.getByLabel('Email address of the Soccernity account');
    await expect(field).toBeVisible();

    await page.getByRole('button', { name: 'Send reinstatement link' }).click();
    await expect(page.getByRole('alert')).toHaveText('Enter the email address of the Soccernity account.');
    await field.fill('not-an-address');
    await page.getByRole('button', { name: 'Send reinstatement link' }).click();
    await expect(page.getByRole('alert')).toHaveText('Enter the email address of the Soccernity account.');
    expect(seen).toHaveLength(0);

    await aSlowApiCall(page, '**/guardian-consent/reinstate/request', 1200);
    await field.fill(unknown);
    await field.press('Enter');
    await expect(page.getByRole('button', { name: 'Sending…' })).toBeDisabled();
    await expect(page.getByRole('heading', { name: 'Check the guardian’s inbox' })).toBeVisible({ timeout: 15_000 });
    await expect(
      page.getByText('If that account can be reinstated, a link has been sent to the guardian. Nothing changes until consent is given again from that link.'),
    ).toBeVisible();
    expect(seen).toHaveLength(1);
    await aQuietWindow();
    expect(allEmails().some((e) => e.to.toLowerCase() === unknown)).toBe(false);
  });

  test('b16: the answer is the same for every kind of address and only a closed child’s guardian is emailed', async () => {
    const adultAcct = await adult('b16a');
    const openChild = await aConfirmedMinor('b16o', 15);
    const waitingChild = await aRestrictedMinor('b16w', 14);
    const waitingId = (await aRow(waitingChild.email)).id;
    await guardianDeclineViaApi(waitingChild, 1); // decline 1: recorded, account still open
    expect((await guardianRow(waitingId)).declineCount).toBe(1);
    const { child: closed } = await aRefusedChild('b16c', 14);
    // A self-deleted child (not refused by the guardian): the guardian's link is not for this.
    const selfDeleted = await aConfirmedMinor('b16s', 16);
    expect((await aDeleteViaApi(selfDeleted.token)).status).toBe(200);
    const deactivated = await adult('b16d');
    expect((await api('POST', '/auth/deactivate-account', { token: deactivated.token, body: { password: USER_PASSWORD } })).status).toBe(204);

    const answers: string[] = [];
    for (const email of [`nobody-b16-${Date.now()}@soccernity.test`, adultAcct.email, openChild.email, waitingChild.email, selfDeleted.email, deactivated.email, closed.email]) {
      const res = await askForLinkViaApi(email);
      expect(res.status).toBe(200);
      answers.push(JSON.stringify(res.body));
    }
    expect(new Set(answers).size).toBe(1);
    expect(answers[0]).toContain('If that account can be reinstated, a link has been sent to the guardian.');

    await waitForEmail(closed.guardianEmail!, 'guardian-reinstatement-link');
    await aQuietWindow();
    for (const addr of [openChild.guardianEmail!, waitingChild.guardianEmail!, selfDeleted.guardianEmail!]) {
      expect(emailsFor(addr, 'guardian-reinstatement-link'), addr).toHaveLength(0);
    }
    for (const addr of [adultAcct.email, openChild.email, waitingChild.email, selfDeleted.email, deactivated.email, closed.email]) {
      expect(emailsFor(addr, 'guardian-reinstatement-link'), addr).toHaveLength(0);
    }
    expect(emailsFor(closed.guardianEmail!, 'guardian-reinstatement-link')).toHaveLength(1);
  });

  test('b17: the whole way back: request, emailed link, consent screen, "I consent": the account is open again, both emails go out, the link is spent', async ({ page, browser }) => {
    const { child, userId } = await aRefusedChild('b17', 14);
    const startedAt = (await aRow(child.email)).pendingDeletionAt!;

    await page.goto(REINSTATE);
    await page.getByLabel('Email address of the Soccernity account').fill(child.email);
    await page.getByRole('button', { name: 'Send reinstatement link' }).click();
    await expect(page.getByRole('heading', { name: 'Check the guardian’s inbox' })).toBeVisible();

    const mail = await waitForEmail(child.guardianEmail!, 'guardian-reinstatement-link');
    expect(mail.data.link).toContain(`${REINSTATE}#token=`);
    expect(mail.data.minorDisplayName).toBe('Quinn Player');
    const token = linkToken(mail.data.link);
    const stored = await guardianRow(userId);
    expect(stored.reinstatementTokenHash).toBeTruthy();
    expect(stored.reinstatementTokenHash).not.toBe(token);
    const expires = stored.reinstatementTokenExpiresAt.getTime();
    expect(expires).toBeGreaterThan(Date.now());
    expect(expires).toBeLessThanOrEqual(startedAt.getTime() + 30 * 86_400_000);
    // The link goes to the guardian only, never to the child.
    expect(emailsFor(child.email, 'guardian-reinstatement-link')).toHaveLength(0);

    // Asking again while that link is alive sends nothing new.
    await aClearGuardianLinkBudget(userId, child.guardianEmail!);
    expect((await askForLinkViaApi(child.email)).status).toBe(200);
    await aQuietWindow();
    expect(emailsFor(child.guardianEmail!, 'guardian-reinstatement-link')).toHaveLength(1);

    // The guardian opens the link.
    const gp = await freshWindow(browser);
    await gp.goto(linkPath(mail.data.link));
    await expect(gp.getByTestId('reinstatement-notice')).toContainText('You are reinstating a closed account');
    await expect(gp.getByRole('heading', { name: /Do you give permission for Quinn to use Soccernity\?/ })).toBeVisible();
    // The secret is taken out of the address bar.
    await expect(gp).not.toHaveURL(/token/);
    const consent = gp.getByRole('button', { name: 'I consent' });
    await expect(consent).toBeDisabled();
    await gp.getByLabel(/I confirm I am this account holder/).check();
    await expect(consent).toBeEnabled();
    await consent.click();
    await expect(gp.getByTestId('reinstated')).toBeVisible();
    await expect(gp.getByRole('heading', { name: 'Account reinstated' })).toBeVisible();
    await expect(gp.getByText(/points earned before it was closed are not restored/)).toBeVisible();

    const row = await aRow(child.email);
    expect(row.accountStatus).toBe('active');
    expect(row.pendingDeletionAt).toBeNull();
    const g = await guardianRow(userId);
    expect(g.consentStatus).toBe('confirmed');
    expect(g.refusalDeletionAt).toBeNull();
    expect(g.reinstatementTokenHash).toBeNull();
    expect(g.reinstatedAt).not.toBeNull();
    expect(g.declineCount).toBe(3); // the history stays

    const toGuardian = await waitForEmail(child.guardianEmail!, 'guardian-reinstatement-confirmed');
    expect(toGuardian.data.minorDisplayName).toBe('Quinn Player');
    const toChild = await waitForEmail(child.email, 'account-reinstated-by-guardian');
    expect(toChild.data.minorDisplayName).toBe('Quinn Player');

    // The child can sign in again; this is a reinstatement, not the adult's "Welcome back".
    const back = await freshWindow(browser);
    await loginViaUi(back, child.email);
    await expect(back).not.toHaveURL(/\/login$/, { timeout: 15_000 });
    await expect(back.getByTestId('deletion-cancelled-banner')).toHaveCount(0);
    const login = await userLogin(child.email);
    expect([200, 201]).toContain(login.status);
    expect(login.body.deletionCancelled).toBeUndefined();
    await back.context().close();

    // The same link again: spent.
    const check = await api('POST', '/auth/guardian-consent/reinstate/check', { body: { reinstatementToken: token } });
    expect(check.body.state).toBe('expired');
    await openLink(gp, mail.data.link);
    await expect(gp.getByRole('heading', { name: 'This link can’t be used' })).toBeVisible();
    await expect(gp.getByRole('link', { name: 'Request a new link' })).toHaveAttribute('href', REINSTATE);
    await gp.context().close();
    await aQuietWindow();
    expect(emailsFor(child.guardianEmail!, 'guardian-reinstatement-confirmed')).toHaveLength(1);
  });

  test('b18: "I do not consent" on the reinstatement link only spends it: the date does not move, no new decline is counted; a new link then works', async ({ browser }) => {
    const { child, userId } = await aRefusedChild('b18', 14);
    const startedAt = (await aRow(child.email)).pendingDeletionAt!;
    expect((await askForLinkViaApi(child.email)).status).toBe(200);
    const first = await waitForEmail(child.guardianEmail!, 'guardian-reinstatement-link', 1);

    const gp = await freshWindow(browser);
    await gp.goto(linkPath(first.data.link));
    await gp.getByRole('button', { name: 'I do not consent' }).click();
    await expect(gp.getByRole('heading', { name: 'Your decision has been recorded' })).toBeVisible();
    await expect(gp.getByText(/the account stays closed and its deletion date has not changed\. This link can’t be used again\./)).toBeVisible();

    await expectWaitUntouched(child.email, startedAt);
    const g = await guardianRow(userId);
    expect(g.declineCount).toBe(3);
    expect(g.reinstatementTokenHash).toBeNull();
    await aQuietWindow();
    expect(emailsFor(child.email, 'guardian-consent-declined')).toHaveLength(1);

    await openLink(gp, first.data.link);
    await expect(gp.getByRole('heading', { name: 'This link can’t be used' })).toBeVisible();

    // A new link is allowed once the first is spent (and the email limits, cleared here, allow it).
    await aClearGuardianLinkBudget(userId, child.guardianEmail!);
    expect((await askForLinkViaApi(child.email)).status).toBe(200);
    const second = await waitForEmail(child.guardianEmail!, 'guardian-reinstatement-link', 2);
    expect(linkToken(second.data.link)).not.toBe(linkToken(first.data.link));
    await openLink(gp, second.data.link);
    await expect(gp.getByTestId('reinstatement-notice')).toBeVisible();
    await gp.context().close();
  });

  test('b19: an expired link says so and cannot approve; asking again makes a new one', async ({ browser }) => {
    const { child, userId } = await aRefusedChild('b19', 14);
    expect((await askForLinkViaApi(child.email)).status).toBe(200);
    const first = await waitForEmail(child.guardianEmail!, 'guardian-reinstatement-link', 1);
    const token = linkToken(first.data.link);
    // TIME WORKAROUND: the link lives for days; write an expiry in the past.
    await db().guardian.update({ where: { minorUserId: userId }, data: { reinstatementTokenExpiresAt: new Date(Date.now() - 60_000) } });

    const check = await api('POST', '/auth/guardian-consent/reinstate/check', { body: { reinstatementToken: token } });
    expect(check.body.state).toBe('expired');
    const gp = await freshWindow(browser);
    await openLink(gp, first.data.link);
    await expect(gp.getByRole('heading', { name: 'This link can’t be used' })).toBeVisible();
    await expect(gp.getByText(/may already have been used or replaced, or it may have expired/)).toBeVisible();
    const approve = await api('POST', '/auth/guardian-consent', { body: { consentToken: token } });
    expect(approve.status).toBe(400);
    expect((await aRow(child.email)).accountStatus).toBe('pending_deletion');

    await aClearGuardianLinkBudget(userId, child.guardianEmail!);
    expect((await askForLinkViaApi(child.email)).status).toBe(200);
    const second = await waitForEmail(child.guardianEmail!, 'guardian-reinstatement-link', 2);
    await openLink(gp, second.data.link);
    await expect(gp.getByTestId('reinstatement-notice')).toBeVisible();
    await gp.context().close();
  });

  test('b20: after 30 days the account cannot be reinstated: the page, the check and the consent all refuse; asking for a link sends nothing', async ({ browser }) => {
    const { child, userId } = await aRefusedChild('b20', 14);
    expect((await askForLinkViaApi(child.email)).status).toBe(200);
    const mail = await waitForEmail(child.guardianEmail!, 'guardian-reinstatement-link', 1);
    const token = linkToken(mail.data.link);

    // TIME WORKAROUND: the account was closed just over 30 days ago.
    await aMoveDeletionClock(userId, 30.05);
    const check = await api('POST', '/auth/guardian-consent/reinstate/check', { body: { reinstatementToken: token } });
    expect(check.body.state).toBe('window_closed');
    const gp = await freshWindow(browser);
    await gp.goto(linkPath(mail.data.link));
    await expect(gp.getByRole('heading', { name: 'This account can’t be reinstated' })).toBeVisible();
    await expect(gp.getByText(/An account that is not reinstated within 30 days of being closed is deleted\./)).toBeVisible();
    await expect(gp.getByRole('button', { name: 'I consent' })).toHaveCount(0);
    await gp.context().close();

    const approve = await api('POST', '/auth/guardian-consent', { body: { consentToken: token } });
    expect(approve.status).toBe(400);
    expect(String(approve.body.message)).toContain('can no longer be reinstated');
    expect((await aRow(child.email)).accountStatus).toBe('pending_deletion');

    await aClearGuardianLinkBudget(userId, child.guardianEmail!);
    expect((await askForLinkViaApi(child.email)).status).toBe(200);
    await aQuietWindow();
    expect(emailsFor(child.guardianEmail!, 'guardian-reinstatement-link')).toHaveLength(1);
    // And the child still cannot sign in out of it.
    expect((await userLogin(child.email)).status).toBe(401);
  });

  test('b21: a link made up of nothing real: an unknown token reads as "can’t be used"; no token opens the request form', async ({ page }) => {
    await page.goto(`${REINSTATE}#token=not-a-real-token-b21`);
    await expect(page.getByRole('heading', { name: 'This link can’t be used' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Request a new link' })).toHaveAttribute('href', '/guardian-consent/reinstate');
    // No token at all: the request form.
    await page.goto(REINSTATE);
    await expect(ownHeading(page, { name: 'Reinstate an account' })).toBeVisible();
  });

  test('b22: a check that fails on the way shows its own message, not a blank page', async ({ page }) => {
    await aFailApiCall(page, '**/guardian-consent/reinstate/check', { status: 500, body: { statusCode: 500, message: 'Internal server error' } });
    await page.goto(`${REINSTATE}#token=whatever-b22`);
    await expect(page.getByRole('heading', { name: 'We couldn’t check this link' })).toBeVisible();
    await expect(page.getByRole('alert')).toBeVisible();
  });

  test('b23: on a phone (390): the request form, the consent screen and the outcome fit the window, with buttons that are easy to hit', async ({ browser }) => {
    const { child } = await aRefusedChild('b23', 14);
    const gp = await freshWindow(browser, MOBILE);
    await gp.goto(REINSTATE);
    await expect(ownHeading(gp, { name: 'Reinstate an account' })).toBeVisible();
    await expectNoSidewaysScroll(gp);
    await expectInsideViewport(gp, gp.getByLabel('Email address of the Soccernity account'));
    await expectTapTargets(gp.getByRole('button', { name: 'Send reinstatement link' }));
    await gp.getByLabel('Email address of the Soccernity account').fill(child.email);
    await gp.getByRole('button', { name: 'Send reinstatement link' }).click();
    await expect(gp.getByRole('heading', { name: 'Check the guardian’s inbox' })).toBeVisible();
    await expectNoSidewaysScroll(gp);

    const mail = await waitForEmail(child.guardianEmail!, 'guardian-reinstatement-link');
    // Leave the page first: the same path with a new #token is only a hash change, which the page does not read again.
    await gp.goto('about:blank');
    await gp.goto(linkPath(mail.data.link));
    await expect(gp.getByTestId('reinstatement-notice')).toBeVisible();
    await expectNoSidewaysScroll(gp);
    await expectInsideViewport(gp, gp.getByRole('button', { name: /I (do not )?consent/ }));
    await expectTapTargets(gp.getByRole('button', { name: /I (do not )?consent/ }));
    await gp.getByLabel(/I confirm I am this account holder/).check();
    await gp.getByRole('button', { name: 'I consent' }).click();
    await expect(gp.getByRole('heading', { name: 'Account reinstated' })).toBeVisible();
    await expectNoSidewaysScroll(gp);
    await gp.context().close();
  });
});

// ============================================================================================================
// Its own group: the groups around it run in order and skip what follows a failure, and this one must always run.
test.describe('91-b the dead-link way back', () => {
  test('b25: "Request a new link" on a dead link leads to the request form (the way back the page itself offers)', async ({ page }) => {
    await page.goto(`${REINSTATE}#token=not-a-real-token-b25`);
    await expect(page.getByRole('heading', { name: 'This link can’t be used' })).toBeVisible();
    await page.getByRole('link', { name: 'Request a new link' }).click();
    await expect(ownHeading(page, { name: 'Reinstate an account' })).toBeVisible();
    await expect(page).toHaveURL(/\/guardian-consent\/reinstate$/);
  });
});

// ============================================================================================================
test.describe.serial('91-b the reinstatement pages are throttled', () => {
  test.beforeAll(async () => {
    test.setTimeout(240_000);
    // Two calls per quarter hour per address, counted for each of the two routes.
    await restartApiWithEnv({ GUARDIAN_WITHDRAWAL_RATE_LIMIT_MAX: '2' });
  });
  test.afterAll(async () => {
    test.setTimeout(240_000);
    await restoreApi();
  });

  test('b24: past the limit the page says "Too many attempts" and nothing else (no count, no countdown)', async ({ page }) => {
    const ask = async (n: number) => {
      await page.goto(REINSTATE);
      await page.getByLabel('Email address of the Soccernity account').fill(`nobody-b24-${n}-${Date.now()}@soccernity.test`);
      await page.getByRole('button', { name: 'Send reinstatement link' }).click();
    };
    await ask(1);
    await expect(page.getByRole('heading', { name: 'Check the guardian’s inbox' })).toBeVisible();
    await ask(2);
    await expect(page.getByRole('heading', { name: 'Check the guardian’s inbox' })).toBeVisible();
    await ask(3);
    const alert = page.getByRole('alert');
    await expect(alert).toHaveText('Too many attempts');
    await expect(ownHeading(page, { name: 'Reinstate an account' })).toBeVisible();
    // The link-check route is counted on its own: a link page still answers (the first two of its own).
    await page.goto('about:blank');
    await page.goto(`${REINSTATE}#token=throttle-b24`);
    await expect(page.getByRole('heading', { name: 'This link can’t be used' })).toBeVisible();
  });
});
