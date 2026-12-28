import { test, expect, type Browser, type Page } from '@playwright/test';
import { adminPage } from '../support/admin-ui';
import { api, createQaAdmin, db, emailsFor, type QaAdmin } from '../support/helpers';
import { MOBILE, RUN, adult, createPost, expectNoSidewaysScroll, expectTapTargets, signIn, type Verified } from '../support/q5-community';
import { URLS } from '../support/stack';

// FX15 (94-c): the report outcome notifications, for the person who reported and for the reported person (Decision Log
// #997), the reported person's "If you disagree, contact us." link (founder decision 2026-12-28), and what the Admin
// Console says about it. Real Chrome against the real API, Postgres and Redis. Reports, decisions and appeals go through
// the real routes; the decisions are made by moderators created for this file.

const REPORTER = {
  content: "Content removed. The content you reported was found to break Soccernity's community guidelines and was removed.",
  warning: "Warning issued. The account involved was given a warning for breaking Soccernity's community guidelines.",
  suspended: "Account suspended. The account involved was suspended for breaking Soccernity's community guidelines.",
  room: "Room deactivated. The room you reported was found to break Soccernity's community guidelines and was deactivated.",
  dismissed: "No action taken. We reviewed your report and found it did not breach Soccernity's community guidelines, so no action was taken.",
  underReview: 'Your report is being looked at again.',
};
const CONTACT = ' If you disagree, contact us.';
const REPORTED = {
  content: `Content removed. Your content was found to break Soccernity's community guidelines and was removed.${CONTACT}`,
  warning: `Warning issued. Your account was given a warning for breaking Soccernity's community guidelines.${CONTACT}`,
  suspended: `Account suspended. Your account was suspended for breaking Soccernity's community guidelines.${CONTACT}`,
  room: `Room deactivated. Your Banter Room was found to break Soccernity's community guidelines and was deactivated.${CONTACT}`,
  upheld: 'Appeal reviewed. The original decision has been upheld, so no change has been made.',
  overturned: 'Appeal reviewed. The original decision was overturned and the report was sent back to be decided again.',
  underReview: 'A decision about your account is being looked at again.',
};
const REMOVED_REPORT = 'There was an update about a report.';
const ADMIN_SENTENCE = 'The reported person gets a notice in the app that says what was decided. They are not told about a dismissed report.';

let actioner: QaAdmin;
let decider: QaAdmin;

test.beforeAll(async () => {
  actioner = await createQaAdmin('moderator', `Nadia Moderator ${RUN}`);
  decider = await createQaAdmin('moderator', `Omar Moderator ${RUN}`);
});

async function report(by: Verified, targetType: string, targetId: string): Promise<string> {
  const res = await api('POST', '/reports', { token: by.token, body: { targetType, targetId, reasonCategory: 'harassment_or_bullying' } });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body.id as string;
}

async function act(reportId: string, action: string): Promise<void> {
  const res = await api('PATCH', `/admin/moderation/reports/${reportId}`, { token: actioner.token, body: { action } });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
}

async function appealAndDecide(reportId: string, reported: Verified, decision: 'upheld' | 'overturned'): Promise<void> {
  const appeal = await api('POST', `/reports/${reportId}/appeal`, { token: reported.token, body: { reason: `Please look again ${RUN}` } });
  expect([200, 201], JSON.stringify(appeal.body)).toContain(appeal.status);
  const decided = await api('PATCH', `/admin/moderation/reports/${reportId}/appeal`, { token: decider.token, body: { decision } });
  expect(decided.status, JSON.stringify(decided.body)).toBe(200);
}

const rows = (page: Page) => page.locator('.notif-row');
const lines = (page: Page) => page.locator('.notif-row__text');
const unread = (who: Verified) => db().notification.count({ where: { userId: who.userId, read: false } });

async function notificationsOf(browser: Browser, who: Verified, viewport?: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext(viewport ? { viewport } : {});
  const page = await context.newPage();
  await signIn(page, who);
  await page.goto('/notifications');
  await expect(page.getByRole('heading', { name: 'Notifications', exact: true })).toBeVisible();
  return page;
}

/** Every row is a plain button: nothing to follow and no mention of contacting us. */
async function expectNoLinks(page: Page): Promise<void> {
  await expect(page.locator('a.notif-row')).toHaveCount(0);
}

test.describe.serial('report outcomes: one of each, seen by both sides', () => {
  let reporter: Verified;
  let author: Verified;
  let warned: Verified;
  let suspended: Verified;
  let owner: Verified;
  let cleared: Verified;

  test.beforeAll(async () => {
    reporter = await adult('fx-rep-r');
    author = await adult('fx-rep-p');
    warned = await adult('fx-rep-w');
    suspended = await adult('fx-rep-s');
    owner = await adult('fx-rep-o');
    cleared = await adult('fx-rep-d');
    const postId = await createPost(author, `A post that gets reported ${RUN}`);
    const room = await api('POST', '/banter-rooms', { token: owner.token, body: { name: `Room ${RUN} outcomes`, scopeType: 'topic' } });
    expect([200, 201], JSON.stringify(room.body)).toContain(room.status);

    await act(await report(reporter, 'post', postId), 'content_removed');
    await act(await report(reporter, 'user', warned.userId), 'warning_issued');
    await act(await report(reporter, 'user', suspended.userId), 'user_suspended');
    await act(await report(reporter, 'banter_room', room.body.id as string), 'room_deactivated');
    await act(await report(reporter, 'user', cleared.userId), 'dismissed');
    // A suspended account cannot sign in: staff reinstate it so that its notification can be read in the app.
    const back = await api('PATCH', `/admin/users/${suspended.userId}`, { token: actioner.token, body: { status: 'active' } });
    expect(back.status, JSON.stringify(back.body)).toBe(200);
  });

  test('the person who reported reads every outcome, none of the rows links anywhere, and opening one marks it read', async ({ browser }) => {
    const page = await notificationsOf(browser, reporter);
    await expect(lines(page)).toHaveText([REPORTER.dismissed, REPORTER.room, REPORTER.suspended, REPORTER.warning, REPORTER.content]);
    await expectNoLinks(page);
    const before = await unread(reporter);
    await rows(page).filter({ hasText: 'No action taken.' }).click();
    await expect(rows(page).filter({ hasText: 'No action taken.' })).toHaveClass(/notif-row--read/);
    await expect.poll(() => unread(reporter)).toBe(before - 1);
    await expect(page).toHaveURL(/\/notifications$/);
    await page.context().close();
  });

  test('the person who reported is also emailed about a deactivated room', async () => {
    await expect
      .poll(() => emailsFor(reporter.email, 'report-actioned').map((mail) => mail.data.outcomeLabel))
      .toContain('Room deactivated');
  });

  test('content removed: the reported person reaches the row with the keyboard and it opens Contact Us', async ({ browser }) => {
    const page = await notificationsOf(browser, author);
    await expect(lines(page)).toHaveText([REPORTED.content]);
    const row = page.locator('a.notif-row');
    await expect(row).toHaveAttribute('href', '/contact');
    await page.getByRole('button', { name: /^Unread/ }).focus();
    await page.keyboard.press('Tab');
    await expect(row).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/contact$/);
    await expect(page.getByRole('heading', { name: 'Contact Us', level: 1 })).toBeVisible();
    await expect.poll(() => unread(author)).toBe(0);
    await page.context().close();
  });

  for (const [name, who, line] of [
    ['a warning', () => warned, REPORTED.warning],
    ['a suspension', () => suspended, REPORTED.suspended],
  ] as const) {
    test(`${name}: the reported person reads it and the row opens Contact Us`, async ({ browser }) => {
      const page = await notificationsOf(browser, who());
      await expect(lines(page)).toHaveText([line]);
      await page.locator('a.notif-row').click();
      await expect(page).toHaveURL(/\/contact$/);
      await expect.poll(() => unread(who())).toBe(0);
      await page.context().close();
    });
  }

  test('a deactivated room at 390 px: the row is a large enough target, nothing scrolls sideways, and it opens Contact Us', async ({ browser }) => {
    const page = await notificationsOf(browser, owner, MOBILE);
    await expect(lines(page)).toHaveText([REPORTED.room]);
    await expectTapTargets(page.locator('a.notif-row'));
    await expectNoSidewaysScroll(page);
    await page.locator('a.notif-row').click();
    await expect(page).toHaveURL(/\/contact$/);
    await expect.poll(() => unread(owner)).toBe(0);
    await page.context().close();
  });

  test('a dismissed report: the reported person gets no notification at all', async ({ browser }) => {
    expect(await db().notification.count({ where: { userId: cleared.userId, type: 'moderation_decision' } })).toBe(0);
    const page = await notificationsOf(browser, cleared);
    await expect(page.getByText('No notifications yet')).toBeVisible();
    await expect(rows(page)).toHaveCount(0);
    await page.context().close();
  });
});

test.describe.serial('report outcomes after an appeal', () => {
  test('upheld: the appeal result does not link and the action row still does; a removed report reads as a plain update', async ({ browser }) => {
    const reporter = await adult('fx-up-r');
    const reported = await adult('fx-up-u');
    const reportId = await report(reporter, 'user', reported.userId);
    await act(reportId, 'warning_issued');
    await appealAndDecide(reportId, reported, 'upheld');

    const theirs = await notificationsOf(browser, reported);
    await expect(lines(theirs)).toHaveText([REPORTED.upheld, REPORTED.warning]);
    await expect(theirs.locator('a.notif-row')).toHaveCount(1);
    await expect(theirs.locator('a.notif-row')).toContainText('Warning issued.');
    await theirs.locator('button.notif-row', { hasText: 'Appeal reviewed.' }).click();
    await expect(theirs).toHaveURL(/\/notifications$/);

    const mine = await notificationsOf(browser, reporter);
    await expect(lines(mine)).toHaveText([REPORTER.warning]);
    await expectNoLinks(mine);

    // What the retention purge does later: the report row goes, the notifications stay.
    await db().report.delete({ where: { id: reportId } });
    await mine.reload();
    await expect(lines(mine)).toHaveText([REMOVED_REPORT]);
    await expectNoLinks(mine);
    await theirs.reload();
    await expect(lines(theirs).filter({ hasText: REMOVED_REPORT })).toHaveCount(1);
    await expect(lines(theirs).filter({ hasText: REPORTED.upheld })).toHaveCount(1);
    await expectNoLinks(theirs);
    await theirs.context().close();
    await mine.context().close();
  });

  test('overturned: both sides read that it is being looked at again; a later dismissal hides the old row from the reported person', async ({ browser }) => {
    const reporter = await adult('fx-ov-r');
    const reported = await adult('fx-ov-u');
    const reportId = await report(reporter, 'user', reported.userId);
    await act(reportId, 'warning_issued');
    await appealAndDecide(reportId, reported, 'overturned');

    const theirs = await notificationsOf(browser, reported);
    await expect(lines(theirs)).toHaveText([REPORTED.overturned, REPORTED.underReview]);
    await expectNoLinks(theirs);
    const mine = await notificationsOf(browser, reporter);
    await expect(lines(mine)).toHaveText([REPORTER.underReview]);
    await expectNoLinks(mine);

    await act(reportId, 'dismissed');
    await theirs.reload();
    await expect(lines(theirs)).toHaveText([REPORTED.overturned]);
    await mine.reload();
    // The reporter now has the first row and the new one, both worded from the report as it is now.
    await expect(lines(mine)).toHaveText([REPORTER.dismissed, REPORTER.dismissed]);
    await theirs.context().close();
    await mine.context().close();
  });
});

test.describe('Admin Console: what it says the reported person is told', () => {
  test('on the Open Reports tab and on an open report', async ({ browser }) => {
    const reporter = await adult('fx-adm-r');
    const reported = await adult('fx-adm-u');
    const reportId = await report(reporter, 'user', reported.userId);
    const owner = await adult('fx-adm-o');
    const room = await api('POST', '/banter-rooms', { token: owner.token, body: { name: `Room ${RUN} admin text`, scopeType: 'topic' } });
    expect([200, 201], JSON.stringify(room.body)).toContain(room.status);
    const roomReportId = await report(reporter, 'banter_room', room.body.id as string);
    const page = await adminPage(browser);

    await page.goto(`${URLS.admin}/moderation`);
    const openText = page.locator('.mod-callout__text');
    await expect(openText).toContainText(ADMIN_SENTENCE);
    await expect(openText).not.toContainText('does not say what was decided');
    // A deactivated room emails the reporter like every other action, so neither page says otherwise.
    await expect(openText).toContainText('Someone who reported without an account gets only the email.');
    await expect(openText).not.toContainText('no email');

    await page.goto(`${URLS.admin}/moderation/reports/${reportId}`);
    await expect(page.getByRole('button', { name: 'Dismiss Report' })).toBeVisible();
    const note = page.locator('p.mod-note', { hasText: 'The person who reported is emailed the outcome' });
    await expect(note).toContainText(ADMIN_SENTENCE);
    await expect(note).not.toContainText('does not say what was decided');

    await page.goto(`${URLS.admin}/moderation/reports/${roomReportId}`);
    await expect(page.getByRole('button', { name: 'Deactivate Room' })).toBeVisible();
    await expect(note).toContainText(ADMIN_SENTENCE);
    await expect(note).not.toContainText('no email');
    await page.context().close();
  });
});
