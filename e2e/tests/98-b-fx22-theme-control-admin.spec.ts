import { test, expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { heightFor, signInStub } from '../support/dark';
import { createPasswordAdmin, deleteAdmins, type PwAdmin, type StaffRole } from '../support/q6-admin';
import { URLS } from '../support/stack';

// Pre-launch FX22: the Light / Dark / System control in the Admin Console (Admin Profile, Appearance; Decision Log #1053).
// The web app's control is spec 98-a.
//
// Admin Profile is the one settings screen every staff role can open. The choice is kept on the device under its own key,
// apart from the web app's, with no API call and no account field. public/theme-init.js sets it before the first paint.
// The Console has no Increase contrast setting (that is the web app's Accessibility page).

const ADMIN_KEY = 'soccernity.admin.theme.v1';
const WEB_KEY = 'soccernity.theme.v1';
const DARK_PAGE = 'rgb(13, 15, 33)'; // #0D0F21

const ROLES: StaffRole[] = ['editor', 'moderator', 'tournament_coordinator', 'admin', 'superadmin'];
const staff = {} as Record<StaffRole, PwAdmin>;

test.beforeAll(async () => {
  for (const role of ROLES) staff[role] = await createPasswordAdmin(role, `Theme ${role.replace('_', ' ')}`);
});

test.afterAll(async () => {
  await deleteAdmins(...Object.values(staff).map((s) => s.id));
});

const html = (page: Page) => page.locator('html');
const radio = (page: Page, name: 'Light' | 'Dark' | 'System') =>
  page.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio', { name });
const pressChoice = (page: Page, name: 'Light' | 'Dark' | 'System') =>
  page.getByRole('radiogroup', { name: 'Theme' }).locator('label', { hasText: name }).click();

async function expectTheme(page: Page, mode: 'light' | 'dark'): Promise<void> {
  await expect(html(page)).toHaveAttribute('data-theme', mode);
  await expect(html(page)).toHaveCSS('color-scheme', mode);
  // The page colour token, as the page itself resolves it.
  await expect
    .poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--sn-background-page').trim()))
    .toBe(mode === 'dark' ? '#0D0F21' : '#FFFFFF');
}

async function context(browser: Browser, scheme: 'light' | 'dark', who?: PwAdmin, width = 1280): Promise<BrowserContext> {
  const ctx = await browser.newContext({
    baseURL: URLS.admin,
    viewport: { width, height: heightFor(width) },
    colorScheme: scheme,
  });
  if (who) await signInStub(ctx, who);
  return ctx;
}

async function openProfile(page: Page): Promise<void> {
  await page.goto(`${URLS.admin}/profile`);
  await expect(page.getByRole('heading', { name: 'Admin Profile' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Appearance' })).toBeVisible();
}

const stored = (page: Page, key = ADMIN_KEY) => page.evaluate((k) => window.localStorage.getItem(k), key);

for (const role of ROLES) {
  test(`${role}: the control is on Admin Profile; Light, Dark and System apply at once and survive a reload`, async ({
    browser,
  }) => {
    const ctx = await context(browser, 'light', staff[role]);
    const page = await ctx.newPage();
    await openProfile(page);
    await expect(radio(page, 'System')).toBeChecked();
    await expectTheme(page, 'light');
    const writes: string[] = [];
    page.on('request', (req) => {
      const write = !['GET', 'OPTIONS', 'HEAD'].includes(req.method());
      if (req.url().startsWith(URLS.api) && write && !req.url().includes('/auth/')) writes.push(`${req.method()} ${req.url()}`);
    });

    for (const [choice, mode, value] of [
      ['Dark', 'dark', 'dark'],
      ['Light', 'light', 'light'],
      ['System', 'light', 'system'],
      ['Dark', 'dark', 'dark'],
    ] as const) {
      await pressChoice(page, choice);
      await expect(radio(page, choice)).toBeChecked();
      await expectTheme(page, mode);
      expect(await stored(page)).toBe(value);
      await page.reload();
      await openProfile(page);
      await expect(radio(page, choice)).toBeChecked();
      await expectTheme(page, mode);
    }
    expect(writes, 'the choice never reaches the server').toEqual([]);
    await ctx.close();
  });
}

test('System follows the device, also while the page is open; Light and Dark hold against the device', async ({ browser }) => {
  const ctx = await context(browser, 'light', staff.admin);
  const page = await ctx.newPage();
  await openProfile(page);
  await expectTheme(page, 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expectTheme(page, 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expectTheme(page, 'light');

  await pressChoice(page, 'Light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expectTheme(page, 'light');
  await page.reload();
  await openProfile(page);
  await expectTheme(page, 'light');
  // The saved choice also holds on the sign-in screen.
  await page.goto(`${URLS.admin}/reset-password`);
  await expectTheme(page, 'light');

  await openProfile(page);
  await pressChoice(page, 'Dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expectTheme(page, 'dark');
  await page.reload();
  await openProfile(page);
  await expectTheme(page, 'dark');
  await page.goto(`${URLS.admin}/reset-password`);
  await expectTheme(page, 'dark');
  await ctx.close();
});

test('the theme is set before the first paint, by a script in the head that runs before the app', async ({ browser }) => {
  for (const [saved, device, mode] of [
    [null, 'dark', 'dark'],
    [null, 'light', 'light'],
    ['light', 'dark', 'light'],
    ['dark', 'light', 'dark'],
    ['system', 'dark', 'dark'],
  ] as const) {
    const ctx = await context(browser, device);
    if (saved) await ctx.addInitScript(([k, v]) => window.localStorage.setItem(k, v), [ADMIN_KEY, saved] as const);
    await ctx.addInitScript(() => {
      const watch = new MutationObserver(() => {
        if (!document.body) return;
        (window as unknown as { themeAtBody: string | null }).themeAtBody = document.documentElement.getAttribute('data-theme');
        watch.disconnect();
      });
      watch.observe(document, { childList: true, subtree: true });
    });
    const page = await ctx.newPage();
    await page.route('**/src/main.tsx*', (route) => route.abort());
    await page.goto(`${URLS.admin}/login`);
    const what = `saved ${saved ?? 'nothing'} on a ${device} device`;
    await expect(html(page), what).toHaveAttribute('data-theme', mode);
    expect(await page.evaluate(() => (window as unknown as { themeAtBody: string }).themeAtBody), what).toBe(mode);
    await expect(html(page), what).toHaveCSS('background-color', mode === 'dark' ? DARK_PAGE : 'rgba(0, 0, 0, 0)');
    const script = await page.evaluate(() => {
      const tag = document.head.querySelector<HTMLScriptElement>('script[src="/theme-init.js"]');
      return tag && { defer: tag.defer, async: tag.async, type: tag.type };
    });
    expect(script, what).toEqual({ defer: false, async: false, type: '' });
    await ctx.close();
  }
});

test('the web app and the Console keep separate choices', async ({ browser }) => {
  const ctx = await context(browser, 'light', staff.admin);
  const web = await ctx.newPage();
  const webControl = `${URLS.web}/settings/display/accessibility`;
  await web.goto(webControl);
  await pressChoice(web, 'Dark');
  await expectTheme(web, 'dark');

  const console_ = await ctx.newPage();
  await openProfile(console_);
  await expect(radio(console_, 'System')).toBeChecked();
  await expectTheme(console_, 'light');
  expect(await stored(console_)).toBeNull();

  await pressChoice(console_, 'Dark');
  await web.bringToFront();
  await pressChoice(web, 'Light');
  await expectTheme(web, 'light');
  await expectTheme(console_, 'dark');
  await web.reload();
  await expectTheme(web, 'light');
  await console_.reload();
  await expectTheme(console_, 'dark');
  expect(await stored(web, WEB_KEY)).toBe('light');
  expect(await stored(console_)).toBe('dark');
  await ctx.close();
});

test('the choice belongs to the device, not to the staff account', async ({ browser }) => {
  const ctx = await context(browser, 'light', staff.admin);
  const page = await ctx.newPage();
  await openProfile(page);
  await pressChoice(page, 'Dark');
  await expectTheme(page, 'dark');
  await page.getByRole('button', { name: 'Log out' }).first().click();
  await expect(page).toHaveURL(/\/login/);
  await expectTheme(page, 'dark');
  // The next person on the same device keeps it; the same account elsewhere follows that device.
  await ctx.unroute(`${URLS.api}/admin/auth/refresh`);
  await signInStub(ctx, staff.moderator);
  await openProfile(page);
  await expect(radio(page, 'Dark')).toBeChecked();
  await expectTheme(page, 'dark');
  await ctx.close();

  const other = await context(browser, 'light', staff.admin);
  const elsewhere = await other.newPage();
  await openProfile(elsewhere);
  await expect(radio(elsewhere, 'System')).toBeChecked();
  await expectTheme(elsewhere, 'light');
  await other.close();
});

test('blocked storage does not break the Console: the device is followed and a choice lasts for the visit', async ({
  browser,
}) => {
  const ctx = await context(browser, 'dark', staff.superadmin);
  await ctx.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('blocked', 'SecurityError');
      },
    });
  });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${URLS.admin}/reset-password`);
  await expectTheme(page, 'dark');
  await openProfile(page);
  await expect(radio(page, 'System')).toBeChecked();
  await expectTheme(page, 'dark');
  await pressChoice(page, 'Light');
  await expectTheme(page, 'light');
  await page.getByRole('link', { name: 'Dashboard' }).first().click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expectTheme(page, 'light');
  expect(errors, 'no page error with storage blocked').toEqual([]);
  await ctx.close();
});

test('damaged storage is read as System and the Console still works', async ({ browser }) => {
  for (const value of ['purple', '{"x":', '', 'DARK']) {
    const ctx = await context(browser, 'dark', staff.superadmin);
    await ctx.addInitScript(([k, v]) => window.localStorage.setItem(k, v), [ADMIN_KEY, value] as const);
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await openProfile(page);
    await expect(radio(page, 'System'), `stored ${JSON.stringify(value)}`).toBeChecked();
    await expectTheme(page, 'dark');
    await pressChoice(page, 'Light');
    await expectTheme(page, 'light');
    expect(errors, `stored ${JSON.stringify(value)}`).toEqual([]);
    await ctx.close();
  }
});

test('keyboard: Tab reaches the choice and the arrow keys change it at once', async ({ browser }) => {
  const ctx = await context(browser, 'light', staff.editor);
  const page = await ctx.newPage();
  await openProfile(page);
  for (let i = 0; i < 80; i += 1) {
    await page.keyboard.press('Tab');
    if (await radio(page, 'System').evaluate((el) => el === document.activeElement)) break;
  }
  await expect(radio(page, 'System')).toBeFocused();
  await expect(radio(page, 'System').locator('xpath=following-sibling::span')).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('ArrowLeft');
  await expect(radio(page, 'Dark')).toBeChecked();
  await expectTheme(page, 'dark');
  await page.keyboard.press('ArrowLeft');
  await expect(radio(page, 'Light')).toBeChecked();
  await expectTheme(page, 'light');
  await page.keyboard.press('ArrowRight');
  await expect(radio(page, 'Dark')).toBeChecked();
  await expectTheme(page, 'dark');
  await ctx.close();
});
