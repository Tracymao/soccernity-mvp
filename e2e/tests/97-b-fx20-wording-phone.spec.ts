import { test, expect, type Locator, type Page, type TestInfo } from '@playwright/test';
import { adminPageAs, createQaAdmin } from '../support/helpers';
import { MOBILE, adult, confirmedMinor, expectNoSidewaysScroll, signIn } from '../support/q5-community';
import { USER_PASSWORD } from '../support/stack';

// FX20 (founder decision 2026-12-31): two of the new sentences are longer or changed on screens used on phones. At
// 390px the guardian line of the suspend dialog and the guardian line of Change email are whole: not clipped, not
// wider than what holds them, and reachable on screen. Screenshots go to the test's output folder, which the workflow
// uploads with its results.

const SUSPEND_LINE =
  'If they are under 18, their guardian is told once, if the guardian has approved the account and guardian notices are on.';
const CHANGE_EMAIL_LINE = 'Your guardian may be told about this change.';

async function expectWhole(page: Page, line: Locator, holder: Locator): Promise<void> {
  await line.scrollIntoViewIfNeeded();
  await expect(line).toBeInViewport({ ratio: 1 });
  expect(
    await line.evaluate((el) => ({ wider: el.scrollWidth > el.clientWidth + 1, taller: el.scrollHeight > el.clientHeight + 1 })),
  ).toEqual({ wider: false, taller: false });
  const box = (await line.boundingBox())!;
  const around = (await holder.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(around.x);
  expect(box.x + box.width).toBeLessThanOrEqual(around.x + around.width + 1);
  expect(await holder.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
}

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

test('at 390px the guardian line in the suspend dialog is whole', async ({ browser }, info) => {
  const user = await adult('fx20-suspend');
  const moderator = await createQaAdmin('moderator', 'Phone Suspender');
  const page = await adminPageAs(browser, moderator.token);
  await page.setViewportSize(MOBILE);
  await page.goto(`/users/${user.userId}`);
  await page.getByRole('region', { name: 'Support actions' }).getByRole('button', { name: 'Suspend account' }).click();

  const dialog = page.getByRole('dialog', { name: 'Suspend this account?' });
  const line = dialog.getByRole('listitem').filter({ hasText: 'If they are under 18' });
  await expect(line).toHaveText(SUSPEND_LINE);
  await expectWhole(page, line, dialog);
  await sharpPicture(page, info, 'suspend-dialog-390');
  await page.context().close();
});

test('at 390px the guardian line on Change email is whole', async ({ page }, info) => {
  await page.setViewportSize(MOBILE);
  const minor = await confirmedMinor('fx20-email');
  await signIn(page, minor);
  await page.goto('/settings/account/information/change-email');
  await page.getByLabel('Password', { exact: true }).fill(USER_PASSWORD);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('New email address').fill(`fx20-new-${Date.now().toString(36)}@soccernity.test`);
  await page.getByRole('button', { name: 'Send link' }).click();
  await expect(page.getByRole('heading', { name: 'Check your inbox' })).toBeVisible();

  const line = page.getByText(CHANGE_EMAIL_LINE, { exact: true });
  await expect(line).toBeVisible();
  await expectWhole(page, line, page.locator('.ec__callout').filter({ has: line }));
  await expectNoSidewaysScroll(page);
  await sharpPicture(page, info, 'change-email-under-18-390');
  await page.context().close();
});
