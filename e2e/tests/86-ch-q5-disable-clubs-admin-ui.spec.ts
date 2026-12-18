import { test, expect, type Page } from '@playwright/test';
import { adminPage } from '../support/admin-ui';
import { adminPageAs, db } from '../support/helpers';
import { URLS } from '../support/stack';
import { RUN, addClub, disable, extraAdmin, shot, type Club } from '../support/clubs-q5';

// CH-Q5 task 4 (and the long and accented names of task 3): the admin Clubs screen in real Chrome.
// Figma: docs/figma-f25-disable-clubs-report.md (frames 8262:259391 to 8263:261711).

test.describe.configure({ mode: 'serial' });
// Tall enough for the whole Console sidebar, so no screenshot needs a full-page capture.
test.use({ viewport: { width: 1280, height: 1000 } });

const TITLE = 'Disable this club?';
const body = (name: string) =>
  `Fans will no longer see ${name} in the club lists, search or pickers, and nobody can join it. People who already belong keep it. You can enable it again at any time.`;
const LOAD_ERROR = "Couldn't load this right now. Please try again.";
const COUNTRY = `Valoria ${RUN}`;

let alpha: Club;
let bravo: Club;

const filter = (page: Page, label: 'Country' | 'Status') =>
  page.locator('label.cb-filter').filter({ has: page.locator('> span', { hasText: new RegExp(`^${label}$`) }) }).locator('select');
async function openClubs(page: Page) {
  await page.goto('/clubs');
  await filter(page, 'Country').selectOption(COUNTRY);
  await expect(row(page, alpha.name)).toBeVisible();
}
const row = (page: Page, name: string) => page.getByRole('row').filter({ hasText: name });
const button = (page: Page, verb: 'Disable' | 'Enable' | 'Edit', name: string) =>
  page.getByRole('button', { name: `${verb} ${name}`, exact: true });
const status = (page: Page) => page.locator('.cb-status');
const disabledAt = async (id: string) => (await db().clubPage.findUniqueOrThrow({ where: { id } })).disabledAt;

/** Nothing sticks out of the page or the dialog sideways. */
async function expectNoSideScroll(page: Page) {
  const wide = await page.evaluate(() =>
    [document.documentElement, ...Array.from(document.querySelectorAll('.cb-dialog'))]
      .filter((el) => el.scrollWidth > el.clientWidth + 1)
      .map((el) => `${el.tagName}.${el.className}: ${el.scrollWidth} > ${el.clientWidth}`),
  );
  expect(wide).toEqual([]);
}

test.beforeAll(async () => {
  alpha = await addClub(`Alder Vale ${RUN}`, 'Coastal League', COUNTRY);
  bravo = await addClub(`Bramble Town ${RUN}`, 'Coastal League', COUNTRY);
});

test('superadmin: the confirm dialog, Cancel and Escape change nothing and give focus back', async ({ browser }) => {
  const page = await adminPage(browser);
  await openClubs(page);
  await expect(filter(page, 'Status').locator('option')).toHaveText(['All', 'Active', 'Disabled']);
  await shot(page, 'admin-01-list-all-enabled');

  const opener = button(page, 'Disable', alpha.name);
  await opener.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: TITLE });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading')).toHaveText(TITLE);
  await expect(dialog.locator('.cb-dialog__text')).toHaveText(body(alpha.name));
  await expect(dialog.getByRole('button')).toHaveText(['Cancel', 'Disable club']);
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await shot(page, 'admin-02-dialog');
  // Tab stays inside the dialog.
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Disable club' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();

  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
  await expect(row(page, alpha.name).locator('.cb-tag')).toHaveCount(0);
  await expect(status(page)).toHaveText('');
  expect(await disabledAt(alpha.id)).toBeNull();
  await page.context().close();
});

test('superadmin: a failed disable and enable, then Disable in place and Enable at once', async ({ browser }) => {
  const page = await adminPage(browser);
  await openClubs(page);
  await page.evaluate(() => ((window as any).__noReload = true));
  const dialog = page.getByRole('dialog', { name: TITLE });
  const fail = async (verb: 'disable' | 'enable') =>
    page.route(`${URLS.api}/admin/clubs/*/${verb}`, (route) =>
      route.request().method() === 'PATCH' ? route.abort() : route.continue(),
    );

  await fail('disable');
  await button(page, 'Disable', alpha.name).click();
  await dialog.getByRole('button', { name: 'Disable club' }).click();
  await expect(dialog.getByRole('alert')).toHaveText(LOAD_ERROR);
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeEnabled();
  await expect(dialog.getByRole('button', { name: 'Disable club' })).toBeEnabled();
  await shot(page, 'admin-03-dialog-failed');
  expect(await disabledAt(alpha.id)).toBeNull();
  await page.unroute(`${URLS.api}/admin/clubs/*/disable`);

  // The same dialog, tried again, works.
  await dialog.getByRole('button', { name: 'Disable club' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(status(page)).toHaveText('Club disabled.');
  await expect(row(page, alpha.name).locator('.cb-tag')).toHaveText('Disabled');
  await expect(button(page, 'Enable', alpha.name)).toBeFocused();
  await expect(button(page, 'Edit', alpha.name)).toBeVisible();
  expect(await page.evaluate(() => (window as any).__noReload)).toBe(true);
  expect(await disabledAt(alpha.id)).not.toBeNull();
  await shot(page, 'admin-04-disabled');

  await fail('enable');
  await button(page, 'Enable', alpha.name).click();
  await expect(status(page)).toHaveText(LOAD_ERROR);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(row(page, alpha.name).locator('.cb-tag')).toHaveText('Disabled');
  await shot(page, 'admin-05-enable-failed');
  await page.unroute(`${URLS.api}/admin/clubs/*/enable`);

  await button(page, 'Enable', alpha.name).click();
  await expect(status(page)).toHaveText('Club enabled.');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(row(page, alpha.name).locator('.cb-tag')).toHaveCount(0);
  await expect(button(page, 'Disable', alpha.name)).toBeFocused();
  expect(await disabledAt(alpha.id)).toBeNull();
  expect(await page.evaluate(() => (window as any).__noReload)).toBe(true);
  await shot(page, 'admin-06-enabled');
  await page.context().close();
});

test('superadmin: the Status select filters, and the empty result is worded', async ({ browser }) => {
  const page = await adminPage(browser);
  await openClubs(page);
  const select = filter(page, 'Status');
  await select.selectOption('disabled');
  await expect(page.getByText('No clubs match those filters.')).toBeVisible();
  await shot(page, 'admin-07-filter-empty');
  await disable(bravo.id);
  await select.selectOption('active');
  await expect(row(page, alpha.name)).toBeVisible();
  await expect(row(page, bravo.name)).toHaveCount(0);
  await select.selectOption('disabled');
  await expect(row(page, bravo.name).locator('.cb-tag')).toHaveText('Disabled');
  await expect(row(page, alpha.name)).toHaveCount(0);
  await shot(page, 'admin-08-filter-disabled');
  await select.selectOption('all');
  await expect(row(page, alpha.name)).toBeVisible();
  await expect(row(page, bravo.name)).toBeVisible();
  await page.context().close();
});

for (const role of ['moderator', 'tournament_coordinator'] as const) {
  test(`${role}: sees the tag and no Edit, Disable or Enable button`, async ({ browser }) => {
    const { token } = await extraAdmin(role);
    const page = await adminPageAs(browser, token);
    await openClubs(page);
    await expect(row(page, bravo.name).locator('.cb-tag')).toHaveText('Disabled');
    await expect(filter(page, 'Status')).toBeVisible();
    await expect(page.getByRole('button', { name: /^(Edit|Disable|Enable) / })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Add club' })).toHaveCount(0);
    await shot(page, `admin-09-view-only-${role}`);
    await page.context().close();
  });
}

test('a very long name and an accented name in the tag and the dialog, desktop and phone', async ({ browser }) => {
  const country = `Marenia ${RUN}`;
  const names = [
    `Association Sportive Étoile de Saint-Médard-lès-Grandchâteaux Ölmütz ${RUN}`,
    `Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogogochvalleyrovers${RUN}`,
  ];
  for (const name of names) await addClub(name, 'Coastal League', country);
  const page = await adminPage(browser);
  for (const [width, height] of [
    [1280, 900],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('/clubs');
    await filter(page, 'Country').selectOption(country);
    await expect(row(page, names[0])).toBeVisible();
    for (const [i, name] of names.entries()) {
      const club = await db().clubPage.findFirstOrThrow({ where: { name } });
      await db().clubPage.update({ where: { id: club.id }, data: { disabledAt: null } });
      await page.reload();
      await filter(page, 'Country').selectOption(country);
      await button(page, 'Disable', name).click();
      const dialog = page.getByRole('dialog', { name: TITLE });
      await expect(dialog.locator('.cb-dialog__text')).toHaveText(body(name));
      await shot(page, `admin-10-long-${i}-dialog-${width}`);
      await expectNoSideScroll(page);
      await dialog.getByRole('button', { name: 'Disable club' }).click();
      await expect(row(page, name).locator('.cb-tag')).toHaveText('Disabled');
      await shot(page, `admin-11-long-${i}-tag-${width}`);
      await expectNoSideScroll(page);
      const tag = await row(page, name).locator('.cb-tag').boundingBox();
      expect(tag!.x + tag!.width).toBeLessThanOrEqual(width);
    }
  }
  await page.context().close();
});
