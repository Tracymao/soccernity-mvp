import { test, expect, type Page } from '@playwright/test';
import {
  api,
  db,
  dobForAge,
  emailsFor,
  fillAgeGate,
  heldAccessToken,
  linkPath,
  linkToken,
  loginViaUi,
  refreshCookie,
  registerViaApi,
  signUpViaUi,
  uniqueEmail,
  userByEmail,
  userLogin,
  waitForEmail,
} from '../support/helpers';
import { USER_PASSWORD, URLS } from '../support/stack';
import {
  MOBILE,
  expectNoSidewaysScroll,
  expectTapTargets,
  expectInsideViewport,
} from '../support/q4-account';
import {
  expirePendingSignup,
  linkTokenHash,
  makeSignupClub,
  pendingSignupRow,
  plantPendingSignupFor,
  postSignup,
  sentCount,
  setSignupClubDisabled,
  settleBackgroundWork,
  signupDayPassed,
  signupGapPassed,
  signupLimiterState,
  signupSetCount,
  waitForPendingSignup,
} from '../support/q4-account';

// Q4: sign-up that confirms the email address first (build register, status log 2026-12-17 "signup-verify-first"; the
// auth README section "Sign-up confirms the email address first"). Real Chrome, real API, Postgres and Redis.
//
// What the decisions say, and what each test below holds the code to:
//   * Asking to sign up creates NOTHING and starts NO session: POST /auth/register answers 202 with one body for every
//     address; the form ends on "Check your email".
//   * The account (and, for an under-18, the guardian row and the guardian's email) is made when the emailed link is used,
//     once, within 24 hours. Used, expired, unknown and already-registered links all get the same 400.
//   * An address that already has an account gets a short notice (sign in / forgot password links only), never a link that
//     changes anything. At most one email every 10 minutes and 3 in 24 hours per address, confirmation, resend and notice together.
//
// TIME WORKAROUNDS (labelled where used): the 10-minute gap and the 24-hour count of the sign-up email limiter, and the
// 24 hours of a pending sign-up, are moved by deleting the Redis key or setting the date, which is what time would do. The
// hourly sweep that deletes expired pending sign-ups cannot be waited for and is not driven here.
//
// The harness email capture records the template, the address and the link data of an email, not its subject line.

const CHECK_YOUR_EMAIL = 'Check your email';
const ACCEPTED = { message: 'Check your email to finish creating your account.' };
const GENERIC_RESEND = {
  message: 'If that email belongs to an account that still needs to be verified, a new verification link has been sent.',
};

async function confirmLink(email: string, nth = 1): Promise<string> {
  return (await waitForEmail(email, 'signup-confirm', nth)).data.link;
}
async function confirmViaApi(email: string, nth = 1) {
  return api('POST', '/auth/verify-email', { body: { token: linkToken(await confirmLink(email, nth)) } });
}
/** The age gate for an adult and the Register form, up to (not including) the Create account click. */
async function toRegisterForm(page: Page, age = 30): Promise<void> {
  await page.goto('/signup');
  await fillAgeGate(page, dobForAge(age));
  await expect(page.getByRole('heading', { name: 'Register' })).toBeVisible();
}
async function fillRegister(page: Page, email: string, password = USER_PASSWORD): Promise<void> {
  await page.getByLabel('First name').fill('Casey');
  await page.getByLabel('Last name').fill('Tester');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
}

test.describe('verify-first sign-up (Q4)', () => {
  // ------------------------------------------------------------------------------------------------------------------
  // The form, and "Check your email"
  // ------------------------------------------------------------------------------------------------------------------
  test('e1: sign-up ends on "Check your email" with no session, no account, a stored pending sign-up and a fragment link', async ({ page }) => {
    const email = uniqueEmail('e1');
    await signUpViaUi(page, { email, age: 30, expectUrl: /\/verify-email\/prompt$/ });

    await expect(page.getByRole('heading', { name: CHECK_YOUR_EMAIL })).toBeVisible();
    await expect(page.getByText(`We sent a link to ${email}.`)).toBeVisible();
    await expect(page.getByText('Your account is created once you have opened it. Then sign in to continue.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'I’ve confirmed, sign in' })).toHaveAttribute('href', '/login');
    await expect(page.getByRole('link', { name: 'Contact support' })).toHaveAttribute('href', /^mailto:support@soccernity\.com/);
    await expect(page.getByRole('alert')).toHaveCount(0);

    // No session of any kind.
    expect(await heldAccessToken(page)).toBeNull();
    expect(await refreshCookie(page)).toBeUndefined();

    // What is stored: one pending sign-up, live for about 24 hours, nothing in plain.
    const row = await waitForPendingSignup(email);
    const hoursLeft = (new Date(row.expiresAt).getTime() - Date.now()) / 3_600_000;
    expect(hoursLeft).toBeGreaterThan(23.5);
    expect(hoursLeft).toBeLessThanOrEqual(24.01);
    expect(row.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    const stored = JSON.stringify(row.payload);
    expect(stored).not.toContain(USER_PASSWORD);
    expect(row.payload.passwordHash).toMatch(/^\$argon2id\$/);
    expect(String(row.payload.dateOfBirthEncrypted)).toMatch(/^v1:/);
    expect(row.payload.guardian).toBeNull();

    // The one email: to the address, a link into the web app with the token after "#" (never in the query string).
    const mail = await waitForEmail(email, 'signup-confirm');
    expect(mail.to.toLowerCase()).toBe(email.toLowerCase());
    expect(mail.data.link).toMatch(new RegExp(`^${URLS.web}/verify-email#token=[A-Za-z0-9_-]{43}$`));
    expect(new URL(mail.data.link).search).toBe('');
    expect(linkTokenHash(linkToken(mail.data.link))).toBe(row.tokenHash);
    expect(sentCount(email, 'signup-confirm')).toBe(1);
    expect(emailsFor(email, 'verify-email')).toHaveLength(0);

    // No account, read once the work that follows the 202 has run (the row and the email above).
    expect(await userByEmail(email)).toBeNull();
    const login = await userLogin(email);
    expect(login.status).toBe(401);
  });

  test('e2: the answer to POST /auth/register is the same 202 and the same words for a new address, an existing account and a different spelling', async () => {
    const existing = await registerViaApi({ age: 30, label: 'e2x' });
    const fresh = uniqueEmail('e2n');
    const a = await postSignup({ email: fresh });
    const b = await postSignup({ email: existing.email });
    const c = await postSignup({ email: existing.email.toUpperCase() });
    for (const r of [a, b, c]) {
      expect(r.status).toBe(202);
      expect(r.body).toEqual(ACCEPTED);
    }
    // No account, no tokens, no session came out of it.
    expect(JSON.stringify(a.body)).not.toMatch(/token|userId|accessToken/i);
  });

  test('e3: Register form messages (name, address, password), nothing is created by a refused form, Enter submits, date of birth is read-only', async ({ page }) => {
    const email = uniqueEmail('e3');
    await toRegisterForm(page);
    // The date of birth the Age Gate collected is shown and cannot be edited here.
    await expect(page.getByLabel('Date of Birth')).toHaveAttribute('readonly', '');
    await expect(page.getByText('Set when you signed up and cannot be changed here.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Log in.' })).toHaveAttribute('href', '/login');

    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByRole('alert')).toHaveText('Enter your full name.');

    await page.getByLabel('First name').fill('Casey');
    await page.getByLabel('Last name').fill('Tester');
    await page.getByLabel('Email', { exact: true }).fill('not-an-address');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByRole('alert')).toHaveText('Enter a valid email address.');

    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByLabel('Password', { exact: true }).fill('short');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByRole('alert')).toHaveText('Password must be at least 8 characters.');
    await expect(page).toHaveURL(/\/signup$/);

    await settleBackgroundWork(1000);
    expect(await pendingSignupRow(email)).toBeNull();
    expect(sentCount(email, 'signup-confirm')).toBe(0);

    // Enter in the password box submits the form.
    await page.getByLabel('Password', { exact: true }).fill(USER_PASSWORD);
    await page.getByLabel('Password', { exact: true }).press('Enter');
    await expect(page).toHaveURL(/\/verify-email\/prompt$/);
    await expect(page.getByRole('heading', { name: CHECK_YOUR_EMAIL })).toBeVisible();
    await waitForPendingSignup(email);
  });

  test('e4: the API refuses a bad request before anything is stored: password, name, country, dates, guardian, club, extra fields', async () => {
    const cases: Array<{ label: string; req: Parameters<typeof postSignup>[0]; status: number; message?: RegExp; code?: string }> = [
      { label: 'short password', req: { email: uniqueEmail('e4a'), password: 'short12' }, status: 400 },
      { label: 'no name', req: { email: uniqueEmail('e4b'), displayName: '' }, status: 400 },
      { label: 'country with three letters', req: { email: uniqueEmail('e4c'), country: 'GBR' }, status: 400 },
      { label: 'date of birth in the future', req: { email: uniqueEmail('e4d'), dateOfBirth: '2999-01-01' }, status: 400, message: /real, non-future date/ },
      { label: 'under the minimum age', req: { email: uniqueEmail('e4e'), age: 4 }, status: 400, code: 'below_minimum_age', message: /Soccernity accounts start at age/ },
      { label: 'unknown field', req: { email: uniqueEmail('e4f'), extra: { role: 'superadmin' } }, status: 400 },
      { label: 'not an email', req: { email: 'a@b' }, status: 400 },
      { label: 'club that does not exist', req: { email: uniqueEmail('e4g'), clubId: '00000000-0000-4000-8000-000000000000' }, status: 404 },
      { label: 'club id that is not an id', req: { email: uniqueEmail('e4h'), clubId: 'not-a-uuid' }, status: 400 },
    ];
    for (const c of cases) {
      const res = await postSignup(c.req);
      expect(res.status, c.label).toBe(c.status);
      if (c.message) expect(JSON.stringify(res.body), c.label).toMatch(c.message);
      if (c.code) expect(res.body.code, c.label).toBe(c.code);
    }
    // A child with no guardian block, and one whose "guardian" is their own mailbox (same, +tag, upper case, Gmail dots).
    const noGuardian = await api('POST', '/auth/register', {
      body: { email: uniqueEmail('e4i'), password: USER_PASSWORD, displayName: 'Kid', dateOfBirth: dobForAge(14).iso, countryCode: 'GB' },
    });
    expect(noGuardian.status).toBe(400);
    expect(JSON.stringify(noGuardian.body)).toContain('Guardian details (name, email, relationship) are required for a declared age under 18');
    const childEmail = uniqueEmail('e4j');
    for (const guardianEmail of [childEmail, childEmail.toUpperCase(), childEmail.replace('@', '+parent@')]) {
      const res = await postSignup({ email: childEmail, age: 14, guardianEmail });
      expect(res.status, guardianEmail).toBe(400);
      expect(JSON.stringify(res.body)).toContain("The guardian email can't be your own email address.");
    }
    const gmail = await postSignup({ email: 'qa.e4k.child@gmail.com', age: 14, guardianEmail: 'qae4kchild+x@googlemail.com' });
    expect(gmail.status).toBe(400);
    // Nothing was stored and nothing was sent for any of them.
    await settleBackgroundWork(1200);
    for (const c of cases) {
      if (c.req.email.includes('@qa.soccernity.test')) {
        expect(await pendingSignupRow(c.req.email), c.label).toBeNull();
        expect(sentCount(c.req.email, 'signup-confirm'), c.label).toBe(0);
      }
    }
    expect(await pendingSignupRow(childEmail)).toBeNull();
    expect(sentCount(childEmail, 'signup-confirm')).toBe(0);
  });

  test('e5: "Check your email" keeps its address across a refresh, and is not reachable without a sign-up or a session', async ({ page }) => {
    const email = uniqueEmail('e5');
    await signUpViaUi(page, { email, age: 30, expectUrl: /\/verify-email\/prompt$/ });
    await page.reload();
    await expect(page.getByRole('heading', { name: CHECK_YOUR_EMAIL })).toBeVisible();
    await expect(page.getByText(`We sent a link to ${email}.`)).toBeVisible();
    // A fresh browser with nothing to show goes to the sign-in page.
    const ctx = await page.context().browser()!.newContext();
    const bare = await ctx.newPage();
    await bare.goto('/verify-email/prompt');
    await expect(bare).toHaveURL(/\/login$/);
    await ctx.close();
  });

  test('e6: keyboard on "Check your email": Tab reaches Sign in, Contact support, Resend; Enter on Resend answers', async ({ page }) => {
    const email = uniqueEmail('e6');
    await signUpViaUi(page, { email, age: 30, expectUrl: /\/verify-email\/prompt$/ });
    await page.getByRole('link', { name: 'I’ve confirmed, sign in' }).focus();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Contact support' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Resend verification email' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByText(GENERIC_RESEND.message)).toBeVisible();
    // Enter on the sign-in link goes to the sign-in page.
    await page.getByRole('link', { name: 'I’ve confirmed, sign in' }).focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('e7: 390px: Register, "Check your email" and "Your email is confirmed" fit; the buttons are at least 44px high', async ({ page }) => {
    const email = uniqueEmail('e7');
    await page.setViewportSize(MOBILE);
    await toRegisterForm(page);
    await expectNoSidewaysScroll(page);
    await expectInsideViewport(page, page.locator('input'));
    await fillRegister(page, email);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByRole('heading', { name: CHECK_YOUR_EMAIL })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectInsideViewport(page, page.locator('.verify-button, .verify-link-button'));
    await expectTapTargets(page.locator('.verify-button'), 44);
    await expectTapTargets(page.getByRole('button', { name: 'Resend verification email' }), 44);
    // The confirmed screen.
    await page.goto(linkPath(await confirmLink(email)));
    await expect(page.getByRole('heading', { name: 'Your email is confirmed' })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectTapTargets(page.getByRole('link', { name: 'Sign in' }), 44);
    // And the "link no longer valid" screen.
    await page.goto('about:blank');
    await page.goto('/verify-email#token=made-up-token-for-the-mobile-check');
    await expect(page.getByRole('heading', { name: /no longer valid/ })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectTapTargets(page.locator('.verify-button'), 44);
  });

  test('e8: the invitation notice on Register: a link that is not valid says so and leaves the form as it was', async ({ page }) => {
    await page.goto('/signup?invite=not-a-real-invitation');
    await fillAgeGate(page, dobForAge(30));
    await expect(page.getByRole('heading', { name: 'Register' })).toBeVisible();
    await expect(page.getByText('This invitation link has expired. You can still sign up below.')).toBeVisible();
    await expect(page.getByLabel('Email', { exact: true })).toHaveValue('');
  });

  // ------------------------------------------------------------------------------------------------------------------
  // The emailed link
  // ------------------------------------------------------------------------------------------------------------------
  test('e9: opening the link makes the verified account, starts no session, and the screen sends the person to sign in', async ({ page }) => {
    const email = uniqueEmail('e9');
    await signUpViaUi(page, { email, age: 30, expectUrl: /\/verify-email\/prompt$/ });
    const link = await confirmLink(email);

    // Loading state: the answer is held back for a moment so the "Verifying" screen can be seen (the request is the real one).
    await page.route('**/auth/verify-email', async (route) => {
      await new Promise((r) => setTimeout(r, 1500));
      await route.continue();
    });
    await page.goto(linkPath(link));
    await expect(page.getByRole('heading', { name: 'Verifying your email…' })).toBeVisible();
    await expect(page.getByRole('status', { name: 'Verifying' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Your email is confirmed' })).toBeVisible();
    await expect(page.getByText('Sign in to continue.')).toBeVisible();
    await expect(page.getByTestId('signup-club-unavailable')).toHaveCount(0);
    await page.unroute('**/auth/verify-email');

    // The token is taken out of the address bar once read.
    expect(page.url()).not.toContain('token');
    // The account exists, already verified, and no session was started.
    const user = await userByEmail(email);
    expect(user).not.toBeNull();
    expect(user.verificationStatus).toBe('verified');
    expect(user.isMinor).toBe(false);
    expect(user.guardian).toBeNull();
    expect(await heldAccessToken(page)).toBeNull();
    expect(await refreshCookie(page)).toBeUndefined();
    expect(await pendingSignupRow(email)).toBeNull();

    await page.getByRole('link', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/login$/);
    await loginViaUi(page, email);
    await expect(page).toHaveURL(/\/create-profile$/);
  });

  test('e10: the answer to the link carries no tokens and no cookie; two clicks at once make one account', async () => {
    const email = uniqueEmail('e10');
    await postSignup({ email });
    const token = linkToken(await confirmLink(email));
    const raw = () => fetch(`${URLS.api}/auth/verify-email`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token }) });
    const [x, y] = await Promise.all([raw(), raw()]);
    const statuses = [x.status, y.status].sort();
    expect(statuses).toEqual([200, 400]);
    const won = x.status === 200 ? x : y;
    const body = await won.json();
    expect(body).toEqual({ verified: true, nextStep: 'sign_in', clubUnavailable: false });
    expect(won.headers.get('set-cookie')).toBeNull();
    expect(await db().user.count({ where: { email: email.toLowerCase() } })).toBe(1);
  });

  test('e11: a link still works in the old ?token= form, and the token is taken out of the address bar', async ({ page }) => {
    const email = uniqueEmail('e11');
    await postSignup({ email });
    const token = linkToken(await confirmLink(email));
    await page.goto(`/verify-email?token=${token}`);
    await expect(page.getByRole('heading', { name: 'Your email is confirmed' })).toBeVisible();
    expect(page.url()).not.toContain(token);
    expect((await userByEmail(email)).verificationStatus).toBe('verified');
  });

  test('e12: a used, an expired, an unknown and an already-registered link all get the same answer, on the page and in the API', async ({ page }) => {
    // used
    const usedEmail = uniqueEmail('e12u');
    await postSignup({ email: usedEmail });
    const usedToken = linkToken(await confirmLink(usedEmail));
    expect((await api('POST', '/auth/verify-email', { body: { token: usedToken } })).status).toBe(200);
    const used = await api('POST', '/auth/verify-email', { body: { token: usedToken } });
    // expired (TIME WORKAROUND: the 24 hours are over)
    const expiredEmail = uniqueEmail('e12x');
    await postSignup({ email: expiredEmail });
    const expiredToken = linkToken(await confirmLink(expiredEmail));
    await waitForPendingSignup(expiredEmail);
    await expirePendingSignup(expiredEmail);
    const expired = await api('POST', '/auth/verify-email', { body: { token: expiredToken } });
    // unknown
    const unknown = await api('POST', '/auth/verify-email', { body: { token: 'QA-unknown-token-0123456789-abcdefghijklmnop' } });
    // already registered (DATABASE WORKAROUND: a live pending sign-up for an address that has an account)
    const owner = await registerViaApi({ age: 30, label: 'e12o' });
    const donor = uniqueEmail('e12d');
    await postSignup({ email: donor });
    await waitForPendingSignup(donor);
    const plantedToken = await plantPendingSignupFor(owner.email, donor);
    const planted = await api('POST', '/auth/verify-email', { body: { token: plantedToken } });

    for (const [name, r] of Object.entries({ used, expired, unknown, planted })) {
      expect(r.status, name).toBe(400);
      expect(r.body, name).toEqual(unknown.body);
    }
    expect(unknown.body.message).toBe('Invalid or expired verification token');
    // The expired and planted links made nothing, and the owner's account is as it was.
    expect(await userByEmail(expiredEmail)).toBeNull();
    expect(await pendingSignupRow(owner.email)).toBeNull();
    expect(await db().user.count({ where: { email: owner.email.toLowerCase() } })).toBe(1);
    expect((await userLogin(owner.email)).status).toBeLessThan(300);

    // The page says the same thing for each (a fresh, unspent link for each of the four screens).
    for (const token of [usedToken, expiredToken, 'QA-unknown-token-0123456789-abcdefghijklmnop']) {
      await page.goto('about:blank'); // a link opened in a new tab: a change of "#" alone would not reload the page
      await page.goto(`/verify-email#token=${token}`);
      await expect(page.getByRole('heading', { name: 'This verification link is no longer valid' })).toBeVisible();
      await expect(page.getByRole('alert')).toHaveText('This verification link is invalid or has expired.');
      await expect(page.getByRole('link', { name: 'Back to sign in' })).toHaveAttribute('href', '/login');
      await expect(page.getByRole('link', { name: 'Contact support' })).toHaveAttribute('href', /^mailto:support@soccernity\.com/);
    }
  });

  test('e13: a link with no token says so and offers a way out', async ({ page }) => {
    await page.goto('/verify-email');
    await expect(page.getByRole('heading', { name: 'This link is missing its verification token' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to sign in' })).toHaveAttribute('href', '/login');
    await expect(page.getByRole('link', { name: 'Contact support' })).toHaveAttribute('href', /^mailto:/);
  });

  test('e14: before the link is used the person cannot sign in; after it they can (sign-in page message and routing)', async ({ page }) => {
    const email = uniqueEmail('e14');
    await postSignup({ email });
    await loginViaUi(page, email);
    await expect(page.getByRole('alert')).toHaveText("That email and password don't match.");
    await expect(page).toHaveURL(/\/login$/);
    expect(await heldAccessToken(page)).toBeNull();
    const before = await api('POST', '/auth/login', { body: { email, password: USER_PASSWORD } });
    expect(before.status).toBe(401);
    expect((await confirmViaApi(email)).status).toBe(200);
    await loginViaUi(page, email);
    await expect(page).toHaveURL(/\/create-profile$/);
  });

  // ------------------------------------------------------------------------------------------------------------------
  // Under 18
  // ------------------------------------------------------------------------------------------------------------------
  test('e15: an under-18: no guardian row and no guardian email until the child confirms; then both, once; sign-in is restricted-pending', async ({ page }) => {
    const email = uniqueEmail('e15');
    const guardianEmail = uniqueEmail('e15g');
    await signUpViaUi(page, {
      email,
      age: 14,
      guardian: { name: 'Pat Guardian', email: guardianEmail, relationship: 'Parent' },
      expectUrl: /\/verify-email\/prompt$/,
    });
    await expect(page.getByRole('heading', { name: CHECK_YOUR_EMAIL })).toBeVisible();
    const row = await waitForPendingSignup(email);
    expect(row.payload.guardian).toMatchObject({ name: 'Pat Guardian', email: guardianEmail.toLowerCase(), relationship: 'Parent' });
    await waitForEmail(email, 'signup-confirm');
    await settleBackgroundWork(1200);
    expect(await userByEmail(email)).toBeNull();
    expect(await db().guardian.count({ where: { email: guardianEmail.toLowerCase() } })).toBe(0);
    expect(sentCount(guardianEmail, 'guardian-consent')).toBe(0);

    // Opening the link: the same "Your email is confirmed" screen as an adult sees.
    await page.goto(linkPath(await confirmLink(email)));
    await expect(page.getByRole('heading', { name: 'Your email is confirmed' })).toBeVisible();
    await expect(page.getByRole('heading', { name: /approval still pending/ })).toHaveCount(0);

    const user = await userByEmail(email);
    expect(user.isMinor).toBe(true);
    expect(user.verificationStatus).toBe('verified');
    expect(user.guardian.consentStatus).toBe('pending');
    expect(user.guardian.email).toBe(guardianEmail.toLowerCase());
    expect(user.guardian.relationship).toBe('Parent');
    const consent = await waitForEmail(guardianEmail, 'guardian-consent');
    expect(consent.to.toLowerCase()).toBe(guardianEmail.toLowerCase());
    expect(consent.data.link).toMatch(new RegExp(`^${URLS.web}/guardian-consent/confirm#token=`));
    expect(consent.data.withdrawalPageLink).toBe(`${URLS.web}/guardian-consent/withdraw`);
    expect(sentCount(guardianEmail, 'guardian-consent')).toBe(1);
    // The child's own sign-up address never gets a guardian email.
    expect(sentCount(email, 'guardian-consent')).toBe(0);

    await loginViaUi(page, email);
    await expect(page).toHaveURL(/\/guardian-consent$/);
    await expect(page.getByTestId('guardian-consent-pending')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Your account is waiting for approval' })).toBeVisible();
  });

  // ------------------------------------------------------------------------------------------------------------------
  // The club picked at sign-up
  // ------------------------------------------------------------------------------------------------------------------
  test('e16: a club picked at sign-up is joined when the link is used; a club disabled before then gives the one-line notice', async ({ page }) => {
    const club = await makeSignupClub(`Valoria Rovers ${Date.now().toString(36)}`);
    const joined = uniqueEmail('e16a');
    await postSignup({ email: joined, clubId: club.id });
    const ok = await confirmViaApi(joined);
    expect(ok.status).toBe(200);
    expect(ok.body.clubUnavailable).toBe(false);
    const member = await userByEmail(joined);
    expect(await db().user.count({ where: { id: member.id, clubMemberships: { some: { id: club.id } } } })).toBe(1);

    // Disabled between the request and the link.
    const gone = uniqueEmail('e16b');
    await postSignup({ email: gone, clubId: club.id });
    await waitForPendingSignup(gone);
    await setSignupClubDisabled(club.id, true);
    try {
      await page.goto(linkPath(await confirmLink(gone)));
      await expect(page.getByRole('heading', { name: 'Your email is confirmed' })).toBeVisible();
      await expect(page.getByTestId('signup-club-unavailable')).toHaveText(
        'The club you picked isn’t available any more, so your account was made without one. You can choose a club in Settings.',
      );
      const made = await userByEmail(gone);
      expect(made).not.toBeNull();
      expect(await db().user.count({ where: { id: made.id, clubMemberships: { some: { id: club.id } } } })).toBe(0);

      // A new request that names the disabled club is refused up front, and stores nothing.
      const late = uniqueEmail('e16c');
      const refused = await postSignup({ email: late, clubId: club.id });
      expect(refused.status).toBe(404);
      await settleBackgroundWork(800);
      expect(await pendingSignupRow(late)).toBeNull();
    } finally {
      await setSignupClubDisabled(club.id, false);
    }
  });

  // ------------------------------------------------------------------------------------------------------------------
  // Asking twice, resending
  // ------------------------------------------------------------------------------------------------------------------
  test('e17: asking again for the same address replaces the stored sign-up: the earlier link stops, the newer password is the one that works', async () => {
    const email = uniqueEmail('e17');
    const first = await postSignup({ email, password: 'First-pass-2026!' });
    expect(first.status).toBe(202);
    const link1 = await confirmLink(email, 1);
    const row1 = await waitForPendingSignup(email);
    await signupGapPassed(email); // TIME WORKAROUND: 10 minutes between two emails to one address
    const second = await postSignup({ email, password: 'Second-pass-2026!' });
    expect(second.status).toBe(202);
    const link2 = await confirmLink(email, 2);
    expect(link2).not.toBe(link1);
    expect(await db().pendingSignup.count({ where: { email: email.toLowerCase() } })).toBe(1);
    expect((await pendingSignupRow(email)).tokenHash).not.toBe(row1.tokenHash);

    const stale = await api('POST', '/auth/verify-email', { body: { token: linkToken(link1) } });
    expect(stale.status).toBe(400);
    const good = await api('POST', '/auth/verify-email', { body: { token: linkToken(link2) } });
    expect(good.status).toBe(200);
    expect((await api('POST', '/auth/login', { body: { email, password: 'Second-pass-2026!' } })).status).toBeLessThan(300);
    expect((await api('POST', '/auth/login', { body: { email, password: 'First-pass-2026!' } })).status).toBe(401);
  });

  test('e18: Resend on "Check your email": the same message every time, a new link only when the 10 minutes are over, and the old link stops', async ({ page }) => {
    const email = uniqueEmail('e18');
    await signUpViaUi(page, { email, age: 30, expectUrl: /\/verify-email\/prompt$/ });
    const link1 = await confirmLink(email, 1);
    const resend = page.getByRole('button', { name: 'Resend verification email' });

    // Straight away: the page says the usual thing, no second email goes out, the first link is still the live one.
    await resend.click();
    await expect(page.getByText(GENERIC_RESEND.message)).toBeVisible();
    await settleBackgroundWork();
    expect(sentCount(email, 'signup-confirm')).toBe(1);
    expect((await pendingSignupRow(email)).tokenHash).toBe(linkTokenHash(linkToken(link1)));

    await signupGapPassed(email); // TIME WORKAROUND: 10 minutes
    await resend.click();
    const link2 = await confirmLink(email, 2);
    expect(link2).not.toBe(link1);
    expect((await api('POST', '/auth/verify-email', { body: { token: linkToken(link1) } })).status).toBe(400);
    expect((await api('POST', '/auth/verify-email', { body: { token: linkToken(link2) } })).status).toBe(200);
  });

  test('e19: Resend answers on screen when the server is busy or fails (answers stubbed in the browser)', async ({ page }) => {
    const email = uniqueEmail('e19');
    await signUpViaUi(page, { email, age: 30, expectUrl: /\/verify-email\/prompt$/ });
    const resend = page.getByRole('button', { name: 'Resend verification email' });
    await page.route('**/auth/resend-verification-email', (route) =>
      route.fulfill({
        status: 429,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' }, // the page is on another origin than the API; without this the browser drops the answer
        body: JSON.stringify({ statusCode: 429, message: 'ThrottlerException' }),
      }),
    );
    await resend.click();
    await expect(page.getByRole('alert')).toHaveText('Too many requests. Please try again in a little while.');
    await page.unroute('**/auth/resend-verification-email');
    await page.route('**/auth/resend-verification-email', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({ statusCode: 500, message: 'x' }),
      }),
    );
    await resend.click();
    await expect(page.getByRole('alert')).toHaveText('Couldn’t send that just now. Please try again shortly.');
  });

  test('e20: the resend route gives one answer for a waiting sign-up, an expired one, an unknown address and a verified account, and sends nothing for the last three', async () => {
    const waiting = uniqueEmail('e20w');
    await postSignup({ email: waiting });
    await confirmLink(waiting);
    await signupGapPassed(waiting);
    const expired = uniqueEmail('e20x');
    await postSignup({ email: expired });
    await confirmLink(expired);
    await waitForPendingSignup(expired);
    await expirePendingSignup(expired); // TIME WORKAROUND: the 24 hours are over
    await signupGapPassed(expired);
    const verified = await registerViaApi({ age: 30, label: 'e20v' });
    await signupGapPassed(verified.email);
    const unknown = uniqueEmail('e20u');

    const answers = [];
    for (const to of [waiting, expired, unknown, verified.email]) {
      answers.push(await api('POST', '/auth/resend-verification-email', { body: { email: to } }));
    }
    for (const a of answers) {
      expect(a.status).toBe(200);
      expect(a.body).toEqual(GENERIC_RESEND);
    }
    expect(await waitForEmail(waiting, 'signup-confirm', 2)).toBeTruthy();
    await settleBackgroundWork();
    expect(sentCount(expired, 'signup-confirm')).toBe(1);
    expect(sentCount(unknown, 'signup-confirm')).toBe(0);
    expect(sentCount(verified.email, 'verify-email')).toBe(0);
    expect(sentCount(verified.email, 'signup-confirm')).toBe(1);
    // An expired sign-up can be asked for again, and gets a fresh link.
    await signupGapPassed(expired);
    expect((await postSignup({ email: expired })).status).toBe(202);
    await confirmLink(expired, 2);
    expect((await confirmViaApi(expired, 2)).status).toBe(200);
  });

  // ------------------------------------------------------------------------------------------------------------------
  // An address that already has an account
  // ------------------------------------------------------------------------------------------------------------------
  test('e21: an existing address: the same screen, no change to the account, and the owner gets a notice with only sign-in and forgot-password links', async ({ page }) => {
    const owner = await registerViaApi({ age: 30, label: 'e21' });
    const before = await userByEmail(owner.email);
    // The harness made this account through its own confirmation email, which the limiter counts: move the 10 minutes on.
    await signupGapPassed(owner.email); // TIME WORKAROUND
    await signUpViaUi(page, { email: owner.email, age: 30, password: 'Another-pass-2026!', expectUrl: /\/verify-email\/prompt$/ });
    await expect(page.getByRole('heading', { name: CHECK_YOUR_EMAIL })).toBeVisible();
    await expect(page.getByText(`We sent a link to ${owner.email}.`)).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);

    const notice = await waitForEmail(owner.email, 'signup-existing-account');
    expect(notice.to.toLowerCase()).toBe(owner.email.toLowerCase());
    expect(Object.keys(notice.data).sort()).toEqual(['resetLink', 'signInLink']);
    expect(notice.data.signInLink).toBe(`${URLS.web}/login`);
    expect(notice.data.resetLink).toBe(`${URLS.web}/forgot-password`);
    expect(JSON.stringify(notice.data)).not.toMatch(/token|verify-email/i);
    // No confirmation link and no stored sign-up; the account is exactly as it was and the old password still works.
    expect(sentCount(owner.email, 'signup-confirm')).toBe(1);
    expect(await pendingSignupRow(owner.email)).toBeNull();
    const after = await userByEmail(owner.email);
    expect(after.passwordHash).toBe(before.passwordHash);
    expect(after.displayName).toBe(before.displayName);
    expect(await db().user.count({ where: { email: owner.email.toLowerCase() } })).toBe(1);
    expect((await userLogin(owner.email)).status).toBeLessThan(300);
    expect((await api('POST', '/auth/login', { body: { email: owner.email, password: 'Another-pass-2026!' } })).status).toBe(401);

    // The two links in the notice go where they say.
    await page.goto(linkPath(notice.data.signInLink));
    await expect(page).toHaveURL(/\/login$/);
    await page.goto(linkPath(notice.data.resetLink));
    await expect(page).toHaveURL(/\/forgot-password$/);
  });

  test('e22: the notice is sent for another spelling of the address, and an under-18 request for an existing address is the same', async () => {
    const owner = await registerViaApi({ age: 30, label: 'e22' });
    await signupGapPassed(owner.email);
    const up = await postSignup({ email: owner.email.toUpperCase() });
    expect(up.status).toBe(202);
    await waitForEmail(owner.email, 'signup-existing-account', 1);
    await signupGapPassed(owner.email);
    const kid = await postSignup({ email: owner.email, age: 14 });
    expect(kid.status).toBe(202);
    expect(kid.body).toEqual(ACCEPTED);
    await waitForEmail(owner.email, 'signup-existing-account', 2);
    // No guardian email for the guardian typed into a request that went nowhere.
    await settleBackgroundWork();
    expect(sentCount(kid.guardianEmail!, 'guardian-consent')).toBe(0);
    expect(await db().guardian.count({ where: { email: kid.guardianEmail!.toLowerCase() } })).toBe(0);
  });

  // ------------------------------------------------------------------------------------------------------------------
  // Per-address timing
  // ------------------------------------------------------------------------------------------------------------------
  test('e23: one email every 10 minutes and 3 in 24 hours per address, counting confirmation, resend and sign-up again together; a refusal records nothing and answers the same', async () => {
    const email = uniqueEmail('e23');
    const other = uniqueEmail('e23o');

    // Email 1.
    expect((await postSignup({ email })).status).toBe(202);
    const link1 = await confirmLink(email, 1);
    const afterFirst = await signupLimiterState(email);
    expect(afterFirst.count).toBe(1);
    expect(afterFirst.gapSeconds).toBeGreaterThan(500);
    expect(afterFirst.gapSeconds).toBeLessThanOrEqual(600);
    expect(afterFirst.countSeconds).toBeGreaterThan(86_000);
    expect(afterFirst.countSeconds).toBeLessThanOrEqual(86_400);

    // Straight away, in two spellings: the same answer, no email, the stored sign-up and its link unchanged, nothing counted.
    const again = await postSignup({ email, password: 'Different-pass-2026!' });
    const upper = await postSignup({ email: email.toUpperCase() });
    expect(again.body).toEqual(ACCEPTED);
    expect(upper.body).toEqual(ACCEPTED);
    const refusedResend = await api('POST', '/auth/resend-verification-email', { body: { email } });
    expect(refusedResend.status).toBe(200);
    expect(refusedResend.body).toEqual(GENERIC_RESEND);
    await settleBackgroundWork();
    expect(sentCount(email, 'signup-confirm')).toBe(1);
    expect((await pendingSignupRow(email)).tokenHash).toBe(linkTokenHash(linkToken(link1)));
    expect((await signupLimiterState(email)).count).toBe(1);

    // Another address is not held back by it.
    expect((await postSignup({ email: other })).status).toBe(202);
    await confirmLink(other, 1);

    // Email 2 (sign up again) and email 3 (resend), each after the 10 minutes.
    await signupGapPassed(email); // TIME WORKAROUND
    await postSignup({ email });
    await confirmLink(email, 2);
    await signupGapPassed(email);
    expect((await api('POST', '/auth/resend-verification-email', { body: { email } })).status).toBe(200);
    const link3 = await confirmLink(email, 3);
    expect((await signupLimiterState(email)).count).toBe(3);

    // The fourth, ten minutes on: refused, whichever way it is asked for; same answers; nothing recorded.
    await signupGapPassed(email);
    const fourthSignup = await postSignup({ email });
    const fourthResend = await api('POST', '/auth/resend-verification-email', { body: { email } });
    expect(fourthSignup.status).toBe(202);
    expect(fourthSignup.body).toEqual(ACCEPTED);
    expect(fourthResend.body).toEqual(GENERIC_RESEND);
    await settleBackgroundWork();
    expect(sentCount(email, 'signup-confirm')).toBe(3);
    expect((await signupLimiterState(email)).count).toBe(3);
    expect((await pendingSignupRow(email)).tokenHash).toBe(linkTokenHash(linkToken(link3)));
    // The link that is live still works.
    expect((await api('POST', '/auth/verify-email', { body: { token: linkToken(link3) } })).status).toBe(200);

    // 24 hours later (TIME WORKAROUND): the count starts again, so the same kind of request sends again. The account now exists,
    // so what is sent is the notice, and it counts.
    await signupDayPassed(email);
    await signupGapPassed(email);
    await postSignup({ email });
    await waitForEmail(email, 'signup-existing-account', 1);
    expect((await signupLimiterState(email)).count).toBe(1);
  });

  test('e24: the notice for an existing account counts in the same 3 a day, with the confirmation that made the account', async () => {
    const owner = await registerViaApi({ age: 30, label: 'e24' });
    expect((await signupLimiterState(owner.email)).count).toBe(1); // the confirmation email that made the account
    await signupGapPassed(owner.email);
    await postSignup({ email: owner.email });
    await waitForEmail(owner.email, 'signup-existing-account', 1);
    // Straight away again: inside the 10 minutes, no second notice.
    await postSignup({ email: owner.email });
    await settleBackgroundWork();
    expect(sentCount(owner.email, 'signup-existing-account')).toBe(1);
    await signupGapPassed(owner.email);
    await postSignup({ email: owner.email });
    await waitForEmail(owner.email, 'signup-existing-account', 2);
    expect((await signupLimiterState(owner.email)).count).toBe(3);
    // The third is spent: a fourth request, ten minutes on, gets the same 202 and no email.
    await signupGapPassed(owner.email);
    const refused = await postSignup({ email: owner.email });
    expect(refused.status).toBe(202);
    expect(refused.body).toEqual(ACCEPTED);
    await settleBackgroundWork();
    expect(sentCount(owner.email, 'signup-existing-account')).toBe(2);
    expect((await signupLimiterState(owner.email)).count).toBe(3);
    // Setting the count by hand to the limit gives the same refusal for an address with no history.
    const fresh = uniqueEmail('e24f');
    await signupSetCount(fresh, 3);
    expect((await postSignup({ email: fresh })).status).toBe(202);
    await settleBackgroundWork();
    expect(sentCount(fresh, 'signup-confirm')).toBe(0);
    expect(await pendingSignupRow(fresh)).toBeNull();
  });
});
