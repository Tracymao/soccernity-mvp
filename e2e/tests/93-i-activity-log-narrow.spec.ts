import { randomUUID } from 'crypto';
import { test, expect, type Page } from '@playwright/test';
import { adminPageAs, createQaAdmin, db, type QaAdmin } from '../support/helpers';
import { URLS } from '../support/stack';
import { probeTableFrames, settled, sidewaysOverflow, smallTargets } from '../support/q6-admin';

// FX9: the Activity log on a phone and on a narrow window. Below 1024px every row is a card with a label on each value;
// from 1024px it is a table whose columns keep a readable width and scroll inside their own frame. The page itself never
// scrolls sideways.
//   web UI: apps/admin/src/pages/activity/AuditLogPage.tsx, activity.css

const RUN = Date.now().toString(36);
const LONG_NOTE = `dismissed; reason=${`Checked the profile and nothing breaks the rules ${RUN}. `.repeat(10)}`.slice(0, 500);
const LABELS = ['Time', 'Actor', 'Action', 'Target type', 'Target', 'Notes'];

test.describe.serial('the Activity log fits a phone and a narrow window', () => {
  let superadmin: QaAdmin;
  const reportId = randomUUID();

  test.beforeAll(async () => {
    // Vetted, so the server lists the seeded row: an unvetted admin is not sent a report row whose report is not there.
    superadmin = await createQaAdmin('superadmin', `Narrow Log Reviewer ${RUN}`, { vetted: true });
    await db().adminActionLog.create({
      data: { adminId: superadmin.id, action: 'report.actioned', targetType: 'report', targetId: reportId, notes: LONG_NOTE },
    });
  });

  async function openAt(browser: Parameters<typeof adminPageAs>[0], width: number): Promise<Page> {
    const page = await adminPageAs(browser, superadmin.token);
    await page.setViewportSize({ width, height: 844 });
    await page.goto(`${URLS.admin}/activity`);
    await settled(page);
    await expect(page.getByRole('table', { name: 'Audit log' })).toBeVisible();
    return page;
  }

  const seededRow = (page: Page) => page.getByRole('row').filter({ hasText: `#${reportId.slice(0, 8)}` });

  for (const width of [390, 885]) {
    test(`${width}px: every value of a row is on screen, labelled and readable`, async ({ browser }, testInfo) => {
      const page = await openAt(browser, width);
      const row = seededRow(page);
      await expect(row).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath(`activity-${width}.png`) });
      expect(await sidewaysOverflow(page)).toBe(0);
      for (const frame of await probeTableFrames(page)) {
        expect(frame.cutOff, frame.selector).toBe(false);
        expect(frame.scrolls, frame.selector).toBe(false);
      }

      const cells = row.getByRole('cell');
      await expect(cells).toHaveCount(LABELS.length);
      const drawn = await cells.evaluateAll((els) =>
        els.map((el) => {
          const box = el.getBoundingClientRect();
          return { label: getComputedStyle(el, '::before').content.replace(/^"|"$/g, ''), left: box.left, right: box.right };
        }),
      );
      expect(drawn.map((c) => c.label)).toEqual(LABELS);
      for (const cell of drawn) {
        expect(cell.left, cell.label).toBeGreaterThanOrEqual(0);
        expect(cell.right, cell.label).toBeLessThanOrEqual(width);
      }

      // A 500-character note reads across the card (label and value), so the row stays short.
      const notes = await row.getByRole('cell').last().boundingBox();
      expect(notes!.width).toBeGreaterThanOrEqual(280);
      expect((await row.boundingBox())!.height).toBeLessThan(700);

      expect(await smallTargets(page, '.al-table')).toEqual([]);
      await page.context().close();
    });
  }

  test('1024px: the table keeps readable columns and scrolls inside its own frame', async ({ browser }, testInfo) => {
    const page = await openAt(browser, 1024);
    const row = seededRow(page);
    await expect(row).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Notes' })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('activity-1024.png') });
    expect(await sidewaysOverflow(page)).toBe(0);
    for (const frame of await probeTableFrames(page)) expect(frame.cutOff, frame.selector).toBe(false);
    expect((await row.getByRole('cell').last().boundingBox())!.width).toBeGreaterThanOrEqual(220);
    expect((await row.boundingBox())!.height).toBeLessThan(700);
    await page.context().close();
  });
});
