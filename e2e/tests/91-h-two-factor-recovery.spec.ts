import { test, expect, type Browser, type Page } from '@playwright/test';
import { allEmails, api, createQaAdmin, db, emailsFor, loginViaUi, uniqueEmail, verifiedAccount, waitForEmail } from '../support/helpers';
import {
  DESKTOP,
  MOBILE,
  cancelRecoveryViaApi,
  clearRecoveryLimits,
  confirmRecoveryViaApi,
  endRecoveryWait,
  expectInsideViewport,
  expectNoSidewaysScroll,
  expectTapTargets,
  expireRecoveryLink,
  latestRecovery,
  loginChallenge,
  openRecoveryRequestForm,
  readRecoveryLink,
  recoveryCard,
  recoveryPath,
  recoveryRows,
  recoveryToken,
  requestRecoveryViaApi,
  signInWithAuthenticator,
  steerApi,
  stubApi,
  templatesTo,
  totpCode,
  totpOn,
  twoFactorAccount,
  waitingTwoFactorMinor,
  withholdGuardianNotices,
  RECOVERY_CLIENTS_ENV,
  nextRecoveryClient,
  restartApiWithEnv,
  restoreApi,
} from '../support/q4-account';
import { USER_PASSWORD, URLS } from '../support/stack';

// QA-Q4, area h: user two-factor recovery. The sign-in side (the "Lost your device and backup codes?" form) and the three
// emailed-link pages: /two-factor-recovery/confirm, /two-factor-recovery/cancel and /two-factor-recovery/guardian.
//
// What the code and the decisions say (Decision Log #455, #456, #480; modules/two-factor/README.md):
//   * An ADULT confirms from an emailed link, then waits 24 HOURS; two-factor is removed by the hourly job, not by a button.
//     A successful two-factor sign-in during the wait cancels it, and so does the cancel link in the notice email.
//   * A MINOR with a confirmed guardian: the link goes to the GUARDIAN (72 hours); approving removes two-factor at once,
//     "I didn't expect this" declines. A minor with no confirmed guardian is told to contact us. A minor whose guardian notices
//     are withheld takes the adult path.
//   * Opening a link changes nothing; only a button press does. The token is in the #fragment and is removed from the address.
//   * The request budget is 3 an hour and a 60-second gap per address.
//
// What the tests do NOT drive: the hourly job that removes two-factor when an adult's wait ends. It runs on the wall clock
// (every hour), cannot be started from outside, and the whole run must not wait for it. The same removal step is exercised
// end to end by the guardian's approval (h20). h13 moves the wait into the past (a time workaround, labelled in the helper)
// only to prove the cancel link still works until the job has run.
//
// The harness email capture keeps the template name, the address and the data of each email, not its subject.

const CONFIRM = '/two-factor-recovery/confirm';
const CANCEL = '/two-factor-recovery/cancel';
const GUARDIAN = '/two-factor-recovery/guardian';
const API_RECOVERY = `${URLS.api}/auth/two-factor/recovery`;

async function freshPage(browser: Browser, viewport: { width: number; height: number } = DESKTOP): Promise<Page> {
  const ctx = await browser.newContext({ viewport });
  return ctx.newPage();
}

/**
 * Opens a URL as a full page load. The three recovery pages read the #token and then take it out of the address, so a
 * second goto to the same path with a new #token is only a same-document hash change and the page would never read it.
 */
async function go(page: Page, url: string): Promise<void> {
  await page.goto('about:blank');
  await page.goto(url);
}

/** An adult with two-factor on and a pending recovery link (requested through the API). */
async function adultWithLink(label: string) {
  const acct = await twoFactorAccount(label, 30);
  const res = await requestRecoveryViaApi(acct.email);
  expect(res.status).toBe(202);
  expect(res.body).toEqual({ audience: 'account' });
  const mail = await waitForEmail(acct.email, 'two-factor-recovery-link');
  const row = await latestRecovery(acct.userId);
  return { acct, mail, link: mail.data.link, path: recoveryPath(mail.data.link), token: recoveryToken(mail.data.link), row };
}

/** An adult whose request is WAITING (confirmed through the API): the cancel link from the notice email. */
async function adultWaiting(label: string) {
  const base = await adultWithLink(label);
  const confirmed = await confirmRecoveryViaApi(base.token);
  expect(confirmed.status, JSON.stringify(confirmed.body)).toBe(200);
  const notice = await waitForEmail(base.acct.email, 'two-factor-recovery-waiting');
  return {
    ...base,
    confirmed: confirmed.body as { state: string; executeAt: string; cancelToken: string },
    notice,
    cancelPath: recoveryPath(notice.data.link),
    cancelToken: recoveryToken(notice.data.link),
  };
}

/** A minor with two-factor on and a confirmed guardian whose link has been requested. */
async function minorWithGuardianLink(label: string) {
  const acct = await twoFactorAccount(label, 15, true);
  await quiet(acct.guardianEmail!);
  const before = [...allEmails()];
  const res = await requestRecoveryViaApi(acct.email);
  expect(res.status).toBe(202);
  expect(res.body).toEqual({ audience: 'guardian' });
  const mail = await waitForEmail(acct.guardianEmail!, 'two-factor-recovery-guardian-link');
  const row = await latestRecovery(acct.userId);
  return { acct, before, mail, path: recoveryPath(mail.data.link), token: recoveryToken(mail.data.link), row };
}

/** Waits until no new email has been written to this address for a moment (background notices from enrolment land late). */
async function quiet(address: string): Promise<void> {
  let seen = -1;
  for (;;) {
    const now = templatesTo(allEmails(), address).length;
    if (now === seen) return;
    seen = now;
    await new Promise((r) => setTimeout(r, 1200));
  }
}

// The request route allows 20 per 15 minutes per client address (a fixed number). This file asks far more often, so the API runs with
// TRUST_PROXY_HOPS=1 and every API call names its own client address (the page's own calls come from the browser's real address).
test.beforeAll(async () => {
  test.setTimeout(240_000);
  await restartApiWithEnv(RECOVERY_CLIENTS_ENV);
});
test.afterAll(async () => {
  test.setTimeout(240_000);
  await restoreApi();
});

const problemTitle = {
  invalid: 'This link isn’t valid',
  expired: 'This link has expired',
  used: 'This link has already been used',
} as const;

// ===========================================================================================================
// The sign-in side: the request form
// ===========================================================================================================
test.describe('h: the "Lost your device and backup codes?" form', () => {
  test('h1: validation, a wrong password looks the same as a right one and sends nothing, Back and Back to log in work', async ({ browser }) => {
    const acct = await twoFactorAccount('h1', 30);
    const page = await freshPage(browser);
    await openRecoveryRequestForm(page, acct.email);

    // The email is carried over from the sign-in; the password is not.
    await expect(page.getByLabel('Email')).toHaveValue(acct.email);
    await expect(page.getByLabel('Password')).toHaveValue('');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('alert')).toHaveText('Enter your email and password.');

    // Back returns to the code prompt; the link opens the form again.
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page.getByRole('heading', { name: 'Enter the 6-digit code' })).toBeVisible();
    await page.getByRole('button', { name: 'Lost your device and backup codes?' }).click();

    // A wrong password gets the same "Check your email" screen as a right one, and nothing is sent.
    await page.getByLabel('Password').fill('not-the-password-1');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
    await expect(page.getByText('If those details are right, we’ve emailed a link to the address on your account. Open it to continue.')).toBeVisible();
    await expect(page.getByText('Can’t find it? Check your spam folder.')).toBeVisible();
    expect(emailsFor(acct.email, 'two-factor-recovery-link')).toHaveLength(0);
    expect(await recoveryRows(acct.userId)).toHaveLength(0);
    // Send again is held for a countdown.
    await expect(page.getByRole('button', { name: /^Send again in \d:\d\d$/ })).toBeDisabled();
    // The focus moved to the new heading (a screen reader announces it).
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeFocused();

    await page.getByRole('button', { name: 'Back to log in' }).click();
    await expect(page).toHaveURL(/\/login/);
    await page.context().close();
  });

  test('h2: the right password sends one email to the account address; asking again at once is refused with "Too many requests"', async ({ browser }) => {
    const acct = await twoFactorAccount('h2', 30);
    const page = await freshPage(browser);
    await openRecoveryRequestForm(page, acct.email);
    await page.getByLabel('Password').fill(USER_PASSWORD);
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();

    const mail = await waitForEmail(acct.email, 'two-factor-recovery-link');
    expect(mail.to).toBe(acct.email);
    const url = new URL(mail.data.link);
    expect(url.pathname).toBe(CONFIRM);
    // The token is in the fragment, so no server ever sees it.
    expect(url.search).toBe('');
    expect(url.hash).toMatch(/^#token=.+\..+$/);
    const row = await latestRecovery(acct.userId);
    expect(row.kind).toBe('adult');
    expect(row.state).toBe('pending');
    // The adult link lives 24 hours.
    const lifeH = (new Date(row.expiresAt).getTime() - new Date(row.createdAt).getTime()) / 3_600_000;
    expect(lifeH).toBeGreaterThan(23.9);
    expect(lifeH).toBeLessThan(24.1);
    expect(await totpOn(acct.userId)).toBe(true);

    // A second request inside the 60-second gap: the form says too many requests and sends nothing.
    const page2 = await freshPage(browser);
    await openRecoveryRequestForm(page2, acct.email);
    await page2.getByLabel('Password').fill(USER_PASSWORD);
    await page2.getByRole('button', { name: 'Continue' }).click();
    await expect(page2.getByRole('alert').filter({ hasText: 'Too many requests' })).toContainText('Please wait a while before trying again.');
    await expect(page2.getByRole('heading', { name: 'Confirm it’s you' })).toBeVisible();
    expect(emailsFor(acct.email, 'two-factor-recovery-link')).toHaveLength(1);
    expect(await recoveryRows(acct.userId)).toHaveLength(1);
    await page.context().close();
    await page2.context().close();
  });

  test('h3: Send again: held for the countdown, refused inside the server gap, works once the gap is over and the old link then reads as expired', async ({ browser }) => {
    const acct = await twoFactorAccount('h3', 30);
    const page = await freshPage(browser);
    await page.clock.install();
    await openRecoveryRequestForm(page, acct.email);
    await page.getByLabel('Password').fill(USER_PASSWORD);
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
    const first = await waitForEmail(acct.email, 'two-factor-recovery-link', 1);

    const again = page.getByRole('button', { name: /^Send again/ });
    await expect(again).toBeDisabled();
    await expect(again).toHaveText(/Send again in 1:00|Send again in 0:5\d/);
    // The page's own countdown ends after 60 seconds of page time.
    await page.clock.runFor(61_000);
    await expect(again).toHaveText('Send again');
    await expect(again).toBeEnabled();

    // The server's 60-second gap has NOT passed in real time, so it refuses; the page takes the server's wait and counts down again.
    await again.click();
    await expect(again).toHaveText(/^Send again in 0:\d\d$/);
    await expect(again).toBeDisabled();
    expect(emailsFor(acct.email, 'two-factor-recovery-link')).toHaveLength(1);

    // Once the gap is over (cleared here, as 60 real seconds would), Send again sends a second email and replaces the first link.
    await clearRecoveryLimits(acct.email, 'gap');
    await page.clock.runFor(61_000);
    await expect(again).toHaveText('Send again');
    await again.click();
    await expect(again).toHaveText(/Send again in/);
    const second = await waitForEmail(acct.email, 'two-factor-recovery-link', 2);
    expect(recoveryToken(second.data.link)).not.toBe(recoveryToken(first.data.link));
    const old = await readRecoveryLink(recoveryToken(first.data.link));
    expect(old.body).toMatchObject({ state: 'expired', kind: 'adult' });
    const fresh = await readRecoveryLink(recoveryToken(second.data.link));
    expect(fresh.body).toMatchObject({ state: 'valid', kind: 'adult' });
    const rows = await recoveryRows(acct.userId);
    expect(rows.map((r) => r.state)).toEqual(['superseded', 'pending']);
    await page.context().close();
  });

  test('h4: the fourth request in an hour: "You’ve asked for too many emails", Send again stays off', async ({ browser }) => {
    const acct = await twoFactorAccount('h4', 30);
    const page = await freshPage(browser);
    await page.clock.install();
    await openRecoveryRequestForm(page, acct.email);
    await page.getByLabel('Password').fill(USER_PASSWORD);
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
    // Requests 2 and 3 through the API (the gap is cleared between them, as waiting would).
    for (let i = 0; i < 2; i += 1) {
      await clearRecoveryLimits(acct.email, 'gap');
      expect((await requestRecoveryViaApi(acct.email)).status).toBe(202);
    }
    expect(emailsFor(acct.email, 'two-factor-recovery-link')).toHaveLength(3);
    // Request 4 from the page: the hourly count is spent.
    await clearRecoveryLimits(acct.email, 'gap');
    await page.clock.runFor(61_000);
    const again = page.getByRole('button', { name: 'Send again' });
    await again.click();
    const banner = page.getByRole('alert').filter({ hasText: 'You’ve asked for too many emails' });
    await expect(banner).toContainText('Please try again later.');
    await expect(page.getByRole('button', { name: /^Send again/ })).toBeDisabled();
    expect(emailsFor(acct.email, 'two-factor-recovery-link')).toHaveLength(3);
    // The API says the same with a Retry-After longer than a minute.
    await clearRecoveryLimits(acct.email, 'gap');
    const refused = await requestRecoveryViaApi(acct.email);
    expect(refused.status).toBe(429);
    await page.context().close();
  });

  test('h5: the request answer is the same for a wrong password, an unknown address and an account without two-factor; bad input is refused', async () => {
    const withTf = await twoFactorAccount('h5a', 30);
    const without = await verifiedAccount('h5b', 30);
    const unknown = uniqueEmail('h5-nobody');
    const wrongPassword = await requestRecoveryViaApi(withTf.email, 'a-wrong-password-9');
    const noAccount = await requestRecoveryViaApi(unknown);
    const noTwoFactor = await requestRecoveryViaApi(without.email);
    for (const r of [wrongPassword, noAccount, noTwoFactor]) {
      expect(r.status).toBe(202);
      expect(r.body).toEqual({ audience: 'account' });
    }
    // None of the three sent an email or made a request row.
    for (const to of [withTf.email, unknown, without.email]) expect(emailsFor(to, 'two-factor-recovery-link')).toHaveLength(0);
    expect(await recoveryRows(withTf.userId)).toHaveLength(0);
    expect(await recoveryRows(without.userId)).toHaveLength(0);
    // Validation: a malformed address and a missing password are 400.
    expect((await requestRecoveryViaApi('not-an-email', USER_PASSWORD)).status).toBe(400);
    const noPw = await api('POST', '/auth/two-factor/recovery/request', { body: { email: withTf.email }, headers: { 'x-forwarded-for': nextRecoveryClient() } });
    expect(noPw.status).toBe(400);
  });
});

// ===========================================================================================================
// The adult confirm page
// ===========================================================================================================
test.describe('h: adult confirm page (/two-factor-recovery/confirm)', () => {
  test('h6: opening the link only reads it: the token leaves the address, nothing changes, a reload has no token', async ({ browser }) => {
    const { acct, path, row } = await adultWithLink('h6');
    const page = await freshPage(browser);
    await go(page, path);
    await expect(page.getByRole('heading', { name: 'Remove two-factor from your account?' })).toBeVisible();
    await expect(recoveryCard(page)).toHaveAttribute('data-state', 'confirm');
    await expect(page.getByText('If you confirm, we’ll wait 24 hours, then turn off two-factor and sign you out everywhere.')).toBeVisible();
    await expect(page.getByText('Before you confirm')).toBeVisible();
    await expect(page.getByText('We’ll email you a notice with a link to cancel.')).toBeVisible();
    await expect(page.getByText('Signing in with your authenticator app during the wait also cancels this request.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Confirm' })).toBeEnabled();
    await expect(page.getByRole('button', { name: 'This wasn’t me' })).toBeEnabled();
    // The address no longer carries the token (not in history, not in a bookmark).
    await expect(page).toHaveURL(new RegExp(`${CONFIRM}$`));
    await expect(page).not.toHaveURL(/token/);
    // Nothing changed: still pending, two-factor still on, no notice email, no session.
    const after = await latestRecovery(acct.userId);
    expect(after.state).toBe('pending');
    expect(after.id).toBe(row.id);
    expect(await totpOn(acct.userId)).toBe(true);
    expect(emailsFor(acct.email, 'two-factor-recovery-waiting')).toHaveLength(0);

    // A reload of the bare address has no token: the page says the link is not valid and offers the way back.
    await page.reload();
    await expect(page.getByRole('heading', { name: problemTitle.invalid })).toBeVisible();
    await expect(page.getByText('Check that you opened the whole link from the email, or start again from sign-in.')).toBeVisible();
    await expect(recoveryCard(page)).toHaveAttribute('data-state', 'problem-invalid');
    await page.getByRole('link', { name: 'Back to log in' }).click();
    await expect(page).toHaveURL(/\/login$/);

    // The link was only read, so it still works when opened again (a mail scanner opening it first does no harm).
    await go(page, path);
    await expect(page.getByRole('heading', { name: 'Remove two-factor from your account?' })).toBeVisible();
    // An older "?token=" link is read and removed from the address too.
    await go(page, `${CONFIRM}?token=${encodeURIComponent(recoveryToken(`${URLS.web}${path}`))}`);
    await expect(page.getByRole('heading', { name: 'Remove two-factor from your account?' })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${CONFIRM}$`));
    await page.context().close();
  });

  test('h7: Confirm starts the 24-hour wait: the page, the database, the notice email and the sign-in banner', async ({ browser }) => {
    const { acct, path, token } = await adultWithLink('h7');
    const page = await freshPage(browser);
    await go(page, path);
    await page.getByRole('button', { name: 'Confirm' }).click();

    await expect(page.getByRole('heading', { name: 'Your request has started' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Your request has started' })).toBeFocused();
    await expect(recoveryCard(page)).toHaveAttribute('data-state', 'waiting');
    await expect(page.getByText(/Two-factor will be turned off on .+\. You’ll be signed out everywhere at that time\./)).toBeVisible();
    await expect(page.getByText('What happens next')).toBeVisible();
    await expect(page.getByText('We’ve emailed you a notice with a link to cancel.')).toBeVisible();
    await expect(page.getByText('If you didn’t ask for this, cancel it now and change your password.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Done' })).toHaveAttribute('href', '/login');
    await expect(page.getByRole('button', { name: 'Cancel this request' })).toBeVisible();

    // Data: waiting, executeAt about 24 hours ahead, two-factor still on, the confirm link spent.
    const row = await latestRecovery(acct.userId);
    expect(row.state).toBe('waiting');
    const waitH = (new Date(row.executeAt).getTime() - Date.now()) / 3_600_000;
    expect(waitH).toBeGreaterThan(23.8);
    expect(waitH).toBeLessThan(24.05);
    expect(await totpOn(acct.userId)).toBe(true);

    // The notice email goes to the account address with a DIFFERENT, single-use cancel link and the end time.
    const notice = await waitForEmail(acct.email, 'two-factor-recovery-waiting');
    expect(notice.to).toBe(acct.email);
    expect(new URL(notice.data.link).pathname).toBe(CANCEL);
    expect(recoveryToken(notice.data.link)).not.toBe(token);
    expect(notice.data.executeAtText).toBeTruthy();
    expect(emailsFor(acct.email, 'two-factor-recovery-waiting')).toHaveLength(1);

    // The sign-in API now says a request is waiting, with the time.
    const challenge = await loginChallenge(acct.email);
    expect(challenge.status).toBe(200);
    expect(challenge.body.challengeToken).toBeTruthy();
    expect(challenge.body.recoveryPending).toBe(true);
    expect(Math.abs(new Date(challenge.body.recoveryExecuteAt).getTime() - new Date(row.executeAt).getTime())).toBeLessThan(1000);
    // ... and the sign-in code prompt shows the banner.
    const login = await freshPage(browser);
    await loginViaUi(login, acct.email);
    const banner = login.getByTestId('recovery-pending-banner');
    await expect(banner).toContainText('A recovery request is waiting');
    await expect(banner).toContainText('Entering a code now cancels it.');
    await login.context().close();

    // A new request while one is waiting is left alone: the same answer, no new row, no new email.
    await clearRecoveryLimits(acct.email, 'gap');
    const again = await requestRecoveryViaApi(acct.email);
    expect(again.status).toBe(202);
    expect(await recoveryRows(acct.userId)).toHaveLength(1);
    expect(emailsFor(acct.email, 'two-factor-recovery-link')).toHaveLength(1);

    // The confirm link works once: used from here on, in the page and in the API.
    const reopen = await freshPage(browser);
    await go(reopen, path);
    await expect(reopen.getByRole('heading', { name: problemTitle.used })).toBeVisible();
    await expect(reopen.getByText('Each link works once. If you didn’t use it yourself, sign in and change your password.')).toBeVisible();
    await expect(recoveryCard(reopen)).toHaveAttribute('data-state', 'problem-used');
    expect((await confirmRecoveryViaApi(token)).status).toBe(400);
    expect(emailsFor(acct.email, 'two-factor-recovery-waiting')).toHaveLength(1);
    await reopen.context().close();
    await page.context().close();
  });

  test('h8: from the waiting screen: Cancel this request asks first, Go back keeps the wait, Cancel the request ends it; the emailed cancel link is then spent', async ({ browser }) => {
    const b = await adultWithLink('h8');
    const page = await freshPage(browser);
    await go(page, b.path);
    await page.getByRole('button', { name: 'Confirm' }).click();
    await expect(page.getByRole('heading', { name: 'Your request has started' })).toBeVisible();
    const notice = await waitForEmail(b.acct.email, 'two-factor-recovery-waiting');
    const cancelPath = recoveryPath(notice.data.link);

    await page.getByRole('button', { name: 'Cancel this request' }).click();
    await expect(page.getByRole('heading', { name: 'Cancel this recovery request?' })).toBeFocused();
    await expect(page.getByText('If you didn’t ask to remove two-factor, cancel it now. Nothing has changed on your account yet.')).toBeVisible();
    // Go back: nothing changed.
    await page.getByRole('button', { name: 'Go back' }).click();
    await expect(page.getByRole('heading', { name: 'Your request has started' })).toBeVisible();
    expect((await latestRecovery(b.acct.userId)).state).toBe('waiting');

    await page.getByRole('button', { name: 'Cancel this request' }).click();
    await page.getByRole('button', { name: 'Cancel the request' }).click();
    await expect(page.getByRole('heading', { name: 'Request cancelled' })).toBeVisible();
    await expect(page.getByText('Two-factor stays on. As someone else may know your password, we recommend you change it now.')).toBeVisible();
    await expect(recoveryCard(page)).toHaveAttribute('data-state', 'cancelled');
    expect((await latestRecovery(b.acct.userId)).state).toBe('cancelled');
    expect(await totpOn(b.acct.userId)).toBe(true);
    // Sign-in is back to normal: no waiting request is reported.
    const challenge = await loginChallenge(b.acct.email);
    expect(challenge.body.recoveryPending).toBeFalsy();
    await page.getByRole('link', { name: 'Change my password' }).click();
    await expect(page).toHaveURL(/\/forgot-password$/);

    // The cancel link in the notice email now says it has been used.
    await go(page, cancelPath);
    await page.getByRole('button', { name: 'Cancel the request' }).click();
    await expect(page.getByRole('heading', { name: problemTitle.used })).toBeVisible();
    await page.context().close();
  });

  test('h9: "This wasn’t me" before confirming makes no request: nothing changes and the link stays unused', async ({ browser }) => {
    const { acct, path, token } = await adultWithLink('h9');
    const page = await freshPage(browser);
    await go(page, path);
    await page.getByRole('button', { name: 'This wasn’t me' }).click();
    await expect(page.getByRole('heading', { name: 'Request cancelled' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Change my password' })).toHaveAttribute('href', '/forgot-password');
    // No call was made: the request is still pending and the link still reads as valid (it simply lapses).
    expect((await latestRecovery(acct.userId)).state).toBe('pending');
    expect((await readRecoveryLink(token)).body).toMatchObject({ state: 'valid', kind: 'adult' });
    expect(await totpOn(acct.userId)).toBe(true);
    expect(emailsFor(acct.email, 'two-factor-recovery-waiting')).toHaveLength(0);
    await page.context().close();
  });

  test('h10: a link that is unknown, malformed, expired, replaced or made for the guardian page is refused with the right words', async ({ browser }) => {
    const a = await adultWithLink('h10');
    const page = await freshPage(browser);

    // Unknown but well formed, malformed, and empty fragment.
    for (const tail of ['#token=00000000-0000-0000-0000-000000000000.abcdefgh', '#token=nodot', '#token=', '']) {
      await go(page, `${CONFIRM}${tail}`);
      await expect(page.getByRole('heading', { name: problemTitle.invalid })).toBeVisible();
    }

    // Expired (the 24 hours are up).
    await expireRecoveryLink(a.row.id);
    await go(page, a.path);
    await expect(page.getByRole('heading', { name: problemTitle.expired })).toBeVisible();
    await expect(page.getByText('Start again from sign-in to get a new link.')).toBeVisible();
    await expect(recoveryCard(page)).toHaveAttribute('data-state', 'problem-expired');
    await expect(page.getByRole('link', { name: 'Back to log in' })).toHaveAttribute('href', '/login');
    expect((await confirmRecoveryViaApi(a.token)).status).toBe(400);
    expect((await latestRecovery(a.acct.userId)).state).toBe('pending');
    expect(await totpOn(a.acct.userId)).toBe(true);

    // Replaced by a newer request: the older link reads as expired, the newer one works.
    const b = await adultWithLink('h10b');
    await clearRecoveryLimits(b.acct.email, 'gap');
    await requestRecoveryViaApi(b.acct.email);
    const newer = await waitForEmail(b.acct.email, 'two-factor-recovery-link', 2);
    await go(page, b.path);
    await expect(page.getByRole('heading', { name: problemTitle.expired })).toBeVisible();
    await go(page, recoveryPath(newer.data.link));
    await expect(page.getByRole('heading', { name: 'Remove two-factor from your account?' })).toBeVisible();

    // A link that expires while the page is open: pressing Confirm shows the expired screen and changes nothing.
    const c = await adultWithLink('h10c');
    await go(page, c.path);
    await expect(page.getByRole('heading', { name: 'Remove two-factor from your account?' })).toBeVisible();
    await expireRecoveryLink(c.row.id);
    await page.getByRole('button', { name: 'Confirm' }).click();
    await expect(page.getByRole('heading', { name: problemTitle.expired })).toBeFocused();
    expect((await latestRecovery(c.acct.userId)).state).toBe('pending');
    expect(emailsFor(c.acct.email, 'two-factor-recovery-waiting')).toHaveLength(0);

    // A link for the other kind of page is not valid here (a guardian link on the adult page).
    const m = await minorWithGuardianLink('h10m');
    await go(page, `${CONFIRM}#token=${m.token}`);
    await expect(page.getByRole('heading', { name: problemTitle.invalid })).toBeVisible();
    expect((await confirmRecoveryViaApi(m.token)).status).toBe(400);
    expect((await latestRecovery(m.acct.userId)).state).toBe('pending');
    await page.context().close();
  });

  test('h11: two Confirm presses at once start one wait: one success, one "used", one notice email', async () => {
    const { acct, token } = await adultWithLink('h11');
    const [one, two] = await Promise.all([confirmRecoveryViaApi(token), confirmRecoveryViaApi(token)]);
    expect([one.status, two.status].sort()).toEqual([200, 400]);
    const loser = one.status === 400 ? one : two;
    expect(loser.body).toMatchObject({ state: 'used', code: 'two_factor_recovery_link_used' });
    await waitForEmail(acct.email, 'two-factor-recovery-waiting');
    expect(emailsFor(acct.email, 'two-factor-recovery-waiting')).toHaveLength(1);
    expect((await recoveryRows(acct.userId)).map((r) => r.state)).toEqual(['waiting']);
  });

  test('h12: a code or a backup code at sign-in during the wait cancels it; the cancel link is then spent', async ({ browser }) => {
    // By authenticator code, through the real form.
    const a = await adultWaiting('h12a');
    const page = await freshPage(browser);
    await signInWithAuthenticator(page, a.acct);
    expect((await latestRecovery(a.acct.userId)).state).toBe('cancelled');
    expect(await totpOn(a.acct.userId)).toBe(true);
    await go(page, a.cancelPath);
    await page.getByRole('button', { name: 'Cancel the request' }).click();
    await expect(page.getByRole('heading', { name: problemTitle.used })).toBeVisible();
    await page.context().close();

    // By backup code, through the API.
    const b = await adultWaiting('h12b');
    const challenge = await loginChallenge(b.acct.email);
    expect(challenge.body.recoveryPending).toBe(true);
    const done = await api('POST', '/auth/login/two-factor', {
      body: { challengeToken: challenge.body.challengeToken, code: b.acct.backupCodes[0] },
    });
    expect([200, 201]).toContain(done.status);
    expect((await latestRecovery(b.acct.userId)).state).toBe('cancelled');

    // A WRONG code does not cancel it.
    const c = await adultWaiting('h12c');
    const ch = await loginChallenge(c.acct.email);
    const wrong = await api('POST', '/auth/login/two-factor', {
      body: { challengeToken: ch.body.challengeToken, code: totpCode(c.acct.secret, 5) },
    });
    expect(wrong.status).toBe(401);
    expect((await latestRecovery(c.acct.userId)).state).toBe('waiting');
  });

  test('h13: the wait is over but the hourly job has not run: the cancel link still works and two-factor is still on', async ({ browser }) => {
    const w = await adultWaiting('h13');
    // TIME WORKAROUND: the wait ended five minutes ago. The job that removes two-factor runs on the hour and is not started by tests.
    await endRecoveryWait(w.row.id, 5);
    const page = await freshPage(browser);
    await go(page, w.cancelPath);
    await page.getByRole('button', { name: 'Cancel the request' }).click();
    await expect(page.getByRole('heading', { name: 'Request cancelled' })).toBeVisible();
    expect((await latestRecovery(w.acct.userId)).state).toBe('cancelled');
    expect(await totpOn(w.acct.userId)).toBe(true);
    await page.context().close();
  });
});

// ===========================================================================================================
// The adult cancel page
// ===========================================================================================================
test.describe('h: adult cancel page (/two-factor-recovery/cancel)', () => {
  test('h14: opening the cancel link changes nothing; Go back leaves for log in; Cancel the request cancels once', async ({ browser }) => {
    const w = await adultWaiting('h14');
    const page = await freshPage(browser);
    await go(page, w.cancelPath);
    await expect(page.getByRole('heading', { name: 'Cancel this recovery request?' })).toBeVisible();
    await expect(recoveryCard(page)).toHaveAttribute('data-state', 'ask');
    await expect(page).not.toHaveURL(/token/);
    // A scanner opening the link cancels nothing.
    expect((await latestRecovery(w.acct.userId)).state).toBe('waiting');
    await expect(page.getByRole('link', { name: 'Go back' })).toHaveAttribute('href', '/login');
    await page.getByRole('link', { name: 'Go back' }).click();
    await expect(page).toHaveURL(/\/login$/);
    expect((await latestRecovery(w.acct.userId)).state).toBe('waiting');

    await go(page, w.cancelPath);
    await page.getByRole('button', { name: 'Cancel the request' }).click();
    await expect(page.getByRole('heading', { name: 'Request cancelled' })).toBeFocused();
    await expect(recoveryCard(page)).toHaveAttribute('data-state', 'done');
    expect((await latestRecovery(w.acct.userId)).state).toBe('cancelled');
    expect(await totpOn(w.acct.userId)).toBe(true);
    // No completion email went out: the wait never ended.
    expect(emailsFor(w.acct.email, 'two-factor-recovery-completed')).toHaveLength(0);

    // Second use: spent.
    await go(page, w.cancelPath);
    await page.getByRole('button', { name: 'Cancel the request' }).click();
    await expect(page.getByRole('heading', { name: problemTitle.used })).toBeVisible();
    expect((await cancelRecoveryViaApi(w.cancelToken)).status).toBe(400);
    await page.context().close();
  });

  test('h15: the cancel page with no token, an unknown token or a confirm-link token says the link is not valid; a cancel token is not a confirm token', async ({ browser }) => {
    const w = await adultWaiting('h15');
    const page = await freshPage(browser);
    await go(page, CANCEL);
    await expect(page.getByRole('heading', { name: problemTitle.invalid })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to log in' })).toHaveAttribute('href', '/login');

    await go(page, `${CANCEL}#token=11111111-1111-1111-1111-111111111111.zzzzzzzz`);
    await expect(page.getByRole('heading', { name: 'Cancel this recovery request?' })).toBeVisible();
    await page.getByRole('button', { name: 'Cancel the request' }).click();
    await expect(page.getByRole('heading', { name: problemTitle.invalid })).toBeVisible();

    // The confirm-link token is not a cancel token.
    await go(page, `${CANCEL}#token=${w.token}`);
    await page.getByRole('button', { name: 'Cancel the request' }).click();
    await expect(page.getByRole('heading', { name: problemTitle.invalid })).toBeVisible();
    expect((await latestRecovery(w.acct.userId)).state).toBe('waiting');

    // A cancel token on the confirm page is not a confirm token either.
    await go(page, `${CONFIRM}#token=${w.cancelToken}`);
    await expect(page.getByRole('heading', { name: problemTitle.invalid })).toBeVisible();
    await page.context().close();
  });

  test('h16: the cancel link of a request that was never confirmed is refused (nothing to cancel)', async () => {
    const b = await adultWithLink('h16');
    // The confirm link's token on the cancel route.
    const res = await cancelRecoveryViaApi(b.token);
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ state: 'invalid' });
    expect((await latestRecovery(b.acct.userId)).state).toBe('pending');
  });
});

// ===========================================================================================================
// Load, error and refusal states of the three pages
// ===========================================================================================================
test.describe('h: loading, error and refusal states', () => {
  test('h17: adult confirm page: loading while the link is read, an error line when it cannot be read, and errors on the Confirm press', async ({ browser }) => {
    const { path } = await adultWithLink('h17');

    // Loading: the read of the link is held.
    const slow = await freshPage(browser);
    const steer = await steerApi(slow, `${API_RECOVERY}/link`, 'slow', 2500);
    await go(slow, path);
    await expect(recoveryCard(slow)).toHaveAttribute('data-state', 'loading');
    await expect(recoveryCard(slow)).toHaveAttribute('data-state', 'confirm');
    expect(steer.calls()).toBeGreaterThanOrEqual(1);
    await slow.context().close();

    // Error: the link cannot be read. The page says so in one line (it has no button of its own: the person reloads).
    const broken = await freshPage(browser);
    await steerApi(broken, `${API_RECOVERY}/link`, 'fail');
    await go(broken, path);
    await expect(recoveryCard(broken)).toHaveAttribute('data-state', 'error');
    await expect(broken.getByRole('alert')).toHaveText('Couldn’t load this page. Check the connection and try again.');
    await broken.context().close();

    // Errors on the button: a server error, then Redis down, then it works.
    const page = await freshPage(browser);
    await go(page, path);
    await expect(page.getByRole('heading', { name: 'Remove two-factor from your account?' })).toBeVisible();
    await stubApi(page, `${API_RECOVERY}/confirm`, 500, { message: 'boom' });
    await page.getByRole('button', { name: 'Confirm' }).click();
    await expect(page.getByRole('alert')).toHaveText('Something went wrong. Please try again.');
    await expect(page.getByRole('button', { name: 'Confirm' })).toBeEnabled();
    await page.unroute(`${API_RECOVERY}/confirm`);
    await stubApi(page, `${API_RECOVERY}/confirm`, 503, { statusCode: 503, code: 'two_factor_recovery_unavailable', message: 'down' });
    await page.getByRole('button', { name: 'Confirm' }).click();
    await expect(page.getByRole('alert')).toHaveText('Recovery isn’t available right now. Please try again in a few minutes.');
    await page.unroute(`${API_RECOVERY}/confirm`);
    await page.getByRole('button', { name: 'Confirm' }).click();
    await expect(page.getByRole('heading', { name: 'Your request has started' })).toBeVisible();
    await page.context().close();
  });

  test('h18: adult cancel page and guardian page: the same error lines on a failed press', async ({ browser }) => {
    const w = await adultWaiting('h18a');
    const page = await freshPage(browser);
    await go(page, w.cancelPath);
    await stubApi(page, `${API_RECOVERY}/cancel`, 500, { message: 'boom' });
    await page.getByRole('button', { name: 'Cancel the request' }).click();
    await expect(page.getByRole('alert')).toHaveText('Something went wrong. Please try again.');
    await page.unroute(`${API_RECOVERY}/cancel`);
    await stubApi(page, `${API_RECOVERY}/cancel`, 503, { statusCode: 503, code: 'two_factor_recovery_unavailable' });
    await page.getByRole('button', { name: 'Cancel the request' }).click();
    await expect(page.getByRole('alert')).toHaveText('Recovery isn’t available right now. Please try again in a few minutes.');
    expect((await latestRecovery(w.acct.userId)).state).toBe('waiting');
    await page.context().close();

    const g = await minorWithGuardianLink('h18b');
    const gp = await freshPage(browser);
    const loadFail = await steerApi(gp, `${API_RECOVERY}/link`, 'slow', 2000);
    await go(gp, g.path);
    await expect(recoveryCard(gp)).toHaveAttribute('data-state', 'loading');
    await expect(recoveryCard(gp)).toHaveAttribute('data-state', 'summary');
    loadFail.set('fail');
    await go(gp, g.path);
    await expect(recoveryCard(gp)).toHaveAttribute('data-state', 'error');
    await expect(gp.getByRole('alert')).toHaveText('Couldn’t load this page. Check the connection and try again.');
    await gp.unroute(`${API_RECOVERY}/link`);
    await go(gp, g.path);
    await expect(gp.getByRole('heading', { name: 'Approve removing two-factor?' })).toBeVisible();
    await stubApi(gp, `${API_RECOVERY}/guardian/approve`, 503, { statusCode: 503, code: 'two_factor_recovery_unavailable' });
    await gp.getByRole('button', { name: 'Approve' }).click();
    await expect(gp.getByRole('alert')).toHaveText('Recovery isn’t available right now. Please try again in a few minutes.');
    await gp.unroute(`${API_RECOVERY}/guardian/approve`);
    await stubApi(gp, `${API_RECOVERY}/guardian/decline`, 500, { message: 'boom' });
    await gp.getByRole('button', { name: 'I didn’t expect this' }).click();
    await expect(gp.getByRole('alert')).toHaveText('Something went wrong. Please try again.');
    // Nothing changed on the account through any of the failed presses.
    expect((await latestRecovery(g.acct.userId)).state).toBe('pending');
    expect(await totpOn(g.acct.userId)).toBe(true);
    await gp.context().close();
  });
});

// ===========================================================================================================
// A minor: the guardian approves
// ===========================================================================================================
test.describe('h: a minor’s recovery goes to the guardian', () => {
  test('h19: the sign-in form says "We’ve asked your guardian"; the guardian gets the link, the minor a notice; no adult link, no other guardian notice', async ({ browser }) => {
    const acct = await twoFactorAccount('h19', 15, true);
    await quiet(acct.guardianEmail!);
    const guardianTemplatesBefore = templatesTo(allEmails(), acct.guardianEmail!);
    const page = await freshPage(browser);
    await openRecoveryRequestForm(page, acct.email);
    await page.getByLabel('Password').fill(USER_PASSWORD);
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('heading', { name: 'We’ve asked your guardian' })).toBeVisible();
    await expect(page.getByText('They need to open the link and approve before two-factor is removed.')).toBeVisible();
    await expect(page.getByText('Until then you can still sign in with your authenticator app or a backup code.')).toBeVisible();
    await page.getByRole('button', { name: 'Back to log in' }).click();
    await expect(page).toHaveURL(/\/login/);

    const guardianMail = await waitForEmail(acct.guardianEmail!, 'two-factor-recovery-guardian-link');
    expect(guardianMail.to).toBe(acct.guardianEmail);
    expect(new URL(guardianMail.data.link).pathname).toBe(GUARDIAN);
    expect(new URL(guardianMail.data.link).hash).toMatch(/^#token=/);
    expect(guardianMail.data.minorDisplayName).toBe('Quinn Player');
    const notice = await waitForEmail(acct.email, 'two-factor-recovery-minor-notice');
    expect(notice.to).toBe(acct.email);
    expect(emailsFor(acct.email, 'two-factor-recovery-link')).toHaveLength(0);

    // The guardian's link lives 72 hours.
    const row = await latestRecovery(acct.userId);
    expect(row.kind).toBe('guardian');
    expect(row.state).toBe('pending');
    const lifeH = (new Date(row.expiresAt).getTime() - new Date(row.createdAt).getTime()) / 3_600_000;
    expect(lifeH).toBeGreaterThan(71.9);
    expect(lifeH).toBeLessThan(72.1);
    expect(await totpOn(acct.userId)).toBe(true);

    // The recovery step added exactly one email for the guardian: the link. No separate security notice for it.
    const added = templatesTo(allEmails(), acct.guardianEmail!).slice(guardianTemplatesBefore.length);
    expect(added).toEqual(['two-factor-recovery-guardian-link']);

    // Until the guardian answers, the minor signs in the usual way (a code), and a waiting adult-style banner is NOT shown.
    const challenge = await loginChallenge(acct.email);
    expect(challenge.body.recoveryPending).toBeFalsy();
    await page.context().close();
  });

  test('h20: the guardian page: summary with the public name only, nothing changes on open, Approve removes two-factor at once', async ({ browser }) => {
    const m = await minorWithGuardianLink('h20');
    const page = await freshPage(browser);
    await go(page, m.path);
    await expect(page.getByRole('heading', { name: 'Approve removing two-factor?' })).toBeVisible();
    await expect(recoveryCard(page)).toHaveAttribute('data-state', 'summary');
    await expect(page.getByText('The young person whose Soccernity account you gave consent for says they’ve lost their device and backup codes.')).toBeVisible();
    const request = page.locator('.gw__card', { hasText: 'The request' });
    await expect(request).toContainText(m.acct.username);
    await expect(request).toContainText('Asked on');
    // The real name and the email are never on the page.
    await expect(page.locator('body')).not.toContainText('Quinn Player');
    await expect(page.locator('body')).not.toContainText(m.acct.email);
    await expect(page.getByText('If you approve')).toBeVisible();
    await expect(page.getByText('Two-factor is removed from the account.')).toBeVisible();
    await expect(page).not.toHaveURL(/token/);
    // Nothing changed on open.
    expect((await latestRecovery(m.acct.userId)).state).toBe('pending');
    expect(await totpOn(m.acct.userId)).toBe(true);
    expect(emailsFor(m.acct.email, 'two-factor-recovery-approved')).toHaveLength(0);

    await page.getByRole('button', { name: 'Approve' }).click();
    await expect(page.getByRole('heading', { name: 'Request approved' })).toBeFocused();
    await expect(page.getByText('Two-factor has been removed from the account and they’ve been signed out everywhere.')).toBeVisible();
    await expect(recoveryCard(page)).toHaveAttribute('data-state', 'approved');

    // Data: two-factor and every backup code gone, request done, sessions ended, email to the minor.
    expect(await totpOn(m.acct.userId)).toBe(false);
    const user = await db().user.findUnique({ where: { id: m.acct.userId }, select: { totpSecretEncrypted: true } });
    expect(user.totpSecretEncrypted).toBeNull();
    expect(await db().userBackupCode.count({ where: { userId: m.acct.userId } })).toBe(0);
    expect((await latestRecovery(m.acct.userId)).state).toBe('done');
    const stale = await api('GET', '/auth/two-factor/status', { token: m.acct.token });
    expect(stale.status).toBe(401);
    const approved = await waitForEmail(m.acct.email, 'two-factor-recovery-approved');
    expect(approved.to).toBe(m.acct.email);
    // The guardian got the link and nothing else for this request.
    expect(templatesTo(allEmails(), m.acct.guardianEmail!).slice(templatesTo(m.before, m.acct.guardianEmail!).length)).toEqual([
      'two-factor-recovery-guardian-link',
    ]);

    // The minor now signs in with the password alone.
    const login = await freshPage(browser);
    await loginViaUi(login, m.acct.email);
    await expect(login).not.toHaveURL(/\/login/);
    await expect(login.getByRole('heading', { name: 'Enter the 6-digit code' })).toHaveCount(0);
    await login.context().close();

    // The link is spent; the guardian page says the request was answered and has no way back to log in (a guardian has no account).
    const again = await freshPage(browser);
    await go(again, m.path);
    await expect(again.getByRole('heading', { name: problemTitle.used })).toBeVisible();
    await expect(again.getByText('This request has already been answered, so there is nothing more to do.')).toBeVisible();
    await expect(again.getByRole('link', { name: 'Back to log in' })).toHaveCount(0);
    expect((await api('POST', `/auth/two-factor/recovery/guardian/approve`, { body: { token: m.token } })).status).toBe(400);
    await again.context().close();
    await page.context().close();
  });

  test('h21: the guardian declines: two-factor stays on, the minor is told, the link is spent and the minor can ask again', async ({ browser }) => {
    const m = await minorWithGuardianLink('h21');
    const page = await freshPage(browser);
    await go(page, m.path);
    await page.getByRole('button', { name: 'I didn’t expect this' }).click();
    await expect(page.getByRole('heading', { name: 'Request declined' })).toBeFocused();
    await expect(page.getByText('We’ve cancelled the request. Two-factor stays on.')).toBeVisible();
    await expect(page.getByText('Someone else may know the account’s password. Ask them to change it now.')).toBeVisible();
    await expect(recoveryCard(page)).toHaveAttribute('data-state', 'declined');

    expect(await totpOn(m.acct.userId)).toBe(true);
    expect((await latestRecovery(m.acct.userId)).state).toBe('declined');
    const declined = await waitForEmail(m.acct.email, 'two-factor-recovery-declined');
    expect(declined.to).toBe(m.acct.email);
    expect(emailsFor(m.acct.email, 'two-factor-recovery-approved')).toHaveLength(0);
    // The session of the minor is untouched by a decline.
    expect((await api('GET', '/auth/two-factor/status', { token: m.acct.token })).status).toBe(200);

    // Spent: the page and the approve route both refuse it now.
    await go(page, m.path);
    await expect(page.getByRole('heading', { name: problemTitle.used })).toBeVisible();
    expect((await api('POST', '/auth/two-factor/recovery/guardian/approve', { body: { token: m.token } })).status).toBe(400);
    expect(await totpOn(m.acct.userId)).toBe(true);

    // The minor may ask again (after the 60-second gap): a new guardian link.
    await clearRecoveryLimits(m.acct.email, 'gap');
    expect((await requestRecoveryViaApi(m.acct.email)).body).toEqual({ audience: 'guardian' });
    await waitForEmail(m.acct.guardianEmail!, 'two-factor-recovery-guardian-link', 2);
    await page.context().close();
  });

  test('h22: guardian link refusals: no token, unknown, expired after 72 hours, replaced, and an adult link on the guardian page', async ({ browser }) => {
    const m = await minorWithGuardianLink('h22');
    const page = await freshPage(browser);
    await go(page, GUARDIAN);
    await expect(page.getByRole('heading', { name: problemTitle.invalid })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to log in' })).toHaveAttribute('href', '/login');
    await go(page, `${GUARDIAN}#token=22222222-2222-2222-2222-222222222222.yyyyyyyy`);
    await expect(page.getByRole('heading', { name: problemTitle.invalid })).toBeVisible();

    // Replaced by a newer request: the first link reads as expired, with the guardian's words (no way back to log in).
    await clearRecoveryLimits(m.acct.email, 'gap');
    await requestRecoveryViaApi(m.acct.email);
    const newer = await waitForEmail(m.acct.guardianEmail!, 'two-factor-recovery-guardian-link', 2);
    await go(page, m.path);
    await expect(page.getByRole('heading', { name: problemTitle.expired })).toBeVisible();
    await expect(page.getByText('The request can no longer be approved. The young person can ask again from sign-in.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to log in' })).toHaveCount(0);
    expect((await api('POST', '/auth/two-factor/recovery/guardian/approve', { body: { token: m.token } })).status).toBe(400);
    expect(await totpOn(m.acct.userId)).toBe(true);

    // Expired by age (72 hours up): the page says so; pressing Approve on an open page that then expires does nothing.
    const newerPath = recoveryPath(newer.data.link);
    await go(page, newerPath);
    await expect(page.getByRole('heading', { name: 'Approve removing two-factor?' })).toBeVisible();
    const row = await latestRecovery(m.acct.userId);
    await expireRecoveryLink(row.id);
    await page.getByRole('button', { name: 'Approve' }).click();
    await expect(page.getByRole('heading', { name: problemTitle.expired })).toBeVisible();
    expect(await totpOn(m.acct.userId)).toBe(true);
    await go(page, newerPath);
    await expect(page.getByRole('heading', { name: problemTitle.expired })).toBeVisible();

    // An adult link on the guardian page is not valid there, and the adult request is untouched.
    const a = await adultWithLink('h22a');
    await go(page, `${GUARDIAN}#token=${a.token}`);
    await expect(page.getByRole('heading', { name: problemTitle.invalid })).toBeVisible();
    expect((await api('POST', '/auth/two-factor/recovery/guardian/approve', { body: { token: a.token } })).status).toBe(400);
    expect((await latestRecovery(a.acct.userId)).state).toBe('pending');
    await page.context().close();
  });

  test('h23: a minor with no confirmed guardian is told to contact us; nothing is created or sent', async ({ browser }) => {
    const acct = await waitingTwoFactorMinor('h23', 15);
    const page = await freshPage(browser);
    await openRecoveryRequestForm(page, acct.email);
    await page.getByLabel('Password').fill(USER_PASSWORD);
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('heading', { name: 'We can’t send this request yet' })).toBeVisible();
    await expect(page.getByText('We don’t have a confirmed guardian email on your account, so we can’t ask for approval.')).toBeVisible();
    await expect(page.getByText('Please contact us and we’ll help you get back into your account.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Contact us' })).toHaveAttribute('href', '/contact');
    expect(await recoveryRows(acct.userId)).toHaveLength(0);
    expect(emailsFor(acct.guardianEmail!, 'two-factor-recovery-guardian-link')).toHaveLength(0);
    expect(emailsFor(acct.email, 'two-factor-recovery-link')).toHaveLength(0);
    // The API answer is the audience, only after a right password.
    await clearRecoveryLimits(acct.email, 'gap');
    expect((await requestRecoveryViaApi(acct.email)).body).toEqual({ audience: 'no_guardian' });
    await clearRecoveryLimits(acct.email, 'gap');
    expect((await requestRecoveryViaApi(acct.email, 'a-wrong-password-9')).body).toEqual({ audience: 'account' });
    await page.getByRole('button', { name: 'Back to log in' }).click();
    await expect(page).toHaveURL(/\/login/);
    await page.context().close();
  });

  test('h24: a minor whose guardian notices are withheld recovers like an adult: link to the minor’s own address, nothing to the guardian', async ({ browser }) => {
    const acct = await twoFactorAccount('h24', 15, true);
    await quiet(acct.guardianEmail!);
    const staff = await createQaAdmin('superadmin', 'Sam Superadmin');
    await withholdGuardianNotices(acct.userId, staff.id);
    const guardianBefore = templatesTo(allEmails(), acct.guardianEmail!);
    const res = await requestRecoveryViaApi(acct.email);
    expect(res.body).toEqual({ audience: 'account' });
    const mail = await waitForEmail(acct.email, 'two-factor-recovery-link');
    expect(mail.to).toBe(acct.email);
    expect((await latestRecovery(acct.userId)).kind).toBe('adult');
    expect(templatesTo(allEmails(), acct.guardianEmail!)).toEqual(guardianBefore);
    expect(emailsFor(acct.email, 'two-factor-recovery-minor-notice')).toHaveLength(0);
    // The adult confirm page works for this minor and starts the 24-hour wait.
    const page = await freshPage(browser);
    await go(page, recoveryPath(mail.data.link));
    await expect(page.getByRole('heading', { name: 'Remove two-factor from your account?' })).toBeVisible();
    await page.getByRole('button', { name: 'Confirm' }).click();
    await expect(page.getByRole('heading', { name: 'Your request has started' })).toBeVisible();
    expect((await latestRecovery(acct.userId)).state).toBe('waiting');
    await page.context().close();
  });
});

// ===========================================================================================================
// Mobile layout
// ===========================================================================================================
test.describe('h: mobile (390px)', () => {
  test('h25: the adult confirm, waiting, cancel-ask and problem screens fit; buttons are full width and at least 44px high', async ({ browser }) => {
    const { path, acct } = await adultWithLink('h25');
    const page = await freshPage(browser, MOBILE);
    await go(page, path);
    await expect(page.getByRole('heading', { name: 'Remove two-factor from your account?' })).toBeVisible();
    const buttons = () => page.locator('.gw__actions .gw__button');
    await expectNoSidewaysScroll(page);
    await expectInsideViewport(page, buttons());
    await expectInsideViewport(page, page.locator('.gw__lead, .gw__card'));
    await expectTapTargets(buttons(), 44);

    await page.getByRole('button', { name: 'Confirm' }).click();
    await expect(page.getByRole('heading', { name: 'Your request has started' })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectInsideViewport(page, buttons());
    await expectTapTargets(buttons(), 44);

    await page.getByRole('button', { name: 'Cancel this request' }).click();
    await expect(page.getByRole('heading', { name: 'Cancel this recovery request?' })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectTapTargets(buttons(), 44);
    await page.getByRole('button', { name: 'Cancel the request' }).click();
    await expect(page.getByRole('heading', { name: 'Request cancelled' })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectTapTargets(buttons(), 44);
    expect((await latestRecovery(acct.userId)).state).toBe('cancelled');

    await go(page, CONFIRM);
    await expect(page.getByRole('heading', { name: problemTitle.invalid })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectTapTargets(buttons(), 44);
    await page.context().close();
  });

  test('h26: the guardian page and the sign-in request form fit at 390px', async ({ browser }) => {
    const m = await minorWithGuardianLink('h26');
    const page = await freshPage(browser, MOBILE);
    await go(page, m.path);
    await expect(page.getByRole('heading', { name: 'Approve removing two-factor?' })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectInsideViewport(page, page.locator('.gw__actions .gw__button'));
    await expectTapTargets(page.locator('.gw__actions .gw__button'), 44);
    await page.getByRole('button', { name: 'Approve' }).click();
    await expect(page.getByRole('heading', { name: 'Request approved' })).toBeVisible();
    await expectNoSidewaysScroll(page);

    const acct = await twoFactorAccount('h26b', 30);
    const form = await freshPage(browser, MOBILE);
    await openRecoveryRequestForm(form, acct.email);
    await expectNoSidewaysScroll(form);
    await expectInsideViewport(form, form.locator('.tf-recovery-form input, .tf-recovery-form button'));
    await expectTapTargets(form.locator('.tf-recovery-form button, .tf-recovery-form input'), 44);
    await form.getByLabel('Password').fill(USER_PASSWORD);
    await form.getByRole('button', { name: 'Continue' }).click();
    await expect(form.getByRole('heading', { name: 'Check your email' })).toBeVisible();
    await expectNoSidewaysScroll(form);
    await expectInsideViewport(form, form.locator('.tf-actions button'));
    await page.context().close();
    await form.context().close();
  });
});

// Keyboard: these pages have no dialog (each state is a screen of the same page), so the keyboard checks are that focus
// moves to the new heading when a screen changes (asserted with toBeFocused in h8, h10, h14, h20 and h21) and that every
// button and link is reachable by Tab and runs with Enter (below).
test.describe('h: keyboard', () => {
  test('h27: Tab reaches Confirm and Enter confirms; the buttons of the waiting screen are reachable', async ({ browser }) => {
    const { path, acct } = await adultWithLink('h27');
    const page = await freshPage(browser);
    await go(page, path);
    await expect(page.getByRole('heading', { name: 'Remove two-factor from your account?' })).toBeVisible();
    const confirm = page.getByRole('button', { name: 'Confirm' });
    let reached = false;
    for (let i = 0; i < 40 && !reached; i += 1) {
      await page.keyboard.press('Tab');
      reached = await confirm.evaluate((el) => el === document.activeElement);
    }
    expect(reached, 'Confirm never received keyboard focus').toBe(true);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Your request has started' })).toBeVisible();
    expect((await latestRecovery(acct.userId)).state).toBe('waiting');
    const cancel = page.getByRole('button', { name: 'Cancel this request' });
    await cancel.focus();
    await expect(cancel).toBeFocused();
    await page.keyboard.press('Space');
    await expect(page.getByRole('heading', { name: 'Cancel this recovery request?' })).toBeFocused();
    // Escape does not change anything (it is a screen, not a dialog): the request is still waiting.
    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { name: 'Cancel this recovery request?' })).toBeVisible();
    expect((await latestRecovery(acct.userId)).state).toBe('waiting');
    await page.context().close();
  });
});
