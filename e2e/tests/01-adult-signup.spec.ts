import { test, expect } from '@playwright/test';
import {
  clearBrowserSession,
  expectVerifyScreen,
  heldAccessToken,
  linkPath,
  loginViaUi,
  signUpViaUi,
  uniqueEmail,
  uniqueUsername,
  userByEmail,
  waitForEmail,
  ownHeading,
} from '../support/helpers';

// Adult: Age Gate -> Register -> confirm the emailed link -> sign in -> Create Profile -> Club Picker -> Community.
test.describe.serial('adult sign-up', () => {
  const email = uniqueEmail('adult');
  const username = uniqueUsername('adult');

  // CH-H58: since #1327 asking to sign up creates NOTHING and starts no session. The form ends on "Check your email", and
  // the account exists only once the emailed confirmation link is opened; the person then signs in.
  test('sign-up ends on "Check your email" and creates no account yet', async ({ page }) => {
    await signUpViaUi(page, { email, age: 30, expectUrl: /\/verify-email\/prompt$/ });
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
    await expect(page.getByText(`We sent a link to ${email}.`)).toBeVisible();
    await expect(page.getByRole('link', { name: 'I’ve confirmed, sign in' })).toHaveAttribute('href', '/login');

    expect(await userByEmail(email)).toBeNull();
    expect(await heldAccessToken(page)).toBeNull();
    await waitForEmail(email, 'signup-confirm');
  });

  test('the confirmation email carries a working link to the web app; opening it creates the verified account, no guardian row', async ({
    page,
  }, testInfo) => {
    const mail = await waitForEmail(email, 'signup-confirm');
    expect(mail.data.link).toMatch(/^http:\/\/localhost:5273\/verify-email[#?]/);
    await page.goto(linkPath(mail.data.link));
    await expectVerifyScreen(page, 'Your email is confirmed', testInfo);
    await expect(page.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
    // CH-H58: no club was picked, so no "club isn't available" line.
    await expect(page.getByTestId('signup-club-unavailable')).toHaveCount(0);

    const user = await userByEmail(email);
    expect(user.isMinor).toBe(false);
    expect(user.isUnder16).toBe(false);
    expect(user.guardian).toBeNull();
    expect(user.verificationStatus).toBe('verified');
    // The DOB must be stored encrypted, never as a plain date.
    expect(String(user.dateOfBirth)).toMatch(/^v1:/);
  });

  test('a confirmation link cannot be used twice', async ({ page }) => {
    const mail = await waitForEmail(email, 'signup-confirm');
    await page.goto(linkPath(mail.data.link));
    await expect(page.getByRole('heading', { name: /no longer valid/ })).toBeVisible();
  });

  test('"continue" routes an adult with no username to Create Profile (session survives the verify visit)', async ({
    page,
  }) => {
    // The verify page is public; log in so the session exists.
    await loginViaUi(page, email);
    await expect(page).toHaveURL(/\/create-profile$/);
    await expect(ownHeading(page, { name: 'Create your profile' })).toBeVisible();
  });

  test('Create Profile sets a username and goes on to the club picker, then Community', async ({ page }) => {
    await loginViaUi(page, email);
    await expect(page).toHaveURL(/\/create-profile$/);
    // The form prefills the names after it first renders; Continue before that says "Enter your full name."
    await expect(page.getByLabel('First name')).not.toHaveValue('');
    await page.getByLabel('Username').fill(username);
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page).toHaveURL(/\/signup\/clubs$/);
    expect((await userByEmail(email)).username).toBe(username.toLowerCase());
  });

  test('a fully onboarded adult logs straight into /community on every later login', async ({ page }) => {
    await loginViaUi(page, email);
    await expect(page).toHaveURL(/\/community$/);
    await clearBrowserSession(page);
  });
});
