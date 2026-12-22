import { test, expect } from '@playwright/test';
import { api, db } from '../support/helpers';
import {
  MOBILE,
  acceptedFixture,
  adult,
  cityName,
  confirmedMinor,
  countApiRequests,
  expectNoClippedText,
  expectNoSideScroll,
  expectTapTargets,
  failGet,
  newFixture,
  newTeam,
  pendingMinor,
  signIn,
  slowGet,
  stubGet,
  teamName,
  activePlayer,
} from '../support/q3-grassroots';

// QA Q3, journeys 1 and 5: /grassroots (browse and its link to registration), the team page's states, and what each
// kind of visitor can see of teams, rosters and fixtures. Real Chrome, real API, real Postgres.

const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

test.describe('Q3-5 signed out', () => {
  test('every grassroots page shows its own log-in prompt, and the app calls no grassroots API', async ({ page }) => {
    const calls = countApiRequests(page, /^\/(teams|fixtures|users\/me\/teams)/);
    const pages: Array<[string, string]> = [
      ['/grassroots', 'Log in to browse grassroots teams.'],
      [`/grassroots/${UNKNOWN_ID}`, 'Log in to view this team.'],
      [`/grassroots/${UNKNOWN_ID}/fixtures/new`, 'Log in to schedule a fixture.'],
      [`/grassroots/fixtures/${UNKNOWN_ID}`, 'Log in to manage this fixture.'],
      ['/grassroots/register', 'Log in to register a team.'],
    ];
    for (const [path, text] of pages) {
      await page.goto(path);
      const status = page.getByRole('status').filter({ hasText: text });
      await expect(status, path).toBeVisible();
      await expect(status.getByRole('link', { name: 'Log in' }), path).toHaveAttribute('href', '/login');
    }
    expect(calls.count()).toBe(0);
  });

  test('the API answers 401 to a signed-out person for every team, roster and fixture read', async () => {
    const org = await adult('q3so');
    const team = await newTeam(org);
    const fx = await newFixture(org, team.id, { opponentName: 'Riverside FC' });
    const routes = [
      '/teams',
      `/teams/${team.id}`,
      `/teams/${team.id}/fixtures`,
      `/teams/${team.id}/members`,
      `/teams/${team.id}/members/me`,
      `/teams/${team.id}/members/pending`,
      `/fixtures/${fx.id}`,
      '/fixtures/waiting',
      '/users/me/teams',
    ];
    for (const route of routes) {
      const res = await api('GET', route);
      expect(res.status, route).toBe(401);
    }
  });
});

test.describe('Q3-1 browse /grassroots', () => {
  test('the header, the two buttons, the card, the city filter and its two empty states (desktop 1280)', async ({ page }) => {
    const org = await adult('q3browse');
    const other = await adult('q3browse2');
    const city = cityName('Browse');
    const elsewhere = cityName('Elsewhere');
    const mine = await newTeam(org, { city, leagueType: 'school' });
    const theirs = await newTeam(other, { city: elsewhere });

    await signIn(page, other);
    await page.goto('/grassroots');
    await expect(page.getByRole('heading', { name: 'Teams', exact: true })).toBeVisible();
    await expect(
      page.getByText('Browse grassroots teams registered on Soccernity. Search by city to find teams near you, then open a team to see its fixtures and results.'),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Register your team' }).first()).toHaveAttribute('href', '/grassroots/register');
    await expect(page.getByRole('link', { name: 'Tournaments', exact: true })).toHaveAttribute('href', '/grassroots/tournaments');

    // The city box filters on the server (exact city), after a short pause.
    const search = page.getByRole('searchbox', { name: 'Search teams by city' });
    await search.fill(city);
    const card = page.locator('.grassroots-card', { hasText: mine.name });
    await expect(card).toBeVisible();
    await expect(page.locator('.grassroots-card')).toHaveCount(1);
    await expect(card).toContainText(`${city}  •  School`);
    await expect(card).toContainText('COMMUNITY TEAM · UNVERIFIED');
    await expect(card.locator('.grassroots-card__monogram')).toHaveText(mine.name[0].toUpperCase());
    await expect(card).toHaveAttribute('href', `/grassroots/${mine.id}`);
    await expect(page.locator('.grassroots-card', { hasText: theirs.name })).toHaveCount(0);

    // A city with nobody in it: the empty state names the city and offers registration.
    const empty = cityName('Empty');
    await search.fill(empty);
    await expect(page.getByText(`No teams in ${empty} yet`)).toBeVisible();
    await expect(
      page.getByText('No grassroots teams have registered in this city yet. Try another city, or register your own team to start logging fixtures and results.'),
    ).toBeVisible();
    await expect(page.locator('.grassroots-empty').getByRole('link', { name: 'Register your team' })).toBeVisible();
    await expect(page.locator('.grassroots-card')).toHaveCount(0);

    // Clicking a card opens the team page.
    await search.fill(elsewhere);
    await page.locator('.grassroots-card', { hasText: theirs.name }).click();
    await expect(page).toHaveURL(new RegExp(`/grassroots/${theirs.id}$`));
  });

  test('the "no teams at all" empty state, the loading state and the could-not-load state', async ({ page }) => {
    const who = await adult('q3states');
    await signIn(page, who);

    // No teams registered anywhere: answered by a stand-in, because the shared database always has teams.
    await stubGet(page, (u) => u.pathname === '/teams', { items: [], nextCursor: null });
    await page.goto('/grassroots');
    await expect(page.getByText('No teams registered yet')).toBeVisible();
    await expect(
      page.getByText('No grassroots teams have been registered on Soccernity yet. Be the first: register your team to start logging fixtures and results.'),
    ).toBeVisible();
    await expect(page.locator('.grassroots-empty').getByRole('link', { name: 'Register your team' })).toHaveAttribute('href', '/grassroots/register');
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    // Loading: held for two and a half seconds.
    await slowGet(page, (u) => u.pathname === '/teams', 3000);
    await page.goto('/grassroots');
    await expect(page.getByRole('status').filter({ hasText: 'Loading teams…' })).toHaveCount(1);
    await expect(page.locator('.grassroots-card').first()).toBeVisible({ timeout: 20_000 });
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    // Could not load.
    await failGet(page, (u) => u.pathname === '/teams');
    await page.goto('/grassroots');
    const alert = page.getByRole('alert').filter({ hasText: 'Couldn’t load teams. Please try again shortly.' });
    await expect(alert).toBeVisible();
    await expect(page.locator('.grassroots-card')).toHaveCount(0);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

  test('"Load more" adds the next page, and a failed page shows its own message', async ({ page }) => {
    const org = await adult('q3pager');
    const who = await adult('q3pager2');
    const city = cityName('Pager');
    for (let i = 0; i < 22; i += 1) await newTeam(org, { city, name: teamName(`Pager${String(i).padStart(2, '0')}`) });

    await signIn(page, who);
    await page.goto('/grassroots');
    // The list is filtered after a short pause, so wait for the filtered answer before counting cards (the unfiltered
    // list also has a full first page and would satisfy the count too early).
    const filtered = page.waitForResponse((r) => r.url().includes('/teams?') && r.url().includes(`city=${city}`));
    await page.getByRole('searchbox', { name: 'Search teams by city' }).fill(city);
    await filtered;
    await expect(page.locator('.grassroots-card')).toHaveCount(20);
    const more = page.getByRole('button', { name: 'Load more' });
    await expect(more).toBeVisible();

    // The next page fails: the list stays, the message shows, the button stays.
    await failGet(page, (u) => u.pathname === '/teams' && u.searchParams.has('cursor'));
    await more.click();
    await expect(page.getByRole('alert').filter({ hasText: /Couldn.t/ })).toBeVisible();
    await expect(page.locator('.grassroots-card')).toHaveCount(20);
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    await more.click();
    await expect(page.locator('.grassroots-card')).toHaveCount(22);
    await expect(more).toHaveCount(0);
  });

  test('a team an operator has verified shows the Verified badge on the card and on its page', async ({ page }) => {
    // WORKAROUND (labelled): nothing in the app sets `verified` (an operations decision), so the column is written directly.
    const org = await adult('q3verif');
    const who = await adult('q3verif2');
    const city = cityName('Verified');
    const team = await newTeam(org, { city });
    await db().grassrootsTeam.update({ where: { id: team.id }, data: { verified: true } });

    await signIn(page, who);
    await page.goto('/grassroots');
    await page.getByRole('searchbox', { name: 'Search teams by city' }).fill(city);
    await expect(page.locator('.grassroots-card', { hasText: team.name })).toContainText('✓ VERIFIED TEAM');
    await expect(page.locator('.grassroots-card', { hasText: team.name })).not.toContainText('UNVERIFIED');
    await page.goto(`/grassroots/${team.id}`);
    await expect(page.locator('.grassroots-badge--verified')).toHaveText('✓ VERIFIED TEAM');
  });
});

test.describe('Q3-5 team page: states', () => {
  test('a team that does not exist reads "Team not found", in the page and in the API', async ({ page }) => {
    const who = await adult('q3nf');
    await signIn(page, who);
    for (const id of [UNKNOWN_ID, 'not-an-id']) {
      await page.goto(`/grassroots/${id}`);
      await expect(page.getByRole('status').filter({ hasText: 'Team not found.' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Back to all teams' })).toHaveAttribute('href', '/grassroots');
      await expect(page.getByRole('link', { name: '← Teams' })).toHaveAttribute('href', '/grassroots');
      const res = await api('GET', `/teams/${id}`, { token: who.token });
      expect(res.status).toBe(404);
      expect(res.body.message).toBe('Team not found');
    }
    expect((await api('GET', `/teams/${UNKNOWN_ID}/fixtures`, { token: who.token })).status).toBe(404);
    expect((await api('GET', `/teams/${UNKNOWN_ID}/members`, { token: who.token })).status).toBe(404);
  });

  test('loading, could-not-load, and a failed fixtures list each have their own message', async ({ page }) => {
    const org = await adult('q3tp');
    const team = await newTeam(org);
    await signIn(page, org);

    await slowGet(page, (u) => u.pathname === `/teams/${team.id}`, 3000);
    await page.goto(`/grassroots/${team.id}`);
    await expect(page.getByRole('status').filter({ hasText: 'Loading team…' })).toHaveCount(1);
    await expect(page.getByRole('heading', { name: team.name })).toBeVisible({ timeout: 20_000 });
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    await failGet(page, (u) => u.pathname === `/teams/${team.id}`);
    await page.goto(`/grassroots/${team.id}`);
    await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t load this team. Please try again shortly.' })).toBeVisible();
    await expect(page.getByRole('link', { name: '← Teams' })).toBeVisible();
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    await failGet(page, (u) => u.pathname === `/teams/${team.id}/fixtures`);
    await page.goto(`/grassroots/${team.id}`);
    await expect(page.getByRole('heading', { name: team.name })).toBeVisible();
    await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t load this team’s fixtures.' })).toBeVisible();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

  test('the empty fixtures state reads differently for the organiser and for a visitor', async ({ page }) => {
    const org = await adult('q3empty');
    const visitor = await adult('q3empty2');
    const team = await newTeam(org);

    await signIn(page, visitor);
    await page.goto(`/grassroots/${team.id}`);
    await expect(page.getByText('No fixtures yet')).toBeVisible();
    await expect(
      page.getByText(`${team.name} has not scheduled any matches. Fixtures and results appear here as soon as the team's organiser adds them.`),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Schedule a fixture' })).toHaveCount(0);
    await expect(page.locator('.grassroots-fixture__manage')).toHaveCount(0);

    await page.context().clearCookies();
    await page.goto('/login');
    await signIn(page, org);
    await page.goto(`/grassroots/${team.id}`);
    await expect(page.getByText(`${team.name} has no matches yet. Schedule one to start logging fixtures and results.`)).toBeVisible();
    // The toolbar link and the empty-state link both go to the schedule page.
    const links = page.getByRole('link', { name: 'Schedule a fixture' });
    await expect(links).toHaveCount(2);
    await expect(links.first()).toHaveAttribute('href', `/grassroots/${team.id}/fixtures/new`);
  });
});

test.describe('Q3-5 what each kind of visitor sees', () => {
  test('other adults, a confirmed under-18 and a restricted-pending under-18 can all read teams, rosters and fixtures; none is shown organiser controls', async ({ browser }) => {
    const org = await adult('q3vis');
    const rival = await adult('q3visrival');
    const team = await newTeam(org);
    const rivalTeam = await newTeam(rival);
    const player = await activePlayer(org, team, 'q3visplayer');
    const waiting = await newFixture(org, team.id, { teamBId: rivalTeam.id, venue: 'North Pitch' });
    const free = await newFixture(org, team.id, { opponentName: 'Riverside FC', venue: 'South Pitch' });

    const viewers = {
      adult: await adult('q3visother'),
      minor: await confirmedMinor('q3vismin', 16),
      pending: await pendingMinor('q3vispend', 16),
    };
    for (const [role, who] of Object.entries(viewers)) {
      // API reads.
      const token = who.token;
      const read = async (route: string) => api('GET', route, { token });
      const t = await read(`/teams/${team.id}`);
      expect(t.status, `${role} team`).toBe(200);
      // The team carries the organiser's opaque id and nothing about them.
      expect(Object.keys(t.body).sort()).toEqual(['city', 'createdById', 'id', 'leagueType', 'name', 'verified']);
      const fxs = await read(`/teams/${team.id}/fixtures`);
      expect(fxs.status, `${role} fixtures`).toBe(200);
      expect((fxs.body.items as Array<{ id: string }>).map((f) => f.id).sort()).toEqual([free.id, waiting.id].sort());
      const one = await read(`/fixtures/${waiting.id}`);
      expect(one.status, `${role} fixture`).toBe(200);
      expect(one.body.teamBAcceptedAt).toBeNull();
      const roster = await read(`/teams/${team.id}/members`);
      expect(roster.status, `${role} roster`).toBe(200);
      expect(roster.body.count).toBe(1);
      expect(Object.keys(roster.body.items[0]).sort(), `${role} roster item`).toEqual(['avatarUrl', 'position', 'publicName', 'userId', 'username']);
      expect(roster.body.items[0]).toMatchObject({ userId: player.userId, publicName: player.username, username: player.username });
      expect(JSON.stringify(roster.body)).not.toMatch(/@qa\.soccernity\.test|isMinor|dateOfBirth|guardian/i);
      // What only the organiser may read.
      const pend = await read(`/teams/${team.id}/members/pending`);
      expect(pend.status, `${role} pending`).toBe(403);
      expect(pend.body.message).toBe('Only the team organiser can do that');
      // Writes a visitor may not make on someone else's team or fixture.
      const sched = await api('POST', '/fixtures', {
        token,
        body: { teamAId: team.id, opponentName: 'No Entry FC', scheduledAt: new Date(Date.now() + 86_400_000 * 3).toISOString() },
      });
      expect(sched.status, `${role} schedule`).toBe(403);
    }

    // The page itself: the same facts, no organiser controls.
    for (const [role, who] of Object.entries(viewers)) {
      const context = await browser.newContext();
      const page = await context.newPage();
      await signIn(page, who);
      await page.goto(`/grassroots/${team.id}`);
      await expect(page.getByRole('heading', { name: team.name }), role).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Upcoming fixtures' }), role).toBeVisible();
      await expect(page.getByText('v  Riverside FC'), role).toBeVisible();
      await expect(page.getByText(`v  ${rivalTeam.name}`), role).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Players', exact: true }), role).toBeVisible();
      await expect(page.locator('.roster-row', { hasText: player.username }), role).toBeVisible();
      await expect(page.getByRole('link', { name: 'Schedule a fixture' }), role).toHaveCount(0);
      await expect(page.locator('.grassroots-fixture__manage'), role).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Fixtures waiting for you' }), role).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Invite a player' }), role).toHaveCount(0);
      await expect(page.getByRole('button', { name: /^Remove / }), role).toHaveCount(0);
      // Another team's organiser tools are not on this page either.
      await expect(page.getByText(`Waiting for ${rivalTeam.name} to accept`), role).toHaveCount(0);
      await context.close();
    }
  });

  test('the organiser sees the schedule and manage controls, and the waiting note on a fixture the other team has not answered', async ({ page }) => {
    const org = await adult('q3orgv');
    const rival = await adult('q3orgv2');
    const team = await newTeam(org);
    const rivalTeam = await newTeam(rival);
    const waiting = await newFixture(org, team.id, { teamBId: rivalTeam.id });

    await signIn(page, org);
    await page.goto(`/grassroots/${team.id}`);
    await expect(page.getByRole('link', { name: 'Schedule a fixture' })).toHaveAttribute('href', `/grassroots/${team.id}/fixtures/new`);
    await expect(page.getByText(`Waiting for ${rivalTeam.name} to accept`)).toBeVisible();
    await expect(page.locator('.grassroots-fixture__manage')).toHaveAttribute('href', `/grassroots/fixtures/${waiting.id}`);
    await expect(page.locator('.grassroots-pill', { hasText: 'SCHEDULED' })).toBeVisible();
    // The organiser has no "Join this team" on their own team.
    await expect(page.getByRole('button', { name: 'Join this team' })).toHaveCount(0);

    // The other team's page does not list the fixture until its organiser accepts, and the creating team's does.
    const mine = await api('GET', `/teams/${team.id}/fixtures`, { token: org.token });
    const theirs = await api('GET', `/teams/${rivalTeam.id}/fixtures`, { token: rival.token });
    expect((mine.body.items as Array<{ id: string }>).map((f) => f.id)).toEqual([waiting.id]);
    expect(theirs.body.items).toEqual([]);
  });

  test('the Register your team link is offered to every signed-in visitor, including an under-18 (Decision Log #668)', async ({ page }) => {
    const minor = await confirmedMinor('q3linkmin', 16);
    await signIn(page, minor);
    await page.goto('/grassroots');
    await expect(page.getByRole('link', { name: 'Register your team' }).first()).toHaveAttribute('href', '/grassroots/register');
    await expect(page.locator('.grassroots-card').first()).toBeVisible();

    const pending = await pendingMinor('q3linkpend', 16);
    await page.context().clearCookies();
    await signIn(page, pending);
    await page.goto('/grassroots');
    await expect(page.getByRole('link', { name: 'Register your team' }).first()).toBeVisible();
    await expect(page.locator('.grassroots-card').first()).toBeVisible();
  });

  test('results show the score from each team’s own side, with Won, Drew or Lost', async ({ page }) => {
    const a = await adult('q3res1');
    const b = await adult('q3res2');
    const teamA = await newTeam(a);
    const teamB = await newTeam(b);
    const fx = await acceptedFixture(a, teamA, b, teamB);
    const done = await api('POST', `/fixtures/${fx.id}/result`, { token: a.token, body: { scoreA: 3, scoreB: 1 } });
    expect(done.status, JSON.stringify(done.body)).toBe(200);

    const visitor = await adult('q3res3');
    await signIn(page, visitor);
    await page.goto(`/grassroots/${teamA.id}`);
    const rowA = page.locator('.grassroots-fixture', { hasText: `v  ${teamB.name}` });
    await expect(rowA).toContainText('Won');
    await expect(rowA).toContainText('3 - 1');
    await expect(rowA).toContainText('FULL TIME');
    await expect(page.getByText('1 played')).toBeVisible();

    await page.goto(`/grassroots/${teamB.id}`);
    const rowB = page.locator('.grassroots-fixture', { hasText: `v  ${teamA.name}` });
    await expect(rowB).toContainText('Lost');
    await expect(rowB).toContainText('1 - 3');
  });
});

test.describe('Q3-1 browse and team page: phone layout (390px)', () => {
  test.use({ viewport: MOBILE });

  test('browse: nothing cut off, no sideways scroll, 44px buttons, the badge on one line', async ({ page }) => {
    const org = await adult('q3mb');
    const city = cityName('Phone');
    await newTeam(org, { city, name: teamName('Phone Rovers United Athletic Wanderers') });
    await signIn(page, org);
    await page.goto('/grassroots');
    await page.getByRole('searchbox', { name: 'Search teams by city' }).fill(city);
    await expect(page.locator('.grassroots-card')).toHaveCount(1);
    await expectNoSideScroll(page);
    await expectTapTargets(page, '.grassroots-btn--inline');
    await expectNoClippedText(page, '.grassroots-badge');
    const card = await page.locator('.grassroots-card').boundingBox();
    expect(card!.x + card!.width).toBeLessThanOrEqual(MOBILE.width);
  });

  test('team page: header, players and fixtures fit the screen; the Back links are on screen', async ({ page }) => {
    const org = await adult('q3mt');
    const rival = await adult('q3mt2');
    const team = await newTeam(org);
    const rivalTeam = await newTeam(rival);
    await newFixture(org, team.id, { teamBId: rivalTeam.id, venue: 'A very long venue name that has to wrap on a narrow phone screen without being cut off' });
    await newFixture(org, team.id, { opponentName: 'Riverside Athletic Wanderers Under Twelves FC' });
    await activePlayer(org, team, 'q3mtplayer');

    await signIn(page, org);
    await page.goto(`/grassroots/${team.id}`);
    await expect(page.getByRole('heading', { name: team.name })).toBeVisible();
    await expect(page.locator('.grassroots-fixture')).toHaveCount(2);
    await expectNoSideScroll(page);
    await expectTapTargets(page, '.grassroots-btn--inline');
    await expectNoClippedText(page, '.grassroots-badge');
    const back = await page.getByRole('link', { name: '← Teams' }).boundingBox();
    expect(back!.x).toBeGreaterThanOrEqual(0);
    for (const row of await page.locator('.grassroots-fixture').all()) {
      const b = await row.boundingBox();
      expect(b!.x + b!.width).toBeLessThanOrEqual(MOBILE.width + 1);
    }
  });
});
