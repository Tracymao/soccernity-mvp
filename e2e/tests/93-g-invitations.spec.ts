import { test, expect, type Page, type Browser } from '@playwright/test';
import { adminPageAs, api, createQaAdmin, db, registerViaApi, uniqueEmail, type QaAdmin } from '../support/helpers';
import {
  DESKTOP,
  MOBILE,
  RUN,
  failLoads,
  tryAgain,
  failRequests,
  fulfillJson,
  makeXlsx,
  nextId,
  probeTableFrames,
  seedInvitation,
  settled,
  sidewaysOverflow,
  superToken,
} from '../support/q6-admin';

// Q6 part g: /users/invite and /users/invitations. Single and bulk (pasted, .csv, .xlsx) invitations, the caps as built (500 addresses a
// batch, 1,000 invitations per admin per 24 hours, 1 MB and 5,000 rows a file), what is skipped and why, Resend and Cancel.
// Code: apps/admin/src/pages/users/{InviteMembersPage,InvitationsPage,invitationAddresses}.ts(x),
// services/api/src/modules/admin-users/user-invitations.service.ts (Decision Log #865).
//
// NOT TESTABLE in this harness (reported in docs/qa-prelaunch-q6-report.md): the invitation email itself (wording, the sign-up link, the
// opt-out link, the link working once). The invitation batch path does not go through the harness's capture of sent mail and the
// harness has no mail provider, so every address comes back "Could not be sent". What this spec checks instead is everything on this
// side of the send: the form, the preview, the skips, the caps, the audit rows, the stored rows and the list.

test.use({ viewport: DESKTOP });

const ATTEST = 'These people have asked to hear from Soccernity or are expecting this invitation.';
const addr = (label: string) => `q6-${label}-${RUN}-${nextId()}@example.com`;
const T = (label: string) => `inv-${label}-${RUN}-${nextId()}@example.com`;

let moderator: QaAdmin;
let sender: QaAdmin;
let editor: QaAdmin;

test.beforeAll(async () => {
  moderator = await createQaAdmin('moderator', 'Mo Inviter');
  sender = await createQaAdmin('superadmin', 'Su Inviter');
  editor = await createQaAdmin('editor', 'Ed Inviter');
});

async function openInvite(browser: Browser, t = sender.token, size = DESKTOP): Promise<Page> {
  const page = await adminPageAs(browser, t);
  await page.setViewportSize(size);
  await page.goto('/users/invite');
  await settled(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Invite members' })).toBeVisible();
  return page;
}
const attest = (p: Page) => p.getByLabel(ATTEST);
const rowsOf = async (emails: string[]) => db().userInvitation.findMany({ where: { email: { in: emails } } });
/** Waits for the send response and returns it. */
const sendResponse = (page: Page) => page.waitForResponse((r) => /\/admin\/user-invitations$/.test(r.url()) && r.request().method() === 'POST');

// ---------------------------------------------------------------------------
// The form
// ---------------------------------------------------------------------------
test('the form: heading, back link, two tabs, the list link; Send stays off until there is an address AND the box is ticked', async ({ browser }) => {
  const page = await openInvite(browser);
  await expect(page.getByRole('link', { name: '← Users' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'One person' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tab', { name: 'Many people' })).toHaveAttribute('aria-selected', 'false');
  await expect(page.getByRole('link', { name: 'Sent invitations' })).toBeVisible();
  const send = page.getByRole('button', { name: 'Send invitation' });
  await expect(send).toBeDisabled();
  await page.getByLabel('Email address').fill(addr('one'));
  await expect(send).toBeDisabled();
  await attest(page).check();
  await expect(send).toBeEnabled();
  await attest(page).uncheck();
  await expect(send).toBeDisabled();
  await attest(page).check();
  await page.getByLabel('Email address').fill('not an address');
  await expect(send).toBeDisabled();
  await expect(page.getByTestId('preview')).toContainText("Not an email address");
  await page.getByLabel('Email address').fill('');
  await expect(page.getByTestId('preview')).toHaveCount(0);
  await expect(send).toBeDisabled();
  await page.context().close();
});

test('one person: Send records the invitation against the sender, shows the summary the server gave, and nothing is sent twice', async ({ browser }) => {
  const email = T('single');
  const page = await openInvite(browser);
  await page.getByLabel('Email address').fill(email.toUpperCase());
  await attest(page).check();
  const done = sendResponse(page);
  await page.getByRole('button', { name: 'Send invitation' }).click();
  const res = await done;
  expect(res.status()).toBeLessThan(300);
  const body = await res.json();
  const summary = page.getByTestId('invite-summary');
  await expect(summary).toBeVisible();
  await expect(summary.getByRole('heading')).toHaveText(body.counts.sent === 1 ? '1 invitation sent' : `${body.counts.sent} invitations sent`);
  if (body.counts.failed > 0) await expect(summary).toContainText(`${body.counts.failed} · Could not be sent`);
  const rows = await rowsOf([email.toLowerCase()]);
  expect(rows).toHaveLength(1);
  expect(rows[0].invitedByAdminId).toBe(sender.id);
  expect(await db().adminActionLog.count({ where: { adminId: sender.id, action: 'user_invitations.sent' } })).toBeGreaterThan(0);
  await expect(summary.getByRole('link', { name: 'See sent invitations' })).toBeVisible();
  await summary.getByRole('button', { name: 'Invite more people' }).click();
  await expect(page.getByLabel('Email address')).toHaveValue('');
  await expect(attest(page)).not.toBeChecked();
  await page.context().close();
});

test('many people, pasted: the preview counts ready, unusable and repeated; the summary names each kind that was skipped; nothing is created for a skip', async ({ browser }) => {
  const existing = await registerViaApi({ age: 30, label: 'invexist' });
  const optedOut = T('optout');
  await db().invitationOptOut.create({ data: { email: optedOut } });
  const already = T('already');
  await seedInvitation(sender.id, already);
  const fresh1 = T('fresh1');
  const fresh2 = T('fresh2');
  const page = await openInvite(browser);
  await page.getByRole('tab', { name: 'Many people' }).click();
  await expect(page.getByText('One address per line, or separated by commas.')).toBeVisible();
  await page.locator('#inv-many').fill([fresh1, fresh2, existing.email, optedOut, already, 'nonsense-address', fresh1.toUpperCase()].join('\n'));
  const preview = page.getByTestId('preview');
  await expect(preview.getByRole('heading', { name: 'Check before sending' })).toBeVisible();
  await expect(preview).toContainText('5 ready');
  await expect(preview).toContainText("1 can't be used");
  await expect(preview).toContainText('1 repeated, removed');
  await expect(preview.getByRole('row').filter({ hasText: 'nonsense-address' })).toContainText('Not an email address');
  await expect(preview.getByRole('row').filter({ hasText: fresh2 })).toContainText('Ready');
  await attest(page).check();
  const done = sendResponse(page);
  await page.getByRole('button', { name: 'Send 5 invitations' }).click();
  const body = await (await done).json();
  const summary = page.getByTestId('invite-summary');
  await expect(summary).toContainText('1 · Already has an account');
  await expect(summary).toContainText('1 · Already invited (resend it from the list)');
  await expect(summary).toContainText('1 · Asked not to be invited');
  await expect(summary).toContainText('1 · Left out before sending (not an email address)');
  // The repeat was removed before sending (the preview said "1 repeated, removed"), so the server saw none and the summary has no such line.
  await expect(summary).not.toContainText('Repeated addresses removed');
  expect(body.duplicatesRemoved).toBe(0);
  expect(body.counts.skipped_existing_user).toBe(1);
  expect(body.counts.skipped_already_invited).toBe(1);
  expect(body.counts.skipped_opted_out).toBe(1);
  // Nothing new was stored for the skipped addresses.
  expect(await rowsOf([existing.email.toLowerCase()])).toHaveLength(0);
  expect(await rowsOf([optedOut])).toHaveLength(0);
  expect(await rowsOf([already])).toHaveLength(1);
  // The two new addresses were taken (stored whether or not the mail went out).
  expect((await rowsOf([fresh1, fresh2])).length).toBe(2);

  // The failed and skipped rows can be downloaded as a CSV.
  const [download] = await Promise.all([page.waitForEvent('download'), summary.getByRole('button', { name: 'Download the failed and skipped rows (.csv)' }).click()]);
  expect(download.suggestedFilename()).toBe('invitations-failed-and-skipped.csv');
  const chunks: Buffer[] = [];
  for await (const c of await download.createReadStream()) chunks.push(c as Buffer);
  const csv = Buffer.concat(chunks).toString('utf8');
  expect(csv.split('\r\n')[0]).toBe('email,reason');
  expect(csv).toContain('nonsense-address');
  await page.context().close();
});

test('failed addresses can be sent again with Try again: only they are in the next submission', async ({ browser }) => {
  const a = T('retry-a');
  const b = T('retry-b');
  const page = await openInvite(browser);
  await page.getByRole('tab', { name: 'Many people' }).click();
  await page.locator('#inv-many').fill(`${a}, ${b}`);
  await attest(page).check();
  const done = sendResponse(page);
  await page.getByRole('button', { name: 'Send 2 invitations' }).click();
  const body = await (await done).json();
  test.skip(body.counts.failed === 0, 'every address was sent, so there is nothing to try again');
  const summary = page.getByTestId('invite-summary');
  await summary.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByTestId('retry-note')).toBeVisible();
  await expect(page.getByTestId('preview')).toContainText(`${body.counts.failed} ready`);
  await page.context().close();
});

// ---------------------------------------------------------------------------
// Files
// ---------------------------------------------------------------------------
test.describe('files', () => {
  const pick = (page: Page, file: { name: string; mimeType: string; buffer: Buffer }) => page.getByLabel('Choose a .csv or .xlsx file').setInputFiles(file);

  test('a .csv with an "email" column (not the first column) is read; the header and other columns are ignored', async ({ browser }) => {
    const a = T('csv-a');
    const b = T('csv-b');
    const page = await openInvite(browser);
    await page.getByRole('tab', { name: 'Many people' }).click();
    await expect(page.getByTestId('drop-zone')).toContainText('Drop a .csv or .xlsx file here');
    await expect(page.getByRole('button', { name: 'Choose a file' })).toBeVisible();
    await pick(page, { name: 'people.csv', mimeType: 'text/csv', buffer: Buffer.from(`name,email\nAnn,${a}\nBen,${b}\n`) });
    await expect(page.getByTestId('preview')).toContainText('2 ready');
    await expect(page.getByTestId('preview')).toContainText(a);
    await page.context().close();
  });

  test('a .xlsx workbook is read the same way', async ({ browser }) => {
    const a = T('xlsx-a');
    const b = T('xlsx-b');
    const c = T('xlsx-c');
    const page = await openInvite(browser);
    await page.getByRole('tab', { name: 'Many people' }).click();
    await pick(page, { name: 'people.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: makeXlsx([['Name', 'Email'], ['Ann', a], ['Ben', b], ['Cy', c]]) });
    await expect(page.getByTestId('preview')).toContainText('3 ready');
    await expect(page.getByTestId('preview')).toContainText(c);
    await page.context().close();
  });

  test('files with macros, older Excel files and other types are refused with the plain message; a file with no addresses and an oversized file too', async ({ browser }) => {
    const page = await openInvite(browser);
    await page.getByRole('tab', { name: 'Many people' }).click();
    const macros = "That file type isn't accepted (files with macros and older Excel files are refused). Save it as .xlsx or .csv.";
    for (const name of ['book.xlsm', 'book.xlsb', 'old.xls']) {
      await pick(page, { name, mimeType: 'application/octet-stream', buffer: Buffer.from('x') });
      await expect(page.getByRole('alert').filter({ hasText: macros }), name).toBeVisible();
      await expect(page.getByTestId('preview')).toHaveCount(0);
    }
    await pick(page, { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('a@b.co') });
    await expect(page.getByRole('alert').filter({ hasText: 'Use a .csv or .xlsx file.' })).toBeVisible();
    await pick(page, { name: 'empty.csv', mimeType: 'text/csv', buffer: Buffer.from('nothing,here\n1,2\n') });
    await expect(page.getByRole('alert').filter({ hasText: 'We couldn\'t find any email addresses in that file.' })).toBeVisible();
    await pick(page, { name: 'big.csv', mimeType: 'text/csv', buffer: Buffer.alloc(1024 * 1024 + 10, 'a') });
    await expect(page.getByRole('alert').filter({ hasText: 'That file is bigger than 1 MB. Split it into smaller files.' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Send/ })).toBeDisabled();
    await page.context().close();
  });

  test('a file longer than 5,000 rows says only the first 5,000 were read, and more than 500 addresses stops the send', async ({ browser }) => {
    const rows = ['email', ...Array.from({ length: 5100 }, (_, i) => `bulk${i}-${RUN}@example.com`)];
    const page = await openInvite(browser);
    await page.getByRole('tab', { name: 'Many people' }).click();
    await pick(page, { name: 'many.csv', mimeType: 'text/csv', buffer: Buffer.from(rows.join('\n')) });
    await expect(page.getByText('We read the first 5,000 rows of that file.')).toBeVisible();
    // The header row counts as one of the 5,000 rows that are read, so 4,999 addresses are ready.
    await expect(page.getByTestId('preview')).toContainText('4999 ready');
    await expect(page.getByTestId('preview')).toContainText('Showing the first 20.');
    await expect(page.getByTestId('too-many')).toHaveText("That's more than 500 addresses. Split it into files of up to 500.");
    await attest(page).check();
    await expect(page.getByRole('button', { name: /^Send/ })).toBeDisabled();
    expect((await rowsOf([`bulk0-${RUN}@example.com`])).length).toBe(0);
    await page.context().close();
  });

  test('exactly 500 addresses may be sent; 501 may not', async ({ browser }) => {
    const page = await openInvite(browser);
    await page.getByRole('tab', { name: 'Many people' }).click();
    const list = (n: number) => Array.from({ length: n }, (_, i) => `cap${i}-${RUN}-${n}@example.com`).join('\n');
    await page.locator('#inv-many').fill(list(501));
    await attest(page).check();
    await expect(page.getByTestId('too-many')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send 501 invitations' })).toBeDisabled();
    await page.locator('#inv-many').fill(list(500));
    await expect(page.getByTestId('too-many')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Send 500 invitations' })).toBeEnabled();
    await page.context().close();
  });
});

// ---------------------------------------------------------------------------
// Caps and refusals in the API
// ---------------------------------------------------------------------------
test.describe('caps', () => {
  test('the box must be ticked: the server refuses an unattested batch and stores nothing', async () => {
    const email = T('noattest');
    const res = await api('POST', '/admin/user-invitations', { token: sender.token, body: { emails: [email], attested: false } });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Please confirm that these people have asked to hear from Soccernity or are expecting this invitation.');
    expect(await rowsOf([email])).toHaveLength(0);
  });

  test('more than 500 addresses in one request is refused with the same words as the screen', async () => {
    const emails = Array.from({ length: 501 }, (_, i) => `api${i}-${RUN}@example.com`);
    const res = await api('POST', '/admin/user-invitations', { token: sender.token, body: { emails, attested: true } });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe("That's more than 500 addresses. Split it into files of up to 500.");
    expect(await rowsOf([emails[0]])).toHaveLength(0);
  });

  test('an admin who has already sent 1,000 invitations in 24 hours is refused; another admin is not', async () => {
    const busy = await createQaAdmin('moderator', 'Bea Busy');
    const batch = `00000000-0000-4000-8000-${String(Date.now()).slice(-12).padStart(12, '0')}`;
    const { randomBytes } = await import('crypto');
    await db().userInvitation.createMany({
      data: Array.from({ length: 1000 }, (_, i) => ({
        email: `cap24-${i}-${RUN}@example.com`,
        tokenHash: randomBytes(32).toString('hex'),
        invitedByAdminId: busy.id,
        batchId: batch,
        status: 'pending',
        lastSentAt: new Date(),
        expiresAt: new Date(Date.now() + 14 * 86_400_000),
      })),
    });
    const email = T('over');
    const res = await api('POST', '/admin/user-invitations', { token: busy.token, body: { emails: [email], attested: true } });
    expect(res.status).toBe(429);
    expect(res.body.message).toBe('You can send up to 1000 invitations in 24 hours. Try again later, or ask another admin to send these.');
    expect(await rowsOf([email])).toHaveLength(0);
    const other = await api('POST', '/admin/user-invitations', { token: moderator.token, body: { emails: [email], attested: true } });
    expect(other.status).toBeLessThan(300);
  });

  test('an editor and a coordinator cannot invite or read the list; nothing is created', async () => {
    const coordinator = await createQaAdmin('tournament_coordinator', 'Co Inviter');
    const email = T('editor');
    for (const who of [editor, coordinator]) {
      expect((await api('POST', '/admin/user-invitations', { token: who.token, body: { emails: [email], attested: true } })).status).toBe(403);
      expect((await api('GET', '/admin/user-invitations', { token: who.token })).status).toBe(403);
    }
    expect(await rowsOf([email])).toHaveLength(0);
    expect((await api('POST', '/admin/user-invitations', { token: moderator.token, body: { emails: [T('mod')], attested: true } })).status).toBeLessThan(300);
  });
});

// ---------------------------------------------------------------------------
// The list
// ---------------------------------------------------------------------------
test.describe('Invitations list', () => {
  const rowFor = (page: Page, email: string) => page.locator('.inv-row').filter({ hasText: email });
  /** The list is newest first and 50 at a time, and earlier tests in this file sent hundreds: press Load more until the row is on screen. */
  async function reveal(page: Page, email: string): Promise<void> {
    for (let i = 0; i < 40; i += 1) {
      if (await rowFor(page, email).count()) return;
      const more = page.getByRole('button', { name: 'Load more' });
      if (!(await more.isVisible().catch(() => false))) return;
      await more.click();
      await page.waitForTimeout(300);
    }
  }
  async function openList(browser: Browser, t = sender.token, size = DESKTOP): Promise<Page> {
    const page = await adminPageAs(browser, t);
    await page.setViewportSize(size);
    await page.goto('/users/invitations');
    await settled(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Invitations' })).toBeVisible();
    return page;
  }

  test('rows show email, dates and status; Resend is off with the reason in the first 24 hours and Cancel asks first', async ({ browser }) => {
    const young = T('young');
    const old = T('old');
    await seedInvitation(sender.id, young, { sentHoursAgo: 1 });
    await seedInvitation(sender.id, old, { sentHoursAgo: 30 });
    const page = await openList(browser);
    await expect(page.getByRole('link', { name: 'Invite members' })).toBeVisible();
    for (const head of ['Email', 'Invited on', 'Expires', 'Status', 'Actions']) await expect(page.locator('.inv-row--head').getByText(head, { exact: true })).toBeVisible();
    await reveal(page, young);
    await reveal(page, old);
    const y = rowFor(page, young);
    await expect(y).toContainText('pending');
    await expect(y.getByRole('button', { name: 'Resend' })).toBeDisabled();
    await expect(y.getByRole('button', { name: 'Resend' })).toHaveAttribute('title', 'Available 24 hours after the last send');
    await expect(rowFor(page, old).getByRole('button', { name: 'Resend' })).toBeEnabled();

    // Cancel: "Keep it" changes nothing, "Cancel invitation" cancels.
    await y.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(y.getByText('Cancel this invitation?')).toBeVisible();
    await y.getByRole('button', { name: 'Keep it' }).click();
    await expect(y.getByText('Cancel this invitation?')).toHaveCount(0);
    expect((await rowsOf([young]))[0].status).toBe('pending');
    await y.getByRole('button', { name: 'Cancel', exact: true }).click();
    await y.getByRole('button', { name: 'Cancel invitation' }).click();
    await expect(y).toContainText('cancelled');
    await expect(y.getByRole('button', { name: 'Resend' })).toBeDisabled();
    expect((await rowsOf([young]))[0].status).toBe('cancelled');
    expect(await db().adminActionLog.count({ where: { adminId: sender.id, action: 'user_invitation.cancelled' } })).toBeGreaterThan(0);
    await page.context().close();
  });

  test('the server refuses a resend inside 24 hours and the resend or cancel of one that is not pending, in words', async () => {
    const young = await seedInvitation(sender.id, T('r-young'), { sentHoursAgo: 1 });
    const cancelled = await seedInvitation(sender.id, T('r-cancelled'), { status: 'cancelled', sentHoursAgo: 40 });
    const accepted = await seedInvitation(sender.id, T('r-accepted'), { status: 'accepted', sentHoursAgo: 40 });
    const early = await api('POST', `/admin/user-invitations/${young.id}/resend`, { token: sender.token });
    expect(early.status).toBe(429);
    expect(early.body.message).toBe('This invitation was sent less than 24 hours ago. You can resend it tomorrow.');
    for (const row of [cancelled, accepted]) {
      expect((await api('POST', `/admin/user-invitations/${row.id}/resend`, { token: sender.token })).status).toBe(409);
      const c = await api('POST', `/admin/user-invitations/${row.id}/cancel`, { token: sender.token });
      expect(c.status).toBe(409);
      expect(c.body.message).toBe('Only a pending invitation can be cancelled.');
    }
    expect((await rowsOf([young.email]))[0].status).toBe('pending');
  });

  test('empty list, failed load with Try again, and Load more past 50 rows', async ({ browser }) => {
    const page = await adminPageAs(browser, sender.token);
    const stop = await fulfillJson(page, /\/admin\/user-invitations(\?|$)/, { items: [], nextCursor: null });
    await page.goto('/users/invitations');
    await settled(page);
    await expect(page.getByTestId('empty')).toHaveText('No invitations yet. Invite members to see them here.');
    await stop();

    const fault = await failLoads(page, /\/admin\/user-invitations(\?|$)/);
    await page.reload();
    await settled(page);
    await expect(page.getByRole('alert')).toBeVisible();
    expect(fault.failed()).toBeGreaterThan(0);
    await fault.stop();

    const { randomBytes, randomUUID } = await import('crypto');
    const batchId = randomUUID();
    await db().userInvitation.createMany({
      data: Array.from({ length: 55 }, (_, i) => ({
        email: `more-${i}-${RUN}@example.com`,
        tokenHash: randomBytes(32).toString('hex'),
        invitedByAdminId: sender.id,
        batchId,
        status: 'pending',
        createdAt: new Date(Date.now() - i * 1000),
        lastSentAt: new Date(),
        expiresAt: new Date(Date.now() + 14 * 86_400_000),
      })),
    });
    await tryAgain(page);
    await expect(page.locator('.inv-row').nth(1)).toBeVisible();
    const before = await page.locator('.inv-row:not(.inv-row--head)').count();
    await page.getByRole('button', { name: 'Load more' }).click();
    await expect.poll(() => page.locator('.inv-row:not(.inv-row--head)').count()).toBeGreaterThan(before);
    await page.context().close();
  });

  test('an editor and a coordinator see the no-access page; the server refuses the editor the list', async ({ browser }) => {
    const coordinator = await createQaAdmin('tournament_coordinator', 'Co List');
    expect((await api('GET', '/admin/user-invitations', { token: editor.token })).status).toBe(403);
    for (const who of [editor, coordinator]) {
      const page = await adminPageAs(browser, who.token);
      for (const p of ['/users/invite', '/users/invitations']) {
        await page.goto(p);
        await settled(page);
        await expect(page.getByTestId('no-access').getByRole('heading', { name: 'You don’t have access to this page.', exact: true })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
        await expect(page.locator('.inv-row')).toHaveCount(0);
      }
      await page.context().close();
    }
  });

  test('at 390px the invite form, the preview and the list fit without sideways scrolling and nothing is cut off', async ({ browser }) => {
    await seedInvitation(sender.id, T('mobile'), { sentHoursAgo: 30 });
    const page = await openInvite(browser, sender.token, MOBILE);
    await page.getByRole('tab', { name: 'Many people' }).click();
    await page.locator('#inv-many').fill([T('m1'), T('m2'), 'bad address here'].join('\n'));
    await expect(page.getByTestId('preview')).toBeVisible();
    expect(await sidewaysOverflow(page)).toBe(0);
    const table = await page.locator('table.inv-preview').boundingBox();
    expect(table!.x + table!.width).toBeLessThanOrEqual(MOBILE.width + 1);
    await page.goto('/users/invitations');
    await settled(page);
    await expect(page.locator('.inv-row').nth(1)).toBeVisible();
    expect(await sidewaysOverflow(page)).toBe(0);
    expect((await probeTableFrames(page)).filter((f) => f.cutOff)).toEqual([]);
    await page.context().close();
    void uniqueEmail;
    void addr;
    void superToken;
  });
});
