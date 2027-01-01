import { test, expect, type Browser, type Page } from '@playwright/test';
import { api, loginViaUi, verifiedAccount, type Verified, ownHeading } from '../support/helpers';
import { RUN, addClub, disable, enable, member, shot, type Club } from '../support/clubs-q5';

// CH-Q5 task 5: the fan screens in real Chrome, at 1280px and 390px, before a club is disabled, while it is (as a
// non-member and as a member) and after it is enabled. Screenshots are written outside the repository.

test.describe.configure({ mode: 'serial' });

const WIDTHS = [
  { width: 1280, height: 900 },
  { width: 390, height: 844 },
] as const;

let club: Club;
let fan: Verified; // a member: the club is their Preferred Club and the one they represent
let outsider: Verified;
const pages = new Map<string, Page>();

async function signedIn(browser: Browser, who: Verified, key: string, size: { width: number; height: number }) {
  const ctx = await browser.newContext({ viewport: size });
  const page = await ctx.newPage();
  await loginViaUi(page, who.email);
  await expect(page).not.toHaveURL(/\/login/);
  pages.set(key, page);
}

/** No sideways page scroll, and no element holding the club's name cuts it off. */
async function expectTidy(page: Page) {
  const problems = await page.evaluate((name) => {
    const out: string[] = [];
    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth + 1) out.push(`page scrolls sideways ${root.scrollWidth} > ${root.clientWidth}`);
    for (const el of Array.from(document.body.querySelectorAll<HTMLElement>('*'))) {
      if (!el.textContent?.includes(name) || el.offsetParent === null) continue;
      const style = getComputedStyle(el);
      if (style.overflowX !== 'visible' && style.overflowX !== 'auto' && el.scrollWidth > el.clientWidth + 1) {
        out.push(`clipped ${el.tagName}.${el.className}: ${el.scrollWidth} > ${el.clientWidth}`);
      }
      const box = el.getBoundingClientRect();
      if (el.children.length === 0 && (box.right > root.clientWidth + 1 || box.left < -1)) out.push(`off screen ${el.tagName}.${el.className}`);
    }
    return out;
  }, club.name);
  expect(problems).toEqual([]);
}

async function look(page: Page, tag: string, screen: string) {
  await shot(page, `web-${tag}-${screen}`);
  await expectTidy(page);
}

const searched = (page: Page, path: '/clubs' | '/search') =>
  page.waitForResponse((r) => {
    const url = new URL(r.url());
    return url.port === '3100' && url.pathname === path && url.searchParams.has('q') && r.request().method() === 'GET';
  });

/** Signs-up club step, profile picker, /clubs, search and the Leaderboard club filter. */
async function lists(page: Page, tag: string, shown: boolean, own: boolean) {
  const count = shown ? 1 : 0;

  // 1. The sign-up "Join a club" step: the plain list, then a search.
  await page.goto('/signup/clubs');
  await expect(page.getByRole('heading', { name: 'Join a club' })).toBeVisible();
  await expect(page.getByText('Loading clubs…')).toHaveCount(0);
  await expect(page.getByText(club.name, { exact: true })).toHaveCount(count);
  let answer = searched(page, '/clubs');
  await page.getByRole('searchbox', { name: 'Search clubs by name' }).fill(club.name);
  await answer;
  await expect(page.getByText(club.name, { exact: true })).toHaveCount(count);
  if (!shown) await expect(page.getByText('No clubs match that filter.')).toBeVisible();
  await look(page, tag, '1-signup');

  // 2. Edit Profile's club picker.
  await page.goto('/profile');
  await page.getByRole('button', { name: 'Edit Profile' }).click();
  await page.getByRole('button', { name: own ? 'Change' : 'Choose a club', exact: true }).click();
  const picker = page.getByTestId('preferred-club-picker');
  answer = searched(page, '/clubs');
  await picker.getByRole('searchbox', { name: 'Search clubs by name' }).fill(club.name);
  await answer;
  await expect(picker.getByRole('button', { name: `Choose ${club.name}` })).toHaveCount(count);
  if (!shown) await expect(picker.getByText('No clubs match that search.')).toBeVisible();
  // A member's own choice stays in the field even while the club is disabled.
  if (own) await expect(page.getByTestId('preferred-club-chosen')).toContainText(club.name);
  await picker.scrollIntoViewIfNeeded();
  await look(page, tag, '2-profile-picker');

  // 3. The Clubs page.
  await page.goto('/clubs');
  await expect(ownHeading(page, { name: 'Clubs', level: 1 })).toBeVisible();
  await expect(page.getByText('Loading clubs…')).toHaveCount(0);
  await expect(page.locator('.clubs-card__name').filter({ hasText: club.name })).toHaveCount(count);
  answer = searched(page, '/clubs');
  await page.getByRole('searchbox', { name: 'Search clubs by name' }).fill(club.name);
  await answer;
  await expect(page.locator('.clubs-card__name').filter({ hasText: club.name })).toHaveCount(count);
  if (!shown) await expect(page.getByText('No clubs match that filter.')).toBeVisible();
  await look(page, tag, '3-clubs');

  // 4. Search.
  answer = searched(page, '/search');
  await page.goto(`/search?q=${encodeURIComponent(club.name)}`);
  await answer;
  await expect(page.locator('.search-page__club-row').filter({ hasText: club.name })).toHaveCount(count);
  await look(page, tag, '4-search');

  // 5. The Leaderboard club filter. A member's represented club stays under "Your club".
  await page.goto('/leaderboard');
  const narrow = page.viewportSize()!.width <= 820;
  if (narrow) await page.getByRole('button', { name: /^CLUB All clubs$/ }).click();
  const input = page.getByRole('combobox', { name: 'CLUB' });
  await input.click();
  answer = searched(page, '/clubs');
  await input.fill(club.name);
  await answer;
  await expect(page.getByText('Loading clubs…')).toHaveCount(0);
  const option = page.getByRole('option', { name: club.name });
  await expect(option).toHaveCount(shown || own ? 1 : 0);
  if (own) await expect(page.getByRole('group', { name: 'Your club' }).getByRole('option', { name: club.name })).toHaveCount(1);
  if (!shown && !own) await expect(page.getByText('No clubs match that search.')).toBeVisible();
  await look(page, tag, '5-leaderboard-filter');
}

/** The member's profile and the club page reached by its direct link. */
async function direct(page: Page, tag: string, own: boolean, unavailable = false) {
  if (own) {
    await page.goto('/profile');
    await expect(page.getByText(club.name, { exact: true }).first()).toBeVisible();
    await look(page, tag, '6-profile');
  }
  await page.goto(`/clubs/${club.id}`);
  await expect(page.getByRole('heading', { name: club.name })).toBeVisible();
  if (unavailable) {
    // CH-H58 (Decision Log #940): a non-member of a disabled club sees a line in place of Join.
    await expect(page.getByRole('status').filter({ hasText: 'This club isn’t available right now.' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Join', exact: true })).toHaveCount(0);
  } else {
    await expect(page.getByRole('button', { name: own ? 'Leave' : 'Join', exact: true })).toBeVisible();
  }
  await look(page, tag, '7-club-page');
}

async function everyone(phase: 'before' | 'disabled' | 'enabled') {
  const shown = phase !== 'disabled';
  for (const { width } of WIDTHS) {
    for (const who of ['outsider', 'member'] as const) {
      const page = pages.get(`${who}-${width}`)!;
      const tag = `${phase}-${who}-${width}`;
      await lists(page, tag, shown, who === 'member');
      await direct(page, tag, who === 'member', !shown && who === 'outsider');
    }
  }
}

test.beforeAll(async ({ browser }) => {
  // "Aa" sorts first, so the club is on the first page of every unfiltered list.
  // Digits sort before letters, so the club stays on the unfiltered first page even with the whole catalogue seeded.
  club = await addClub(`000 Aardvale Athletic ${RUN}`);
  fan = await member('qfivefan', club.id);
  outsider = await verifiedAccount('qfivewalk', 31);
  for (const res of [
    await api('PATCH', `/users/${fan.userId}/represented-club`, { token: fan.token, body: { clubId: club.id } }),
    await api('PATCH', `/users/${fan.userId}`, { token: fan.token, body: { preferredClubId: club.id } }),
  ]) {
    expect(res.status, JSON.stringify(res.body)).toBe(200);
  }
  for (const size of WIDTHS) {
    await signedIn(browser, outsider, `outsider-${size.width}`, size);
    await signedIn(browser, fan, `member-${size.width}`, size);
  }
});

test.afterAll(async () => {
  for (const page of pages.values()) await page.context().close();
});

test('before disabling: the club is everywhere', async () => {
  test.setTimeout(240_000);
  await everyone('before');
});

test('disabled: gone from the lists, kept by the member, direct link still opens', async () => {
  test.setTimeout(240_000);
  await disable(club.id);
  await everyone('disabled');

  // The page of a disabled club draws no Join for a non-member (CH-H58, #940), and the server still refuses a join.
  const refused = await api('POST', `/clubs/${club.id}/join`, { token: outsider.token });
  expect(refused.status, JSON.stringify(refused.body)).toBeGreaterThanOrEqual(400);
});

test('enabled again: back everywhere', async () => {
  test.setTimeout(240_000);
  await enable(club.id);
  await everyone('enabled');
});

test('disabled: Settings still shows the club the member represents', async () => {
  await disable(club.id);
  for (const { width } of WIDTHS) {
    const page = pages.get(`member-${width}`)!;
    await page.goto('/settings/account/club-representation');
    await expect(page.getByRole('heading', { name: 'Which club do you represent?' })).toBeVisible();
    await shot(page, `web-disabled-member-${width}-9-representation`);
    await expect(page.getByRole('radio', { name: new RegExp(club.name) })).toBeChecked();
    await expect(page.getByText('You haven’t joined any club pages yet', { exact: false })).toHaveCount(0);
    await expectTidy(page);
  }
  await enable(club.id);
});
