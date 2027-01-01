import { randomInt, randomUUID } from 'crypto';
import { test, expect, type Locator, type Page } from '@playwright/test';
import { adminPageAs, api, createQaAdmin, db, registerViaApi, verifiedAccount, type QaAdmin, type Verified } from '../support/helpers';
import { pngOfWidth } from '../support/media-fixtures';
import { DESKTOP, DOB_REASON, MOBILE, isoForAge, minorWithConfirmedGuardian, settled, sidewaysOverflow } from '../support/q6-admin';
import { FAKE_MEDIA, URLS } from '../support/stack';

// Founder decision 2026-12-30: appeal decisions, date of birth correction approval and media approval ask first.
//   web UI : apps/admin/src/pages/{moderation/AppealConfirmDialog,users/DobApproveConfirmDialog,
//            media-review/MediaApproveConfirmDialog}.tsx
// Every button is checked the same way: Cancel and Escape at desktop width, Cancel by keyboard at 390px, then confirmed
// once (by a double click at desktop width, or by keyboard at 390px), against the real API and database.

test.use({ viewport: DESKTOP });

const RUN = Date.now().toString(36);

let actioner: QaAdmin;
let decider: QaAdmin;
let asker: QaAdmin;
let approver: QaAdmin;
let reporter: Verified;

test.beforeAll(async () => {
  actioner = await createQaAdmin('moderator', `Fx17 Actioner ${RUN}`);
  decider = await createQaAdmin('moderator', `Fx17 Decider ${RUN}`);
  asker = await createQaAdmin('moderator', `Fx17 Asker ${RUN}`, { vetted: true });
  approver = await createQaAdmin('superadmin', `Fx17 Approver ${RUN}`, { vetted: true });
  reporter = await verifiedAccount('fxr');
});

interface Confirmation {
  title: string;
  words: string;
  confirm: string;
}

/** The requests of one method the page sends to one address. */
function sentTo(page: Page, method: string, url: string): string[] {
  const sent: string[] = [];
  page.on('request', (req) => {
    if (req.method() === method && req.url() === url) sent.push(req.postData() ?? '');
  });
  return sent;
}

async function expectDialog(page: Page, c: Confirmation): Promise<Locator> {
  const dialog = page.getByRole('dialog', { name: c.title, exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.mod-dialog__text')).toHaveText(c.words);
  await expect(dialog.getByRole('button')).toHaveText(['Cancel', c.confirm]);
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  return dialog;
}

/** Cancel and Escape at desktop width, then Cancel by keyboard on a 390px phone. Nothing may be sent. */
async function backsOut(page: Page, opener: Locator, c: Confirmation, sent: string[]): Promise<void> {
  for (const leave of ['cancel', 'escape'] as const) {
    await opener.click();
    const dialog = await expectDialog(page, c);
    if (leave === 'cancel') await dialog.getByRole('button', { name: 'Cancel' }).click();
    else await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  }

  await page.setViewportSize(MOBILE);
  await opener.focus();
  await page.keyboard.press('Enter');
  const dialog = await expectDialog(page, c);
  const box = (await dialog.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(MOBILE.width);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(MOBILE.height);
  expect(await sidewaysOverflow(page)).toBe(0);
  // Focus starts on Cancel, so Enter alone backs out.
  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
  await page.setViewportSize(DESKTOP);
  expect(sent).toEqual([]);
}

async function confirmsByDoubleClick(page: Page, opener: Locator, c: Confirmation): Promise<void> {
  await opener.click();
  const dialog = await expectDialog(page, c);
  await dialog.getByRole('button', { name: c.confirm, exact: true }).dblclick();
}

async function confirmsByKeyboardOnPhone(page: Page, opener: Locator, c: Confirmation): Promise<void> {
  await page.setViewportSize(MOBILE);
  await opener.focus();
  await page.keyboard.press('Enter');
  const dialog = await expectDialog(page, c);
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: c.confirm, exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();
}

// ---- appeals ---------------------------------------------------------------------------------------------------

const TOLD =
  'The reported user is told in the app and by email (their guardian is emailed too if they are under 18, the guardian has approved the account and guardian notices are on), and the person who reported is not told.';

const UPHOLD: Confirmation = {
  title: 'Uphold the original decision?',
  words: `The original decision stays and the appeal is closed. ${TOLD}`,
  confirm: 'Uphold Original Decision',
};
const OVERTURN: Confirmation = {
  title: 'Overturn this decision?',
  words: `The report goes back to the Moderation Queue with the action cleared, and the removal this report made is lifted. ${TOLD}`,
  confirm: 'Overturn Decision',
};

/** A removed post whose author has appealed: reported, actioned and appealed through the real routes. */
async function appealedRemoval(label: string): Promise<{ reportId: string; postId: string }> {
  const author = await verifiedAccount(label);
  const post = await api('POST', '/posts', { token: author.token, body: { contentText: `A post under appeal ${label} ${RUN}` } });
  expect([200, 201], JSON.stringify(post.body)).toContain(post.status);
  const report = await api('POST', '/reports', {
    token: reporter.token,
    body: { targetType: 'post', targetId: post.body.id, reasonCategory: 'harassment_or_bullying' },
  });
  expect(report.status, JSON.stringify(report.body)).toBe(201);
  const reportId = report.body.id as string;
  const acted = await api('PATCH', `/admin/moderation/reports/${reportId}`, { token: actioner.token, body: { action: 'content_removed' } });
  expect(acted.status, JSON.stringify(acted.body)).toBe(200);
  const appeal = await api('POST', `/reports/${reportId}/appeal`, { token: author.token, body: { reason: `Please look again ${RUN}` } });
  expect([200, 201], JSON.stringify(appeal.body)).toContain(appeal.status);
  return { reportId, postId: post.body.id as string };
}

async function openAppeal(browser: import('@playwright/test').Browser, reportId: string): Promise<{ page: Page; sent: string[] }> {
  const page = await adminPageAs(browser, decider.token);
  const sent = sentTo(page, 'PATCH', `${URLS.api}/admin/moderation/reports/${reportId}/appeal`);
  await page.goto(`${URLS.admin}/moderation/appeals/${reportId}`);
  await settled(page);
  return { page, sent };
}

test('Uphold Original Decision asks first: Cancel and Escape send nothing, a double click sends once', async ({ browser }) => {
  const { reportId, postId } = await appealedRemoval('fxu');
  const { page, sent } = await openAppeal(browser, reportId);
  const opener = page.getByRole('button', { name: UPHOLD.confirm, exact: true });
  await backsOut(page, opener, UPHOLD, sent);
  expect((await db().report.findUnique({ where: { id: reportId } })).appealStatus).toBe('pending');

  await confirmsByDoubleClick(page, opener, UPHOLD);
  await expect(page).toHaveURL(/\/moderation$/);
  expect(sent).toHaveLength(1);
  expect(JSON.parse(sent[0]).decision).toBe('upheld');
  expect((await db().report.findUnique({ where: { id: reportId } })).appealStatus).toBe('upheld');
  expect((await db().post.findUnique({ where: { id: postId } })).removedByModerationAt).not.toBeNull();
  await page.context().close();
});

test('Overturn Decision asks first, and confirms from the keyboard on a phone', async ({ browser }) => {
  const { reportId, postId } = await appealedRemoval('fxo');
  const { page, sent } = await openAppeal(browser, reportId);
  const opener = page.getByRole('button', { name: OVERTURN.confirm, exact: true });
  await backsOut(page, opener, OVERTURN, sent);
  expect((await db().report.findUnique({ where: { id: reportId } })).appealStatus).toBe('pending');

  await confirmsByKeyboardOnPhone(page, opener, OVERTURN);
  await expect(page).toHaveURL(/\/moderation$/);
  expect(sent).toHaveLength(1);
  expect(JSON.parse(sent[0]).decision).toBe('overturned');
  const report = await db().report.findUnique({ where: { id: reportId } });
  expect([report.appealStatus, report.status, report.actionTaken]).toEqual(['overturned', 'open', null]);
  expect((await db().post.findUnique({ where: { id: postId } })).removedByModerationAt).toBeNull();
  await page.context().close();
});

// ---- date of birth correction ----------------------------------------------------------------------------------

const dobConfirmation = (name: string): Confirmation => ({
  title: 'Approve this date of birth correction?',
  words: `The age group for ${name} changes from Under 18 to Adult, and any guardian consent request still waiting is cancelled. A guardian who had given consent is emailed that the date of birth was corrected, unless guardian notices are off, and the account holder is not told.`,
  confirm: 'Approve',
});

const letters = () => Array.from({ length: 6 }, () => 'bcdfghjklmnpqrstvwxz'[randomInt(20)]).join('');

async function pendingCorrection(label: string): Promise<{ userId: string; name: string }> {
  const child = await minorWithConfirmedGuardian(label, `Fx Child ${letters()}`);
  const asked = await api('POST', `/admin/users/${child.userId}/dob-correction`, {
    token: asker.token,
    body: { dateOfBirth: isoForAge(25), reason: DOB_REASON },
  });
  expect(asked.body.status, JSON.stringify(asked.body)).toBe('approval_required');
  return { userId: child.userId, name: child.name };
}

async function openCorrections(browser: import('@playwright/test').Browser, userId: string, name: string) {
  const request = await db().dobCorrectionRequest.findFirst({ where: { userId, status: 'pending' } });
  const page = await adminPageAs(browser, approver.token);
  const sent = sentTo(page, 'POST', `${URLS.api}/admin/users/dob-correction-requests/${request.id}/approve`);
  await page.goto(`${URLS.admin}/users/dob-correction-requests`);
  await settled(page);
  const opener = page.getByRole('row').filter({ hasText: name }).getByRole('button', { name: 'Approve', exact: true });
  return { page, sent, opener };
}

for (const way of ['double click', 'keyboard on a phone'] as const) {
  test(`Approve a date of birth correction asks first, names the account, and confirms by ${way}`, async ({ browser }) => {
    const { userId, name } = await pendingCorrection(way === 'double click' ? 'fxdd' : 'fxdk');
    const { page, sent, opener } = await openCorrections(browser, userId, name);
    const c = dobConfirmation(name);
    await backsOut(page, opener, c, sent);
    expect((await db().user.findUnique({ where: { id: userId } })).isMinor).toBe(true);

    if (way === 'double click') await confirmsByDoubleClick(page, opener, c);
    else await confirmsByKeyboardOnPhone(page, opener, c);
    await expect(page.getByRole('status').filter({ hasText: 'Correction approved and applied.' })).toBeVisible();
    expect(sent).toHaveLength(1);
    expect((await db().user.findUnique({ where: { id: userId } })).isMinor).toBe(false);
    await page.context().close();
  });
}

// ---- media review ----------------------------------------------------------------------------------------------

async function putPrivate(key: string): Promise<void> {
  const res = await fetch(`${FAKE_MEDIA.storage}/${FAKE_MEDIA.privateBucket}/${key}`, {
    method: 'PUT',
    headers: { 'content-type': 'image/png' },
    body: new Uint8Array(pngOfWidth(64)),
  });
  if (!res.ok) throw new Error(`fake store PUT ${key} failed ${res.status}`);
}

/** An adult's profile picture the automatic check left for a person. */
async function pendingProfilePicture(): Promise<{ id: string; userId: string }> {
  const acct = await registerViaApi({ age: 30, label: 'fxpp', displayName: `Fx Profile ${RUN}` });
  const file = `${randomUUID()}.png`;
  const key = `private-profile/${acct.userId}/${file}`;
  await putPrivate(key);
  await db().user.update({
    where: { id: acct.userId },
    data: { avatarKey: key, avatarUrl: `https://example.test/${file}`, avatarStatus: 'pending', avatarUploadedAt: new Date() },
  });
  await db().profileImageCheck.create({ data: { userId: acct.userId, kind: 'avatar', objectKey: key, state: 'review', attempts: 1 } });
  return { id: `avatar:${acct.userId}:${file}`, userId: acct.userId };
}

/** An adult's post file the automatic check left for a person. */
async function pendingPostFile(kind: 'image' | 'video'): Promise<{ id: string }> {
  const acct = await registerViaApi({ age: 30, label: `fx${kind}`, displayName: `Fx ${kind} ${RUN}` });
  const id = randomUUID();
  const ext = kind === 'video' ? 'mp4' : 'png';
  const contentType = kind === 'video' ? 'video/mp4' : 'image/png';
  const privateKey = `private-media/${acct.userId}/${id}.${ext}`;
  await putPrivate(privateKey);
  await db().postMedia.create({
    data: {
      id,
      uploaderId: acct.userId,
      kind,
      declaredContentType: contentType,
      declaredSize: 1024,
      uploadState: 'ready',
      status: 'pending',
      privateKey,
      publicKey: `post-media/${acct.userId}/${id}.${ext}`,
      publicUrl: `https://example.test/post-media/${id}.${ext}`,
      byteSize: 1024,
      contentType,
      confirmedAt: new Date(),
      reviewEnteredAt: new Date(),
      reviewEntrySource: 'auto_check',
    },
  });
  return { id };
}

async function openMedia(browser: import('@playwright/test').Browser, id: string) {
  const page = await adminPageAs(browser, decider.token);
  const sent = sentTo(page, 'POST', `${URLS.api}/admin/media-review/${encodeURIComponent(id)}/approve`);
  await page.goto(`${URLS.admin}/moderation/media/${encodeURIComponent(id)}`);
  await settled(page);
  const opener = page.getByRole('button', { name: 'Approve', exact: true });
  return { page, sent, opener };
}

test('Approve a profile picture asks first; nothing is published until confirmed', async ({ browser }) => {
  const picture = await pendingProfilePicture();
  const { page, sent, opener } = await openMedia(browser, picture.id);
  const c: Confirmation = {
    title: 'Approve this picture?',
    words: 'The profile picture is published on the profile. Nobody is told.',
    confirm: 'Approve',
  };
  await backsOut(page, opener, c, sent);
  expect((await db().user.findUnique({ where: { id: picture.userId } })).avatarStatus).toBe('pending');

  await confirmsByDoubleClick(page, opener, c);
  await expect(page.getByText('You approved this profile picture just now. There is nothing more to do here.')).toBeVisible();
  expect(sent).toHaveLength(1);
  expect((await db().user.findUnique({ where: { id: picture.userId } })).avatarStatus).toBe('approved');
  await page.context().close();
});

for (const { kind, noun, way } of [
  { kind: 'image', noun: 'picture', way: 'keyboard on a phone' },
  { kind: 'video', noun: 'video', way: 'double click' },
] as const) {
  test(`Approve a post ${noun} asks first and confirms by ${way}`, async ({ browser }) => {
    const file = await pendingPostFile(kind);
    const { page, sent, opener } = await openMedia(browser, file.id);
    const c: Confirmation = {
      title: `Approve this ${noun}?`,
      words: `The ${noun} is published, unless its post or the file has since been removed. Nobody is told.`,
      confirm: 'Approve',
    };
    await backsOut(page, opener, c, sent);
    expect((await db().postMedia.findUnique({ where: { id: file.id } })).status).toBe('pending');

    if (way === 'double click') await confirmsByDoubleClick(page, opener, c);
    else await confirmsByKeyboardOnPhone(page, opener, c);
    await expect(page.getByText('Already decided.')).toBeVisible();
    expect(sent).toHaveLength(1);
    expect((await db().postMedia.findUnique({ where: { id: file.id } })).status).toBe('approved');
    await page.context().close();
  });
}
