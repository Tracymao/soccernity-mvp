import { test, expect } from '@playwright/test';
import { adminPageAs, api, createQaAdmin, db, verifiedAccount, type QaAdmin, type Verified } from '../support/helpers';
import { URLS } from '../support/stack';
import { MOBILE, settled, sidewaysOverflow } from '../support/q6-admin';
import { confirmModeration } from '../support/admin-ui';

// Founder decision 2026-12-23: Dismiss Report takes an optional reason ("Reason (optional)", 500 characters like the other
// moderation reasons). It is saved with the dismissal and shown in the action-log row. With no reason, Dismiss is as before.
//   web UI     : apps/admin/src/pages/moderation/ReportDetailPage.tsx, moderationShared.tsx (DismissReasonField),
//                pages/activity/AuditLogPage.tsx through api/adminActionLog.ts (readableNotes)
//   server rule: moderation/dto/action-report.dto.ts, moderation.service.ts actionReport

const RUN = Date.now().toString(36);
const REASON = `Checked the profile, nothing breaks the rules. ${RUN}`;

test.describe.serial('the optional reason on Dismiss Report', () => {
  let moderator: QaAdmin;
  let reporter: Verified;
  let reported: Verified;

  test.beforeAll(async () => {
    moderator = await createQaAdmin('moderator', `Dismiss Reason ${RUN}`);
    reporter = await verifiedAccount('drr');
    reported = await verifiedAccount('drt');
  });

  async function newReport(): Promise<string> {
    const res = await api('POST', '/reports', {
      token: reporter.token,
      body: { targetType: 'user', targetId: reported.userId, reasonCategory: 'harassment_or_bullying' },
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body.id as string;
  }

  const logRows = (reportId: string) =>
    db().adminActionLog.findMany({ where: { action: 'report.actioned', targetType: 'report', targetId: reportId } });

  test('a reason typed before Dismiss Report is saved and shows in the action-log row', async ({ browser }) => {
    const reportId = await newReport();
    const page = await adminPageAs(browser, moderator.token);
    await page.goto(`${URLS.admin}/moderation/reports/${reportId}`);
    await settled(page);
    const box = page.getByLabel('Reason (optional)');
    await expect(box).toHaveAttribute('maxlength', '500');
    await box.fill(`  ${REASON}  `);
    await confirmModeration(page, 'Dismiss Report', 'Dismiss this report?');
    await expect(page).toHaveURL(/\/moderation$/);

    expect((await db().report.findUnique({ where: { id: reportId } })).actionTaken).toBe('dismissed');
    expect((await logRows(reportId)).map((r: { notes: string }) => r.notes)).toEqual([`dismissed; reason=${REASON}`]);

    await page.goto(`${URLS.admin}/activity`);
    await settled(page);
    const row = page.getByRole('row').filter({ hasText: `#${reportId.slice(0, 8)}` });
    await expect(row).toContainText(`Dismissed. Reason: ${REASON}`);
    await page.context().close();
  });

  test('Dismiss Report with no reason works as before; the box fits a phone', async ({ browser }) => {
    const reportId = await newReport();
    const page = await adminPageAs(browser, moderator.token);
    await page.setViewportSize(MOBILE);
    await page.goto(`${URLS.admin}/moderation/reports/${reportId}`);
    await settled(page);
    await expect(page.getByLabel('Reason (optional)')).toBeVisible();
    expect(await sidewaysOverflow(page)).toBe(0);
    await confirmModeration(page, 'Dismiss Report', 'Dismiss this report?');
    await expect(page).toHaveURL(/\/moderation$/);

    expect((await db().report.findUnique({ where: { id: reportId } })).status).toBe('reviewed');
    expect((await logRows(reportId)).map((r: { notes: string }) => r.notes)).toEqual(['dismissed']);
    await page.context().close();
  });

  test('the server refuses a reason that is too long, or one sent with another action, and changes nothing', async () => {
    const reportId = await newReport();
    for (const body of [
      { action: 'dismissed', reason: 'a'.repeat(501) },
      { action: 'warning_issued', reason: 'Not a dismissal' },
    ]) {
      const res = await api('PATCH', `/admin/moderation/reports/${reportId}`, { token: moderator.token, body });
      expect(res.status, JSON.stringify(res.body)).toBe(400);
    }
    expect((await db().report.findUnique({ where: { id: reportId } })).status).toBe('open');
    expect(await logRows(reportId)).toEqual([]);
  });
});
