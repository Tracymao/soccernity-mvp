import { test, expect, type Locator, type Page } from '@playwright/test';
import { api, db } from '../support/helpers';
import { pngOfWidth } from '../support/media-fixtures';
import { addClub, member as clubMember } from '../support/clubs-q5';
import { URLS } from '../support/stack';
import {
  DESKTOP,
  MOBILE,
  RUN,
  adult,
  confirmedMinor,
  createComment,
  createPost,
  expectNoSidewaysScroll,
  follow,
  shot,
  signIn,
  type Verified,
} from '../support/q5-community';

// Q5 (92-m): the default silhouette avatar and approved author pictures wherever they show (Decision Log #932 default
// avatar, #934 pictures on lists, #935 a private profile keeps its approved picture). Real Chrome against the real API.
// The rule under test is ONE rule everywhere: a picture shows only when it is approved and published; a pending, rejected,
// missing or unloadable one is the silhouette; a private profile and a confirmed under-18 follow the same rule.
// Places: feed posts, comments, the post box, club and group member rows, follow requests, past-contest winners.
// Places that must NOT draw pictures (#934): People search, Suggested, the Messages lists (silhouette even with a picture).
// Not covered here: the Final-week carousel tile (needs the final-week clock; see the Contest specs 16 and 17).

const PIC_HOST = 'https://media.q5-avatars.test';

type Kind = 'approved' | 'pending' | 'rejected';

// The row exactly as the picture review writes it. The bytes come from a browser-side stand-in for the media host.
async function setPicture(who: { userId: string }, kind: Kind, name: string): Promise<string> {
  const url = `${PIC_HOST}/${name}.png`;
  const prefix = kind === 'approved' ? 'profile-media' : 'private-profile';
  await db().user.update({
    where: { id: who.userId },
    data: {
      avatarUrl: url,
      avatarKey: `${prefix}/${who.userId}/${name}.png`,
      avatarStatus: kind,
      ...(kind === 'rejected' ? { avatarRejectionReason: 'QA reason' } : {}),
    },
  });
  return url;
}
async function serveMedia(page: Page): Promise<void> {
  await page.route(`${PIC_HOST}/**`, (route) =>
    route.request().url().includes('broken')
      ? route.fulfill({ status: 404, body: '' })
      : route.fulfill({ status: 200, contentType: 'image/png', body: pngOfWidth(24) }),
  );
}

async function expectPicture(scope: Locator, avatar: string, url: string): Promise<void> {
  await expect(scope.locator(`${avatar} img.sn-avatar-picture`)).toHaveAttribute('src', url);
  await expect(scope.locator(`${avatar} .sn-default-avatar`)).toHaveCount(0);
}
async function expectSilhouette(scope: Locator, avatar: string): Promise<void> {
  await expect(scope.locator(`${avatar} .sn-default-avatar`)).toBeVisible();
  await expect(scope.locator(`${avatar} img`)).toHaveCount(0);
}

/** One account for each picture state, all followed by `viewer`, each with one post. */
async function authors(viewer: Verified, label: string) {
  const people = {
    approved: await adult(`${label}-ok`),
    pending: await adult(`${label}-pe`),
    rejected: await adult(`${label}-re`),
    none: await adult(`${label}-no`),
    broken: await adult(`${label}-br`),
  };
  const urls = {
    approved: await setPicture(people.approved, 'approved', `${label}-approved`),
    pending: await setPicture(people.pending, 'pending', `${label}-pending`),
    rejected: await setPicture(people.rejected, 'rejected', `${label}-rejected`),
    broken: await setPicture(people.broken, 'approved', `${label}-broken`),
  };
  const texts: Record<keyof typeof people, string> = {
    approved: `Post approved ${label} ${RUN}`,
    pending: `Post pending ${label} ${RUN}`,
    rejected: `Post rejected ${label} ${RUN}`,
    none: `Post none ${label} ${RUN}`,
    broken: `Post broken ${label} ${RUN}`,
  };
  for (const key of Object.keys(people) as Array<keyof typeof people>) {
    await follow(viewer, people[key]);
    await createPost(people[key], texts[key]);
  }
  return { people, urls, texts };
}

test.describe('feed posts and comments', () => {
  test('the feed: an approved picture beside the author, the silhouette for everyone else (desktop)', async ({ page }) => {
    const viewer = await adult('av-feed-v');
    const { people, urls, texts } = await authors(viewer, 'avf');

    // The server decides: only the approved author carries a picture.
    const feed = await api('GET', '/posts/feed', { token: viewer.token });
    expect(feed.status).toBe(200);
    const byAuthor = new Map<string, { picture?: { url: string } | null }>(
      (feed.body.items as Array<{ authorId: string; author: { picture?: { url: string } | null } }>).map((p) => [p.authorId, p.author]),
    );
    expect(byAuthor.get(people.approved.userId)?.picture?.url).toBe(urls.approved);
    for (const key of ['pending', 'rejected', 'none'] as const) {
      expect(byAuthor.get(people[key].userId)?.picture ?? null).toBeNull();
    }

    await serveMedia(page);
    await signIn(page, viewer);
    await page.goto('/community');
    const card = (key: keyof typeof texts) => page.locator('article.post', { hasText: texts[key] });
    await expectPicture(card('approved'), '.post__avatar', urls.approved);
    await expectSilhouette(card('pending'), '.post__avatar');
    await expectSilhouette(card('rejected'), '.post__avatar');
    await expectSilhouette(card('none'), '.post__avatar');
    // An approved picture whose file cannot be loaded falls back to the silhouette (no broken-image icon).
    await expectSilhouette(card('broken'), '.post__avatar');
    await shot(page, 'm-feed-desktop');
  });

  test('the same feed at 390 px: the same pictures, each inside its circle, no sideways scroll', async ({ page }) => {
    const viewer = await adult('av-feedm-v');
    const { urls, texts } = await authors(viewer, 'avm');
    await page.setViewportSize(MOBILE);
    await serveMedia(page);
    await signIn(page, viewer);
    await page.goto('/community');
    const approved = page.locator('article.post', { hasText: texts.approved });
    await expectPicture(approved, '.post__avatar', urls.approved);
    await expectSilhouette(page.locator('article.post', { hasText: texts.none }), '.post__avatar');
    // The picture is drawn inside the circle the post already has.
    const circle = await approved.locator('.post__avatar').boundingBox();
    const image = await approved.locator('.post__avatar img').boundingBox();
    expect(circle && image).toBeTruthy();
    expect(image!.width).toBeLessThanOrEqual(circle!.width + 1);
    expect(image!.height).toBeLessThanOrEqual(circle!.height + 1);
    await expectNoSidewaysScroll(page);
    await shot(page, 'm-feed-mobile');
  });

  test('comments: each commenter’s own state, on the post page and in the feed', async ({ page }) => {
    const owner = await adult('av-cmt-o');
    const viewer = await adult('av-cmt-v');
    const approved = await adult('av-cmt-ok');
    const pending = await adult('av-cmt-pe');
    const none = await adult('av-cmt-no');
    const urlOk = await setPicture(approved, 'approved', 'cmt-approved');
    await setPicture(pending, 'pending', 'cmt-pending');
    const text = `Comment avatars ${RUN}`;
    const postId = await createPost(owner, text);
    await createComment(approved, postId, `by approved ${RUN}`);
    await createComment(pending, postId, `by pending ${RUN}`);
    await createComment(none, postId, `by none ${RUN}`);
    await follow(viewer, owner);

    await serveMedia(page);
    await signIn(page, viewer);
    await page.goto(`/posts/${postId}`);
    const row = (t: string) => page.locator('.comment', { hasText: t });
    await expectPicture(row(`by approved ${RUN}`), '.comment__avatar', urlOk);
    await expectSilhouette(row(`by pending ${RUN}`), '.comment__avatar');
    await expectSilhouette(row(`by none ${RUN}`), '.comment__avatar');
    await shot(page, 'm-comments-desktop');

    // The feed opens the same thread.
    await page.goto('/community');
    const card = page.locator('article.post', { hasText: text });
    await card.getByRole('button', { name: /3 comments/ }).click();
    await expectPicture(card.locator('.comment', { hasText: `by approved ${RUN}` }), '.comment__avatar', urlOk);
    await expectSilhouette(card.locator('.comment', { hasText: `by pending ${RUN}` }), '.comment__avatar');
  });

  test('a private profile keeps its approved picture on its comments and posts (Decision Log #935)', async ({ page }) => {
    const owner = await adult('av-prv-o');
    const priv = await adult('av-prv-p');
    const viewer = await adult('av-prv-v');
    const url = await setPicture(priv, 'approved', 'prv-approved');
    expect((await api('PATCH', '/users/me/settings', { token: priv.token, body: { isProfilePublic: false } })).status).toBe(200);
    const postId = await createPost(owner, `Public post ${RUN}`);
    await createComment(priv, postId, `private commenter ${RUN}`);
    await serveMedia(page);
    await signIn(page, viewer);
    await page.goto(`/posts/${postId}`);
    await expectPicture(page.locator('.comment', { hasText: `private commenter ${RUN}` }), '.comment__avatar', url);
    // The same person's own post, once followed, carries the picture too.
    await follow(viewer, priv);
    const own = await createPost(priv, `Private author post ${RUN}`);
    await page.goto(`/posts/${own}`);
    await expectPicture(page.locator('article.post'), '.post__avatar', url);
  });

  test('a confirmed under-18 follows the same rule: approved shows, no special case for age', async ({ page }) => {
    const minor = await confirmedMinor('av-min', 17);
    const viewer = await adult('av-min-v');
    const url = await setPicture(minor, 'approved', 'min-approved');
    const postId = await createPost(minor, `Minor post ${RUN}`);
    await serveMedia(page);
    await signIn(page, viewer);
    await page.goto(`/posts/${postId}`);
    await expectPicture(page.locator('article.post'), '.post__avatar', url);
  });

  test('your own post box: your approved picture, or the silhouette when you have none or it is pending', async ({ page }) => {
    const withPicture = await adult('av-own-ok');
    const pending = await adult('av-own-pe');
    const none = await adult('av-own-no');
    const url = await setPicture(withPicture, 'approved', 'own-approved');
    await setPicture(pending, 'pending', 'own-pending');
    await serveMedia(page);

    await signIn(page, withPicture);
    await page.goto('/community');
    await expectPicture(page.locator('.composer'), '.composer__avatar', url);
    await page.context().clearCookies();

    await page.goto('/login');
    await signIn(page, none);
    await page.goto('/community');
    await expectSilhouette(page.locator('.composer'), '.composer__avatar');
    await page.context().clearCookies();

    await page.goto('/login');
    await signIn(page, pending);
    await page.goto('/community');
    await expectSilhouette(page.locator('.composer'), '.composer__avatar');
  });
});

test.describe('member rows', () => {
  test('group members: a member sees each member’s approved picture or the silhouette; a stranger sees the quiet line, no rows', async ({ page, browser }) => {
    const creator = await adult('av-grp-c');
    const viewer = await adult('av-grp-v');
    const withPic = await adult('av-grp-ok');
    const pending = await adult('av-grp-pe');
    const none = await adult('av-grp-no');
    const url = await setPicture(withPic, 'approved', 'grp-approved');
    await setPicture(pending, 'pending', 'grp-pending');
    const created = await api('POST', '/community-groups', { token: creator.token, body: { name: `QA avatars ${RUN}`, city: `Avatarville ${RUN}` } });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const groupId = created.body.id as string;
    for (const who of [viewer, withPic, pending, none]) {
      expect([200, 201]).toContain((await api('POST', `/community-groups/${groupId}/join`, { token: who.token })).status);
    }
    await serveMedia(page);
    await signIn(page, viewer);
    await page.goto(`/groups/${groupId}`);
    const row = (who: Verified) => page.locator('li.groups-roster__row', { hasText: who.username });
    await expectPicture(row(withPic), '.groups-roster__avatar', url);
    await expectSilhouette(row(pending), '.groups-roster__avatar');
    await expectSilhouette(row(none), '.groups-roster__avatar');
    await shot(page, 'm-group-members');

    // Someone who has not joined sees no roster at all.
    const stranger = await adult('av-grp-s');
    const ctx = await browser.newContext({ viewport: DESKTOP });
    const strangerPage = await ctx.newPage();
    await serveMedia(strangerPage);
    await signIn(strangerPage, stranger);
    await strangerPage.goto(`/groups/${groupId}`);
    await expect(strangerPage.getByText('Join this group to see its members.')).toBeVisible();
    await expect(strangerPage.locator('li.groups-roster__row')).toHaveCount(0);
    await ctx.close();
  });

  test('club members: the same rule on a club page', async ({ page }) => {
    const club = await addClub(`Avatar FC ${RUN}`);
    const viewer = await clubMember('av-club-v', club.id);
    const withPic = await clubMember('av-club-ok', club.id);
    const pending = await clubMember('av-club-pe', club.id);
    const url = await setPicture(withPic, 'approved', 'club-approved');
    await setPicture(pending, 'pending', 'club-pending');
    await serveMedia(page);
    await signIn(page, viewer);
    await page.goto(`/clubs/${club.id}`);
    const row = (who: Verified) => page.locator('li.clubs-roster__row', { hasText: who.username });
    await expectPicture(row(withPic), '.clubs-roster__avatar', url);
    await expectSilhouette(row(pending), '.clubs-roster__avatar');
  });

  test('follow requests: the requester’s approved picture shows on the minor’s own list', async ({ page }) => {
    const minor = await confirmedMinor('av-req-m', 17);
    const asker = await adult('av-req-a');
    const quiet = await adult('av-req-q');
    const url = await setPicture(asker, 'approved', 'req-approved');
    expect((await api('POST', `/users/${minor.userId}/follow`, { token: asker.token })).body.requested).toBe(true);
    expect((await api('POST', `/users/${minor.userId}/follow`, { token: quiet.token })).body.requested).toBe(true);
    await serveMedia(page);
    await signIn(page, minor);
    await page.goto('/follow-requests');
    const row = (who: Verified) => page.locator('li.follow-requests__row', { hasText: who.username });
    await expectPicture(row(asker), '.follow-requests__avatar', url);
    await expectSilhouette(row(quiet), '.follow-requests__avatar');
  });
});

test.describe('contest winners', () => {
  test('a past month’s winners: an approved picture or the silhouette, each name a link to the profile', async ({ page }) => {
    const first = await adult('av-win-1');
    const second = await adult('av-win-2');
    const third = await adult('av-win-3');
    const viewer = await adult('av-win-v');
    const url = await setPicture(first, 'approved', 'win-approved');
    await setPicture(second, 'pending', 'win-pending');
    const year = 1950 + Math.floor(Math.random() * 40);
    const month = String(1 + Math.floor(Math.random() * 12)).padStart(2, '0');
    const cycle = await db().contestCycle.create({
      data: {
        title: `QA avatars cycle ${RUN}`,
        status: 'completed',
        monthKey: `${year}-${month}`,
        minimumTally: 1,
        startsAt: new Date(Date.UTC(year, Number(month) - 1, 1)),
        endsAt: new Date(Date.UTC(year, Number(month), 0, 23, 59, 59)),
        crownedAt: new Date(Date.UTC(year, Number(month), 1)),
        standings: {
          create: [
            { userId: first.userId, position: 1 },
            { userId: second.userId, position: 2 },
            { userId: third.userId, position: 3 },
          ],
        },
      },
    });
    const detail = await api('GET', `/contest/cycles/${cycle.id}`, { token: viewer.token });
    expect(detail.status, JSON.stringify(detail.body)).toBe(200);
    const standings = detail.body.monthlyStandings as Array<{ userId: string; picture?: { url: string } | null }>;
    expect(standings.find((s) => s.userId === first.userId)?.picture?.url).toBe(url);
    expect(standings.find((s) => s.userId === second.userId)?.picture ?? null).toBeNull();

    await serveMedia(page);
    await signIn(page, viewer);
    await page.goto(`/contest/past/${cycle.id}`);
    const row = (who: Verified) => page.locator('li.contest-winner', { hasText: who.username });
    await expectPicture(row(first), '.contest-winner__avatar', url);
    await expectSilhouette(row(second), '.contest-winner__avatar');
    await expectSilhouette(row(third), '.contest-winner__avatar');
    await expect(row(first).getByRole('link', { name: first.username })).toHaveAttribute('href', `/users/${first.userId}`);
    await shot(page, 'm-contest-winners');
  });
});

test.describe('lists that carry no pictures (Decision Log #934)', () => {
  test('People search, Suggested, the Messages inbox and the new-message list show the silhouette even for an approved picture', async ({ page }) => {
    const viewer = await adult('av-none-v');
    const target = await adult('av-none-t');
    await setPicture(target, 'approved', 'none-approved');
    const conversation = await api('POST', '/conversations', { token: viewer.token, body: { recipientId: target.userId } });
    expect([200, 201]).toContain(conversation.status);
    await serveMedia(page);
    await signIn(page, viewer);

    await page.goto('/search');
    const suggestedRow = page.getByRole('region', { name: 'Suggested' }).locator('li.suggested-card__row', { hasText: target.username });
    await expectSilhouette(suggestedRow, '.suggested-card__avatar');

    await page.goto(`/search?q=${target.username}`);
    await expectSilhouette(page.locator('li.search-page__user-row', { hasText: target.username }), '.search-page__avatar');

    await page.goto('/messages');
    await expectSilhouette(page.locator('a.messages-row', { hasText: target.username }), '.messages-row__avatar');

    await page.goto('/messages/new');
    await page.getByRole('searchbox', { name: 'Search people' }).fill(target.username);
    await expectSilhouette(page.locator('li.messages-recipient', { hasText: target.username }), '.messages-recipient__avatar');
  });

  test('the profile page itself shows the approved picture large, and the silhouette when there is none', async ({ page }) => {
    const withPic = await adult('av-prof-ok');
    const none = await adult('av-prof-no');
    const viewer = await adult('av-prof-v');
    const url = await setPicture(withPic, 'approved', 'prof-approved');
    await serveMedia(page);
    await signIn(page, viewer);
    await page.goto(`/users/${withPic.userId}`);
    await expect(page.locator('.profile-header__avatar img.profile-header__avatar-image')).toHaveAttribute('src', url);
    await page.goto(`/users/${none.userId}`);
    await expect(page.locator('.profile-header__avatar .sn-default-avatar')).toBeVisible();
    await expect(page.locator('.profile-header__avatar img')).toHaveCount(0);
  });
});

// Keeps URLS referenced for the stand-in's origin check.
test('the media stand-in is a different origin from the app and the API', () => {
  expect(new URL(PIC_HOST).origin).not.toBe(URLS.web);
  expect(new URL(PIC_HOST).origin).not.toBe(URLS.api);
});
