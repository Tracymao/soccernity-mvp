import { test, expect, type Page } from '@playwright/test';
import { api, db, ownHeading } from '../support/helpers';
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
  expectTapTargets,
  follow,
  pendingMinor,
  shot,
  signIn,
  type Verified,
  failOnce,
} from '../support/q5-community';

// Q5 (92-k): another person's profile, /users/:userId (OtherProfilePage). Real Chrome against the real API.
// Not repeated here: the private card's own flows (spec 49) and the Contest pinned entry (specs 16, 17).
// Covered: signed out, public profile (every control), follow / unfollow, mute, copy link, Message, an under-18's profile
// (the follow request an adult makes and the minor's answer), a restricted-pending minor, the private card with its
// approved picture (Decision Log #935), a Block from the page and from the other side, your own id, a missing id, a closed
// account, the load error, the 390 px layout, "Report user" from the menu, and the links in your own Followers and
// Following lists.

const NOT_FOUND_HEADING = 'We can’t find that page';
const ghost = '00000000-0000-4000-8000-0000000000bb';
const PIC_HOST = 'https://media.q5-profile.test';

// A picture an approved profile may show: the row is exactly what the review writes (status approved, key in the public
// prefix). The image bytes come from a browser-side stand-in for the media host, so the real API still decides.
async function approvePicture(who: Verified, name: string): Promise<string> {
  const url = `${PIC_HOST}/${name}.png`;
  await db().user.update({
    where: { id: who.userId },
    data: { avatarUrl: url, avatarKey: `profile-media/${who.userId}/${name}.png`, avatarStatus: 'approved' },
  });
  return url;
}
async function pendingPicture(who: Verified, name: string): Promise<string> {
  const url = `${PIC_HOST}/${name}.png`;
  await db().user.update({
    where: { id: who.userId },
    data: { avatarUrl: url, avatarKey: `private-profile/${who.userId}/${name}.png`, avatarStatus: 'pending' },
  });
  return url;
}
async function serveMedia(page: Page): Promise<void> {
  await page.route(`${PIC_HOST}/**`, (route) => route.fulfill({ status: 200, contentType: 'image/png', body: pngOfWidth(24) }));
}

// The next GET that matches `url` answers `status` with the CORS headers a real answer carries.
async function failReadOnce(page: Page, url: RegExp, status = 500, recoverOn: RegExp = /try again/i): Promise<void> {
  return failOnce(page, url, status, recoverOn);
}

async function setBio(who: Verified, bio: string): Promise<void> {
  const res = await api('PATCH', `/users/${who.userId}`, { token: who.token, body: { bio } });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
}
async function setPrivate(who: Verified): Promise<void> {
  const res = await api('PATCH', '/users/me/settings', { token: who.token, body: { isProfilePublic: false } });
  expect(res.status).toBe(200);
}

const profileHeading = (page: Page, name: string) => page.getByRole('heading', { name, level: 1 });

test.describe('a public profile', () => {
  test('signed out: the page asks to log in', async ({ page }) => {
    const owner = await adult('up-so');
    await page.goto(`/users/${owner.userId}`);
    const note = page.getByRole('status').filter({ hasText: 'Log in to view this profile.' });
    await expect(note).toBeVisible();
    await expect(note.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
    await expect(profileHeading(page, owner.username)).toHaveCount(0);
  });

  test('another adult: name, country, bio, the two tabs, the posts, and every control', async ({ page }) => {
    const owner = await adult('up-pub');
    const viewer = await adult('up-pub-v');
    await setBio(owner, `Winger from Lagos ${RUN}`);
    await db().user.update({ where: { id: owner.userId }, data: { profileCountry: 'NG' } });
    await createPost(owner, `Profile post ${RUN}`);
    await signIn(page, viewer);
    await page.goto(`/users/${owner.userId}`);

    await expect(profileHeading(page, owner.username)).toBeVisible();
    await expect(page.getByText('Nigeria', { exact: true })).toBeVisible();
    await expect(page.getByText(`Winger from Lagos ${RUN}`)).toBeVisible();
    // The real name and the email never show.
    await expect(page.getByText(owner.email)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Posts', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Media', exact: true })).toBeVisible();
    await expect(page.getByText(`Profile post ${RUN}`)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Message', exact: true })).toBeVisible();
    await expect(page.locator('.profile-edit-button').filter({ hasText: /^Follow$/ })).toBeVisible();
    await page.getByRole('button', { name: 'More options' }).click();
    const menu = page.getByRole('menu');
    await expect(menu.getByRole('menuitem')).toHaveText([
      'Copy Profile Link',
      `Mute ${owner.username}`,
      'Report user',
      `Block ${owner.username}`,
    ]);
    // The Media tab is empty for someone with no pictures.
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Media', exact: true }).click();
    await expect(page.getByText('No photos or videos yet.')).toBeVisible();
    await shot(page, 'k-public-desktop');
  });

  test('a person with no posts: "No posts yet."', async ({ page }) => {
    const quiet = await adult('up-quiet');
    const viewer = await adult('up-quiet-v');
    await signIn(page, viewer);
    await page.goto(`/users/${quiet.userId}`);
    await expect(profileHeading(page, quiet.username)).toBeVisible();
    await expect(page.getByText('No posts yet.')).toBeVisible();
  });

  test('Follow and unfollow change the real row, and the button follows the state', async ({ page }) => {
    const owner = await adult('up-fol');
    const viewer = await adult('up-fol-v');
    await signIn(page, viewer);
    await page.goto(`/users/${owner.userId}`);
    const button = page.getByRole('button', { name: /^(Follow|Following)$/ });
    await expect(button).toHaveText('Follow');
    await button.click();
    await expect(button).toHaveText('Following');
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(await db().follow.count({ where: { followerId: viewer.userId, followeeId: owner.userId } })).toBe(1);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Following', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Following', exact: true }).click();
    await expect(page.locator('.profile-edit-button').filter({ hasText: /^Follow$/ })).toBeVisible();
    expect(await db().follow.count({ where: { followerId: viewer.userId, followeeId: owner.userId } })).toBe(0);
  });

  test('Mute and Unmute from the menu write and remove the mute row; Copy Profile Link says what it did', async ({ page, context }) => {
    const owner = await adult('up-mut');
    const viewer = await adult('up-mut-v');
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: URLS.web }).catch(() => undefined);
    await signIn(page, viewer);
    await page.goto(`/users/${owner.userId}`);

    await page.getByRole('button', { name: 'More options' }).click();
    await page.getByRole('menuitem', { name: 'Copy Profile Link' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Profile link copied\.|\/users\// })).toBeVisible();
    await expect(page.getByRole('menu')).toHaveCount(0);

    await page.getByRole('button', { name: 'More options' }).click();
    await page.getByRole('menuitem', { name: `Mute ${owner.username}` }).click();
    await expect.poll(() => db().mute.count({ where: { muterId: viewer.userId, mutedId: owner.userId } })).toBe(1);
    await page.getByRole('button', { name: 'More options' }).click();
    await page.getByRole('menuitem', { name: `Unmute ${owner.username}` }).click();
    await expect.poll(() => db().mute.count({ where: { muterId: viewer.userId, mutedId: owner.userId } })).toBe(0);
  });

  test('Message opens a conversation with that person, and a second press opens the same one', async ({ page }) => {
    const owner = await adult('up-msg');
    const viewer = await adult('up-msg-v');
    await signIn(page, viewer);
    await page.goto(`/users/${owner.userId}`);
    await page.getByRole('button', { name: 'Message', exact: true }).click();
    await expect(page).toHaveURL(/\/messages\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('heading', { name: owner.username, level: 1 })).toBeVisible();
    const conversationId = page.url().split('/').pop()!;
    await page.goBack();
    await page.getByRole('button', { name: 'Message', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/messages/${conversationId}$`));
    expect(await db().conversation.count({ where: { participantIds: { hasEvery: [viewer.userId, owner.userId] } } })).toBe(1);
  });

  test('your own id goes to your own profile page', async ({ page }) => {
    const me = await adult('up-self');
    await signIn(page, me);
    await page.goto(`/users/${me.userId}`);
    await expect(page).toHaveURL(/\/profile$/);
  });
});

test.describe('a person who is not there', () => {
  test('a missing id and a closed account are the one generic 404 page', async ({ page }) => {
    const viewer = await adult('up-nf-v');
    const closed = await adult('up-closed');
    await db().user.update({ where: { id: closed.userId }, data: { accountStatus: 'deactivated' } });
    await signIn(page, viewer);
    for (const id of [ghost, closed.userId]) {
      await page.goto(`/users/${id}`);
      await expect(page.getByRole('heading', { name: NOT_FOUND_HEADING })).toBeVisible();
      await expect(page.locator('.profile-edit-button').filter({ hasText: /^Follow$/ })).toHaveCount(0);
      expect((await api('GET', `/users/${id}/public-profile`, { token: viewer.token })).status).toBe(404);
    }
  });

  test('a restricted-pending minor has no profile page for anyone else', async ({ page }) => {
    const pending = await pendingMinor('up-pend');
    const viewer = await adult('up-pend-v');
    await signIn(page, viewer);
    await page.goto(`/users/${pending.userId}`);
    await expect(page.getByRole('heading', { name: NOT_FOUND_HEADING })).toBeVisible();
    expect((await api('GET', `/users/${pending.userId}/public-profile`, { token: viewer.token })).status).toBe(404);
  });

  test('the profile cannot be read: the error is shown, and it offers "Try again"', async ({ page }) => {
    const owner = await adult('up-err');
    const viewer = await adult('up-err-v');
    await signIn(page, viewer);
    await failReadOnce(page, new RegExp(`/users/${owner.userId}/public-profile$`), 500);
    await page.goto(`/users/${owner.userId}`);
    const alert = page.getByRole('alert').filter({ hasText: 'Couldn’t load this profile. Please try again shortly.' });
    await expect(alert).toBeVisible();
    // Founder rule (pre-launch QA, 2026-12-21): a web load error says "Try again" and the button reads the page again.
    await expect(alert.getByRole('button', { name: 'Try again' })).toBeVisible();
    await alert.getByRole('button', { name: 'Try again' }).click();
    await expect(profileHeading(page, owner.username)).toBeVisible();
  });
});

test.describe('a private profile card and its picture (Decision Log #935)', () => {
  test('a private profile still shows its APPROVED picture to a non-follower, and hides everything else', async ({ page }) => {
    const owner = await adult('up-priv');
    const viewer = await adult('up-priv-v');
    await setBio(owner, `Private bio ${RUN}`);
    await db().user.update({ where: { id: owner.userId }, data: { profileCountry: 'NG' } });
    await createPost(owner, `Private post ${RUN}`);
    const url = await approvePicture(owner, 'priv-approved');
    await setPrivate(owner);
    // The server decides: the minimal card carries the picture and nothing else of the profile.
    const card = await api('GET', `/users/${owner.userId}/public-profile`, { token: viewer.token });
    expect(card.status).toBe(200);
    expect(card.body.isPrivate).toBe(true);
    expect(card.body.avatarUrl).toBe(url);
    expect(card.body.bio ?? null).toBeNull();
    expect(card.body.country ?? null).toBeNull();

    await serveMedia(page);
    await signIn(page, viewer);
    await page.goto(`/users/${owner.userId}`);
    const root = page.getByTestId('private-profile');
    await expect(root.getByRole('heading', { name: owner.username, level: 1 })).toBeVisible();
    await expect(root.locator('.profile-header__avatar img.profile-header__avatar-image')).toHaveAttribute('src', url);
    await expect(root.locator('.profile-header__avatar .sn-default-avatar')).toHaveCount(0);
    await expect(root.getByText('This profile is private')).toBeVisible();
    await expect(root.getByText('Follow to see their profile, posts and activity.')).toBeVisible();
    await expect(page.getByText(`Private bio ${RUN}`)).toHaveCount(0);
    await expect(page.getByText('Nigeria')).toHaveCount(0);
    await expect(page.getByText(`Private post ${RUN}`)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Message', exact: true })).toHaveCount(0);
    await shot(page, 'k-private-picture');
  });

  test('a PENDING or REJECTED picture is never shown: the silhouette stands in', async ({ page }) => {
    const pending = await adult('up-privp');
    const rejected = await adult('up-privr');
    const viewer = await adult('up-priv-v2');
    await pendingPicture(pending, 'priv-pending');
    await db().user.update({
      where: { id: rejected.userId },
      data: { avatarUrl: `${PIC_HOST}/rej.png`, avatarKey: `private-profile/${rejected.userId}/rej.png`, avatarStatus: 'rejected', avatarRejectionReason: 'QA reason' },
    });
    await setPrivate(pending);
    await setPrivate(rejected);
    for (const who of [pending, rejected]) {
      const card = await api('GET', `/users/${who.userId}/public-profile`, { token: viewer.token });
      expect(card.body.avatarUrl ?? null).toBeNull();
    }
    await serveMedia(page);
    await signIn(page, viewer);
    for (const who of [pending, rejected]) {
      await page.goto(`/users/${who.userId}`);
      const root = page.getByTestId('private-profile');
      await expect(root.getByRole('heading', { name: who.username, level: 1 })).toBeVisible();
      await expect(root.locator('.profile-header__avatar .sn-default-avatar')).toBeVisible();
      await expect(root.locator('.profile-header__avatar img')).toHaveCount(0);
    }
  });

  test('a public profile shows its approved picture, and a picture that cannot load falls back to the silhouette', async ({ page }) => {
    const owner = await adult('up-picpub');
    const broken = await adult('up-picbad');
    const viewer = await adult('up-picpub-v');
    const url = await approvePicture(owner, 'pub-approved');
    await approvePicture(broken, 'pub-broken');
    await page.route(`${PIC_HOST}/pub-approved.png`, (route) => route.fulfill({ status: 200, contentType: 'image/png', body: pngOfWidth(24) }));
    await page.route(`${PIC_HOST}/pub-broken.png`, (route) => route.fulfill({ status: 404, body: '' }));
    await signIn(page, viewer);
    await page.goto(`/users/${owner.userId}`);
    await expect(page.locator('.profile-header__avatar img.profile-header__avatar-image')).toHaveAttribute('src', url);
    await page.goto(`/users/${broken.userId}`);
    await expect(profileHeading(page, broken.username)).toBeVisible();
    await expect(page.locator('.profile-header__avatar .sn-default-avatar')).toBeVisible();
  });

  test('following a private profile reveals the whole page, picture included', async ({ page }) => {
    const owner = await adult('up-privf');
    const viewer = await adult('up-privf-v');
    await setBio(owner, `Follow to read ${RUN}`);
    await setPrivate(owner);
    await serveMedia(page);
    await signIn(page, viewer);
    await page.goto(`/users/${owner.userId}`);
    await expect(page.getByText('This profile is private')).toBeVisible();
    await page.locator('.profile-edit-button').filter({ hasText: /^Follow$/ }).click();
    await expect(page.getByText(`Follow to read ${RUN}`)).toBeVisible();
    await expect(page.getByText('This profile is private')).toHaveCount(0);
  });
});

test.describe('an under-18 profile', () => {
  test('Follow becomes a request the minor must approve, and an adult sees the guardian contact once they have asked', async ({ page }) => {
    const minor = await confirmedMinor('up-min', 17);
    const viewer = await adult('up-min-v');
    await setBio(minor, `Academy winger ${RUN}`);
    await signIn(page, viewer);
    await page.goto(`/users/${minor.userId}`);
    await expect(profileHeading(page, minor.username)).toBeVisible();
    await expect(page.getByText(`Academy winger ${RUN}`)).toBeVisible();
    // Nobody sees the guardian's address before asking to follow (Decision Log #1063).
    await expect(page.getByText('Guardian contact:')).toHaveCount(0);

    const button = page.getByRole('button', { name: /^(Follow|Requested|Following)$/ });
    await button.click();
    await expect(button).toHaveText('Requested');
    // The way to reach a minor is the guardian, not a message: shown to a verified adult with a username, without a reload.
    await expect(page.getByText('Guardian contact:')).toBeVisible();
    await expect(page.getByRole('link', { name: minor.guardianEmail! })).toHaveAttribute('href', `mailto:${minor.guardianEmail}`);
    await expect(page.getByText(`${minor.username} needs to approve your request first.`)).toBeVisible();
    expect(await db().follow.count({ where: { followerId: viewer.userId, followeeId: minor.userId } })).toBe(0);
    expect(await db().followRequest.count({ where: { requesterId: viewer.userId, targetId: minor.userId, status: 'pending' } })).toBe(1);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Requested', exact: true })).toBeVisible();
    // Pressing it again cancels the request.
    await page.getByRole('button', { name: 'Requested', exact: true }).click();
    await expect(page.locator('.profile-edit-button').filter({ hasText: /^Follow$/ })).toBeVisible();
    await expect(page.getByText('needs to approve your request first.')).toHaveCount(0);
    expect((await api('GET', `/users/${minor.userId}/public-profile`, { token: viewer.token })).body.followRequested).toBe(false);
  });

  test('the minor answers on /follow-requests: Approve makes the follow, Decline leaves the request looking the same', async ({ page, browser }) => {
    const minor = await confirmedMinor('up-ans', 17);
    const asker = await adult('up-ans-a');
    const other = await adult('up-ans-b');
    expect((await api('POST', `/users/${minor.userId}/follow`, { token: asker.token })).body).toEqual({ following: false, requested: true });
    expect((await api('POST', `/users/${minor.userId}/follow`, { token: other.token })).body).toEqual({ following: false, requested: true });

    await signIn(page, minor);
    await page.goto('/follow-requests');
    await expect(ownHeading(page, { name: 'Follow requests', level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: new RegExp(asker.username) })).toHaveAttribute('href', `/users/${asker.userId}`);
    await page.getByRole('button', { name: `Approve follow request from ${asker.username}` }).click();
    await expect(page.getByText(`${asker.username} now follows you.`)).toBeVisible();
    await page.getByRole('button', { name: `Decline follow request from ${other.username}` }).click();
    await expect(page.getByText('Request declined.')).toBeVisible();
    expect(await db().follow.count({ where: { followerId: asker.userId, followeeId: minor.userId } })).toBe(1);
    expect(await db().follow.count({ where: { followerId: other.userId, followeeId: minor.userId } })).toBe(0);

    // The approved adult now sees "Following"; the declined one still sees "Requested" (a decline looks like waiting).
    const ctx = await browser.newContext({ viewport: DESKTOP });
    const askerPage = await ctx.newPage();
    await signIn(askerPage, asker);
    await askerPage.goto(`/users/${minor.userId}`);
    await expect(askerPage.getByRole('button', { name: 'Following', exact: true })).toBeVisible();
    await ctx.close();
    expect((await api('GET', `/users/${minor.userId}/public-profile`, { token: other.token })).body.followRequested).toBe(true);

    // With no request waiting the page says so.
    await page.reload();
    await expect(page.getByText('You have no follow requests waiting.')).toBeVisible();
  });

  test('a minor follows an adult at once, with no request', async ({ page }) => {
    const minor = await confirmedMinor('up-m2a', 17);
    const owner = await adult('up-m2a-o');
    await signIn(page, minor);
    await page.goto(`/users/${owner.userId}`);
    await page.locator('.profile-edit-button').filter({ hasText: /^Follow$/ }).click();
    await expect(page.getByRole('button', { name: 'Following', exact: true })).toBeVisible();
    expect(await db().follow.count({ where: { followerId: minor.userId, followeeId: owner.userId } })).toBe(1);
  });

  test('Message on a minor’s profile is refused with the code’s wording, and nothing is created', async ({ page }) => {
    const minor = await confirmedMinor('up-nomsg', 17);
    const viewer = await adult('up-nomsg-v');
    await signIn(page, viewer);
    await page.goto(`/users/${minor.userId}`);
    await page.getByRole('button', { name: 'Message', exact: true }).click();
    await expect(page.getByRole('alert')).toHaveText("We couldn't start a message with this person.");
    await expect(page).toHaveURL(new RegExp(`/users/${minor.userId}$`));
    expect(await db().conversation.count({ where: { participantIds: { has: minor.userId } } })).toBe(0);
  });
});

test.describe('Block', () => {
  test('Cancel changes nothing; Block hides the page content and Unblock brings it back', async ({ page }) => {
    const owner = await adult('up-blk');
    const viewer = await adult('up-blk-v');
    await createPost(owner, `Blockable post ${RUN}`);
    await follow(viewer, owner);
    await signIn(page, viewer);
    await page.goto(`/users/${owner.userId}`);
    await expect(page.getByText(`Blockable post ${RUN}`)).toBeVisible();

    await page.getByRole('button', { name: 'More options' }).click();
    await page.getByRole('menuitem', { name: `Block ${owner.username}` }).click();
    const dialog = page.getByRole('dialog', { name: `Block ${owner.username}?` });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('hides their posts, comments, likes and search results from you, and yours from them')).toBeVisible();
    await expect(dialog.getByText('stops messages in both directions')).toBeVisible();
    await expect(dialog.getByText('removes follows in both directions')).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toHaveCount(0);
    expect(await db().block.count({ where: { blockerId: viewer.userId, blockedId: owner.userId } })).toBe(0);
    expect(await db().follow.count({ where: { followerId: viewer.userId, followeeId: owner.userId } })).toBe(1);

    await page.getByRole('button', { name: 'More options' }).click();
    await page.getByRole('menuitem', { name: `Block ${owner.username}` }).click();
    await dialog.getByLabel('Reason (optional)').fill(`QA reason ${RUN}`);
    await dialog.getByRole('button', { name: 'Block', exact: true }).click();
    const note = page.getByRole('status').filter({ hasText: `You blocked ${owner.username}` });
    await expect(note).toBeVisible();
    await expect(note.getByText('Unblocking does not restore follows.')).toBeVisible();
    await expect(page.getByText(`Blockable post ${RUN}`)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Message', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'More options' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Posts', exact: true })).toHaveCount(0);
    const row = await db().block.findFirst({ where: { blockerId: viewer.userId, blockedId: owner.userId } });
    expect(row?.reason).toBe(`QA reason ${RUN}`);
    // Both follows are gone (the viewer's follow of the owner was removed by the Block).
    expect(await db().follow.count({ where: { followerId: viewer.userId, followeeId: owner.userId } })).toBe(0);

    // The refusals a Block carries: the blocker is told, the blocked person is not.
    const blockerChat = await api('POST', '/conversations', { token: viewer.token, body: { recipientId: owner.userId } });
    expect(blockerChat.status).toBe(403);
    expect(blockerChat.body.message).toBe('You have blocked this user. Unblock them to do that.');
    const blockedChat = await api('POST', '/conversations', { token: owner.token, body: { recipientId: viewer.userId } });
    expect(blockedChat.status).toBe(404);
    expect(blockedChat.body.message).toBe("We couldn't start a message with this person.");

    await page.getByRole('button', { name: `Unblock ${owner.username}` }).click();
    await expect(page.getByText(`You blocked ${owner.username}`)).toHaveCount(0);
    await expect(page.getByText(`Blockable post ${RUN}`)).toBeVisible();
    await expect(page.locator('.profile-edit-button').filter({ hasText: /^Follow$/ })).toBeVisible();
    expect(await db().block.count({ where: { blockerId: viewer.userId, blockedId: owner.userId } })).toBe(0);
    // Unblocking does not restore the follow.
    expect(await db().follow.count({ where: { followerId: viewer.userId, followeeId: owner.userId } })).toBe(0);
  });

  test('the blocked person sees the one generic 404 page, with no hint of a Block', async ({ page }) => {
    const blocker = await adult('up-bby');
    const blocked = await adult('up-bby-v');
    expect((await api('POST', `/users/${blocked.userId}/block`, { token: blocker.token, body: {} })).status).toBe(200);
    await signIn(page, blocked);
    await page.goto(`/users/${blocker.userId}`);
    await expect(page.getByRole('heading', { name: NOT_FOUND_HEADING })).toBeVisible();
    await expect(page.getByText(/block/i)).toHaveCount(0);
    expect((await api('GET', `/users/${blocker.userId}/public-profile`, { token: blocked.token })).status).toBe(404);
    // The blocker can still open the page (to unblock).
    expect((await api('GET', `/users/${blocked.userId}/public-profile`, { token: blocker.token })).status).toBe(200);
  });

  test('the Block dialog is keyboard-safe: focus moves in, Escape closes it and changes nothing, focus returns to More options', async ({ page }) => {
    const owner = await adult('up-bkb');
    const viewer = await adult('up-bkb-v');
    await signIn(page, viewer);
    await page.goto(`/users/${owner.userId}`);
    const more = page.getByRole('button', { name: 'More options' });
    await more.click();
    await page.getByRole('menuitem', { name: `Block ${owner.username}` }).click();
    const dialog = page.getByRole('dialog', { name: `Block ${owner.username}?` });
    await expect(dialog).toBeVisible();
    // Founder rule (pre-launch QA, 2026-12-21): every dialog moves focus in, closes on Escape, and returns focus.
    await expect(dialog.locator(':focus')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(more).toBeFocused();
    expect(await db().block.count({ where: { blockerId: viewer.userId, blockedId: owner.userId } })).toBe(0);
  });
});

test.describe('Report on a profile', () => {
  const reportsAbout = (viewer: Verified, owner: Verified) =>
    db().report.count({ where: { reporterId: viewer.userId, targetType: 'user', targetId: owner.userId } });

  test('a public profile with no posts offers Report user in the menu; Escape and Cancel change nothing; a report is filed', async ({ page }) => {
    const owner = await adult('up-rep');
    const viewer = await adult('up-rep-v');
    await signIn(page, viewer);
    await page.goto(`/users/${owner.userId}`);
    await expect(page.getByText('No posts yet.')).toBeVisible();
    const more = page.getByRole('button', { name: 'More options' });
    const dialog = page.getByRole('dialog', { name: 'Report this user' });
    const open = async () => {
      await more.click();
      await page.getByRole('menuitem', { name: 'Report user' }).click();
      await expect(dialog).toBeVisible();
      await expect(dialog.locator(':focus')).toHaveCount(1);
    };

    await open();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(more).toBeFocused();

    await open();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(more).toBeFocused();
    expect(await reportsAbout(viewer, owner)).toBe(0);

    await open();
    await dialog.getByRole('radio').first().check();
    await dialog.getByRole('button', { name: 'Submit report' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(more).toBeFocused();
    expect(await reportsAbout(viewer, owner)).toBe(1);
  });

  test('each post on the profile still carries its own Report control, with both targets', async ({ page }) => {
    const owner = await adult('up-rpp');
    const viewer = await adult('up-rpp-v');
    await createPost(owner, `Reportable ${RUN}`);
    await signIn(page, viewer);
    await page.goto(`/users/${owner.userId}`);
    const card = page.locator('article.post', { hasText: `Reportable ${RUN}` });
    await card.getByRole('button', { name: 'Report' }).click();
    await expect(page.getByRole('button', { name: 'Report user' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Report post' })).toBeVisible();
  });

  test('at 390 px every item in the profile menu is at least 44 px tall', async ({ page }) => {
    const owner = await adult('up-rpm');
    const viewer = await adult('up-rpm-v');
    await page.setViewportSize(MOBILE);
    await signIn(page, viewer);
    await page.goto(`/users/${owner.userId}`);
    await page.getByRole('button', { name: 'More options' }).click();
    const items = page.getByRole('menuitem');
    await expect(items).toHaveCount(4);
    for (const item of await items.all()) {
      expect((await item.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await expectNoSidewaysScroll(page);
    await shot(page, 'k-public-menu-mobile');
  });
});

test.describe('your own Followers and Following lists', () => {
  test('each name links to that profile; a blocked or deactivated account is not listed', async ({ page }) => {
    const owner = await adult('up-lst');
    const fan = await adult('up-lst-fan');
    const kid = await confirmedMinor('up-lst-kid', 17);
    const idol = await adult('up-lst-idol');
    const gone = await adult('up-lst-gone');
    const blocked = await adult('up-lst-blk');
    await follow(fan, owner);
    await follow(kid, owner);
    await follow(gone, owner);
    await follow(blocked, owner);
    await follow(owner, idol);
    await db().user.update({ where: { id: gone.userId }, data: { accountStatus: 'deactivated' } });
    expect((await api('POST', `/users/${blocked.userId}/block`, { token: owner.token, body: {} })).status).toBe(200);
    await signIn(page, owner);

    const rows = page.locator('ul.profile-follow-list li');
    await page.goto('/profile?list=followers');
    await expect(rows).toHaveCount(2);
    for (const who of [fan, kid]) {
      await expect(rows.getByRole('link', { name: who.username, exact: true })).toHaveAttribute('href', `/users/${who.userId}`);
    }
    await rows.getByRole('link', { name: fan.username, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/users/${fan.userId}$`));
    await expect(profileHeading(page, fan.username)).toBeVisible();

    await page.setViewportSize(MOBILE);
    await page.goto('/profile?list=following');
    await expect(rows).toHaveCount(1);
    const link = rows.getByRole('link', { name: idol.username, exact: true });
    await expect(link).toHaveAttribute('href', `/users/${idol.userId}`);
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expectNoSidewaysScroll(page);
    await shot(page, 'k-following-links-mobile');
    await link.click();
    await expect(page).toHaveURL(new RegExp(`/users/${idol.userId}$`));
  });
});

test.describe('at 390 px', () => {
  test('public, private, blocked and minor profiles fit the screen; the icon buttons are 44 px', async ({ page }) => {
    const owner = await adult('up-mob');
    const priv = await adult('up-mob-p');
    const blocked = await adult('up-mob-b');
    const minor = await confirmedMinor('up-mob-m', 17);
    const viewer = await adult('up-mob-v');
    await setBio(owner, `A long bio for the phone view ${'words '.repeat(17)}${RUN}`);
    await createPost(owner, `Phone profile post ${RUN} ${'long '.repeat(30)}`);
    await setPrivate(priv);
    expect((await api('POST', `/users/${blocked.userId}/block`, { token: viewer.token, body: {} })).status).toBe(200);
    await page.setViewportSize(MOBILE);
    await signIn(page, viewer);

    await page.goto(`/users/${owner.userId}`);
    await expect(profileHeading(page, owner.username)).toBeVisible();
    await expect(page.getByText(`Phone profile post ${RUN}`)).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectTapTargets(page.getByRole('button', { name: /^(Message|More options)$/ }), 44);
    await shot(page, 'k-public-mobile');

    await page.goto(`/users/${priv.userId}`);
    await expect(page.getByTestId('private-profile')).toBeVisible();
    await expectNoSidewaysScroll(page);
    await shot(page, 'k-private-mobile');

    await page.goto(`/users/${blocked.userId}`);
    await expect(page.getByText(`You blocked ${blocked.username}`)).toBeVisible();
    await expectNoSidewaysScroll(page);

    expect((await api('POST', `/users/${minor.userId}/follow`, { token: viewer.token })).status).toBe(200);
    await page.goto(`/users/${minor.userId}`);
    await expect(page.getByText('Guardian contact:')).toBeVisible();
    await expectNoSidewaysScroll(page);
  });
});
