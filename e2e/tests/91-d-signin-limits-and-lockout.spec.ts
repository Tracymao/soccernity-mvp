import { test, expect, type Page } from '@playwright/test';
import {
  emailsFor,
  heldAccessToken,
  linkPath,
  linkToken,
  registerViaApi,
  uniqueEmail,
  userByEmail,
  verifiedAccount,
  waitForEmail,
} from '../support/helpers';
import { USER_PASSWORD } from '../support/stack';
import {
  MOBILE,
  SIGN_IN_LIMITS_ENV,
  SIGN_IN_WRONG_PASSWORD,
  clientIp,
  expectInsideViewport,
  expectNoSidewaysScroll,
  failedSignIn,
  lockoutLinkId,
  postReset,
  rawPost,
  requestResetLink,
  resetLinkPath,
  resetLinkTtlMs,
  resetPool,
  resetTokenKeyExists,
  restartApiWithEnv,
  restoreApi,
  signInFrom,
} from '../support/q4-account';

// QA-Q4, file d: sign-in limits and the lockout recovery link.
//
// The harness switches these limits off for the whole suite, so this file restarts the real API with the real numbers
// (5 wrong passwords per account and address in 15 minutes, 20 per account in a day, 3 forgot-password requests per
// address per hour) and puts the usual stack back afterwards. It is one serial group, so the restart happens once.
// TRUST_PROXY_HOPS=1 lets a request name its own client address, so the account-wide ceiling is reached from four
// addresses (20 wrong passwords in all) instead of from one. Every test uses its own account and its own addresses.
//
// What cannot be reached here: the fifteen-minute and one-day windows running out (Redis time does not move with the
// API's test clock), and the per-address ceiling of 60 sign-ins in 10 minutes (it would take 60 requests; the harness
// value is kept).

const NEW_PASSWORD = 'Brand-new-pass-77';
const TOO_MANY = 'Too many sign-in attempts. Please wait a little while and try again.';
const NO_MATCH = "That email and password don't match.";
const RATE_LIMITED = /Too many requests\. Please wait a little while and try again\./;

const LOCK_BODY = { statusCode: 429, message: 'ThrottlerException: Too Many Requests' };

/** `n` wrong passwords from one address; each must be the plain 401. */
async function wrongPasswords(email: string, ip: string, n: number): Promise<void> {
  for (let i = 0; i < n; i += 1) {
    const res = await failedSignIn(email, ip);
    expect(res.status, `wrong password ${i + 1}`).toBe(401);
  }
}

async function uiSignInAttempt(page: Page, password: string): Promise<void> {
  await page.getByLabel('Password', { exact: true }).fill(password);
  await Promise.all([
    page.waitForResponse((r) => r.url().includes('/auth/login') && r.request().method() === 'POST'),
    page.getByRole('button', { name: /^Log ?in$/i }).click(),
  ]);
}

test.describe.serial('91-d sign-in limits and the lockout recovery link', () => {
  test.beforeAll(async () => {
    test.setTimeout(240_000);
    await restartApiWithEnv(SIGN_IN_LIMITS_ENV);
  });
  test.afterAll(async () => {
    test.setTimeout(240_000);
    await restoreApi();
  });

  test('d1: the fifth wrong password starts the lock and sends one email; the sixth sign-in is refused, even with the right password', async () => {
    const acct = await registerViaApi({ age: 30, label: 'd-lock' });
    const other = await registerViaApi({ age: 30, label: 'd-lock-other' });
    const ip = clientIp(1, 1);

    await wrongPasswords(acct.email, ip, 4);
    // a right password in between is let in, and is not counted against the five
    const ok = await signInFrom(acct.email, USER_PASSWORD, ip);
    expect(ok.status).toBe(200);
    expect(emailsFor(acct.email, 'login-lockout-notice')).toHaveLength(0);

    // the fifth wrong password is still the plain 401 and starts the lock
    const fifth = await failedSignIn(acct.email, ip);
    expect(fifth.status).toBe(401);
    expect(fifth.body.message).toBe('Invalid credentials');

    const mail = await waitForEmail(acct.email, 'login-lockout-notice');
    expect(mail.to.toLowerCase()).toBe(acct.email.toLowerCase());
    expect(Object.keys(mail.data)).toEqual(['link']);
    const url = new URL(mail.data.link);
    expect(url.pathname).toBe('/reset-password');
    expect(url.searchParams.get('token')).toBeTruthy();

    // sixth: refused, even right; the body is the plain too-many-requests answer and says when to come back
    const sixth = await rawPost('/auth/login', { email: acct.email, password: USER_PASSWORD }, ip);
    expect(sixth.status).toBe(429);
    expect(sixth.body).toEqual(LOCK_BODY);
    const wait = Number(sixth.retryAfter);
    expect(Number.isInteger(wait)).toBe(true);
    expect(wait).toBeGreaterThan(0);
    expect(wait).toBeLessThanOrEqual(15 * 60);
    // a wrong one is refused the same way and does not push the lock further out
    const seventh = await rawPost('/auth/login', { email: acct.email, password: SIGN_IN_WRONG_PASSWORD }, ip);
    expect(seventh.status).toBe(429);
    expect(Number(seventh.retryAfter)).toBeLessThanOrEqual(wait);

    // only one email for the lock, and the lock is only for this account on this address
    await new Promise((r) => setTimeout(r, 1500));
    expect(emailsFor(acct.email, 'login-lockout-notice')).toHaveLength(1);
    expect((await signInFrom(acct.email, USER_PASSWORD, clientIp(1, 2))).status).toBe(200);
    expect((await signInFrom(other.email, USER_PASSWORD, ip)).status).toBe(200);
    expect(emailsFor(other.email, 'login-lockout-notice')).toHaveLength(0);
    // the account itself is untouched
    expect((await userByEmail(acct.email)).accountStatus).toBe('active');
  });

  test('d2: an address nobody registered gets the same answers and no email, so the lock cannot be used to find accounts', async () => {
    const known = await registerViaApi({ age: 30, label: 'd-same' });
    const unknown = uniqueEmail('d-nobody');
    const ipA = clientIp(2, 1);
    const ipB = clientIp(2, 2);

    const knownAnswers = [];
    const unknownAnswers = [];
    for (let i = 0; i < 5; i += 1) {
      knownAnswers.push(await failedSignIn(known.email, ipA));
      unknownAnswers.push(await failedSignIn(unknown, ipB));
    }
    expect(unknownAnswers.map((a) => [a.status, a.body])).toEqual(knownAnswers.map((a) => [a.status, a.body]));
    const k = await rawPost('/auth/login', { email: known.email, password: USER_PASSWORD }, ipA);
    const u = await rawPost('/auth/login', { email: unknown, password: USER_PASSWORD }, ipB);
    expect(k.status).toBe(429);
    expect(u.status).toBe(429);
    expect(u.body).toEqual(k.body);
    expect(u.retryAfter).not.toBeNull();
    expect(k.retryAfter).not.toBeNull();

    await waitForEmail(known.email, 'login-lockout-notice');
    await new Promise((r) => setTimeout(r, 1500));
    expect(emailsFor(unknown, 'login-lockout-notice')).toHaveLength(0);
    expect(await userByEmail(unknown)).toBeNull();
  });

  test('d3: on the sign-in page: wrong passwords say they do not match; once locked the page says too many attempts and nothing signs in', async ({
    page,
  }) => {
    const acct = await registerViaApi({ age: 30, label: 'd-ui' });
    await page.goto('/login');
    await page.getByLabel('Email').fill(acct.email);
    for (let i = 0; i < 5; i += 1) {
      await uiSignInAttempt(page, SIGN_IN_WRONG_PASSWORD);
      await expect(page.locator('.sn-login__error')).toHaveText(NO_MATCH);
    }
    // the right password now gets the lock message, in the same place, and the person stays on the page
    await uiSignInAttempt(page, USER_PASSWORD);
    await expect(page.locator('.sn-login__error')).toHaveText(TOO_MANY);
    await expect(page).toHaveURL(/\/login$/);
    expect(await heldAccessToken(page)).toBeNull();
    // the message promises no duration and no email
    await expect(page.locator('.sn-login__error')).not.toContainText(/minute|hour|email/i);
    await waitForEmail(acct.email, 'login-lockout-notice');

    // the way out is on the page, and the sign-in lock does not stop a person asking for a reset link
    await page.getByRole('link', { name: 'Forgot Password?' }).click();
    await expect(page).toHaveURL(/\/forgot-password$/);
    await page.getByLabel('Email').fill(acct.email);
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
    expect(await resetPool((await userByEmail(acct.email)).id)).toHaveLength(1);
  });

  test('d4: the lock message at 390px wide fits the screen', async ({ browser }) => {
    const acct = await registerViaApi({ age: 30, label: 'd-uimob' });
    const ctx = await browser.newContext({ viewport: MOBILE });
    const page = await ctx.newPage();
    await page.goto('/login');
    await page.getByLabel('Email').fill(acct.email);
    for (let i = 0; i < 5; i += 1) await uiSignInAttempt(page, SIGN_IN_WRONG_PASSWORD);
    await uiSignInAttempt(page, USER_PASSWORD);
    await expect(page.locator('.sn-login__error')).toHaveText(TOO_MANY);
    await expectNoSidewaysScroll(page);
    await expectInsideViewport(page, page.locator('.sn-login__error, .sn-login__submit, .sn-login__input'));
    await ctx.close();
  });

  test('d5: the emailed link unlocks the account at once: new password, the lock and the counters are cleared, a later lock gets its own email', async ({
    page,
  }) => {
    const acct = await registerViaApi({ age: 30, label: 'd-link' });
    const ip = clientIp(5, 1);
    await wrongPasswords(acct.email, ip, 5);
    expect((await signInFrom(acct.email, USER_PASSWORD, ip)).status).toBe(429);

    const mail = await waitForEmail(acct.email, 'login-lockout-notice', 1);
    const token = linkToken(mail.data.link);
    // valid for the lock window, never shorter than an ordinary reset link (an hour)
    const ttl = await resetLinkTtlMs(token);
    expect(ttl).toBeGreaterThan(55 * 60_000);
    expect(ttl).toBeLessThanOrEqual(60 * 60_000);
    // it sits in its own place, not among the three "forgot password" links
    expect(await lockoutLinkId(acct.userId, 'pair')).toBe(token.split('.')[0]);
    expect(await resetPool(acct.userId)).toHaveLength(0);

    // use it on the page
    await page.goto(linkPath(mail.data.link));
    await page.getByLabel('Password', { exact: true }).fill(NEW_PASSWORD);
    await page.getByLabel('Confirm Password').fill(NEW_PASSWORD);
    await page.getByRole('button', { name: 'Reset password' }).click();
    await expect(page.locator('.sn-auth-status--success')).toContainText('Your password has been reset.');
    expect(await resetTokenKeyExists(token)).toBe(false);
    expect(await lockoutLinkId(acct.userId, 'pair')).toBeNull();
    await waitForEmail(acct.email, 'password-reset-completed');

    // the link works once
    await page.goto(linkPath(mail.data.link));
    await page.getByLabel('Password', { exact: true }).fill('Another-pass-123');
    await page.getByLabel('Confirm Password').fill('Another-pass-123');
    await page.getByRole('button', { name: 'Reset password' }).click();
    await expect(page.locator('.sn-auth-status--error')).toContainText('We couldn');
    expect((await postReset(token, 'Another-pass-123')).status).toBe(401);

    // from the very address that was locked, the new password signs in and the old one is a plain 401, not a lock
    expect((await signInFrom(acct.email, NEW_PASSWORD, ip)).status).toBe(200);
    expect((await failedSignIn(acct.email, ip, USER_PASSWORD)).status).toBe(401);

    // the counters started again: four more wrong ones (five in all) lock it again, and that lock sends its own email
    await wrongPasswords(acct.email, ip, 4);
    const second = await waitForEmail(acct.email, 'login-lockout-notice', 2);
    expect(linkToken(second.data.link)).not.toBe(token);
    expect((await signInFrom(acct.email, NEW_PASSWORD, ip)).status).toBe(429);
  });

  test('d6: the lockout link is not a "forgot password" link: it does not use up the three requests an hour, and asking cannot replace it', async () => {
    const acct = await registerViaApi({ age: 30, label: 'd-pool' });
    const ip = clientIp(6, 1);
    await wrongPasswords(acct.email, ip, 5);
    const mail = await waitForEmail(acct.email, 'login-lockout-notice');
    const lockToken = linkToken(mail.data.link);
    const lockId = lockToken.split('.')[0];

    // three requests all get the usual answer; the fourth is refused with a wait; the emailed lock link was not one of the three
    const answers = [];
    for (let i = 0; i < 4; i += 1) answers.push(await rawPost('/auth/forgot-password', { email: acct.email }));
    expect(answers.slice(0, 3).map((a) => a.status)).toEqual([200, 200, 200]);
    expect(answers[3].status).toBe(429);
    expect(answers[3].body).toEqual(LOCK_BODY);
    expect(Number(answers[3].retryAfter)).toBeGreaterThan(0);
    expect(Number(answers[3].retryAfter)).toBeLessThanOrEqual(3600);

    // three links in the pool; the refused fourth made none; the lock link is untouched
    expect(await resetPool(acct.userId)).toHaveLength(3);
    expect(await lockoutLinkId(acct.userId, 'pair')).toBe(lockId);
    expect(await resetTokenKeyExists(lockToken)).toBe(true);

    // using the lock link sets the password, unlocks, and withdraws the three ordinary links too
    expect((await postReset(lockToken, NEW_PASSWORD)).status).toBe(200);
    expect(await resetPool(acct.userId)).toHaveLength(0);
    expect((await signInFrom(acct.email, NEW_PASSWORD, ip)).status).toBe(200);
  });

  test('d7: three forgot-password requests an hour for one address, whether or not it has an account, however it is written; the page says wait', async ({
    page,
  }) => {
    const acct = await registerViaApi({ age: 30, label: 'd-cap' });
    const unknown = uniqueEmail('d-capnobody');
    for (const address of [acct.email, unknown]) {
      for (let i = 0; i < 3; i += 1) {
        const res = await rawPost('/auth/forgot-password', { email: address });
        expect(res.status, `${address} request ${i + 1}`).toBe(200);
      }
    }
    // a different spelling of the same address shares the count
    const variant = await rawPost('/auth/forgot-password', { email: acct.email.toUpperCase() });
    expect(variant.status).toBe(429);
    const unknownVariant = await rawPost('/auth/forgot-password', { email: unknown.toUpperCase() });
    expect(unknownVariant.status).toBe(429);
    // one account in the other's place is not held back
    const free = await registerViaApi({ age: 30, label: 'd-capfree' });
    expect((await rawPost('/auth/forgot-password', { email: free.email })).status).toBe(200);
    // the refused request made no link
    expect(await resetPool(acct.userId)).toHaveLength(3);

    // the page
    for (const address of [acct.email, unknown]) {
      await page.goto('/forgot-password');
      await page.getByLabel('Email').fill(address);
      await page.getByRole('button', { name: 'Send reset link' }).click();
      await expect(page.locator('.sn-auth-status--error')).toHaveText(RATE_LIMITED);
      await expect(page.getByRole('heading', { name: 'Forgot your password?' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Send reset link' })).toBeEnabled();
    }
    expect(await resetPool(acct.userId)).toHaveLength(3);
  });

  test('d8: reactivate-account and delete-inactive-account spend the same five wrong passwords as sign-in', async () => {
    const acct = await registerViaApi({ age: 30, label: 'd-shared' });
    const ip = clientIp(8, 1);
    const post = (route: string, password: string) => rawPost(route, { email: acct.email, password }, ip);

    expect((await post('/auth/login', SIGN_IN_WRONG_PASSWORD)).status).toBe(401);
    expect((await post('/auth/login', SIGN_IN_WRONG_PASSWORD)).status).toBe(401);
    expect((await post('/auth/reactivate-account', SIGN_IN_WRONG_PASSWORD)).status).toBe(401);
    expect((await post('/auth/reactivate-account', SIGN_IN_WRONG_PASSWORD)).status).toBe(401);
    expect(emailsFor(acct.email, 'login-lockout-notice')).toHaveLength(0);
    // the fifth, on the third route, starts the lock
    expect((await post('/auth/delete-inactive-account', SIGN_IN_WRONG_PASSWORD)).status).toBe(401);
    await waitForEmail(acct.email, 'login-lockout-notice');

    // now all three routes are refused, even with the right password
    for (const route of ['/auth/login', '/auth/reactivate-account', '/auth/delete-inactive-account']) {
      const res = await post(route, USER_PASSWORD);
      expect(res.status, route).toBe(429);
      expect(res.body, route).toEqual(LOCK_BODY);
      expect(res.retryAfter, route).not.toBeNull();
    }
    // and none of that touched the account
    const user = await userByEmail(acct.email);
    expect(user.accountStatus).toBe('active');
    expect(user.pendingDeletionAt).toBeNull();
  });

  test('d9: twenty wrong passwords for one account, from four addresses, lock it everywhere with its own email; a normal reset clears that ceiling only', async () => {
    const acct = await registerViaApi({ age: 30, label: 'd-ceil' });
    const ips = [1, 2, 3, 4].map((n) => clientIp(9, n));
    const spare = clientIp(9, 9);

    // the first address spends its five: the pair lock and its email
    await wrongPasswords(acct.email, ips[0], 5);
    const pairMail = await waitForEmail(acct.email, 'login-lockout-notice', 1);
    // the next two spend theirs: locked on their own addresses, but no further email while the first link is live
    await wrongPasswords(acct.email, ips[1], 5);
    await wrongPasswords(acct.email, ips[2], 5);
    await new Promise((r) => setTimeout(r, 1500));
    expect(emailsFor(acct.email, 'login-lockout-notice')).toHaveLength(1);
    // the twentieth in all spends the account-wide ceiling: a second email, for that lock
    expect((await signInFrom(acct.email, USER_PASSWORD, spare)).status).toBe(200);
    await wrongPasswords(acct.email, ips[3], 5);
    const ceilingMail = await waitForEmail(acct.email, 'login-lockout-notice', 2);
    const pairToken = linkToken(pairMail.data.link);
    const ceilingToken = linkToken(ceilingMail.data.link);
    expect(ceilingToken).not.toBe(pairToken);
    expect(new URL(ceilingMail.data.link).pathname).toBe('/reset-password');
    expect(await lockoutLinkId(acct.userId, 'ceiling')).toBe(ceilingToken.split('.')[0]);
    expect(await lockoutLinkId(acct.userId, 'pair')).toBe(pairToken.split('.')[0]);
    // the pair link lives about an hour; the ceiling link about a day
    const pairTtl = await resetLinkTtlMs(pairToken);
    const ceilingTtl = await resetLinkTtlMs(ceilingToken);
    expect(pairTtl).toBeLessThanOrEqual(60 * 60_000);
    expect(ceilingTtl).toBeGreaterThan(23 * 3600_000);
    expect(ceilingTtl).toBeLessThanOrEqual(24 * 3600_000);

    // a fresh address, the right password: refused, and the wait is the long one (the day's ceiling, not the 15 minutes)
    const refused = await rawPost('/auth/login', { email: acct.email, password: USER_PASSWORD }, spare);
    expect(refused.status).toBe(429);
    expect(refused.body).toEqual(LOCK_BODY);
    expect(Number(refused.retryAfter)).toBeGreaterThan(15 * 60);
    expect(Number(refused.retryAfter)).toBeLessThanOrEqual(24 * 3600);
    // nobody else is affected
    const bystander = await registerViaApi({ age: 30, label: 'd-ceilby' });
    expect((await signInFrom(bystander.email, USER_PASSWORD, spare)).status).toBe(200);

    // An ordinary "forgot password" reset: clears the ceiling, so a fresh address signs in with the new password ...
    const ordinary = await requestResetLink(acct.email);
    expect((await postReset(ordinary, NEW_PASSWORD)).status).toBe(200);
    expect((await signInFrom(acct.email, NEW_PASSWORD, spare)).status).toBe(200);
    // ... but the address that spent its five is still inside its own fifteen minutes
    expect((await signInFrom(acct.email, NEW_PASSWORD, ips[0])).status).toBe(429);
    // and a password reset withdraws both lockout links, so they no longer work
    expect((await postReset(pairToken, 'Another-pass-123')).status).toBe(401);
    expect((await postReset(ceilingToken, 'Another-pass-123')).status).toBe(401);
    expect(await lockoutLinkId(acct.userId, 'ceiling')).toBeNull();
    expect(await lockoutLinkId(acct.userId, 'pair')).toBeNull();
  });

  test('d10: an under-18: the lock email goes to the minor\'s own address, the confirmed guardian gets a plain notice with no link', async () => {
    const minor = await verifiedAccount('d-minor', 15);
    const ip = clientIp(10, 1);
    await wrongPasswords(minor.email, ip, 5);

    const own = await waitForEmail(minor.email, 'login-lockout-notice');
    expect(own.to.toLowerCase()).toBe(minor.email.toLowerCase());
    expect(new URL(own.data.link).pathname).toBe('/reset-password');
    const notice = await waitForEmail(minor.guardianEmail!, 'guardian-security-notice');
    expect(notice.data.summary).toBe(
      "Sign-in to Quinn Player's Soccernity account was temporarily locked after several incorrect password attempts.",
    );
    expect(Object.keys(notice.data).sort()).toEqual(['summary', 'when']);
    // the guardian is never sent the reset link
    await new Promise((r) => setTimeout(r, 1000));
    expect(emailsFor(minor.guardianEmail!, 'login-lockout-notice')).toHaveLength(0);

    // the minor unlocks with the link; the guardian is told of the reset as well
    expect((await postReset(linkToken(own.data.link), NEW_PASSWORD)).status).toBe(200);
    const second = await waitForEmail(minor.guardianEmail!, 'guardian-security-notice', 2);
    expect(second.data.summary).toBe(`The password on Quinn Player's Soccernity account was reset using the "forgot password" link.`);
    expect((await signInFrom(minor.email, NEW_PASSWORD, ip)).status).toBe(200);
  });

  test('d11: an under-18 whose guardian has not answered: the lock email goes to the minor and the guardian address is told nothing', async () => {
    const minor = await registerViaApi({ age: 15, label: 'd-pendmin' });
    const ip = clientIp(11, 1);
    await wrongPasswords(minor.email, ip, 5);
    await waitForEmail(minor.email, 'login-lockout-notice');
    await new Promise((r) => setTimeout(r, 1500));
    expect(emailsFor(minor.guardianEmail!, 'guardian-security-notice')).toHaveLength(0);
    expect(emailsFor(minor.guardianEmail!, 'login-lockout-notice')).toHaveLength(0);
    expect((await signInFrom(minor.email, USER_PASSWORD, ip)).status).toBe(429);
  });

  test('d12: the lock page links lead somewhere useful: the lock email link opens the reset page with the form (not the "missing link" message)', async ({
    page,
  }) => {
    const acct = await registerViaApi({ age: 30, label: 'd-open' });
    await wrongPasswords(acct.email, clientIp(12, 1), 5);
    const mail = await waitForEmail(acct.email, 'login-lockout-notice');
    // opening the link changes nothing; only the button does
    await page.goto(linkPath(mail.data.link));
    await expect(page.getByRole('button', { name: 'Reset password' })).toBeVisible();
    await expect(page.locator('.sn-auth-status--error')).toHaveCount(0);
    expect(await resetTokenKeyExists(linkToken(mail.data.link))).toBe(true);
    expect((await signInFrom(acct.email, USER_PASSWORD, clientIp(12, 1))).status).toBe(429);
    // the same link written the way the reset page reads it
    expect(linkPath(mail.data.link)).toBe(resetLinkPath(linkToken(mail.data.link)));
  });
});
