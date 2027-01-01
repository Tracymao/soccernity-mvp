import { test, expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { checkDark, heightFor, settle } from '../support/dark';
import { loginViaUi, verifiedAccount, type Verified } from '../support/helpers';
import { A11Y_STORAGE_KEY, watchApiWrites } from '../support/q4-account';
import { URLS } from '../support/stack';

// Pre-launch FX22: the Light / Dark / System control in the web app (Settings, Accessibility; Decision Log #1048), and
// Increase contrast in both themes. The Admin Console's control is spec 98-b.
//
// The choice is kept on the device (one localStorage key, no API call and no account field). System is the default and
// follows the device, also while the page is open. public/theme-init.js sets the theme before the first paint.

const ACCESS = '/settings/display/accessibility';
const THEME_KEY = 'soccernity.theme.v1';
const DARK_PAGE = 'rgb(13, 15, 33)'; // #0D0F21
const LIGHT_PAGE = 'rgb(255, 255, 255)';

let first: Verified;
let second: Verified;

test.beforeAll(async () => {
  first = await verifiedAccount('fxtha', 30);
  second = await verifiedAccount('fxthb', 30);
});

const html = (page: Page) => page.locator('html');
const radio = (page: Page, name: 'Light' | 'Dark' | 'System') =>
  page.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio', { name });
/** The visible part of one choice: the radio itself is drawn invisibly over it. */
const pressChoice = (page: Page, name: 'Light' | 'Dark' | 'System') => radio(page, name).click();

async function expectTheme(page: Page, mode: 'light' | 'dark'): Promise<void> {
  await expect(html(page)).toHaveAttribute('data-theme', mode);
  await expect(page.locator('body')).toHaveCSS('background-color', mode === 'dark' ? DARK_PAGE : LIGHT_PAGE);
  await expect(html(page)).toHaveCSS('color-scheme', mode);
}

async function context(browser: Browser, scheme: 'light' | 'dark', width = 1280): Promise<BrowserContext> {
  return browser.newContext({ baseURL: URLS.web, viewport: { width, height: heightFor(width) }, colorScheme: scheme });
}

async function signedIn(browser: Browser, who: Verified, scheme: 'light' | 'dark', width = 1280): Promise<Page> {
  const page = await (await context(browser, scheme, width)).newPage();
  await loginViaUi(page, who.email);
  await expect(page).not.toHaveURL(/\/login/);
  return page;
}

async function openAccessibility(page: Page): Promise<void> {
  await page.goto(ACCESS);
  await expect(page.getByRole('heading', { name: 'Accessibility', level: 2 })).toBeVisible();
  await expect(page.getByRole('radiogroup', { name: 'Theme' })).toBeVisible();
}

const stored = (page: Page, key = THEME_KEY) => page.evaluate((k) => window.localStorage.getItem(k), key);

test('System is the default; Light, Dark and System each apply at once and survive a reload; nothing is sent', async ({
  browser,
}) => {
  const page = await signedIn(browser, first, 'light');
  await openAccessibility(page);
  await expect(radio(page, 'System')).toBeChecked();
  await expectTheme(page, 'light');
  const writes = watchApiWrites(page);

  for (const [choice, mode, value] of [
    ['Dark', 'dark', 'dark'],
    ['Light', 'light', 'light'],
    ['Dark', 'dark', 'dark'],
    ['System', 'light', 'system'],
  ] as const) {
    await pressChoice(page, choice);
    await expect(radio(page, choice)).toBeChecked();
    await expectTheme(page, mode);
    expect(await stored(page)).toBe(value);
    await page.reload();
    await openAccessibility(page);
    await expect(radio(page, choice)).toBeChecked();
    await expectTheme(page, mode);
  }
  expect(writes(), 'the choice never reaches the server').toEqual([]);
  await page.context().close();
});

test('System follows the device setting, including a change while the page is open', async ({ browser }) => {
  const page = await signedIn(browser, first, 'light');
  await openAccessibility(page);
  await expectTheme(page, 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expectTheme(page, 'dark');
  await expect(radio(page, 'System')).toBeChecked();
  await page.emulateMedia({ colorScheme: 'light' });
  await expectTheme(page, 'light');
  // Also on a screen without the control, and after moving there without a reload.
  await page.getByRole('link', { name: 'Soccernity home' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expectTheme(page, 'dark');
  await page.context().close();
});

test('Light stays light on a dark device and Dark stays dark on a light one', async ({ browser }) => {
  for (const [choice, mode, device] of [
    ['Light', 'light', 'dark'],
    ['Dark', 'dark', 'light'],
  ] as const) {
    const page = await signedIn(browser, first, device);
    await openAccessibility(page);
    await pressChoice(page, choice);
    await expectTheme(page, mode);
    // The device changes back and forth while the page is open, and over a reload.
    await page.emulateMedia({ colorScheme: mode });
    await page.emulateMedia({ colorScheme: device });
    await expectTheme(page, mode);
    await page.reload();
    await openAccessibility(page);
    await expectTheme(page, mode);
    await page.context().close();
  }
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
    if (saved) await ctx.addInitScript(([k, v]) => window.localStorage.setItem(k, v), [THEME_KEY, saved] as const);
    // The theme the document has when the parser reaches the body, before any of the app has run.
    await ctx.addInitScript(() => {
      const watch = new MutationObserver(() => {
        if (!document.body) return;
        (window as unknown as { themeAtBody: string | null }).themeAtBody = document.documentElement.getAttribute('data-theme');
        watch.disconnect();
      });
      watch.observe(document, { childList: true, subtree: true });
    });
    const page = await ctx.newPage();
    // The app never loads: only index.html, theme-init.js and splash.css are left to draw the page.
    await page.route('**/src/main.tsx*', (route) => route.abort());
    await page.goto('/');
    const what = `saved ${saved ?? 'nothing'} on a ${device} device`;
    await expect(page.locator('.sn-boot'), what).toBeVisible();
    await expect(html(page), what).toHaveAttribute('data-theme', mode);
    expect(await page.evaluate(() => (window as unknown as { themeAtBody: string }).themeAtBody), what).toBe(mode);
    await expect(page.locator('.sn-boot'), what).toHaveCSS('background-color', mode === 'dark' ? DARK_PAGE : LIGHT_PAGE);
    const script = await page.evaluate(() => {
      const tag = document.head.querySelector<HTMLScriptElement>('script[src="/theme-init.js"]');
      return tag && { defer: tag.defer, async: tag.async, type: tag.type };
    });
    expect(script, what).toEqual({ defer: false, async: false, type: '' });
    await ctx.close();
  }
});

test('the choice belongs to the device, not to the account', async ({ browser }) => {
  const page = await signedIn(browser, first, 'light');
  await openAccessibility(page);
  await pressChoice(page, 'Dark');
  await expectTheme(page, 'dark');

  // Log out through the account menu: the device keeps the choice, signed out and for the next person.
  await page.getByRole('button', { name: /account menu/i }).click();
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('link', { name: /^Log ?in$/i }).first()).toBeVisible();
  await expectTheme(page, 'dark');
  await loginViaUi(page, second.email);
  await expect(page).not.toHaveURL(/\/login/);
  await openAccessibility(page);
  await expect(radio(page, 'Dark')).toBeChecked();
  await expectTheme(page, 'dark');
  await page.context().close();

  // The first account on another device follows that device.
  const other = await signedIn(browser, first, 'light');
  await openAccessibility(other);
  await expect(radio(other, 'System')).toBeChecked();
  await expectTheme(other, 'light');
  await other.context().close();
});

test('a signed-out visitor can use the control, and it applies to the sign-in screens', async ({ browser }) => {
  const page = await (await context(browser, 'light')).newPage();
  await openAccessibility(page);
  await pressChoice(page, 'Dark');
  await expectTheme(page, 'dark');
  await page.goto('/login');
  await expect(page.getByRole('button', { name: /^Log ?in$/i })).toBeVisible();
  await expect(html(page)).toHaveAttribute('data-theme', 'dark');
  await page.context().close();
});

test('blocked storage does not break the page: the device setting is followed and a choice lasts for the visit', async ({
  browser,
}) => {
  const ctx = await context(browser, 'dark');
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

  await page.goto('/');
  await settle(page);
  await expectTheme(page, 'dark');
  await openAccessibility(page);
  await expect(radio(page, 'System')).toBeChecked();
  await pressChoice(page, 'Light');
  await expectTheme(page, 'light');
  // Signing in still works, and the choice holds while the app stays open.
  await loginViaUi(page, first.email);
  await expect(page).not.toHaveURL(/\/login/);
  expect(errors, 'no page error with storage blocked').toEqual([]);
  await ctx.close();
});

test('damaged storage is read as System and the page still works', async ({ browser }) => {
  for (const value of ['purple', '{"x":', '', 'DARK']) {
    const ctx = await context(browser, 'dark');
    await ctx.addInitScript(
      ([themeKey, a11yKey, bad]) => {
        window.localStorage.setItem(themeKey, bad);
        window.localStorage.setItem(a11yKey, '{not json');
      },
      [THEME_KEY, A11Y_STORAGE_KEY, value] as const,
    );
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await openAccessibility(page);
    await expect(radio(page, 'System'), `stored ${JSON.stringify(value)}`).toBeChecked();
    await expectTheme(page, 'dark');
    await pressChoice(page, 'Light');
    await expectTheme(page, 'light');
    expect(errors, `stored ${JSON.stringify(value)}`).toEqual([]);
    await ctx.close();
  }
});

test('keyboard: Tab reaches the choice, the arrow keys change it at once and focus can be seen', async ({ browser }) => {
  const page = await signedIn(browser, first, 'light');
  await openAccessibility(page);
  await expect(radio(page, 'System')).toBeChecked();
  for (let i = 0; i < 120; i += 1) {
    await page.keyboard.press('Tab');
    if (await radio(page, 'System').evaluate((el) => el === document.activeElement)) break;
  }
  await expect(radio(page, 'System')).toBeFocused();
  // The outline is drawn on the visible half of the choice.
  await expect(radio(page, 'System').locator('xpath=following-sibling::span')).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('ArrowLeft');
  await expect(radio(page, 'Dark')).toBeFocused();
  await expect(radio(page, 'Dark')).toBeChecked();
  await expectTheme(page, 'dark');
  await expect(radio(page, 'Dark').locator('xpath=following-sibling::span')).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('ArrowLeft');
  await expect(radio(page, 'Light')).toBeChecked();
  await expectTheme(page, 'light');
  await page.keyboard.press('ArrowRight');
  await expect(radio(page, 'Dark')).toBeChecked();
  await expectTheme(page, 'dark');
  await page.context().close();
});

for (const device of ['light', 'dark'] as const) {
  test(`Increase contrast works on a ${device} theme, with the theme control, and survives a reload`, async ({ browser }) => {
    const page = await signedIn(browser, first, device);
    await openAccessibility(page);
    const contrast = page.getByRole('switch', { name: 'Increase contrast' });
    const lead = page.locator('.settings-page__lead');
    const colour = (locator: typeof lead) => locator.evaluate((el) => getComputedStyle(el).color);
    // The main text colour of the theme now on.
    const primary = () =>
      page.evaluate(() => {
        const probe = document.createElement('span');
        probe.style.color = 'var(--sn-text-primary)';
        document.body.appendChild(probe);
        const value = getComputedStyle(probe).color;
        probe.remove();
        return value;
      });
    expect(await colour(lead)).not.toBe(await primary());

    await contrast.click();
    await expect(contrast).toHaveAttribute('aria-checked', 'true');
    await expect(html(page)).toHaveAttribute('data-contrast', 'more');
    // Secondary text takes the main text colour, in either theme.
    await expect.poll(() => colour(lead)).toBe(await primary());
    await expectTheme(page, device);

    await page.reload();
    await openAccessibility(page);
    await expect(contrast).toHaveAttribute('aria-checked', 'true');
    await expect(html(page)).toHaveAttribute('data-contrast', 'more');
    await expect.poll(() => colour(lead)).toBe(await primary());

    // Changing the theme keeps it, both ways.
    const other = device === 'dark' ? 'light' : 'dark';
    await pressChoice(page, other === 'dark' ? 'Dark' : 'Light');
    await expectTheme(page, other);
    await expect(html(page)).toHaveAttribute('data-contrast', 'more');
    await expect.poll(() => colour(lead)).toBe(await primary());
    await contrast.click();
    await expect(html(page)).not.toHaveAttribute('data-contrast', 'more');
    await expect.poll(() => colour(lead)).not.toBe(await primary());
    await page.context().close();
  });
}

test('with Increase contrast on, dark screens still pass the dark check', async ({ browser }, testInfo) => {
  test.setTimeout(240_000);
  for (const width of [1280, 390]) {
    const page = await signedIn(browser, first, 'dark', width);
    await openAccessibility(page);
    await page.getByRole('switch', { name: 'Increase contrast' }).click();
    await expect(html(page)).toHaveAttribute('data-contrast', 'more');
    await checkDark(page, testInfo, 'contrast on, accessibility');
    await page.goto('/');
    await checkDark(page, testInfo, 'contrast on, home');
    await page.goto('/settings/account');
    await checkDark(page, testInfo, 'contrast on, account settings');
    await page.context().close();
  }
});
