import { test, expect, type Page } from '@playwright/test';
import { adminPageAs, api, createQaAdmin, db, verifiedAccount, type QaAdmin, type Verified } from '../support/helpers';
import { URLS } from '../support/stack';
import { MOBILE, settled, sidewaysOverflow } from '../support/q6-admin';

// Founder decision 2026-12-29: Remove Content, Warn User, Dismiss Report and Deactivate Room ask first.
//   web UI : apps/admin/src/pages/moderation/ActionConfirmDialog.tsx, ReportDetailPage.tsx
// The enquiry view's Dismiss Report is covered by spec 22; the child safety refusal after confirming by spec 55.

const RUN = Date.now().toString(36);

interface Case {
  action: string;
  title: string;
  words: string;
  value: 'content_removed' | 'warning_issued' | 'dismissed' | 'room_deactivated';
  status: 'actioned' | 'reviewed';
}

const REMOVE: Case = {
  action: 'Remove Content',
  title: 'Remove this content?',
  words:
    'The reported post will be hidden from everyone except moderators, and the person who reported is told the outcome. The author of the reported post is told in the app, and their guardian is emailed if they are under 18, the guardian has approved the account and guardian notices are on.',
  value: 'content_removed',
  status: 'actioned',
};
const WARN: Case = {
  action: 'Warn User',
  title: 'Warn this user?',
  words:
    'The reported user is told in the app that they were warned, and their guardian is emailed if they are under 18, the guardian has approved the account and guardian notices are on. The person who reported is told the outcome.',
  value: 'warning_issued',
  status: 'actioned',
};
const DISMISS: Case = {
  action: 'Dismiss Report',
  title: 'Dismiss this report?',
  words: 'The report is closed with no action, and the person who reported is told the outcome. The reported person is not told.',
  value: 'dismissed',
  status: 'reviewed',
};
const DEACTIVATE: Case = {
  action: 'Deactivate Room',
  title: 'Deactivate this room?',
  words:
    'Nobody will be able to post in the room, join it or change its topics, but it can still be read. The person who created the reported room is told in the app (their guardian is emailed if they are under 18, the guardian has approved the account and guardian notices are on), and the person who reported is told the outcome.',
  value: 'room_deactivated',
  status: 'actioned',
};

let moderator: QaAdmin;
let reporter: Verified;
let reported: Verified;

test.beforeAll(async () => {
  moderator = await createQaAdmin('moderator', `Confirm Mod ${RUN}`);
  reporter = await verifiedAccount('cfr');
  reported = await verifiedAccount('cft');
});

async function fileReport(targetType: string, targetId: string): Promise<string> {
  const res = await api('POST', '/reports', {
    token: reporter.token,
    body: { targetType, targetId, reasonCategory: 'harassment_or_bullying' },
  });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body.id as string;
}

async function reportedPost(): Promise<{ postId: string; reportId: string }> {
  const res = await api('POST', '/posts', { token: reported.token, body: { contentText: `A post to remove ${RUN}` } });
  expect([200, 201], JSON.stringify(res.body)).toContain(res.status);
  const postId = res.body.id as string;
  return { postId, reportId: await fileReport('post', postId) };
}

async function reportedRoom(): Promise<{ roomId: string; reportId: string }> {
  const res = await api('POST', '/banter-rooms', { token: reported.token, body: { name: `Confirm room ${RUN}`, scopeType: 'topic' } });
  expect([200, 201], JSON.stringify(res.body)).toContain(res.status);
  const roomId = res.body.id as string;
  return { roomId, reportId: await fileReport('banter_room', roomId) };
}

/** The PATCH requests the page sends for this report. */
function sentFor(page: Page, reportId: string): string[] {
  const sent: string[] = [];
  page.on('request', (req) => {
    if (req.method() === 'PATCH' && req.url() === `${URLS.api}/admin/moderation/reports/${reportId}`) sent.push(req.postData() ?? '');
  });
  return sent;
}

async function openReport(page: Page, reportId: string): Promise<void> {
  await page.goto(`${URLS.admin}/moderation/reports/${reportId}`);
  await settled(page);
}

/** Opens the confirmation, checks it, then leaves it by Cancel and by Escape. Nothing may be sent. */
async function opensAndBacksOut(page: Page, c: Case, reportId: string, sent: string[]): Promise<void> {
  const opener = page.getByRole('button', { name: c.action, exact: true });
  const dialog = page.getByRole('dialog', { name: c.title, exact: true });
  for (const leave of ['cancel', 'escape'] as const) {
    await opener.click();
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('.mod-dialog__text')).toHaveText(c.words);
    await expect(dialog.getByRole('button')).toHaveText(['Cancel', c.action]);
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
    if (leave === 'cancel') await dialog.getByRole('button', { name: 'Cancel' }).click();
    else await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  }
  expect(sent).toEqual([]);
  const row = await db().report.findUnique({ where: { id: reportId } });
  expect([row.status, row.actionTaken]).toEqual(['open', null]);
}

/** Confirms, pressing the confirm button twice in a row, and checks that one request went and was recorded. */
async function confirmsOnce(page: Page, c: Case, reportId: string, sent: string[]): Promise<void> {
  await page.getByRole('button', { name: c.action, exact: true }).click();
  const dialog = page.getByRole('dialog', { name: c.title, exact: true });
  await dialog.getByRole('button', { name: c.action, exact: true }).dblclick();
  await expect(page).toHaveURL(/\/moderation$/);
  const row = await db().report.findUnique({ where: { id: reportId } });
  expect([row.status, row.actionTaken]).toEqual([c.status, c.value]);
  expect(sent).toHaveLength(1);
  expect(JSON.parse(sent[0]).action).toBe(c.value);
}

test('Remove Content asks first: Cancel and Escape send nothing, confirming sends once', async ({ browser }) => {
  const { reportId } = await reportedPost();
  const page = await adminPageAs(browser, moderator.token);
  const sent = sentFor(page, reportId);
  await openReport(page, reportId);
  await opensAndBacksOut(page, REMOVE, reportId, sent);
  await confirmsOnce(page, REMOVE, reportId, sent);
  await page.context().close();
});

test('Warn User asks first: Cancel and Escape send nothing, confirming sends once', async ({ browser }) => {
  const reportId = await fileReport('user', reported.userId);
  const page = await adminPageAs(browser, moderator.token);
  const sent = sentFor(page, reportId);
  await openReport(page, reportId);
  await opensAndBacksOut(page, WARN, reportId, sent);
  await confirmsOnce(page, WARN, reportId, sent);
  await page.context().close();
});

test('Dismiss Report asks first and keeps the typed reason through Cancel and Escape', async ({ browser }) => {
  const reportId = await fileReport('user', reported.userId);
  const page = await adminPageAs(browser, moderator.token);
  const sent = sentFor(page, reportId);
  await openReport(page, reportId);
  const reason = `Nothing here breaks a rule ${RUN}`;
  await page.getByLabel('Reason (optional)').fill(reason);
  await opensAndBacksOut(page, DISMISS, reportId, sent);
  await expect(page.getByLabel('Reason (optional)')).toHaveValue(reason);
  await confirmsOnce(page, DISMISS, reportId, sent);
  expect(JSON.parse(sent[0]).reason).toBe(reason);
  await page.context().close();
});

test('Deactivate Room asks first: the room stays active until confirmed', async ({ browser }) => {
  const { roomId, reportId } = await reportedRoom();
  const page = await adminPageAs(browser, moderator.token);
  const sent = sentFor(page, reportId);
  await openReport(page, reportId);
  await opensAndBacksOut(page, DEACTIVATE, reportId, sent);
  expect((await db().banterRoom.findUnique({ where: { id: roomId } })).status).toBe('active');
  await confirmsOnce(page, DEACTIVATE, reportId, sent);
  expect((await db().banterRoom.findUnique({ where: { id: roomId } })).status).toBe('inactive');
  await page.context().close();
});

test('the confirmation fits a 390 px phone and works from the keyboard', async ({ browser }) => {
  const reportId = await fileReport('user', reported.userId);
  const page = await adminPageAs(browser, moderator.token);
  await page.setViewportSize(MOBILE);
  const sent = sentFor(page, reportId);
  await openReport(page, reportId);

  const opener = page.getByRole('button', { name: 'Warn User', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Warn this user?', exact: true });
  await opener.focus();
  await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();
  const box = (await dialog.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(MOBILE.width);
  expect(await sidewaysOverflow(page)).toBe(0);
  // Focus starts on Cancel, so Enter alone backs out.
  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
  expect(sent).toEqual([]);

  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Warn User', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/moderation$/);
  expect(sent).toHaveLength(1);
  await page.context().close();
});
