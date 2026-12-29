import { test, expect } from '@playwright/test';
import { api, db, registerViaApi, type Account } from '../support/helpers';
import { adminPage } from '../support/admin-ui';
import { URLS, USER_PASSWORD } from '../support/stack';
import { settled, sidewaysOverflow } from '../support/q6-admin';

// The Held investigations table (PR #1445, apps/admin moderation.css) and the search engine lines and contact file of
// PR #1444. The X-Robots-Tag response header comes from render.yaml, which no local server reads:
// services/api/src/render-static-sites.spec.ts checks it.

const DAY = 24 * 60 * 60 * 1000;

test('long names and addresses stay inside their own column of Held investigations', async ({ browser }) => {
  const label = 'held-table-a-very-long-address-that-has-to-wrap'; // the longest the address rules take
  const reporter = await registerViaApi({ age: 30, label: 'ht-reporter' });
  const reported: Account = await registerViaApi({
    age: 30,
    label,
    displayName: 'Bartholomew Oluwaseun Featherstonehaugh-Adeyemi',
  });
  const report = await api('POST', '/reports', {
    token: reporter.accessToken,
    body: { targetType: 'user', targetId: reported.userId, reasonCategory: 'harassment_or_bullying' },
  });
  expect(report.status, JSON.stringify(report.body)).toBe(201);
  const gone = await api('POST', '/auth/delete-account', { token: reported.accessToken, body: { password: USER_PASSWORD } });
  expect(gone.status).toBeLessThan(300);
  await db().user.update({ where: { id: reported.userId }, data: { pendingDeletionAt: new Date(Date.now() - 200 * DAY) } });

  const page = await adminPage(browser);
  for (const width of [1440, 1280, 1024, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${URLS.admin}/moderation/held-investigations`);
    await settled(page);
    const table = page.getByRole('table', { name: 'Held investigations' });
    const row = table.getByRole('row').filter({ hasText: reported.email.toLowerCase() });
    await expect(row).toBeVisible();

    const faults = await table.evaluate((el) => {
      const out: string[] = [];
      el.querySelectorAll('[role="row"]').forEach((r, i) => {
        const cells = Array.from(r.children) as HTMLElement[];
        cells.forEach((cell, j) => {
          if (cell.scrollWidth > cell.clientWidth + 1) out.push(`row ${i} cell ${j} spills over`);
          const next = cells[j + 1];
          if (next && cell.getBoundingClientRect().right > next.getBoundingClientRect().left + 1) {
            out.push(`row ${i} cell ${j} overlaps the next`);
          }
        });
      });
      return out;
    });
    expect(faults, `at ${width} px`).toEqual([]);
    // Narrower than the table, the table scrolls and the page does not.
    expect(await sidewaysOverflow(page), `at ${width} px`).toBe(0);
  }
  await page.context().close();
});

test('the admin site asks search engines to stay away, and the public site serves its contact file', async ({ page }) => {
  await page.goto(URLS.admin);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow, noarchive');

  const robots = await page.request.get(`${URLS.admin}/robots.txt`);
  expect(robots.status()).toBe(200);
  expect((await robots.text()).replace(/\r/g, '').trim()).toBe('User-agent: *\nDisallow: /');

  const contact = await page.request.get(`${URLS.web}/.well-known/security.txt`);
  expect(contact.status()).toBe(200);
  const lines = (await contact.text()).replace(/\r/g, '');
  expect(lines).toContain('Contact: mailto:security@soccernity.com');
  expect(lines).toContain('Canonical: https://soccernity.com/.well-known/security.txt');
});
