import { test, expect, type Page } from '@playwright/test';
import { DESKTOP, MOBILE, adult, expectNoSidewaysScroll, expectTapTargets, pendingMinor, shot, signIn } from '../support/q5-community';
import { ownHeading } from '../support/helpers';

// Q5 (92-c): the mobile menus and the two "coming soon" pages, in real Chrome against the real stack.
//   - /settings/menu is the mobile Settings hub. The literal address /menu is not a route in the web app (it is the
//     404 page); the mobile "menu" the person opens is the Navigation drawer, covered here too (keyboard included).
//   - /academy and /scouting show "coming soon" and nothing more is built, by decision (Decision Log #284, #285).
// Roles: signed out, adult, restricted-pending minor. Settings has no per-role sections (the five rows are the same for
// everyone who can open the page), so the role matrix here is "same rows, and each section asks a signed-out visitor to log in".

const SECTIONS: Array<{ label: string; description: string; to: RegExp; prompt?: string }> = [
  { label: 'Account', description: 'Account information, password, and account status', to: /\/settings\/account$/, prompt: 'Log in to manage your account.' },
  { label: 'Security & Account Settings', description: 'Two-factor authentication and account security', to: /\/settings\/security$/ },
  { label: 'Privacy', description: 'Who can see your profile and posts, and how your data is used', to: /\/settings\/privacy$/ },
  { label: 'Notification Preferences', description: 'Choose which notifications you get, and how you get them', to: /\/settings\/notifications$/ },
  { label: 'Display, Language & Region', description: 'Accessibility, display, language, and data usage', to: /\/settings\/display$/ },
];

/** Escapes every regular-expression character, backslash included. */
function escapeRe(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function expectFiveRows(page: Page): Promise<void> {
  const hub = page.locator('.settings-links');
  await expect(hub.getByRole('link')).toHaveCount(SECTIONS.length);
  for (const s of SECTIONS) {
    const row = hub.getByRole('link', { name: new RegExp(`^${escapeRe(s.label)}`) });
    await expect(row).toBeVisible();
    await expect(row).toContainText(s.description);
  }
}

test.describe('Mobile Settings hub: /settings/menu', () => {
  test('an adult at 390px sees the five sections with their descriptions, each row is a 56px target, and each opens its page with a back bar to the hub', async ({ page }) => {
    await page.setViewportSize(MOBILE);
    const who = await adult('menuadult');
    await signIn(page, who);
    await page.goto('/settings/menu');
    await expect(page.getByRole('heading', { level: 2, name: 'Settings' })).toBeVisible();
    await expectFiveRows(page);
    await expectTapTargets(page.locator('.settings-links .settings-link'), 44);
    const rowBox = await page.locator('.settings-links .settings-link').first().boundingBox();
    expect(rowBox!.height).toBeGreaterThanOrEqual(55.5);
    await expectNoSidewaysScroll(page);
    // No back bar on the hub itself; no desktop rail.
    await expect(page.locator('.settings-backbar')).toHaveCount(0);
    await expect(page.getByRole('navigation', { name: 'Settings sections' })).toHaveCount(0);
    await shot(page, '92c-settings-menu-mobile');

    for (const s of SECTIONS) {
      await page.goto('/settings/menu');
      await page.locator('.settings-links').getByRole('link', { name: new RegExp(`^${escapeRe(s.label)}`) }).click();
      await expect(page).toHaveURL(s.to);
      const back = page.locator('.settings-backbar');
      await expect(back).toBeVisible();
      await expectTapTargets(back, 44);
      await back.click();
      await expect(page).toHaveURL(/\/settings\/menu$/);
    }
  });

  test('/settings on a phone has one "All settings" card that opens the hub', async ({ page }) => {
    await page.setViewportSize(MOBILE);
    const who = await adult('menulanding');
    await signIn(page, who);
    await page.goto('/settings');
    await expect(page.getByRole('heading', { level: 2, name: 'Settings' })).toBeVisible();
    await expect(page.getByText('Manage your Soccernity account, privacy, and preferences')).toBeVisible();
    await expect(page.locator('.settings-identity__name')).toHaveText(who.username);
    await expect(page.locator('.settings-links')).toHaveCount(0);
    await page.getByRole('link', { name: /^All settings/ }).click();
    await expect(page).toHaveURL(/\/settings\/menu$/);
    await expectFiveRows(page);
  });

  test('a restricted-pending minor sees the same five sections', async ({ page }) => {
    await page.setViewportSize(MOBILE);
    const kid = await pendingMinor('menupending', 15);
    await signIn(page, kid);
    await page.goto('/settings/menu');
    await expect(page.getByRole('heading', { level: 2, name: 'Settings' })).toBeVisible();
    await expectFiveRows(page);
  });

  test('signed out the hub still lists the five sections (the page has no login gate of its own), and each section asks the visitor to log in', async ({ page }) => {
    await page.setViewportSize(MOBILE);
    await page.goto('/settings/menu');
    await expect(page.getByRole('heading', { level: 2, name: 'Settings' })).toBeVisible();
    await expectFiveRows(page);
    await page.locator('.settings-links').getByRole('link', { name: /^Account/ }).click();
    await expect(page).toHaveURL(/\/settings\/account$/);
    await expect(page.getByRole('status').filter({ hasText: 'Log in to manage your account.' })).toBeVisible();
    await page.getByRole('status').getByRole('link', { name: 'Log in' }).click();
    await expect(page).toHaveURL(/\/login$/);
    // The landing page asks too.
    await page.goto('/settings');
    await expect(page.getByRole('status').filter({ hasText: 'Log in to manage your settings.' })).toBeVisible();
  });

  test('on a wide screen /settings/menu goes to /settings (desktop shows the rail instead of a hub), and crossing the width keeps working', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const who = await adult('menudesktop');
    await signIn(page, who);
    await page.goto('/settings/menu');
    await expect(page).toHaveURL(/\/settings$/);
    await expect(ownHeading(page, { level: 1, name: 'Settings' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Overview' })).toBeVisible();
    const rail = page.getByRole('navigation', { name: 'Settings sections' });
    await expect(rail.getByRole('link')).toHaveCount(SECTIONS.length);
    await rail.getByRole('link', { name: /^Privacy/ }).click();
    await expect(page).toHaveURL(/\/settings\/privacy$/);
    await expect(rail.getByRole('link', { name: /^Privacy/ })).toHaveAttribute('aria-current', 'page');
    // No back bar on desktop.
    await expect(page.locator('.settings-backbar')).toHaveCount(0);
    // Narrowing the window to a phone swaps the rail for the back bar without a reload.
    await page.setViewportSize(MOBILE);
    await expect(page.locator('.settings-backbar')).toBeVisible();
    await expect(rail).toHaveCount(0);
  });

  test('/menu is not a page of its own: it shows the 404 page, with a way home', async ({ page }) => {
    await page.setViewportSize(MOBILE);
    await page.goto('/menu');
    await expect(page.getByRole('heading', { level: 1, name: 'We can’t find that page' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/');
    await expect(page.getByRole('link', { name: 'Sports Hub' }).first()).toBeVisible();
    await expectNoSidewaysScroll(page);
  });
});

test.describe('The mobile Navigation drawer (the menu a phone opens)', () => {
  test('signed out: "Open menu" opens a dialog with the four public sections, Login and Sign up; Escape closes it and focus goes back to the button', async ({ page }) => {
    await page.setViewportSize(MOBILE);
    await page.goto('/sports-hub');
    const opener = page.getByRole('button', { name: 'Open menu' });
    await expectTapTargets(opener, 44);
    await opener.click();
    const drawer = page.getByRole('dialog', { name: 'Navigation' });
    await expect(drawer).toBeVisible();
    await expect(drawer.getByRole('navigation', { name: 'Primary' }).getByRole('link')).toHaveText(['Sports Hub', 'Blog', 'Scouting', 'Academy']);
    await expect(drawer.getByRole('link', { name: 'Sports Hub' })).toHaveAttribute('aria-current', 'page');
    await expect(drawer.getByRole('link', { name: 'Login' })).toBeFocused(); // focus moves in, to the first action
    await expectTapTargets(drawer.getByRole('link'), 44);
    await shot(page, '92c-drawer-signed-out');

    // Tab and Shift+Tab stay inside the dialog.
    for (let i = 0; i < 8; i += 1) {
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);
    }
    await page.keyboard.press('Shift+Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);

    await page.keyboard.press('Escape');
    await expect(drawer).toHaveCount(0);
    await expect(opener).toBeFocused();
    await expect(page).toHaveURL(/\/sports-hub$/); // Escape changed nothing

    // The scrim also closes it, and a row both navigates and closes.
    await opener.click();
    await page.getByRole('button', { name: 'Close navigation' }).click({ position: { x: 360, y: 400 } });
    await expect(page.getByRole('dialog', { name: 'Navigation' })).toHaveCount(0);
    await opener.click();
    await page.getByRole('dialog', { name: 'Navigation' }).getByRole('link', { name: 'Academy' }).click();
    await expect(page).toHaveURL(/\/academy$/);
    await expect(page.getByRole('dialog', { name: 'Navigation' })).toHaveCount(0);
  });

  test('signed in: the avatar opens the drawer with the eleven rows and the identity block, Escape closes it with focus back on the avatar, and Log out signs the person out', async ({ page }) => {
    await page.setViewportSize(MOBILE);
    const who = await adult('drawerin');
    await signIn(page, who);
    await page.goto('/community');
    const avatar = page.getByRole('button', { name: 'Account menu' });
    await expectTapTargets(avatar, 44);
    await avatar.click();
    const drawer = page.getByRole('dialog', { name: 'Navigation' });
    await expect(drawer).toBeVisible();
    await expect(drawer.getByRole('navigation', { name: 'Primary' }).getByRole('link')).toHaveText([
      'Community',
      'Notifications',
      'Sports Hub',
      'Blog',
      'Bants',
      'Leaderboard',
      'Contest',
      'Clubs',
      'Groups',
      'Grassroots',
      'Settings',
    ]);
    const identity = drawer.locator('.sn-drawer__identity');
    await expect(identity).toBeFocused();
    await expect(identity).toContainText(who.username);
    await expect(identity).toHaveAttribute('href', '/profile');
    await expectTapTargets(drawer.getByRole('navigation', { name: 'Primary' }).getByRole('link'), 44);
    await expect(drawer.getByRole('button', { name: 'Log out' })).toBeVisible();
    await shot(page, '92c-drawer-signed-in');

    await page.keyboard.press('Escape');
    await expect(drawer).toHaveCount(0);
    await expect(avatar).toBeFocused();
    await expect(page).toHaveURL(/\/community$/);

    // The Settings row goes to the Settings landing; on a phone that is the "All settings" card.
    await avatar.click();
    await page.getByRole('dialog', { name: 'Navigation' }).getByRole('link', { name: 'Settings' }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(page.getByRole('link', { name: /^All settings/ })).toBeVisible();

    await avatar.click();
    await page.getByRole('dialog', { name: 'Navigation' }).getByRole('button', { name: 'Log out' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('link', { name: 'Login' }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Open menu' })).toBeVisible();
    // Signed out for real: a signed-in page now asks for a login.
    await page.goto('/groups');
    await expect(page.getByRole('status').filter({ hasText: 'Log in to browse Community Groups.' })).toBeVisible();
  });
});

for (const feature of [
  { path: '/academy', name: 'Academy' },
  { path: '/scouting', name: 'Scouting' },
]) {
  test.describe(`${feature.path}: coming soon`, () => {
    test(`signed out on a desktop: the Coming Soon page for ${feature.name}, the site header with this icon active, the site footer, and nothing else`, async ({ page }) => {
      await page.setViewportSize(DESKTOP);
      await page.goto(feature.path);
      await expect(page.getByRole('heading', { level: 1, name: feature.name })).toBeVisible();
      await expect(page.getByText('COMING SOON', { exact: true })).toBeVisible();
      await expect(page.getByText('This feature is part of our Phase 2 roadmap and isn\'t built yet. Check back soon.')).toBeVisible();
      await expect(page.locator('.cs-page img.cs-page__icon')).toHaveAttribute('alt', '');
      // Nothing more is built: one heading, the one link, no form, no list of items.
      await expect(page.locator('.cs-page').getByRole('link')).toHaveText(['Back to Soccernity']);
      await expect(page.locator('.cs-page').getByRole('textbox')).toHaveCount(0);
      await expect(page.locator('.cs-page').getByRole('button')).toHaveCount(0);
      // The header: the nine-icon row, with this feature's icon marked as the current page.
      const nav = page.locator('header.sn-header').getByRole('navigation', { name: 'Primary' });
      await expect(nav.getByRole('link', { name: feature.name, exact: true })).toHaveAttribute('aria-current', 'page');
      await expect(nav.getByRole('link')).toHaveCount(9);
      await expect(page.locator('header.sn-header').getByRole('link', { name: 'Login' })).toBeVisible();
      // The site footer.
      await expect(page.getByRole('navigation', { name: 'Footer' })).toBeVisible();
      await expectNoSidewaysScroll(page);
      await shot(page, `92c-coming-soon-${feature.name.toLowerCase()}-desktop`);

      await page.getByRole('link', { name: 'Back to Soccernity' }).click();
      await expect(page).toHaveURL(/\/$/);
    });

    test(`the other icon takes a visitor between the two pages, and a signed-in person sees the same page with their header (the call to action goes home, which is Community)`, async ({ page }) => {
      await page.setViewportSize(DESKTOP);
      const who = await adult(`soon${feature.name.toLowerCase()}`);
      await signIn(page, who);
      await page.goto(feature.path);
      await expect(page.getByRole('heading', { level: 1, name: feature.name })).toBeVisible();
      await expect(page.getByText('COMING SOON', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Account menu' })).toBeVisible();
      const other = feature.name === 'Academy' ? 'Scouting' : 'Academy';
      const nav = page.locator('header.sn-header').getByRole('navigation', { name: 'Primary' });
      await nav.getByRole('link', { name: other, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/${other.toLowerCase()}$`));
      await expect(page.getByRole('heading', { level: 1, name: other })).toBeVisible();
      await page.getByRole('link', { name: 'Back to Soccernity' }).click();
      await expect(page).toHaveURL(/\/community$/);
    });

    test(`at 390px the page fits, the call to action is a 44px+ target, the header has no nine-icon row, and the menu reaches this page`, async ({ page }) => {
      await page.setViewportSize(MOBILE);
      await page.goto('/');
      await page.getByRole('button', { name: 'Open menu' }).click();
      await page.getByRole('dialog', { name: 'Navigation' }).getByRole('link', { name: feature.name }).click();
      await expect(page).toHaveURL(new RegExp(`${feature.path}$`));
      await expect(page.getByRole('heading', { level: 1, name: feature.name })).toBeVisible();
      await expect(page.getByText('COMING SOON', { exact: true })).toBeVisible();
      await expect(page.locator('header.sn-header').getByRole('navigation', { name: 'Primary' })).toHaveCount(0);
      await expectTapTargets(page.getByRole('link', { name: 'Back to Soccernity' }), 44);
      await expect(page.getByRole('navigation', { name: 'Footer' })).toBeVisible();
      await expectNoSidewaysScroll(page);
      const box = await page.locator('.cs-page__cta').boundingBox();
      expect(box!.x + box!.width).toBeLessThanOrEqual(MOBILE.width);
      await shot(page, `92c-coming-soon-${feature.name.toLowerCase()}-mobile`);
    });
  });
}
