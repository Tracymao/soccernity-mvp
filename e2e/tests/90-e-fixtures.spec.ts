import { randomUUID } from 'crypto';
import { test, expect, type Page } from '@playwright/test';
import { api, db } from '../support/helpers';
import { URLS } from '../support/stack';
import {
  MOBILE,
  acceptFixtureApi,
  acceptedFixture,
  adult,
  cityName,
  confirmedMinor,
  dateInput,
  expectNoSideScroll,
  expectTapTargets,
  failGet,
  fixtureCount,
  fixtureRow,
  inDays,
  makeDormant,
  newFixture,
  newTeam,
  notices,
  signIn,
  slowGet,
  type Person,
  type Team,
} from '../support/q3-grassroots';

// QA Q3, section E: grassroots fixtures. Scheduling (every state of the Schedule Fixture page), the opposing organiser
// accepting and declining, the creating organiser withdrawing a waiting fixture (A33), the manage page in every state
// (waiting, scheduled, live, score entry, full time, cancelled), roles, team-page lists, and the phone layout.
// Real Chrome, real API, Postgres. Every test makes its own people and teams.

// ---------------------------------------------------------------------------
// Spec-private helpers
// ---------------------------------------------------------------------------
interface Pair {
  a: Person;
  b: Person;
  teamA: Team;
  teamB: Team;
}
async function pair(): Promise<Pair> {
  const a = await adult('fxa');
  const b = await adult('fxb');
  const teamA = await newTeam(a);
  const teamB = await newTeam(b);
  return { a, b, teamA, teamB };
}

const fixturePath = (id: string) => `/grassroots/fixtures/${id}`;
const teamPath = (id: string) => `/grassroots/${id}`;
const newFixturePath = (teamId: string) => `/grassroots/${teamId}/fixtures/new`;

async function open(page: Page, who: { email: string }, path: string): Promise<void> {
  await signIn(page, who);
  await page.goto(path);
}

/** The fixture id in the "Manage this fixture" link on the "Fixture scheduled" screen. */
async function scheduledFixtureId(page: Page): Promise<string> {
  const href = await page.getByRole('link', { name: 'Manage this fixture' }).getAttribute('href');
  return href!.split('/').pop()!;
}

async function fillWhen(page: Page, days = 10): Promise<void> {
  await page.getByLabel('Match date').fill(dateInput(days));
  await page.getByLabel('Kick-off time').fill('15:30');
}

const scheduleButton = (page: Page) => page.getByRole('button', { name: 'Schedule fixture' });
const fixtureRowOn = (page: Page, text: string) => page.locator('li.grassroots-fixture', { hasText: text });

/** Every visible element matching `selector` sits inside the window (nothing pushed off either edge). */
async function expectInViewport(page: Page, selector: string): Promise<void> {
  const out = await page.locator(selector).evaluateAll((els) =>
    els
      .map((el) => ({ r: el.getBoundingClientRect(), t: (el.textContent ?? '').trim().slice(0, 40) }))
      .filter(({ r }) => r.width > 0 && r.height > 0)
      .filter(({ r }) => r.left < -1 || r.right > window.innerWidth + 1)
      .map(({ t }) => t),
  );
  expect(out, `outside the window: ${selector}`).toEqual([]);
}

/** Make the POST of one fixture action fail at the network. */
async function failPost(page: Page, action: string): Promise<void> {
  await page.route(
    (url) => url.origin === URLS.api && new RegExp(`/fixtures/[^/]+/${action}$`).test(url.pathname),
    (route) => (route.request().method() === 'POST' ? route.abort('failed') : route.fallback()),
  );
}

// ---------------------------------------------------------------------------
// E1. Schedule Fixture page: every load state
// ---------------------------------------------------------------------------
test.describe('E1 Schedule Fixture page: load states', () => {
  test('signed out: a log-in prompt, no form', async ({ page }) => {
    const a = await adult('fxa');
    const team = await newTeam(a);
    await page.goto(newFixturePath(team.id));
    await expect(page.getByText('Log in to schedule a fixture.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Log in' }).first()).toHaveAttribute('href', '/login');
    await expect(page.getByRole('heading', { name: 'Schedule a fixture' })).toHaveCount(0);
  });

  test('another adult who does not organise the team: told they can only schedule for a team they registered', async ({ page }) => {
    const a = await adult('fxa');
    const team = await newTeam(a);
    const other = await adult('fxo');
    await open(page, other, newFixturePath(team.id));
    await expect(page.getByText('You can only schedule fixtures for a team you registered.')).toBeVisible();
    await expect(page.getByRole('link', { name: `Back to ${team.name}` })).toHaveAttribute('href', teamPath(team.id));
    await expect(page.getByRole('button', { name: 'Schedule fixture' })).toHaveCount(0);
  });

  test('the organiser of ANOTHER team (flag true, not the owner) gets the same refusal', async ({ page }) => {
    const a = await adult('fxa');
    const team = await newTeam(a);
    const c = await adult('fxc');
    await newTeam(c);
    await open(page, c, newFixturePath(team.id));
    await expect(page.getByText('You can only schedule fixtures for a team you registered.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Schedule fixture' })).toHaveCount(0);
  });

  test('an unknown team: "Team not found." with a way back to all teams', async ({ page }) => {
    const a = await adult('fxa');
    await open(page, a, newFixturePath(randomUUID()));
    await expect(page.getByText('Team not found.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to all teams' })).toHaveAttribute('href', '/grassroots');
  });

  test('the team cannot be loaded: an alert that says to try again', async ({ page }) => {
    const a = await adult('fxa');
    const team = await newTeam(a);
    await signIn(page, a);
    await failGet(page, (u) => u.pathname === `/teams/${team.id}`);
    await page.goto(newFixturePath(team.id));
    await expect(page.getByRole('alert')).toContainText('Couldn’t load that team. Please try again shortly.');
    await expect(page.getByRole('button', { name: 'Schedule fixture' })).toHaveCount(0);
  });

  test('while the team loads: a loading state, then the form', async ({ page }) => {
    const a = await adult('fxa');
    const team = await newTeam(a);
    await signIn(page, a);
    await slowGet(page, (u) => u.pathname === `/teams/${team.id}`, 2500);
    await page.goto(newFixturePath(team.id));
    await expect(page.getByText('Loading…').first()).toBeAttached();
    await expect(page.getByRole('heading', { name: 'Schedule a fixture' })).toBeVisible();
  });
});

// ---------------------------------------------------------------------------
// E2. Schedule Fixture page: the form
// ---------------------------------------------------------------------------
test.describe('E2 Schedule Fixture page: the form', () => {
  test('header, your-team chip and the registered-team search (never offers the own team)', async ({ page }) => {
    const a = await adult('fxa');
    const b = await adult('fxb');
    const city = cityName();
    const teamA = await newTeam(a, { city });
    const teamB = await newTeam(b, { city });
    await open(page, a, newFixturePath(teamA.id));

    await expect(page.getByText('GRASSROOTS', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Schedule a fixture' })).toBeVisible();
    const chip = page.locator('.grassroots-teamchip').first();
    await expect(chip).toContainText(teamA.name);
    await expect(chip).toContainText(`${city} • Informal`);

    const registered = page.getByRole('radio', { name: 'Registered team' });
    await expect(registered).toHaveAttribute('aria-checked', 'true');
    await expect(
      page.getByText('Only teams already registered on Soccernity. There is no team-name search. Filter by city.'),
    ).toBeVisible();

    await page.getByLabel('Search registered teams by city').fill(city);
    const rows = page.locator('.grassroots-picker__row');
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText(teamB.name);
    await expect(page.locator('.grassroots-picker__results')).not.toContainText(teamA.name);

    await rows.first().click();
    const picked = page.locator('.grassroots-picker .grassroots-teamchip');
    await expect(picked).toContainText(teamB.name);
    await picked.getByRole('button', { name: 'Change' }).click();
    await expect(page.getByLabel('Search registered teams by city')).toBeVisible();
    await expect(page.locator('.grassroots-picker .grassroots-teamchip')).toHaveCount(0);
  });

  test('a city with no teams: "No registered teams found in that city."', async ({ page }) => {
    const a = await adult('fxa');
    const teamA = await newTeam(a);
    await open(page, a, newFixturePath(teamA.id));
    await page.getByLabel('Search registered teams by city').fill(cityName('Empty'));
    await expect(page.getByText('No registered teams found in that city.')).toBeVisible();
    await expect(page.locator('.grassroots-picker__row')).toHaveCount(0);
  });

  test('the three opponent modes show their own field and hint', async ({ page }) => {
    const a = await adult('fxa');
    const teamA = await newTeam(a);
    await open(page, a, newFixturePath(teamA.id));

    await page.getByRole('radio', { name: 'Other team' }).click();
    await expect(page.getByRole('radio', { name: 'Other team' })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByLabel('Opponent name')).toBeVisible();
    await expect(
      page.getByText('A team that isn’t on Soccernity. Shown by name on your team page, without a crest.'),
    ).toBeVisible();
    await expect(page.getByLabel('Search registered teams by city')).toHaveCount(0);

    await page.getByRole('radio', { name: 'Decide later' }).click();
    await expect(page.getByText('The fixture shows as “Opponent TBC” on your team page until you add one.')).toBeVisible();
    await expect(page.getByLabel('Opponent name')).toHaveCount(0);

    await page.getByRole('radio', { name: 'Registered team' }).click();
    await expect(page.getByLabel('Search registered teams by city')).toBeVisible();
  });

  test('the submit button waits for a date and a time, and for a name in "Other team" (spaces alone do not count)', async ({ page }) => {
    const a = await adult('fxa');
    const teamA = await newTeam(a);
    await open(page, a, newFixturePath(teamA.id));

    await expect(scheduleButton(page)).toBeDisabled();
    await page.getByLabel('Match date').fill(dateInput(10));
    await expect(scheduleButton(page)).toBeDisabled();
    await page.getByLabel('Kick-off time').fill('15:30');
    await expect(scheduleButton(page)).toBeEnabled();

    await page.getByRole('radio', { name: 'Other team' }).click();
    await expect(scheduleButton(page)).toBeDisabled();
    await page.getByLabel('Opponent name').fill('     ');
    await expect(scheduleButton(page)).toBeDisabled();
    await page.getByLabel('Opponent name').fill('Riverside FC');
    await expect(scheduleButton(page)).toBeEnabled();

    await page.getByRole('radio', { name: 'Decide later' }).click();
    await expect(scheduleButton(page)).toBeEnabled();
  });

  test('Cancel goes back to the team page and saves nothing', async ({ page }) => {
    const a = await adult('fxa');
    const teamA = await newTeam(a);
    await open(page, a, newFixturePath(teamA.id));
    await fillWhen(page);
    await page.getByRole('link', { name: 'Cancel' }).click();
    await expect(page).toHaveURL(new RegExp(`${teamPath(teamA.id)}$`));
    expect(await fixtureCount(teamA.id)).toBe(0);
  });

  test('"Registered team" with nobody picked still submits: the code sends no opponent, so it is an "Opponent TBC" fixture', async ({ page }) => {
    const a = await adult('fxa');
    const teamA = await newTeam(a);
    await open(page, a, newFixturePath(teamA.id));
    await fillWhen(page);
    await scheduleButton(page).click();
    await expect(page.getByRole('heading', { name: 'Fixture scheduled' })).toBeVisible();
    await expect(page.getByText(`${teamA.name} vs an opponent to be confirmed is on your team page.`)).toBeVisible();
    const row = await fixtureRow(await scheduledFixtureId(page));
    expect(row.teamBId).toBeNull();
    expect(row.opponentName).toBeNull();
    expect(row.status).toBe('scheduled');
  });
});

// ---------------------------------------------------------------------------
// E3 / E4. Scheduling in the UI
// ---------------------------------------------------------------------------
test.describe('E3 scheduling against another organiser’s registered team', () => {
  test('the fixture waits for the other organiser; both team pages and the API show it as they should', async ({ page, browser }) => {
    const { a, b, teamA, teamB } = await pair();
    const venue = 'Pitch Seven';
    await open(page, a, newFixturePath(teamA.id));
    await page.getByLabel('Search registered teams by city').fill(teamB.city);
    await page.locator('.grassroots-picker__row', { hasText: teamB.name }).click();
    await fillWhen(page, 12);
    await page.getByLabel('Venue (optional)').fill(venue);
    await scheduleButton(page).click();

    await expect(page.getByRole('heading', { name: 'Fixture scheduled' })).toBeVisible();
    await expect(
      page.getByText(`${teamA.name} vs ${teamB.name} is on your team page. Come back to start the match and log the result once it’s played.`),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to team page' })).toHaveAttribute('href', teamPath(teamA.id));
    const id = await scheduledFixtureId(page);

    const row = await fixtureRow(id);
    expect(row.teamAId).toBe(teamA.id);
    expect(row.teamBId).toBe(teamB.id);
    expect(row.teamBAcceptedAt).toBeNull();
    expect(row.status).toBe('scheduled');
    expect(row.venue).toBe(venue);
    const told = await notices(b.userId, 'fixture_scheduled');
    expect(told.map((n: { payloadRefId: string }) => n.payloadRefId)).toEqual([id]);

    // The creating organiser's team page: the row, the waiting line, the pill and the Manage link.
    await page.goto(teamPath(teamA.id));
    const mine = fixtureRowOn(page, teamB.name);
    await expect(mine).toContainText(`v ${teamB.name}`);
    await expect(mine).toContainText(`Waiting for ${teamB.name} to accept`);
    await expect(mine).toContainText('AWAITING REPLY');
    await expect(mine).not.toContainText('SCHEDULED');
    await expect(mine).toContainText(venue);
    await expect(mine.getByRole('link', { name: 'Manage' })).toHaveAttribute('href', fixturePath(id));

    // The other organiser's team page: "Fixtures waiting for you", not an upcoming fixture.
    const ctx = await browser.newContext();
    const other = await ctx.newPage();
    await open(other, b, teamPath(teamB.id));
    await expect(other.getByRole('heading', { name: 'Fixtures waiting for you' })).toBeVisible();
    await expect(other.locator('section[aria-labelledby="grassroots-waiting"] .grassroots-section__count')).toHaveText('1 fixture');
    const theirs = fixtureRowOn(other, teamA.name);
    await expect(theirs).toContainText(`v ${teamA.name}`);
    await expect(theirs).toContainText(venue);
    await expect(other.getByRole('heading', { name: 'Upcoming fixtures' })).toHaveCount(0);
    await ctx.close();

    // API: listed on A's page, not on B's.
    const aList = await api('GET', `/teams/${teamA.id}/fixtures`, { token: a.token });
    const bList = await api('GET', `/teams/${teamB.id}/fixtures`, { token: b.token });
    expect((aList.body.items as Array<{ id: string }>).map((f) => f.id)).toContain(id);
    expect((bList.body.items as Array<{ id: string }>).map((f) => f.id)).not.toContain(id);
  });

  test('one person organising both teams: accepted at once, and nobody is notified', async ({ page }) => {
    const a = await adult('fxa');
    const teamA = await newTeam(a);
    const teamB = await newTeam(a);
    await open(page, a, newFixturePath(teamA.id));
    await page.getByLabel('Search registered teams by city').fill(teamB.city);
    await page.locator('.grassroots-picker__row', { hasText: teamB.name }).click();
    await fillWhen(page);
    await scheduleButton(page).click();
    await expect(page.getByRole('heading', { name: 'Fixture scheduled' })).toBeVisible();
    const id = await scheduledFixtureId(page);
    const row = await fixtureRow(id);
    expect(row.teamBId).toBe(teamB.id);
    expect(row.teamBAcceptedAt).not.toBeNull();
    expect(await notices(a.userId, 'fixture_scheduled')).toHaveLength(0);
  });
});

test.describe('E4 other team and decide later', () => {
  test('a team that is not on Soccernity: stored by name, nothing to accept, no notice, "?" crest, name on the fixture page', async ({ page }) => {
    const a = await adult('fxa');
    const teamA = await newTeam(a);
    await open(page, a, newFixturePath(teamA.id));
    await page.getByRole('radio', { name: 'Other team' }).click();
    await page.getByLabel('Opponent name').fill('  Riverside FC  ');
    await fillWhen(page);
    await page.getByLabel('Venue (optional)').fill('Teslim Pitch');
    await scheduleButton(page).click();

    await expect(page.getByRole('heading', { name: 'Fixture scheduled' })).toBeVisible();
    await expect(page.getByText(`${teamA.name} vs Riverside FC is on your team page.`)).toBeVisible();
    const id = await scheduledFixtureId(page);
    const row = await fixtureRow(id);
    expect(row.opponentName).toBe('Riverside FC');
    expect(row.teamBId).toBeNull();
    expect(row.teamBAcceptedAt).toBeNull();
    expect(await db().notification.count({ where: { payloadRefId: id, type: 'fixture_scheduled' } })).toBe(0);

    await page.getByRole('link', { name: 'Manage this fixture' }).click();
    await expect(page.getByRole('heading', { name: 'Match day' })).toBeVisible();
    await expect(page.locator('.grassroots-fixcard__sidename', { hasText: 'Riverside FC' })).toBeVisible();

    await page.goto(teamPath(teamA.id));
    const line = fixtureRowOn(page, 'Riverside FC');
    await expect(line).toContainText('v Riverside FC');
    await expect(line.locator('.grassroots-fixture__crest--none')).toHaveText('?');
    await expect(line).not.toContainText('Waiting for');
  });

  test('decide later: "Opponent TBC" on the lede, the fixture page and the team page', async ({ page }) => {
    const a = await adult('fxa');
    const teamA = await newTeam(a);
    await open(page, a, newFixturePath(teamA.id));
    await page.getByRole('radio', { name: 'Decide later' }).click();
    await fillWhen(page);
    await scheduleButton(page).click();
    await expect(page.getByRole('heading', { name: 'Fixture scheduled' })).toBeVisible();
    await expect(page.getByText(`${teamA.name} vs an opponent to be confirmed is on your team page.`)).toBeVisible();
    const id = await scheduledFixtureId(page);

    await page.goto(fixturePath(id));
    await expect(page.locator('.grassroots-fixcard__sidename', { hasText: 'Opponent TBC' })).toBeVisible();
    await page.goto(teamPath(teamA.id));
    await expect(fixtureRowOn(page, 'Opponent TBC')).toContainText('v Opponent TBC');
  });
});

// ---------------------------------------------------------------------------
// E5. Sensitive-content screen on fixtures
// ---------------------------------------------------------------------------
test.describe('E5 sensitive-content screen on a fixture', () => {
  const TITLE = 'This looks like it may mention something sensitive about someone. Are you sure you want to share this publicly?';

  test('opponent name: warned, nothing saved, edit withdraws it, Share anyway (by keyboard) saves it and logs a report', async ({ page }) => {
    const a = await adult('fxa');
    const teamA = await newTeam(a);
    await open(page, a, newFixturePath(teamA.id));
    await page.getByRole('radio', { name: 'Other team' }).click();
    await page.getByLabel('Opponent name').fill('Christian Youth FC');
    await fillWhen(page);
    await scheduleButton(page).click();

    const warning = page.getByRole('alertdialog');
    await expect(warning).toContainText(TITLE);
    await expect(warning).toContainText('Flagged: Opponent name.');
    await expect(warning).toContainText('Nothing has been saved yet.');
    expect(await fixtureCount(teamA.id)).toBe(0);

    // Escape changes nothing.
    await page.keyboard.press('Escape');
    await expect(warning).toBeVisible();
    expect(await fixtureCount(teamA.id)).toBe(0);

    // "Edit what I wrote" goes back to the form with the text kept.
    await warning.getByRole('button', { name: 'Edit what I wrote' }).click();
    await expect(warning).toHaveCount(0);
    await expect(page.getByLabel('Opponent name')).toHaveValue('Christian Youth FC');
    await expect(scheduleButton(page)).toBeVisible();

    // Editing the field withdraws a warning that is showing.
    await scheduleButton(page).click();
    await expect(warning).toBeVisible();
    await page.getByLabel('Opponent name').fill('Christian Youth FC Two');
    await expect(warning).toHaveCount(0);
    expect(await fixtureCount(teamA.id)).toBe(0);

    // Share anyway, by keyboard.
    await scheduleButton(page).click();
    await expect(warning).toBeVisible();
    await warning.getByRole('button', { name: 'Share anyway' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Fixture scheduled' })).toBeVisible();
    const id = await scheduledFixtureId(page);
    expect((await fixtureRow(id)).opponentName).toBe('Christian Youth FC Two');

    const reports = await db().report.findMany({ where: { targetType: 'fixture', targetId: id } });
    expect(reports).toHaveLength(1);
    expect(reports[0].reporterId).toBeNull();
    expect(reports[0].reason.startsWith('[Automated: pre-publication sensitive-content screen]')).toBe(true);
    expect(reports[0].reason).toContain('opponentName');
    expect(reports[0].reason).not.toContain('Christian');
  });

  test('venue: "Flagged: Venue."', async ({ page }) => {
    const a = await adult('fxa');
    const teamA = await newTeam(a);
    await open(page, a, newFixturePath(teamA.id));
    await page.getByRole('radio', { name: 'Decide later' }).click();
    await fillWhen(page);
    await page.getByLabel('Venue (optional)').fill('Church Lane Pitch');
    await scheduleButton(page).click();
    const warning = page.getByRole('alertdialog');
    await expect(warning).toContainText('Flagged: Venue.');
    expect(await fixtureCount(teamA.id)).toBe(0);
    await warning.getByRole('button', { name: 'Edit what I wrote' }).click();
    await expect(page.getByLabel('Venue (optional)')).toHaveValue('Church Lane Pitch');
  });
});

// ---------------------------------------------------------------------------
// E6. POST /fixtures refusals
// ---------------------------------------------------------------------------
test.describe('E6 POST /fixtures refusals', () => {
  test('every refusal leaves nothing behind', async () => {
    const { a, b, teamA, teamB } = await pair();
    const base = { teamAId: teamA.id, scheduledAt: inDays(4) };
    const post = (body: unknown, token: string | undefined = a.token) => api('POST', '/fixtures', { token, body });

    const both = await post({ ...base, teamBId: teamB.id, opponentName: 'Riverside FC' });
    expect(both.status).toBe(400);
    expect(both.body.message).toBe('Provide either a registered opponent team or an opponent name, not both.');

    const same = await post({ ...base, teamBId: teamA.id });
    expect(same.status).toBe(400);
    expect(same.body.message).toBe('A fixture cannot have the same team on both sides');

    const unknown = await post({ ...base, teamAId: randomUUID() });
    expect(unknown.status).toBe(404);
    expect(unknown.body.message).toBe('Team not found');

    expect((await post({ ...base, teamAId: 'not-a-uuid' })).status).toBe(400);
    expect((await post({ ...base, scheduledAt: 'tomorrow' })).status).toBe(400);
    expect((await post({ teamAId: teamA.id })).status).toBe(400);
    expect((await post({ ...base, venue: 'x' })).status).toBe(400);
    expect((await post({ ...base, opponentName: 'a'.repeat(121) })).status).toBe(400);
    expect((await post({ ...base, status: 'live' })).status).toBe(400);

    const notMine = await post(base, b.token);
    expect(notMine.status).toBe(403);
    expect(notMine.body.message).toBe('You may only create fixtures for a team you registered');

    // Not through `post`: its default token would be used for an undefined argument.
    expect((await api('POST', '/fixtures', { body: base })).status).toBe(401);
    expect(await fixtureCount(teamA.id)).toBe(0);
  });

  test('whitespace-only opponent name next to a registered team is ignored (created, name null)', async () => {
    const { a, teamA, teamB } = await pair();
    const res = await api('POST', '/fixtures', {
      token: a.token,
      body: { teamAId: teamA.id, teamBId: teamB.id, opponentName: '    ', scheduledAt: inDays(4) },
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.opponentName).toBeNull();
    expect(res.body.teamBId).toBe(teamB.id);
    expect(await fixtureCount(teamA.id)).toBe(1);
  });

  test('flagged text without confirmSensitive is a 422 that names the field but never echoes the text; confirmed, it saves', async () => {
    const { a, teamA } = await pair();
    const body = { teamAId: teamA.id, opponentName: 'Christian Youth FC', scheduledAt: inDays(4) };
    const refused = await api('POST', '/fixtures', { token: a.token, body });
    expect(refused.status).toBe(422);
    expect(refused.body.code).toBe('sensitive_content_review_required');
    expect(refused.body.flaggedFields.map((f: { field: string }) => f.field)).toEqual(['opponentName']);
    expect(JSON.stringify(refused.body)).not.toContain('Christian');
    expect(await fixtureCount(teamA.id)).toBe(0);

    const ok = await api('POST', '/fixtures', { token: a.token, body: { ...body, confirmSensitive: true } });
    expect(ok.status, JSON.stringify(ok.body)).toBe(201);
    expect(await fixtureCount(teamA.id)).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// E7. The opposing organiser accepts
// ---------------------------------------------------------------------------
test.describe('E7 accepting a fixture', () => {
  test('Accept in the UI: it leaves "waiting", joins Upcoming, the creator is told once, a repeat accept adds no notice', async ({ page }) => {
    const { a, b, teamA, teamB } = await pair();
    const fx = await newFixture(a, teamA.id, { teamBId: teamB.id, venue: 'Pitch Nine' });
    await open(page, b, teamPath(teamB.id));
    await expect(page.getByRole('heading', { name: 'Fixtures waiting for you' })).toBeVisible();
    await page.getByRole('button', { name: 'Accept', exact: true }).click();

    await expect(page.getByRole('heading', { name: 'Fixtures waiting for you' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Upcoming fixtures' })).toBeVisible();
    await expect(fixtureRowOn(page, teamA.name)).toContainText('Pitch Nine');
    expect((await fixtureRow(fx.id)).teamBAcceptedAt).not.toBeNull();

    const told = await notices(a.userId, 'fixture_accepted');
    expect(told.map((n: { payloadRefId: string }) => n.payloadRefId)).toEqual([fx.id]);

    const again = await api('POST', `/fixtures/${fx.id}/accept`, { token: b.token });
    expect(again.status).toBe(200);
    expect(await notices(a.userId, 'fixture_accepted')).toHaveLength(1);

    const bList = await api('GET', `/teams/${teamB.id}/fixtures`, { token: b.token });
    expect((bList.body.items as Array<{ id: string }>).map((f) => f.id)).toContain(fx.id);
  });

  test('a network failure on Accept: "Couldn\'t accept that fixture. Please try again." and nothing changes', async ({ page }) => {
    const { a, b, teamA, teamB } = await pair();
    const fx = await newFixture(a, teamA.id, { teamBId: teamB.id });
    await signIn(page, b);
    await failPost(page, 'accept');
    await page.goto(teamPath(teamB.id));
    await page.getByRole('button', { name: 'Accept', exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: "Couldn't accept that fixture. Please try again." })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Fixtures waiting for you' })).toBeVisible();
    expect((await fixtureRow(fx.id)).teamBAcceptedAt).toBeNull();
    expect(await notices(a.userId, 'fixture_accepted')).toHaveLength(0);
  });

  test('API refusals: an unrelated organiser 403, a free-text fixture 409 for its creator and 403 for others, unknown 404', async () => {
    const { a, b, teamA, teamB } = await pair();
    const c = await adult('fxc');
    await newTeam(c);
    const fx = await newFixture(a, teamA.id, { teamBId: teamB.id });

    const stranger = await api('POST', `/fixtures/${fx.id}/accept`, { token: c.token });
    expect(stranger.status).toBe(403);
    expect(stranger.body.message).toBe('Only the organiser of the opposing team can accept this fixture');
    const creator = await api('POST', `/fixtures/${fx.id}/accept`, { token: a.token });
    expect(creator.status).toBe(403);
    expect((await fixtureRow(fx.id)).teamBAcceptedAt).toBeNull();

    const free = await newFixture(a, teamA.id, { opponentName: 'Riverside FC' });
    const byCreator = await api('POST', `/fixtures/${free.id}/accept`, { token: a.token });
    expect(byCreator.status).toBe(409);
    expect(byCreator.body.message).toBe('This fixture has no registered opponent to accept it');
    expect((await api('POST', `/fixtures/${free.id}/accept`, { token: b.token })).status).toBe(403);

    expect((await api('POST', `/fixtures/${randomUUID()}/accept`, { token: b.token })).status).toBe(404);
    expect((await api('POST', `/fixtures/${fx.id}/accept`)).status).toBe(401);
  });
});

// ---------------------------------------------------------------------------
// E8. The opposing organiser declines
// ---------------------------------------------------------------------------
test.describe('E8 declining a fixture', () => {
  test('the question, Keep and Escape change nothing; "Yes, decline it" removes it for both and tells the creator', async ({ page, browser }) => {
    const { a, b, teamA, teamB } = await pair();
    const fx = await newFixture(a, teamA.id, { teamBId: teamB.id });
    await open(page, b, teamPath(teamB.id));
    await expect(page.getByRole('heading', { name: 'Fixtures waiting for you' })).toBeVisible();

    await page.getByRole('button', { name: 'Decline', exact: true }).click();
    await expect(
      page.getByText(`Decline this fixture? It will be removed for both teams, and the organiser of ${teamA.name} is told.`),
    ).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Yes, decline it' })).toBeVisible();
    expect(await fixtureRow(fx.id)).not.toBeNull();

    await page.getByRole('button', { name: 'Keep the fixture' }).click();
    await expect(page.getByRole('button', { name: 'Accept', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Yes, decline it' })).toHaveCount(0);
    expect(await fixtureRow(fx.id)).not.toBeNull();

    await page.getByRole('button', { name: 'Decline', exact: true }).click();
    await page.getByRole('button', { name: 'Yes, decline it' }).click();
    await expect(page.getByRole('heading', { name: 'Fixtures waiting for you' })).toHaveCount(0);
    expect(await fixtureRow(fx.id)).toBeNull();

    const told = await notices(a.userId, 'fixture_declined');
    expect(told).toHaveLength(1);
    expect(told[0].payloadRefId).toBe(`${teamA.id}:${teamB.id}`);
    expect(told[0].actorId).toBe(b.userId);
    expect(await db().notification.count({ where: { payloadRefId: fx.id } })).toBe(0);

    const ctx = await browser.newContext();
    const mine = await ctx.newPage();
    await open(mine, a, teamPath(teamA.id));
    await expect(mine.getByText('No fixtures yet')).toBeVisible();
    await expect(fixtureRowOn(mine, teamB.name)).toHaveCount(0);
    await ctx.close();
  });

  test('API: a second decline is a 404, the creator is refused, an accepted fixture can no longer be declined', async () => {
    const { a, b, teamA, teamB } = await pair();
    const fx = await newFixture(a, teamA.id, { teamBId: teamB.id });
    const byCreator = await api('POST', `/fixtures/${fx.id}/decline`, { token: a.token });
    expect(byCreator.status).toBe(403);
    expect(byCreator.body.message).toBe('Only the organiser of the opposing team can decline this fixture');
    expect(await fixtureRow(fx.id)).not.toBeNull();

    expect((await api('POST', `/fixtures/${fx.id}/decline`, { token: b.token })).status).toBe(204);
    expect((await api('POST', `/fixtures/${fx.id}/decline`, { token: b.token })).status).toBe(404);

    const kept = await newFixture(a, teamA.id, { teamBId: teamB.id });
    await acceptFixtureApi(b, kept.id);
    const late = await api('POST', `/fixtures/${kept.id}/decline`, { token: b.token });
    expect(late.status).toBe(409);
    expect(late.body.message).toBe('This fixture is no longer waiting for the opposing team to answer');
    expect(await fixtureRow(kept.id)).not.toBeNull();
  });
});

// ---------------------------------------------------------------------------
// E9. The creating organiser withdraws (A33)
// ---------------------------------------------------------------------------
test.describe('E9 withdrawing a waiting fixture', () => {
  test('the waiting page offers only Withdraw; Keep and Escape change nothing; Yes removes it and goes to the team page', async ({ page }) => {
    const { a, b, teamA, teamB } = await pair();
    const fx = await newFixture(a, teamA.id, { teamBId: teamB.id });
    await open(page, a, fixturePath(fx.id));

    await expect(page.getByRole('heading', { name: 'Match day' })).toBeVisible();
    await expect(
      page.getByText(`This fixture is waiting for the organiser of ${teamB.name} to accept it. You can start it once they have.`),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Withdraw this fixture' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start match' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'The match has already been played. Log the result' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Cancel this fixture' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Withdraw this fixture' }).click();
    const group = page.getByRole('group', { name: 'Withdraw this fixture' });
    await expect(group).toContainText(`Withdraw this fixture? It’s removed for both teams, and the organiser of ${teamB.name} is told.`);

    await page.keyboard.press('Escape');
    await expect(group).toBeVisible();
    expect(await fixtureRow(fx.id)).not.toBeNull();

    await group.getByRole('button', { name: 'Keep the fixture' }).click();
    await expect(group).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Withdraw this fixture' })).toBeVisible();
    expect(await fixtureRow(fx.id)).not.toBeNull();

    await page.getByRole('button', { name: 'Withdraw this fixture' }).click();
    await page.getByRole('button', { name: 'Yes, withdraw it' }).click();
    await expect(page).toHaveURL(new RegExp(`${teamPath(teamA.id)}$`));
    expect(await fixtureRow(fx.id)).toBeNull();

    const told = await notices(b.userId, 'fixture_withdrawn');
    expect(told).toHaveLength(1);
    expect(told[0].payloadRefId).toBe(`${teamA.id}:${teamB.id}`);
    expect(told[0].actorId).toBe(a.userId);
    expect(await db().notification.count({ where: { payloadRefId: fx.id } })).toBe(0);
  });

  test('the other organiser sees the waiting page without Withdraw, Start, Log or Cancel', async ({ page }) => {
    const { a, b, teamA, teamB } = await pair();
    const fx = await newFixture(a, teamA.id, { teamBId: teamB.id });
    await open(page, b, fixturePath(fx.id));
    await expect(page.getByRole('heading', { name: 'Match day' })).toBeVisible();
    // The read-only note shows until the page has read who this person is; once it is gone the page is settled.
    await expect(page.getByText('Only a team organiser can start this match or log its result.')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Withdraw this fixture' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Start match' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'The match has already been played. Log the result' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Cancel this fixture' })).toHaveCount(0);
  });

  test('a stale page: the other organiser accepts first, so the withdraw is refused and the fixture stays', async ({ page }) => {
    const { a, b, teamA, teamB } = await pair();
    const fx = await newFixture(a, teamA.id, { teamBId: teamB.id });
    await open(page, a, fixturePath(fx.id));
    await expect(page.getByRole('button', { name: 'Withdraw this fixture' })).toBeVisible();
    await acceptFixtureApi(b, fx.id);

    await page.getByRole('button', { name: 'Withdraw this fixture' }).click();
    await page.getByRole('button', { name: 'Yes, withdraw it' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'This fixture has already been answered.' })).toBeVisible();
    expect((await fixtureRow(fx.id)).teamBAcceptedAt).not.toBeNull();
    expect(await notices(b.userId, 'fixture_withdrawn')).toHaveLength(0);
    // The page re-read the fixture: it is accepted now, so it offers Start.
    await expect(page.getByRole('button', { name: 'Start match' })).toBeVisible();
  });

  test('API refusals: not the creator 403, accepted 409, free-text 409, unknown 404, second withdraw 404', async () => {
    const { a, b, teamA, teamB } = await pair();
    const fx = await newFixture(a, teamA.id, { teamBId: teamB.id });

    const notCreator = await api('POST', `/fixtures/${fx.id}/withdraw`, { token: b.token });
    expect(notCreator.status).toBe(403);
    expect(notCreator.body.message).toBe('Only the organiser of the team that created this fixture can withdraw it');
    expect(await fixtureRow(fx.id)).not.toBeNull();

    const accepted = await newFixture(a, teamA.id, { teamBId: teamB.id });
    await acceptFixtureApi(b, accepted.id);
    const late = await api('POST', `/fixtures/${accepted.id}/withdraw`, { token: a.token });
    expect(late.status).toBe(409);
    expect(late.body.message).toBe('This fixture is no longer waiting for the opposing team to answer');

    const free = await newFixture(a, teamA.id, { opponentName: 'Riverside FC' });
    expect((await api('POST', `/fixtures/${free.id}/withdraw`, { token: a.token })).status).toBe(409);

    expect((await api('POST', `/fixtures/${randomUUID()}/withdraw`, { token: a.token })).status).toBe(404);
    expect((await api('POST', `/fixtures/${fx.id}/withdraw`, { token: a.token })).status).toBe(204);
    expect((await api('POST', `/fixtures/${fx.id}/withdraw`, { token: a.token })).status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// E10. The manage page in every state
// ---------------------------------------------------------------------------
test.describe('E10 fixture manage page', () => {
  test('signed out: a log-in prompt', async ({ page }) => {
    const { a, teamA } = await pair();
    const fx = await newFixture(a, teamA.id);
    await page.goto(fixturePath(fx.id));
    await expect(page.getByText('Log in to manage this fixture.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Log in' }).first()).toHaveAttribute('href', '/login');
  });

  test('unknown fixture: "Fixture not found."; load failure: an alert to try again; loading state', async ({ page }) => {
    const a = await adult('fxa');
    await open(page, a, fixturePath(randomUUID()));
    await expect(page.getByText('Fixture not found.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to teams' })).toHaveAttribute('href', '/grassroots');

    const teamA = await newTeam(a);
    const fx = await newFixture(a, teamA.id);
    await failGet(page, (u) => u.pathname === `/fixtures/${fx.id}`);
    await page.goto(fixturePath(fx.id));
    await expect(page.getByRole('alert')).toContainText('Couldn’t load that fixture. Please try again shortly.');
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    await slowGet(page, (u) => u.pathname === `/fixtures/${fx.id}`, 2500);
    await page.goto(fixturePath(fx.id));
    await expect(page.getByText('Loading fixture…').first()).toBeAttached();
    await expect(page.getByRole('heading', { name: 'Match day' })).toBeVisible();
  });

  test('scheduled to live to result saved to full time: every state of the page', async ({ page }) => {
    const { a, b, teamA, teamB } = await pair();
    const fx = await acceptedFixture(a, teamA, b, teamB, { venue: 'Pitch Four' });
    await open(page, a, fixturePath(fx.id));

    await expect(page.getByRole('heading', { name: 'Match day' })).toBeVisible();
    await expect(
      page.getByText("When the match kicks off, start it here. You'll be able to log the score while it's in play."),
    ).toBeVisible();
    await expect(page.locator('.grassroots-pill', { hasText: 'SCHEDULED' })).toBeVisible();
    await expect(page.getByText('Venue · Pitch Four')).toBeVisible();
    await expect(page.locator('.grassroots-fixcard__sidename').first()).toHaveText(teamA.name);
    await expect(page.locator('.grassroots-fixcard__sidename').nth(1)).toHaveText(teamB.name);
    await expect(page.getByRole('button', { name: 'Start match' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'The match has already been played. Log the result' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cancel this fixture' })).toBeVisible();
    await expect(page.getByRole('link', { name: `← ${teamA.name}` })).toHaveAttribute('href', teamPath(teamA.id));

    await page.getByRole('button', { name: 'Start match' }).click();
    await expect(page.getByRole('heading', { name: 'Match in play' })).toBeVisible();
    await expect(page.getByText('The match is live. Set the final score and end the match to save it.')).toBeVisible();
    await expect(page.locator('.grassroots-pill--live')).toContainText('LIVE');
    await expect(page.getByRole('button', { name: 'Cancel this fixture' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Start match' })).toHaveCount(0);
    expect((await fixtureRow(fx.id)).status).toBe('live');

    await page.getByRole('button', { name: 'Log the result' }).click();
    await expect(page.getByRole('heading', { name: 'Log the result' })).toBeVisible();
    await expect(page.getByText('A fixture can only be scored once')).toBeVisible();
    await expect(page.getByRole('button', { name: `Decrease ${teamA.name} score` })).toBeDisabled();
    await expect(page.getByRole('button', { name: `Decrease ${teamB.name} score` })).toBeDisabled();

    // Cancel goes back without saving.
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Match in play' })).toBeVisible();
    expect((await fixtureRow(fx.id)).result).toBeNull();

    await page.getByRole('button', { name: 'Log the result' }).click();
    const home = page.getByRole('button', { name: `Increase ${teamA.name} score` });
    await home.click();
    await home.click();
    await page.getByRole('button', { name: `Increase ${teamB.name} score` }).click();
    await expect(page.locator('.grassroots-stepper__value').nth(0)).toHaveText('2');
    await expect(page.locator('.grassroots-stepper__value').nth(1)).toHaveText('1');
    await expect(page.getByRole('button', { name: `Decrease ${teamA.name} score` })).toBeEnabled();
    await page.getByRole('button', { name: 'End match & save result' }).click();

    await expect(page.getByRole('heading', { name: 'Result saved' })).toBeVisible();
    await expect(page.getByText('The final score is live on your team page. Anyone can see it now.')).toBeVisible();
    await expect(page.locator('.grassroots-fixcard__bigscore')).toHaveText('2 - 1');
    await expect(page.locator('.grassroots-pill', { hasText: 'FULL TIME' })).toBeVisible();
    const saved = await fixtureRow(fx.id);
    expect(saved.status).toBe('full_time');
    expect([saved.result.scoreA, saved.result.scoreB, saved.result.enteredById]).toEqual([2, 1, a.userId]);
    expect(await notices(b.userId, 'result_logged')).toHaveLength(1);

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Full time' })).toBeVisible();
    await expect(page.getByText('This fixture is over. The score below is on your team page.')).toBeVisible();
    await expect(page.locator('.grassroots-fixcard__bigscore')).toHaveText('2 - 1');
    await expect(page.getByRole('link', { name: 'View on team page' })).toHaveAttribute('href', teamPath(teamA.id));

    // First write is final.
    const second = await api('POST', `/fixtures/${fx.id}/result`, { token: b.token, body: { scoreA: 9, scoreB: 9 } });
    expect(second.status).toBe(409);
    expect(second.body.message).toBe("A result has already been recorded for this fixture and can't be changed");
    const still = await fixtureRow(fx.id);
    expect([still.result.scoreA, still.result.scoreB]).toEqual([2, 1]);
  });

  test('"The match has already been played": score straight from scheduled, no live step', async ({ page }) => {
    const { a, b, teamA, teamB } = await pair();
    const fx = await acceptedFixture(a, teamA, b, teamB);
    await open(page, a, fixturePath(fx.id));
    await page.getByRole('button', { name: 'The match has already been played. Log the result' }).click();
    await expect(page.getByRole('heading', { name: 'Log the result' })).toBeVisible();
    const away = page.getByRole('button', { name: `Increase ${teamB.name} score` });
    await away.click();
    await away.click();
    await away.click();
    await page.getByRole('button', { name: 'End match & save result' }).click();
    await expect(page.getByRole('heading', { name: 'Result saved' })).toBeVisible();
    await expect(page.locator('.grassroots-fixcard__bigscore')).toHaveText('0 - 3');
    const row = await fixtureRow(fx.id);
    expect(row.status).toBe('full_time');
    expect(row.result.scoreB).toBe(3);
  });

  test('API: the status machine and result validation name what was refused', async () => {
    const { a, b, teamA, teamB } = await pair();
    const patch = (id: string, status: string) => api('PATCH', `/fixtures/${id}/status`, { token: a.token, body: { status } });
    const result = (id: string, body: unknown) => api('POST', `/fixtures/${id}/result`, { token: a.token, body });

    const fx = await acceptedFixture(a, teamA, b, teamB);
    const toFull = await patch(fx.id, 'full_time');
    expect(toFull.status).toBe(409);
    expect(toFull.body.message).toBe('A fixture cannot move from "scheduled" to "full_time"');
    expect((await patch(fx.id, 'scheduled')).status).toBe(400);
    expect((await patch(fx.id, 'cancelled')).status).toBe(400);

    expect((await patch(fx.id, 'live')).status).toBe(200);
    const same = await patch(fx.id, 'live');
    expect(same.status).toBe(409);
    expect(same.body.message).toBe('A fixture cannot move from "live" to "live"');

    expect((await result(fx.id, { scoreA: -1, scoreB: 0 })).status).toBe(400);
    expect((await result(fx.id, { scoreA: 1.5, scoreB: 0 })).status).toBe(400);
    expect((await result(fx.id, { scoreA: 1 })).status).toBe(400);
    expect((await fixtureRow(fx.id)).result).toBeNull();

    expect((await patch(fx.id, 'full_time')).status).toBe(200);
    const back = await patch(fx.id, 'live');
    expect(back.status).toBe(409);
    expect(back.body.message).toBe('A fixture cannot move from "full_time" to "live"');
    const late = await result(fx.id, { scoreA: 1, scoreB: 0 });
    expect(late.status).toBe(409);
    expect(late.body.message).toBe('A result can only be recorded while a fixture is "scheduled" or "live" (this fixture is "full_time")');
  });

  test('API: a fixture still waiting cannot be started or scored, by either organiser', async () => {
    const { a, b, teamA, teamB } = await pair();
    const fx = await newFixture(a, teamA.id, { teamBId: teamB.id });
    const wording = "This fixture is waiting for the opposing team's organiser to accept it";
    const start = await api('PATCH', `/fixtures/${fx.id}/status`, { token: a.token, body: { status: 'live' } });
    expect(start.status).toBe(409);
    expect(start.body.message).toBe(wording);
    const score = await api('POST', `/fixtures/${fx.id}/result`, { token: b.token, body: { scoreA: 1, scoreB: 0 } });
    expect(score.status).toBe(409);
    expect(score.body.message).toBe(wording);
    const row = await fixtureRow(fx.id);
    expect(row.status).toBe('scheduled');
    expect(row.result).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// E11. Manage page: who sees what
// ---------------------------------------------------------------------------
test.describe('E11 manage page roles', () => {
  test('another adult and a confirmed under-18 see the fixture read-only', async ({ page, browser }) => {
    const { a, b, teamA, teamB } = await pair();
    const fx = await acceptedFixture(a, teamA, b, teamB);
    const viewers: Person[] = [await adult('fxv'), await confirmedMinor('fxm')];
    for (const [i, who] of viewers.entries()) {
      const p = i === 0 ? page : await (await browser.newContext()).newPage();
      await open(p, who, fixturePath(fx.id));
      await expect(p.getByRole('heading', { name: 'Match day' })).toBeVisible();
      await expect(p.getByText('Only a team organiser can start this match or log its result.')).toBeVisible();
      await expect(p.getByRole('button', { name: 'Start match' })).toHaveCount(0);
      await expect(p.getByRole('button', { name: 'Cancel this fixture' })).toHaveCount(0);
      await expect(p.getByRole('button', { name: 'The match has already been played. Log the result' })).toHaveCount(0);
      await expect(p.locator('.grassroots-fixcard__sidename').first()).toHaveText(teamA.name);
    }
  });

  test('the organiser of an unrelated team sees the buttons, but the server refuses and the fixture stays scheduled', async ({ page }) => {
    const { a, b, teamA, teamB } = await pair();
    const fx = await acceptedFixture(a, teamA, b, teamB);
    const c = await adult('fxc');
    await newTeam(c);
    await open(page, c, fixturePath(fx.id));
    await page.getByRole('button', { name: 'Start match' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'You may only manage fixtures for a team you registered' })).toBeVisible();
    expect((await fixtureRow(fx.id)).status).toBe('scheduled');
    await expect(page.getByRole('heading', { name: 'Match day' })).toBeVisible();
  });

  test('either team’s organiser can run it: the second team starts the match and logs the result', async ({ page }) => {
    const { a, b, teamA, teamB } = await pair();
    const fx = await acceptedFixture(a, teamA, b, teamB);
    await open(page, b, fixturePath(fx.id));
    await page.getByRole('button', { name: 'Start match' }).click();
    await expect(page.getByRole('heading', { name: 'Match in play' })).toBeVisible();
    await page.getByRole('button', { name: 'Log the result' }).click();
    await page.getByRole('button', { name: `Increase ${teamB.name} score` }).click();
    await page.getByRole('button', { name: 'End match & save result' }).click();
    await expect(page.getByRole('heading', { name: 'Result saved' })).toBeVisible();
    await expect(page.locator('.grassroots-fixcard__bigscore')).toHaveText('0 - 1');
    const row = await fixtureRow(fx.id);
    expect(row.result.enteredById).toBe(b.userId);
    expect(await notices(a.userId, 'result_logged')).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// E12. Cancelled fixture
// ---------------------------------------------------------------------------
test.describe('E12 cancelling a fixture', () => {
  test('the question, Keep and Escape change nothing; Yes shows the cancelled page, tells the other organiser once, and it stays on both team pages', async ({ page, browser }) => {
    const { a, b, teamA, teamB } = await pair();
    const fx = await acceptedFixture(a, teamA, b, teamB, { venue: 'Pitch Five' });
    await open(page, a, fixturePath(fx.id));
    await page.getByRole('button', { name: 'Cancel this fixture' }).click();
    const group = page.getByRole('group', { name: 'Cancel this fixture' });
    await expect(group).toContainText(
      'Cancel this fixture? It stays on both team pages, marked Cancelled, and the other team’s organiser is told. You can’t undo this.',
    );

    await page.keyboard.press('Escape');
    await expect(group).toBeVisible();
    expect((await fixtureRow(fx.id)).status).toBe('scheduled');
    await group.getByRole('button', { name: 'Keep the fixture' }).click();
    await expect(group).toHaveCount(0);
    expect((await fixtureRow(fx.id)).status).toBe('scheduled');

    await page.getByRole('button', { name: 'Cancel this fixture' }).click();
    await page.getByRole('button', { name: 'Yes, cancel the fixture' }).click();
    await expect(page.getByRole('heading', { name: 'Fixture cancelled' })).toBeVisible();
    await expect(page.getByText('This fixture was cancelled. It stays on both team pages, marked Cancelled.')).toBeVisible();
    await expect(page.locator('.grassroots-pill', { hasText: 'CANCELLED' })).toBeVisible();
    await expect(page.getByText('Venue · Pitch Five')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to team page' })).toHaveAttribute('href', teamPath(teamA.id));
    await expect(page.getByRole('button', { name: 'Start match' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Cancel this fixture' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Log the result' })).toHaveCount(0);
    expect((await fixtureRow(fx.id)).status).toBe('cancelled');

    const told = await notices(b.userId, 'fixture_cancelled');
    expect(told.map((n: { payloadRefId: string }) => n.payloadRefId)).toEqual([fx.id]);

    // A second cancel is a harmless 200 and sends nothing more.
    expect((await api('POST', `/fixtures/${fx.id}/cancel`, { token: a.token })).status).toBe(200);
    expect((await api('POST', `/fixtures/${fx.id}/cancel`, { token: b.token })).status).toBe(200);
    expect(await notices(b.userId, 'fixture_cancelled')).toHaveLength(1);
    expect(await notices(a.userId, 'fixture_cancelled')).toHaveLength(0);

    // Nothing leaves "cancelled".
    const start = await api('PATCH', `/fixtures/${fx.id}/status`, { token: a.token, body: { status: 'live' } });
    expect(start.status).toBe(409);
    expect(start.body.message).toBe('A fixture cannot move from "cancelled" to "live"');
    const score = await api('POST', `/fixtures/${fx.id}/result`, { token: a.token, body: { scoreA: 1, scoreB: 0 } });
    expect(score.status).toBe(409);
    expect(score.body.message).toBe('A result can only be recorded while a fixture is "scheduled" or "live" (this fixture is "cancelled")');

    // Both team pages keep it, marked CANCELLED.
    await page.goto(teamPath(teamA.id));
    await expect(fixtureRowOn(page, teamB.name).locator('.grassroots-pill')).toHaveText('CANCELLED');
    const ctx = await browser.newContext();
    const theirs = await ctx.newPage();
    await open(theirs, b, teamPath(teamB.id));
    await expect(fixtureRowOn(theirs, teamA.name).locator('.grassroots-pill')).toHaveText('CANCELLED');
    await ctx.close();
  });

  test('a non-organiser opening the cancelled fixture sees the same cancelled page', async ({ page }) => {
    const { a, b, teamA, teamB } = await pair();
    const fx = await acceptedFixture(a, teamA, b, teamB);
    expect((await api('POST', `/fixtures/${fx.id}/cancel`, { token: b.token })).status).toBe(200);
    const viewer = await adult('fxv');
    await open(page, viewer, fixturePath(fx.id));
    await expect(page.getByRole('heading', { name: 'Fixture cancelled' })).toBeVisible();
    await expect(page.locator('.grassroots-pill', { hasText: 'CANCELLED' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to team page' })).toHaveAttribute('href', teamPath(teamA.id));
    expect(await notices(a.userId, 'fixture_cancelled')).toHaveLength(1);
  });

  test('API refusals: while waiting 409, when live 409, an outsider 403, unknown 404', async () => {
    const { a, b, teamA, teamB } = await pair();
    const c = await adult('fxc');
    await newTeam(c);

    const waiting = await newFixture(a, teamA.id, { teamBId: teamB.id });
    const early = await api('POST', `/fixtures/${waiting.id}/cancel`, { token: a.token });
    expect(early.status).toBe(409);
    expect(early.body.message).toBe('This fixture is still waiting to be accepted, so there is nothing to cancel yet');
    expect((await fixtureRow(waiting.id)).status).toBe('scheduled');

    const live = await acceptedFixture(a, teamA, b, teamB);
    expect((await api('PATCH', `/fixtures/${live.id}/status`, { token: a.token, body: { status: 'live' } })).status).toBe(200);
    const late = await api('POST', `/fixtures/${live.id}/cancel`, { token: a.token });
    expect(late.status).toBe(409);
    expect(late.body.message).toContain('A fixture can only be cancelled before it starts (this fixture is "live")');

    const outsider = await api('POST', `/fixtures/${live.id}/cancel`, { token: c.token });
    expect(outsider.status).toBe(403);
    expect(outsider.body.message).toBe('You may only manage fixtures for a team you registered');
    expect((await api('POST', `/fixtures/${randomUUID()}/cancel`, { token: a.token })).status).toBe(404);
    expect((await api('POST', `/fixtures/${live.id}/cancel`)).status).toBe(401);
  });

  test('a free-text opponent fixture can be cancelled at once, and there is nobody to tell', async () => {
    const a = await adult('fxa');
    const teamA = await newTeam(a);
    const fx = await newFixture(a, teamA.id, { opponentName: 'Riverside FC' });
    const res = await api('POST', `/fixtures/${fx.id}/cancel`, { token: a.token });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('cancelled');
    expect(await db().notification.count({ where: { type: 'fixture_cancelled', payloadRefId: fx.id } })).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// E13. Team page fixture lists
// ---------------------------------------------------------------------------
test.describe('E13 team page fixtures', () => {
  test('Upcoming and Results, with Won / Drew / Lost and the score from each team’s own side, LIVE and FULL TIME pills', async ({ page, browser }) => {
    const { a, b, teamA, teamB } = await pair();
    const one = await acceptedFixture(a, teamA, b, teamB, { venue: 'Pitch One', when: inDays(3) });
    const live = await acceptedFixture(a, teamA, b, teamB, { venue: 'Pitch Two', when: inDays(6) });
    expect((await api('PATCH', `/fixtures/${live.id}/status`, { token: a.token, body: { status: 'live' } })).status).toBe(200);
    const won = await acceptedFixture(a, teamA, b, teamB, { when: inDays(-2) });
    expect((await api('POST', `/fixtures/${won.id}/result`, { token: a.token, body: { scoreA: 2, scoreB: 1 } })).status).toBe(200);
    const drew = await acceptedFixture(a, teamA, b, teamB, { when: inDays(-5) });
    expect((await api('POST', `/fixtures/${drew.id}/result`, { token: a.token, body: { scoreA: 1, scoreB: 1 } })).status).toBe(200);
    expect(one.id).not.toBe(live.id);

    await open(page, a, teamPath(teamA.id));
    const upcoming = page.locator('section[aria-labelledby="grassroots-upcoming"]');
    await expect(upcoming.locator('.grassroots-section__count')).toHaveText('2 fixtures');
    await expect(upcoming.locator('.grassroots-fixture__venue')).toHaveText(['Pitch One', 'Pitch Two']);
    await expect(upcoming.locator('.grassroots-pill--live')).toContainText('LIVE');
    const results = page.locator('section[aria-labelledby="grassroots-results"]');
    await expect(results.locator('.grassroots-section__count')).toHaveText('2 played');
    await expect(results.locator('li.grassroots-fixture').nth(0)).toContainText('Won');
    await expect(results.locator('li.grassroots-fixture').nth(0)).toContainText('2 - 1');
    await expect(results.locator('li.grassroots-fixture').nth(1)).toContainText('Drew');
    await expect(results.locator('li.grassroots-fixture').nth(1)).toContainText('1 - 1');
    await expect(results.locator('.grassroots-pill', { hasText: 'FULL TIME' })).toHaveCount(2);

    // The other team reads the same results from its own side.
    const ctx = await browser.newContext();
    const theirs = await ctx.newPage();
    await open(theirs, b, teamPath(teamB.id));
    const bResults = theirs.locator('section[aria-labelledby="grassroots-results"]');
    await expect(bResults.locator('li.grassroots-fixture').nth(0)).toContainText('Lost');
    await expect(bResults.locator('li.grassroots-fixture').nth(0)).toContainText('1 - 2');
    await expect(bResults.locator('li.grassroots-fixture').nth(0)).toContainText(`v ${teamA.name}`);
    await expect(bResults.locator('li.grassroots-fixture').nth(1)).toContainText('Drew');
    await ctx.close();
  });

  test('"Load more fixtures": 20 on the first page, 21 after the click', async ({ page }) => {
    const a = await adult('fxa');
    const teamA = await newTeam(a);
    for (let i = 0; i < 21; i += 1) await newFixture(a, teamA.id, { when: inDays(1 + i) });
    await open(page, a, teamPath(teamA.id));
    const upcoming = page.locator('section[aria-labelledby="grassroots-upcoming"]');
    await expect(upcoming.locator('li.grassroots-fixture')).toHaveCount(20);
    await page.getByRole('button', { name: 'Load more fixtures' }).click();
    await expect(upcoming.locator('li.grassroots-fixture')).toHaveCount(21);
    await expect(upcoming.locator('.grassroots-section__count')).toHaveText('21 fixtures');
    await expect(page.getByRole('button', { name: 'Load more fixtures' })).toHaveCount(0);
  });

  test('empty team: the organiser is offered Schedule a fixture, another adult is told fixtures appear when the organiser adds them', async ({ page, browser }) => {
    const a = await adult('fxa');
    const teamA = await newTeam(a);
    await open(page, a, teamPath(teamA.id));
    await expect(page.getByText(`${teamA.name} has no matches yet. Schedule one to start logging fixtures and results.`)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Schedule a fixture' })).toHaveCount(2);

    const ctx = await browser.newContext();
    const other = await ctx.newPage();
    await open(other, await adult('fxo'), teamPath(teamA.id));
    await expect(
      other.getByText(`${teamA.name} has not scheduled any matches. Fixtures and results appear here as soon as the team's organiser adds them.`),
    ).toBeVisible();
    await expect(other.getByRole('link', { name: 'Schedule a fixture' })).toHaveCount(0);
    await ctx.close();
  });

  test('a team left without an organiser keeps its fixtures readable for everyone', async ({ page }) => {
    const { a, b, teamA, teamB } = await pair();
    const fx = await acceptedFixture(a, teamA, b, teamB, { venue: 'Pitch Eight' });
    await makeDormant(teamA.id);
    const viewer = await adult('fxv');
    const res = await api('GET', `/teams/${teamA.id}/fixtures`, { token: viewer.token });
    expect(res.status).toBe(200);
    expect((res.body.items as Array<{ id: string }>).map((f) => f.id)).toContain(fx.id);
    await open(page, viewer, teamPath(teamA.id));
    await expect(fixtureRowOn(page, teamB.name)).toContainText('Pitch Eight');
    await expect(page.getByRole('link', { name: 'Schedule a fixture' })).toHaveCount(0);
  });
});

// ---------------------------------------------------------------------------
// GET /fixtures/waiting
// ---------------------------------------------------------------------------
test.describe('GET /fixtures/waiting', () => {
  test('401 signed out; an empty page for someone with nothing waiting', async () => {
    expect((await api('GET', '/fixtures/waiting')).status).toBe(401);
    const nobody = await adult('fxn');
    const res = await api('GET', '/fixtures/waiting', { token: nobody.token });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [], nextCursor: null });
  });

  test('only the caller’s own, newest first, in pages, carrying nothing but id, scheduledAt, venue and the two team names', async () => {
    const a = await adult('fxa');
    const b = await adult('fxb');
    const c = await adult('fxc');
    const teamA = await newTeam(a);
    const teamB = await newTeam(b);
    const teamC = await newTeam(c);
    const early = await newFixture(a, teamA.id, { teamBId: teamB.id, venue: 'Early Pitch', when: inDays(3) });
    const late = await newFixture(a, teamA.id, { teamBId: teamB.id, when: inDays(9) });
    await newFixture(a, teamA.id, { teamBId: teamC.id });
    await newFixture(a, teamA.id, { opponentName: 'Riverside FC' });
    const accepted = await newFixture(a, teamA.id, { teamBId: teamB.id, when: inDays(6) });
    await acceptFixtureApi(b, accepted.id);

    const all = await api('GET', '/fixtures/waiting', { token: b.token });
    expect(all.status).toBe(200);
    expect((all.body.items as Array<{ id: string }>).map((f) => f.id)).toEqual([late.id, early.id]);
    expect(all.body.nextCursor).toBeNull();
    const item = all.body.items[1];
    expect(Object.keys(item).sort()).toEqual(['id', 'scheduledAt', 'teamA', 'teamB', 'venue']);
    expect(Object.keys(item.teamA).sort()).toEqual(['id', 'name']);
    expect(Object.keys(item.teamB).sort()).toEqual(['id', 'name']);
    expect(item.teamA).toEqual({ id: teamA.id, name: teamA.name });
    expect(item.teamB).toEqual({ id: teamB.id, name: teamB.name });
    expect(item.venue).toBe('Early Pitch');

    const first = await api('GET', '/fixtures/waiting?limit=1', { token: b.token });
    expect((first.body.items as Array<{ id: string }>).map((f) => f.id)).toEqual([late.id]);
    expect(first.body.nextCursor).toEqual(expect.any(String));
    const second = await api('GET', `/fixtures/waiting?limit=1&cursor=${encodeURIComponent(first.body.nextCursor)}`, { token: b.token });
    expect((second.body.items as Array<{ id: string }>).map((f) => f.id)).toEqual([early.id]);
    expect(second.body.nextCursor).toBeNull();

    const theirs = await api('GET', '/fixtures/waiting', { token: c.token });
    expect(theirs.body.items).toHaveLength(1);
    const creator = await api('GET', '/fixtures/waiting', { token: a.token });
    expect(creator.body.items).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// E14. Phone layout (390 x 844)
// ---------------------------------------------------------------------------
test.describe('E14 phone layout', () => {
  test.use({ viewport: MOBILE });

  test('schedule form in all three opponent modes: no sideways scroll, 44px segmented options', async ({ page }) => {
    const a = await adult('fxa');
    const teamA = await newTeam(a);
    const b = await adult('fxb');
    const teamB = await newTeam(b, { city: teamA.city });
    await open(page, a, newFixturePath(teamA.id));
    await expect(page.getByRole('heading', { name: 'Schedule a fixture' })).toBeVisible();
    await expectNoSideScroll(page);
    await expectTapTargets(page, '.grassroots-segmented__option');

    await page.getByLabel('Search registered teams by city').fill(teamA.city);
    await expect(page.locator('.grassroots-picker__row', { hasText: teamB.name })).toBeVisible();
    await expectNoSideScroll(page);
    await expectInViewport(page, '.grassroots-picker__row');

    await page.getByRole('radio', { name: 'Other team' }).click();
    await expectNoSideScroll(page);
    await expectInViewport(page, '.grassroots-field__input');

    await page.getByRole('radio', { name: 'Decide later' }).click();
    await expectNoSideScroll(page);

    await fillWhen(page);
    await scheduleButton(page).click();
    await expect(page.getByRole('heading', { name: 'Fixture scheduled' })).toBeVisible();
    await expectNoSideScroll(page);
  });

  test('manage page, scheduled and cancelled: no sideways scroll, team names inside the window', async ({ page }) => {
    const { a, b, teamA, teamB } = await pair();
    const fx = await acceptedFixture(a, teamA, b, teamB, { venue: 'Pitch Six' });
    await open(page, a, fixturePath(fx.id));
    await expect(page.getByRole('heading', { name: 'Match day' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start match' })).toBeVisible();
    await expectNoSideScroll(page);
    await expectInViewport(page, '.grassroots-fixcard__sidename');

    await page.getByRole('button', { name: 'Cancel this fixture' }).click();
    await expectNoSideScroll(page);
    await page.getByRole('button', { name: 'Yes, cancel the fixture' }).click();
    await expect(page.getByRole('heading', { name: 'Fixture cancelled' })).toBeVisible();
    await expectNoSideScroll(page);
    await expectInViewport(page, '.grassroots-fixcard__sidename');
  });

  test('team pages: no sideways scroll, 44px Schedule / Accept / Decline buttons, fixture rows inside the window', async ({ page, browser }) => {
    const { a, b, teamA, teamB } = await pair();
    await newFixture(a, teamA.id, { teamBId: teamB.id, venue: 'Pitch Three' });
    await newFixture(a, teamA.id, { opponentName: 'Riverside FC', venue: 'Pitch Ten' });

    await open(page, a, teamPath(teamA.id));
    await expect(fixtureRowOn(page, 'Riverside FC')).toBeVisible();
    await expectNoSideScroll(page);
    await expectTapTargets(page, '.grassroots-btn--inline');
    await expectInViewport(page, '.grassroots-fixture__name');

    const ctx = await browser.newContext({ viewport: MOBILE });
    const theirs = await ctx.newPage();
    await open(theirs, b, teamPath(teamB.id));
    await expect(theirs.getByRole('heading', { name: 'Fixtures waiting for you' })).toBeVisible();
    await expectNoSideScroll(theirs);
    await expectTapTargets(theirs, 'section[aria-labelledby="grassroots-waiting"] .grassroots-btn--inline');
    await expectInViewport(theirs, '.grassroots-fixture__name');
    await theirs.getByRole('button', { name: 'Decline', exact: true }).click();
    await expect(theirs.getByRole('button', { name: 'Yes, decline it' })).toBeVisible();
    await expectNoSideScroll(theirs);
    await ctx.close();
  });
});
