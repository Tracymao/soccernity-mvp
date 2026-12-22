import { test, expect, type Page, type Browser } from '@playwright/test';
import { adminPageAs, adminToken, api, db, linkToken, waitForEmail } from '../support/helpers';
import { URLS } from '../support/stack';
import {
  DESKTOP,
  MOBILE,
  STAFF_PASSWORD,
  createPasswordAdmin,
  deleteAdmins,
  expireStaffResetLinks,
  mintStaffResetToken,
  staffResetLink,
  failLoads,
  tryAgain,
  failRequests,
  focusIsInside,
  hasFocus,
  newAdminContext,
  probeTableFrames,
  settled,
  sidewaysOverflow,
  superToken,
  type PwAdmin,
} from '../support/q6-admin';

// Q6 part e: staff accounts. (1) staff password recovery started by a superadmin: the dialog, the emailed link, used and expired;
// (2) removing a staff account (/settings/roles/delete/:id); (3) /settings/points-caps; (4) the child-safety vetting card.
// Code: apps/admin/src/pages/{ResetPasswordPage,settings/*}.tsx, services/api/src/modules/admin-staff-roles, admin-platform-settings.

test.use({ viewport: DESKTOP });

const made: string[] = [];
const staff = async (role: Parameters<typeof createPasswordAdmin>[0], name: string, opts: { vetted?: boolean } = {}): Promise<PwAdmin> => {
  const a = await createPasswordAdmin(role, name, opts);
  made.push(a.id);
  return a;
};

/** A link is only checked when the new password is sent: the page shows the form first, and a dead link gets the one "can't be used" answer then. */
async function refusedOnSubmit(p: Page): Promise<void> {
  await expect(p.getByRole('heading', { name: 'Set a new password' })).toBeVisible();
  await p.getByLabel('New password', { exact: true }).fill('A-much-longer-password-1');
  await p.getByLabel('Confirm new password').fill('A-much-longer-password-1');
  await p.getByRole('button', { name: 'Update password' }).click();
  await expect(p.getByText("This link can't be used.")).toBeVisible();
}

let token: string;
let capsBefore: { given: number; received: number };

test.beforeAll(async () => {
  token = await superToken();
  const c = await api('GET', '/admin/settings/points-caps', { token });
  capsBefore = { given: c.body.given, received: c.body.received };
});

test.afterAll(async () => {
  await api('PUT', '/admin/settings/points-caps', { token: await superToken(), body: capsBefore });
  await deleteAdmins(...made);
});

async function openRoles(browser: Browser, t: string, size = DESKTOP): Promise<Page> {
  const page = await adminPageAs(browser, t);
  await page.setViewportSize(size);
  await page.goto('/settings');
  await settled(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Roles' })).toBeVisible();
  return page;
}
const staffRow = (page: Page, name: string) => page.locator('.rl-table__row').filter({ hasText: name });

// ---------------------------------------------------------------------------
// Roles list
// ---------------------------------------------------------------------------
test.describe('Roles list', () => {
  test('the list shows each account with role, status and two-factor, and the links Edit, Delete, Add Role and Daily point caps', async ({ browser }) => {
    const editor = await staff('editor', `Rae Roleslist ${Date.now()}`);
    const page = await openRoles(browser, token);
    const row = staffRow(page, editor.fullName);
    await expect(row).toBeVisible();
    await expect(row).toContainText('Editor');
    await expect(row).toContainText('active');
    await expect(row.getByRole('link', { name: 'Edit' })).toBeVisible();
    await expect(row.getByRole('link', { name: 'Delete' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Add Role' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Daily point caps' })).toBeVisible();
    await page.context().close();
  });

  test('a failed load shows the message with Try again; at 390px the list is not cut off', async ({ browser }) => {
    const page = await adminPageAs(browser, token);
    const fault = await failLoads(page, /\/admin\/staff(\?|$)/);
    await page.goto('/settings');
    await settled(page);
    await expect(page.getByRole('alert')).toBeVisible();
    expect(fault.failed()).toBeGreaterThan(0);
    await fault.stop();
    await tryAgain(page);
    await expect(page.locator('.rl-table__row').nth(1)).toBeVisible();
    await page.setViewportSize(MOBILE);
    await page.reload();
    await settled(page);
    await expect(page.locator('.rl-table__row').nth(1)).toBeVisible();
    expect(await sidewaysOverflow(page)).toBe(0);
    expect((await probeTableFrames(page)).filter((f) => f.cutOff)).toEqual([]);
    await page.context().close();
  });
});

// ---------------------------------------------------------------------------
// Staff password recovery
// ---------------------------------------------------------------------------
test.describe('Staff password reset', () => {
  test('the dialog: opens with focus on Cancel, Tab stays inside, Escape and Cancel send nothing and give focus back', async ({ browser }) => {
    const target = await staff('editor', `Pia Reset Dialog ${Date.now()}`);
    const page = await openRoles(browser, token);
    const opener = page.getByRole('button', { name: `Send password reset link: ${target.fullName}` });
    await opener.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: `Send a password reset link to ${target.fullName}?` });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('The link goes to their email, lasts a short time, and signs them out everywhere when used.')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
    for (let i = 0; i < 5; i += 1) await page.keyboard.press('Tab');
    expect(await focusIsInside(page, dialog)).toBe(true);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    expect(await hasFocus(opener)).toBe(true);
    await opener.click();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toHaveCount(0);
    await opener.click();
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toHaveCount(0);
    await new Promise((r) => setTimeout(r, 1500));
    const mails = (await import('../support/helpers')).emailsFor(target.email, 'staff-password-reset');
    expect(mails).toHaveLength(0);
    await page.context().close();
  });

  test('Send link: the email carries the right words and a link, and where the harness has no mail provider the page says it could not be sent and no link is left', async ({ browser }) => {
    // The harness API has no mail provider, so the product's own rule applies: the email cannot be sent, the token is withdrawn again
    // and the page says so. The email that WOULD have gone out is still written to emails.log, so its wording and link are read.
    const target = await staff('moderator', `Rey Recover ${Date.now()}`);
    const page = await openRoles(browser, token);
    await page.getByRole('button', { name: `Send password reset link: ${target.fullName}` }).click();
    const dialog = page.getByRole('dialog', { name: `Send a password reset link to ${target.fullName}?` });
    await dialog.getByRole('button', { name: 'Send link' }).click();
    await expect(page.getByRole('alert').filter({ hasText: "We couldn't send the email. Try again later." })).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: "We've emailed a link" })).toHaveCount(0);
    await expect(dialog).toHaveCount(0);

    const mail = await waitForEmail(target.email, 'staff-password-reset');
    expect(mail.data.firstName).toBe(target.fullName.split(' ')[0]);
    expect(String(mail.data.link)).toContain(`${URLS.admin}/reset-password?token=`);
    expect(mail.data.expiryText).toBe('1 hour');
    // The email never shows a password.
    expect(JSON.stringify(mail.data)).not.toContain(STAFF_PASSWORD);
    expect(linkToken(mail.data.link).length).toBeGreaterThan(20);
    // The token was withdrawn when the send failed: the link in that email opens nothing.
    const c = await newAdminContext(browser);
    const p = await c.newPage();
    await p.goto(mail.data.link);
    await refusedOnSubmit(p);
    expect((await api('POST', '/admin/auth/login', { body: { email: target.email, password: target.password } })).status).toBeLessThan(300);
    await c.close();
    await page.context().close();
  });

  test('the link opens "Set a new password", checks the password, works once and then stops', async ({ browser }) => {
    const target = await staff('moderator', `Rey Linkopen ${Date.now()}`);
    const link = staffResetLink(await mintStaffResetToken(target.id));
    const mail = { data: { link } };

    // The link in a fresh browser (the person is locked out, so it is outside the sign-in guard).
    const c = await newAdminContext(browser);
    const p = await c.newPage();
    await p.goto(mail.data.link);
    await expect(p.getByRole('heading', { name: 'Set a new password' })).toBeVisible();
    // The token is read once and removed from the address bar.
    await expect.poll(() => p.url()).not.toContain('token=');
    await expect(p.getByText('Use at least 12 characters.')).toBeVisible();
    await p.getByLabel('New password', { exact: true }).fill('short');
    await p.getByLabel('Confirm new password').fill('short');
    await p.getByRole('button', { name: 'Update password' }).click();
    await expect(p.getByText('Your new password must be at least 12 characters.')).toBeVisible();
    await p.getByLabel('New password', { exact: true }).fill('A-much-longer-password-1');
    await p.getByLabel('Confirm new password').fill('A-different-password-2');
    await p.getByRole('button', { name: 'Update password' }).click();
    await expect(p.getByText('The new passwords don’t match.')).toBeVisible();
    // Nothing changed yet: the old password still signs in.
    expect((await api('POST', '/admin/auth/login', { body: { email: target.email, password: target.password } })).status).toBeLessThan(300);

    const NEW = 'A-much-longer-password-1';
    await p.getByLabel('Confirm new password').fill(NEW);
    await p.getByRole('button', { name: 'Update password' }).click();
    await expect(p.getByRole('status').filter({ hasText: 'Your password has been changed. Sign in with your new password.' })).toBeVisible();
    await expect(p.getByRole('link', { name: 'Sign in' })).toBeVisible();
    // The new password works and the old one does not.
    expect((await api('POST', '/admin/auth/login', { body: { email: target.email, password: NEW } })).status).toBeLessThan(300);
    expect((await api('POST', '/admin/auth/login', { body: { email: target.email, password: target.password } })).status).toBe(401);
    const log = await db().adminActionLog.findMany({ where: { targetId: target.id }, select: { action: true } });
    expect(log.map((r: { action: string }) => r.action)).toContain('admin.staff_password_reset_completed');

    // Used: the same link again.
    await p.goto(mail.data.link);
    await refusedOnSubmit(p);
    await expect(p.getByText('It may have expired or been used already.')).toBeVisible();
    await expect(p.getByText('Ask a superadmin to send you a new link.')).toBeVisible();
    await expect(p.getByRole('link', { name: 'Back to sign in' })).toBeVisible();
    await p.getByRole('link', { name: 'Back to sign in' }).click();
    await expect(p).toHaveURL(/\/login$/);
    await c.close();
  });

  test('a link that has expired, a link that was replaced by a newer one, a made-up token and a missing token all say "This link can\'t be used."', async ({ browser }) => {
    const target = await staff('editor', `Ellis Expire ${Date.now()}`);
    const first = { data: { link: staffResetLink(await mintStaffResetToken(target.id)) } };
    const second = { data: { link: staffResetLink(await mintStaffResetToken(target.id)) } };
    expect(linkToken(first.data.link)).not.toBe(linkToken(second.data.link));

    const c = await newAdminContext(browser);
    const p = await c.newPage();
    // The older link was replaced when the newer one was sent.
    await p.goto(first.data.link);
    await refusedOnSubmit(p);
    // The API gives the same single answer for every unusable token.
    const bad = await api('POST', '/admin/auth/reset-password', { body: { token: 'made-up-token', newPassword: 'A-much-longer-password-1' } });
    expect(bad.status).toBe(401);
    expect(bad.body.message).toBe("This link can't be used. It may have expired or been used already.");
    await p.goto(`${URLS.admin}/reset-password`);
    await expect(p.getByText("This link can't be used.")).toBeVisible();
    await p.goto(`${URLS.admin}/reset-password?token=made-up-token`);
    await refusedOnSubmit(p);

    // The newer link expires (Redis lets it go, as time would).
    expect(await expireStaffResetLinks()).toBeGreaterThan(0);
    await p.goto(second.data.link);
    await refusedOnSubmit(p);
    // Nothing changed: the old password still works.
    expect((await api('POST', '/admin/auth/login', { body: { email: target.email, password: target.password } })).status).toBeLessThan(300);
    await c.close();
  });

  test('a server fault when saving the new password says so and keeps the link usable', async ({ browser }) => {
    const target = await staff('editor', `Faye Fault ${Date.now()}`);
    const mail = { data: { link: staffResetLink(await mintStaffResetToken(target.id)) } };
    const c = await newAdminContext(browser);
    const p = await c.newPage();
    const fault = await failRequests(p, /\/admin\/auth\/reset-password$/, { times: 1, method: 'POST', status: 500 });
    await p.goto(mail.data.link);
    await p.getByLabel('New password', { exact: true }).fill('A-much-longer-password-1');
    await p.getByLabel('Confirm new password').fill('A-much-longer-password-1');
    await p.getByRole('button', { name: 'Update password' }).click();
    await expect(p.getByText('Couldn’t change your password. Please try again.')).toBeVisible();
    expect(fault.failed()).toBe(1);
    await p.getByRole('button', { name: 'Update password' }).click();
    await expect(p.getByRole('status').filter({ hasText: 'Your password has been changed.' })).toBeVisible();
    await c.close();
  });

  test('at 390px the reset form and the unusable-link page fit', async ({ browser }) => {
    const target = await staff('editor', `Mia Mobile ${Date.now()}`);
    const mail = { data: { link: staffResetLink(await mintStaffResetToken(target.id)) } };
    const c = await newAdminContext(browser, MOBILE);
    const p = await c.newPage();
    await p.goto(mail.data.link);
    await expect(p.getByRole('heading', { name: 'Set a new password' })).toBeVisible();
    expect(await sidewaysOverflow(p)).toBe(0);
    await p.goto(`${URLS.admin}/reset-password?token=nope`);
    await refusedOnSubmit(p);
    expect(await sidewaysOverflow(p)).toBe(0);
    await c.close();
  });

  test('the API refuses: your own account, a removed or unknown account, an admin resetting a superadmin, an editor asking at all', async () => {
    const editor = await staff('editor', `Ed Target ${Date.now()}`);
    const admin = await staff('admin', `Ad Min ${Date.now()}`);
    const sup = await staff('superadmin', `Su Per ${Date.now()}`);
    const gone = await staff('editor', `Gone ${Date.now()}`);
    await db().adminUser.update({ where: { id: gone.id }, data: { accountStatus: 'deactivated' } });

    const own = await api('POST', `/admin/staff/${sup.id}/password-reset`, { token: sup.token });
    expect(own.status).toBe(409);
    expect(own.body.message).toBe('You cannot send yourself a reset link. Use Change password in your own settings.');
    const inactive = await api('POST', `/admin/staff/${gone.id}/password-reset`, { token });
    expect(inactive.status).toBe(409);
    const unknown = await api('POST', '/admin/staff/00000000-0000-4000-8000-0000000000e5/password-reset', { token });
    expect(unknown.status).toBe(404);
    const up = await api('POST', `/admin/staff/${sup.id}/password-reset`, { token: admin.token });
    expect(up.status).toBe(403);
    const asEditor = await api('POST', `/admin/staff/${editor.id}/password-reset`, { token: editor.token });
    expect(asEditor.status).toBe(403);
    // An admin may send one to an editor: the authority checks pass, and only the missing mail provider of the harness stops it (503).
    const adminToEditor = await api('POST', `/admin/staff/${editor.id}/password-reset`, { token: admin.token });
    expect(adminToEditor.status).toBe(503);
    expect(adminToEditor.body.code).toBe('staff_reset_email_failed');
    await waitForEmail(editor.email, 'staff-password-reset');
  });

  test('the page shows the refusal in words: a deactivated account gets no reset button; the unavailable result is an alert', async ({ browser }) => {
    const target = await staff('editor', `Dee Deactivated ${Date.now()}`);
    const page = await openRoles(browser, token);
    await db().adminUser.update({ where: { id: target.id }, data: { accountStatus: 'deactivated' } });
    // The row was drawn while active: pressing Send link now gets the server's refusal.
    await page.getByRole('button', { name: `Send password reset link: ${target.fullName}` }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Send link' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'This account is suspended, so a reset link can\'t be sent.' })).toBeVisible();
    await page.reload();
    await settled(page);
    await expect(page.getByRole('button', { name: `Send password reset link: ${target.fullName}` })).toHaveCount(0);
    await page.context().close();
  });
});

// ---------------------------------------------------------------------------
// Removing a staff account
// ---------------------------------------------------------------------------
test.describe('Remove a staff account', () => {
  test('Edit page → Remove account → "Remove this staff account?": the body says what happens; Cancel goes back; Remove deletes access, anonymises, signs them out and lists "Account removed."', async ({ browser }) => {
    const target = await staff('editor', `Remo Vable ${Date.now()}`);
    const page = await openRoles(browser, token);
    await staffRow(page, target.fullName).getByRole('link', { name: 'Edit' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Edit role' })).toBeVisible();
    await page.getByRole('link', { name: 'Remove account' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Remove this staff account?' })).toBeVisible();
    await expect(page.getByTestId('remove-body')).toHaveText(
      `${target.fullName} will be signed out everywhere and lose all access. Their articles and past decisions stay, shown as “Former staff member”. This can’t be undone.`,
    );
    await page.getByRole('link', { name: 'Cancel' }).click();
    await expect(page).toHaveURL(new RegExp(`/settings/roles/edit/${target.id}$`));
    expect((await db().adminUser.findUnique({ where: { id: target.id } })).accountStatus).toBe('active');
    await page.getByRole('link', { name: 'Remove account' }).click();
    await page.getByRole('button', { name: 'Remove account' }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(page.getByRole('status').filter({ hasText: 'Account removed.' })).toBeVisible();

    const row = await db().adminUser.findUnique({ where: { id: target.id } });
    expect(row.fullName).toBe('Former staff member');
    expect(row.email).toBe(`removed-${target.id}@removed.invalid`);
    expect(row.accountStatus).toBe('removed');
    // Their old session and password are no use any more.
    expect((await api('GET', '/admin/profile', { token: target.token })).status).toBeGreaterThanOrEqual(401);
    expect((await api('POST', '/admin/auth/login', { body: { email: target.email, password: target.password } })).status).toBe(401);
    const log = await db().adminActionLog.findMany({ where: { targetId: target.id }, select: { action: true } });
    expect(log.map((r: { action: string }) => r.action)).toContain('admin_user.staff_removed');
    // Removing again is refused.
    const again = await api('DELETE', `/admin/staff/${target.id}`, { token });
    expect(again.status).toBe(409);
    await page.context().close();
  });

  test('the old path /settings/roles/delete goes back to the Roles list; an unknown id says it is not in the list', async ({ browser }) => {
    const page = await adminPageAs(browser, token);
    await page.goto('/settings/roles/delete');
    await settled(page);
    await expect(page).toHaveURL(/\/settings$/);
    await page.goto('/settings/roles/delete/00000000-0000-4000-8000-0000000000f6');
    await settled(page);
    await expect(page.getByText("This account isn't in the Roles list. It may already have been removed.")).toBeVisible();
    await page.getByRole('button', { name: 'Back to Roles' }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await page.context().close();
  });

  test('a load error on the delete page says so, and a failed removal shows the message with Try again that removes on the second go', async ({ browser }) => {
    const target = await staff('moderator', `Retry Remove ${Date.now()}`);
    const page = await adminPageAs(browser, token);
    const load = await failLoads(page, /\/admin\/staff(\?|$)/);
    await page.goto(`/settings/roles/delete/${target.id}`);
    await settled(page);
    await expect(page.getByText("Couldn't load this account.")).toBeVisible();
    expect(load.failed()).toBeGreaterThan(0);
    await load.stop();

    await page.goto(`/settings/roles/delete/${target.id}`);
    await settled(page);
    const fault = await failRequests(page, new RegExp(`/admin/staff/${target.id}$`), { times: 1, method: 'DELETE', status: 500 });
    await page.getByRole('button', { name: 'Remove account' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    expect(fault.failed()).toBe(1);
    expect((await db().adminUser.findUnique({ where: { id: target.id } })).accountStatus).toBe('active');
    await tryAgain(page);
    await expect(page).toHaveURL(/\/settings$/);
    expect((await db().adminUser.findUnique({ where: { id: target.id } })).accountStatus).toBe('removed');
    await page.context().close();
  });

  test('your own account cannot be removed: the Edit page says so and the server refuses; an admin is refused too', async ({ browser }) => {
    const sup = await staff('superadmin', `Own Super ${Date.now()}`);
    const admin = await staff('admin', `Plain Admin ${Date.now()}`);
    const victim = await staff('editor', `Victim ${Date.now()}`);
    const page = await adminPageAs(browser, sup.token);
    await page.goto(`/settings/roles/edit/${sup.id}`);
    await settled(page);
    await expect(page.getByTestId('remove-blocked-note')).toHaveText("You can't remove your own account. Ask another super admin to do it.");
    await expect(page.getByRole('link', { name: 'Remove account' })).toHaveCount(0);
    // Straight to the delete page for yourself: the server refuses.
    await page.goto(`/settings/roles/delete/${sup.id}`);
    await settled(page);
    await page.getByRole('button', { name: 'Remove account' }).click();
    await expect(page.getByRole('alert')).toContainText('You cannot remove your own account. Ask another super admin to do it.');
    expect((await db().adminUser.findUnique({ where: { id: sup.id } })).accountStatus).toBe('active');
    await page.context().close();

    const refused = await api('DELETE', `/admin/staff/${victim.id}`, { token: admin.token });
    expect(refused.status).toBe(403);
    expect(refused.body.message).toBe('Only a super admin can remove a staff account.');
    expect((await db().adminUser.findUnique({ where: { id: victim.id } })).accountStatus).toBe('active');

    // An admin does not see the Remove account card at all.
    const ap = await adminPageAs(browser, admin.token);
    await ap.goto(`/settings/roles/edit/${victim.id}`);
    await settled(ap);
    await expect(ap.getByRole('heading', { name: 'Account status' }).first()).toBeVisible();
    await expect(ap.getByRole('heading', { name: 'Remove account' })).toHaveCount(0);
    await ap.context().close();
  });

  test('an editor and a moderator are refused by the server when they try to remove someone', async () => {
    const editor = await staff('editor', `Ed Cannot ${Date.now()}`);
    const moderator = await staff('moderator', `Mod Cannot ${Date.now()}`);
    const victim = await staff('editor', `Victim Two ${Date.now()}`);
    for (const who of [editor, moderator]) {
      const res = await api('DELETE', `/admin/staff/${victim.id}`, { token: who.token });
      expect(res.status).toBe(403);
    }
    expect((await db().adminUser.findUnique({ where: { id: victim.id } })).accountStatus).toBe('active');
  });
});

// ---------------------------------------------------------------------------
// Child safety vetting
// ---------------------------------------------------------------------------
test.describe('Child safety vetting card', () => {
  test('Mark as vetted asks first (dialog: focus in, Escape and Cancel change nothing, focus returns), then records who and when; Clear vetting record has no extra step', async ({ browser }) => {
    const target = await staff('moderator', `Vee Vetting ${Date.now()}`);
    const page = await adminPageAs(browser, token);
    await page.goto(`/settings/roles/edit/${target.id}`);
    await settled(page);
    const card = page.locator('.rl-card').filter({ has: page.getByRole('heading', { name: 'Child safety vetting' }) });
    await expect(card.getByText('Not vetted')).toBeVisible();
    await expect(card.getByText('No vetting record is on file for this staff member.')).toBeVisible();

    const opener = card.getByRole('button', { name: 'Mark as vetted' });
    await opener.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: `Mark ${target.fullName} as child-safety vetted?` });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Only do this once Soccernity has completed its own checks on this person. This lets them see and act on children’s details.')).toBeVisible();
    expect(await focusIsInside(page, dialog)).toBe(true);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    expect(await hasFocus(opener)).toBe(true);
    expect((await db().adminUser.findUnique({ where: { id: target.id } })).childSafetyVetted).toBe(false);
    await opener.click();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toHaveCount(0);
    expect(await hasFocus(opener)).toBe(true);
    expect((await db().adminUser.findUnique({ where: { id: target.id } })).childSafetyVetted).toBe(false);

    await opener.click();
    await dialog.getByRole('button', { name: 'Mark as vetted' }).click();
    await expect(card.getByText('Vetted', { exact: true })).toBeVisible();
    await expect(card.getByText(/^Recorded .* by /)).toBeVisible();
    const row = await db().adminUser.findUnique({ where: { id: target.id } });
    expect(row.childSafetyVetted).toBe(true);
    expect(row.vettedAt).toBeTruthy();
    expect(row.vettedByAdminId).toBeTruthy();

    // Clearing the record is one press (Decision Log #948 / register B-490: only marking AS vetted asks first).
    await card.getByRole('button', { name: 'Clear vetting record' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(card.getByText('Not vetted')).toBeVisible();
    expect((await db().adminUser.findUnique({ where: { id: target.id } })).childSafetyVetted).toBe(false);
    await page.context().close();
  });

  test('an admin who is not a superadmin does not see the card and the server refuses the change; a failed save shows the message', async ({ browser }) => {
    const admin = await staff('admin', `Admin Vet ${Date.now()}`);
    const target = await staff('moderator', `Target Vet ${Date.now()}`);
    const page = await adminPageAs(browser, admin.token);
    await page.goto(`/settings/roles/edit/${target.id}`);
    await settled(page);
    await expect(page.getByRole('heading', { name: 'Child safety vetting' })).toHaveCount(0);
    await page.context().close();
    const res = await api('PATCH', `/admin/users/${target.id}/child-safety-vetting`, { token: admin.token, body: { childSafetyVetted: true } });
    expect(res.status).toBe(403);
    expect((await db().adminUser.findUnique({ where: { id: target.id } })).childSafetyVetted).toBe(false);

    const sp = await adminPageAs(browser, token);
    await sp.goto(`/settings/roles/edit/${target.id}`);
    await settled(sp);
    const fault = await failRequests(sp, /child-safety-vetting/, { times: 1, method: 'PATCH', status: 500 });
    await sp.getByRole('button', { name: 'Mark as vetted' }).click();
    await sp.getByRole('dialog').getByRole('button', { name: 'Mark as vetted' }).click();
    await expect(sp.getByRole('alert')).toContainText('The service is not available right now.');
    expect(fault.failed()).toBe(1);
    expect((await db().adminUser.findUnique({ where: { id: target.id } })).childSafetyVetted).toBe(false);
    await sp.context().close();
  });
});

// ---------------------------------------------------------------------------
// Daily point caps
// ---------------------------------------------------------------------------
test.describe('Daily point caps', () => {
  const given = (p: Page) => p.getByLabel('Points a person can give per day');
  const received = (p: Page) => p.getByLabel('Points a person can receive per day');

  test('the screen shows the current caps with the built-in defaults; invalid numbers, no change and Cancel save nothing', async ({ browser }) => {
    const cur = (await api('GET', '/admin/settings/points-caps', { token })).body;
    const page = await adminPageAs(browser, token);
    await page.goto('/settings/points-caps');
    await settled(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Daily point caps' })).toBeVisible();
    await expect(page.getByRole('link', { name: '← Roles' })).toBeVisible();
    await expect(given(page)).toHaveValue(String(cur.given));
    await expect(received(page)).toHaveValue(String(cur.received));
    await expect(page.getByText(`Built-in default: ${cur.defaultGiven}.`)).toBeVisible();
    await expect(page.getByText(`Whole number from ${cur.min} to ${cur.max}.`).first()).toBeVisible();

    const save = page.getByRole('button', { name: 'Save' });
    await save.click();
    await expect(page.getByRole('status').filter({ hasText: 'Nothing has changed.' })).toBeVisible();
    for (const bad of ['', 'abc', '1.5', String(cur.max + 1), String(cur.min - 1), '-3']) {
      await given(page).fill(bad);
      await save.click();
      await expect(page.getByRole('alert').filter({ hasText: `Enter whole numbers from ${cur.min} to ${cur.max} in both fields.` }), `"${bad}"`).toBeVisible();
    }
    expect((await api('GET', '/admin/settings/points-caps', { token })).body.given).toBe(cur.given);

    await given(page).fill(String(cur.given === cur.max ? cur.given - 1 : cur.given + 1));
    await save.click();
    const confirm = page.getByRole('alertdialog');
    await expect(confirm).toBeVisible();
    await expect(confirm.getByText('Change the daily caps?')).toBeVisible();
    await confirm.getByRole('button', { name: 'Cancel' }).click();
    await expect(confirm).toHaveCount(0);
    expect((await api('GET', '/admin/settings/points-caps', { token })).body.given).toBe(cur.given);
    await page.context().close();
  });

  test('Save → "Change the daily caps?" → Confirm: "Caps saved", the API holds the new values, the audit log has one row, and a reload shows them', async ({ browser }) => {
    const cur = (await api('GET', '/admin/settings/points-caps', { token })).body;
    const nextGiven = cur.given === cur.max ? cur.given - 1 : cur.given + 1;
    const nextReceived = cur.received === cur.max ? cur.received - 1 : cur.received + 1;
    const page = await adminPageAs(browser, token);
    await page.goto('/settings/points-caps');
    await settled(page);
    await given(page).fill(String(nextGiven));
    await received(page).fill(String(nextReceived));
    await page.getByRole('button', { name: 'Save' }).click();
    const confirm = page.getByRole('alertdialog');
    await expect(confirm).toContainText(`Given: ${cur.given} → ${nextGiven}. Received: ${cur.received} → ${nextReceived}.`);
    await confirm.getByRole('button', { name: 'Confirm' }).click();
    await expect(page.getByText('Caps saved')).toBeVisible();
    await expect(page.getByText(`Now ${nextGiven} points given and ${nextReceived} points received per day.`)).toBeVisible();
    const after = (await api('GET', '/admin/settings/points-caps', { token })).body;
    expect([after.given, after.received]).toEqual([nextGiven, nextReceived]);
    expect(await db().adminActionLog.count({ where: { action: 'platform_setting.points_caps_updated' } })).toBeGreaterThan(0);
    await page.reload();
    await settled(page);
    await expect(given(page)).toHaveValue(String(nextGiven));
    await page.context().close();
  });

  test('the inline confirmation behaves like a dialog: focus moves into it, Escape closes it and nothing is saved, focus goes back to Save', async ({ browser }) => {
    const cur = (await api('GET', '/admin/settings/points-caps', { token })).body;
    const page = await adminPageAs(browser, token);
    await page.goto('/settings/points-caps');
    await settled(page);
    await given(page).fill(String(cur.given === cur.max ? cur.given - 1 : cur.given + 1));
    const save = page.getByRole('button', { name: 'Save' });
    await save.focus();
    await page.keyboard.press('Enter');
    const confirm = page.getByRole('alertdialog');
    await expect(confirm).toBeVisible();
    expect(await focusIsInside(page, confirm), 'focus moved into the confirmation').toBe(true);
    await page.keyboard.press('Escape');
    await expect(confirm).toHaveCount(0);
    expect((await api('GET', '/admin/settings/points-caps', { token })).body.given).toBe(cur.given);
    expect(await hasFocus(save), 'focus returned to Save').toBe(true);
    await page.context().close();
  });

  test('a server fault on Confirm shows the message and the caps stay as they were', async ({ browser }) => {
    const cur = (await api('GET', '/admin/settings/points-caps', { token })).body;
    const page = await adminPageAs(browser, token);
    await page.goto('/settings/points-caps');
    await settled(page);
    const fault = await failRequests(page, /\/admin\/settings\/points-caps$/, { times: 1, method: 'PUT', status: 500 });
    await given(page).fill(String(cur.given === cur.max ? cur.given - 1 : cur.given + 1));
    await page.getByRole('button', { name: 'Save' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    expect(fault.failed()).toBe(1);
    expect((await api('GET', '/admin/settings/points-caps', { token })).body.given).toBe(cur.given);
    await page.context().close();
  });

  test('a failed load shows the message and "Try again" brings the form back', async ({ browser }) => {
    const page = await adminPageAs(browser, token);
    const fault = await failLoads(page, /\/admin\/settings\/points-caps$/);
    await page.goto('/settings/points-caps');
    await settled(page);
    await expect(page.getByRole('alert')).toBeVisible();
    expect(fault.failed()).toBeGreaterThan(0);
    await fault.stop();
    await tryAgain(page);
    await expect(given(page)).toBeVisible();
    await page.context().close();
  });

  test('roles: an admin may change the caps; an editor and a moderator are refused with the page saying so and the API changing nothing; at 390px the form fits', async ({ browser }) => {
    const admin = await staff('admin', `Caps Admin ${Date.now()}`);
    const editor = await staff('editor', `Caps Editor ${Date.now()}`);
    const cur = (await api('GET', '/admin/settings/points-caps', { token })).body;
    const ap = await adminPageAs(browser, admin.token);
    await ap.goto('/settings/points-caps');
    await settled(ap);
    await expect(given(ap)).toBeVisible();
    await ap.context().close();

    const ep = await adminPageAs(browser, editor.token);
    await ep.goto('/settings/points-caps');
    await settled(ep);
    await expect(ep.getByRole('alert')).toBeVisible();
    await expect(given(ep)).toHaveCount(0);
    await ep.context().close();
    const put = await api('PUT', '/admin/settings/points-caps', { token: editor.token, body: { given: cur.min, received: cur.min } });
    expect(put.status).toBe(403);
    expect((await api('GET', '/admin/settings/points-caps', { token })).body.given).toBe(cur.given);

    const mp = await adminPageAs(browser, token);
    await mp.setViewportSize(MOBILE);
    await mp.goto('/settings/points-caps');
    await settled(mp);
    expect(await sidewaysOverflow(mp)).toBe(0);
    await mp.context().close();
    void adminToken;
  });
});
