import { test, expect, type Page } from '@playwright/test';
import { verifiedAccount, ownHeading } from '../support/helpers';
import {
  DESKTOP,
  MOBILE,
  expectInsideViewport,
  expectNoSidewaysScroll,
  expectTapTargets,
  signInWithAuthenticator,
  signedInPage,
  steerApi,
  twoFactorAccount,
  waitingMinorAccount,
} from '../support/q4-account';
import { URLS } from '../support/stack';

// QA-Q4, area g: the Security & Account Settings page (/settings/security) and how it links on to the two-factor page.
//
// The task named the page "/security"; the real route is /settings/security (router.tsx: settings > security). The bare
// path /security is not a route, so it must show the 404 page (g9).
//
// What the code says the page is (SecurityOverviewPage.tsx): a static page with ONE row, "Two-factor authentication" with the
// line "Add a second step when you log in", that links to /settings/security/two-factor. It makes no API call of its own, so it
// has no loading and no error state; it shows the signed-out line when there is no session. The two-factor page behind the row
// has loading, error ("Try again") and on/off states and is covered in depth by spec 23: g8 only checks the states the hub's link
// reaches.

const HUB = '/settings/security';
const LEAF = '/settings/security/two-factor';

const heading = (page: Page) => page.getByRole('heading', { name: 'Security & Account Settings', level: 2 });
const row = (page: Page) => page.getByRole('link', { name: /Two-factor authentication/ });

test.describe('g: Security & Account Settings', () => {
  test('g1: signed out, the page says to log in and links to the log-in page (desktop)', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: DESKTOP });
    const page = await ctx.newPage();
    await page.goto(HUB);
    const status = page.getByRole('status').filter({ hasText: 'Log in to manage your account security.' });
    await expect(status).toBeVisible();
    await expect(heading(page)).toHaveCount(0);
    await expect(row(page)).toHaveCount(0);
    await status.getByRole('link', { name: 'Log in' }).click();
    await expect(page).toHaveURL(/\/login$/);
    await ctx.close();
  });

  test('g2: signed out on mobile: the same line, the back bar, no sideways scroll', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: MOBILE });
    const page = await ctx.newPage();
    await page.goto(HUB);
    await expect(page.getByRole('status').filter({ hasText: 'Log in to manage your account security.' })).toBeVisible();
    // Mobile has no rail; the section pages get a back bar to the Settings menu.
    await expect(page.locator('.settings-rail')).toHaveCount(0);
    await expect(page.locator('.settings-backbar')).toBeVisible();
    await expectNoSidewaysScroll(page);
    await ctx.close();
  });

  test('g3: an adult without two-factor sees the heading, the lead and exactly one row (desktop)', async ({ browser }) => {
    const who = await verifiedAccount('g3', 30);
    const page = await signedInPage(browser, who, { path: HUB });

    await expect(ownHeading(page, { name: 'Settings', level: 1 })).toBeVisible();
    await expect(heading(page)).toBeVisible();
    await expect(page.locator('.settings-page__lead')).toHaveText(
      'Manage your account’s security and keep track of your account’s usage.',
    );

    // One row, with its label and its line. No sessions, sign-out-everywhere, login-activity or change-password row exists on this page.
    const links = page.locator('.security-overview .settings-links a');
    await expect(links).toHaveCount(1);
    await expect(links.first().locator('.settings-link__label')).toHaveText('Two-factor authentication');
    await expect(links.first().locator('.settings-link__desc')).toHaveText('Add a second step when you log in');
    await expect(page.locator('.security-overview')).not.toContainText(/sign out everywhere|active sessions|login activity|change password/i);
    // The hub does not show whether two-factor is on or off: that is on the page behind the row.
    await expect(page.locator('.security-overview')).not.toContainText(/\b(on|off)\b\./i);

    // The rail marks Security & Account Settings as the current section; the other four sections are listed too.
    const rail = page.getByRole('navigation', { name: 'Settings sections' });
    await expect(rail.getByRole('link')).toHaveCount(5);
    await expect(rail.getByRole('link', { name: /Security & Account Settings/ })).toHaveAttribute('aria-current', 'page');
    await expect(rail.getByRole('link', { name: /^Account/ })).not.toHaveAttribute('aria-current', 'page');

    await expectNoSidewaysScroll(page);
    await page.context().close();
  });

  test('g4: the row opens the two-factor page for an account with two-factor off; Back returns to the hub', async ({ browser }) => {
    const who = await verifiedAccount('g4', 30);
    const page = await signedInPage(browser, who, { path: HUB });
    await row(page).click();
    await expect(page).toHaveURL(new RegExp(`${LEAF}$`));
    await expect(page.getByText('Authenticator app', { exact: true })).toBeVisible();
    await expect(page.getByRole('img', { name: 'Authenticator app: off' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Turn on' })).toBeVisible();
    // The rail still shows Security as the current section on the leaf.
    await expect(
      page.getByRole('navigation', { name: 'Settings sections' }).getByRole('link', { name: /Security & Account Settings/ }),
    ).toHaveAttribute('aria-current', 'page');
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`${HUB}$`));
    await expect(heading(page)).toBeVisible();
    await page.context().close();
  });

  test('g5: an account with two-factor on: the hub row is the same, the page behind it shows on and the backup codes left', async ({ browser }) => {
    const who = await twoFactorAccount('g5', 30);
    const ctx = await browser.newContext({ viewport: DESKTOP });
    const page = await ctx.newPage();
    await signInWithAuthenticator(page, who);
    await page.goto(HUB);
    await expect(heading(page)).toBeVisible();
    await expect(page.locator('.security-overview .settings-links a')).toHaveCount(1);
    await expect(row(page).locator('.settings-link__desc')).toHaveText('Add a second step when you log in');
    await row(page).click();
    await expect(page).toHaveURL(new RegExp(`${LEAF}$`));
    await expect(page.getByRole('img', { name: 'Authenticator app: on' })).toBeVisible();
    await expect(page.getByText('10 backup codes left.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Turn off' })).toBeVisible();
    await ctx.close();
  });

  test('g6: an under-18 confirmed and a restricted-pending minor can both open the page and the row', async ({ browser }) => {
    const confirmed = await verifiedAccount('g6c', 15);
    const pending = await waitingMinorAccount('g6p', 15);
    for (const who of [confirmed, pending]) {
      const page = await signedInPage(browser, who, { path: HUB });
      await expect(heading(page)).toBeVisible();
      await expect(page.locator('.security-overview .settings-links a')).toHaveCount(1);
      await row(page).click();
      await expect(page).toHaveURL(new RegExp(`${LEAF}$`));
      // The status loads for a minor too (the two-factor routes are an authentication setting, open to a restricted-pending minor).
      await expect(page.getByRole('img', { name: 'Authenticator app: off' })).toBeVisible();
      await page.context().close();
    }
  });

  test('g7: mobile 390px: back bar to the Settings menu, a full-width row at least 44px high, nothing cut off', async ({ browser }) => {
    const who = await verifiedAccount('g7', 30);
    const page = await signedInPage(browser, who, { viewport: MOBILE, path: HUB });
    await expect(heading(page)).toBeVisible();
    await expect(page.locator('.settings-rail')).toHaveCount(0);
    await expectNoSidewaysScroll(page);
    await expectInsideViewport(page, page.locator('.security-overview .settings-link'));
    await expectInsideViewport(page, page.locator('.settings-page__lead'));
    await expectTapTargets(page.locator('.security-overview .settings-link'), 44);
    await expectTapTargets(page.locator('.settings-backbar'), 44);

    // The row works on mobile and the leaf has the back bar too.
    await row(page).click();
    await expect(page).toHaveURL(new RegExp(`${LEAF}$`));
    await expectNoSidewaysScroll(page);

    // The back bar goes to the Settings menu, which lists the five sections with their one-line descriptions.
    await page.locator('.settings-backbar').click();
    await expect(page).toHaveURL(/\/settings\/menu$/);
    await expect(page.locator('.settings-links a')).toHaveCount(5);
    const security = page.getByRole('link', { name: /Security & Account Settings/ });
    await expect(security.locator('.settings-link__desc')).toHaveText('Two-factor authentication and account security');
    await expectNoSidewaysScroll(page);
    await security.click();
    await expect(page).toHaveURL(new RegExp(`${HUB}$`));
    await expect(heading(page)).toBeVisible();
    await page.context().close();
  });

  test('g8: keyboard: Tab reaches the row, Enter opens it; and the two-factor page it opens has a Try again state and a loading state', async ({ browser }) => {
    const who = await verifiedAccount('g8', 30);
    const page = await signedInPage(browser, who, { path: HUB });
    await expect(heading(page)).toBeVisible();

    // Tab from the top of the page until the row has focus (the header comes first), at most 60 presses.
    await page.locator('body').click({ position: { x: 2, y: 2 } });
    let reached = false;
    for (let i = 0; i < 60 && !reached; i += 1) {
      await page.keyboard.press('Tab');
      reached = await row(page).evaluate((el) => el === document.activeElement);
    }
    expect(reached, 'the row never received keyboard focus').toBe(true);
    // A visible focus indicator: an outline or a box shadow.
    const indicator = await row(page).evaluate((el) => {
      const s = getComputedStyle(el);
      return { outline: s.outlineStyle, width: s.outlineWidth, shadow: s.boxShadow };
    });
    expect(indicator.outline !== 'none' && indicator.width !== '0px' ? true : indicator.shadow !== 'none').toBe(true);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`${LEAF}$`));
    await expect(page.getByRole('img', { name: 'Authenticator app: off' })).toBeVisible();

    // Loading, then error with Try again, then success, on the page the row opens (the status read is held, failed, then let through).
    const steer = await steerApi(page, `${URLS.api}/auth/two-factor/status`, 'slow', 2500);
    await page.reload();
    await expect(page.getByText('Loading your two-factor settings…')).toBeVisible();
    await expect(page.getByRole('img', { name: 'Authenticator app: off' })).toBeVisible();
    steer.set('fail');
    await page.reload();
    await expect(page.getByRole('alert')).toHaveText('Couldn’t load your two-factor settings.');
    const retry = page.getByRole('button', { name: 'Try again' });
    await expect(retry).toBeVisible();
    // Keyboard: the button takes focus and Enter retries; while the server still fails the message stays.
    await retry.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alert')).toHaveText('Couldn’t load your two-factor settings.');
    steer.set('pass');
    await retry.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('img', { name: 'Authenticator app: off' })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await page.context().close();
  });

  test('g9: the bare path /security and an unknown path under Security show the 404 page, signed in and signed out', async ({ browser }) => {
    const out = await browser.newContext({ viewport: DESKTOP });
    const outPage = await out.newPage();
    for (const p of ['/security', '/settings/security/nope']) {
      await outPage.goto(p);
      await expect(outPage.getByRole('heading', { name: /We can.t find that page/ })).toBeVisible();
      await expect(outPage.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/');
    }
    await out.close();

    const who = await verifiedAccount('g9', 30);
    const page = await signedInPage(browser, who, { path: '/security' });
    await expect(page.getByRole('heading', { name: /We can.t find that page/ })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/community');
    await page.context().close();
  });

  test('g10: on desktop /settings/menu goes to the Settings landing (the menu is a mobile screen)', async ({ browser }) => {
    const who = await verifiedAccount('g10', 30);
    const page = await signedInPage(browser, who, { path: '/settings/menu' });
    await expect(page).toHaveURL(/\/settings$/);
    await expect(page.getByRole('navigation', { name: 'Settings sections' })).toBeVisible();
    await page.context().close();
  });
});
