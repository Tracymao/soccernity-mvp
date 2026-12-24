import { test, expect, type Page } from '@playwright/test';
import { api, createQaAdmin, db, emailsFor, heldAccessToken, loginViaUi, registerViaApi, userByEmail, userLogin, waitForEmail } from '../support/helpers';
import {
  DESKTOP,
  MOBILE,
  USER_PASSWORD,
  aConfirmedMinor,
  aFailApiCall,
  aSlowApiCall,
  aDeactivateViaApi,
  aDeleteViaApi,
  aEmailCount,
  aEnableTwoFactor,
  aLongDateInBrowser,
  aOpenInactive,
  aQuietWindow,
  aRestrictedMinor,
  aRow,
  aTemplates,
  adult,
  expectInsideViewport,
  expectNoSidewaysScroll,
  expectTapTargets,
  restartApiWithEnv,
  restoreApi,
} from '../support/q4-account';

// QA-Q4 (91-a): the account pages that end a person's time on Soccernity for now or for good, and the screen a
// deactivated account meets at sign-in.
//
//   /settings/account/deactivate   (the brief's /account/deactivate and /settings/deactivate)
//   /settings/account/delete       (the brief's /account/delete and /settings/delete-account)
//   /account/inactive              (reached only from the sign-in form)
//   the older "Manage Account" panels inside Edit Profile (a second entry point to the same two endpoints)
//
// Behaviour comes from Decision Log #220/#221 (deactivation has no timer; only Delete starts the 30-day wait), #944/#946
// (the wait, the date from the server) and W1-D (reactivate and delete-inactive share the sign-in budget and ask for the
// second step). Wording comes from the code. The deletion wait itself (sign-in cancels it, guardian declines, reinstating)
// is spec 91-b.

const DEACTIVATE = '/settings/account/deactivate';
const DELETE = '/settings/account/delete';
const SERVER_DOWN = /Couldn.t reach the Soccernity server/;

test.describe('91-a routes: signed out, redirects and the 404 page', () => {
  test('a1: signed out, both settings pages ask the person to log in and change nothing', async ({ page }) => {
    for (const path of [DEACTIVATE, DELETE]) {
      await page.goto(path);
      const note = page.locator('.acct-status');
      await expect(note).toContainText('Log in to manage your account.');
      await expect(page.getByLabel(/password/i)).toHaveCount(0);
      await note.getByRole('link', { name: 'Log in' }).click();
      await expect(page).toHaveURL(/\/login$/);
    }
  });

  test('a2: the old flat paths redirect to the real pages, the bare /account paths are the 404 page', async ({ page }) => {
    const who = await adult('a2');
    await loginViaUi(page, who.email);
    await expect(page).toHaveURL(/\/community$/);

    await page.goto('/settings/deactivate');
    await expect(page).toHaveURL(/\/settings\/account\/deactivate$/);
    await expect(page.getByRole('heading', { name: 'Deactivate Account', level: 1 })).toBeVisible();

    await page.goto('/settings/delete-account');
    await expect(page).toHaveURL(/\/settings\/account\/delete$/);
    await expect(page.getByRole('heading', { name: 'Delete your account?' })).toBeVisible();

    for (const path of ['/account/deactivate', '/account/delete']) {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expect(page.getByRole('heading', { name: 'We can’t find that page' })).toBeVisible();
      await expect(page.getByLabel('Password')).toHaveCount(0);
    }
    expect((await aRow(who.email)).accountStatus).toBe('active');
  });

  test('a3: /account/inactive opened directly (no sign-in attempt behind it) goes to the sign-in page', async ({ page }) => {
    await page.goto('/account/inactive');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: 'Welcome Back' })).toBeVisible();
  });
});

test.describe('91-a /settings/account/deactivate', () => {
  test('a4: the two steps read as the code says, Back and Cancel change nothing, focus follows the step', async ({ page }) => {
    const who = await adult('a4');
    await loginViaUi(page, who.email);
    await expect(page).toHaveURL(/\/community$/);
    await page.goto('/settings/account');
    await page.getByRole('link', { name: /Deactivate account/ }).click();
    await expect(page).toHaveURL(/\/settings\/account\/deactivate$/);

    // Step 1 (intro).
    await expect(page.getByRole('heading', { name: 'Deactivate Account', level: 1 })).toBeVisible();
    await expect(page.getByText(/You.re about to start the process of deactivating your account\./)).toBeVisible();
    await expect(page.getByText('What to know')).toBeVisible();
    await expect(page.getByText(/Your account stays recoverable with no time limit\. Just sign back in to reactivate\./)).toBeVisible();
    await expect(page.getByLabel('Password')).toHaveCount(0);

    // Step 2 (confirm): focus moves to the new heading.
    await page.getByRole('button', { name: 'Continue' }).click();
    const confirmHeading = page.getByRole('heading', { name: 'Deactivate your account', level: 1 });
    await expect(confirmHeading).toBeVisible();
    await expect(confirmHeading).toBeFocused();
    await expect(page.getByText('Your account will be hidden until you reactivate it. Enter your password to confirm.')).toBeVisible();
    await expect(page.getByText('What happens')).toBeVisible();
    await expect(page.getByLabel('Password')).toBeVisible();

    // Back returns to the intro and focus follows.
    await page.getByRole('button', { name: /Back$/ }).click();
    await expect(page.getByRole('heading', { name: 'Deactivate Account', level: 1 })).toBeFocused();

    // Cancel (step 2) leaves the page and the account unchanged.
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByLabel('Password').fill(USER_PASSWORD);
    await page.getByRole('link', { name: 'Cancel' }).click();
    await expect(page).toHaveURL(/\/settings\/account$/);
    expect((await aRow(who.email)).accountStatus).toBe('active');

    // "Back to settings" on the intro.
    await page.goto(DEACTIVATE);
    await page.getByRole('link', { name: /Back to settings/ }).click();
    await expect(page).toHaveURL(/\/settings\/account$/);
    expect((await api('GET', `/users/${who.userId}`, { token: who.token })).status).toBe(200);
  });

  test('a5: empty password, wrong password, and a server or network failure are refused in words and change nothing', async ({ page }) => {
    const who = await adult('a5');
    await loginViaUi(page, who.email);
    await expect(page).toHaveURL(/\/community$/);
    await page.goto(DEACTIVATE);
    await page.getByRole('button', { name: 'Continue' }).click();

    let calls = 0;
    page.on('request', (r) => {
      if (r.url().includes('/auth/deactivate-account') && r.method() === 'POST') calls += 1;
    });

    // Empty: said in words, no request is sent.
    await page.getByRole('button', { name: 'Deactivate account' }).click();
    await expect(page.getByRole('alert')).toHaveText('Enter your password to confirm.');
    expect(calls).toBe(0);

    // Wrong password: the server's 401, in the page's words. Enter submits (keyboard).
    await page.getByLabel('Password').fill('not-my-password');
    await page.getByLabel('Password').press('Enter');
    await expect(page.getByRole('alert')).toHaveText('That password is incorrect.');
    // How many times the page sends the request is recorded, not asserted.
    test.info().annotations.push({ type: 'wrong-password POSTs', description: String(calls) });
    expect(calls).toBeGreaterThanOrEqual(1);
    expect((await aRow(who.email)).accountStatus).toBe('active');
    expect((await api('GET', `/users/${who.userId}`, { token: who.token })).status, 'the session is untouched').toBe(200);

    // A server error and a network failure (the request is answered or dropped in the browser; the API is not touched).
    await aFailApiCall(page, '**/auth/deactivate-account', { status: 500 });
    await page.getByLabel('Password').fill(USER_PASSWORD);
    await page.getByRole('button', { name: 'Deactivate account' }).click();
    await expect(page.getByRole('alert')).toHaveText("Couldn't deactivate your account.");
    await page.unroute('**/auth/deactivate-account');
    await aFailApiCall(page, '**/auth/deactivate-account', 'abort');
    await page.getByRole('button', { name: 'Deactivate account' }).click();
    await expect(page.getByRole('alert')).toContainText('Please try again shortly.');
    await expect(page.getByRole('alert')).toContainText(SERVER_DOWN);
    await page.unroute('**/auth/deactivate-account');
    expect((await aRow(who.email)).accountStatus).toBe('active');
  });

  test('a6: while the request runs the button says Deactivating… and the field is locked', async ({ page }) => {
    const who = await adult('a6');
    await loginViaUi(page, who.email);
    await expect(page).toHaveURL(/\/community$/);
    await page.goto(DEACTIVATE);
    await page.getByRole('button', { name: 'Continue' }).click();
    await aSlowApiCall(page, '**/auth/deactivate-account', 1500);
    await page.getByLabel('Password').fill('wrong-on-purpose');
    await page.getByRole('button', { name: 'Deactivate account' }).click();
    const busy = page.getByRole('button', { name: 'Deactivating…' });
    await expect(busy).toBeVisible();
    await expect(busy).toBeDisabled();
    await expect(busy).toHaveAttribute('aria-busy', 'true');
    await expect(page.getByLabel('Password')).toBeDisabled();
    await expect(page.getByRole('alert')).toHaveText('That password is incorrect.');
    await expect(page.getByRole('button', { name: 'Deactivate account' })).toBeEnabled();
    expect((await aRow(who.email)).accountStatus).toBe('active');
  });

  test('a7: success: the page says so, sessions end, the account is hidden, no email is sent, sign-in goes to Inactive Account', async ({ page, browser }) => {
    const who = await adult('a7');
    const viewer = await adult('a7v');
    expect((await api('GET', `/users/${who.userId}/followers`, { token: viewer.token })).status).toBe(200);
    const mailBefore = aEmailCount(who.email);

    await loginViaUi(page, who.email);
    await expect(page).toHaveURL(/\/community$/);
    await page.goto(DEACTIVATE);
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByLabel('Password').fill(USER_PASSWORD);
    await page.getByRole('button', { name: 'Deactivate account' }).click();

    await expect(
      page.getByText(/Your account has been deactivated\. Sign back in any time to reactivate it\. There.s no time limit\. Taking you to the login page/),
    ).toBeVisible();
    await expect(page.getByLabel('Password')).toHaveCount(0);
    await expect(page).toHaveURL(/\/login$/, { timeout: 15_000 });
    expect(await heldAccessToken(page), 'the page forgot its session at once').toBeNull();

    // Data: deactivated, no deletion clock (deactivation has no timer), every session ended.
    const row = await aRow(who.email);
    expect(row.accountStatus).toBe('deactivated');
    expect(row.pendingDeletionAt).toBeNull();
    expect((await api('GET', `/users/${who.userId}`, { token: who.token })).status).toBe(401);
    // Hidden from other people while deactivated.
    expect((await api('GET', `/users/${who.userId}/followers`, { token: viewer.token })).status).toBe(404);
    // Deactivating sends no email.
    await aQuietWindow();
    expect(aEmailCount(who.email)).toBe(mailBefore);

    // Signing in now goes to the Inactive Account screen, not to the app.
    const other = await browser.newContext({ viewport: DESKTOP });
    const p2 = await other.newPage();
    await aOpenInactive(p2, who.email);
    await other.close();
  });

  test('a8: a suspended account cannot deactivate itself (the refusal is the generic one), nothing changes', async () => {
    const who = await adult('a8');
    const mod = await createQaAdmin('moderator', 'Sam Moderator');
    const hold = await api('PATCH', `/admin/users/${who.userId}`, {
      token: mod.token,
      body: { status: 'suspended', reasonCategory: 'spam_or_scam' },
    });
    expect(hold.status, JSON.stringify(hold.body)).toBe(200);
    // The suspension ended every session, so the call made with the token the person held is refused.
    const res = await aDeactivateViaApi(who.token);
    expect(res.status).toBe(401);
    expect((await aRow(who.email)).accountStatus).toBe('suspended');
  });
});

test.describe('91-a /settings/account/delete', () => {
  test('a9: the page reads as the code says; Cancel and Back to settings change nothing; empty, wrong and failed requests are refused', async ({ page }) => {
    const who = await adult('a9');
    await loginViaUi(page, who.email);
    await expect(page).toHaveURL(/\/community$/);
    await page.goto('/settings/account');
    await page.getByRole('link', { name: /Delete account/ }).click();
    await expect(page).toHaveURL(/\/settings\/account\/delete$/);

    await expect(page.getByRole('heading', { name: 'Delete your account?' })).toBeVisible();
    await expect(
      page.getByText(/Deleting starts a 30-day grace period\. Sign back in within 30 days to cancel and keep your account\./),
    ).toBeVisible();
    await expect(page.getByText(/can.t be recovered\./)).toBeVisible();
    await expect(page.getByLabel('Enter your password to confirm')).toBeVisible();

    let calls = 0;
    page.on('request', (r) => {
      if (r.url().includes('/auth/delete-account') && r.method() === 'POST') calls += 1;
    });
    await page.getByRole('button', { name: 'Delete account' }).click();
    await expect(page.getByRole('alert')).toHaveText('Enter your password to confirm.');
    expect(calls).toBe(0);

    await page.getByLabel('Enter your password to confirm').fill('not-my-password');
    await page.getByLabel('Enter your password to confirm').press('Enter');
    await expect(page.getByRole('alert')).toHaveText('That password is incorrect.');
    // How many times the page sends the request is recorded, not asserted.
    test.info().annotations.push({ type: 'wrong-password POSTs', description: String(calls) });
    expect(calls).toBeGreaterThanOrEqual(1);

    await aFailApiCall(page, '**/auth/delete-account', { status: 500 });
    await page.getByLabel('Enter your password to confirm').fill(USER_PASSWORD);
    await page.getByRole('button', { name: 'Delete account' }).click();
    await expect(page.getByRole('alert')).toHaveText("Couldn't process that request.");
    await page.unroute('**/auth/delete-account');

    // Nothing happened to the account in any of the three refusals.
    const row = await aRow(who.email);
    expect(row.accountStatus).toBe('active');
    expect(row.pendingDeletionAt).toBeNull();
    expect((await api('GET', `/users/${who.userId}`, { token: who.token })).status).toBe(200);
    expect(emailsFor(who.email, 'account-deletion-requested')).toHaveLength(0);

    await page.getByRole('link', { name: 'Cancel' }).click();
    await expect(page).toHaveURL(/\/settings\/account$/);
    await page.goto(DELETE);
    await page.getByRole('link', { name: /Back to settings/ }).click();
    await expect(page).toHaveURL(/\/settings\/account$/);
    expect((await aRow(who.email)).accountStatus).toBe('active');
  });

  test('a10: the busy state says Processing…', async ({ page }) => {
    const who = await adult('a10');
    await loginViaUi(page, who.email);
    await expect(page).toHaveURL(/\/community$/);
    await page.goto(DELETE);
    await aSlowApiCall(page, '**/auth/delete-account', 1500);
    await page.getByLabel('Enter your password to confirm').fill('wrong-on-purpose');
    await page.getByRole('button', { name: 'Delete account' }).click();
    const busy = page.getByRole('button', { name: 'Processing…' });
    await expect(busy).toBeDisabled();
    await expect(busy).toHaveAttribute('aria-busy', 'true');
    await expect(page.getByRole('alert')).toHaveText('That password is incorrect.');
    expect((await aRow(who.email)).accountStatus).toBe('active');
  });

  test('a11: success: the date comes from the server, the account waits 30 days, sessions end, one email goes to the account address', async ({ page }) => {
    const who = await adult('a11');
    await loginViaUi(page, who.email);
    await expect(page).toHaveURL(/\/community$/);
    await page.goto(DELETE);
    await page.getByLabel('Enter your password to confirm').fill(USER_PASSWORD);
    await page.getByRole('button', { name: 'Delete account' }).click();

    // The sentence names the day the server worked out (pendingDeletionAt + 30 days), in the browser's own long-date form.
    // The click returns before the request has finished, so wait for the account to reach the wait first.
    await expect.poll(async () => (await aRow(who.email)).accountStatus).toBe('pending_deletion');
    const row = await aRow(who.email);
    expect(row.accountStatus).toBe('pending_deletion');
    expect(row.pendingDeletionAt).not.toBeNull();
    const deletesOn = new Date(row.pendingDeletionAt!.getTime() + 30 * 86_400_000).toISOString();
    const long = await aLongDateInBrowser(page, deletesOn);
    await expect(
      page.getByText(`Your account is scheduled for deletion. It will be permanently deleted on ${long} unless you sign back in before then. Taking you to the login page…`),
    ).toBeVisible();
    await expect(page.getByLabel('Enter your password to confirm')).toHaveCount(0);
    await expect(page).toHaveURL(/\/login$/, { timeout: 15_000 });
    expect(await heldAccessToken(page)).toBeNull();

    expect((await api('GET', `/users/${who.userId}`, { token: who.token })).status).toBe(401);
    const mail = await waitForEmail(who.email, 'account-deletion-requested');
    expect(mail.to).toBe(who.email);
    expect(mail.data.firstName).toBe('Quinn');
    expect(mail.data.graceDays).toBe('30');
    expect(emailsFor(who.email, 'account-deletion-requested')).toHaveLength(1);
    // The email does not say the person can no longer sign in (A33-C): it says signing back in cancels.
    expect(JSON.stringify(mail.data)).not.toMatch(/cannot sign in|can no longer sign/i);
  });

  test('a12: the API answers 200 with the deletion date and starts the wait only once', async () => {
    const who = await adult('a12');
    const res = await aDeleteViaApi(who.token);
    expect(res.status).toBe(200);
    const row = await aRow(who.email);
    expect(new Date(res.body.deletesOn).getTime()).toBe(row.pendingDeletionAt!.getTime() + 30 * 86_400_000);
    // Its sessions are gone, so a second call cannot restart the clock.
    expect((await aDeleteViaApi(who.token)).status).toBe(401);
    expect((await aRow(who.email)).pendingDeletionAt!.getTime()).toBe(row.pendingDeletionAt!.getTime());
  });

  test('a13: a suspended account cannot start a deletion wait for itself', async () => {
    const who = await adult('a13');
    const mod = await createQaAdmin('moderator', 'Sam Moderator');
    const hold = await api('PATCH', `/admin/users/${who.userId}`, { token: mod.token, body: { status: 'suspended', reasonCategory: 'spam_or_scam' } });
    expect(hold.status, JSON.stringify(hold.body)).toBe(200);
    expect((await aDeleteViaApi(who.token)).status).toBe(401);
    const row = await aRow(who.email);
    expect(row.accountStatus).toBe('suspended');
    expect(row.pendingDeletionAt).toBeNull();
    expect(emailsFor(who.email, 'account-deletion-requested')).toHaveLength(0);
  });
});

test.describe('91-a under-18 accounts on the same pages', () => {
  test('a14: an under-18 whose guardian approved can deactivate; sign-in then offers Activate and the account comes back', async ({ page }) => {
    const kid = await aConfirmedMinor('a14', 15);
    await loginViaUi(page, kid.email);
    await expect(page).toHaveURL(/\/community$/);
    await page.goto(DEACTIVATE);
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByLabel('Password').fill(USER_PASSWORD);
    await page.getByRole('button', { name: 'Deactivate account' }).click();
    await expect(page).toHaveURL(/\/login$/, { timeout: 15_000 });
    const row = await aRow(kid.email);
    expect(row.accountStatus).toBe('deactivated');
    expect(row.isMinor).toBe(true);
    // The guardian is not emailed about a deactivation, and the child's own address gets nothing either.
    await aQuietWindow();
    expect(aTemplates(kid.guardianEmail!).filter((t) => /deactivat|deletion/.test(t))).toEqual([]);

    await aOpenInactive(page, kid.email);
    await page.getByRole('button', { name: 'Activate account' }).click();
    await expect(page).toHaveURL(/\/community$/, { timeout: 15_000 });
    expect((await aRow(kid.email)).accountStatus).toBe('active');
  });

  test('a15: a restricted-pending child (guardian has not answered) reaches both pages by address and can deactivate; Activate sends them back to the guardian view', async ({ page }) => {
    const kid = await aRestrictedMinor('a15', 14);
    await loginViaUi(page, kid.email);
    await expect(page).toHaveURL(/\/guardian-consent$/);
    // Both pages open for them: the routing is a hint, the account actions are guarded by the password.
    await page.goto(DELETE);
    await expect(page.getByRole('heading', { name: 'Delete your account?' })).toBeVisible();
    await page.goto(DEACTIVATE);
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByLabel('Password').fill(USER_PASSWORD);
    await page.getByRole('button', { name: 'Deactivate account' }).click();
    await expect(page).toHaveURL(/\/login$/, { timeout: 15_000 });
    expect((await aRow(kid.email)).accountStatus).toBe('deactivated');

    await aOpenInactive(page, kid.email);
    await page.getByRole('button', { name: 'Activate account' }).click();
    // Activation does not skip the guardian: the child is still waiting for approval.
    await expect(page).toHaveURL(/\/guardian-consent$/, { timeout: 15_000 });
    const after = await userByEmail(kid.email);
    expect(after.accountStatus).toBe('active');
    expect(after.guardian.consentStatus).toBe('pending');
  });

  test('a16: an under-18 who deletes: the date shows, the email goes to the child only, the guardian is not emailed about it', async ({ page }) => {
    const kid = await aConfirmedMinor('a16', 16);
    await loginViaUi(page, kid.email);
    await expect(page).toHaveURL(/\/community$/);
    await page.goto(DELETE);
    await page.getByLabel('Enter your password to confirm').fill(USER_PASSWORD);
    await page.getByRole('button', { name: 'Delete account' }).click();
    await expect(page.getByText(/Your account is scheduled for deletion\. It will be permanently deleted on /)).toBeVisible();
    await expect(page).toHaveURL(/\/login$/, { timeout: 15_000 });
    expect((await aRow(kid.email)).accountStatus).toBe('pending_deletion');
    const mail = await waitForEmail(kid.email, 'account-deletion-requested');
    expect(mail.data.graceDays).toBe('30');
    await aQuietWindow();
    expect(emailsFor(kid.guardianEmail!, 'account-deletion-requested')).toHaveLength(0);
  });
});

test.describe('91-a /account/inactive', () => {
  test('a17: the screen, and a reload (the carried sign-in is gone) sends the person back to sign in; nothing sits in the address', async ({ page }) => {
    const who = await adult('a17');
    expect((await aDeactivateViaApi(who.token)).status).toBe(204);
    await aOpenInactive(page, who.email);
    await expect(
      page.getByText('Your Soccernity account is currently inactive. You can activate it instantly, or permanently delete the account.'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Activate account' })).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Delete account' })).toBeEnabled();
    expect(page.url()).not.toContain(encodeURIComponent(who.email));
    expect(page.url()).not.toContain(USER_PASSWORD);
    expect(page.url()).not.toContain('@');
    const stored = await page.evaluate(() => JSON.stringify([window.localStorage, window.sessionStorage, document.cookie]));
    expect(stored).not.toContain(USER_PASSWORD);

    await page.reload();
    await expect(page).toHaveURL(/\/login$/);
    expect((await aRow(who.email)).accountStatus).toBe('deactivated');
  });

  test('a18: Activate: the busy state, a failed answer in words, then it works; the profile is visible again; no "Welcome back" banner', async ({ page }) => {
    const who = await adult('a18');
    const viewer = await adult('a18v');
    expect((await aDeactivateViaApi(who.token)).status).toBe(204);
    expect((await api('GET', `/users/${who.userId}/followers`, { token: viewer.token })).status).toBe(404);
    await aOpenInactive(page, who.email);

    // A server failure.
    await aFailApiCall(page, '**/auth/reactivate-account', { status: 500 });
    await page.getByRole('button', { name: 'Activate account' }).click();
    await expect(page.getByRole('alert')).toHaveText("Couldn't reactivate your account. Please try again shortly.");
    await page.unroute('**/auth/reactivate-account');
    expect((await aRow(who.email)).accountStatus).toBe('deactivated');

    // The busy words while the real request runs.
    await aSlowApiCall(page, '**/auth/reactivate-account', 1200);
    await page.getByRole('button', { name: 'Activate account' }).click();
    await expect(page.getByRole('button', { name: 'Activating…' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Delete account' })).toBeDisabled();
    await expect(page).toHaveURL(/\/community$/, { timeout: 15_000 });
    await page.unroute('**/auth/reactivate-account');

    expect((await aRow(who.email)).accountStatus).toBe('active');
    expect(await heldAccessToken(page)).not.toBeNull();
    expect((await api('GET', `/users/${who.userId}/followers`, { token: viewer.token })).status).toBe(200);
    await expect(page.getByTestId('deletion-cancelled-banner')).toHaveCount(0);
  });

  test('a19: Activate refused: an account that has since started a deletion wait is not reactivated, in the page’s words', async ({ page }) => {
    const who = await adult('a19');
    expect((await aDeactivateViaApi(who.token)).status).toBe(204);
    await aOpenInactive(page, who.email);
    // While the screen is open the account moves to the deletion wait (the answer is the same generic one as a wrong password).
    await db().user.update({ where: { id: who.userId }, data: { accountStatus: 'pending_deletion', pendingDeletionAt: new Date() } });
    await page.getByRole('button', { name: 'Activate account' }).click();
    await expect(page.getByRole('alert')).toContainText('The password may be wrong, or the account is scheduled for deletion.');
    await expect(page).toHaveURL(/\/account\/inactive$/);
    expect((await aRow(who.email)).accountStatus).toBe('pending_deletion');
  });

  test('a20: Delete: Cancel changes nothing; empty and wrong passwords are refused; the right one starts the 30-day wait and sends one email', async ({ page }) => {
    const who = await adult('a20');
    expect((await aDeactivateViaApi(who.token)).status).toBe(204);
    await aOpenInactive(page, who.email);

    await page.getByRole('button', { name: 'Delete account' }).click();
    await expect(page.getByRole('heading', { name: 'Delete your account?' })).toBeVisible();
    await expect(
      page.getByText(/Deleting starts a 30-day grace period\. After 30 days, your account and everything in it are permanently deleted/),
    ).toBeVisible();
    // Signing in is not promised before the request: this page cannot know yet whether it would cancel.
    await expect(page.getByText(/sign back in/i)).toHaveCount(0);
    // Cancel goes back to the two choices and nothing is written.
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByRole('heading', { name: 'Hello!' })).toBeVisible();
    expect((await aRow(who.email)).accountStatus).toBe('deactivated');

    await page.getByRole('button', { name: 'Delete account' }).click();
    await page.getByRole('button', { name: 'Delete account' }).last().click();
    await expect(page.getByRole('alert')).toHaveText('Enter your password to confirm.');
    await page.getByLabel('Enter your password to confirm').fill('not-my-password');
    await page.getByLabel('Enter your password to confirm').press('Enter');
    await expect(page.getByRole('alert')).toHaveText('That password is incorrect.');
    expect((await aRow(who.email)).accountStatus).toBe('deactivated');
    expect(emailsFor(who.email, 'account-deletion-requested')).toHaveLength(0);

    await aFailApiCall(page, '**/auth/delete-inactive-account', { status: 500 });
    await page.getByLabel('Enter your password to confirm').fill(USER_PASSWORD);
    await page.getByRole('button', { name: 'Delete account' }).last().click();
    await expect(page.getByRole('alert')).toHaveText("Couldn't process that request.");
    await page.unroute('**/auth/delete-inactive-account');
    expect((await aRow(who.email)).accountStatus).toBe('deactivated');

    await page.getByLabel('Enter your password to confirm').fill(USER_PASSWORD);
    await page.getByRole('button', { name: 'Delete account' }).last().click();
    await expect(
      page.getByText('Your request has been received. You have 30 days to sign back in and cancel before your account is permanently deleted. Taking you to the login page…'),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/login$/, { timeout: 15_000 });
    const row = await aRow(who.email);
    expect(row.accountStatus).toBe('pending_deletion');
    expect(row.pendingDeletionAt).not.toBeNull();
    const mail = await waitForEmail(who.email, 'account-deletion-requested');
    expect(mail.data).toMatchObject({ firstName: 'Quinn', graceDays: '30' });
    expect(emailsFor(who.email, 'account-deletion-requested')).toHaveLength(1);
  });

  test('a21: an account with two-factor: Activate and Delete both need a code; a wrong backup code changes nothing; a right one finishes', async ({ page }) => {
    // Activate.
    const a = await adult('a21a');
    const factorA = await aEnableTwoFactor(a);
    expect((await aDeactivateViaApi(a.token)).status).toBe(204);
    // The password alone is not enough: the API answers with a challenge and no session.
    const probe = await api('POST', '/auth/reactivate-account', { body: { email: a.email, password: USER_PASSWORD } });
    expect(probe.status).toBe(200);
    expect(probe.body.twoFactorRequired).toBe(true);
    expect(probe.body.accessToken).toBeUndefined();
    expect((await aRow(a.email)).accountStatus).toBe('deactivated');

    await aOpenInactive(page, a.email);
    await page.getByRole('button', { name: 'Activate account' }).click();
    await expect(page.getByRole('heading', { name: 'Enter the 6-digit code' })).toBeVisible();
    await page.getByRole('button', { name: 'Use a backup code instead' }).click();
    await page.getByLabel('Backup code').fill('WRONG-CODE1');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('alert')).toHaveText('That code didn’t work. Check your backup code and try again.');
    expect((await aRow(a.email)).accountStatus).toBe('deactivated');
    await page.getByLabel('Backup code').fill(factorA.backupCodes[0]);
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page).toHaveURL(/\/community$/, { timeout: 15_000 });
    expect((await aRow(a.email)).accountStatus).toBe('active');
  });

  test('a22: two-factor Delete: the password step asks for a code, the deletion starts only when the code is accepted', async ({ page }) => {
    const d = await adult('a22');
    const factor = await aEnableTwoFactor(d);
    expect((await aDeactivateViaApi(d.token)).status).toBe(204);
    await aOpenInactive(page, d.email);
    await page.getByRole('button', { name: 'Delete account' }).click();
    await page.getByLabel('Enter your password to confirm').fill(USER_PASSWORD);
    await page.getByRole('button', { name: 'Delete account' }).last().click();
    await expect(page.getByRole('heading', { name: 'Enter the 6-digit code' })).toBeVisible();
    // Nothing has started yet.
    expect((await aRow(d.email)).accountStatus).toBe('deactivated');
    expect(emailsFor(d.email, 'account-deletion-requested')).toHaveLength(0);
    await page.getByRole('button', { name: 'Use a backup code instead' }).click();
    await page.getByLabel('Backup code').fill(factor.backupCodes[1]);
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText(/Your request has been received\./)).toBeVisible();
    await expect(page).toHaveURL(/\/login$/, { timeout: 15_000 });
    expect((await aRow(d.email)).accountStatus).toBe('pending_deletion');
    await waitForEmail(d.email, 'account-deletion-requested');
  });
});

test.describe('91-a the older Manage Account panels in Edit Profile', () => {
  test('a23: Deactivate and Delete inside Edit Profile: a wrong password is refused in words, the right one deactivates', async ({ page }) => {
    const who = await adult('a23');
    await loginViaUi(page, who.email);
    await expect(page).toHaveURL(/\/community$/);
    await page.goto('/profile');
    await page.getByRole('button', { name: 'Edit Profile' }).click();
    await expect(page.getByRole('heading', { name: 'Manage Account' })).toBeVisible();

    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await page.getByLabel('Password to confirm deletion').fill('not-my-password');
    await page.getByRole('button', { name: 'Confirm account deletion request' }).click();
    await expect(page.getByRole('alert').filter({ hasText: /password/i })).toBeVisible();
    expect((await aRow(who.email)).accountStatus).toBe('active');

    await page.getByRole('button', { name: 'Deactivate', exact: true }).click();
    await page.getByLabel('Password to confirm deactivation').fill(USER_PASSWORD);
    await page.getByRole('button', { name: 'Confirm deactivation' }).click();
    await expect(page.getByText("Your account has been deactivated. You'll need to reactivate it to log in again.")).toBeVisible();
    expect((await aRow(who.email)).accountStatus).toBe('deactivated');
  });

  test('a24: keyboard: Edit Profile takes focus in, Escape closes it with nothing changed, and focus goes back to the button that opened it', async ({ page }) => {
    const who = await adult('a24');
    await loginViaUi(page, who.email);
    await expect(page).toHaveURL(/\/community$/);
    await page.goto('/profile');
    const opener = page.getByRole('button', { name: 'Edit Profile' });
    await opener.focus();
    await page.keyboard.press('Enter');
    const modal = page.locator('.edit-profile-modal');
    await expect(modal).toBeVisible();
    // Focus moves inside the dialog.
    await expect.poll(async () => modal.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    // Escape closes it; the account is untouched; focus returns to the opener.
    await page.keyboard.press('Escape');
    await expect(modal).toHaveCount(0);
    await expect(opener).toBeFocused();
    expect((await aRow(who.email)).accountStatus).toBe('active');
  });
});

test.describe('91-a mobile (390px)', () => {
  test.use({ viewport: MOBILE });

  test('a25: deactivate, delete and Inactive Account fit the phone: no sideways scroll, nothing cut off, tap targets at least 44px', async ({ page }) => {
    const who = await adult('a25');
    await loginViaUi(page, who.email);
    await expect(page).toHaveURL(/\/community$/);

    await page.goto(DEACTIVATE);
    await expect(page.getByRole('heading', { name: 'Deactivate Account', level: 1 })).toBeVisible();
    await expect(page.locator('a.settings-backbar')).toBeVisible(); // the phone's "‹ Settings" back bar
    await expect(page.locator('a.settings-backbar')).toHaveAttribute('href', '/settings/menu');
    await expectNoSidewaysScroll(page);
    await expectTapTargets(page.getByRole('button', { name: 'Continue' }));
    await expectTapTargets(page.getByRole('link', { name: /Back to settings/ }));
    await page.getByRole('button', { name: 'Continue' }).click();
    await expectNoSidewaysScroll(page);
    await expectInsideViewport(page, page.locator('.acct-flow input, .acct-flow button, .acct-flow a'));
    await expectTapTargets(page.getByLabel('Password'));
    await expectTapTargets(page.getByRole('button', { name: 'Deactivate account' }));
    await expectTapTargets(page.getByRole('link', { name: 'Cancel' }));
    await page.getByRole('button', { name: 'Deactivate account' }).click(); // the empty-password message must fit too
    await expect(page.getByRole('alert')).toBeVisible();
    await expectNoSidewaysScroll(page);

    await page.goto(DELETE);
    await expect(page.getByRole('heading', { name: 'Delete your account?' })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectInsideViewport(page, page.locator('.acct-flow input, .acct-flow button, .acct-flow a'));
    await expectTapTargets(page.getByLabel('Enter your password to confirm'));
    await expectTapTargets(page.getByRole('button', { name: 'Delete account' }));
    await expectTapTargets(page.getByRole('link', { name: 'Cancel' }));

    // The Inactive Account screen, both steps.
    const other = await adult('a25i');
    expect((await aDeactivateViaApi(other.token)).status).toBe(204);
    await page.context().clearCookies();
    await page.goto('/login');
    await aOpenInactive(page, other.email);
    await expectNoSidewaysScroll(page);
    await expectInsideViewport(page, page.locator('.acct-interstitial button'));
    await expectTapTargets(page.getByRole('button', { name: 'Activate account' }));
    await expectTapTargets(page.getByRole('button', { name: 'Delete account' }));
    await page.getByRole('button', { name: 'Delete account' }).click();
    await expectNoSidewaysScroll(page);
    await expectInsideViewport(page, page.locator('.acct-interstitial input, .acct-interstitial button'));
    await expectTapTargets(page.getByLabel('Enter your password to confirm'));
    await expectTapTargets(page.getByRole('button', { name: 'Cancel' }));
  });

  test('a26: the success messages fit the phone too', async ({ page }) => {
    const who = await adult('a26');
    await loginViaUi(page, who.email);
    await expect(page).toHaveURL(/\/community$/);
    await page.goto(DEACTIVATE);
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByLabel('Password').fill(USER_PASSWORD);
    await page.getByRole('button', { name: 'Deactivate account' }).click();
    await expect(page.getByText(/Your account has been deactivated\./)).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectInsideViewport(page, page.locator('.acct-success'));
  });
});

// The sign-in limits reach the Inactive Account screen: Activate and Delete spend the same failed-attempt budget as
// signing in (W1-D). The harness raises every limit out of the way, so this block restarts the API with the failed-attempt
// number at 3 and puts the usual stack back afterwards.
test.describe('91-a Inactive Account under the sign-in limits', () => {
  test.describe.configure({ mode: 'serial' });
  test.beforeAll(async () => {
    test.setTimeout(240_000); // a restart waits for the API's health check
    await restartApiWithEnv({ AUTH_LOGIN_FAILED_ATTEMPTS_MAX: '3' });
  });
  test.afterAll(async () => {
    test.setTimeout(240_000);
    await restoreApi();
  });

  test('a27: wrong passwords on Delete use up the budget; then even the right password is refused for Delete and Activate, and the owner gets one recovery email', async ({ page }) => {
    const who = await adult('a27');
    expect((await aDeactivateViaApi(who.token)).status).toBe(204);
    await aOpenInactive(page, who.email);
    await page.getByRole('button', { name: 'Delete account' }).click();
    const field = page.getByLabel('Enter your password to confirm');
    for (let i = 0; i < 2; i += 1) {
      await field.fill(`wrong-guess-${i}`);
      await field.press('Enter');
      await expect(page.getByRole('alert')).toHaveText('That password is incorrect.');
    }
    await field.fill('wrong-guess-3');
    await field.press('Enter');
    await expect(page.getByRole('alert')).toBeVisible();

    // The pair is locked: the right password is refused with the page's plain failure words, and nothing is written.
    await field.fill(USER_PASSWORD);
    await field.press('Enter');
    await expect(page.getByRole('alert')).toHaveText("Couldn't process that request.");
    expect((await aRow(who.email)).accountStatus).toBe('deactivated');
    expect(emailsFor(who.email, 'account-deletion-requested')).toHaveLength(0);

    // The same budget stops Activate; the sign-in form is refused as well.
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('button', { name: 'Activate account' }).click();
    await expect(page.getByRole('alert')).toHaveText("Couldn't reactivate your account. Please try again shortly.");
    expect((await aRow(who.email)).accountStatus).toBe('deactivated');
    expect((await userLogin(who.email)).status).toBe(429);

    // One lockout email, to the owner, with a set-a-new-password link.
    const mail = await waitForEmail(who.email, 'login-lockout-notice');
    expect(mail.data.link).toContain('/reset-password?token=');
    await aQuietWindow();
    expect(emailsFor(who.email, 'login-lockout-notice')).toHaveLength(1);
  });
});

// ============================================================================================================
// Pre-launch fixes: signing out from Create Profile, and the note on the sign-in page after a delete request.
test.describe('91-a signing out and the deletion note', () => {
  const SHORT_NOTE = 'Your account is scheduled for deletion in 30 days.';
  const NOTE = `${SHORT_NOTE} Sign in before then to cancel it.`;
  const signInNote = (page: Page) => page.locator('.sn-login__notice');

  /** The delete steps of the Inactive Account page, for an account that has been deactivated. */
  async function deleteFromInactivePage(page: Page, email: string) {
    await aOpenInactive(page, email);
    await page.getByRole('button', { name: 'Delete account' }).click();
    await page.getByLabel('Enter your password to confirm').fill(USER_PASSWORD);
    await page.getByRole('button', { name: 'Delete account' }).click();
  }

  test('a28: /create-profile has a "Sign out" button that signs out this device only (390px)', async ({ page, browser }) => {
    await page.setViewportSize(MOBILE);
    const who = await registerViaApi({ age: 30, label: 'a28' });
    await loginViaUi(page, who.email);
    await expect(page).toHaveURL(/\/create-profile$/);
    const otherContext = await browser.newContext();
    const other = await otherContext.newPage();
    await loginViaUi(other, who.email);
    await expect(other).toHaveURL(/\/create-profile$/);

    const signOut = page.getByRole('button', { name: 'Sign out' });
    await expectTapTargets(signOut, 44);
    await expectNoSidewaysScroll(page);
    await signOut.click();
    await expect(page).toHaveURL(/\/$/);
    expect(await heldAccessToken(page)).toBeNull();
    // Signed out for good on this device: a reload of the page asks for a sign-in.
    await page.goto('/create-profile');
    await expect(page).toHaveURL(/\/login$/);
    // The other device is still signed in after a reload.
    await other.reload();
    await expect(other.getByRole('button', { name: 'Sign out' })).toBeVisible();
    await expect(other).toHaveURL(/\/create-profile$/);
    await otherContext.close();
  });

  test('a29: after a delete request the sign-in page says when the account goes and how to stop it; signing in cancels it', async ({ page }) => {
    const who = await adult('a29');
    await loginViaUi(page, who.email);
    await expect(page).toHaveURL(/\/community$/);
    await page.goto(DELETE);
    await page.getByLabel('Enter your password to confirm').fill(USER_PASSWORD);
    await page.getByRole('button', { name: 'Delete account' }).click();
    await expect(page).toHaveURL(/\/login$/, { timeout: 15_000 });
    await expect(signInNote(page)).toHaveText(NOTE);
    expect((await aRow(who.email)).accountStatus).toBe('pending_deletion');
    expect((await waitForEmail(who.email, 'account-deletion-requested')).data.cancelBySignIn).toBe('yes');

    await loginViaUi(page, who.email);
    await expect(page).toHaveURL(/\/community$/);
    expect((await aRow(who.email)).accountStatus).toBe('active');
  });

  test('a30: a child still waiting for a guardian cannot cancel by signing in: the note and the email do not say they can', async ({ page }) => {
    const kid = await aRestrictedMinor('a30', 14);
    await loginViaUi(page, kid.email);
    await expect(page).toHaveURL(/\/guardian-consent$/);
    await page.goto(DELETE);
    await expect(page.getByText('you can only cancel by signing back in if they approve it')).toBeVisible();
    await expect(page.getByText('Sign back in within 30 days to cancel')).toHaveCount(0);
    await page.getByLabel('Enter your password to confirm').fill(USER_PASSWORD);
    await page.getByRole('button', { name: 'Delete account' }).click();
    await expect(page).toHaveURL(/\/login$/, { timeout: 15_000 });
    await expect(signInNote(page)).toHaveText(SHORT_NOTE);
    expect((await waitForEmail(kid.email, 'account-deletion-requested')).data.cancelBySignIn).toBe('no');
  });

  test('a31: an adult who deletes from the Inactive Account page is told to sign in to cancel, there and on the sign-in page; it works', async ({ page }) => {
    const who = await adult('a31');
    expect((await aDeactivateViaApi(who.token)).status).toBe(204);

    await deleteFromInactivePage(page, who.email);
    await expect(page.getByRole('status')).toContainText('You have 30 days to sign back in and cancel');
    await expect(page).toHaveURL(/\/login$/, { timeout: 15_000 });
    await expect(signInNote(page)).toHaveText(NOTE);
    expect((await waitForEmail(who.email, 'account-deletion-requested')).data.cancelBySignIn).toBe('yes');

    await loginViaUi(page, who.email);
    await expect(page).toHaveURL(/\/community$/);
    expect((await aRow(who.email)).accountStatus).toBe('active');
  });

  test('a32: a child awaiting a guardian who deletes from the Inactive Account page is told only when the account goes', async ({ page }) => {
    const kid = await aRestrictedMinor('a32', 14);
    expect((await aDeactivateViaApi(kid.accessToken)).status).toBe(204);

    await deleteFromInactivePage(page, kid.email);
    await expect(page.getByRole('status')).toHaveText(SHORT_NOTE);
    await expect(page).toHaveURL(/\/login$/, { timeout: 15_000 });
    await expect(signInNote(page)).toHaveText(SHORT_NOTE);
    expect((await waitForEmail(kid.email, 'account-deletion-requested')).data.cancelBySignIn).toBe('no');
    expect((await aRow(kid.email)).accountStatus).toBe('pending_deletion');
    expect((await userLogin(kid.email)).status).toBe(401);
  });
});
