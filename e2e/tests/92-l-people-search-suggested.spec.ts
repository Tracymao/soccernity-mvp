import { test, expect, type Page } from '@playwright/test';
import { api, db, registerViaApi } from '../support/helpers';
import { pngOfWidth } from '../support/media-fixtures';
import { URLS } from '../support/stack';
import {
  DESKTOP,
  MOBILE,
  RUN,
  adult,
  confirmedMinor,
  createPost,
  expectNoSidewaysScroll,
  pendingMinor,
  shot,
  signIn,
  failOnce,
} from '../support/q5-community';

// Q5 (92-l): People search rows and Suggested rows, which link to /users/:id (Decision Log #936), on the Search page and
// in the Community right rail. Real Chrome against the real API.
// Rules under test: a row is one link on the avatar and the name; Follow stays a separate button outside the link; the
// viewer's own row is plain text; no picture on these lists (Decision Log #934 keeps the default avatar); an adult is never
// shown an under-18 in Suggested (founder decision 2026-12-19) or in People search (founder decision 2026-12-24), while a
// child's posts stay in post results; a blocked person is in neither list; Suggested is the newest accounts the viewer
// does not follow yet and that have chosen a username (founder decision 2026-12-26).

const PIC_HOST = 'https://media.q5-people.test';

const CORS = {
  'access-control-allow-origin': URLS.web,
  'access-control-allow-credentials': 'true',
  'access-control-allow-headers': 'content-type, authorization, x-auth-mode',
  'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
  vary: 'Origin',
};

// The next GET that matches `url` answers `status`; every other request goes through to the real API.
async function failReadOnce(page: Page, url: RegExp, status = 500, recoverOn: RegExp = /try again/i): Promise<void> {
  return failOnce(page, url, status, recoverOn);
}

async function approvePicture(who: { userId: string }, name: string): Promise<string> {
  const url = `${PIC_HOST}/${name}.png`;
  await db().user.update({
    where: { id: who.userId },
    data: { avatarUrl: url, avatarKey: `profile-media/${who.userId}/${name}.png`, avatarStatus: 'approved' },
  });
  return url;
}

const suggested = (page: Page) => page.getByRole('region', { name: 'Suggested' });
const searchBox = (page: Page) => page.getByRole('searchbox', { name: 'Search players, clubs, posts' });

test.describe('People search on /search', () => {
  test('signed out: the page asks to log in and runs no search', async ({ page }) => {
    const calls: string[] = [];
    page.on('request', (r) => {
      if (/localhost:3100\/search/.test(r.url())) calls.push(r.url());
    });
    await page.goto('/search?q=anything');
    const note = page.getByRole('status').filter({ hasText: 'Log in to search Soccernity.' });
    await expect(note).toBeVisible();
    await expect(note.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', /^\/login/);
    await expect(searchBox(page)).toHaveCount(0);
    expect(calls).toEqual([]);
  });

  test('idle, one letter, nothing found, and a result: each state says what it is', async ({ page }) => {
    const viewer = await adult('ps-v');
    await signIn(page, viewer);
    await page.goto('/search');
    await expect(page.getByRole('status').filter({ hasText: 'Search for players, clubs, or posts above.' })).toBeVisible();
    await searchBox(page).fill('a');
    // One letter makes no request: the idle line stays.
    await expect(page.getByRole('status').filter({ hasText: 'Search for players, clubs, or posts above.' })).toBeVisible();
    await searchBox(page).fill(`zzqq${RUN}nobody`);
    await expect(page.getByText(`No results for “zzqq${RUN}nobody”.`)).toBeVisible();
  });

  test('a person found by name is one link to their profile; the avatar is the default silhouette even with an approved picture', async ({ page }) => {
    const viewer = await adult('ps-link-v');
    const target = await adult('ps-link-t');
    await approvePicture(target, 'search-approved');
    await page.route(`${PIC_HOST}/**`, (route) => route.fulfill({ status: 200, contentType: 'image/png', body: pngOfWidth(24) }));
    await signIn(page, viewer);
    await page.goto(`/search?q=${target.username}`);
    const people = page.locator('section.search-page__group', { has: page.getByRole('heading', { name: 'People' }) });
    const link = people.getByRole('link', { name: target.username, exact: true });
    await expect(link).toHaveAttribute('href', `/users/${target.userId}`);
    // One link holds the avatar and the name; the avatar is decorative and is the default one, with no picture.
    await expect(link.locator('.search-page__avatar .sn-default-avatar')).toBeVisible();
    await expect(link.locator('img')).toHaveCount(0);
    await shot(page, 'l-search-people-desktop');
    await link.click();
    await expect(page).toHaveURL(new RegExp(`/users/${target.userId}$`));
    await expect(page.getByRole('heading', { name: target.username, level: 1 })).toBeVisible();
  });

  test('the viewer’s own account is plain text, not a link', async ({ page }) => {
    const viewer = await adult('ps-own');
    await signIn(page, viewer);
    await page.goto(`/search?q=${viewer.username}`);
    const row = page.locator('li.search-page__user-row', { hasText: viewer.username });
    await expect(row).toBeVisible();
    await expect(row.getByRole('link')).toHaveCount(0);
    await expect(row.locator('.search-page__user-name')).toHaveText(viewer.username);
  });

  test('a person you blocked, and a person who blocked you, are not in your results (Block dialog: "hides ... search results")', async ({ page }) => {
    const viewer = await adult('ps-blk-v');
    const blockedByMe = await adult('ps-blk-a');
    const blockedMe = await adult('ps-blk-b');
    expect((await api('POST', `/users/${blockedByMe.userId}/block`, { token: viewer.token, body: {} })).status).toBe(200);
    expect((await api('POST', `/users/${viewer.userId}/block`, { token: blockedMe.token, body: {} })).status).toBe(200);
    await signIn(page, viewer);
    for (const who of [blockedByMe, blockedMe]) {
      await page.goto(`/search?q=${who.username}`);
      await expect(page.getByText(`No results for “${who.username}”.`)).toBeVisible();
      await expect(page.getByRole('link', { name: who.username })).toHaveCount(0);
    }
  });

  test('a restricted-pending minor is in nobody’s results', async ({ page }) => {
    const viewer = await adult('ps-pend-v');
    const pending = await pendingMinor('ps-pend');
    await signIn(page, viewer);
    await page.goto(`/search?q=${pending.username}`);
    await expect(page.getByText(`No results for “${pending.username}”.`)).toBeVisible();
    expect(((await api('GET', `/search?q=${pending.username}&scope=users`, { token: viewer.token })).body.items as unknown[]).length).toBe(0);
  });

  // Founder decision 2026-12-24: an adult never finds an under-18 in people search, the rule Suggested already follows.
  // Children's posts stay in post results.
  test('an adult does not find a confirmed minor in People, and still finds the minor’s post', async ({ page }) => {
    const viewer = await adult('ps-min-v');
    const minor = await confirmedMinor('ps-min', 17);
    const text = `${minor.username} scored twice`;
    const postId = await createPost(minor, text);
    await signIn(page, viewer);
    await page.goto(`/search?q=${minor.username}`);
    const group = (name: string) => page.locator('section.search-page__group', { has: page.getByRole('heading', { name, exact: true }) });
    await expect(group('Posts').getByText(text)).toBeVisible();
    await expect(group('People').getByText('No people found.')).toBeVisible();
    await expect(page.getByRole('link', { name: minor.username, exact: true })).toHaveCount(0);
    const res = await api('GET', `/search?q=${minor.username}`, { token: viewer.token });
    expect(res.body.users.items).toEqual([]);
    expect((res.body.posts.items as Array<{ id: string }>).map((p) => p.id)).toContain(postId);
    await shot(page, 'l-search-adult-minor-post-only');
  });

  test('an under-18 finds a confirmed minor in People, with a link to their profile', async ({ page }) => {
    const viewer = await confirmedMinor('ps-peer-v', 17);
    const minor = await confirmedMinor('ps-peer', 17);
    await signIn(page, viewer);
    await page.goto(`/search?q=${minor.username}`);
    await expect(page.getByRole('link', { name: minor.username, exact: true })).toHaveAttribute('href', `/users/${minor.userId}`);
  });

  test('a search that fails shows the error and offers "Try again"', async ({ page }) => {
    const viewer = await adult('ps-err');
    await signIn(page, viewer);
    await page.goto('/search');
    await failReadOnce(page, /localhost:3100\/search\?/, 500);
    await searchBox(page).fill(`${viewer.username}`);
    await expect(page.getByRole('alert').first()).toBeVisible();
    // Founder rule (pre-launch QA, 2026-12-21): a web load error says "Try again" and the button searches again.
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.locator('li.search-page__user-row', { hasText: viewer.username })).toBeVisible();
  });

  test('the filter chips: four on a wide screen, three at 390 px, one selected at a time', async ({ page }) => {
    const viewer = await adult('ps-chips');
    await signIn(page, viewer);
    await page.goto('/search');
    const tabs = page.getByRole('tablist', { name: 'Content filter' }).getByRole('tab');
    await expect(tabs).toHaveText(['For you', 'Trending', 'News', 'Sport']);
    await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
    await tabs.nth(1).click();
    await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
    await expect(tabs.first()).toHaveAttribute('aria-selected', 'false');
    await page.setViewportSize(MOBILE);
    await expect(tabs).toHaveText(['For you', 'Trending', 'News']);
  });

  test('at 390 px: no rails, the result row links to the profile, and nothing scrolls sideways', async ({ page }) => {
    const viewer = await adult('ps-mob-v');
    const target = await adult('ps-mob-t');
    await page.setViewportSize(MOBILE);
    await signIn(page, viewer);
    await page.goto(`/search?q=${target.username}`);
    await expect(page.getByRole('link', { name: target.username, exact: true })).toBeVisible();
    await expect(page.locator('.search-page__rail')).toHaveCount(0);
    await expect(suggested(page)).toHaveCount(0);
    await expectNoSidewaysScroll(page);
    await shot(page, 'l-search-people-mobile');
    await page.getByRole('link', { name: target.username, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/users/${target.userId}$`));
  });
});

test.describe('Suggested rows', () => {
  test('desktop /search: the newest accounts first, each row one link to the profile, Follow a separate button that does not navigate', async ({ page }) => {
    const viewer = await adult('sg-v');
    const older = await adult('sg-a');
    const newest = await adult('sg-b');
    await signIn(page, viewer);
    await page.goto('/search');
    const panel = suggested(page);
    await expect(panel.getByRole('heading', { name: 'Suggested' })).toBeVisible();
    const first = panel.locator('li.suggested-card__row').first();
    await expect(first.getByRole('link', { name: newest.username, exact: true })).toHaveAttribute('href', `/users/${newest.userId}`);
    await expect(first.locator('.suggested-card__avatar .sn-default-avatar')).toBeVisible();
    await expect(panel.getByRole('link', { name: older.username, exact: true })).toHaveAttribute('href', `/users/${older.userId}`);
    // Never the viewer's own account.
    await expect(panel.getByRole('link', { name: viewer.username })).toHaveCount(0);

    // Follow is its own button: it follows, stays on the page, and the row stays.
    const follow = first.getByRole('button', { name: `Follow ${newest.username}` });
    await expect(follow).toHaveText('Follow');
    await follow.click();
    await expect(first.getByRole('button', { name: `Unfollow ${newest.username}` })).toHaveText('Following');
    await expect(page).toHaveURL(/\/search/);
    expect(await db().follow.count({ where: { followerId: viewer.userId, followeeId: newest.userId } })).toBe(1);
    await shot(page, 'l-suggested-desktop');

    // Pressing the name goes to the profile.
    await first.getByRole('link', { name: newest.username, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/users/${newest.userId}$`));
    // Someone already followed is no longer suggested.
    await page.goto('/search');
    await expect(suggested(page).getByRole('link', { name: newest.username, exact: true })).toHaveCount(0);
  });

  test('See more asks for ten and the button goes; Refresh suggestions reads the list again', async ({ page }) => {
    const viewer = await adult('sg-more-v');
    await adult('sg-more-a');
    await adult('sg-more-b');
    await adult('sg-more-c');
    await signIn(page, viewer);
    const limits: string[] = [];
    page.on('request', (r) => {
      const m = /\/users\/suggested\?limit=(\d+)/.exec(r.url());
      if (m) limits.push(m[1]);
    });
    await page.goto('/search');
    const panel = suggested(page);
    await expect(panel.locator('li.suggested-card__row')).toHaveCount(3);
    await panel.getByRole('button', { name: 'See more' }).click();
    await expect.poll(() => limits).toContain('10');
    await expect(panel.locator('li.suggested-card__row').nth(3)).toBeVisible();
    await expect(panel.getByRole('button', { name: 'See more' })).toHaveCount(0);
    const before = limits.length;
    await panel.getByRole('button', { name: 'Refresh suggestions' }).click();
    await expect.poll(() => limits.length).toBeGreaterThan(before);
  });

  test('no one blocked either way, and no under-18, is suggested to an adult; a minor sees other minors', async ({ page }) => {
    const viewer = await adult('sg-f-v');
    const blockedByMe = await adult('sg-f-a');
    const blockedMe = await adult('sg-f-b');
    const minorNewest = await confirmedMinor('sg-f-m', 17);
    expect((await api('POST', `/users/${blockedByMe.userId}/block`, { token: viewer.token, body: {} })).status).toBe(200);
    expect((await api('POST', `/users/${viewer.userId}/block`, { token: blockedMe.token, body: {} })).status).toBe(200);
    const asAdult = await api('GET', '/users/suggested?limit=10', { token: viewer.token });
    expect(asAdult.status).toBe(200);
    const ids = (asAdult.body.items as Array<{ id: string }>).map((u) => u.id);
    expect(ids).not.toContain(blockedByMe.userId);
    expect(ids).not.toContain(blockedMe.userId);
    expect(ids).not.toContain(minorNewest.userId);
    expect(ids).not.toContain(viewer.userId);

    await signIn(page, viewer);
    await page.goto('/search');
    await expect(suggested(page).locator('li.suggested-card__row').first()).toBeVisible();
    for (const who of [blockedByMe, blockedMe, minorNewest]) {
      await expect(suggested(page).getByRole('link', { name: who.username, exact: true })).toHaveCount(0);
    }

    // Another minor reads the list as before: the newest minor is in it.
    const otherMinor = await confirmedMinor('sg-f-m2', 17);
    const asMinor = await api('GET', '/users/suggested?limit=10', { token: otherMinor.token });
    expect(asMinor.status).toBe(200);
    expect((asMinor.body.items as Array<{ id: string }>).map((u) => u.id)).toContain(minorNewest.userId);
  });

  // Founder decision 2026-12-26: only finished profiles are suggested. An account with no username would show as
  // "Soccernity member", so it is left out in the query and the list still fills up to its limit with named people.
  test('an account with no username is suggested to nobody, and the list still fills up with named people', async ({ page }) => {
    const viewer = await adult('sg-nn-v');
    const named = [await adult('sg-nn-a'), await adult('sg-nn-b'), await adult('sg-nn-c')];
    // Three newer accounts that never chose a username: the newest accounts there are.
    const unnamed: string[] = [];
    for (let i = 0; i < 3; i += 1) unnamed.push((await registerViaApi({ age: 30, label: 'sg-nn-blank' })).userId);
    const minorViewer = await confirmedMinor('sg-nn-m', 17);

    for (const who of [viewer, minorViewer]) {
      const res = await api('GET', '/users/suggested?limit=3', { token: who.token });
      expect(res.status).toBe(200);
      const items = res.body.items as Array<{ id: string; publicName: string }>;
      expect(items).toHaveLength(3);
      for (const id of unnamed) expect(items.map((u) => u.id)).not.toContain(id);
      expect(items.map((u) => u.publicName)).not.toContain('Soccernity member');
    }

    await signIn(page, viewer);
    await page.goto('/search');
    const rows = suggested(page).locator('li.suggested-card__row');
    await expect(rows).toHaveCount(3);
    for (const who of named) await expect(suggested(page).getByRole('link', { name: who.username, exact: true })).toBeVisible();
    await expect(suggested(page).getByText('Soccernity member')).toHaveCount(0);
  });

  test('an adult’s Follow on a Suggested row that is not an under-18 is instant; the label has no request state', async ({ page }) => {
    const viewer = await adult('sg-fo-v');
    const target = await adult('sg-fo-t');
    await signIn(page, viewer);
    await page.goto('/search');
    const row = suggested(page).locator('li.suggested-card__row', { hasText: target.username });
    await row.getByRole('button', { name: `Follow ${target.username}` }).click();
    await expect(row.getByRole('button', { name: `Unfollow ${target.username}` })).toBeVisible();
    await row.getByRole('button', { name: `Unfollow ${target.username}` }).click();
    // exact: without it the name also matches "Unfollow <name>", so this passed before the unfollow was saved.
    await expect(row.getByRole('button', { name: `Follow ${target.username}`, exact: true })).toBeVisible();
    expect(await db().follow.count({ where: { followerId: viewer.userId, followeeId: target.userId } })).toBe(0);
  });

  test('the list cannot be read: the error line shows, and Refresh suggestions recovers', async ({ page }) => {
    const viewer = await adult('sg-err-v');
    await adult('sg-err-a');
    await signIn(page, viewer);
    await failReadOnce(page, /localhost:3100\/users\/suggested/, 500, /refresh suggestions/i);
    await page.goto('/search');
    const panel = suggested(page);
    await expect(panel.getByRole('alert')).toHaveText("Couldn't load suggestions (500).");
    await panel.getByRole('button', { name: 'Refresh suggestions' }).click();
    await expect(panel.locator('li.suggested-card__row').first()).toBeVisible();
    await expect(panel.getByRole('alert')).toHaveCount(0);
  });

  test('an empty list says "No suggestions right now."', async ({ page }) => {
    const viewer = await adult('sg-empty-v');
    await signIn(page, viewer);
    await page.route(/localhost:3100\/users\/suggested/, async (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      return route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify({ items: [] }) });
    });
    await page.goto('/search');
    await expect(suggested(page).getByRole('status').filter({ hasText: 'No suggestions right now.' })).toBeVisible();
    await expect(suggested(page).getByRole('button', { name: 'See more' })).toHaveCount(0);
  });

  test('the Community right rail has the same Suggested rows, at 1280 and 1100 px, and not at 1000 px', async ({ page }) => {
    const viewer = await adult('sg-rail-v');
    const target = await adult('sg-rail-t');
    await signIn(page, viewer);
    for (const width of [1280, 1100]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/community');
      const row = suggested(page).locator('li.suggested-card__row').first();
      await expect(row.getByRole('link', { name: target.username, exact: true })).toHaveAttribute('href', `/users/${target.userId}`);
      await expectNoSidewaysScroll(page);
    }
    await page.setViewportSize({ width: 1000, height: 900 });
    await page.goto('/community');
    await expect(page.locator('.community__center')).toBeVisible();
    await expect(suggested(page)).toBeHidden();
    await page.setViewportSize(DESKTOP);
  });
});
