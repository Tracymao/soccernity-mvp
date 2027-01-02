import { test, expect, type Page } from '@playwright/test';
import { adminPageAs, api, createQaAdmin, db, emailsFor, userByEmail, waitForEmail, type QaAdmin } from '../support/helpers';
import {
  DOB_REASON,
  DESKTOP,
  MOBILE,
  failLoads,
  tryAgain,
  failRequests,
  fulfillJson,
  isoForAge,
  minorWithConfirmedGuardian,
  probeTableFrames,
  settled,
  sidewaysOverflow,
  type ChildWithGuardian,
} from '../support/q6-admin';
import { confirmStep } from '../support/admin-ui';

// Q6 part f: /users/dob-correction-requests. A date-of-birth correction that crosses an age line (here 17 to adult) does not apply
// at once: a vetted admin asks, a DIFFERENT vetted admin with the approver role (superadmin) approves, declines, or the asker
// withdraws. Unvetted admins are refused. Code: apps/admin/src/pages/users/{DobCorrectionRequestsPage,CorrectDobPage}.tsx,
// services/api/src/modules/admin-users/admin-user-dob-correction.service.ts.

test.use({ viewport: DESKTOP });

const letters = () => Array.from({ length: 6 }, () => 'bcdfghjklmnpqrstvwxz'[Math.floor(Math.random() * 20)]).join('');
const someone = (first: string) => `${first} ${letters()}`;

let asker: QaAdmin;
let approver: QaAdmin;
let secondVetted: QaAdmin;
let unvettedMod: QaAdmin;
let unvettedSuper: QaAdmin;

test.beforeAll(async () => {
  asker = await createQaAdmin('moderator', someone('Asha Asker'), { vetted: true });
  approver = await createQaAdmin('superadmin', someone('Abel Approver'), { vetted: true });
  secondVetted = await createQaAdmin('moderator', someone('Vik Vettedmod'), { vetted: true });
  unvettedMod = await createQaAdmin('moderator', someone('Una Unvetted'));
  unvettedSuper = await createQaAdmin('superadmin', someone('Uri Unvettedsuper'));
});

async function ask(child: ChildWithGuardian, by: QaAdmin = asker, dob = isoForAge(25), reason = DOB_REASON) {
  return api('POST', `/admin/users/${child.userId}/dob-correction`, { token: by.token, body: { dateOfBirth: dob, reason } });
}
const requestsOf = (userId: string) => db().dobCorrectionRequest.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });
async function openList(browser: import('@playwright/test').Browser, who: QaAdmin, size = DESKTOP): Promise<Page> {
  const page = await adminPageAs(browser, who.token);
  await page.setViewportSize(size);
  await page.goto('/users/dob-correction-requests');
  await settled(page);
  return page;
}
const rowFor = (page: Page, name: string) => page.getByRole('row').filter({ hasText: name });

test('a vetted admin asking to move a 17-year-old to adult is told it waits for a second approver, and nothing changes yet', async () => {
  const child = await minorWithConfirmedGuardian('dobq1', someone('Kit Child'));
  const before = await db().user.findUnique({ where: { id: child.userId } });
  const res = await ask(child);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  expect(res.body.status).toBe('approval_required');
  const after = await db().user.findUnique({ where: { id: child.userId } });
  expect(after.dateOfBirth).toBe(before.dateOfBirth);
  expect(after.isMinor).toBe(true);
  const rows = await requestsOf(child.userId);
  expect(rows).toHaveLength(1);
  // One open request per account.
  const again = await ask(child, secondVetted);
  expect(again.status).toBe(409);
  expect(again.body.message).toBe('A correction for this account is already waiting for approval.');
  expect(await requestsOf(child.userId)).toHaveLength(1);
  // No guardian email yet: nothing has been applied.
  expect(emailsFor(child.guardianEmail, 'guardian-safety-notice')).toHaveLength(0);
});

test('the correction form shows "Waiting for a second approver" with a link to the pending list', async ({ browser }) => {
  const child = await minorWithConfirmedGuardian('dobq2', someone('Lou Child'));
  const page = await adminPageAs(browser, asker.token);
  await page.goto(`/users/${child.userId}/dob-correction`);
  await settled(page);
  await page.locator('#dob-new').fill(isoForAge(25));
  await page.locator('#dob-reason').fill(DOB_REASON);
  await page.getByRole('button', { name: 'Review correction' }).click();
  const dialog = page.getByRole('dialog', { name: 'Confirm date of birth correction' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Confirm correction' }).click();
  const waiting = page.getByTestId('dob-waiting');
  await expect(waiting.getByRole('heading', { name: 'Waiting for a second approver' })).toBeVisible();
  await expect(waiting).toContainText('nothing has changed yet');
  await expect(waiting).toContainText('A different child-safety-vetted admin or superadmin has to approve it.');
  await expect(waiting).toContainText('Whether a guardian is emailed when it is approved depends on the account.');
  await waiting.getByRole('link', { name: 'Pending corrections' }).click();
  await expect(page).toHaveURL(/\/users\/dob-correction-requests$/);
  await expect(rowFor(page, child.name)).toBeVisible();
  expect((await requestsOf(child.userId)).length).toBe(1);
  await page.context().close();
});

test('the asker sees their own request marked "You" with only Withdraw; Withdraw closes it and changes nothing', async ({ browser }) => {
  const child = await minorWithConfirmedGuardian('dobq3', someone('Max Child'));
  expect((await ask(child)).status).toBe(200);
  const page = await openList(browser, asker);
  await expect(page.getByRole('heading', { level: 1, name: 'Pending date-of-birth corrections' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to users' })).toBeVisible();
  for (const head of ['User', 'Age group', 'Asked by', 'Asked', 'Closes', 'Reason', 'Action']) await expect(page.getByRole('columnheader', { name: head, exact: true })).toBeVisible();
  const row = rowFor(page, child.name);
  await expect(row).toBeVisible();
  await expect(row).toContainText('Under 18 → Adult');
  await expect(row).toContainText('You');
  await expect(row).toContainText(DOB_REASON);
  await expect(row.getByRole('button', { name: 'Approve' })).toHaveCount(0);
  await expect(row.getByRole('button', { name: 'Decline' })).toHaveCount(0);
  // The list never shows a date of birth.
  await expect(row).not.toContainText(/\b(19|20)\d{2}\b/);
  await row.getByRole('button', { name: 'Withdraw' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Request closed. Nothing was changed.' })).toBeVisible();
  await expect(rowFor(page, child.name)).toHaveCount(0);
  const rows = await requestsOf(child.userId);
  expect(rows[0].status).not.toBe('pending');
  expect((await db().user.findUnique({ where: { id: child.userId } })).isMinor).toBe(true);
  expect(emailsFor(child.guardianEmail, 'guardian-safety-notice')).toHaveLength(0);
  await page.context().close();
});

test('the asker cannot approve their own request (the server says a different admin must), and a vetted moderator who is not a superadmin cannot approve either', async ({ browser }) => {
  const child = await minorWithConfirmedGuardian('dobq4', someone('Ned Child'));
  // A superadmin who asked is a role that may approve, so the only thing left to refuse is "the same person".
  expect((await ask(child, approver)).status).toBe(200);
  const [req] = await requestsOf(child.userId);
  const self = await api('POST', `/admin/users/dob-correction-requests/${req.id}/approve`, { token: approver.token });
  expect(self.status).toBe(403);
  expect(self.body.message).toBe('A different admin must approve this correction.');
  // A moderator who asked is refused on the role first: only a superadmin approves.
  const own = await api('POST', `/admin/users/dob-correction-requests/${req.id}/approve`, { token: asker.token });
  expect(own.status).toBe(403);
  expect(own.body.message).toBe('Only a superadmin can approve this correction.');
  const mod = await api('POST', `/admin/users/dob-correction-requests/${req.id}/approve`, { token: secondVetted.token });
  expect(mod.status).toBe(403);
  expect(mod.body.message).toBe('Only a superadmin can approve this correction.');
  expect((await db().user.findUnique({ where: { id: child.userId } })).isMinor).toBe(true);
  expect((await requestsOf(child.userId))[0].status).toBe(req.status);
  // A moderator who did not ask cannot withdraw it either.
  const w = await api('POST', `/admin/users/dob-correction-requests/${req.id}/decline`, { token: secondVetted.token });
  expect(w.status).toBe(403);
  expect((await requestsOf(child.userId))[0].status).toBe(req.status);
  // The list offers that moderator neither button on a request somebody else made.
  const page = await openList(browser, secondVetted);
  const row = rowFor(page, child.name);
  await expect(row).toBeVisible();
  await expect(row.getByRole('button', { name: 'Approve' })).toHaveCount(0);
  await expect(row.getByRole('button', { name: 'Decline' })).toHaveCount(0);
  await page.context().close();
});

test('the approver declines: "Request closed. Nothing was changed.", the account stays under 18 and the guardian is not emailed', async ({ browser }) => {
  const child = await minorWithConfirmedGuardian('dobq5', someone('Ola Child'));
  expect((await ask(child)).status).toBe(200);
  const page = await openList(browser, approver);
  const row = rowFor(page, child.name);
  await expect(row).toBeVisible();
  await expect(row).toContainText(asker.fullName);
  await expect(row).not.toContainText('You');
  await expect(row.getByRole('button', { name: 'Withdraw' })).toHaveCount(0);
  await row.getByRole('button', { name: 'Decline' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Request closed. Nothing was changed.' })).toBeVisible();
  await expect(rowFor(page, child.name)).toHaveCount(0);
  const user = await db().user.findUnique({ where: { id: child.userId } });
  expect(user.isMinor).toBe(true);
  expect((await requestsOf(child.userId))[0].status).not.toBe('pending');
  await new Promise((r) => setTimeout(r, 1000));
  expect(emailsFor(child.guardianEmail, 'guardian-safety-notice')).toHaveLength(0);
  await page.context().close();
});

test('the approver approves: the correction is applied, the guardian is emailed once, and the request leaves the list', async ({ browser }) => {
  const child = await minorWithConfirmedGuardian('dobq6', someone('Pru Child'));
  expect((await ask(child)).status).toBe(200);
  const page = await openList(browser, approver);
  const row = rowFor(page, child.name);
  await row.getByRole('button', { name: 'Approve' }).click();
  await confirmStep(page, 'Approve this date of birth correction?', 'Approve');
  await expect(page.getByRole('status').filter({ hasText: /^Correction approved and applied\.$/ })).toBeVisible();
  await expect(rowFor(page, child.name)).toHaveCount(0);
  const user = await userByEmail(child.email);
  expect(user.isMinor).toBe(false);
  const mail = await waitForEmail(child.guardianEmail, 'guardian-safety-notice');
  expect(mail.data.summary).toContain('was corrected by Soccernity');
  expect(String(mail.data.summary)).toContain('date of birth');
  expect(emailsFor(child.guardianEmail, 'guardian-safety-notice')).toHaveLength(1);
  // Approving the same request again is refused and nothing more is sent.
  const [req] = await requestsOf(child.userId);
  const again = await api('POST', `/admin/users/dob-correction-requests/${req.id}/approve`, { token: approver.token });
  expect(again.status).toBeGreaterThanOrEqual(400);
  await new Promise((r) => setTimeout(r, 800));
  expect(emailsFor(child.guardianEmail, 'guardian-safety-notice')).toHaveLength(1);
  await page.context().close();
});

test('an admin who is not child-safety vetted gets the "Needs child-safety vetting" card, never a list; the API refuses both the list and a request', async ({ browser }) => {
  for (const who of [unvettedMod, unvettedSuper]) {
    const page = await openList(browser, who);
    await expect(page.getByText('Needs child-safety vetting').first()).toBeVisible();
    await expect(
      page.getByText(
        "These requests are about a child's account, so only a child-safety-vetted admin can open them. Nothing was changed. Ask a superadmin to review your vetting status if you believe this is wrong.",
      ),
    ).toBeVisible();
    await expect(page.getByRole('table', { name: 'Pending date-of-birth corrections' })).toHaveCount(0);
    await page.context().close();
    const res = await api('GET', '/admin/users/dob-correction-requests', { token: who.token });
    expect(res.status).toBe(403);
  }
  const child = await minorWithConfirmedGuardian('dobq7', someone('Quin Child'));
  const refused = await ask(child, unvettedMod);
  expect(refused.status).toBe(403);
  expect(refused.body.message).toBe('This action requires a child-safety-vetted admin.');
  expect(await requestsOf(child.userId)).toHaveLength(0);
  expect((await db().user.findUnique({ where: { id: child.userId } })).isMinor).toBe(true);
});

test('editors and tournament coordinators: the API refuses, and both see the no-access page', async ({ browser }) => {
  const editor = await createQaAdmin('editor', someone('Edd Editor'));
  const coordinator = await createQaAdmin('tournament_coordinator', someone('Cora Coordinator'));
  expect((await api('GET', '/admin/users/dob-correction-requests', { token: editor.token })).status).toBe(403);
  expect((await api('GET', '/admin/users/dob-correction-requests', { token: coordinator.token })).status).toBe(403);
  const page = await adminPageAs(browser, coordinator.token);
  await page.goto('/users/dob-correction-requests');
  await settled(page);
  await expect(page.getByTestId('no-access')).toBeVisible();
  await page.context().close();
  const ep = await openList(browser, editor);
  await expect(ep.getByTestId('no-access').getByRole('heading', { name: 'You don’t have access to this page.', exact: true })).toBeVisible();
  await expect(ep.getByRole('button', { name: 'Try again' })).toHaveCount(0);
  await expect(ep.getByRole('row')).toHaveCount(0);
  await ep.context().close();
});

test('with nothing waiting the list says "No corrections are waiting for approval."', async ({ browser }) => {
  const page = await adminPageAs(browser, approver.token);
  const stop = await fulfillJson(page, /\/admin\/users\/dob-correction-requests/, { items: [], nextCursor: null });
  await page.goto('/users/dob-correction-requests');
  await settled(page);
  await expect(page.getByText('No corrections are waiting for approval.')).toBeVisible();
  await stop();
  await page.context().close();
});

test('a failed load shows the message, and "Try again" gets the list', async ({ browser }) => {
  const child = await minorWithConfirmedGuardian('dobq8', someone('Rae Child'));
  expect((await ask(child)).status).toBe(200);
  const page = await adminPageAs(browser, approver.token);
  const fault = await failLoads(page, /\/admin\/users\/dob-correction-requests(\?|$)/);
  await page.goto('/users/dob-correction-requests');
  await settled(page);
  await expect(page.getByRole('alert')).toBeVisible();
  expect(fault.failed()).toBeGreaterThan(0);
  await fault.stop();
  await tryAgain(page);
  await expect(rowFor(page, child.name)).toBeVisible();
  await page.context().close();
});

test('a failed Approve keeps the row and shows an error; nothing was applied', async ({ browser }) => {
  const child = await minorWithConfirmedGuardian('dobq9', someone('Sid Child'));
  expect((await ask(child)).status).toBe(200);
  const page = await openList(browser, approver);
  const fault = await failRequests(page, /\/approve$/, { times: 1, method: 'POST', status: 500 });
  await rowFor(page, child.name).getByRole('button', { name: 'Approve' }).click();
  await confirmStep(page, 'Approve this date of birth correction?', 'Approve');
  await expect(page.getByRole('alert')).toBeVisible();
  expect(fault.failed()).toBe(1);
  await expect(rowFor(page, child.name)).toBeVisible();
  expect((await db().user.findUnique({ where: { id: child.userId } })).isMinor).toBe(true);
  await page.context().close();
});

test('at 390px the pending list is not cut off and the page does not scroll sideways', async ({ browser }) => {
  const child = await minorWithConfirmedGuardian('dobqa', someone('Tia Child'));
  expect((await ask(child)).status).toBe(200);
  const page = await openList(browser, approver, MOBILE);
  await expect(rowFor(page, child.name)).toBeVisible();
  expect(await sidewaysOverflow(page)).toBe(0);
  expect((await probeTableFrames(page)).filter((f) => f.cutOff)).toEqual([]);
  const row = rowFor(page, child.name);
  for (const name of ['Approve', 'Decline']) {
    const box = await row.getByRole('button', { name }).boundingBox();
    expect(box!.x + box!.width, `${name} inside the screen`).toBeLessThanOrEqual(MOBILE.width);
  }
  await page.context().close();
});
