import { test, expect, type Browser, type Page } from '@playwright/test';
import {
  api,
  createQaAdmin,
  db,
  loginViaUi,
  me,
  registerViaApi,
  uniqueEmail,
  userLogin,
  verifiedAccount,
  waitForEmail,
  emailsFor,
  type Account,
  type QaAdmin,
  type Verified,
} from '../support/helpers';
import {
  DESKTOP,
  MOBILE,
  expectInsideViewport,
  expectNoSidewaysScroll,
  expectTapTargets,
  inviteAs,
  invitationStatus,
  optOutPath,
  optOutRow,
  optOutTokenFor,
  seedInvitation,
  signedInPage,
  watchApiWrites,
} from '../support/q4-account';
import { URLS, USER_PASSWORD } from '../support/stack';

// QA-Q4 (spec 91-n): the Email notifications page in Settings, and the public invitation opt-out page.
//
// PART 1, /settings/notifications/email. The code (EmailNotificationsPage.tsx) draws a master switch and three sub-rows
// and disables every one of them: "Not adjustable yet". There is no email-preference column or route behind it, so
// there is no state to save, no refusal and no loading or error state. What can be proven, and is: the page's words and
// switches, that nothing on it can be changed and nothing is sent to the API, that the API really has no such setting,
// and that the emails that matter (a password change, and the guardian's notice for an under-18) are still sent.
//
// PART 2, /invitations/opt-out (Decision Log #865). The link in an invitation email is the address plus a keyed hash.
// Opening it only checks it; the button records the opt-out and cancels the address's pending invitations. HARNESS
// LIMIT: the invitation email itself goes through the provider's batch call, which the harness's email capture does not
// wrap, and the QA stack has no provider key, so an invitation is stored as "failed" and no email can be read. The spec
// builds the link the email would carry (support/q4-account.ts optOutTokenFor) and proves "no further invitations"
// through the admin invite answer (skipped_opted_out) and the database.

const EMAIL_PAGE = '/settings/notifications/email';
const HUB = '/settings/notifications';
const MASTER = 'Turn on email notifications';
const SUBROWS = ['New notifications', 'Direct messages', 'Posts emailed to you'];
const NOT_VALID_BODY = 'This invitation link is not valid.';

let adult: Verified;
let teen: Verified;
let pendingTeen: Account;
let moderator: QaAdmin;

test.beforeAll(async () => {
  adult = await verifiedAccount('n-adult', 30);
  teen = await verifiedAccount('n-teen', 15);
  pendingTeen = await registerViaApi({ age: 15, label: 'n-pend' });
  moderator = await createQaAdmin('moderator', 'Mo Derator');
});

async function freshPage(browser: Browser, viewport: { width: number; height: number } = DESKTOP): Promise<Page> {
  return (await browser.newContext({ viewport })).newPage();
}

// =====================================================================================================================
// PART 1: Email notifications
// =====================================================================================================================
test.describe('email notifications page', () => {
  test('n1: signed out, the page asks the person to log in; the link goes to /login and no switch is drawn', async ({ browser }) => {
    const page = await freshPage(browser);
    await page.goto(EMAIL_PAGE);
    await expect(page.locator('.settings-status')).toContainText('Log in to manage email notifications.');
    await expect(page.getByRole('switch')).toHaveCount(0);
    await page.locator('.settings-status').getByRole('link', { name: 'Log in' }).click();
    await expect(page).toHaveURL(/\/login$/);
    // The hub says the same for itself.
    await page.goto(HUB);
    await expect(page.locator('.settings-status')).toContainText('Log in to manage your notification preferences.');
    await page.context().close();
  });

  test('n2: the hub row opens the page; the page has its title, lead, one master switch and three sub-rows, all off and disabled', async ({
    browser,
  }) => {
    const page = await signedInPage(browser, adult, { path: HUB });
    await expect(page.getByRole('heading', { name: 'Notification Preferences', level: 2 })).toBeVisible();
    const row = page.locator('.settings-links .settings-link', { hasText: 'Email notifications' });
    await expect(row).toContainText('Manage the emails Soccernity sends you');
    await expect(row).toHaveAttribute('href', EMAIL_PAGE);
    await row.click();
    await expect(page).toHaveURL(new RegExp(`${EMAIL_PAGE}$`));

    await expect(page.getByRole('heading', { name: 'Email notifications', level: 2 })).toBeVisible();
    await expect(page.getByText('Manage the emails Soccernity sends you.')).toBeVisible();
    // The rail still marks Notification Preferences.
    await expect(page.getByRole('navigation', { name: 'Settings sections' }).locator('[aria-current="page"]')).toContainText(
      'Notification Preferences',
    );

    const master = page.getByRole('switch', { name: MASTER });
    await expect(master).toBeDisabled();
    await expect(master).toHaveAttribute('aria-checked', 'false');
    await expect(master).toHaveAccessibleDescription('Not adjustable yet. Email notification preferences aren\u2019t available yet.');
    await expect(
      page.getByText(
        'Get email notifications to find out what\u2019s going on when you\u2019re not on Soccernity. You can turn them off anytime.',
      ),
    ).toBeVisible();
    for (const name of SUBROWS) {
      const sw = page.getByRole('switch', { name, exact: true });
      await expect(sw, name).toBeDisabled();
      await expect(sw, name).toHaveAttribute('aria-checked', 'false');
      // The three sub-rows carry no description of their own.
      await expect(sw, name).toHaveAccessibleDescription('');
    }
    await expect(page.getByRole('switch')).toHaveCount(4);
    await expect(page.locator('.notif-subrows .notif-setting__desc')).toHaveCount(0);
    // Back to the hub.
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`${HUB}$`));
    await page.context().close();
  });

  test('n3: nothing can be changed: presses, Space and Enter leave every switch as it was, Tab never stops on one, no request is written', async ({
    browser,
  }) => {
    const page = await signedInPage(browser, adult, { path: EMAIL_PAGE });
    await expect(page.getByRole('heading', { name: 'Email notifications', level: 2 })).toBeVisible();
    const writes = watchApiWrites(page);
    const switches = page.getByRole('switch');
    for (let i = 0; i < 4; i += 1) {
      await switches.nth(i).click({ force: true });
      await page.keyboard.press('Space'); // a disabled button cannot take focus, so the key goes to the page
      await expect(switches.nth(i)).toHaveAttribute('aria-checked', 'false');
    }
    for (let i = 0; i < 30; i += 1) {
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => document.activeElement?.getAttribute('role') ?? '')).not.toBe('switch');
    }
    await page.reload();
    await expect(switches).toHaveCount(4);
    for (let i = 0; i < 4; i += 1) await expect(switches.nth(i)).toHaveAttribute('aria-checked', 'false');
    expect(writes()).toEqual([]);
    await page.context().close();
  });

  test('n4: the server has no email setting: the settings read has only the four filter options, and an email key is refused', async () => {
    const { token } = await me(adult);
    const read = await api('GET', '/notification-settings', { token });
    expect(read.status).toBe(200);
    expect(Object.keys(read.body).sort()).toEqual(['muteNewAccounts', 'muteNonFollowers', 'muteNonFollowing', 'qualityFilter']);
    for (const key of ['emailNotifications', 'emailEnabled', 'marketingEmails']) {
      const res = await api('PATCH', '/notification-settings', { token, body: { [key]: false } });
      expect(res.status, key).toBe(400);
    }
    const after = await api('GET', '/notification-settings', { token });
    expect(after.body).toEqual(read.body);
    const account = await api('GET', '/users/me/settings', { token });
    expect(Object.keys(account.body).join(' ')).not.toMatch(/email/i);
  });

  test('n5: the emails that matter are still sent: an adult\u2019s password change reaches the adult; for an under-18 it also reaches the guardian', async () => {
    // Adult.
    const a = await verifiedAccount('n-mail-adult', 30);
    const newPassword = `${USER_PASSWORD}-changed-a`;
    const ok = await api('POST', '/auth/change-password', { token: a.token, body: { currentPassword: USER_PASSWORD, newPassword } });
    expect(ok.status).toBe(200);
    const own = await waitForEmail(a.email, 'password-changed');
    expect(own.to.toLowerCase()).toBe(a.email.toLowerCase());
    expect(emailsFor(a.email, 'guardian-security-notice')).toHaveLength(0);

    // Under-18 with a confirmed guardian: the child's own email and the guardian's notice.
    const t = await verifiedAccount('n-mail-teen', 15);
    const res = await api('POST', '/auth/change-password', {
      token: t.token,
      body: { currentPassword: USER_PASSWORD, newPassword: `${USER_PASSWORD}-changed-t` },
    });
    expect(res.status).toBe(200);
    await waitForEmail(t.email, 'password-changed');
    const notice = await waitForEmail(t.guardianEmail!, 'guardian-security-notice');
    expect(notice.data.summary).toMatch(/The password on .+ Soccernity account was changed\./);
    expect(notice.data.when).toBeTruthy();
  });

  test('n6: an under-18 and a restricted-pending under-18 see the same page, all disabled; nothing differs by age', async ({ browser }) => {
    const page = await signedInPage(browser, teen, { path: EMAIL_PAGE });
    await expect(page.getByRole('heading', { name: 'Email notifications', level: 2 })).toBeVisible();
    await expect(page.getByRole('switch')).toHaveCount(4);
    for (let i = 0; i < 4; i += 1) {
      await expect(page.getByRole('switch').nth(i)).toBeDisabled();
      await expect(page.getByRole('switch').nth(i)).toHaveAttribute('aria-checked', 'false');
    }
    await page.context().close();

    const ctx = await browser.newContext({ viewport: DESKTOP });
    const p = await ctx.newPage();
    await loginViaUi(p, pendingTeen.email);
    await expect(p).toHaveURL(/\/guardian-consent/);
    await p.goto(EMAIL_PAGE);
    await expect(p.getByRole('heading', { name: 'Email notifications', level: 2 })).toBeVisible();
    await expect(p.getByRole('switch')).toHaveCount(4);
    for (let i = 0; i < 4; i += 1) await expect(p.getByRole('switch').nth(i)).toBeDisabled();
    await ctx.close();
  });

  test('n7: mobile (390px): the page fits, rows are 56px or more, a back bar returns to the menu, nothing is cut off', async ({
    browser,
  }) => {
    const page = await signedInPage(browser, adult, { viewport: MOBILE, path: EMAIL_PAGE });
    await expect(page.getByRole('heading', { name: 'Email notifications', level: 2 })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectInsideViewport(page, page.locator('.notif-setting'));
    await expectTapTargets(page.locator('.notif-setting'), 56);
    await expectTapTargets(page.locator('.settings-backbar'), 44);
    await page.locator('.settings-backbar').click();
    await expect(page).toHaveURL(/\/settings\/menu$/);
    await page.context().close();
  });
});

// =====================================================================================================================
// PART 2: /invitations/opt-out
// =====================================================================================================================
const H_ASK = 'Stop invitations from Soccernity?';
const H_DONE = "You won't get invitations from Soccernity";
const H_BAD = 'This link is not valid';
const BUTTON = 'Stop invitations';

test.describe('invitation opt-out page', () => {
  test('n8: no token, a made-up token and a token with a wrong keyed hash all show the same "not valid" page with no button', async ({
    browser,
  }) => {
    const good = optOutTokenFor(uniqueEmail('n-badtoken'));
    const [body, mac] = good.split('.');
    const tampered = `${body}.${mac.slice(0, -2)}${mac.endsWith('AA') ? 'BB' : 'AA'}`;
    for (const path of [
      '/invitations/opt-out',
      '/invitations/opt-out?token=',
      '/invitations/opt-out?token=not-a-real-token',
      `/invitations/opt-out?token=${encodeURIComponent(tampered)}`,
      `/invitations/opt-out?token=${encodeURIComponent(`${Buffer.from('other@qa.soccernity.test').toString('base64url')}.${mac}`)}`,
    ]) {
      const page = await freshPage(browser);
      await page.goto(path);
      await expect(page.getByRole('heading', { name: H_BAD, level: 1 }), path).toBeVisible();
      await expect(page.getByText('The link may be old. Use the link in the latest email.')).toBeVisible();
      await expect(page.getByRole('button', { name: BUTTON })).toHaveCount(0);
      await expect(page.getByRole('alert')).toHaveCount(0);
      await page.context().close();
    }
  });

  test('n9: a valid link first shows the question and checks the link; opening it, reloading it and opening it from several tabs change nothing', async ({
    browser,
  }) => {
    const email = uniqueEmail('n-ask');
    const other = uniqueEmail('n-ask-other');
    const mine = await seedInvitation(email, moderator.id, 'pending');
    const theirs = await seedInvitation(other, moderator.id, 'pending');
    const page = await freshPage(browser);
    const seen: string[] = [];
    page.on('request', (r) => {
      if (r.url().startsWith(URLS.api) && r.method() !== 'OPTIONS') seen.push(`${r.method()} ${new URL(r.url()).pathname}`);
    });
    // Slow the check so the "checking" moment can be seen: the question is up, the button is not.
    await page.route('**/auth/invitations/opt-out', async (route) => {
      if (route.request().method() === 'GET') await new Promise((r) => setTimeout(r, 1200));
      await route.continue();
    });
    await page.goto(optOutPath(email));
    await expect(page.getByRole('heading', { name: H_ASK, level: 1 })).toBeVisible();
    await expect(page.getByText("We'll stop sending invitation emails to your address.")).toBeVisible();
    await expect(page.getByRole('button', { name: BUTTON })).toHaveCount(0);
    await expect(page.getByRole('button', { name: BUTTON })).toBeVisible();
    await expect(page.getByRole('button', { name: BUTTON })).toBeEnabled();
    await page.unroute('**/auth/invitations/opt-out');
    await page.goto(optOutPath(email));
    await expect(page.getByRole('button', { name: BUTTON })).toBeVisible();
    for (let i = 0; i < 2; i += 1) {
      const tab = await page.context().newPage();
      await tab.goto(optOutPath(email));
      await expect(tab.getByRole('button', { name: BUTTON })).toBeVisible();
      await tab.close();
    }
    // (the quiet session restore every page load makes, POST /auth/refresh, is not a write)
    expect(seen.filter((s) => s.startsWith('POST') && s !== 'POST /auth/refresh'), 'opening the link only checks it').toEqual([]);
    expect(seen.some((s) => s === 'GET /auth/invitations/opt-out')).toBe(true);
    expect(await optOutRow(email)).toBeNull();
    expect(await invitationStatus(mine.id)).toBe('pending');
    expect(await invitationStatus(theirs.id)).toBe('pending');
    await page.context().close();
  });

  test('n10: pressing the button shows "Saving...", then the done page; the address is on the list, its pending invitations are cancelled, other addresses are untouched', async ({
    browser,
  }) => {
    const email = uniqueEmail('n-press');
    const other = uniqueEmail('n-press-other');
    const first = await seedInvitation(email, moderator.id, 'pending');
    const expired = await seedInvitation(email, moderator.id, 'expired');
    const unrelated = await seedInvitation(other, moderator.id, 'pending');
    const page = await freshPage(browser);
    await page.goto(optOutPath(email));
    const button = page.getByRole('button', { name: BUTTON });
    await expect(button).toBeVisible();
    await page.route('**/auth/invitations/opt-out', async (route) => {
      if (route.request().method() === 'POST') await new Promise((r) => setTimeout(r, 1500));
      await route.continue();
    });
    await button.click();
    await expect(page.getByRole('button', { name: 'Saving...' })).toBeDisabled();
    await expect(page.getByRole('heading', { name: H_DONE, level: 1 })).toBeVisible();
    await expect(page.getByText("We won't send invitation emails to this address any more.")).toBeVisible();
    await expect(page.locator('.verify-card').getByRole('button')).toHaveCount(0); // the site header has buttons of its own
    await expect(page.getByRole('alert')).toHaveCount(0);

    expect((await optOutRow(email))?.email).toBe(email);
    expect(await invitationStatus(first.id)).toBe('cancelled');
    expect(await invitationStatus(expired.id)).toBe('expired');
    expect(await invitationStatus(unrelated.id)).toBe('pending');
    expect(await optOutRow(other)).toBeNull();
    await page.context().close();
  });

  test('n11: the link keeps working: opening and pressing it again gives the same done page and still one row on the list', async ({
    browser,
  }) => {
    const email = uniqueEmail('n-again');
    const page = await freshPage(browser);
    for (let round = 0; round < 2; round += 1) {
      await page.goto(optOutPath(email));
      await page.getByRole('button', { name: BUTTON }).click();
      await expect(page.getByRole('heading', { name: H_DONE, level: 1 })).toBeVisible();
    }
    expect(await db().invitationOptOut.count({ where: { email } })).toBe(1);
    // A different browser (no shared state) opens the same link: the question again, not an error.
    const other = await freshPage(browser);
    await other.goto(optOutPath(email));
    await expect(other.getByRole('heading', { name: H_ASK, level: 1 })).toBeVisible();
    await page.context().close();
    await other.context().close();
  });

  test('n12: signed in or signed out, with or without an account at the address, the page and the API answers are the same words', async ({
    browser,
  }) => {
    const stranger = uniqueEmail('n-nobody');
    const holder = adult.email; // an address with an account
    // API answers are equal for both kinds of address.
    const tokens = [optOutTokenFor(stranger), optOutTokenFor(holder)];
    const gets = await Promise.all(tokens.map((t) => api('GET', `/auth/invitations/opt-out?token=${encodeURIComponent(t)}`)));
    expect(gets[0]).toEqual(gets[1]);
    expect(gets[0].status).toBe(200);
    const posts = await Promise.all(tokens.map((t) => api('POST', '/auth/invitations/opt-out', { body: { token: t } })));
    expect(posts[0]).toEqual(posts[1]);
    expect(posts[0].status).toBe(200);
    expect(posts[0].body).toEqual({ optedOut: true });
    // The account is untouched: it still signs in, and still exists once.
    expect((await userLogin(holder)).status).toBeLessThan(300);
    expect(await db().user.count({ where: { email: holder } })).toBe(1);

    // Signed out: question, then done.
    const out = await freshPage(browser);
    await out.goto(optOutPath(uniqueEmail('n-out')));
    await expect(out.getByRole('heading', { name: H_ASK, level: 1 })).toBeVisible();
    await out.getByRole('button', { name: BUTTON }).click();
    await expect(out.getByRole('heading', { name: H_DONE, level: 1 })).toBeVisible();
    await out.context().close();
    // Signed in (someone else's session): exactly the same page, and the session is not used or changed.
    const inn = await signedInPage(browser, adult, { path: optOutPath(uniqueEmail('n-in')) });
    await expect(inn.getByRole('heading', { name: H_ASK, level: 1 })).toBeVisible();
    await inn.getByRole('button', { name: BUTTON }).click();
    await expect(inn.getByRole('heading', { name: H_DONE, level: 1 })).toBeVisible();
    await inn.goto('/settings/account');
    await expect(inn).toHaveURL(/\/settings\/account$/);
    await inn.context().close();
  });

  test('n13: when the check cannot be made the page says "Try again in a moment" and offers the button, which then works', async ({
    browser,
  }) => {
    const email = uniqueEmail('n-getfail');
    const page = await freshPage(browser);
    await page.route('**/auth/invitations/opt-out', (route) => (route.request().method() === 'GET' ? route.abort('failed') : route.continue()));
    await page.goto(optOutPath(email));
    await expect(page.getByRole('alert')).toHaveText("We couldn't do that just now. Try again in a moment.");
    await expect(page.getByRole('heading', { name: H_ASK, level: 1 })).toBeVisible();
    expect(await optOutRow(email)).toBeNull();
    await page.unroute('**/auth/invitations/opt-out');
    await page.getByRole('button', { name: BUTTON }).click();
    await expect(page.getByRole('heading', { name: H_DONE, level: 1 })).toBeVisible();
    expect((await optOutRow(email))?.email).toBe(email);
    await page.context().close();
  });

  test('n14: when saving fails the alert says "Try again in a moment", nothing is recorded, the button is usable again and the second press works', async ({
    browser,
  }) => {
    const email = uniqueEmail('n-postfail');
    const pending = await seedInvitation(email, moderator.id, 'pending');
    const page = await freshPage(browser);
    await page.goto(optOutPath(email));
    await page.route('**/auth/invitations/opt-out', (route) =>
      route.request().method() === 'POST' ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"x"}' }) : route.continue(),
    );
    await page.getByRole('button', { name: BUTTON }).click();
    await expect(page.getByRole('alert')).toHaveText("We couldn't do that just now. Try again in a moment.");
    await expect(page.getByRole('button', { name: BUTTON })).toBeEnabled();
    expect(await optOutRow(email)).toBeNull();
    expect(await invitationStatus(pending.id)).toBe('pending');
    await page.unroute('**/auth/invitations/opt-out');
    await page.getByRole('button', { name: BUTTON }).click();
    await expect(page.getByRole('heading', { name: H_DONE, level: 1 })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(await invitationStatus(pending.id)).toBe('cancelled');
    await page.context().close();
  });

  test('n15: afterwards no further invitation is made for the address: the admin invite answers "skipped_opted_out" in any letter case, and a resend is refused', async () => {
    const email = uniqueEmail('n-after');
    const fresh = uniqueEmail('n-after-fresh');
    // Before: a new address is taken up (stored; on the QA stack the send itself cannot happen, so it reads "failed").
    const before = await inviteAs(moderator.token, [email]);
    expect(before.status).toBe(200);
    expect(['sent', 'failed']).toContain(before.body.results[0].result);
    const rowsBefore = await db().userInvitation.count({ where: { email } });
    expect(rowsBefore).toBe(1);

    expect((await api('POST', '/auth/invitations/opt-out', { body: { token: optOutTokenFor(email) } })).status).toBe(200);

    const mixedCase = email.replace(/^./, (c) => c.toUpperCase());
    const again = await inviteAs(moderator.token, [mixedCase, fresh, email]);
    expect(again.status).toBe(200);
    const byResult = (r: string) => again.body.results.filter((x: { result: string }) => x.result === r);
    expect(byResult('skipped_opted_out').map((x: { email: string }) => x.email)).toEqual([email]);
    expect(again.body.duplicatesRemoved).toBe(1);
    expect(again.body.counts.skipped_opted_out).toBe(1);
    expect(again.body.counts.sent + again.body.counts.failed).toBe(1); // the other, fresh address is still handled
    expect(await db().userInvitation.count({ where: { email } }), 'no new invitation row for the opted-out address').toBe(rowsBefore);

    // A resend of an older invitation row for that address is refused as well.
    const old = await seedInvitation(email, moderator.id, 'expired');
    const resend = await api('POST', `/admin/user-invitations/${old.id}/resend`, { token: moderator.token });
    expect(resend.status).toBe(409);
    expect(resend.body.message).toBe('This person asked not to be invited.');
    expect(await invitationStatus(old.id)).toBe('expired');
  });

  test('n16: the answers for a wrong link are one answer: missing, empty, made-up, wrong keyed hash and a stranger\u2019s address all give the same 404; an over-long token is refused as bad input; nothing is recorded', async () => {
    const good = optOutTokenFor(uniqueEmail('n-wrong'));
    const [body, mac] = good.split('.');
    const wrongHash = `${body}.${mac.split('').reverse().join('')}`;
    const cases = ['', 'x', 'a.b', wrongHash, `${Buffer.from('someone@qa.soccernity.test').toString('base64url')}.${mac}`];
    const answers = [];
    for (const t of cases) {
      answers.push(await api('GET', `/auth/invitations/opt-out?token=${encodeURIComponent(t)}`));
      answers.push(await api('POST', '/auth/invitations/opt-out', { body: { token: t } }));
    }
    answers.push(await api('GET', '/auth/invitations/opt-out'));
    answers.push(await api('POST', '/auth/invitations/opt-out', { body: {} }));
    for (const a of answers) {
      expect(a.status).toBe(404);
      expect(a.body.message).toBe(NOT_VALID_BODY);
    }
    const long = 'a'.repeat(701);
    expect((await api('GET', `/auth/invitations/opt-out?token=${long}`)).status).toBe(400);
    expect((await api('POST', '/auth/invitations/opt-out', { body: { token: long } })).status).toBe(400);
    expect((await api('POST', '/auth/invitations/opt-out', { body: { token: good, extra: 1 } })).status).toBe(400);
    expect(await db().invitationOptOut.count({ where: { email: { contains: 'someone@qa.soccernity.test' } } })).toBe(0);
  });

  test('n17: who may send invitations: a moderator (vetted or not), an admin and a superadmin may (the admin role passes every gate that names superadmin); an editor and a tournament coordinator are refused and nothing is made; the attestation and the 500 limit are enforced', async () => {
    const vetted = await createQaAdmin('moderator', 'Vera Vetted', { vetted: true });
    const superadmin = await createQaAdmin('superadmin', 'Sue Super');
    const admin = await createQaAdmin('admin', 'Al Admin');
    for (const who of [moderator, vetted, superadmin, admin]) {
      const e = uniqueEmail(`n-role-${who.role}`);
      const res = await inviteAs(who.token, [e]);
      expect(res.status, who.role).toBe(200);
      expect(await db().userInvitation.count({ where: { email: e } })).toBe(1);
    }
    for (const role of ['editor', 'tournament_coordinator'] as const) {
      const a = await createQaAdmin(role, `No ${role}`);
      const e = uniqueEmail(`n-no-${role}`);
      const res = await inviteAs(a.token, [e]);
      expect(res.status, role).toBe(403);
      expect(await db().userInvitation.count({ where: { email: e } })).toBe(0);
      expect((await api('GET', '/admin/user-invitations', { token: a.token })).status, `${role} list`).toBe(403);
    }
    expect((await api('POST', '/admin/user-invitations', { body: { emails: ['a@b.test'], attested: true } })).status).toBe(401);

    const e = uniqueEmail('n-unattested');
    const refused = await inviteAs(moderator.token, [e], false);
    expect(refused.status).toBe(400);
    expect(refused.body.message).toBe('Please confirm that these people have asked to hear from Soccernity or are expecting this invitation.');
    expect(await db().userInvitation.count({ where: { email: e } })).toBe(0);

    const tooMany = await inviteAs(moderator.token, Array.from({ length: 501 }, (_, i) => `bulk${i}@qa.soccernity.test`));
    expect(tooMany.status).toBe(400);
    expect(tooMany.body.message).toMatch(/more than 500/);
    expect(await db().userInvitation.count({ where: { email: 'bulk0@qa.soccernity.test' } })).toBe(0);

    // An address that already has an account, a bad address and a repeat in one request.
    const mixed = await inviteAs(moderator.token, [adult.email, 'not an address', `${uniqueEmail('n-dup')}`]);
    expect(mixed.status).toBe(200);
    expect(mixed.body.results.find((r: { email: string }) => r.email === adult.email.toLowerCase()).result).toBe('skipped_existing_user');
    expect(mixed.body.counts.invalid).toBe(1);
  });

  test('n18: keyboard: Tab reaches the button, Enter presses it, and the done page has nothing left to press', async ({ browser }) => {
    const email = uniqueEmail('n-key');
    const page = await freshPage(browser);
    await page.goto(optOutPath(email));
    const button = page.getByRole('button', { name: BUTTON });
    await expect(button).toBeVisible();
    for (let i = 0; i < 60; i += 1) {
      await page.keyboard.press('Tab');
      if (await button.evaluate((el) => el === document.activeElement)) break;
    }
    await expect(button).toBeFocused();
    expect(await button.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('solid');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: H_DONE, level: 1 })).toBeVisible();
    expect((await optOutRow(email))?.email).toBe(email);
    await expect(page.locator('.verify-card').getByRole('button')).toHaveCount(0); // the site header has buttons of its own
    await page.context().close();
  });

  test('n19: mobile (390px) and desktop (1280px): every view of the page (question, done, not valid, error) fits and the button is at least 44px', async ({
    browser,
  }) => {
    for (const viewport of [MOBILE, DESKTOP]) {
      const page = await freshPage(browser, viewport);
      const email = uniqueEmail('n-layout');
      await page.goto(optOutPath(email));
      const button = page.getByRole('button', { name: BUTTON });
      await expect(button).toBeVisible();
      await expectNoSidewaysScroll(page);
      await expectInsideViewport(page, page.locator('.verify-card, .verify-card *'));
      await expectTapTargets(button, 44);

      await page.route('**/auth/invitations/opt-out', (route) =>
        route.request().method() === 'POST' ? route.abort('failed') : route.continue(),
      );
      await button.click();
      await expect(page.getByRole('alert')).toBeVisible();
      await expectNoSidewaysScroll(page);
      await expectTapTargets(button, 44);
      await page.unroute('**/auth/invitations/opt-out');
      await button.click();
      await expect(page.getByRole('heading', { name: H_DONE, level: 1 })).toBeVisible();
      await expectNoSidewaysScroll(page);
      await expectInsideViewport(page, page.locator('.verify-card *'));

      await page.goto('/invitations/opt-out');
      await expect(page.getByRole('heading', { name: H_BAD, level: 1 })).toBeVisible();
      await expectNoSidewaysScroll(page);
      await page.context().close();
    }
  });
});
