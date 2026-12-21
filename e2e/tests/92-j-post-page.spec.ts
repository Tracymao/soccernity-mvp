import { test, expect, type Page } from '@playwright/test';
import { api, db } from '../support/helpers';
import { URLS } from '../support/stack';
import {
  DESKTOP,
  MOBILE,
  RUN,
  adult,
  createComment,
  createPost,
  expectNoSidewaysScroll,
  pendingMinor,
  shot,
  signIn,
  type Verified,
} from '../support/q5-community';

// Q5 (92-j): one post on its own page, /posts/:postId (PostPage). Real Chrome against the real API.
// Not repeated here: the removed-post notice for its author (spec 51) and the hidden post of a private profile (spec 49).
// Covered: signed out, loading, loaded (another person's post and one's own), counts, follow, like, save, comments
// (add, hide, unhide, refusals), a missing post, a post whose author is closed or blocked either way, the load error with
// "Try again", and the 390 px layout.

// The next GET that matches `url` answers `status` (with the CORS headers a real answer carries, so the page sees a
// real HTTP failure and not a blocked request); every other request goes through to the real API.
async function failReadOnce(page: Page, url: RegExp, status = 500): Promise<void> {
  let used = false;
  const cors = {
    'access-control-allow-origin': URLS.web,
    'access-control-allow-credentials': 'true',
    'access-control-allow-headers': 'content-type, authorization, x-auth-mode',
    'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    vary: 'Origin',
  };
  await page.route(url, async (route) => {
    const method = route.request().method();
    if (method === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: cors });
      return;
    }
    if (!used && method === 'GET') {
      used = true;
      await route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify({ message: 'QA forced failure' }) });
      return;
    }
    await route.continue();
  });
}

const NOT_FOUND_HEADING = 'We can’t find that page';
const noSuchId = '00000000-0000-4000-8000-0000000000aa';

let author: Verified;
let viewer: Verified;

test.beforeAll(async () => {
  author = await adult('pp-author');
  viewer = await adult('pp-viewer');
});

test.describe('a post on its own page', () => {
  test('signed out: the page asks to log in and shows no post', async ({ page }) => {
    const id = await createPost(author, `Signed-out view ${RUN}`);
    await page.goto(`/posts/${id}`);
    const note = page.getByRole('status').filter({ hasText: 'Log in to see this post.' });
    await expect(note).toBeVisible();
    await expect(note.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
    await expect(page.getByText(`Signed-out view ${RUN}`)).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Post', level: 1 })).toHaveCount(0);
  });

  test('loading: a slow read shows the loading state, then the post', async ({ page }) => {
    const id = await createPost(author, `Slow post ${RUN}`);
    await signIn(page, viewer);
    await page.route(new RegExp(`/posts/${id}$`), async (route) => {
      await new Promise((r) => setTimeout(r, 2500));
      await route.continue();
    });
    await page.goto(`/posts/${id}`);
    await expect(page.getByRole('heading', { name: 'Post', level: 1 })).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'Loading…' })).toBeAttached();
    await expect(page.getByText(`Slow post ${RUN}`)).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'Loading…' })).toHaveCount(0);
  });

  test("someone else's post: the author's link, Follow, Report, the counts, and the comment thread already open", async ({ page }) => {
    const text = `Match report ${RUN} one`;
    const id = await createPost(author, text);
    await signIn(page, viewer);
    await page.goto(`/posts/${id}`);

    await expect(page.getByRole('heading', { name: 'Post', level: 1 })).toBeVisible();
    const card = page.locator('article.post');
    await expect(card.getByText(text)).toBeVisible();
    await expect(card.getByRole('link', { name: author.username })).toHaveAttribute('href', `/users/${author.userId}`);
    await expect(card.getByRole('button', { name: 'Follow', exact: true })).toBeVisible();
    await expect(card.getByRole('button', { name: 'Report' })).toBeVisible();
    await expect(card.getByRole('button', { name: /0 likes/ })).toBeVisible();
    await expect(card.getByRole('button', { name: /0 comments/ })).toHaveAttribute('aria-expanded', 'true');
    await expect(card.getByRole('button', { name: /Save$/ })).toBeVisible();
    // The thread is open straight away: empty line and the form.
    await expect(card.getByText('No comments yet. Be the first.')).toBeVisible();
    await expect(card.getByRole('textbox', { name: 'Write a comment' })).toBeVisible();
    await expect(card.getByRole('button', { name: 'Reply' })).toBeDisabled();
    // The author's own controls are not offered to another person.
    await expect(card.getByRole('button', { name: 'Post options' })).toHaveCount(0);
    await shot(page, 'j-post-desktop');
  });

  test("own post: no author link, no Follow, no Report, but the Post options menu", async ({ page }) => {
    const text = `My own post ${RUN}`;
    const id = await createPost(author, text);
    await signIn(page, author);
    await page.goto(`/posts/${id}`);
    const card = page.locator('article.post');
    await expect(card.getByText(text)).toBeVisible();
    await expect(card.getByText(author.username, { exact: true })).toBeVisible();
    await expect(card.getByRole('link', { name: author.username })).toHaveCount(0);
    await expect(card.getByRole('button', { name: 'Follow', exact: true })).toHaveCount(0);
    await expect(card.getByRole('button', { name: 'Report' })).toHaveCount(0);
    await card.getByRole('button', { name: 'Post options' }).click();
    const menu = card.getByRole('menu');
    await expect(menu.getByRole('menuitem', { name: 'Manage comment settings' })).toBeVisible();
    await expect(menu.getByRole('menuitem', { name: 'Delete post' })).toBeVisible();
    // Escape closes the menu and changes nothing.
    await page.keyboard.press('Escape');
    await expect(card.getByRole('menu')).toHaveCount(0);
    expect((await api('GET', `/posts/${id}`, { token: author.token })).status).toBe(200);
  });

  test('Follow, like and save from the page change the real rows and survive a reload', async ({ page }) => {
    const who = await adult('pp-actor');
    const id = await createPost(author, `Actions post ${RUN}`);
    await signIn(page, who);
    await page.goto(`/posts/${id}`);
    const card = page.locator('article.post');

    await card.getByRole('button', { name: 'Follow', exact: true }).click();
    await expect(card.getByRole('button', { name: 'Following', exact: true })).toBeVisible();
    expect(await db().follow.count({ where: { followerId: who.userId, followeeId: author.userId } })).toBe(1);

    await card.getByRole('button', { name: /0 likes/ }).click();
    await expect(card.getByRole('button', { name: /1 like$/ })).toHaveAttribute('aria-pressed', 'true');
    expect(await db().like.count({ where: { userId: who.userId, postId: id } })).toBe(1);

    await card.getByRole('button', { name: /Save$/ }).click();
    await expect(card.getByRole('button', { name: /Saved$/ })).toHaveAttribute('aria-pressed', 'true');
    expect(await db().savedPost.count({ where: { userId: who.userId, postId: id } })).toBe(1);

    await page.reload();
    await expect(card.getByRole('button', { name: 'Following', exact: true })).toBeVisible();
    await expect(card.getByRole('button', { name: /1 like$/ })).toHaveAttribute('aria-pressed', 'true');
    await expect(card.getByRole('button', { name: /Saved$/ })).toBeVisible();

    // And they undo.
    await card.getByRole('button', { name: /1 like$/ }).click();
    await expect(card.getByRole('button', { name: /0 likes/ })).toHaveAttribute('aria-pressed', 'false');
    expect(await db().like.count({ where: { userId: who.userId, postId: id } })).toBe(0);
  });

  test('a comment is added, counted, listed with its author, and the author can hide and unhide it', async ({ page, browser }) => {
    const text = `Thread post ${RUN}`;
    const id = await createPost(author, text);
    const first = await adult('pp-cmt');
    await createComment(first, id, `First comment ${RUN}`);

    // The viewer adds one through the page.
    await signIn(page, viewer);
    await page.goto(`/posts/${id}`);
    const card = page.locator('article.post');
    await expect(card.getByText(`First comment ${RUN}`)).toBeVisible();
    await expect(card.getByText(first.username, { exact: false }).first()).toBeVisible();
    await card.getByRole('textbox', { name: 'Write a comment' }).fill(`Viewer comment ${RUN}`);
    await card.getByRole('button', { name: 'Reply' }).click();
    await expect(card.getByText(`Viewer comment ${RUN}`)).toBeVisible();
    await expect(card.getByRole('button', { name: /2 comments/ })).toBeVisible();
    await expect(card.getByRole('textbox', { name: 'Write a comment' })).toHaveValue('');
    const list = await api('GET', `/posts/${id}/comments`, { token: viewer.token });
    expect(list.status).toBe(200);
    expect((list.body.items as Array<{ contentText: string }>).map((c) => c.contentText)).toEqual([
      `First comment ${RUN}`,
      `Viewer comment ${RUN}`,
    ]);

    // The post's author sees Hide on both comments, and hides one.
    const ctx = await browser.newContext({ viewport: DESKTOP });
    const authorPage = await ctx.newPage();
    await signIn(authorPage, author);
    await authorPage.goto(`/posts/${id}`);
    const authorCard = authorPage.locator('article.post');
    const row = authorCard.locator('.comment', { hasText: `First comment ${RUN}` });
    await row.getByRole('button', { name: 'Hide', exact: true }).click();
    await expect(row.getByText('Hidden. Only you and the commenter can see this.')).toBeVisible();
    await expect(row.getByRole('button', { name: 'Unhide', exact: true })).toBeVisible();
    await expect(authorCard.getByRole('button', { name: /1 comment$/ })).toBeVisible();
    await row.getByRole('button', { name: 'Unhide', exact: true }).click();
    await expect(authorCard.getByRole('button', { name: /2 comments/ })).toBeVisible();
    await ctx.close();
  });

  test('comments off: the note shows, the server refuses, and the page says so without leaving a comment', async ({ page }) => {
    const id = await createPost(author, `No comments here ${RUN}`);
    const set = await api('PATCH', `/posts/${id}/comment-settings`, { token: author.token, body: { commentPermission: 'off' } });
    expect(set.status).toBe(200);
    await signIn(page, viewer);
    await page.goto(`/posts/${id}`);
    const card = page.locator('article.post');
    await expect(card.getByText('Comments are turned off for this post.')).toBeVisible();
    await card.getByRole('textbox', { name: 'Write a comment' }).fill(`Try ${RUN}`);
    await card.getByRole('button', { name: 'Reply' }).click();
    await expect(card.getByRole('alert')).toHaveText('You can’t do that right now.');
    expect(await db().comment.count({ where: { postId: id } })).toBe(0);
    const direct = await api('POST', `/posts/${id}/comments`, { token: viewer.token, body: { contentText: 'x' } });
    expect(direct.status).toBe(403);
    expect(direct.body.message).toBe('Comments are turned off for this post');
  });

  test('followers-only comments: the server says to follow first, and a follower can comment', async () => {
    const id = await createPost(author, `Followers only ${RUN}`);
    expect((await api('PATCH', `/posts/${id}/comment-settings`, { token: author.token, body: { commentPermission: 'followers' } })).status).toBe(200);
    const stranger = await adult('pp-fo-str');
    const refused = await api('POST', `/posts/${id}/comments`, { token: stranger.token, body: { contentText: 'hello' } });
    expect(refused.status).toBe(403);
    expect(refused.body.message).toBe('Follow this author to comment on this post');
    expect(await db().comment.count({ where: { postId: id } })).toBe(0);
    expect((await api('POST', `/users/${author.userId}/follow`, { token: stranger.token })).status).toBe(200);
    const ok = await api('POST', `/posts/${id}/comments`, { token: stranger.token, body: { contentText: 'hello' } });
    expect([200, 201]).toContain(ok.status);
  });

  test('a restricted-pending minor can read the post but is told they cannot comment yet', async ({ page }) => {
    const minor = await pendingMinor('pp-pend');
    const id = await createPost(author, `For a pending minor ${RUN}`);
    await signIn(page, minor);
    await page.goto(`/posts/${id}`);
    const card = page.locator('article.post');
    await expect(card.getByText(`For a pending minor ${RUN}`)).toBeVisible();
    await card.getByRole('textbox', { name: 'Write a comment' }).fill(`Hello ${RUN}`);
    await card.getByRole('button', { name: 'Reply' }).click();
    await expect(card.getByRole('alert')).toContainText('Your account is restricted pending guardian consent, so you can’t comment yet.');
    await expect(card.getByRole('link', { name: 'Check your consent status' })).toHaveAttribute('href', '/guardian-consent');
    expect(await db().comment.count({ where: { postId: id } })).toBe(0);
  });
});

test.describe('a post that is not there for this person', () => {
  test('a post id that does not exist is the one generic 404 page', async ({ page }) => {
    await signIn(page, viewer);
    for (const id of [noSuchId, `not-a-post-${RUN}`]) {
      await page.goto(`/posts/${id}`);
      await expect(page.getByRole('heading', { name: NOT_FOUND_HEADING })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/community');
      await expect(page.locator('article.post')).toHaveCount(0);
    }
  });

  test('a Block hides the post in both directions with the same 404 page', async ({ page, browser }) => {
    const writer = await adult('pp-blk-w');
    const reader = await adult('pp-blk-r');
    const id = await createPost(writer, `Blocked post ${RUN}`);
    await signIn(page, reader);
    await page.goto(`/posts/${id}`);
    await expect(page.locator('article.post')).toBeVisible();

    // The reader blocks the writer: the post is gone for the reader ...
    expect((await api('POST', `/users/${writer.userId}/block`, { token: reader.token })).status).toBeLessThan(300);
    await page.goto(`/posts/${id}`);
    await expect(page.getByRole('heading', { name: NOT_FOUND_HEADING })).toBeVisible();
    expect((await api('GET', `/posts/${id}`, { token: reader.token })).status).toBe(404);
    // ... and for the writer too (a Block hides both ways).
    expect((await api('GET', `/posts/${id}`, { token: writer.token })).status).toBe(404);
    const ctx = await browser.newContext({ viewport: DESKTOP });
    const writerPage = await ctx.newPage();
    await signIn(writerPage, writer);
    await writerPage.goto(`/posts/${id}`);
    await expect(writerPage.getByRole('heading', { name: NOT_FOUND_HEADING })).toBeVisible();
    await ctx.close();
    // After an unblock the post is back.
    expect((await api('DELETE', `/users/${writer.userId}/block`, { token: reader.token })).status).toBeLessThan(300);
    await page.goto(`/posts/${id}`);
    await expect(page.locator('article.post')).toBeVisible();
  });

  test('a post by an account that has been closed (deactivated) is the same 404 page', async ({ page }) => {
    const gone = await adult('pp-closed');
    const id = await createPost(gone, `Closed author ${RUN}`);
    await db().user.update({ where: { id: gone.userId }, data: { accountStatus: 'deactivated' } });
    await signIn(page, viewer);
    await page.goto(`/posts/${id}`);
    await expect(page.getByRole('heading', { name: NOT_FOUND_HEADING })).toBeVisible();
    expect((await api('GET', `/posts/${id}`, { token: viewer.token })).status).toBe(404);
  });
});

test.describe('the load error', () => {
  test('the post cannot be read: the error says so, "Try again" reads it again and the post appears', async ({ page }) => {
    const id = await createPost(author, `Retry post ${RUN}`);
    await signIn(page, viewer);
    await failReadOnce(page, new RegExp(`/posts/${id}$`), 500);
    await page.goto(`/posts/${id}`);
    const alert = page.getByRole('alert').filter({ hasText: 'Couldn’t load this post. Please try again shortly.' });
    await expect(alert).toBeVisible();
    await expect(page.locator('article.post')).toHaveCount(0);
    await alert.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByText(`Retry post ${RUN}`)).toBeVisible();
    await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t load this post' })).toHaveCount(0);
  });

  test('"Try again" on a post that has gone meanwhile ends on the 404 page', async ({ page }) => {
    const gone = await adult('pp-vanish');
    const id = await createPost(gone, `Vanishing ${RUN}`);
    await signIn(page, viewer);
    await failReadOnce(page, new RegExp(`/posts/${id}$`), 503);
    await page.goto(`/posts/${id}`);
    const alert = page.getByRole('alert').filter({ hasText: 'Couldn’t load this post' });
    await expect(alert).toBeVisible();
    expect((await api('DELETE', `/posts/${id}`, { token: gone.token })).status).toBe(204);
    await alert.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('heading', { name: NOT_FOUND_HEADING })).toBeVisible();
  });
});

test.describe('at 390 px', () => {
  test('the post, its comments and the form fit with no sideways scroll, and Back leaves the page', async ({ page }) => {
    const id = await createPost(author, `Phone post ${RUN} ${'long words '.repeat(12)}`);
    await createComment(viewer, id, `Phone comment ${RUN} ${'wordy '.repeat(20)}`);
    await page.setViewportSize(MOBILE);
    await signIn(page, viewer);
    await page.goto('/community');
    await page.goto(`/posts/${id}`);
    const card = page.locator('article.post');
    await expect(card).toBeVisible();
    await expect(card.getByText(`Phone comment ${RUN}`)).toBeVisible();
    await expect(card.getByRole('textbox', { name: 'Write a comment' })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await shot(page, 'j-post-mobile');
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page).toHaveURL(/\/community/);
  });
});
