import { expect, test } from '@playwright/test';
import { adminPageAs, api, createQaAdmin, db, loginViaUi, verifiedAccount, type QaAdmin, type Verified } from '../support/helpers';
import { measureText, settle } from '../support/dark';
import { confirmModeration } from '../support/admin-ui';
import { settled } from '../support/q6-admin';
import { URLS } from '../support/stack';

// Pre-launch FX22: changes made since the last clean full run (d1fd38ae) that had no browser journey of their own.

const RUN = Date.now().toString(36);

// #1483: the optional reason can also go with Remove Content, and only staff read it, in the action log.
test('a reason typed before Remove Content is saved with the removal', async ({ browser }) => {
  const moderator: QaAdmin = await createQaAdmin('moderator', `Removal Reason ${RUN}`);
  const author = await verifiedAccount('rra');
  const reporter = await verifiedAccount('rrr');
  const post = await api('POST', '/posts', { token: author.token, body: { contentText: 'A post to be removed.' } });
  const report = await api('POST', '/reports', {
    token: reporter.token,
    body: { targetType: 'post', targetId: post.body.id, reasonCategory: 'harassment_or_bullying' },
  });
  expect(report.status, JSON.stringify(report.body)).toBe(201);
  const reason = `Insults another player. ${RUN}`;

  const page = await adminPageAs(browser, moderator.token);
  await page.goto(`${URLS.admin}/moderation/reports/${report.body.id}`);
  await settled(page);
  await expect(page.getByText('Saved with Remove Content or Dismiss Report.')).toBeVisible();
  await page.getByLabel('Reason (optional)').fill(reason);
  await confirmModeration(page, 'Remove Content', 'Remove this content?');
  await expect(page).toHaveURL(/\/moderation$/);

  expect((await db().report.findUnique({ where: { id: report.body.id } })).actionTaken).toBe('content_removed');
  const rows = await db().adminActionLog.findMany({ where: { action: 'report.actioned', targetType: 'report', targetId: report.body.id } });
  expect(rows).toHaveLength(1);
  expect(rows[0].notes).toContain(`reason=${reason}`);
  await page.goto(`${URLS.admin}/activity`);
  await settled(page);
  await expect(page.getByRole('row').filter({ hasText: `#${String(report.body.id).slice(0, 8)}` })).toContainText(`Reason: ${reason}`);
  await page.context().close();
});

// #1464: the solid confirm buttons under Manage account show their label (it was navy on navy).
test('the deactivate and delete confirm buttons in Edit profile are readable in light and in dark', async ({ browser }) => {
  const who: Verified = await verifiedAccount('confirmlabels', 30);
  for (const scheme of ['light', 'dark'] as const) {
    const context = await browser.newContext({ baseURL: URLS.web, viewport: { width: 390, height: 844 }, colorScheme: scheme });
    const page = await context.newPage();
    await loginViaUi(page, who.email);
    await expect(page).not.toHaveURL(/\/login/);
    await page.goto('/profile?edit=1');
    await settle(page);
    for (const [opener, confirm] of [
      ['Deactivate', 'Confirm deactivation'],
      ['Delete', /^Confirm account deletion/],
    ] as const) {
      await page.getByRole('button', { name: opener, exact: true }).click();
      const button = page.getByRole('button', { name: confirm });
      await button.scrollIntoViewIfNeeded();
      await expect(button).toBeVisible();
      const found = await measureText(page, button);
      expect(found.measured, `${scheme}: ${opener} label measured`).toBeGreaterThan(0);
      expect.soft(found.low, `${scheme}: the ${opener} confirm label under 4.5:1`).toEqual([]);
      await button.screenshot({ path: test.info().outputPath(`confirm-${opener}-${scheme}.png`) });
    }
    await context.close();
  }
});
