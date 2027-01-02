import { randomInt } from 'crypto';
import { test, expect, type Locator, type Page } from '@playwright/test';
import { SAFE_LETTERS, api, db, dobForAge, fillAgeGate, me, registerViaApi, verifyEmailViaApi, ownHeading } from '../support/helpers';
import { CORS_HEADERS, DESKTOP, MOBILE, RUN, adult, answer, createPost, expectNoSidewaysScroll, follow, signIn, type Verified } from '../support/q5-community';

// Small fixes in the web app, in real Chrome against the real API.
//   post header on phones (PR #1447): community/CommunityPage.css
//   room list words              : pages/BanterPage.tsx, banter/memberLine.ts
//   picture space reserved       : pages/LoginPage.tsx, components/auth/AuthLayout.tsx, pages/signup/RegisterStep.tsx
// The room page's report control is spec 95-b; the inactive room's line is also in specs 45 and 92-n.

const NARROW = { width: 320, height: 720 } as const;
// Posts show the username. This one is 29 of the 30 characters a username may have, so it needs more than one line.
const AUTHOR = `bluepitch_grassroots_fc_${Array.from({ length: 5 }, () => SAFE_LETTERS[randomInt(SAFE_LETTERS.length)]).join('')}`;

let viewer: Verified;

test.beforeAll(async () => {
  viewer = await adult('sf-viewer');
});

async function namedAdult(label: string, username: string): Promise<Verified> {
  const account = await registerViaApi({ age: 30, label });
  await verifyEmailViaApi(account);
  const { token } = await me(account);
  const res = await api('PATCH', `/users/${account.userId}`, { token, body: { username } });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return { ...account, token, username };
}

/** Why the words of `name` cannot all be read, or '' when they can: clipped by a box, or under one of the buttons. */
async function unreadable(name: Locator): Promise<string> {
  return name.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const text = range.getBoundingClientRect();
    if (text.width === 0) return 'not drawn';
    for (let node: Element | null = el; node; node = node.parentElement) {
      if (getComputedStyle(node).overflowX === 'visible') continue;
      const box = node.getBoundingClientRect();
      if (text.left < box.left - 1 || text.right > box.right + 1) return `clipped by .${node.className}`;
    }
    const buttons = Array.from(el.closest('.post__head')?.querySelectorAll('button') ?? []);
    for (const button of buttons) {
      const b = button.getBoundingClientRect();
      if (b.left < text.right - 1 && b.right > text.left + 1 && b.top < text.bottom - 1 && b.bottom > text.top + 1) {
        return `under the ${button.textContent} button`;
      }
    }
    return '';
  });
}

test('a post author’s full name is readable at 390 and 320 px: feed, room and post page', async ({ page }) => {
  const author = await namedAdult('sf-author', AUTHOR);
  const room = await api('POST', '/banter-rooms', { token: viewer.token, body: { name: `Names ${RUN}`, scopeType: 'topic' } });
  expect([200, 201]).toContain(room.status);
  const roomPost = await api('POST', `/banter-rooms/${room.body.id}/posts`, {
    token: author.token,
    body: { contentText: `Room words ${RUN}` },
  });
  expect([200, 201]).toContain(roomPost.status);
  const postId = await createPost(author, `Feed words ${RUN}`);
  // Following puts the post in the viewer's feed, and "Following" is the widest the button beside the name gets.
  await follow(viewer, author);

  await page.setViewportSize(MOBILE);
  await signIn(page, viewer);
  const pages: Array<[string, string]> = [
    ['/community', `Feed words ${RUN}`],
    [`/banter/${room.body.id}`, `Room words ${RUN}`],
    [`/posts/${postId}`, `Feed words ${RUN}`],
  ];
  for (const size of [MOBILE, NARROW]) {
    await page.setViewportSize(size);
    for (const [route, words] of pages) {
      await page.goto(route);
      const post = page.locator('article.post').filter({ hasText: words });
      const name = post.locator('.post__author');
      await expect(name).toBeVisible();
      await expect(post.getByRole('button', { name: 'Following', exact: true })).toBeVisible();
      await expect(post.getByRole('button', { name: 'Report', exact: true })).toBeVisible();
      await expect(name).toHaveText(AUTHOR);
      expect(await unreadable(name), `${AUTHOR} on ${route} at ${size.width}`).toBe('');
      await expectNoSidewaysScroll(page);
    }
  }
});

const meta = (page: Page, name: string) => page.locator('.banter-room-list li').filter({ hasText: name }).locator('.banter-room__meta');

test('the room list says "1 member", then "2 members"', async ({ page }) => {
  const owner = await adult('sf-owner');
  const name = `Head count ${RUN}`;
  const room = await api('POST', '/banter-rooms', { token: owner.token, body: { name, scopeType: 'topic' } });
  expect([200, 201]).toContain(room.status);
  expect(await db().banterRoomMember.count({ where: { banterRoomId: room.body.id } })).toBe(1);

  await signIn(page, viewer);
  await page.goto('/banter');
  const search = page.getByRole('searchbox', { name: 'Search rooms by name' });
  await search.fill(name);
  await expect(meta(page, name)).toHaveText(/·\s1 member$/);

  await page.locator('.banter-room-list li').filter({ hasText: name }).getByRole('button', { name: 'Join', exact: true }).click();
  await expect(meta(page, name)).toHaveText(/·\s2 members$/);
});

test('an empty room list says "No rooms yet." until something is searched', async ({ page }) => {
  // The shared database always holds rooms from earlier tests, so the list read is answered empty here. A search is
  // answered by the same stub; only the words on screen are under test.
  await signIn(page, viewer);
  await page.route(/\/banter-rooms(\?.*)?$/, (route) => {
    const request = route.request();
    if (!request.url().startsWith('http://') || request.resourceType() === 'document') return route.fallback();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS_HEADERS });
    if (request.method() !== 'GET') return route.fallback();
    return answer(route, 200, { items: [], nextCursor: null });
  });
  await page.goto('/banter');
  const empty = page.locator('.banter-empty');
  await expect(empty).toHaveText('No rooms yet.');

  await page.getByRole('searchbox', { name: 'Search rooms by name' }).fill(`nothing ${RUN}`);
  await expect(empty).toHaveText('No rooms match that search.');
});

/**
 * Holds the page's picture back, notes where the form and the picture's box are, lets the picture arrive and checks
 * that neither moved.
 */
async function nothingMoves(page: Page, file: string, open: () => Promise<void>, anchor: Locator, picture: Locator): Promise<void> {
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  // The image request itself (".../name.svg"), not the module that names it (".../name.svg?import").
  const url = new RegExp(`${file}[^?]*\\.svg$`);
  await page.route(url, async (route) => {
    await held;
    await route.continue();
  });
  await open();
  await expect(anchor).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  // The panes fade and rise in on load: measure after those animations have finished.
  const still = () => page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));
  await still();
  const loaded = () => picture.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0);
  expect(await loaded(), 'the picture must still be on its way').toBe(false);
  const before = { anchor: await anchor.boundingBox(), picture: await picture.boundingBox() };

  release();
  await expect.poll(loaded).toBe(true);
  await still();
  expect({ anchor: await anchor.boundingBox(), picture: await picture.boundingBox() }).toEqual(before);
  await page.unroute(url);
}

for (const [route, file, panel] of [
  ['/login', 'login-hero', '.sn-login__hero img'],
  ['/forgot-password', 'auth-goalkeeper', '.sn-auth__illustration img'],
  ['/reset-password', 'auth-goalkeeper', '.sn-auth__illustration img'],
] as const) {
  test(`${route}: nothing moves when the side picture arrives`, async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    const picture = page.locator(panel);
    await nothingMoves(
      page,
      file,
      async () => {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
      },
      page.locator('h1').first(),
      picture,
    );
    await expect(picture).toHaveAttribute('width', '720');
    await expect(picture).toHaveAttribute('height', '900');
  });
}

test('sign-up: nothing moves when the side picture arrives', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  const picture = page.locator('img.signup-split__illustration');
  await nothingMoves(
    page,
    'register-illustration',
    async () => {
      await page.goto('/signup');
      await fillAgeGate(page, dobForAge(30));
    },
    ownHeading(page, { name: 'Register' }),
    picture,
  );
  await expect(picture).toHaveAttribute('width', '720');
  await expect(picture).toHaveAttribute('height', '900');
});
