import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import {
  api,
  createQaAdmin,
  db,
  dobForAge,
  fillAgeGate,
  heldAccessToken,
  linkPath,
  linkToken,
  registerUnverifiedViaApi,
  uniqueEmail,
  userByEmail,
  userLogin,
  waitForEmail,
} from '../support/helpers';
import { inviteAs, optOutRow, requestResetLink, restartApiWithMailCapture, restoreApi, waitForCaptured } from '../support/q4-account';
import { createPasswordAdmin, mintStaffResetToken } from '../support/q6-admin';
import { adult, signIn, type Verified } from '../support/q5-community';
import { URLS, USER_PASSWORD } from '../support/stack';

// Pre-launch FX22: emailed one-time links carry their code after the # (#1512, Decision Log #1060). These are the journeys
// that change had no browser test for: each follows the new form of a link, checks the page works and that the code is no
// longer in the address bar afterwards. Reset password and the sign-in lockout links are followed by 91-d and 91-o.
//
// The invitation email is not seen by the usual email capture, so this file restarts the API once with the second capture
// (support/q4-account.ts, SECTION 8) and puts it back in the afterAll.

const NEW_PASSWORD = 'Fx22-new-pass-123';
const INVITED_NOTICE = "You've been invited to join Soccernity.";
const OPT_OUT_BUTTON = 'Stop invitations';
const OPT_OUT_DONE = "You won't get invitations from Soccernity";

let member: Verified;
let other: Verified;

test.describe.serial('emailed links with the code after the #', () => {
  test.beforeAll(async () => {
    test.setTimeout(240_000); // stopping and starting the API takes longer than the default hook limit allows for
    await restartApiWithMailCapture();
    member = await adult('fx22-link-a');
    other = await adult('fx22-link-b');
  });
  test.afterAll(async () => {
    test.setTimeout(240_000);
    await restoreApi();
  });

  const invite = async (): Promise<{ email: string; link: string; optOutLink: string }> => {
    const staff = await createQaAdmin('moderator', 'Lee Inviter', { vetted: true });
    const email = uniqueEmail('fx22-invite');
    const sent = await inviteAs(staff.token, [email]);
    expect(sent.status, JSON.stringify(sent.body)).toBeLessThan(300);
    const mail = await waitForCaptured(email, 'member-invitation');
    // DATABASE WORKAROUND: the QA stack has no email provider, so the API records the send as failed and its link would
    // not be accepted. Only the status is put back; the code in the emailed link is the one the API made.
    const restored = await db().userInvitation.updateMany({ where: { email, status: 'failed' }, data: { status: 'pending', sendError: null } });
    expect(restored.count).toBe(1);
    return { email, link: mail.data.link, optOutLink: mail.data.optOutLink };
  };

  const codeLeftTheAddress = async (page: Page, key: 'token' | 'invite') =>
    expect.poll(() => page.url()).not.toContain(`${key}=`);

  async function passTheAgeGate(page: Page): Promise<void> {
    await fillAgeGate(page, dobForAge(30));
    await expect(page.getByRole('heading', { name: 'Register' })).toBeVisible();
  }

  async function expectInvited(page: Page, email: string): Promise<void> {
    await expect(page.getByRole('status').filter({ hasText: INVITED_NOTICE })).toBeVisible();
    await expect(page.getByLabel('Email', { exact: true })).toHaveValue(email);
  }

  async function withContext(browser: Browser, run: (context: BrowserContext) => Promise<void>): Promise<void> {
    const context = await browser.newContext();
    try {
      await run(context);
    } finally {
      await context.close();
    }
  }

  async function logOut(page: Page): Promise<void> {
    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('button', { name: 'Log out' }).click();
    await expect(page.getByRole('link', { name: 'Login' })).toBeVisible();
  }

  /** A second tab on an emailed link while signed in; then the first tab signs out. The second keeps its screen. */
  async function signOutElsewhere(context: BrowserContext, path: string, ready: (page: Page) => Promise<void>): Promise<Page> {
    const first = await context.newPage();
    await signIn(first, member);
    const linked = await context.newPage();
    await linked.goto(path);
    await ready(linked);
    await expect.poll(() => heldAccessToken(linked)).not.toBeNull();
    await logOut(first);
    await expect.poll(() => heldAccessToken(linked)).toBeNull();
    return linked;
  }

  test('an invitation link opens sign-up with the invited address filled in', async ({ browser }) => {
    const invitation = await invite();
    const url = new URL(invitation.link);
    expect(url.hash).toMatch(/^#invite=.+/);
    const code = new URLSearchParams(url.hash.slice(1)).get('invite')!;

    // The link as emailed now, and the older ?invite= form that links already sent carry.
    for (const path of [linkPath(invitation.link), `/signup?invite=${encodeURIComponent(code)}`]) {
      await withContext(browser, async (context) => {
        const page = await context.newPage();
        const preview = page.waitForResponse((r) => r.url().includes('/auth/invitations/preview') && r.request().method() === 'GET');
        await page.goto(path);
        const response = await preview;
        expect(response.status()).toBe(200);
        expect(response.url(), 'the code is not part of the request address').not.toContain(code);
        await codeLeftTheAddress(page, 'invite');
        await passTheAgeGate(page);
        await expectInvited(page, invitation.email);
      });
    }
  });

  test('the opt-out link of an invitation works', async ({ page }) => {
    const invitation = await invite();
    expect(new URL(invitation.optOutLink).hash).toMatch(/^#token=.+/);
    await page.goto(linkPath(invitation.optOutLink));
    await codeLeftTheAddress(page, 'token');
    await page.getByRole('button', { name: OPT_OUT_BUTTON }).click();
    await expect(page.getByRole('heading', { name: OPT_OUT_DONE, level: 1 })).toBeVisible();
    expect((await optOutRow(invitation.email))?.email).toBe(invitation.email);
  });

  test('the emailed link confirms a new email address', async ({ page }) => {
    const who = await adult('fx22-link-email');
    const next = uniqueEmail('fx22-new-address');
    const asked = await api('POST', '/users/me/email-change', { token: who.token, body: { password: USER_PASSWORD, newEmail: next } });
    expect(asked.status, JSON.stringify(asked.body)).toBe(202);
    const mail = await waitForEmail(next, 'email-change-verify');
    expect(new URL(mail.data.link).hash).toMatch(/^#token=.+/);
    await page.goto(linkPath(mail.data.link));
    await expect(page.getByRole('heading', { name: 'Your email is changed' })).toBeVisible();
    await codeLeftTheAddress(page, 'token');
    expect((await userByEmail(next)).id).toBe(who.userId);
  });

  test('a re-sent verification link confirms the address', async ({ page }) => {
    const who = await registerUnverifiedViaApi({ age: 30, label: 'fx22-link-verify' });
    const mail = await waitForEmail(who.email, 'verify-email');
    expect(new URL(mail.data.link).hash).toMatch(/^#token=.+/);
    await page.goto(linkPath(mail.data.link));
    await expect(page.getByRole('heading', { name: 'Email verified' })).toBeVisible();
    await codeLeftTheAddress(page, 'token');
    expect((await userByEmail(who.email)).verificationStatus).toBe('verified');
  });

  test('a staff password reset link sets a new password', async ({ page }) => {
    const staff = await createPasswordAdmin('moderator', `Noor Resetlink ${Date.now()}`);
    const token = await mintStaffResetToken(staff.id);
    await page.goto(`${URLS.admin}/reset-password#token=${token}`);
    await expect(page.getByRole('heading', { name: 'Set a new password' })).toBeVisible();
    await codeLeftTheAddress(page, 'token');
    await page.getByLabel('New password', { exact: true }).fill(NEW_PASSWORD);
    await page.getByLabel('Confirm new password').fill(NEW_PASSWORD);
    await page.getByRole('button', { name: 'Update password' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Your password has been changed.' })).toBeVisible();
    expect((await api('POST', '/admin/auth/login', { body: { email: staff.email, password: NEW_PASSWORD } })).status).toBeLessThan(300);
  });

  test('a sign-out in another tab leaves the reset password link working', async ({ browser }) => {
    const token = await requestResetLink(other.email);
    await withContext(browser, async (context) => {
      const page = await signOutElsewhere(context, `/reset-password#token=${encodeURIComponent(token)}`, async (p) => {
        await expect(p.getByRole('heading', { name: 'Reset Password' })).toBeVisible();
      });
      await page.getByLabel('Password', { exact: true }).fill(NEW_PASSWORD);
      await page.getByLabel('Confirm Password').fill(NEW_PASSWORD);
      await page.getByRole('button', { name: 'Reset password' }).click();
      await expect(page.locator('.sn-auth-status--success')).toContainText('Your password has been reset.');
    });
    expect((await userLogin(other.email, NEW_PASSWORD)).status).toBeLessThan(300);
  });

  test('a sign-out in another tab leaves the invitation on the sign-up page', async ({ browser }) => {
    const invitation = await invite();
    await withContext(browser, async (context) => {
      const page = await signOutElsewhere(context, linkPath(invitation.link), async (p) => {
        await codeLeftTheAddress(p, 'invite');
      });
      await passTheAgeGate(page);
      await expectInvited(page, invitation.email);
    });
  });

  test('a sign-out in another tab leaves the invitation opt-out link working', async ({ browser }) => {
    const invitation = await invite();
    await withContext(browser, async (context) => {
      const page = await signOutElsewhere(context, linkPath(invitation.optOutLink), async (p) => {
        await expect(p.getByRole('button', { name: OPT_OUT_BUTTON })).toBeVisible();
      });
      await page.getByRole('button', { name: OPT_OUT_BUTTON }).click();
      await expect(page.getByRole('heading', { name: OPT_OUT_DONE, level: 1 })).toBeVisible();
    });
    expect((await optOutRow(invitation.email))?.email).toBe(invitation.email);
  });
});
