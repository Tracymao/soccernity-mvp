import { randomUUID } from 'node:crypto';
import { test, expect, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { api, db, ownHeading } from '../support/helpers';
import { URLS } from '../support/stack';
import {
  DESKTOP,
  MOBILE,
  RUN,
  acceptInvitationApi,
  activePlayer,
  adult,
  approveApi,
  confirmedMinor,
  countApiRequests,
  declineInvitationApi,
  declineRequestApi,
  expectNoSideScroll,
  expectTapTargets,
  failGet,
  inviteApi,
  joinApi,
  makeDormant,
  memberCount,
  memberRow,
  newTeam,
  notices,
  pendingApi,
  pendingMinor,
  removeApi,
  rosterApi,
  signIn,
  slowGet,
  type Person,
  type Team,
} from '../support/q3-grassroots';

// QA Q3 (90-c): grassroots team rosters through the web app and the API (CH-H35). Real Chrome, real API, Postgres.
// Wording is copied from apps/web/src/pages/grassroots/TeamRoster.tsx, MyTeamsSection.tsx and
// services/api/src/modules/grassroots/roster.constants.ts. Every test makes its own accounts and teams.

const GUARDIAN_HINT = 'If the organiser says yes, we will ask your parent or guardian before you appear on the team.';
const CANNOT_INVITE = 'You can’t invite this account.';
const CANNOT_JOIN = 'You can’t join this team right now.';
const CANNOT_APPROVE = 'This request can’t be approved right now.';
const ALREADY_ON_ROSTER = 'There is already a place, invitation or request for this account on this team.';
const REQUESTS_FULL = 'You have 20 requests waiting. Wait for some to be answered or withdraw one.';
const USER_TEAMS_FULL = 'This account is already on 10 teams, which is the most anyone can join.';
const INVITE_RATE = 'You have sent a lot of invitations. Please try again in an hour.';
const ORGANISER_ONLY = 'Only the team organiser can do that';
const REMOVE_ONLY = 'Only the team organiser can remove someone else';

const opened: BrowserContext[] = [];
test.afterEach(async () => {
  while (opened.length) await opened.pop()!.close();
});

/** A second (third ...) signed-in browser, so two people can be on screen in one test. */
async function session(
  browser: Browser,
  who: { email: string },
  path: string,
  viewport: { width: number; height: number } = DESKTOP,
): Promise<Page> {
  const ctx = await browser.newContext({ baseURL: URLS.web, viewport });
  opened.push(ctx);
  const page = await ctx.newPage();
  await signIn(page, who);
  await page.goto(path);
  return page;
}

const teamPath = (team: Team) => `/grassroots/${team.id}`;
const playersHeading = (page: Page) => ownHeading(page, { name: 'Players' });
const said = (page: Page | Locator, text: string) => page.getByText(text, { exact: true });

/** Every roster notice this person has, by type. */
async function rosterNoticeTypes(userId: string): Promise<string[]> {
  const rows = await db().notification.findMany({
    where: { userId, type: { startsWith: 'roster_' } },
    orderBy: { createdAt: 'asc' },
    select: { type: true },
  });
  return rows.map((r: { type: string }) => r.type);
}

test.describe('Q3 rosters: asking to join, approving, declining, withdrawing', () => {
  test('C1: an adult asks to join, the organiser approves, and the player is on the list', async ({ browser }) => {
    const org = await adult('c1org');
    const team = await newTeam(org);
    const player = await adult('c1pl');

    const playerPage = await session(browser, player, teamPath(team));
    await expect(playersHeading(playerPage)).toBeVisible();
    const join = playerPage.getByRole('button', { name: 'Join this team' });
    await expect(join).toBeVisible();
    // An adult is never told a guardian could be asked.
    await expect(playerPage.getByText(GUARDIAN_HINT)).toHaveCount(0);
    await expect(playerPage.getByText('No players on this team yet.')).toBeVisible();

    await join.click();
    await expect(said(playerPage, 'Your request has been sent.')).toBeVisible();
    await expect(playerPage.getByText('Your request is waiting for the organiser.')).toBeVisible();
    await expect(playerPage.getByRole('button', { name: 'Withdraw request' })).toBeVisible();
    await expect(join).toHaveCount(0);

    const row = await memberRow(team.id, player.userId);
    expect(row.status).toBe('requested');
    expect((await notices(org.userId, 'roster_request_received')).length).toBe(1);

    const orgPage = await session(browser, org, teamPath(team));
    await expect(orgPage.getByRole('heading', { name: 'Waiting' })).toBeVisible();
    const waiting = orgPage.locator('li.roster-row').filter({ hasText: 'Asked to join.' });
    await expect(waiting.getByRole('link', { name: player.username })).toBeVisible();
    await expect(orgPage.getByRole('button', { name: `Decline ${player.username}`, exact: true })).toBeVisible();
    await orgPage.getByRole('button', { name: `Approve ${player.username}`, exact: true }).click();

    await expect(said(orgPage, 'Request approved.')).toBeVisible();
    await expect(orgPage.getByText('1 player', { exact: true })).toBeVisible();
    await expect(orgPage.locator('.roster-list').getByRole('link', { name: player.username })).toBeVisible();
    await expect(orgPage.getByText('Anyone signed in to Soccernity can see this list.')).toBeVisible();
    await expect(orgPage.getByRole('heading', { name: 'Waiting' })).toHaveCount(0);

    const after = await memberRow(team.id, player.userId);
    expect(after.status).toBe('active');
    expect(after.joinedAt).not.toBeNull();
    expect((await notices(player.userId, 'roster_request_approved')).length).toBe(1);
  });

  test('C2: a player withdraws their own request', async ({ browser }) => {
    const org = await adult('c2org');
    const team = await newTeam(org);
    const player = await adult('c2pl');
    expect((await joinApi(player, team.id)).status).toBe(201);

    const page = await session(browser, player, teamPath(team));
    await expect(page.getByText('Your request is waiting for the organiser.')).toBeVisible();
    await page.getByRole('button', { name: 'Withdraw request' }).click();
    await expect(said(page, 'Your request has been withdrawn.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Join this team' })).toBeVisible();
    expect(await memberRow(team.id, player.userId)).toBeNull();
    // Withdrawing is the person's own act: nobody is told it was declined or removed.
    expect(await rosterNoticeTypes(player.userId)).toEqual([]);
  });

  test('C3: the organiser declines a request and the player can ask again', async ({ browser }) => {
    const org = await adult('c3org');
    const team = await newTeam(org);
    const player = await adult('c3pl');
    expect((await joinApi(player, team.id)).status).toBe(201);

    const orgPage = await session(browser, org, teamPath(team));
    await expect(orgPage.getByText('Asked to join.')).toBeVisible();
    await orgPage.getByRole('button', { name: `Decline ${player.username}`, exact: true }).click();
    await expect(said(orgPage, 'Request declined.')).toBeVisible();
    await expect(orgPage.getByRole('heading', { name: 'Waiting' })).toHaveCount(0);
    expect(await memberRow(team.id, player.userId)).toBeNull();
    expect((await notices(player.userId, 'roster_request_declined')).length).toBe(1);

    const playerPage = await session(browser, player, teamPath(team));
    await expect(playerPage.getByRole('button', { name: 'Join this team' })).toBeVisible();
  });
});

test.describe('Q3 rosters: invitations', () => {
  test('C4: the organiser invites by username and the player accepts', async ({ browser }) => {
    const org = await adult('c4org');
    const team = await newTeam(org);
    const player = await adult('c4pl');

    const orgPage = await session(browser, org, teamPath(team));
    await expect(orgPage.getByRole('heading', { name: 'Invite a player' })).toBeVisible();
    await expect(
      orgPage.getByText('You can invite adults by username. Anyone under 18 has to ask to join themselves.'),
    ).toBeVisible();
    await orgPage.getByLabel('Username', { exact: true }).fill(player.username);
    await orgPage.getByRole('button', { name: 'Search', exact: true }).click();
    await orgPage.getByRole('button', { name: `Invite ${player.username}`, exact: true }).click();
    await expect(said(orgPage, `Invitation sent to ${player.username}.`)).toBeVisible();
    const waiting = orgPage.locator('li.roster-row').filter({ hasText: 'Invited. Waiting for their answer.' });
    await expect(waiting.getByRole('link', { name: player.username })).toBeVisible();
    await expect(orgPage.getByRole('button', { name: `Cancel invitation to ${player.username}`, exact: true })).toBeVisible();

    const invited = await memberRow(team.id, player.userId);
    expect(invited.status).toBe('invited');
    expect((await notices(player.userId, 'roster_invited')).length).toBe(1);

    const playerPage = await session(browser, player, teamPath(team));
    await expect(playerPage.getByText(`You have been invited to play for ${team.name}.`)).toBeVisible();
    await expect(playerPage.getByRole('button', { name: 'Decline invitation' })).toBeVisible();
    await playerPage.getByRole('button', { name: 'Accept invitation' }).click();
    await expect(said(playerPage, 'You have joined the team.')).toBeVisible();
    await expect(playerPage.getByLabel('Your position (optional)')).toBeVisible();
    await expect(playerPage.getByRole('button', { name: 'Leave team' })).toBeVisible();

    const after = await memberRow(team.id, player.userId);
    expect(after.status).toBe('active');
  });

  test('C4b: the invited player declines', async ({ browser }) => {
    const org = await adult('c4borg');
    const team = await newTeam(org);
    const player = await adult('c4bpl');
    expect((await inviteApi(org, team.id, player.username)).status).toBe(201);

    const page = await session(browser, player, teamPath(team));
    await expect(page.getByText(`You have been invited to play for ${team.name}.`)).toBeVisible();
    await page.getByRole('button', { name: 'Decline invitation' }).click();
    await expect(said(page, 'Invitation declined.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Join this team' })).toBeVisible();
    expect(await memberRow(team.id, player.userId)).toBeNull();
  });

  test('C5: the organiser cancels an invitation, silently', async ({ browser }) => {
    const org = await adult('c5org');
    const team = await newTeam(org);
    const player = await adult('c5pl');
    expect((await inviteApi(org, team.id, player.username)).status).toBe(201);

    const page = await session(browser, org, teamPath(team));
    await page.getByRole('button', { name: `Cancel invitation to ${player.username}`, exact: true }).click();
    await expect(said(page, 'Invitation cancelled.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Waiting' })).toHaveCount(0);
    expect(await memberRow(team.id, player.userId)).toBeNull();
    // Only a removed PLAYER is told; the invitation notice stays, and no "removed" notice is made.
    expect((await notices(player.userId, 'roster_removed')).length).toBe(0);
  });

  test('C6: invite form states and refusals', async ({ browser }) => {
    const org = await adult('c6org');
    const team = await newTeam(org);
    const player = await adult('c6pl');

    const page = await session(browser, org, teamPath(team));
    const field = page.getByLabel('Username', { exact: true });
    const search = page.getByRole('button', { name: 'Search', exact: true });

    await field.fill('a');
    await search.click();
    await expect(page.getByRole('alert').filter({ hasText: 'Type at least 2 letters of a username.' })).toBeVisible();

    await field.fill(`xqzvw${RUN}nobodyhere`);
    await search.click();
    await expect(page.getByText('No one found with that username.')).toBeVisible();

    // The search itself cannot be reached.
    await failGet(page, (url) => url.pathname === '/search');
    await field.fill(player.username);
    await search.click();
    await expect(page.getByRole('alert').filter({ hasText: "Couldn't search just now. Please try again." })).toBeVisible();
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    // A second invitation to someone who already has one is refused with the server's own words.
    expect((await inviteApi(org, team.id, player.username)).status).toBe(201);
    await field.fill(player.username);
    await search.click();
    await page.getByRole('button', { name: `Invite ${player.username}`, exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: ALREADY_ON_ROSTER })).toBeVisible();
    expect(await memberCount(team.id)).toBe(1);
  });
});

test.describe('Q3 rosters: My teams and invitations', () => {
  test('C7: the section lists invitations, requests and teams, and answers an invitation', async ({ browser }) => {
    const org1 = await adult('c7org1');
    const org2 = await adult('c7org2');
    const t1 = await newTeam(org1);
    const t2 = await newTeam(org1);
    const t3 = await newTeam(org2);
    const player = await adult('c7pl');
    expect((await inviteApi(org1, t1.id, player.username)).status).toBe(201);
    expect((await inviteApi(org1, t2.id, player.username)).status).toBe(201);
    expect((await joinApi(player, t3.id)).status).toBe(201);

    const page = await session(browser, player, '/grassroots');
    const section = page.locator('section[aria-labelledby="my-teams-title"]');
    await expect(section.getByRole('heading', { name: 'My teams and invitations' })).toBeVisible();
    const row = (team: Team) => section.locator('li.roster-row').filter({ has: page.getByRole('link', { name: team.name, exact: true }) });
    await expect(row(t1)).toContainText('Invited you to play');
    await expect(row(t2)).toContainText('Invited you to play');
    await expect(row(t3)).toContainText('Waiting for the organiser');
    await expect(row(t1).getByRole('link', { name: t1.name, exact: true })).toHaveAttribute('href', `/grassroots/${t1.id}`);

    await section.getByRole('button', { name: `Accept invitation from ${t1.name}`, exact: true }).click();
    await expect(said(section, 'You have joined the team.')).toBeVisible();
    await expect(row(t1)).toContainText('You play for this team');
    expect((await memberRow(t1.id, player.userId)).status).toBe('active');

    await section.getByRole('button', { name: `Decline invitation from ${t2.name}`, exact: true }).click();
    await expect(said(section, 'Invitation declined.')).toBeVisible();
    await expect(row(t2)).toHaveCount(0);
    await expect(row(t1)).toBeVisible();
    expect(await memberRow(t2.id, player.userId)).toBeNull();
  });

  test('C7b: an organiser sees "You run this team"; a person with nothing sees no section', async ({ browser }) => {
    const org = await adult('c7borg');
    const team = await newTeam(org);
    const nobody = await adult('c7bnone');

    const orgPage = await session(browser, org, '/grassroots');
    const section = orgPage.locator('section[aria-labelledby="my-teams-title"]');
    await expect(
      section.locator('li.roster-row').filter({ has: orgPage.getByRole('link', { name: team.name, exact: true }) }),
    ).toContainText('You run this team');

    const ctx = await browser.newContext({ baseURL: URLS.web, viewport: DESKTOP });
    opened.push(ctx);
    const page = await ctx.newPage();
    await signIn(page, nobody);
    const mine = page.waitForResponse((r) => new URL(r.url()).pathname === '/users/me/teams');
    await page.goto('/grassroots');
    expect((await mine).status()).toBe(200);
    await expect(page.getByRole('heading', { name: 'Teams', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'My teams and invitations' })).toHaveCount(0);
  });
});

test.describe('Q3 rosters: playing, positions, leaving, removing', () => {
  test('C8: a player sets a position, then leaves', async ({ browser }) => {
    const org = await adult('c8org');
    const team = await newTeam(org);
    const player = await activePlayer(org, team, 'c8pl');

    const page = await session(browser, player, teamPath(team));
    const position = page.getByLabel('Your position (optional)');
    await expect(position).toBeVisible();
    await position.selectOption('goalkeeper');
    await expect(said(page, 'Position saved.')).toBeVisible();
    await expect(page.locator('.roster-list .roster-person__note', { hasText: 'Goalkeeper' })).toBeVisible();
    expect((await memberRow(team.id, player.userId)).position).toBe('goalkeeper');

    await position.selectOption('');
    await expect(position).toHaveValue('');
    await expect.poll(async () => (await memberRow(team.id, player.userId)).position).toBeNull();
    await expect(page.locator('.roster-list .roster-person__note', { hasText: 'Goalkeeper' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Leave team' }).click();
    await expect(said(page, 'You have left the team.')).toBeVisible();
    await expect(page.getByText('No players on this team yet.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Join this team' })).toBeVisible();
    expect(await memberRow(team.id, player.userId)).toBeNull();
    // Leaving is silent: the organiser only ever got the original request.
    expect(await rosterNoticeTypes(org.userId)).toEqual(['roster_request_received']);
  });

  test('C9: the organiser removes a player after a question; Keep and Escape change nothing', async ({ browser }) => {
    const org = await adult('c9org');
    const team = await newTeam(org);
    const player = await activePlayer(org, team, 'c9pl');

    const page = await session(browser, org, teamPath(team));
    const remove = page.getByRole('button', { name: `Remove ${player.username}`, exact: true });
    await expect(remove).toBeVisible();

    // Keep
    await remove.click();
    const yes = page.getByRole('button', { name: `Yes, remove ${player.username}`, exact: true });
    await expect(yes).toBeVisible();
    await page.getByRole('button', { name: 'Keep', exact: true }).click();
    await expect(yes).toHaveCount(0);
    await expect(remove).toBeVisible();
    expect((await memberRow(team.id, player.userId)).status).toBe('active');

    // Escape
    await remove.click();
    await expect(yes).toBeVisible();
    await page.keyboard.press('Escape');
    expect((await memberRow(team.id, player.userId)).status).toBe('active');
    expect(await notices(player.userId, 'roster_removed')).toHaveLength(0);
    await page.getByRole('button', { name: 'Keep', exact: true }).click();

    // Keyboard: focus the button, press Enter, then the confirm button, press Enter.
    await remove.focus();
    await page.keyboard.press('Enter');
    await expect(yes).toBeVisible();
    await yes.focus();
    await page.keyboard.press('Enter');
    await expect(said(page, 'Player removed.')).toBeVisible();
    await expect(page.getByText('No players on this team yet.')).toBeVisible();
    expect(await memberRow(team.id, player.userId)).toBeNull();
    expect((await notices(player.userId, 'roster_removed')).length).toBe(1);
  });
});

test.describe('Q3 rosters: refusals (API)', () => {
  test('C10a: asking to join twice, as the organiser, or for a missing team', async () => {
    const org = await adult('c10aorg');
    const team = await newTeam(org);
    const player = await adult('c10apl');

    expect((await joinApi(player, team.id)).status).toBe(201);
    const again = await joinApi(player, team.id);
    expect(again.status).toBe(409);
    expect(again.body.message).toBe(ALREADY_ON_ROSTER);
    expect(await memberCount(team.id)).toBe(1);

    const own = await joinApi(org, team.id);
    expect(own.status).toBe(403);
    expect(own.body.message).toBe(CANNOT_JOIN);
    expect(await memberRow(team.id, org.userId)).toBeNull();

    const missing = await joinApi(player, randomUUID());
    expect(missing.status).toBe(404);
    expect(missing.body.message).toBe('Team not found');
  });

  test('C10b: only the organiser approves, declines, invites and reads the waiting list', async () => {
    const org = await adult('c10borg');
    const team = await newTeam(org);
    const asker = await adult('c10bask');
    const outsider = await adult('c10bout');
    expect((await joinApi(asker, team.id)).status).toBe(201);

    for (const res of [
      await approveApi(outsider, team.id, asker.userId),
      await declineRequestApi(outsider, team.id, asker.userId),
      await inviteApi(outsider, team.id, asker.username),
      await pendingApi(outsider, team.id),
      await approveApi(asker, team.id, asker.userId),
      await pendingApi(asker, team.id),
    ]) {
      expect(res.status, JSON.stringify(res.body)).toBe(403);
      expect(res.body.message).toBe(ORGANISER_ONLY);
    }
    expect((await memberRow(team.id, asker.userId)).status).toBe('requested');
    expect(await memberCount(team.id)).toBe(1);

    // The organiser can read it.
    const own = await pendingApi(org, team.id);
    expect(own.status).toBe(200);
    expect(own.body.items).toHaveLength(1);
    expect(own.body.items[0].status).toBe('requested');
  });

  test('C10c: rows that are missing or belong to someone else', async () => {
    const org = await adult('c10corg');
    const team = await newTeam(org);
    const a = await adult('c10ca');
    const b = await adult('c10cb');
    const nobody = await adult('c10cn');

    const invite = await inviteApi(org, team.id, a.username);
    expect(invite.status).toBe(201);
    const membershipId = invite.body.id as string;

    // Someone else's invitation: accept and decline both say "Not found" and change nothing.
    const accept = await acceptInvitationApi(b, team.id, membershipId);
    expect(accept.status).toBe(404);
    expect(accept.body.message).toBe('Not found');
    const decline = await declineInvitationApi(b, team.id, membershipId);
    expect(decline.status).toBe(404);
    expect(decline.body.message).toBe('Not found');
    expect((await memberRow(team.id, a.userId)).status).toBe('invited');

    // Approving someone with no row; removing someone with no row.
    const approve = await approveApi(org, team.id, nobody.userId);
    expect(approve.status).toBe(404);
    expect(approve.body.message).toBe('Not found');
    const removeNone = await removeApi(org, team.id, nobody.userId);
    expect(removeNone.status).toBe(404);
    expect(removeNone.body.message).toBe('Not found');
    // Approving an invitation (not a request) is also "Not found".
    expect((await approveApi(org, team.id, a.userId)).status).toBe(404);

    // A person cannot remove someone else.
    const other = await removeApi(b, team.id, a.userId);
    expect(other.status).toBe(403);
    expect(other.body.message).toBe(REMOVE_ONLY);
    expect((await memberRow(team.id, a.userId)).status).toBe('invited');

    // Position: not on the team, not active yet, and not one of the four.
    const noRow = await api('PATCH', `/teams/${team.id}/members/me`, { token: b.token, body: { position: 'goalkeeper' } });
    expect(noRow.status).toBe(404);
    const notActive = await api('PATCH', `/teams/${team.id}/members/me`, { token: a.token, body: { position: 'goalkeeper' } });
    expect(notActive.status).toBe(404);
    const bad = await api('PATCH', `/teams/${team.id}/members/me`, { token: a.token, body: { position: 'striker' } });
    expect(bad.status).toBe(400);
    expect((await memberRow(team.id, a.userId)).position).toBeNull();
  });

  test('C10d: one answer for unknown, self and under-18 invitations', async () => {
    const org = await adult('c10dorg');
    const team = await newTeam(org);
    const minor = await confirmedMinor('c10dmin');

    for (const username of [`qnobody${RUN}x`, org.username, minor.username, `@${minor.username}`]) {
      const res = await inviteApi(org, team.id, username);
      expect(res.status, username).toBe(404);
      expect(res.body.message).toBe(CANNOT_INVITE);
    }
    const tooShort = await inviteApi(org, team.id, 'ab');
    expect(tooShort.status).toBe(400);
    expect(await memberCount(team.id)).toBe(0);
    expect(await memberRow(team.id, minor.userId)).toBeNull();
  });

  test('C10e: a team with no organiser takes no players and shows no roster', async ({ browser }) => {
    const org = await adult('c10eorg');
    const team = await newTeam(org);
    const player = await activePlayer(org, team, 'c10epl');
    const visitor = await adult('c10evis');
    await makeDormant(team.id);

    const join = await joinApi(visitor, team.id);
    expect(join.status).toBe(404);
    expect(join.body.message).toBe('Team not found');
    const roster = await rosterApi(visitor, team.id);
    expect(roster.status).toBe(200);
    expect(roster.body).toEqual({ items: [], count: 0, nextCursor: null });
    // The rows are kept (they are hidden, and a reclaim deletes them).
    expect(await memberRow(team.id, player.userId)).not.toBeNull();
    expect(await memberRow(team.id, visitor.userId)).toBeNull();

    const page = await session(browser, visitor, teamPath(team));
    await expect(playersHeading(page)).toBeVisible();
    await expect(page.getByText('No players on this team yet.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Join this team' })).toHaveCount(0);
  });

  test('C10f: every roster route refuses a request with no sign-in', async () => {
    const id = randomUUID();
    const routes: Array<[string, string]> = [
      ['GET', `/teams/${id}/members`],
      ['GET', `/teams/${id}/members/pending`],
      ['GET', `/teams/${id}/members/me`],
      ['POST', `/teams/${id}/join-requests`],
      ['POST', `/teams/${id}/join-requests/guardian-link`],
      ['POST', `/teams/${id}/invitations`],
      ['POST', `/teams/${id}/invitations/${id}/accept`],
      ['POST', `/teams/${id}/invitations/${id}/decline`],
      ['POST', `/teams/${id}/members/${id}/approve`],
      ['POST', `/teams/${id}/members/${id}/decline`],
      ['PATCH', `/teams/${id}/members/me`],
      ['DELETE', `/teams/${id}/members/${id}`],
      ['GET', '/users/me/teams'],
    ];
    for (const [method, path] of routes) {
      const res = await api(method, path);
      expect(res.status, `${method} ${path}`).toBe(401);
    }
  });

  test('C10g: a block between organiser and player refuses invitations and requests and hides the person', async () => {
    const org = await adult('c10gorg');
    const team = await newTeam(org);
    const blocked = await adult('c10gbl');
    const onTeam = await activePlayer(org, team, 'c10gon');
    const third = await adult('c10gthird');

    expect((await api('POST', `/users/${blocked.userId}/block`, { token: org.token, body: {} })).status).toBe(200);
    const invite = await inviteApi(org, team.id, blocked.username);
    expect(invite.status).toBe(404);
    expect(invite.body.message).toBe(CANNOT_INVITE);
    const join = await joinApi(blocked, team.id);
    expect(join.status).toBe(404);
    expect(join.body.message).toBe('Team not found');
    expect(await memberRow(team.id, blocked.userId)).toBeNull();

    // A block hides each side from the other; a block deletes nothing.
    expect((await api('POST', `/users/${onTeam.userId}/block`, { token: org.token, body: {} })).status).toBe(200);
    const seenByOrganiser = await rosterApi(org, team.id);
    expect(seenByOrganiser.body.count).toBe(0);
    expect(seenByOrganiser.body.items).toEqual([]);
    const seenByThird = await rosterApi(third, team.id);
    expect(seenByThird.body.count).toBe(1);
    expect(seenByThird.body.items[0].userId).toBe(onTeam.userId);
    expect((await memberRow(team.id, onTeam.userId)).status).toBe('active');
  });
});

test.describe('Q3 rosters: limits', () => {
  test('C11a: 20 invitation attempts an hour, then 429', async () => {
    const org = await adult('c11aorg');
    const team = await newTeam(org);
    for (let i = 1; i <= 20; i += 1) {
      const res = await inviteApi(org, team.id, `qnobody${RUN}n${i}`);
      expect(res.status, `attempt ${i}`).toBe(404);
      expect(res.body.message).toBe(CANNOT_INVITE);
    }
    const last = await inviteApi(org, team.id, `qnobody${RUN}n21`);
    expect(last.status).toBe(429);
    expect(last.body.message).toBe(INVITE_RATE);
    expect(await memberCount(team.id)).toBe(0);
  });

  test('C11b: 20 waiting requests per person', async () => {
    const org = await adult('c11borg');
    const teams: Team[] = [];
    for (let i = 0; i < 21; i += 1) teams.push(await newTeam(org));
    const player = await adult('c11bpl');
    for (let i = 0; i < 20; i += 1) {
      const res = await joinApi(player, teams[i].id);
      expect(res.status, `request ${i + 1}`).toBe(201);
    }
    const over = await joinApi(player, teams[20].id);
    expect(over.status).toBe(409);
    expect(over.body.message).toBe(REQUESTS_FULL);
    expect(await memberRow(teams[20].id, player.userId)).toBeNull();
    // Withdrawing one makes room.
    expect((await removeApi(player, teams[0].id, player.userId)).status).toBe(204);
    expect((await joinApi(player, teams[20].id)).status).toBe(201);
  });

  test('C11c: 10 teams per person, on approval, on a new request and on an invitation', async () => {
    const org = await adult('c11corg');
    const teams: Team[] = [];
    for (let i = 0; i < 12; i += 1) teams.push(await newTeam(org));
    const player = await adult('c11cpl');
    for (let i = 0; i < 11; i += 1) expect((await joinApi(player, teams[i].id)).status).toBe(201);
    for (let i = 0; i < 10; i += 1) {
      const ok = await approveApi(org, teams[i].id, player.userId);
      expect(ok.status, `approval ${i + 1}`).toBe(200);
    }
    const eleventh = await approveApi(org, teams[10].id, player.userId);
    expect(eleventh.status).toBe(409);
    expect(eleventh.body.message).toBe(CANNOT_APPROVE);
    expect((await memberRow(teams[10].id, player.userId)).status).toBe('requested');

    const invite = await inviteApi(org, teams[11].id, player.username);
    expect(invite.status).toBe(409);
    expect(invite.body.message).toBe(USER_TEAMS_FULL);
    const join = await joinApi(player, teams[11].id);
    expect(join.status).toBe(409);
    expect(join.body.message).toBe(USER_TEAMS_FULL);
    expect(await memberRow(teams[11].id, player.userId)).toBeNull();
  });
});

test.describe('Q3 rosters: loading states', () => {
  test('C12: loading, could-not-load with Try again, empty and populated list', async ({ page }) => {
    const org = await adult('c12org');
    const team = await newTeam(org);
    const viewer = await adult('c12view');
    await signIn(page, viewer);

    const members = new RegExp(`/teams/${team.id}/members$`);
    await slowGet(page, (url) => members.test(url.pathname), 3000);
    await page.goto(teamPath(team));
    await expect(page.getByRole('status').filter({ hasText: 'Loading players…' })).toBeAttached();
    await expect(page.getByText('No players on this team yet.')).toBeVisible();
    await expect(page.getByText('Anyone signed in to Soccernity can see this list.')).toHaveCount(0);
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    await failGet(page, (url) => members.test(url.pathname));
    await page.goto(teamPath(team));
    const alert = page.getByRole('alert').filter({ hasText: 'Couldn’t load this team’s players.' });
    await expect(alert).toBeVisible();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(alert).toHaveCount(0);
    await expect(page.getByText('No players on this team yet.')).toBeVisible();

    const player = await activePlayer(org, team, 'c12pl');
    await page.reload();
    await expect(page.getByText('Anyone signed in to Soccernity can see this list.')).toBeVisible();
    await expect(page.getByText('1 player', { exact: true })).toBeVisible();
    await expect(page.locator('.roster-list').getByRole('link', { name: player.username })).toBeVisible();
    await expect(page.getByText('No players on this team yet.')).toHaveCount(0);
  });
});

test.describe('Q3 rosters: who sees what', () => {
  test('C13a: signed out sees a log-in prompt and no roster call is made', async ({ page }) => {
    const org = await adult('c13aorg');
    const team = await newTeam(org);
    await activePlayer(org, team, 'c13apl');

    expect((await api('GET', `/teams/${team.id}/members`)).status).toBe(401);
    const calls = countApiRequests(page, /\/members/);
    await page.goto(teamPath(team));
    await expect(page.getByText('Log in to view this team.')).toBeVisible();
    await expect(playersHeading(page)).toHaveCount(0);
    expect(calls.count()).toBe(0);
  });

  test('C13b: another adult reads the list but has no organiser controls', async ({ browser }) => {
    const org = await adult('c13borg');
    const team = await newTeam(org);
    const player = await activePlayer(org, team, 'c13bpl');
    const asker = await adult('c13bask');
    expect((await joinApi(asker, team.id)).status).toBe(201);
    const outsider = await adult('c13bout');

    const page = await session(browser, outsider, teamPath(team));
    await expect(page.locator('.roster-list').getByRole('link', { name: player.username })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Join this team' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Waiting' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Invite a player' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Remove / })).toHaveCount(0);
    await expect(page.getByRole('link', { name: asker.username })).toHaveCount(0);
  });

  test('C13c: a confirmed under-18 reads the list and is told a guardian would be asked', async ({ browser }) => {
    const org = await adult('c13corg');
    const team = await newTeam(org);
    const player = await activePlayer(org, team, 'c13cpl');
    const minor = await confirmedMinor('c13cmin');

    const page = await session(browser, minor, teamPath(team));
    await expect(page.locator('.roster-list').getByRole('link', { name: player.username })).toBeVisible();
    await expect(page.getByText(GUARDIAN_HINT)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Join this team' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Invite a player' })).toHaveCount(0);
  });

  test('C13d: a restricted-pending under-18 can read but is refused when asking to join', async ({ browser }) => {
    const org = await adult('c13dorg');
    const team = await newTeam(org);
    const pending = await pendingMinor('c13dpend');

    const page = await session(browser, pending, teamPath(team));
    await expect(playersHeading(page)).toBeVisible();
    await page.getByRole('button', { name: 'Join this team' }).click();
    await expect(
      page.getByRole('alert').filter({ hasText: 'This account is awaiting guardian consent and cannot access this feature yet.' }),
    ).toBeVisible();
    expect(await memberRow(team.id, pending.userId)).toBeNull();
    expect(await memberCount(team.id)).toBe(0);
  });

  test('C13e: the roster and waiting list carry no more than public fields', async () => {
    const org = await adult('c13eorg');
    const team = await newTeam(org);
    const player = await activePlayer(org, team, 'c13epl');
    const asker = await adult('c13eask');
    expect((await joinApi(asker, team.id)).status).toBe(201);
    const minor = await confirmedMinor('c13emin');
    expect((await api('PATCH', `/teams/${team.id}/members/me`, { token: player.token, body: { position: 'defender' } })).status).toBe(200);

    for (const viewer of [asker, minor]) {
      const res = await rosterApi(viewer, team.id);
      expect(res.status).toBe(200);
      expect(res.body.count).toBe(1);
      expect(Object.keys(res.body.items[0]).sort()).toEqual(['avatarUrl', 'position', 'publicName', 'userId', 'username']);
      expect(res.body.items[0].position).toBe('defender');
      const text = JSON.stringify(res.body).toLowerCase();
      for (const word of ['email', 'ismin', 'dateofbirth', 'guardian', 'displayname']) expect(text).not.toContain(word);
    }

    const pending = await pendingApi(org, team.id);
    expect(pending.status).toBe(200);
    const text = JSON.stringify(pending.body).toLowerCase();
    for (const word of ['email', 'ismin', 'dateofbirth', 'guardian', 'displayname']) expect(text).not.toContain(word);
    expect(Object.keys(pending.body.items[0]).sort()).toEqual([
      'avatarUrl',
      'createdAt',
      'membershipId',
      'publicName',
      'status',
      'userId',
      'username',
    ]);
  });
});

test.describe('Q3 rosters: on a phone (390px)', () => {
  test.use({ viewport: MOBILE });

  test('C14: the organiser view fits, with 44px controls', async ({ page }) => {
    const org = await adult('c14org');
    const team = await newTeam(org);
    const player = await activePlayer(org, team, 'c14pl');
    const asker = await adult('c14ask');
    expect((await joinApi(asker, team.id)).status).toBe(201);
    const invited = await adult('c14inv');
    expect((await inviteApi(org, team.id, invited.username)).status).toBe(201);

    await signIn(page, org);
    await page.goto(teamPath(team));
    await expect(page.getByRole('heading', { name: 'Waiting' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Invite a player' })).toBeVisible();
    await expect(page.locator('.roster-list').getByRole('link', { name: player.username })).toBeVisible();

    await expectNoSideScroll(page);
    await expectTapTargets(page, '.roster-button');
    await expectTapTargets(page, '.roster-field__control');

    const inside = async () => {
      const outside = await page.locator('.roster-row').evaluateAll((rows) =>
        rows
          .map((r) => r.getBoundingClientRect())
          .filter((r) => r.left < -1 || r.right > window.innerWidth + 1)
          .map((r) => `${Math.round(r.left)}..${Math.round(r.right)}`),
      );
      expect(outside, 'roster rows run outside the 390px window').toEqual([]);
    };
    await inside();

    // The remove question, and a search result, also fit.
    await page.getByRole('button', { name: `Remove ${player.username}`, exact: true }).click();
    await expect(page.getByRole('button', { name: `Yes, remove ${player.username}`, exact: true })).toBeVisible();
    await page.getByLabel('Username', { exact: true }).fill(player.username);
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page.getByRole('button', { name: `Invite ${player.username}`, exact: true })).toBeVisible();
    await expectNoSideScroll(page);
    await expectTapTargets(page, '.roster-button');
    await inside();
  });
});
