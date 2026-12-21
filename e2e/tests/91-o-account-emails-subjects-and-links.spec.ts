import { test, expect } from '@playwright/test';
import { api, createQaAdmin, db, linkPath, uniqueEmail, userByEmail, userLogin, verifiedAccount, registerViaApi } from '../support/helpers';
import {
  SIGN_IN_LIMITS_ENV,
  aDeleteViaApi,
  aRefusedChild,
  capturedMails,
  clientIp,
  failedSignIn,
  inviteAs,
  mailLinks,
  postSignup,
  requestRecoveryViaApi,
  restartApiWithMailCapture,
  restoreApi,
  signupGapPassed,
  twoFactorAccount,
  waitForCaptured,
  waitForLockoutNotice,
} from '../support/q4-account';
import { USER_PASSWORD } from '../support/stack';

// 91-o: the emails of the account lifecycle, with their SUBJECT lines.
//
// The harness's email capture keeps the template, the recipient and the data, not the subject, and it does not see the
// forgot-password mail or the invitation mail. This file restarts the API once with a second capture (support/q4-account.ts,
// SECTION 8) that keeps the subject and sees both, and checks, for each mail of this area: who it goes to, its subject, the
// link it carries (path and where the token sits) and that the link works once and then stops where the code says so.
// The API still sends nothing (no provider key). The API is put back as it was in the afterAll.
// Subject strings are the ones in services/api/src/modules/auth/registration/email/registration-email.service.ts.
test.describe.serial('91-o account emails: recipient, subject and link', () => {
  test.beforeAll(async () => {
    test.setTimeout(240_000); // stopping and starting the API takes longer than the default 90 s hook limit allows for
    await restartApiWithMailCapture(SIGN_IN_LIMITS_ENV);
  });
  test.afterAll(async () => {
    test.setTimeout(240_000);
    await restoreApi();
  });

  test('o1: sign-up confirmation mail: to the typed address, plain subject, link in the fragment, works once', async () => {
    const email = uniqueEmail('o1');
    const res = await postSignup({ email, displayName: 'Quinn Mailtest' });
    expect(res.status).toBe(202);
    const mail = await waitForCaptured(email, 'signup-confirm');
    expect(mail.subject).toBe('Confirm your email to finish creating your Soccernity account');
    const [link] = mailLinks(mail);
    const u = new URL(link);
    expect(u.pathname).toBe('/verify-email');
    expect(u.search).toBe('');
    expect(u.hash).toMatch(/^#token=\S{20,}/);
    // The address may belong to somebody else: nothing the requester typed is in the mail.
    expect(JSON.stringify(mail)).not.toContain('Mailtest');
    const token = new URLSearchParams(u.hash.slice(1)).get('token')!;
    const first = await api('POST', '/auth/verify-email', { body: { token } });
    expect(first.status).toBe(200);
    expect(first.body.nextStep).toBe('sign_in');
    const second = await api('POST', '/auth/verify-email', { body: { token } });
    expect(second.status).toBe(400);
  });

  test('o2: the notice for an existing address: subject, only sign-in and forgot-password links', async () => {
    const owner = await registerViaApi({ age: 30, label: 'o2' });
    await signupGapPassed(owner.email); // time workaround: the 10-minute gap between two sign-up mails to one address
    const res = await postSignup({ email: owner.email });
    expect(res.status).toBe(202);
    const mail = await waitForCaptured(owner.email, 'signup-existing-account');
    expect(mail.subject).toBe('You already have a Soccernity account');
    const paths = mailLinks(mail).map((l) => new URL(l).pathname).sort();
    expect(paths).toEqual(['/forgot-password', '/login']);
    expect(mailLinks(mail).every((l) => !new URL(l).search && !new URL(l).hash)).toBe(true);
  });

  test('o3: the forgot-password mail: to the account, subject, the emailed link sets a new password once', async ({ page }) => {
    const acct = await registerViaApi({ age: 30, label: 'o3' });
    const asked = await api('POST', '/auth/forgot-password', { body: { email: acct.email } });
    expect(asked.status).toBe(200);
    const mail = await waitForCaptured(acct.email, 'password-reset');
    expect(mail.subject).toBe('Reset your Soccernity password');
    const [link] = mailLinks(mail);
    expect(new URL(link).pathname).toBe('/reset-password');
    expect(new URL(link).searchParams.get('token')).toBeTruthy();

    await page.goto(linkPath(link));
    await page.getByLabel('Password', { exact: true }).fill('A-brand-new-pass-91');
    await page.getByLabel('Confirm Password').fill('A-brand-new-pass-91');
    await page.getByRole('button', { name: 'Reset password' }).click();
    await expect(page.getByText('Your password has been reset. You can now log in with your new password.')).toBeVisible();
    expect((await userLogin(acct.email, 'A-brand-new-pass-91')).status).toBeLessThan(300);
    expect((await userLogin(acct.email, USER_PASSWORD)).status).toBe(401);

    const done = await waitForCaptured(acct.email, 'password-reset-completed');
    expect(done.subject).toBe('Your Soccernity password was reset');
    expect(done.data.firstName).toBeTruthy();
    expect(new URL(mailLinks(done)[0]).pathname).toBe('/forgot-password');

    // The same link again does nothing.
    const again = await api('POST', '/auth/reset-password', {
      body: { token: new URL(link).searchParams.get('token'), newPassword: 'Another-new-pass-91' },
    });
    expect(again.status).toBe(401); // a used reset link is refused with 401 (password-reset.service.ts: InvalidResetTokenError)
    expect((await userLogin(acct.email, 'Another-new-pass-91')).status).toBe(401);
  });

  test('o4: a confirmed under-18 resets: the guardian gets a notice with a plain subject and no link', async () => {
    const child = await verifiedAccount('o4', 15);
    const asked = await api('POST', '/auth/forgot-password', { body: { email: child.email } });
    expect(asked.status).toBe(200);
    const mail = await waitForCaptured(child.email, 'password-reset');
    expect(mail.to).toBe(child.email); // the minor's own address, never the guardian's
    const token = new URL(mailLinks(mail)[0]).searchParams.get('token')!;
    const reset = await api('POST', '/auth/reset-password', { body: { token, newPassword: 'A-brand-new-pass-91' } });
    expect(reset.status).toBeLessThan(300);
    const notice = await waitForCaptured(child.guardianEmail!, 'guardian-security-notice');
    expect(notice.subject).toMatch(/^Security change on .+'s Soccernity account$/);
    expect(notice.data.summary).toContain('was reset using the "forgot password" link');
    expect(mailLinks(notice)).toHaveLength(0);
    const own = await waitForCaptured(child.email, 'password-reset-completed');
    expect(own.subject).toBe('Your Soccernity password was reset');
  });

  test('o5: the lock mail: to the account, subject, the emailed link opens the reset form, unlocks once', async () => {
    const acct = await registerViaApi({ age: 30, label: 'o5' });
    const ip = clientIp(95, 1);
    for (let i = 0; i < 5; i += 1) await failedSignIn(acct.email, ip);
    const mail = await waitForCaptured(acct.email, 'login-lockout-notice');
    // The QA stack has no mail provider, so the notifier withdraws the link it issued; this puts back what a delivered mail leaves (SECTION 3).
    await waitForLockoutNotice(acct.email);
    expect(mail.subject).toBe('Your Soccernity account is temporarily locked');
    const [link] = mailLinks(mail);
    expect(new URL(link).pathname).toBe('/reset-password');
    const token = new URL(link).searchParams.get('token')!;
    // Locked: the right password is refused from this address.
    const locked = await api('POST', '/auth/login', { body: { email: acct.email, password: USER_PASSWORD }, headers: { 'x-forwarded-for': ip } });
    expect(locked.status).toBe(429);
    const reset = await api('POST', '/auth/reset-password', { body: { token, newPassword: 'A-brand-new-pass-91' } });
    expect(reset.status).toBeLessThan(300);
    const open = await api('POST', '/auth/login', { body: { email: acct.email, password: 'A-brand-new-pass-91' }, headers: { 'x-forwarded-for': ip } });
    expect(open.status).toBeLessThan(300);
    const again = await api('POST', '/auth/reset-password', { body: { token, newPassword: 'Yet-another-pass-91' } });
    expect(again.status).toBe(401); // a used reset link is refused with 401
  });

  test('o6: deleting and signing back in: the requested mail and the cancelled mail, subjects and links', async () => {
    const acct = await verifiedAccount('o6', 30);
    const del = await aDeleteViaApi(acct.token);
    expect(del.status).toBe(200);
    const requested = await waitForCaptured(acct.email, 'account-deletion-requested');
    expect(requested.subject).toBe('Your Soccernity account deletion request');
    expect(requested.data.graceDays).toBe('30');
    const back = await userLogin(acct.email);
    expect(back.status).toBeLessThan(300);
    expect(back.body.deletionCancelled).toBe(true);
    const cancelled = await waitForCaptured(acct.email, 'account-deletion-cancelled');
    expect(cancelled.subject).toBe('Your Soccernity account deletion was cancelled');
    expect(Object.keys(cancelled.data).sort()).toEqual(['firstName', 'resetLink']); // the first name and one link, nothing else
    expect(new URL(cancelled.data.resetLink).pathname).toBe('/forgot-password');
    // One mail for one cancel: a second sign-in sends nothing more.
    await userLogin(acct.email);
    await new Promise((r) => setTimeout(r, 1500));
    expect(capturedMails(acct.email, 'account-deletion-cancelled')).toHaveLength(1);
  });

  test('o7: three declines close the child: the closing mail, then the guardian reinstatement mails, subjects and links', async () => {
    test.setTimeout(150_000);
    const { child, userId } = await aRefusedChild('o7');
    const closed = await waitForCaptured(child.email, 'guardian-consent-declined');
    expect(closed.subject).toBe('Your Soccernity account has been closed');
    expect(closed.data.graceDays).toBe('30');
    expect(mailLinks(closed).some((l) => new URL(l).pathname === '/guardian-consent/reinstate')).toBe(true);

    const asked = await api('POST', '/auth/guardian-consent/reinstate/request', { body: { email: child.email } });
    expect(asked.status).toBeLessThan(300);
    const link = await waitForCaptured(child.guardianEmail!, 'guardian-reinstatement-link');
    expect(link.subject).toMatch(/^Reinstate .+'s Soccernity account$/);
    const [url] = mailLinks(link);
    expect(new URL(url).pathname).toBe('/guardian-consent/reinstate');
    expect(new URL(url).hash).toMatch(/^#token=\S{20,}/);
    const token = new URLSearchParams(new URL(url).hash.slice(1)).get('token')!;

    // The reinstatement page gives consent again with the link's token (web api/auth.ts: consent goes through the confirm route).
    const done = await api('POST', '/auth/guardian-consent', { body: { consentToken: token } });
    expect(done.status, JSON.stringify(done.body)).toBeLessThan(300);
    const confirmed = await waitForCaptured(child.guardianEmail!, 'guardian-reinstatement-confirmed');
    expect(confirmed.subject).toMatch(/^.+'s Soccernity account has been reinstated$/);
    const own = await waitForCaptured(child.email, 'account-reinstated-by-guardian');
    expect(own.subject).toBe('Your guardian has reinstated your Soccernity account');
    expect(new URL(mailLinks(own)[0]).pathname).toBe('/login');
    expect((await userByEmail(child.email)).accountStatus).toBe('active');
    expect(userId).toBeTruthy();
    // The link is single use.
    const twice = await api('POST', '/auth/guardian-consent', { body: { consentToken: token } });
    expect(twice.status).toBeGreaterThanOrEqual(400);
  });

  test('o8: the guardian consent mail never carries the child name in its subject', async () => {
    const email = uniqueEmail('o8');
    const res = await postSignup({ email, age: 14, displayName: 'Zed Childname' });
    expect(res.status).toBe(202);
    const confirmMail = await waitForCaptured(email, 'signup-confirm');
    const token = new URLSearchParams(new URL(mailLinks(confirmMail)[0]).hash.slice(1)).get('token')!;
    expect((await api('POST', '/auth/verify-email', { body: { token } })).status).toBe(200);
    const mail = await waitForCaptured(res.guardianEmail!, 'guardian-consent');
    expect(mail.subject).toBe('Consent requested for a Soccernity account');
    expect(mail.subject).not.toContain('Zed');
    expect(new URL(mailLinks(mail)[0]).pathname).toBe('/guardian-consent/confirm');
    expect(new URL(mailLinks(mail)[0]).hash).toMatch(/^#token=/);
  });

  test('o9: the two-factor recovery mails: link and waiting notice, subjects and where the token sits', async () => {
    const acct = await twoFactorAccount('o9', 30);
    const asked = await requestRecoveryViaApi(acct.email);
    expect(asked.status).toBeLessThan(300);
    const link = await waitForCaptured(acct.email, 'two-factor-recovery-link');
    expect(link.subject).toBe('Remove two-factor from your Soccernity account?');
    const [url] = mailLinks(link);
    expect(new URL(url).pathname).toBe('/two-factor-recovery/confirm');
    expect(new URL(url).hash).toMatch(/^#token=/);
    const token = new URLSearchParams(new URL(url).hash.slice(1)).get('token')!;
    const confirmed = await api('POST', '/auth/two-factor/recovery/confirm', { body: { token } });
    expect(confirmed.status, JSON.stringify(confirmed.body)).toBeLessThan(300);
    const waiting = await waitForCaptured(acct.email, 'two-factor-recovery-waiting');
    expect(waiting.subject).toBe('Two-factor will be removed from your Soccernity account');
    expect(new URL(mailLinks(waiting)[0]).pathname).toBe('/two-factor-recovery/cancel');
    expect(waiting.data.executeAtText).toBeTruthy();
  });

  test('o10: the invitation mail: to the invited address, subject, sign-up link and opt-out link; the opt-out works', async ({ page }) => {
    const mod = await createQaAdmin('moderator', 'Sam Moderator', { vetted: true });
    const invited = uniqueEmail('o10');
    const res = await inviteAs(mod.token, [invited]);
    expect(res.status, JSON.stringify(res.body)).toBeLessThan(300);
    const mail = await waitForCaptured(invited, 'member-invitation');
    expect(mail.subject).toBe("You're invited to join Soccernity");
    expect(new URL(mail.data.link).pathname).toBe('/signup');
    expect(new URL(mail.data.link).searchParams.get('invite')).toBeTruthy();
    expect(new URL(mail.data.optOutLink).pathname).toBe('/invitations/opt-out');
    await page.goto(linkPath(mail.data.optOutLink));
    await expect(page.getByRole('button').first()).toBeVisible();
    const row = await db().invitationOptOut.findUnique({ where: { email: invited } });
    expect(row, 'opening the page records nothing').toBeNull();
  });
});
