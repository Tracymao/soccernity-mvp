import { test, expect, type Page } from '@playwright/test';
import { api, db } from '../support/helpers';
import { pngOfWidth } from '../support/media-fixtures';
import { URLS } from '../support/stack';
import {
  DESKTOP,
  MOBILE,
  RUN,
  adult,
  confirmedMinor,
  expectNoSidewaysScroll,
  expectTapTargets,
  pendingMinor,
  shot,
  signIn,
  type Verified,
  failOnce,
} from '../support/q5-community';

// Q5 (92-n): one Bants room on its own page, /banter/:roomId (BanterRoomPage). Real Chrome against the real API.
// Not repeated here: attachments in the room composer (spec 62), the creator's own controls (spec 46: deactivate,
// reactivate, topics), the create-a-room dialog (spec 63), staff reactivation (spec 64), and the open-forum basics of
// spec 45 (a non-member posts without joining). The room LIST (/banter) is only the way in.
// Rooms have two states only, active and inactive (Decision Log #357); there is no "closed" or "archived" room.
// Covered: signed out, loading, a room that does not exist, the load error with "Try again", the posts error with
// "Try again", the loaded room (name, description, topics, scope line), posting, the bookmark toggle, an inactive room
// (read, no post box and no bookmark button, and posting and joining are refused), a blocked person's posts, author
// pictures on room posts, an under-16 account, a restricted-pending 16-year-old, and the 390 px layout.

const PIC_HOST = 'https://media.q5-banter.test';
const noSuchId = '00000000-0000-4000-8000-0000000000bb';
const INACTIVE_SENTENCE = 'This Banter Room is not active right now. You can still read it, but posting, joining and changing topics are closed.';
// What the page shows where the post box was (founder decision 2026-12-29).
const INACTIVE_LINE = 'This room is not active. New posts are turned off.';
const UNDER_16 = "This isn't available for your account yet.";

// The next GET that matches `url` answers `status`, with the CORS headers a real answer carries so the page sees a real
// HTTP failure; every other request goes through to the real API.
async function failReadOnce(page: Page, url: RegExp, status = 500, recoverOn: RegExp = /try again/i): Promise<void> {
  return failOnce(page, url, status, recoverOn);
}

async function makeRoom(by: Verified, label: string, extra: Record<string, unknown> = {}): Promise<{ id: string; name: string }> {
  const name = `Q5 ${label} ${RUN} ${Date.now() % 100000}`;
  const res = await api('POST', '/banter-rooms', { token: by.token, body: { name, scopeType: 'topic', ...extra } });
  expect([200, 201]).toContain(res.status);
  return { id: res.body.id as string, name };
}

async function postInRoom(by: Verified, roomId: string, contentText: string): Promise<string> {
  const res = await api('POST', `/banter-rooms/${roomId}/posts`, { token: by.token, body: { contentText } });
  expect([200, 201]).toContain(res.status);
  return res.body.id as string;
}

async function open(page: Page, who: Verified, roomId: string): Promise<void> {
  await signIn(page, who);
  await page.goto(`/banter/${roomId}`);
}

async function setApprovedPicture(who: { userId: string }, name: string): Promise<string> {
  const url = `${PIC_HOST}/${name}.png`;
  await db().user.update({
    where: { id: who.userId },
    data: { avatarUrl: url, avatarKey: `profile-media/${who.userId}/${name}.png`, avatarStatus: 'approved' },
  });
  return url;
}

let creator: Verified;
let reader: Verified;

test.beforeAll(async () => {
  creator = await adult('bn-creator');
  reader = await adult('bn-reader');
});

test.describe('the room page: states', () => {
  test('signed out: the page asks to log in and shows no room', async ({ page }) => {
    const room = await makeRoom(creator, 'signedout');
    await page.setViewportSize(DESKTOP);
    await page.goto(`/banter/${room.id}`);
    await expect(page.getByText('Log in to view this room.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
    await expect(page.getByRole('heading', { name: room.name })).toHaveCount(0);
    await expect(page.getByPlaceholder(/say something to/i)).toHaveCount(0);
  });

  test('loading: the room shows "Loading room…" while the server is slow, then the room', async ({ page }) => {
    const room = await makeRoom(creator, 'loading');
    await page.setViewportSize(DESKTOP);
    await signIn(page, reader);
    await page.route(new RegExp(`/banter-rooms/${room.id}$`), async (route) => {
      if (route.request().method() === 'GET') await new Promise((r) => setTimeout(r, 2500));
      await route.continue();
    });
    await page.goto(`/banter/${room.id}`);
    await expect(page.getByText('Loading room…')).toBeVisible();
    await expect(page.getByRole('heading', { name: room.name })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Loading room…')).toHaveCount(0);
  });

  test('a room that does not exist: "Room not found." with a way back to all rooms', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await open(page, reader, noSuchId);
    await expect(page.getByText('Room not found.')).toBeVisible();
    const back = page.getByRole('link', { name: 'Back to all rooms' });
    await expect(back).toHaveAttribute('href', '/banter');
    await expect(page.getByPlaceholder(/say something to/i)).toHaveCount(0);
    await back.click();
    await expect(page).toHaveURL(/\/banter$/);
  });

  test('an id that is not a room id at all is also "Room not found."', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await open(page, reader, `not-a-room-${RUN}`);
    await expect(page.getByText('Room not found.')).toBeVisible();
    await expect(page.getByText(/couldn’t load this room/i)).toHaveCount(0);
  });

  test('the room cannot be read: the error line and "Try again", which then loads the room', async ({ page }) => {
    const room = await makeRoom(creator, 'loaderr');
    await page.setViewportSize(DESKTOP);
    await signIn(page, reader);
    await failReadOnce(page, new RegExp(`/banter-rooms/${room.id}$`), 500);
    await page.goto(`/banter/${room.id}`);
    await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t load this room. Please try again shortly.' })).toBeVisible();
    await expect(page.getByRole('link', { name: '← Bants' })).toBeVisible();
    await shot(page, 'n-room-load-error');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('heading', { name: room.name })).toBeVisible();
    await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t load this room' })).toHaveCount(0);
  });

  test('the posts cannot be read: the room still shows, the posts say so with "Try again", which then shows them', async ({ page }) => {
    const room = await makeRoom(creator, 'feederr');
    const text = `Feed error post ${RUN} ${Date.now()}`;
    await postInRoom(creator, room.id, text);
    await page.setViewportSize(DESKTOP);
    await signIn(page, reader);
    await failReadOnce(page, new RegExp(`/banter-rooms/${room.id}/posts`), 500);
    await page.goto(`/banter/${room.id}`);
    await expect(page.getByRole('heading', { name: room.name })).toBeVisible();
    await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t load this room’s posts.' })).toBeVisible();
    // The composer still works while the posts are down.
    await expect(page.getByPlaceholder(/say something to/i)).toBeEnabled();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByText(text)).toBeVisible();
    await expect(page.getByText('Couldn’t load this room’s posts.')).toHaveCount(0);
  });

  test('"Try again" after the room was removed answers "Room not found."', async ({ page }) => {
    const room = await makeRoom(creator, 'vanish');
    await page.setViewportSize(DESKTOP);
    await signIn(page, reader);
    await failReadOnce(page, new RegExp(`/banter-rooms/${room.id}$`), 500);
    await page.goto(`/banter/${room.id}`);
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
    await db().banterRoom.delete({ where: { id: room.id } });
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByText('Room not found.')).toBeVisible();
  });
});

test.describe('the room page: reading and posting', () => {
  test('an active room: back link, name, description, scope line, read-only topics, bookmark, empty feed, composer', async ({ page }) => {
    const description = `A room for QA talk ${RUN}`;
    const room = await makeRoom(creator, 'read', { description });
    const topic = await api('POST', `/banter-rooms/${room.id}/topics`, { token: creator.token, body: { names: [`QA Topic ${RUN}`] } });
    expect([200, 201]).toContain(topic.status);
    await page.setViewportSize(DESKTOP);
    await open(page, reader, room.id);

    await expect(page.getByRole('link', { name: '← Bants' })).toHaveAttribute('href', '/banter');
    await expect(page.getByRole('heading', { level: 1, name: room.name })).toBeVisible();
    await expect(page.locator('.banter-room-page__description')).toHaveText(description);
    await expect(page.locator('.banter-room-page__meta')).toHaveText(/^Topic\s·\s\d+ members?$/);
    await expect(page.getByRole('list', { name: 'Topics' }).getByText(`QA Topic ${RUN}`)).toBeVisible();
    await expect(page.locator('.banter-room-page__inactive-pill')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Add to My Bants' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Room feed' })).toBeVisible();
    await expect(page.getByText('No posts in this room yet.')).toBeVisible();
    const composer = page.getByPlaceholder(`Say something to ${room.name}…`);
    await expect(composer).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Post', exact: true })).toBeDisabled();
    // Someone who did not make the room has no creator controls on it (the controls themselves are spec 46).
    await expect(page.getByRole('button', { name: /deactivate/i })).toHaveCount(0);
    await shot(page, 'n-room-desktop');

    await page.getByRole('link', { name: '← Bants' }).click();
    await expect(page).toHaveURL(/\/banter$/);
  });

  test('a room without a description shows no description line', async ({ page }) => {
    const room = await makeRoom(creator, 'nodesc');
    await page.setViewportSize(DESKTOP);
    await open(page, reader, room.id);
    await expect(page.getByRole('heading', { level: 1, name: room.name })).toBeVisible();
    await expect(page.locator('.banter-room-page__description')).toHaveCount(0);
    await expect(page.getByRole('list', { name: 'Topics' })).toHaveCount(0);
  });

  test('posting: Post stays off for blank text, the post goes to the top with its room line, and survives a reload', async ({ page }) => {
    const room = await makeRoom(creator, 'posting');
    await page.setViewportSize(DESKTOP);
    await open(page, reader, room.id);
    const composer = page.getByPlaceholder(/say something to/i);
    const post = page.getByRole('button', { name: 'Post', exact: true });

    await composer.fill('   ');
    await expect(post).toBeDisabled();
    // The box takes at most 3000 characters.
    await composer.fill('x'.repeat(3100));
    expect((await composer.inputValue()).length).toBe(3000);

    const first = `First in the room ${RUN} ${Date.now()}`;
    const second = `Second in the room ${RUN} ${Date.now()}`;
    await composer.fill(first);
    await expect(post).toBeEnabled();
    await post.click();
    await expect(page.getByText(first)).toBeVisible();
    await expect(composer).toHaveValue('');
    await composer.fill(second);
    await post.click();
    await expect(page.getByText(second)).toBeVisible();

    const cards = page.locator('article.post');
    await expect(cards).toHaveCount(2);
    await expect(cards.nth(0)).toContainText(second);
    await expect(cards.nth(1)).toContainText(first);
    await expect(cards.nth(0)).toContainText('Posted in a Banter Room');
    // The reader's own post: the author's name is plain text, not a link (a link is for somebody else's post).
    await expect(cards.nth(0).locator('.post__author')).toBeVisible();
    await expect(cards.nth(0).locator('a.post__author--link')).toHaveCount(0);

    // Data effects: both posts belong to the room and to this person; the room feed from the API agrees.
    const rows = await db().post.findMany({ where: { banterRoomId: room.id }, orderBy: { sequence: 'desc' } });
    expect(rows.map((r: { contentText: string }) => r.contentText)).toEqual([second, first]);
    expect(rows.every((r: { authorId: string }) => r.authorId === reader.userId)).toBe(true);
    const feed = await api('GET', `/banter-rooms/${room.id}/posts`, { token: reader.token });
    expect(feed.status).toBe(200);
    expect((feed.body.items as Array<{ contentText: string }>).map((p) => p.contentText)).toEqual([second, first]);

    await page.reload();
    await expect(page.locator('article.post').nth(0)).toContainText(second);
    await expect(page.locator('article.post').nth(1)).toContainText(first);
  });

  test('a long room feed shows the newest 20 first and "Load more posts" adds the rest, without repeats', async ({ page }) => {
    const room = await makeRoom(creator, 'paging');
    const texts: string[] = [];
    for (let i = 1; i <= 23; i++) {
      const t = `Paged post ${String(i).padStart(2, '0')} ${RUN}`;
      texts.push(t);
      await postInRoom(creator, room.id, t);
    }
    await page.setViewportSize(DESKTOP);
    await open(page, reader, room.id);
    await expect(page.locator('article.post')).toHaveCount(20);
    await expect(page.locator('article.post').nth(0)).toContainText(texts[22]);
    await expect(page.getByText(texts[0], { exact: false })).toHaveCount(0);
    await page.getByRole('button', { name: 'Load more posts' }).click();
    await expect(page.locator('article.post')).toHaveCount(23);
    await expect(page.getByText(texts[0])).toBeVisible();
    await expect(page.getByRole('button', { name: 'Load more posts' })).toHaveCount(0);
  });

  test('the bookmark: "Add to My Bants" becomes "In My Bants", the member count follows, and it undoes', async ({ page }) => {
    const room = await makeRoom(creator, 'bookmark');
    await page.setViewportSize(DESKTOP);
    await open(page, reader, room.id);
    const before = await db().banterRoomMember.count({ where: { banterRoomId: room.id } });
    const meta = page.locator('.banter-room-page__meta');
    await expect(meta).toContainText(`${before} member`);

    await page.getByRole('button', { name: 'Add to My Bants' }).click();
    const saved = page.getByRole('button', { name: 'In My Bants' });
    await expect(saved).toBeVisible();
    await expect(saved).toHaveAttribute('aria-pressed', 'true');
    await expect(meta).toContainText(`${before + 1} member`);
    expect(await db().banterRoomMember.count({ where: { banterRoomId: room.id, userId: reader.userId } })).toBe(1);

    await page.reload();
    await expect(page.getByRole('button', { name: 'In My Bants' })).toBeVisible();
    const mine = await api('GET', '/banter-rooms/mine', { token: reader.token });
    expect(mine.status).toBe(200);
    expect((mine.body.items as Array<{ id: string }>).some((r) => r.id === room.id)).toBe(true);

    await page.getByRole('button', { name: 'In My Bants' }).click();
    await expect(page.getByRole('button', { name: 'Add to My Bants' })).toBeVisible();
    await expect(meta).toContainText(`${before} member`);
    expect(await db().banterRoomMember.count({ where: { banterRoomId: room.id, userId: reader.userId } })).toBe(0);
  });

  test('a failed bookmark shows the server’s sentence and changes nothing', async ({ page }) => {
    const room = await makeRoom(creator, 'bookmarkerr');
    await page.setViewportSize(DESKTOP);
    await open(page, reader, room.id);
    await page.route(new RegExp(`/banter-rooms/${room.id}/join$`), (route) => {
      if (route.request().method() === 'OPTIONS') return route.continue();
      return route.fulfill({
        status: 500,
        headers: { 'access-control-allow-origin': URLS.web, 'access-control-allow-credentials': 'true', 'content-type': 'application/json' },
        body: JSON.stringify({ message: 'QA forced failure' }),
      });
    });
    await page.getByRole('button', { name: 'Add to My Bants' }).click();
    await expect(page.locator('.banter-join__error')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add to My Bants' })).toBeEnabled();
    expect(await db().banterRoomMember.count({ where: { banterRoomId: room.id, userId: reader.userId } })).toBe(0);
  });

  test('a refused post keeps the words in the box and says so; the next post goes through', async ({ page }) => {
    const room = await makeRoom(creator, 'refused');
    await page.setViewportSize(DESKTOP);
    await open(page, reader, room.id);
    let refuse = true;
    await page.route(new RegExp(`/banter-rooms/${room.id}/posts$`), (route) => {
      if (route.request().method() !== 'POST' || !refuse) return route.continue();
      refuse = false;
      return route.fulfill({
        status: 500,
        headers: { 'access-control-allow-origin': URLS.web, 'access-control-allow-credentials': 'true', 'content-type': 'application/json' },
        body: JSON.stringify({ message: 'QA forced failure' }),
      });
    });
    const text = `Kept words ${RUN} ${Date.now()}`;
    const composer = page.getByPlaceholder(/say something to/i);
    await composer.fill(text);
    await page.getByRole('button', { name: 'Post', exact: true }).click();
    await expect(page.locator('.banter-room-composer__error')).toBeVisible();
    await expect(composer).toHaveValue(text);
    expect(await db().post.count({ where: { banterRoomId: room.id } })).toBe(0);
    await page.getByRole('button', { name: 'Post', exact: true }).click();
    await expect(page.getByText(text)).toBeVisible();
    await expect(page.locator('.banter-room-composer__error')).toHaveCount(0);
    await expect.poll(() => db().post.count({ where: { banterRoomId: room.id } })).toBe(1);
  });
});

test.describe('an inactive room', () => {
  test('is still readable, shows its status, offers no post box or bookmark, and refuses posting and joining with the server’s own sentence', async ({ page }) => {
    const room = await makeRoom(creator, 'inactive');
    const earlier = `Said before it went quiet ${RUN}`;
    await postInRoom(creator, room.id, earlier);
    // The page is opened while the room is active and the room is then switched off: pressing the button that was
    // already there shows the server's refusal, and the page updates in place (FX19) with the refusal still on it.
    await page.setViewportSize(DESKTOP);
    await open(page, reader, room.id);
    await expect(page.getByRole('button', { name: 'Add to My Bants' })).toBeVisible();
    const off = await api('PATCH', `/banter-rooms/${room.id}/status`, { token: creator.token, body: { status: 'inactive' } });
    expect(off.status).toBe(200);
    await page.getByRole('button', { name: 'Add to My Bants' }).click();
    await expect(page.locator('.banter-join__error')).toHaveText(INACTIVE_SENTENCE);
    await expect(page.getByRole('button', { name: /My Bants/ })).toHaveCount(0);
    await expect(page.locator('.banter-room-page__inactive-pill')).toHaveText('Inactive');
    await expect(page.locator('.banter-join__error')).toHaveText(INACTIVE_SENTENCE);
    expect(await db().banterRoomMember.count({ where: { banterRoomId: room.id, userId: reader.userId } })).toBe(0);

    // Loaded again, the page offers no bookmark at all.
    await page.reload();
    await expect(page.locator('.banter-room-page__inactive-pill')).toHaveText('Inactive');
    await expect(page.getByRole('img', { name: 'Inactive room' })).toBeVisible();
    await expect(page.getByText(earlier)).toBeVisible();

    const text = `Late post ${RUN} ${Date.now()}`;
    // No box for a new post: the page says why instead. The API checks below prove the server still refuses one.
    await expect(page.getByText(INACTIVE_LINE)).toBeVisible();
    await expect(page.getByPlaceholder(/say something to/i)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Post', exact: true })).toHaveCount(0);

    await expect(page.getByRole('button', { name: /My Bants/ })).toHaveCount(0);
    const join = await api('POST', `/banter-rooms/${room.id}/join`, { token: reader.token });
    expect(join.status).toBe(403);
    expect(join.body.message).toBe(INACTIVE_SENTENCE);
    expect(await db().banterRoomMember.count({ where: { banterRoomId: room.id, userId: reader.userId } })).toBe(0);

    // The API says the same, whichever way the post is sent.
    const viaRoom = await api('POST', `/banter-rooms/${room.id}/posts`, { token: reader.token, body: { contentText: text } });
    expect(viaRoom.status).toBe(403);
    expect(viaRoom.body.message).toBe(INACTIVE_SENTENCE);
    const viaPosts = await api('POST', '/posts', { token: reader.token, body: { contentText: text, banterRoomId: room.id } });
    expect(viaPosts.status).toBe(403);
    expect(await db().post.count({ where: { banterRoomId: room.id, contentText: text } })).toBe(0);
    await shot(page, 'n-room-inactive');

    // Reactivating opens it again (the button for it is spec 46; this uses the same endpoint).
    const on = await api('PATCH', `/banter-rooms/${room.id}/status`, { token: creator.token, body: { status: 'active' } });
    expect(on.status).toBe(200);
    await page.reload();
    await expect(page.locator('.banter-room-page__inactive-pill')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Add to My Bants' })).toBeVisible();
    await page.getByPlaceholder(/say something to/i).fill(text);
    await page.getByRole('button', { name: 'Post', exact: true }).click();
    await expect(page.getByText(text)).toBeVisible();
  });
});

test.describe('who is in the room feed', () => {
  test('a person you blocked and a person who blocked you do not show in the room feed; unblocking brings them back', async ({ page }) => {
    const me = await adult('bn-blk-me');
    const blockedByMe = await adult('bn-blk-a');
    const blocksMe = await adult('bn-blk-b');
    const room = await makeRoom(creator, 'blocks');
    const mine = `Blocked by me ${RUN} ${Date.now()}`;
    const theirs = `Blocks me ${RUN} ${Date.now()}`;
    const plain = `Plain post ${RUN} ${Date.now()}`;
    await postInRoom(blockedByMe, room.id, mine);
    await postInRoom(blocksMe, room.id, theirs);
    await postInRoom(creator, room.id, plain);
    expect((await api('POST', `/users/${blockedByMe.userId}/block`, { token: me.token, body: {} })).status).toBeLessThan(300);
    expect((await api('POST', `/users/${me.userId}/block`, { token: blocksMe.token, body: {} })).status).toBeLessThan(300);

    await page.setViewportSize(DESKTOP);
    await open(page, me, room.id);
    await expect(page.getByText(plain)).toBeVisible();
    await expect(page.getByText(mine)).toHaveCount(0);
    await expect(page.getByText(theirs)).toHaveCount(0);
    const feed = await api('GET', `/banter-rooms/${room.id}/posts`, { token: me.token });
    expect((feed.body.items as Array<{ contentText: string }>).map((p) => p.contentText)).toEqual([plain]);

    const unblock = await api('DELETE', `/users/${blockedByMe.userId}/block`, { token: me.token });
    expect(unblock.status).toBeLessThan(300);
    await page.reload();
    await expect(page.getByText(mine)).toBeVisible();
    await expect(page.getByText(theirs)).toHaveCount(0);
  });

  test('author pictures on room posts: an approved one shows, pending and none are the silhouette', async ({ page }) => {
    const withPic = await adult('bn-pic-ok');
    const pending = await adult('bn-pic-pe');
    const none = await adult('bn-pic-no');
    const url = await setApprovedPicture(withPic, `bn-ok-${RUN}`);
    await db().user.update({
      where: { id: pending.userId },
      data: {
        avatarUrl: `${PIC_HOST}/bn-pe-${RUN}.png`,
        avatarKey: `private-profile/${pending.userId}/bn-pe-${RUN}.png`,
        avatarStatus: 'pending',
      },
    });
    const room = await makeRoom(creator, 'pictures');
    const t = { ok: `Pic ok ${RUN}`, pe: `Pic pending ${RUN}`, no: `Pic none ${RUN}` };
    await postInRoom(withPic, room.id, t.ok);
    await postInRoom(pending, room.id, t.pe);
    await postInRoom(none, room.id, t.no);

    await page.route(`${PIC_HOST}/**`, (route) => route.fulfill({ status: 200, contentType: 'image/png', body: pngOfWidth(24) }));
    await page.setViewportSize(DESKTOP);
    await open(page, reader, room.id);
    const card = (text: string) => page.locator('article.post', { hasText: text });
    await expect(card(t.ok).locator('.post__avatar img.sn-avatar-picture')).toHaveAttribute('src', url);
    for (const text of [t.pe, t.no]) {
      await expect(card(text).locator('.post__avatar .sn-default-avatar')).toBeVisible();
      await expect(card(text).locator('.post__avatar img')).toHaveCount(0);
    }
    await shot(page, 'n-room-avatars');
  });

  test('a post in the room can be liked and commented on from the room page', async ({ page }) => {
    const room = await makeRoom(creator, 'engage');
    const text = `Engage post ${RUN} ${Date.now()}`;
    const postId = await postInRoom(creator, room.id, text);
    await page.setViewportSize(DESKTOP);
    await open(page, reader, room.id);
    const card = page.locator('article.post', { hasText: text });
    await card.getByRole('button', { name: /like/i }).first().click();
    await expect.poll(() => db().like.count({ where: { postId, userId: reader.userId } })).toBe(1);
    await card.getByRole('button', { name: /comment/i }).first().click();
    const comment = `Room comment ${RUN} ${Date.now()}`;
    await card.getByRole('textbox').fill(comment);
    await card.getByRole('button', { name: 'Reply' }).click();
    await expect(page.getByText(comment)).toBeVisible();
    expect(await db().comment.count({ where: { postId, authorId: reader.userId } })).toBe(1);
  });
});

test.describe('young accounts', () => {
  test('an under-16 account is told this is not available, with no "Try again" and no composer', async ({ page }) => {
    const young = await confirmedMinor('bn-u16', 14);
    const room = await makeRoom(creator, 'under16');
    await page.setViewportSize(DESKTOP);
    await open(page, young, room.id);
    await expect(page.getByRole('alert').filter({ hasText: UNDER_16 })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
    await expect(page.getByPlaceholder(/say something to/i)).toHaveCount(0);
    const read = await api('GET', `/banter-rooms/${room.id}`, { token: young.token });
    expect(read.status).toBe(403);
    const write = await api('POST', `/banter-rooms/${room.id}/posts`, { token: young.token, body: { contentText: 'hello' } });
    expect(write.status).toBe(403);
    expect(await db().post.count({ where: { banterRoomId: room.id, authorId: young.userId } })).toBe(0);
  });

  test('a confirmed 16-year-old has the full room: reads, posts and bookmarks', async ({ page }) => {
    const sixteen = await confirmedMinor('bn-s16', 16);
    const room = await makeRoom(creator, 'sixteen');
    await page.setViewportSize(DESKTOP);
    await open(page, sixteen, room.id);
    const text = `Sixteen says hi ${RUN}`;
    await page.getByPlaceholder(/say something to/i).fill(text);
    await page.getByRole('button', { name: 'Post', exact: true }).click();
    await expect(page.getByText(text)).toBeVisible();
    await page.getByRole('button', { name: 'Add to My Bants' }).click();
    await expect(page.getByRole('button', { name: 'In My Bants' })).toBeVisible();
    expect(await db().banterRoomMember.count({ where: { banterRoomId: room.id, userId: sixteen.userId } })).toBe(1);
  });

  test('a 16-year-old whose guardian has not confirmed reads the room, but posting and bookmarking send them to the consent status', async ({ page }) => {
    const waiting = await pendingMinor('bn-p16', 16);
    const room = await makeRoom(creator, 'pending');
    const seen = `Readable post ${RUN}`;
    await postInRoom(creator, room.id, seen);
    await page.setViewportSize(DESKTOP);
    await open(page, waiting, room.id);
    await expect(page.getByText(seen)).toBeVisible();

    await page.getByPlaceholder(/say something to/i).fill(`Not allowed ${RUN}`);
    await page.getByRole('button', { name: 'Post', exact: true }).click();
    const refused = page.locator('.banter-room-composer__error');
    await expect(refused).toContainText('Your account is restricted pending guardian consent, so you can’t post in this room yet.');
    await expect(refused.getByRole('link', { name: 'Check your consent status' })).toHaveAttribute('href', '/guardian-consent');

    await page.getByRole('button', { name: 'Add to My Bants' }).click();
    await expect(page.locator('.banter-join__error')).toContainText('so you can’t add rooms to My Bants yet.');
    expect(await db().post.count({ where: { banterRoomId: room.id, authorId: waiting.userId } })).toBe(0);
    expect(await db().banterRoomMember.count({ where: { banterRoomId: room.id, userId: waiting.userId } })).toBe(0);
    const api403 = await api('POST', `/banter-rooms/${room.id}/posts`, { token: waiting.token, body: { contentText: 'x' } });
    expect(api403.status).toBe(403);
    expect(api403.body.code).toBe('guardian_consent_pending');
  });
});

test.describe('the room page on a phone', () => {
  test('390 px: the room, its posts and its states fit the screen and the controls are easy to hit', async ({ page }) => {
    const room = await makeRoom(creator, 'phone', { description: `Phone room ${RUN} with a rather longer description so it has to wrap onto more than one line on a narrow screen.` });
    await postInRoom(creator, room.id, `Phone post ${RUN} ${'long words '.repeat(30)}`);
    await page.setViewportSize(MOBILE);
    await open(page, reader, room.id);
    await expect(page.getByRole('heading', { level: 1, name: room.name })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectTapTargets(page.getByRole('button', { name: 'Add to My Bants' }));
    await expectTapTargets(page.getByRole('button', { name: 'Post', exact: true }));
    const composerBox = await page.getByPlaceholder(/say something to/i).boundingBox();
    expect(composerBox!.x).toBeGreaterThanOrEqual(0);
    expect(composerBox!.x + composerBox!.width).toBeLessThanOrEqual(MOBILE.width);
    await shot(page, 'n-room-mobile');

    // Posting on the phone.
    const text = `Phone says ${RUN} ${Date.now()}`;
    await page.getByPlaceholder(/say something to/i).fill(text);
    await page.getByRole('button', { name: 'Post', exact: true }).click();
    await expect(page.getByText(text)).toBeVisible();
    await expectNoSidewaysScroll(page);
  });

  test('390 px: not found, load error and inactive room also fit', async ({ page }) => {
    const room = await makeRoom(creator, 'phonestates');
    await page.setViewportSize(MOBILE);
    await open(page, reader, noSuchId);
    await expect(page.getByText('Room not found.')).toBeVisible();
    await expectNoSidewaysScroll(page);

    await failReadOnce(page, new RegExp(`/banter-rooms/${room.id}$`), 500);
    await page.goto(`/banter/${room.id}`);
    await expect(page.getByText('Couldn’t load this room. Please try again shortly.')).toBeVisible();
    await expectTapTargets(page.getByRole('button', { name: 'Try again' }));
    await expectNoSidewaysScroll(page);

    await api('PATCH', `/banter-rooms/${room.id}/status`, { token: creator.token, body: { status: 'inactive' } });
    await page.goto(`/banter/${room.id}`);
    await expect(page.locator('.banter-room-page__inactive-pill')).toBeVisible();
    await expectNoSidewaysScroll(page);
  });
});
