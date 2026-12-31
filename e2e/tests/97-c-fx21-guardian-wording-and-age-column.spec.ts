import { test, expect, type Locator, type Page, type TestInfo } from '@playwright/test';
import { adminPageAs, api, createQaAdmin, verifiedAccount, type QaAdmin, type Verified } from '../support/helpers';
import { URLS } from '../support/stack';
import { MOBILE, fulfillJson, settled, sidewaysOverflow } from '../support/q6-admin';

// FX21 (founder decision 2026-12-31), in real Chrome against the real API:
//   1. Seven guardian sentences in the admin console are longer. At 390px, in light and in dark, each one is whole.
//   2. Pending date-of-birth corrections: every "Age group" cell is one line at every width above the card layout. The
//      list is answered by the test, so that all twelve possible labels are on screen at once.
// Screenshots go to the test's output folder, which the workflow uploads with its results.

const RUN = Date.now().toString(36);
const SCHEMES = ['light', 'dark'] as const;

/** A picture for people, at twice the pixel size. */
async function sharpPicture(page: Page, info: TestInfo, name: string): Promise<void> {
  const size = page.viewportSize()!;
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setDeviceMetricsOverride', { ...size, deviceScaleFactor: 2, mobile: false });
  await page.screenshot({ path: info.outputPath(`${name}.png`) });
  await session.send('Emulation.clearDeviceMetricsOverride');
  await session.detach();
  await page.setViewportSize(size);
}

// ---------------------------------------------------------------------------
// 1. The sentences, on a phone
// ---------------------------------------------------------------------------
const APPROVED = 'the guardian has approved the account and guardian notices are on';
const REMOVE = `The reported post will be hidden from everyone except moderators, and the person who reported is told the outcome. The author of the reported post is told in the app, and their guardian is emailed if they are under 18, ${APPROVED}.`;
const WARN = `The reported user is told in the app that they were warned, and their guardian is emailed if they are under 18, ${APPROVED}. The person who reported is told the outcome.`;
const DEACTIVATE = `Nobody will be able to post in the room, join it or change its topics, but it can still be read. The person who created the reported room is told in the app (their guardian is emailed if they are under 18, ${APPROVED}), and the person who reported is told the outcome.`;
const APPEAL = `The original decision stays and the appeal is closed. The reported user is told in the app and by email (their guardian is emailed too if they are under 18, ${APPROVED}), and the person who reported is not told.`;
const APPEALS_NOTE =
  'If they are under 18 and their guardian has approved the account, the guardian is emailed too, unless guardian notices are switched off for the account.';
const REPORTS_NOTE =
  'If they are under 18 and their guardian has approved the account, the guardian is emailed about every decision except a dismissal, unless guardian notices are switched off for the account.';

async function expectWhole(page: Page, text: Locator, label: string): Promise<void> {
  await text.scrollIntoViewIfNeeded();
  await expect(text, label).toBeInViewport({ ratio: 1 });
  expect(
    await text.evaluate((el) => ({ wider: el.scrollWidth > el.clientWidth + 1, taller: el.scrollHeight > el.clientHeight + 1 })),
    label,
  ).toEqual({ wider: false, taller: false });
  const box = (await text.boundingBox())!;
  expect(box.x, label).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width, label).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(await sidewaysOverflow(page), label).toBe(0);
}

test.describe('guardian sentences at 390px', () => {
  let moderator: QaAdmin;
  let postReportId = '';
  let roomReportId = '';
  let appealReportId = '';

  test.beforeAll(async () => {
    moderator = await createQaAdmin('moderator', `Words Mod ${RUN}`);
    const actioner = await createQaAdmin('moderator', `Words Actioner ${RUN}`);
    const reporter = await verifiedAccount('fx21r');
    const reported = await verifiedAccount('fx21t');

    const create = async (path: string, who: Verified, body: unknown): Promise<string> => {
      const res = await api('POST', path, { token: who.token, body });
      expect([200, 201], JSON.stringify(res.body)).toContain(res.status);
      return res.body.id as string;
    };
    const report = (targetType: string, targetId: string) =>
      create('/reports', reporter, { targetType, targetId, reasonCategory: 'harassment_or_bullying' });

    postReportId = await report('post', await create('/posts', reported, { contentText: `A post for the words ${RUN}` }));
    roomReportId = await report('banter_room', await create('/banter-rooms', reported, { name: `Words room ${RUN}`, scopeType: 'topic' }));
    appealReportId = await report('post', await create('/posts', reported, { contentText: `A post under appeal ${RUN}` }));
    const acted = await api('PATCH', `/admin/moderation/reports/${appealReportId}`, { token: actioner.token, body: { action: 'content_removed' } });
    expect(acted.status, JSON.stringify(acted.body)).toBe(200);
    const appeal = await api('POST', `/reports/${appealReportId}/appeal`, { token: reported.token, body: { reason: `Please look again ${RUN}` } });
    expect([200, 201], JSON.stringify(appeal.body)).toContain(appeal.status);
  });

  for (const scheme of SCHEMES) {
    test(`each longer sentence is whole, ${scheme}`, async ({ browser }, info) => {
      const page = await adminPageAs(browser, moderator.token);
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize(MOBILE);

      // The dialog is opened, read and left by Cancel: nothing is decided.
      const dialogWords = async (button: string, title: string, words: string, shot: string) => {
        await page.getByRole('button', { name: button, exact: true }).click();
        const dialog = page.getByRole('dialog', { name: title, exact: true });
        const text = dialog.locator('.mod-dialog__text');
        await expect(text).toHaveText(words);
        await expectWhole(page, text, shot);
        await sharpPicture(page, info, `${shot}-${scheme}-390`);
        await dialog.getByRole('button', { name: 'Cancel' }).click();
        await expect(dialog).toBeHidden();
      };

      await page.goto(`${URLS.admin}/moderation`);
      await settled(page);
      const reportsNote = page.locator('.mod-callout__text p').filter({ hasText: 'their guardian has approved' });
      await expect(reportsNote).toContainText(REPORTS_NOTE);
      await expectWhole(page, reportsNote, 'reports-note');
      await sharpPicture(page, info, `reports-note-${scheme}-390`);

      await page.getByRole('button', { name: 'Appeals', exact: true }).click();
      const appealsNote = page.locator('p.mod-note').filter({ hasText: 'Appeals are reviewed' });
      await expect(appealsNote).toContainText(APPEALS_NOTE);
      await expectWhole(page, appealsNote, 'appeals-note');
      await sharpPicture(page, info, `appeals-note-${scheme}-390`);

      await page.goto(`${URLS.admin}/moderation/reports/${postReportId}`);
      await settled(page);
      const detailNote = page.locator('p.mod-note').filter({ hasText: 'their guardian has approved' });
      await expect(detailNote).toContainText(REPORTS_NOTE);
      await expectWhole(page, detailNote, 'detail-note');
      await sharpPicture(page, info, `detail-note-${scheme}-390`);
      await dialogWords('Remove Content', 'Remove this content?', REMOVE, 'remove-dialog');
      await dialogWords('Warn User', 'Warn this user?', WARN, 'warn-dialog');

      await page.goto(`${URLS.admin}/moderation/reports/${roomReportId}`);
      await settled(page);
      await dialogWords('Deactivate Room', 'Deactivate this room?', DEACTIVATE, 'deactivate-dialog');

      await page.goto(`${URLS.admin}/moderation/appeals/${appealReportId}`);
      await settled(page);
      await dialogWords('Uphold Original Decision', 'Uphold the original decision?', APPEAL, 'appeal-dialog');
      await page.context().close();
    });
  }
});

// ---------------------------------------------------------------------------
// 2. The "Age group" column
// ---------------------------------------------------------------------------
const TIERS = ['under_13', 'under_16', 'under_18', 'adult'] as const;
const LABEL = { under_13: 'Under 13', under_16: 'Under 16', under_18: 'Under 18', adult: 'Adult' } as const;
const PAIRS = TIERS.flatMap((before) => TIERS.filter((after) => after !== before).map((after) => ({ before, after })));

const ITEMS = PAIRS.map(({ before, after }, i) => ({
  id: `fx21-request-${i}`,
  userId: `fx21-user-${i}`,
  userDisplayName: i === 0 ? 'Chukwuemekanwachukwu Oghenetejiri-Abdulrahman' : `Synthetic Person ${i + 1}`,
  requestedBy: { id: 'fx21-asker', fullName: 'Oluwaseunfunmilayo Adebayo-Oluwatobiloba Ogunleye-Fashola' },
  requestedByYou: false,
  reason: 'Synthetic reason for a layout check',
  ageTierBefore: before,
  ageTierAfter: after,
  createdAt: '2026-12-30T10:00:00.000Z',
  expiresAt: '2027-01-06T10:00:00.000Z',
}));

test.describe('age group column', () => {
  let approver: QaAdmin;

  test.beforeAll(async () => {
    approver = await createQaAdmin('superadmin', `Column Approver ${RUN}`, { vetted: true });
  });

  for (const scheme of SCHEMES) {
    for (const width of [721, 1000, 1280, 1440]) {
      test(`every age group cell is one line at ${width}px, ${scheme}`, async ({ browser }, info) => {
        const page = await adminPageAs(browser, approver.token);
        await page.emulateMedia({ colorScheme: scheme });
        await page.setViewportSize({ width, height: 900 });
        await fulfillJson(page, /\/admin\/users\/dob-correction-requests(\?|$)/, { items: ITEMS, nextCursor: null });
        await page.goto('/users/dob-correction-requests');
        await settled(page);

        const cells = page.locator('.dcr-row [data-label="Age group"]');
        await expect(cells).toHaveText(PAIRS.map((p) => `${LABEL[p.before]} → ${LABEL[p.after]}`));
        const measured = await cells.evaluateAll((all) =>
          all.map((cell) => {
            const range = document.createRange();
            range.selectNodeContents(cell);
            const rects = Array.from(range.getClientRects());
            const box = cell.getBoundingClientRect();
            return {
              text: cell.textContent,
              lines: new Set(rects.map((r) => Math.round(r.top))).size,
              spills: Math.max(...rects.map((r) => r.right)) > box.right + 0.5,
              x: box.x,
              width: box.width,
            };
          }),
        );
        const heading = (await page.getByRole('columnheader', { name: 'Age group', exact: true }).boundingBox())!;
        for (const cell of measured) {
          expect({ lines: cell.lines, spills: cell.spills }, `${cell.text}`).toEqual({ lines: 1, spills: false });
          expect(Math.abs(cell.x - heading.x), `${cell.text} starts under its heading`).toBeLessThanOrEqual(1);
          expect(Math.abs(cell.width - heading.width), `${cell.text} is as wide as its heading`).toBeLessThanOrEqual(1);
        }

        expect(await sidewaysOverflow(page)).toBe(0);
        if (width >= 1280) {
          const frame = page.getByRole('table', { name: 'Pending date-of-birth corrections' });
          expect(await frame.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
          for (const name of ['Approve', 'Decline']) {
            const box = (await frame.getByRole('button', { name, exact: true }).first().boundingBox())!;
            expect(box.x + box.width, `${name} inside the screen`).toBeLessThanOrEqual(width);
          }
        }
        await sharpPicture(page, info, `age-column-${width}-${scheme}`);
        await page.context().close();
      });
    }
  }
});
