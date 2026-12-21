import { test, expect, type Page } from '@playwright/test';
import {
  api,
  emailsFor,
  heldAccessToken,
  loginViaUi,
  refreshCookie,
  refreshWithCookie,
  registerViaApi,
  uniqueEmail,
  userByEmail,
  userLogin,
  verifiedAccount,
  waitForEmail,
} from '../support/helpers';
import { USER_PASSWORD } from '../support/stack';
import {
  DESKTOP,
  MOBILE,
  adoptNewestResetLink,
  expectInsideViewport,
  expectNoSidewaysScroll,
  expectTapTargets,
  expireResetLink,
  forgotMailAttempts,
  postReset,
  requestResetLink,
  resetLinkPath,
  resetLinkTtlMs,
  resetPool,
  resetTokenKeyExists,
} from '../support/q4-account';

// QA-Q4, file c: /forgot-password and /reset-password, the whole journey from the form to a new password.
//
// How the link is read: the "forgot password" email is not captured by the harness (see support/q4-account.ts, SECTION 3).
// The server issues the link for real; the helper swaps the stored secret for one the spec knows. The lockout recovery
// email, which the harness does capture, is covered in file d.
//
// Every test makes its own account. The harness runs with the sign-in and forgot-password limits out of the way, so
// the limits themselves are in file d.

const NEW_PASSWORD = 'Brand-new-pass-77';
const GENERIC_SENT = /If an account exists for that email, we.ve sent instructions to reset your password\./;
const RESET_ERROR = /We couldn.t reset your password with that link\. It may have expired\. Request a new one\./;
const SEND_ERROR = /Something went wrong sending that\. Please try again in a moment\./;
const RATE_LIMITED = /Too many requests\. Please wait a little while and try again\./;

async function countPosts(page: Page, urlPart: string): Promise<() => number> {
  let n = 0;
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().includes(urlPart)) n += 1;
  });
  return () => n;
}

async function fillReset(page: Page, password: string, confirm = password): Promise<void> {
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Confirm Password').fill(confirm);
}

test.describe('91-c forgot password', () => {
  test('c1: the page shows its heading, text, field, button and the way back, and the way back works', async ({ page }) => {
    await page.goto('/forgot-password');
    await expect(page.getByRole('heading', { name: 'Forgot your password?' })).toBeVisible();
    await expect(page.getByText("Enter the email address for your account and we'll send you a link to reset your password.")).toBeVisible();
    await expect(page.getByLabel('Email')).toBeVisible();
    await expect(page.getByLabel('Email')).toHaveAttribute('type', 'email');
    await expect(page.getByLabel('Email')).toHaveAttribute('autocomplete', 'email');
    await expect(page.getByRole('button', { name: 'Send reset link' })).toBeEnabled();
    await expect(page.locator('.sn-auth-status--error')).toHaveCount(0);
    await page.getByRole('link', { name: 'Back to log in' }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: 'Welcome Back' })).toBeVisible();
    // and the sign-in page offers the way in
    await page.getByRole('link', { name: 'Forgot Password?' }).click();
    await expect(page).toHaveURL(/\/forgot-password$/);
  });

  test('c2: an empty form sends nothing and shows nothing', async ({ page }) => {
    await page.goto('/forgot-password');
    const posts = await countPosts(page, '/auth/forgot-password');
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await page.getByLabel('Email').press('Enter');
    await page.waitForTimeout(500);
    expect(posts()).toBe(0);
    await expect(page.getByRole('heading', { name: 'Forgot your password?' })).toBeVisible();
    await expect(page.locator('.sn-auth-status--error')).toHaveCount(0);
  });

  test('c3: a known and an unknown address get the same answer; only the known one has a link issued and a mail attempted', async ({
    page,
  }) => {
    const acct = await registerViaApi({ age: 30, label: 'c-forgot' });
    const unknown = uniqueEmail('c-nobody');

    // The API gives one answer for both.
    const a = await api('POST', '/auth/forgot-password', { body: { email: acct.email } });
    const b = await api('POST', '/auth/forgot-password', { body: { email: unknown } });
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(a.body).toEqual(b.body);
    expect(a.body.message).toBe('If an account exists for that email address, a password reset link has been sent to it.');
    expect(await resetPool(acct.userId)).toHaveLength(1);
    expect(await userByEmail(unknown)).toBeNull();

    // The page gives one answer for both.
    const texts: string[] = [];
    for (const address of [acct.email, unknown]) {
      await page.goto('/forgot-password');
      await page.getByLabel('Email').fill(address);
      await page.getByRole('button', { name: 'Send reset link' }).click();
      await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
      await expect(page.locator('.sn-auth-status--success')).toHaveText(GENERIC_SENT);
      texts.push((await page.locator('.sn-auth-status--success').innerText()).trim());
      // the form is gone, the way back stays
      await expect(page.getByLabel('Email')).toHaveCount(0);
      await expect(page.getByRole('link', { name: 'Back to log in' })).toBeVisible();
    }
    expect(texts[0]).toBe(texts[1]);

    // Data: the account now holds two links (API call and page); the unknown address made nothing.
    expect(await resetPool(acct.userId)).toHaveLength(2);
    // The mail service tried to send for the known address only: one log line per attempt, none for the unknown one.
    const before = forgotMailAttempts();
    await api('POST', '/auth/forgot-password', { body: { email: unknown } });
    expect(forgotMailAttempts()).toBe(before);
    await api('POST', '/auth/forgot-password', { body: { email: acct.email } });
    expect(forgotMailAttempts()).toBe(before + 1);
  });

  test('c4: the address is matched without regard to capital letters; nothing in the password is changed by asking', async () => {
    const acct = await registerViaApi({ age: 30, label: 'c-case' });
    const res = await api('POST', '/auth/forgot-password', { body: { email: acct.email.toUpperCase() } });
    expect(res.status).toBe(200);
    expect(await resetPool(acct.userId)).toHaveLength(1);
    // asking for a link changes nothing about signing in
    expect((await userLogin(acct.email)).status).toBe(200);
  });

  test('c5: a malformed address and a missing address are refused with a plain error; the form stays usable', async ({ page }) => {
    // API
    expect((await api('POST', '/auth/forgot-password', { body: { email: 'not-an-email' } })).status).toBe(400);
    expect((await api('POST', '/auth/forgot-password', { body: {} })).status).toBe(400);
    // page
    await page.goto('/forgot-password');
    await page.getByLabel('Email').fill('not-an-email');
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page.locator('.sn-auth-status--error')).toHaveText(SEND_ERROR);
    await expect(page.getByRole('button', { name: 'Send reset link' })).toBeEnabled();
    await expect(page.getByLabel('Email')).toHaveValue('not-an-email');
    // fixing the address and sending again works, and the error goes
    const acct = await registerViaApi({ age: 30, label: 'c-retry' });
    await page.getByLabel('Email').fill(acct.email);
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
    await expect(page.locator('.sn-auth-status--error')).toHaveCount(0);
  });

  test('c6: while the request is out the button is busy and cannot be pressed twice; a lost connection shows the plain error', async ({
    page,
  }) => {
    const acct = await registerViaApi({ age: 30, label: 'c-busy' });
    await page.route('**/auth/forgot-password', async (route) => {
      if (route.request().method() === 'POST') await new Promise((r) => setTimeout(r, 1500));
      await route.continue();
    });
    await page.goto('/forgot-password');
    const posts = await countPosts(page, '/auth/forgot-password');
    await page.getByLabel('Email').fill(acct.email);
    await page.getByRole('button', { name: 'Send reset link' }).click();
    const busy = page.getByRole('button', { name: 'Sending…' });
    await expect(busy).toBeDisabled();
    await expect(busy).toHaveAttribute('aria-busy', 'true');
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
    expect(posts()).toBe(1);

    // a lost connection
    await page.unroute('**/auth/forgot-password');
    await page.route('**/auth/forgot-password', (route) => (route.request().method() === 'POST' ? route.abort() : route.continue()));
    await page.goto('/forgot-password');
    await page.getByLabel('Email').fill(acct.email);
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page.locator('.sn-auth-status--error')).toHaveText(SEND_ERROR);
    await expect(page.getByRole('button', { name: 'Send reset link' })).toBeEnabled();
  });

  test('c7: keyboard: Tab goes from the field to the button to the link, Enter sends, focus order is not trapped', async ({ page }) => {
    const acct = await registerViaApi({ age: 30, label: 'c-kbd' });
    await page.goto('/forgot-password');
    await page.getByLabel('Email').focus();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Send reset link' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Back to log in' })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Shift+Tab');
    await expect(page.getByLabel('Email')).toBeFocused();
    await page.keyboard.type(acct.email);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
    expect(await resetPool(acct.userId)).toHaveLength(1);
  });

  test('c8: at 390px wide nothing is cut off, nothing scrolls sideways and the targets are 44px or more', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: MOBILE });
    const page = await ctx.newPage();
    await page.goto('/forgot-password');
    await expect(page.getByRole('heading', { name: 'Forgot your password?' })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectInsideViewport(page, page.locator('.sn-auth h1, .sn-auth input, .sn-auth button, .sn-auth a'));
    await expectTapTargets(page.getByLabel('Email'));
    await expectTapTargets(page.getByRole('button', { name: 'Send reset link' }));
    await expectTapTargets(page.getByRole('link', { name: 'Back to log in' }));
    // the confirmation fits too
    const acct = await registerViaApi({ age: 30, label: 'c-mob' });
    await page.getByLabel('Email').fill(acct.email);
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectInsideViewport(page, page.locator('.sn-auth h1, .sn-auth p, .sn-auth a'));
    await ctx.close();
  });
});

test.describe('91-c reset password page', () => {
  test('c9: no link: the page says the link is missing and offers Forgot Password; no form is shown', async ({ page }) => {
    for (const url of ['/reset-password', '/reset-password?token=']) {
      await page.goto(url);
      await expect(page.getByRole('heading', { name: 'Reset Password' })).toBeVisible();
      await expect(page.getByText('Choose a new secure password.')).toBeVisible();
      await expect(page.locator('.sn-auth-status--error')).toContainText('This reset link is missing or invalid. Request a new one from the Forgot Password page.');
      await expect(page.getByLabel('Password', { exact: true })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Reset password' })).toHaveCount(0);
    }
    await page.getByRole('link', { name: 'Forgot Password' }).click();
    await expect(page).toHaveURL(/\/forgot-password$/);
    await page.goto('/reset-password');
    await page.getByRole('link', { name: 'Back to log in' }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('c10: with a link the form shows two password fields and one button; the checks run before anything is sent', async ({ page }) => {
    const acct = await registerViaApi({ age: 30, label: 'c-val' });
    const token = await requestResetLink(acct.email);
    await page.goto(resetLinkPath(token));
    await expect(page.getByRole('heading', { name: 'Reset Password' })).toBeVisible();
    await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'password');
    await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('autocomplete', 'new-password');
    await expect(page.getByLabel('Confirm Password')).toHaveAttribute('type', 'password');
    await expect(page.locator('.sn-auth-status--error')).toHaveCount(0);

    const posts = await countPosts(page, '/auth/reset-password');
    // empty
    await page.getByRole('button', { name: 'Reset password' }).click();
    await expect(page.locator('.sn-auth-status--error')).toHaveText('Password must be at least 8 characters.');
    // too short (7), even when both agree
    await fillReset(page, 'abcdef7');
    await page.getByRole('button', { name: 'Reset password' }).click();
    await expect(page.locator('.sn-auth-status--error')).toHaveText('Password must be at least 8 characters.');
    // exactly 8 passes the length check; the two differ
    await fillReset(page, 'abcdefg8', 'abcdefg9');
    await page.getByRole('button', { name: 'Reset password' }).click();
    await expect(page.locator('.sn-auth-status--error')).toHaveText('Passwords do not match.');
    expect(posts()).toBe(0);
    // nothing changed and the link is untouched
    expect((await userLogin(acct.email)).status).toBe(200);
    expect(await resetTokenKeyExists(token)).toBe(true);
  });

  test('c11: the whole journey: forgot form, link, new password, old one stops, new one signs in, the person is told by email', async ({
    page,
    browser,
  }) => {
    const acct = await registerViaApi({ age: 30, label: 'c-journey' });
    const hashBefore = (await userByEmail(acct.email)).passwordHash as string;

    await page.goto('/forgot-password');
    await page.getByLabel('Email').fill(acct.email);
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
    const token = await adoptNewestResetLink(acct.userId);
    // an issued link lives for about an hour (RESET_TOKEN_TTL_MINUTES, default 60)
    const ttl = await resetLinkTtlMs(token);
    expect(ttl).toBeGreaterThan(55 * 60_000);
    expect(ttl).toBeLessThanOrEqual(60 * 60_000);

    await page.goto(resetLinkPath(token));
    await fillReset(page, NEW_PASSWORD);
    await page.getByRole('button', { name: 'Reset password' }).click();
    await expect(page.locator('.sn-auth-status--success')).toHaveText('Your password has been reset. You can now log in with your new password.');
    await expect(page.getByLabel('Password', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Back to log in' })).toBeVisible();

    // data effects
    expect((await userByEmail(acct.email)).passwordHash).not.toBe(hashBefore);
    expect((await userLogin(acct.email, USER_PASSWORD)).status).toBe(401);
    expect((await userLogin(acct.email, NEW_PASSWORD)).status).toBe(200);
    expect(await resetTokenKeyExists(token)).toBe(false);
    expect(await resetPool(acct.userId)).toHaveLength(0);

    // the email: to the account, first name, the button goes to Forgot Password
    const mail = await waitForEmail(acct.email, 'password-reset-completed');
    expect(mail.to.toLowerCase()).toBe(acct.email.toLowerCase());
    expect(mail.data.firstName).toBe('Quinn');
    expect(new URL(mail.data.link).pathname).toBe('/forgot-password');

    // sign in through the form with the new password
    const ctx = await browser.newContext({ viewport: DESKTOP });
    const p2 = await ctx.newPage();
    await loginViaUi(p2, acct.email, NEW_PASSWORD);
    await expect(p2).not.toHaveURL(/\/login/);
    await ctx.close();
    // and the old one is refused on the form
    const ctx2 = await browser.newContext({ viewport: DESKTOP });
    const p3 = await ctx2.newPage();
    await loginViaUi(p3, acct.email, USER_PASSWORD);
    await expect(p3.locator('.sn-login__error')).toHaveText("That email and password don't match.");
    await ctx2.close();
  });

  test('c12: a used link fails on the page and over the API; nothing changes the second time', async ({ page }) => {
    const acct = await registerViaApi({ age: 30, label: 'c-used' });
    const token = await requestResetLink(acct.email);
    expect((await postReset(token, NEW_PASSWORD)).status).toBe(200);
    const hash = (await userByEmail(acct.email)).passwordHash;

    await page.goto(resetLinkPath(token));
    await fillReset(page, 'Another-pass-123');
    await page.getByRole('button', { name: 'Reset password' }).click();
    await expect(page.locator('.sn-auth-status--error')).toHaveText(RESET_ERROR);
    // the form stays so the person can read the message and follow the way back
    await expect(page.getByRole('button', { name: 'Reset password' })).toBeEnabled();
    const again = await postReset(token, 'Another-pass-123');
    expect(again.status).toBe(401);
    expect((await userByEmail(acct.email)).passwordHash).toBe(hash);
    expect((await userLogin(acct.email, NEW_PASSWORD)).status).toBe(200);
    expect((await userLogin(acct.email, 'Another-pass-123')).status).toBe(401);
    // only one "password was reset" email went out
    await new Promise((r) => setTimeout(r, 800));
    expect(emailsFor(acct.email, 'password-reset-completed')).toHaveLength(1);
  });

  test('c13: an expired link fails the same way and changes nothing', async ({ page }) => {
    const acct = await registerViaApi({ age: 30, label: 'c-expired' });
    const token = await requestResetLink(acct.email);
    await expireResetLink(token);
    const hash = (await userByEmail(acct.email)).passwordHash;

    await page.goto(resetLinkPath(token));
    await fillReset(page, NEW_PASSWORD);
    await page.getByRole('button', { name: 'Reset password' }).click();
    await expect(page.locator('.sn-auth-status--error')).toHaveText(RESET_ERROR);
    expect((await postReset(token, NEW_PASSWORD)).status).toBe(401);
    expect((await userByEmail(acct.email)).passwordHash).toBe(hash);
    expect((await userLogin(acct.email)).status).toBe(200);
    // the owner asks again: a new link works and the expired one stays dead
    const fresh = await requestResetLink(acct.email);
    const pool = await resetPool(acct.userId);
    expect(pool[pool.length - 1]).toBe(fresh.split('.')[0]);
    expect(await resetTokenKeyExists(token)).toBe(false);
    expect((await postReset(fresh, NEW_PASSWORD)).status).toBe(200);
  });

  test('c14: a link that is not a link: malformed, unknown, wrong secret; a wrong secret does not use the real link up', async () => {
    const acct = await registerViaApi({ age: 30, label: 'c-junk' });
    const token = await requestResetLink(acct.email);
    const [id] = token.split('.');
    for (const bad of ['garbage', 'no-dot-here', '.secretonly', 'idonly.', `${id}.wrong-secret`, '00000000-0000-4000-8000-000000000000.abc']) {
      const res = await postReset(bad, NEW_PASSWORD);
      expect(res.status, bad).toBe(401);
    }
    // missing fields and a short password are refused before the link is looked at
    expect((await api('POST', '/auth/reset-password', { body: { newPassword: NEW_PASSWORD } })).status).toBe(400);
    expect((await api('POST', '/auth/reset-password', { body: { token } })).status).toBe(400);
    expect((await postReset(token, 'short7!')).status).toBe(400);
    // all of that left the real link alone
    expect(await resetTokenKeyExists(token)).toBe(true);
    expect((await postReset(token, NEW_PASSWORD)).status).toBe(200);
  });

  test('c15: an account holds three links at once: the fourth drops the oldest; using one withdraws the rest', async ({ page }) => {
    const acct = await registerViaApi({ age: 30, label: 'c-three' });
    const links: string[] = [];
    for (let i = 0; i < 4; i += 1) {
      links.push(await requestResetLink(acct.email));
      // asking again never cancels the link that is already in the inbox
      if (i > 0) expect(await resetTokenKeyExists(links[i - 1])).toBe(true);
    }
    const ids = links.map((l) => l.split('.')[0]);
    expect(await resetPool(acct.userId)).toEqual(ids.slice(1));
    expect(await resetTokenKeyExists(links[0])).toBe(false);
    for (const t of links.slice(1)) expect(await resetTokenKeyExists(t)).toBe(true);

    // the dropped link, on the page
    await page.goto(resetLinkPath(links[0]));
    await fillReset(page, NEW_PASSWORD);
    await page.getByRole('button', { name: 'Reset password' }).click();
    await expect(page.locator('.sn-auth-status--error')).toHaveText(RESET_ERROR);

    // the second works (an older link, not the newest), and takes the other two with it
    await page.goto(resetLinkPath(links[1]));
    await fillReset(page, NEW_PASSWORD);
    await page.getByRole('button', { name: 'Reset password' }).click();
    await expect(page.locator('.sn-auth-status--success')).toContainText('Your password has been reset.');
    expect(await resetPool(acct.userId)).toHaveLength(0);
    for (const t of links) expect(await resetTokenKeyExists(t), t).toBe(false);
    expect((await postReset(links[3], 'Third-time-pass-9')).status).toBe(401);
    expect((await userLogin(acct.email, NEW_PASSWORD)).status).toBe(200);
  });

  test('c16: a reset ends every session: the old access token, the old refresh token and the browser cookie all stop', async ({ browser }) => {
    const acct = await verifiedAccount('c-sess', 30);
    const login = await userLogin(acct.email);
    expect(login.status).toBe(200);
    const oldAccess = login.body.accessToken as string;
    const oldRefresh = login.body.refreshToken as string;
    expect(oldRefresh).toBeTruthy();
    expect((await api('GET', `/users/${acct.userId}`, { token: oldAccess })).status).toBe(200);

    const ctx = await browser.newContext({ viewport: DESKTOP });
    const page = await ctx.newPage();
    await loginViaUi(page, acct.email);
    await expect(page).not.toHaveURL(/\/login/);
    const cookie = await refreshCookie(page);
    expect(cookie, 'the browser holds a refresh cookie').toBeTruthy();
    await expect.poll(() => heldAccessToken(page)).not.toBeNull();

    // access tokens are told apart by the whole second they were made in
    await new Promise((r) => setTimeout(r, 1200));
    const token = await requestResetLink(acct.email);
    expect((await postReset(token, NEW_PASSWORD)).status).toBe(200);

    expect((await api('GET', `/users/${acct.userId}`, { token: oldAccess })).status).toBe(401);
    expect((await api('POST', '/auth/refresh', { body: { refreshToken: oldRefresh } })).status).toBe(401);
    expect((await refreshWithCookie(cookie!.value)).status).toBe(401);
    // the open page finds out when it next starts: no session
    await page.goto('/');
    await expect.poll(() => heldAccessToken(page), { timeout: 15_000 }).toBeNull();
    await ctx.close();

    // and the new password gives a working session
    const fresh = await userLogin(acct.email, NEW_PASSWORD);
    expect(fresh.status).toBe(200);
    expect((await api('GET', `/users/${acct.userId}`, { token: fresh.body.accessToken })).status).toBe(200);
  });

  test('c17: a confirmed under-18: the reset is made with the minor\'s own link; the minor and the guardian are both told, the guardian with no link', async ({
    page,
  }) => {
    const minor = await verifiedAccount('c-minor', 15);
    expect(minor.guardianEmail).toBeTruthy();
    const token = await requestResetLink(minor.email);
    await page.goto(resetLinkPath(token));
    await fillReset(page, NEW_PASSWORD);
    await page.getByRole('button', { name: 'Reset password' }).click();
    await expect(page.locator('.sn-auth-status--success')).toContainText('Your password has been reset.');

    // the minor's own address
    const own = await waitForEmail(minor.email, 'password-reset-completed');
    expect(own.to.toLowerCase()).toBe(minor.email.toLowerCase());
    // the guardian: one plain notice, what happened, when, and nothing else
    const notice = await waitForEmail(minor.guardianEmail!, 'guardian-security-notice');
    expect(notice.data.summary).toBe(`The password on Quinn Player's Soccernity account was reset using the "forgot password" link.`);
    expect(notice.data.when).toBeTruthy();
    expect(Object.keys(notice.data).sort()).toEqual(['summary', 'when']);
    expect(emailsFor(minor.guardianEmail!, 'password-reset-completed')).toHaveLength(0);
    // the guardian is not sent the minor's reset link or told the new password
    expect(JSON.stringify(notice.data)).not.toContain(NEW_PASSWORD);
    expect((await userLogin(minor.email, NEW_PASSWORD)).status).toBe(200);
  });

  test('c18: an under-18 whose guardian has not answered can still reset; the unconfirmed guardian address gets no notice', async ({ page }) => {
    const minor = await registerViaApi({ age: 15, label: 'c-pending' });
    const token = await requestResetLink(minor.email);
    await page.goto(resetLinkPath(token));
    await fillReset(page, NEW_PASSWORD);
    await page.getByRole('button', { name: 'Reset password' }).click();
    await expect(page.locator('.sn-auth-status--success')).toContainText('Your password has been reset.');
    await waitForEmail(minor.email, 'password-reset-completed');
    await new Promise((r) => setTimeout(r, 1500));
    expect(emailsFor(minor.guardianEmail!, 'guardian-security-notice')).toHaveLength(0);
    expect((await userLogin(minor.email, NEW_PASSWORD)).status).toBe(200);
  });

  test('c19: an adult reset sends no guardian notice', async () => {
    const acct = await registerViaApi({ age: 30, label: 'c-adult' });
    const token = await requestResetLink(acct.email);
    expect((await postReset(token, NEW_PASSWORD)).status).toBe(200);
    await waitForEmail(acct.email, 'password-reset-completed');
    const user = await userByEmail(acct.email);
    expect(user.isMinor).toBe(false);
    expect(user.guardian).toBeNull();
  });

  test('c20: keyboard: Tab runs Password, Confirm Password, the button; Enter in the last field sends', async ({ page }) => {
    const acct = await registerViaApi({ age: 30, label: 'c-rkbd' });
    const token = await requestResetLink(acct.email);
    await page.goto(resetLinkPath(token));
    await page.getByLabel('Password', { exact: true }).focus();
    await page.keyboard.type(NEW_PASSWORD);
    await page.keyboard.press('Tab');
    await expect(page.getByLabel('Confirm Password')).toBeFocused();
    await page.keyboard.type(NEW_PASSWORD);
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Reset password' })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(page.getByLabel('Confirm Password')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('.sn-auth-status--success')).toContainText('Your password has been reset.');
    expect((await userLogin(acct.email, NEW_PASSWORD)).status).toBe(200);
  });

  test('c21: while the request is out the button is busy and cannot be pressed twice; the limit and lost-connection states show their words', async ({
    page,
  }) => {
    const acct = await registerViaApi({ age: 30, label: 'c-rbusy' });
    const token = await requestResetLink(acct.email);
    // A stand-in for the global request limit, which the harness switches off: the page's own wording for a 429.
    await page.route('**/auth/reset-password', async (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      await new Promise((r) => setTimeout(r, 1000));
      return route.fulfill({
        status: 429,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({ statusCode: 429, message: 'ThrottlerException: Too Many Requests' }),
      });
    });
    await page.goto(resetLinkPath(token));
    await fillReset(page, NEW_PASSWORD);
    await page.getByRole('button', { name: 'Reset password' }).click();
    await expect(page.getByRole('button', { name: 'Reset password' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Reset password' })).toHaveAttribute('aria-busy', 'true');
    await expect(page.locator('.sn-auth-status--error')).toHaveText(RATE_LIMITED);
    // the stand-in changed nothing on the server
    expect(await resetTokenKeyExists(token)).toBe(true);

    await page.unroute('**/auth/reset-password');
    await page.route('**/auth/reset-password', (route) => (route.request().method() === 'POST' ? route.abort() : route.continue()));
    await page.goto(resetLinkPath(token));
    await fillReset(page, NEW_PASSWORD);
    await page.getByRole('button', { name: 'Reset password' }).click();
    await expect(page.locator('.sn-auth-status--error')).toHaveText(RESET_ERROR);
    expect(await resetTokenKeyExists(token)).toBe(true);
  });

  test('c22: at 390px wide the form, the messages and the confirmation fit; targets are 44px or more', async ({ browser }) => {
    const acct = await registerViaApi({ age: 30, label: 'c-rmob' });
    const token = await requestResetLink(acct.email);
    const ctx = await browser.newContext({ viewport: MOBILE });
    const page = await ctx.newPage();
    await page.goto('/reset-password');
    await expect(page.locator('.sn-auth-status--error')).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectInsideViewport(page, page.locator('.sn-auth h1, .sn-auth p, .sn-auth a'));

    await page.goto(resetLinkPath(token));
    await expect(page.getByRole('button', { name: 'Reset password' })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectInsideViewport(page, page.locator('.sn-auth h1, .sn-auth input, .sn-auth button, .sn-auth a'));
    await expectTapTargets(page.getByLabel('Password', { exact: true }));
    await expectTapTargets(page.getByLabel('Confirm Password'));
    await expectTapTargets(page.getByRole('button', { name: 'Reset password' }));
    await expectTapTargets(page.getByRole('link', { name: 'Back to log in' }));
    await page.getByRole('button', { name: 'Reset password' }).click();
    await expect(page.locator('.sn-auth-status--error')).toBeVisible();
    await expectNoSidewaysScroll(page);
    await fillReset(page, NEW_PASSWORD);
    await page.getByRole('button', { name: 'Reset password' }).click();
    await expect(page.locator('.sn-auth-status--success')).toContainText('Your password has been reset.');
    await expectNoSidewaysScroll(page);
    await expectInsideViewport(page, page.locator('.sn-auth h1, .sn-auth p, .sn-auth a'));
    await ctx.close();
  });
});
