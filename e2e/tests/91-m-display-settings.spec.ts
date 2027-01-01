import { test, expect, type Browser, type Locator, type Page } from '@playwright/test';
import { api, loginViaUi, me, registerViaApi, userByEmail, verifiedAccount, type Account, type Verified } from '../support/helpers';
import {
  A11Y_STORAGE_KEY,
  DESKTOP,
  MOBILE,
  a11yAttributes,
  emulateDevice,
  expectInsideViewport,
  expectNoSidewaysScroll,
  expectTapTargets,
  readA11yStorage,
  secondsOf,
  signedInPage,
  watchApiWrites,
} from '../support/q4-account';

// QA-Q4 (spec 91-m): Display, Language & Region in Settings, in real Chrome against the real stack.
//   /settings/display (hub), /settings/display/accessibility, /settings/display/density, /settings/display/language,
//   /settings/display/data-usage. The task text names them /display...; those short paths are not routes, and the
//   not-found page for them is checked in m2.
//
// What the code does (apps/web/src/pages/settings/*, lib/accessibilityPrefs.ts, styles/accessibilityPrefs.css):
//   - Reduce motion and Increase contrast are live. They are kept on THIS DEVICE only (localStorage, one key), applied as
//     data-motion="reduced" and data-contrast="more" on <html> before the first paint, and the device's own setting
//     (prefers-reduced-motion, prefers-contrast) always wins: the switch shows On, is locked, and says so.
//   - Text size, Display density, Image quality, Data saver, Autoplay and every language but English are shown and
//     permanently disabled (no backend, Decision Log #230 resolution 9 and the "visible, disabled, with a note" rule).
//   - There is no API call behind any of these pages, so there is no loading, no error and no "Saving" state to find.
//     m6 proves that no write reaches the API.

const HUB = '/settings/display';
const ACCESS = '/settings/display/accessibility';
const DENSITY = '/settings/display/density';
const LANGUAGE = '/settings/display/language';
const DATA = '/settings/display/data-usage';
const NAVY = 'rgb(40, 46, 101)'; // #282E65

const NOT_FOUND = /We can.t find that page/;

let adult: Verified;
let teen: Verified;
let pendingTeen: Account;

test.beforeAll(async () => {
  adult = await verifiedAccount('m-adult', 30);
  teen = await verifiedAccount('m-teen', 15);
  pendingTeen = await registerViaApi({ age: 15, label: 'm-pend' });
});

async function openAccessibility(page: Page): Promise<{ motion: Locator; contrast: Locator }> {
  await page.goto(ACCESS);
  await expect(page.getByRole('heading', { name: 'Accessibility', level: 2 })).toBeVisible();
  return {
    motion: page.getByRole('switch', { name: 'Reduce motion' }),
    contrast: page.getByRole('switch', { name: 'Increase contrast' }),
  };
}

/** Presses Tab until the locator has focus (the page is long enough that some links come first). */
async function tabTo(page: Page, target: Locator, max = 150): Promise<void> {
  for (let i = 0; i < max; i += 1) {
    await page.keyboard.press('Tab');
    if (await target.evaluate((el) => el === document.activeElement)) return;
  }
  throw new Error('Tab never reached the element');
}

async function freshContext(browser: Browser, viewport: { width: number; height: number } = DESKTOP): Promise<Page> {
  return (await browser.newContext({ viewport })).newPage();
}

// ---------------------------------------------------------------------------------------------------------------------
// Signed out, and the paths that are not routes
// ---------------------------------------------------------------------------------------------------------------------
test.describe('signed out and not found', () => {
  test('m1: signed out, each of the five pages asks the person to log in and the link goes to /login', async ({ browser }) => {
    const cases: Array<[string, string]> = [
      [HUB, 'Log in to manage your display, language, and region settings.'],
      [ACCESS, 'Log in to manage accessibility settings.'],
      [DATA, 'Log in to manage data usage settings.'],
      [DENSITY, 'Log in to manage display settings.'],
      [LANGUAGE, 'Log in to manage your language settings.'],
    ];
    for (const [path, words] of cases) {
      const page = await freshContext(browser);
      await page.goto(path);
      const status = page.locator('.settings-status');
      await expect(status, path).toContainText(words);
      // None of the account's controls is on the page. The one exception is Theme on Accessibility: it is kept on the
      // device and needs no account (Decision Log #1048), so a signed-out visitor gets its three choices and no others.
      await expect(page.getByRole('switch')).toHaveCount(0);
      const theme = page.getByRole('radiogroup', { name: 'Theme' });
      const choices = path === ACCESS ? ['Light', 'Dark', 'System'] : [];
      await expect(page.getByRole('radio'), path).toHaveCount(choices.length);
      await expect(theme, path).toHaveCount(choices.length ? 1 : 0);
      for (const name of choices) await expect(theme.getByRole('radio', { name, exact: true })).toBeEnabled();
      await status.getByRole('link', { name: 'Log in' }).click();
      await expect(page).toHaveURL(/\/login$/);
      await page.context().close();
    }
  });

  test('m2: /display and its four leaves are not routes: the not-found page, signed out and signed in', async ({ browser }) => {
    const paths = ['/display', '/display/accessibility', '/display/data-usage', '/display/density', '/display/language'];
    const out = await freshContext(browser);
    for (const p of paths) {
      await out.goto(p);
      await expect(out.getByRole('heading', { name: NOT_FOUND }), `signed out ${p}`).toBeVisible();
      await expect(out.getByRole('switch')).toHaveCount(0);
    }
    await out.context().close();

    const page = await signedInPage(browser, adult);
    for (const p of [...paths, '/settings/display/unknown', '/settings/display/language/extra']) {
      await page.goto(p);
      await expect(page.getByRole('heading', { name: NOT_FOUND }), `signed in ${p}`).toBeVisible();
    }
    await page.context().close();
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// The hub
// ---------------------------------------------------------------------------------------------------------------------
test.describe('hub', () => {
  test('m3: desktop hub: title, lead, four rows in order, each row opens its leaf, Back returns, rail marks the section', async ({
    browser,
  }) => {
    const page = await signedInPage(browser, adult, { path: HUB });
    await expect(page.getByRole('heading', { name: 'Display, Language & Region', level: 2 })).toBeVisible();
    await expect(page.getByText('Manage how Soccernity content is displayed to you.')).toBeVisible();

    const rows = page.locator('.settings-links .settings-link');
    await expect(rows).toHaveCount(4);
    const expected = [
      ['Accessibility', 'Adjust contrast, motion and text size', ACCESS, 'Accessibility'],
      ['Display', 'Choose how content is laid out on your screen', DENSITY, 'Display'],
      ['Language', 'Set the language Soccernity is shown in', LANGUAGE, 'Language'],
      ['Data Usage', 'Control media autoplay and download quality', DATA, 'Data usage'],
    ] as const;
    for (let i = 0; i < expected.length; i += 1) {
      const [label, desc, href] = expected[i];
      await expect(rows.nth(i).locator('.settings-link__label')).toHaveText(label);
      await expect(rows.nth(i).locator('.settings-link__desc')).toHaveText(desc);
      await expect(rows.nth(i)).toHaveAttribute('href', href);
    }
    // The hub carries no current-value summary: the rows are label and description only.
    await expect(page.locator('.settings-links')).not.toContainText(/Comfortable|English|Standard|Default/);

    // The left rail marks this section, and only this section.
    const rail = page.getByRole('navigation', { name: 'Settings sections' });
    await expect(rail.locator('[aria-current="page"]')).toHaveCount(1);
    await expect(rail.locator('[aria-current="page"]')).toContainText('Display, Language & Region');

    for (const [label, , href, heading] of expected) {
      await page.locator('.settings-links').getByRole('link', { name: new RegExp(`^${label}`) }).click();
      await expect(page).toHaveURL(new RegExp(`${href}$`));
      await expect(page.getByRole('heading', { name: heading, level: 2 })).toBeVisible();
      await expect(rail.locator('[aria-current="page"]')).toContainText('Display, Language & Region');
      await page.goBack();
      await expect(page).toHaveURL(new RegExp(`${HUB}$`));
      await expect(rows).toHaveCount(4);
    }
    await page.context().close();
  });

  test('m4: mobile hub (390px): no rail, a back bar to the menu, rows at least 44px, nothing cut off, menu leads here', async ({
    browser,
  }) => {
    const page = await signedInPage(browser, adult, { viewport: MOBILE, path: HUB });
    await expect(page.getByRole('heading', { name: 'Display, Language & Region', level: 2 })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Settings sections' })).toHaveCount(0);
    const back = page.locator('.settings-backbar');
    await expect(back).toHaveAttribute('href', '/settings/menu');
    await expectTapTargets(back, 44);
    await expectTapTargets(page.locator('.settings-links .settings-link'), 44);
    await expectNoSidewaysScroll(page);
    await expectInsideViewport(page, page.locator('.settings-links .settings-link'));

    await back.click();
    await expect(page).toHaveURL(/\/settings\/menu$/);
    await expect(page.locator('.settings-backbar')).toHaveCount(0);
    await page.locator('.settings-link', { hasText: 'Display, Language & Region' }).click();
    await expect(page).toHaveURL(new RegExp(`${HUB}$`));
    await page.context().close();
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Accessibility: the two live switches
// ---------------------------------------------------------------------------------------------------------------------
test.describe('accessibility', () => {
  test('m5: defaults: both switches Off and enabled, saved-on-this-device notes, nothing stored, no attribute on <html>; Text size is a disabled value row', async ({
    browser,
  }) => {
    const page = await signedInPage(browser, adult);
    const { motion, contrast } = await openAccessibility(page);
    await expect(page.getByText('Adjust how Soccernity looks and moves to suit you.')).toBeVisible();
    for (const sw of [motion, contrast]) {
      await expect(sw).toBeEnabled();
      await expect(sw).toHaveAttribute('aria-checked', 'false');
      await expect(sw).toHaveAccessibleDescription('Saved on this device.');
    }
    await expect(page.getByText('Limit animations and motion effects across the app.')).toBeVisible();
    await expect(page.getByText('Boost the contrast between text and backgrounds.')).toBeVisible();
    expect(await a11yAttributes(page)).toEqual({ motion: null, contrast: null });
    expect(await readA11yStorage(page)).toBeNull();

    const textSize = page.locator('.display-row--value');
    await expect(textSize).toHaveAttribute('aria-disabled', 'true');
    await expect(textSize.locator('.display-row__title')).toHaveText('Text size');
    await expect(textSize).toContainText('Make text larger or smaller.');
    await expect(textSize).toContainText('Default');
    await expect(textSize).toContainText(
      'Not adjustable yet. Text size isn\u2019t available yet. This needs a client-side preference system first.',
    );
    expect(await textSize.evaluate((el) => getComputedStyle(el).cursor)).toBe('not-allowed');
    // Pressing the row does nothing: still on the same page, nothing stored.
    await textSize.click({ force: true });
    await expect(page).toHaveURL(new RegExp(`${ACCESS}$`));
    expect(await readA11yStorage(page)).toBeNull();
    await page.context().close();
  });

  test('m6: Reduce motion: On sets data-motion, stops the real transitions, is stored on the device, and sends nothing to the API; Off undoes it', async ({
    browser,
  }) => {
    const page = await signedInPage(browser, adult);
    const { motion, contrast } = await openAccessibility(page);
    const writes = watchApiWrites(page);
    const knob = motion.locator('.setting-toggle__knob');
    const before = secondsOf(await knob.evaluate((el) => getComputedStyle(el).transitionDuration));
    expect(before, 'the knob moves over time while motion is allowed').toBeGreaterThan(0.05);

    await motion.click();
    await expect(motion).toHaveAttribute('aria-checked', 'true');
    await expect(contrast).toHaveAttribute('aria-checked', 'false');
    expect(await a11yAttributes(page)).toEqual({ motion: 'reduced', contrast: null });
    expect(await readA11yStorage(page)).toEqual({ motion: true, contrast: false });
    const after = secondsOf(await knob.evaluate((el) => getComputedStyle(el).transitionDuration));
    expect(after, 'nothing animates for longer than a frame').toBeLessThanOrEqual(0.001);
    // The blanket rule reaches an unrelated element too (a link in the header).
    const link = page.locator('header a').first();
    expect(secondsOf(await link.evaluate((el) => getComputedStyle(el).transitionDuration))).toBeLessThanOrEqual(0.001);

    await motion.click();
    await expect(motion).toHaveAttribute('aria-checked', 'false');
    expect(await a11yAttributes(page)).toEqual({ motion: null, contrast: null });
    expect(await readA11yStorage(page)).toEqual({ motion: false, contrast: false });
    expect(secondsOf(await knob.evaluate((el) => getComputedStyle(el).transitionDuration))).toBeGreaterThan(0.05);
    expect(writes(), 'switching a device-only setting writes nothing to the API').toEqual([]);
    await page.context().close();
  });

  test('m7: Increase contrast: On sets data-contrast, secondary text becomes full navy (a brand colour), the focus ring grows to 3px; Off undoes it', async ({
    browser,
  }) => {
    const page = await signedInPage(browser, adult);
    const { motion, contrast } = await openAccessibility(page);
    const desc = page.locator('.display-row__desc').first();
    const colourBefore = await desc.evaluate((el) => getComputedStyle(el).color);
    expect(colourBefore).not.toBe(NAVY);

    await contrast.click();
    await expect(contrast).toHaveAttribute('aria-checked', 'true');
    await expect(motion).toHaveAttribute('aria-checked', 'false');
    expect(await a11yAttributes(page)).toEqual({ motion: null, contrast: 'more' });
    expect(await readA11yStorage(page)).toEqual({ motion: false, contrast: true });
    // The new text colour is exactly the brand navy: no new colour was introduced.
    expect(await desc.evaluate((el) => getComputedStyle(el).color)).toBe(NAVY);

    // The ring: 2px normally, 3px with more contrast (keyboard focus).
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(contrast).toBeFocused();
    expect(await contrast.evaluate((el) => getComputedStyle(el).outlineWidth)).toBe('3px');

    await contrast.press('Space');
    await expect(contrast).toHaveAttribute('aria-checked', 'false');
    expect(await a11yAttributes(page)).toEqual({ motion: null, contrast: null });
    expect(await desc.evaluate((el) => getComputedStyle(el).color)).toBe(colourBefore);
    expect(await contrast.evaluate((el) => getComputedStyle(el).outlineWidth)).toBe('2px');
    await page.context().close();
  });

  test('m8: the choice survives a reload and is applied before the page is drawn, but belongs to the device, not the account', async ({
    browser,
  }) => {
    const page = await signedInPage(browser, adult);
    const { motion, contrast } = await openAccessibility(page);
    await motion.click();
    await contrast.click();
    await page.reload();
    await expect(motion).toHaveAttribute('aria-checked', 'true');
    await expect(contrast).toHaveAttribute('aria-checked', 'true');
    expect(await a11yAttributes(page)).toEqual({ motion: 'reduced', contrast: 'more' });
    // Another page of the app keeps it too.
    await page.goto('/settings/display');
    expect(await a11yAttributes(page)).toEqual({ motion: 'reduced', contrast: 'more' });

    // The same account signing in on a second device (a fresh browser context): everything is Off again.
    const second = await signedInPage(browser, adult);
    const s = await openAccessibility(second);
    await expect(s.motion).toHaveAttribute('aria-checked', 'false');
    await expect(s.contrast).toHaveAttribute('aria-checked', 'false');
    expect(await a11yAttributes(second)).toEqual({ motion: null, contrast: null });
    // The account itself holds no such setting.
    const settings = await api('GET', '/users/me/settings', { token: (await me(adult)).token });
    expect(settings.status).toBe(200);
    expect(Object.keys(settings.body).join(' ')).not.toMatch(/motion|contrast/i);
    await second.context().close();
    await page.context().close();
  });

  test('m9: set before the first paint: the attribute is on <html> before the app draws anything', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: DESKTOP });
    const page = await ctx.newPage();
    await loginViaUi(page, adult.email);
    await expect(page).not.toHaveURL(/\/login/);
    await page.evaluate((key) => window.localStorage.setItem(key, JSON.stringify({ motion: true, contrast: true })), A11Y_STORAGE_KEY);
    await page.addInitScript(() => {
      const seen: { attr: number | null; draw: number | null } = { attr: null, draw: null };
      (window as unknown as { __seen: typeof seen }).__seen = seen;
      new MutationObserver(() => {
        const html = document.documentElement;
        if (seen.attr === null && html.hasAttribute('data-motion') && html.hasAttribute('data-contrast')) seen.attr = performance.now();
        const root = document.getElementById('root');
        // index.html already holds a boot loader (.sn-boot) inside #root: the app has drawn once anything else is there.
        if (seen.draw === null && root && Array.from(root.children).some((c) => !c.classList.contains('sn-boot'))) seen.draw = performance.now();
      }).observe(document, { attributes: true, childList: true, subtree: true });
    });
    await page.goto(ACCESS);
    await expect(page.getByRole('heading', { name: 'Accessibility', level: 2 })).toBeVisible();
    const seen = await page.evaluate(() => (window as unknown as { __seen: { attr: number | null; draw: number | null } }).__seen);
    expect(seen.attr, 'the attribute was set').not.toBeNull();
    expect(seen.draw, 'the app drew').not.toBeNull();
    expect(seen.attr!).toBeLessThanOrEqual(seen.draw!);
    await ctx.close();
  });

  test('m10: a second open tab follows the first at once (the storage event)', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: DESKTOP });
    const a = await ctx.newPage();
    await loginViaUi(a, adult.email);
    await expect(a).not.toHaveURL(/\/login/);
    const first = await openAccessibility(a);
    const b = await ctx.newPage();
    const second = await openAccessibility(b);
    await first.motion.click();
    await expect(second.motion).toHaveAttribute('aria-checked', 'true');
    expect(await a11yAttributes(b)).toEqual({ motion: 'reduced', contrast: null });
    await first.motion.click();
    await expect(second.motion).toHaveAttribute('aria-checked', 'false');
    expect(await a11yAttributes(b)).toEqual({ motion: null, contrast: null });
    await ctx.close();
  });

  test('m11: the device wins: when the device asks, the switch shows On, is locked and says so; when it stops asking the page follows', async ({
    browser,
  }) => {
    const page = await signedInPage(browser, adult);
    const { motion, contrast } = await openAccessibility(page);
    await emulateDevice(page, { motion: true, contrast: true });
    await expect(motion).toHaveAttribute('aria-checked', 'true');
    await expect(motion).toBeDisabled();
    await expect(motion).toHaveAccessibleDescription('Your device already asks for reduced motion, so this stays on.');
    await expect(contrast).toHaveAttribute('aria-checked', 'true');
    await expect(contrast).toBeDisabled();
    await expect(contrast).toHaveAccessibleDescription('Your device already asks for more contrast, so this stays on.');
    expect(await a11yAttributes(page)).toEqual({ motion: 'reduced', contrast: 'more' });
    // Nothing was saved by the device's own setting.
    expect(await readA11yStorage(page)).toBeNull();
    // A locked switch cannot be turned off.
    await motion.click({ force: true });
    await expect(motion).toHaveAttribute('aria-checked', 'true');

    await emulateDevice(page, {});
    await expect(motion).toBeEnabled();
    await expect(motion).toHaveAttribute('aria-checked', 'false');
    await expect(contrast).toHaveAttribute('aria-checked', 'false');
    expect(await a11yAttributes(page)).toEqual({ motion: null, contrast: null });

    // A person's own On stays On after the device stops asking (a switch can add to the device, never remove it).
    await motion.click();
    await emulateDevice(page, { motion: true });
    await expect(motion).toHaveAttribute('aria-checked', 'true');
    await expect(motion).toBeDisabled();
    await emulateDevice(page, {});
    await expect(motion).toBeEnabled();
    await expect(motion).toHaveAttribute('aria-checked', 'true');
    expect(await readA11yStorage(page)).toEqual({ motion: true, contrast: false });
    await page.context().close();
  });

  test('m12: keyboard: Tab reaches each switch in order, Space and Enter turn it, the state is announced as a switch, focus stays', async ({
    browser,
  }) => {
    const page = await signedInPage(browser, adult);
    const { motion, contrast } = await openAccessibility(page);
    await expect(motion).toHaveAttribute('role', 'switch');
    await tabTo(page, motion);
    await expect(motion).toBeFocused();
    expect(await motion.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('solid');
    await page.keyboard.press('Space');
    await expect(motion).toHaveAttribute('aria-checked', 'true');
    await expect(motion).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(motion).toHaveAttribute('aria-checked', 'false');
    await expect(motion).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(contrast).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(contrast).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('Space');
    await expect(contrast).toHaveAttribute('aria-checked', 'false');
    // The row that cannot be changed is not a stop on the way.
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.closest('.display-row--value') ?? null)).toBeNull();
    await page.context().close();
  });

  test('m13: the 44px target: a press just above the 24px switch still turns it, one well outside does not', async ({ browser }) => {
    const page = await signedInPage(browser, adult);
    const { motion } = await openAccessibility(page);
    // The page area slides up into place when it arrives (usePageArrival, the .sn-page-arrive class). Measure only once
    // it has stopped: a box read during the slide sits a few pixels low, which puts the lower press outside the hit area.
    await expect(page.locator('.sn-page-arrive')).toHaveCount(0);
    const box = (await motion.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(43.5);
    expect(box.height).toBeGreaterThanOrEqual(23.5);
    const cx = box.x + box.width / 2;
    // The hit area reaches 10px above and 10px below the 24px track (SettingToggle.css), so 8px is inside it.
    await page.mouse.click(cx, box.y - 8); // inside the 44px hit area, outside the 24px track
    await expect(motion).toHaveAttribute('aria-checked', 'true');
    await page.mouse.click(cx, box.y + box.height + 8);
    await expect(motion).toHaveAttribute('aria-checked', 'false');
    await page.mouse.click(cx, box.y - 20); // outside the hit area: nothing
    await expect(motion).toHaveAttribute('aria-checked', 'false');
    await page.context().close();
  });

  test('m14: stored values that are damaged or blocked: damaged text reads as Off and heals on the next press; blocked storage keeps the choice for the visit only', async ({
    browser,
  }) => {
    const ctx = await browser.newContext({ viewport: DESKTOP });
    const page = await ctx.newPage();
    await loginViaUi(page, adult.email);
    await expect(page).not.toHaveURL(/\/login/);
    await page.goto(HUB);
    for (const bad of ['{not json', '"yes"', JSON.stringify({ motion: 'true', contrast: 1 })]) {
      await page.evaluate(([k, v]) => window.localStorage.setItem(k, v), [A11Y_STORAGE_KEY, bad]);
      const { motion, contrast } = await openAccessibility(page);
      await expect(motion, bad).toHaveAttribute('aria-checked', 'false');
      await expect(contrast, bad).toHaveAttribute('aria-checked', 'false');
      expect(await a11yAttributes(page)).toEqual({ motion: null, contrast: null });
    }
    const { motion } = await openAccessibility(page);
    await motion.click();
    expect(await readA11yStorage(page)).toEqual({ motion: true, contrast: false });
    await ctx.close();

    // Storage that refuses to save.
    const blockedCtx = await browser.newContext({ viewport: DESKTOP });
    const blocked = await blockedCtx.newPage();
    await loginViaUi(blocked, adult.email);
    await expect(blocked).not.toHaveURL(/\/login/);
    await blocked.addInitScript((key) => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k: string, v: string) {
        if (k === key) throw new DOMException('blocked', 'QuotaExceededError');
        return original.call(this, k, v);
      };
    }, A11Y_STORAGE_KEY);
    const b = await openAccessibility(blocked);
    await b.motion.click();
    await expect(b.motion).toHaveAttribute('aria-checked', 'true');
    expect(await a11yAttributes(blocked)).toEqual({ motion: 'reduced', contrast: null });
    await blocked.reload();
    await expect(b.motion).toHaveAttribute('aria-checked', 'false');
    await blockedCtx.close();
  });

  test('m15: mobile (390px): the Accessibility page fits, rows are 56px or more, back bar goes to the menu, a switch works by touch', async ({
    browser,
  }) => {
    const ctx = await browser.newContext({ viewport: MOBILE, hasTouch: true });
    const page = await ctx.newPage();
    await loginViaUi(page, adult.email);
    await expect(page).not.toHaveURL(/\/login/);
    const { motion } = await openAccessibility(page);
    await expect(page.locator('.settings-backbar')).toHaveAttribute('href', '/settings/menu');
    await expectNoSidewaysScroll(page);
    await expectInsideViewport(page, page.locator('.display-row'));
    await expectTapTargets(page.locator('.display-row'), 56);
    await expectTapTargets(page.locator('.settings-backbar'), 44);
    await motion.tap();
    await expect(motion).toHaveAttribute('aria-checked', 'true');
    expect(await a11yAttributes(page)).toEqual({ motion: 'reduced', contrast: null });
    await page.locator('.settings-backbar').click();
    await expect(page).toHaveURL(/\/settings\/menu$/);
    await ctx.close();
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// The leaves that cannot be changed yet
// ---------------------------------------------------------------------------------------------------------------------
test.describe('leaves with nothing behind them', () => {
  test('m16: Data usage: three rows, every control disabled, Autoplay shows On with its check, Image quality Standard, nothing reachable by Tab, no write', async ({
    browser,
  }) => {
    const page = await signedInPage(browser, adult, { path: DATA });
    const writes = watchApiWrites(page);
    // The page title is "Data usage" while the hub row reads "Data Usage": each keeps its own text.
    await expect(page.getByRole('heading', { name: 'Data usage', level: 2 })).toBeVisible();
    await expect(page.getByText('Control how much data Soccernity uses on your connection.')).toBeVisible();

    const saver = page.getByRole('switch', { name: 'Data saver' });
    const autoplay = page.getByRole('switch', { name: 'Autoplay videos' });
    await expect(saver).toBeDisabled();
    await expect(saver).toHaveAttribute('aria-checked', 'false');
    await expect(saver).toHaveAccessibleDescription('Not adjustable yet. Data saver isn\u2019t available yet.');
    await expect(page.getByText('Reduce data use across the app.')).toBeVisible();
    await expect(autoplay).toBeDisabled();
    await expect(autoplay).toHaveAttribute('aria-checked', 'true');
    await expect(autoplay).toHaveAccessibleDescription(
      'Not adjustable yet. Autoplay preferences aren\u2019t available yet. This needs a client-side preference system first.',
    );
    await expect(page.getByText('Play videos automatically in your feed.')).toBeVisible();
    const quality = page.locator('.display-row--value');
    await expect(quality).toHaveAttribute('aria-disabled', 'true');
    await expect(quality).toContainText('Image quality');
    await expect(quality).toContainText('Standard');
    await expect(quality).toContainText('Not adjustable yet. Image quality isn\u2019t available yet.');

    // Pressing does nothing; the on-state is not flipped.
    await saver.click({ force: true });
    await autoplay.click({ force: true });
    await quality.click({ force: true });
    await expect(saver).toHaveAttribute('aria-checked', 'false');
    await expect(autoplay).toHaveAttribute('aria-checked', 'true');
    await expect(page).toHaveURL(new RegExp(`${DATA}$`));
    // Keyboard: no stop lands on a disabled switch.
    for (let i = 0; i < 25; i += 1) {
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => document.activeElement?.getAttribute('role') ?? '')).not.toBe('switch');
    }
    expect(await a11yAttributes(page)).toEqual({ motion: null, contrast: null });
    expect(writes()).toEqual([]);
    await page.context().close();
  });

  test('m17: Display (density): one disabled row "Comfortable", the callout link goes to Accessibility with a 44px target', async ({
    browser,
  }) => {
    const page = await signedInPage(browser, adult, { path: DENSITY });
    await expect(page.getByRole('heading', { name: 'Display', level: 2, exact: true })).toBeVisible();
    await expect(page.getByText('Choose how Soccernity content is sized and spaced on your screen.')).toBeVisible();
    const row = page.locator('.display-row--value');
    await expect(row).toHaveCount(1);
    await expect(row).toHaveAttribute('aria-disabled', 'true');
    await expect(row).toContainText('Display density');
    await expect(row).toContainText('Fit more or less content on each screen.');
    await expect(row).toContainText('Comfortable');
    await expect(row).toContainText(
      'Not adjustable yet. Display density isn\u2019t available yet. This needs a client-side preference system first.',
    );
    await row.click({ force: true });
    await expect(page).toHaveURL(new RegExp(`${DENSITY}$`));
    // No light or dark switch is offered here (the app is light only).
    await expect(page.getByRole('switch')).toHaveCount(0);
    await expect(page.getByRole('radio')).toHaveCount(0);

    const callout = page.locator('.display-callout');
    await expect(callout).toHaveText('Text size lives under Accessibility.');
    const link = callout.getByRole('link', { name: 'Accessibility' });
    await expect(link).toHaveAttribute('href', ACCESS);
    const box = (await link.boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2 - 16); // inside the 44px target, above the text
    await expect(page).toHaveURL(new RegExp(`${ACCESS}$`));
    await expect(page.getByRole('heading', { name: 'Accessibility', level: 2 })).toBeVisible();
    await page.context().close();
  });

  test('m18: Language: English (UK) is the one selected radio, all four are disabled, the note says only English exists, nothing changes on press or arrow keys', async ({
    browser,
  }) => {
    const page = await signedInPage(browser, adult, { path: LANGUAGE });
    const writes = watchApiWrites(page);
    await expect(page.getByRole('heading', { name: 'Language', level: 2 })).toBeVisible();
    await expect(page.getByText('Choose the language you\u2019d like to use Soccernity in.')).toBeVisible();
    const group = page.getByRole('radiogroup', { name: 'Language' });
    const radios = group.getByRole('radio');
    await expect(radios).toHaveCount(4);
    const names = ['English (UK)', 'French', 'Portuguese', 'Yoruba'];
    for (let i = 0; i < names.length; i += 1) {
      const r = radios.nth(i);
      await expect(r).toHaveAccessibleName(names[i]);
      await expect(r).toBeDisabled();
      await expect(r).toHaveAttribute('aria-checked', i === 0 ? 'true' : 'false');
    }
    await expect(page.locator('.display-callout')).toHaveText(
      'Only English is available today. The other languages are shown for reference; translations aren\u2019t available yet.',
    );
    const langBefore = await page.evaluate(() => document.documentElement.lang);
    await radios.nth(1).click({ force: true });
    await radios.nth(3).click({ force: true });
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowRight');
    await expect(radios.nth(0)).toHaveAttribute('aria-checked', 'true');
    await expect(radios.nth(1)).toHaveAttribute('aria-checked', 'false');
    expect(await page.evaluate(() => document.documentElement.lang)).toBe(langBefore);
    expect(writes()).toEqual([]);
    // The page text is still English after the attempts.
    await expect(page.getByRole('heading', { name: 'Language', level: 2 })).toBeVisible();
    for (let i = 0; i < 20; i += 1) {
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => document.activeElement?.getAttribute('role') ?? '')).not.toBe('radio');
    }
    await page.context().close();
  });

  test('m19: mobile (390px): Data usage, Display and Language fit the screen, rows 56px or more, nothing cut off, back bar works', async ({
    browser,
  }) => {
    const page = await signedInPage(browser, adult, { viewport: MOBILE });
    for (const [path, rows] of [
      [DATA, '.display-row'],
      [DENSITY, '.display-row'],
      [LANGUAGE, '.display-radio'],
    ] as const) {
      await page.goto(path);
      await expect(page.locator(rows).first()).toBeVisible();
      await expectNoSidewaysScroll(page);
      await expectInsideViewport(page, page.locator(rows));
      await expectTapTargets(page.locator(rows), 56);
      await expectTapTargets(page.locator('.settings-backbar'), 44);
    }
    await page.locator('.settings-backbar').click();
    await expect(page).toHaveURL(/\/settings\/menu$/);
    await page.context().close();
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Who can reach them
// ---------------------------------------------------------------------------------------------------------------------
test.describe('roles', () => {
  test('m20: an under-18 with confirmed consent sees the same five pages and the same live switches', async ({ browser }) => {
    const page = await signedInPage(browser, teen);
    for (const p of [HUB, DATA, DENSITY, LANGUAGE]) {
      await page.goto(p);
      await expect(page.locator('.settings-page')).toBeVisible();
      await expect(page.locator('.settings-status')).toHaveCount(0);
    }
    const { motion, contrast } = await openAccessibility(page);
    await motion.click();
    await contrast.click();
    expect(await a11yAttributes(page)).toEqual({ motion: 'reduced', contrast: 'more' });
    expect(await readA11yStorage(page)).toEqual({ motion: true, contrast: true });
    await page.context().close();
  });

  test('m21: a restricted-pending under-18 (guardian has not answered) can open the pages and use the switches too', async ({
    browser,
  }) => {
    const ctx = await browser.newContext({ viewport: DESKTOP });
    const page = await ctx.newPage();
    await loginViaUi(page, pendingTeen.email);
    await expect(page).toHaveURL(/\/guardian-consent/);
    expect((await userByEmail(pendingTeen.email)).guardian.consentStatus).toBe('pending');
    for (const p of [HUB, DATA, DENSITY, LANGUAGE]) {
      await page.goto(p);
      await expect(page.locator('.settings-page')).toBeVisible();
    }
    const { motion } = await openAccessibility(page);
    await motion.click();
    await expect(motion).toHaveAttribute('aria-checked', 'true');
    expect(await a11yAttributes(page)).toEqual({ motion: 'reduced', contrast: null });
    await ctx.close();
  });
});
