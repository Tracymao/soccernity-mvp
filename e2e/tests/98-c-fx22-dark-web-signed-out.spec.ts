import { expect, test, type Page } from '@playwright/test';
import { checkBothWidths, darkWebContext } from '../support/dark';
import { SIGNED_OUT_ROUTES as ROUTES, visit } from '../support/dark-routes';
import { webWorld, type WebWorld } from '../support/dark-world';
import { URLS } from '../support/stack';

// Pre-launch FX22: every web route, signed out, on a device set to dark, at 1280px and 390px. support/dark.ts says what
// is checked on each screen. A route that needs an account is opened too: what it shows a signed-out visitor is checked.

let world: WebWorld;

test.beforeAll(async () => {
  test.setTimeout(420_000);
  world = await webWorld();
});

for (const route of ROUTES) {
  test(`signed out, dark: ${route.name}`, async ({ browser }, testInfo) => {
    const context = await darkWebContext(browser, 1280);
    const page: Page = await context.newPage();
    await checkBothWidths(page, testInfo, `signed out ${route.name}`, { open: () => visit(page, route, world) });
    await context.close();
  });
}

// ---- Terms and Privacy (Decision Log #1054, #1057) ----------------------------------------------------------------

/** Text meant for the team, none of which the public pages show. */
const INTERNAL = [/\[v0\./, /\*\*/, /<!--/, /Decision Log/, /Build Plan/, /Log Book/, /DPIA/, /Part C/, /founder/i, /#\d{2,4}\b/, /\bB-\d{2,4}\b/, /not yet built/i];

for (const path of ['/terms', '/privacy']) {
  test(`${path}: no internal change note or stray ** is shown; [PROPOSAL] and [OPEN] stay`, async ({ browser }) => {
    const context = await darkWebContext(browser, 1280);
    const page = await context.newPage();
    await page.goto(path);
    const legal = page.locator('.legal-page');
    await expect(legal.getByRole('note')).toContainText('Draft, not approved.');
    const text = await legal.innerText();
    for (const pattern of INTERNAL) expect.soft(text, `${path} shows ${pattern}`).not.toMatch(pattern);
    // "counsel" appears only in the draft warning.
    const warning = await legal.getByRole('note').innerText();
    expect.soft(text.replace(warning, ''), `${path}: "counsel" outside the warning`).not.toMatch(/counsel/i);
    expect.soft(text, `${path}: [PROPOSAL] markers`).toContain('[PROPOSAL]');
    expect.soft(text, `${path}: [OPEN] markers`).toContain('[OPEN');
    await context.close();
  });

  test(`${path}: the draft warning scrolls away on a phone and stays at the top on larger screens, solid in both themes`, async ({
    browser,
  }) => {
    for (const scheme of ['dark', 'light'] as const) {
      const context = await browser.newContext({ baseURL: URLS.web, colorScheme: scheme });
      const page = await context.newPage();
      for (const [width, height, stays] of [[390, 844, false], [844, 390, false], [768, 1024, true], [1440, 900, true]] as const) {
        await page.setViewportSize({ width, height });
        await page.goto(path);
        const banner = page.locator('.legal-banner');
        await expect(banner).toBeVisible();
        await page.mouse.wheel(0, 3000);
        await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(1500);
        const box = (await banner.boundingBox())!;
        if (stays) expect.soft(box.y + box.height, `${scheme} ${width}x${height}: still on screen`).toBeGreaterThan(0);
        else expect.soft(box.y + box.height, `${scheme} ${width}x${height}: scrolled away`).toBeLessThanOrEqual(0);
        // Laid on the page colour, so the text behind a stuck warning does not show through.
        await expect.soft(banner).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      }
      await context.close();
    }
  });
}
