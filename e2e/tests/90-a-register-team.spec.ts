import { test, expect } from '@playwright/test';
import { api, db, userByEmail } from '../support/helpers';
import {
  MOBILE,
  adult,
  cityName,
  confirmedMinor,
  countApiRequests,
  expectNoSideScroll,
  expectTapTargets,
  inviteApi,
  joinApi,
  approveApi,
  makeDormant,
  newTeam,
  notices,
  organiserFlag,
  pendingMinor,
  signIn,
  teamName,
  teamRow,
  teamsNamed,
  memberCount,
  fixtureCount,
  newFixture,
} from '../support/q3-grassroots';

// QA Q3, journey 1: registering a team (/grassroots/register), and every refusal.
// Real Chrome, real API, real Postgres. Every test makes its own people and teams.

const SENSITIVE_PREFIX = '[Automated: pre-publication sensitive-content screen]';

test.describe('Q3-1 register a team: the page and the happy path', () => {
  test('signed out: a log-in prompt, and the app never calls the teams API', async ({ page }) => {
    const calls = countApiRequests(page, /^\/teams/);
    await page.goto('/grassroots/register');
    const prompt = page.getByRole('status').filter({ hasText: 'Log in to register a team.' });
    await expect(prompt).toBeVisible();
    await expect(prompt.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
    await expect(page.getByRole('heading', { name: 'Register your team' })).toHaveCount(0);
    expect(calls.count()).toBe(0);
  });

  test('an adult sees the form, picks School, registers, and lands on the confirmation (desktop 1280)', async ({ page }) => {
    const org = await adult('q3reg');
    const name = teamName('Harbour');
    const city = cityName('Harbour');
    await signIn(page, org);
    await page.goto('/grassroots');
    await page.getByRole('link', { name: 'Register your team' }).first().click();
    await expect(page).toHaveURL(/\/grassroots\/register$/);

    await expect(page.getByText('GRASSROOTS', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Register your team' })).toBeVisible();
    await expect(
      page.getByText('Add an informal, school or academy team so you can schedule fixtures and log results yourself.'),
    ).toBeVisible();
    await expect(page.getByText('Shown on your public team page.')).toBeVisible();
    await expect(page.getByText('Lets people nearby find your team by city.')).toBeVisible();
    await expect(page.getByText('This is a community team, not a licensed club')).toBeVisible();
    await expect(page.getByText(/Grassroots teams are self-registered and start unverified/)).toBeVisible();

    // The three types, Informal chosen by default.
    const group = page.getByRole('radiogroup', { name: 'Team type' });
    await expect(group.getByRole('radio')).toHaveCount(3);
    await expect(group.getByRole('radio', { name: 'Informal' })).toHaveAttribute('aria-checked', 'true');
    await group.getByRole('radio', { name: 'School' }).click();
    await expect(group.getByRole('radio', { name: 'School' })).toHaveAttribute('aria-checked', 'true');
    await expect(group.getByRole('radio', { name: 'Informal' })).toHaveAttribute('aria-checked', 'false');

    await page.getByLabel('Team name').fill(`  ${name}  `);
    await page.getByLabel('City', { exact: true }).fill(`  ${city}  `);
    await page.getByRole('button', { name: 'Register team' }).click();

    await expect(page.getByRole('heading', { name: 'Team registered' })).toBeVisible();
    await expect(page.getByText(`${name} is live on Soccernity. Schedule your first fixture whenever you’re ready.`)).toBeVisible();
    await expect(page.getByText(`${city}  •  School`)).toBeVisible();
    await expect(page.getByText('COMMUNITY TEAM · UNVERIFIED')).toBeVisible();

    // Data effect: one team, trimmed, School, unverified, run by this person; the organiser flag is on.
    const rows = await teamsNamed(name);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name, city, leagueType: 'school', verified: false, createdById: org.userId });
    expect(await organiserFlag(org.userId)).toBe(true);

    await expect(page.getByRole('link', { name: 'Schedule a fixture' })).toHaveAttribute('href', `/grassroots/${rows[0].id}/fixtures/new`);
    await page.getByRole('link', { name: 'View team page' }).click();
    await expect(page).toHaveURL(new RegExp(`/grassroots/${rows[0].id}$`));
    await expect(page.getByRole('heading', { name })).toBeVisible();
    await expect(page.getByText(`${city}  •  School`)).toBeVisible();
  });

  test('the Back link on the form returns to the browse page; Academy is saved as academy', async ({ page }) => {
    const org = await adult('q3acad');
    const name = teamName('Academy');
    await signIn(page, org);
    await page.goto('/grassroots/register');
    await page.getByRole('link', { name: 'Back', exact: true }).click();
    await expect(page).toHaveURL(/\/grassroots$/);

    await page.goto('/grassroots/register');
    await page.getByRole('radio', { name: 'Academy' }).click();
    await page.getByLabel('Team name').fill(name);
    await page.getByLabel('City', { exact: true }).fill(cityName());
    await page.getByRole('button', { name: 'Register team' }).click();
    await expect(page.getByRole('heading', { name: 'Team registered' })).toBeVisible();
    expect((await teamsNamed(name))[0].leagueType).toBe('academy');
  });

  test('the form can be filled and sent with the keyboard alone (Enter submits)', async ({ page }) => {
    const org = await adult('q3kbd');
    const name = teamName('Keys');
    await signIn(page, org);
    await page.goto('/grassroots/register');
    await page.getByLabel('Team name').focus();
    await page.keyboard.type(name);
    await page.keyboard.press('Tab');
    await expect(page.getByLabel('City', { exact: true })).toBeFocused();
    await page.keyboard.type(cityName());
    // Tab moves on to the three type buttons and then the submit button.
    await page.keyboard.press('Tab');
    await expect(page.getByRole('radio', { name: 'Informal' })).toBeFocused();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Space');
    await expect(page.getByRole('radio', { name: 'School' })).toHaveAttribute('aria-checked', 'true');
    await page.getByLabel('City', { exact: true }).press('Enter');
    await expect(page.getByRole('heading', { name: 'Team registered' })).toBeVisible();
    expect(await teamsNamed(name)).toHaveLength(1);
  });
});

test.describe('Q3-1 register a team: validation', () => {
  test('the button stays disabled until name and city each have two characters; the inputs stop at 120', async ({ page }) => {
    const org = await adult('q3val');
    await signIn(page, org);
    await page.goto('/grassroots/register');
    const submit = page.getByRole('button', { name: 'Register team' });
    await expect(submit).toBeDisabled();

    await page.getByLabel('Team name').fill('A');
    await page.getByLabel('City', { exact: true }).fill('Lagos');
    await expect(submit).toBeDisabled();
    await page.getByLabel('Team name').fill('Ab');
    await expect(submit).toBeEnabled();
    await page.getByLabel('City', { exact: true }).fill('L');
    await expect(submit).toBeDisabled();
    // Spaces do not count.
    await page.getByLabel('City', { exact: true }).fill('   ');
    await expect(submit).toBeDisabled();
    await page.getByLabel('Team name').fill('  A  ');
    await page.getByLabel('City', { exact: true }).fill('Lagos');
    await expect(submit).toBeDisabled();

    await page.getByLabel('Team name').fill('x'.repeat(130));
    await page.getByLabel('City', { exact: true }).fill('y'.repeat(130));
    expect((await page.getByLabel('Team name').inputValue()).length).toBe(120);
    expect((await page.getByLabel('City', { exact: true }).inputValue()).length).toBe(120);
    expect(await teamsNamed('Ab')).toHaveLength(0);
  });

  test('the API refuses bad bodies with a 400 and creates nothing', async () => {
    const org = await adult('q3api');
    const good = { name: teamName('Valid'), city: cityName(), leagueType: 'informal' };
    const before = await db().grassrootsTeam.count({ where: { createdById: org.userId } });
    const bad: Array<[string, Record<string, unknown>]> = [
      ['name of 1 character', { ...good, name: 'A' }],
      ['name of 121 characters', { ...good, name: 'n'.repeat(121) }],
      ['city of 1 character', { ...good, city: 'C' }],
      ['city of 121 characters', { ...good, city: 'c'.repeat(121) }],
      ['an unknown team type', { ...good, leagueType: 'pro' }],
      ['no team type', { name: good.name, city: good.city }],
      ['no name', { city: good.city, leagueType: 'informal' }],
      ['a name that is a number', { ...good, name: 12345 }],
      ['a createdById in the body', { ...good, createdById: org.userId }],
      ['verified set by the caller', { ...good, verified: true }],
      ['confirmSensitive that is not true or false', { ...good, confirmSensitive: 'yes' }],
    ];
    for (const [label, body] of bad) {
      const res = await api('POST', '/teams', { token: org.token, body });
      expect(res.status, `${label}: ${JSON.stringify(res.body)}`).toBe(400);
    }
    expect(await db().grassrootsTeam.count({ where: { createdById: org.userId } })).toBe(before);
    expect(await organiserFlag(org.userId)).toBe(false);

    // All three types are accepted, and `verified` is false whatever the caller tries.
    for (const leagueType of ['informal', 'school', 'academy']) {
      const res = await api('POST', '/teams', { token: org.token, body: { name: teamName(leagueType), city: good.city, leagueType } });
      expect(res.status, JSON.stringify(res.body)).toBe(201);
      expect(res.body).toMatchObject({ leagueType, verified: false, createdById: org.userId, reclaimed: false });
      // No organiser personal detail comes back: only the opaque id.
      expect(Object.keys(res.body).sort()).toEqual(['city', 'createdById', 'id', 'leagueType', 'name', 'reclaimed', 'verified']);
    }
  });

  test('without a token the API answers 401 and nothing is created', async () => {
    const name = teamName('Anon');
    const res = await api('POST', '/teams', { body: { name, city: cityName(), leagueType: 'informal' } });
    expect(res.status).toBe(401);
    expect(await teamsNamed(name)).toHaveLength(0);
  });
});

test.describe('Q3-1 register a team: duplicates', () => {
  test('a second registration of the same name and city is refused in the page and in the API, whatever the case or spaces', async ({ page }) => {
    const first = await adult('q3dup1');
    const second = await adult('q3dup2');
    const name = teamName('Rovers');
    const city = cityName();
    await newTeam(first, { name, city });

    await signIn(page, second);
    await page.goto('/grassroots/register');
    await page.getByLabel('Team name').fill(name.toUpperCase());
    await page.getByLabel('City', { exact: true }).fill(`  ${city.toLowerCase()} `);
    await page.getByRole('button', { name: 'Register team' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'A team with this name already exists in this city' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Team registered' })).toHaveCount(0);

    // The same person registering the same team again is refused too.
    const again = await api('POST', '/teams', { token: first.token, body: { name, city, leagueType: 'school' } });
    expect(again.status).toBe(409);
    expect(again.body.message).toBe('A team with this name already exists in this city');

    expect(await teamsNamed(name)).toHaveLength(1);
    expect(await organiserFlag(second.userId)).toBe(false);
  });

  test('the same name in another city is a different team; the organiser can run several', async () => {
    const org = await adult('q3two');
    const name = teamName('Wanderers');
    const a = await newTeam(org, { name, city: cityName('North') });
    const b = await newTeam(org, { name, city: cityName('South') });
    expect(a.id).not.toBe(b.id);
    expect(await teamsNamed(name)).toHaveLength(2);
    // The organiser flag is set once and stays on.
    expect(await organiserFlag(org.userId)).toBe(true);
  });
});

test.describe('Q3-1 register a team: the sensitive-content screen', () => {
  test('a flagged team name stops at a confirm-or-edit step; nothing is saved until "Share anyway"', async ({ page }) => {
    const org = await adult('q3sens');
    const name = `Q3 Church Rovers ${teamName('x')}`;
    const city = cityName();
    await signIn(page, org);
    await page.goto('/grassroots/register');
    await page.getByLabel('Team name').fill(name);
    await page.getByLabel('City', { exact: true }).fill(city);
    await page.getByRole('button', { name: 'Register team' }).click();

    const warning = page.getByRole('alertdialog');
    await expect(warning).toBeVisible();
    await expect(
      warning.getByText('This looks like it may mention something sensitive about someone. Are you sure you want to share this publicly?'),
    ).toBeVisible();
    await expect(warning.getByText(/Flagged: Team name\./)).toBeVisible();
    await expect(warning.getByText(/Nothing has been saved yet\./)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Register team' })).toHaveCount(0);
    expect(await teamsNamed(name)).toHaveLength(0);

    // Escape does nothing: still waiting, still nothing saved.
    await page.keyboard.press('Escape');
    await expect(warning).toBeVisible();
    expect(await teamsNamed(name)).toHaveLength(0);

    // Edit what I wrote: back to the form with the text kept; nothing saved.
    await warning.getByRole('button', { name: 'Edit what I wrote' }).click();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(page.getByLabel('Team name')).toHaveValue(name);
    expect(await teamsNamed(name)).toHaveLength(0);

    // Editing a screened field withdraws a warning that was showing: submit again, edit, and the form is back.
    await page.getByRole('button', { name: 'Register team' }).click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await page.getByRole('button', { name: 'Edit what I wrote' }).click();
    await page.getByLabel('Team name').fill(`${name} B`);
    await expect(page.getByRole('button', { name: 'Register team' })).toBeVisible();
    await page.getByLabel('Team name').fill(name);

    // Keyboard: the buttons of the warning can be reached and used with Enter.
    await page.getByRole('button', { name: 'Register team' }).click();
    const share = page.getByRole('button', { name: 'Share anyway' });
    await share.focus();
    await expect(share).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Team registered' })).toBeVisible();

    const rows = await teamsNamed(name);
    expect(rows).toHaveLength(1);
    // A flagged-and-confirmed submission is logged for moderation, naming the field but never the text.
    const report = await db().report.findFirst({ where: { targetType: 'grassroots_team', targetId: rows[0].id } });
    expect(report).toBeTruthy();
    expect(report.reporterId).toBeNull();
    expect(report.reason.startsWith(SENSITIVE_PREFIX)).toBe(true);
    expect(report.reason).not.toContain('Church');
  });

  test('a flagged city is named in the warning; the API answers 422 without echoing the text, then 201 once confirmed', async ({ page }) => {
    const org = await adult('q3sens2');
    const name = teamName('Plain');
    const city = `Q3 Mosque Road ${cityName()}`;

    const refused = await api('POST', '/teams', { token: org.token, body: { name, city, leagueType: 'informal' } });
    expect(refused.status).toBe(422);
    expect(refused.body.code).toBe('sensitive_content_review_required');
    expect(refused.body.flaggedFields).toEqual([{ field: 'city', categories: ['religion'] }]);
    expect(JSON.stringify(refused.body)).not.toContain('Mosque');
    expect(await teamsNamed(name)).toHaveLength(0);

    await signIn(page, org);
    await page.goto('/grassroots/register');
    await page.getByLabel('Team name').fill(name);
    await page.getByLabel('City', { exact: true }).fill(city);
    await page.getByRole('button', { name: 'Register team' }).click();
    await expect(page.getByRole('alertdialog').getByText(/Flagged: City\./)).toBeVisible();

    const confirmed = await api('POST', '/teams', { token: org.token, body: { name, city, leagueType: 'informal', confirmSensitive: true } });
    expect(confirmed.status).toBe(201);
    expect(await teamsNamed(name)).toHaveLength(1);
  });
});

test.describe('Q3-1 register a team: who is refused', () => {
  test('a confirmed under-18 is told in place of the form, and the API refuses with a 403; no team, no organiser flag', async ({ page }) => {
    // What the code does: createTeam refuses anyone with isMinor, whatever the guardian state ("Teams can only be created
    // by someone aged 18 or over"). The recorded permission matrix (Decision Log #255) says "any consent-confirmed user",
    // and the roster decision (Section 246 / #672) lists "a minor who organises a team" as an open founder question.
    // Reported in docs/qa-prelaunch-q3-report.md as a decision-record conflict.
    const minor = await confirmedMinor('q3min', 16);
    const name = teamName('Juniors');
    await signIn(page, minor);
    await page.goto('/grassroots/register');
    // The line is there as soon as the page opens; there is no form to fill in first.
    await expect(page.getByText('Teams can only be created by someone aged 18 or over', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Register your team' })).toBeVisible();
    await expect(page.getByLabel('Team name')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Register team' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/grassroots');

    const res = await api('POST', '/teams', { token: minor.token, body: { name, city: cityName(), leagueType: 'school' } });
    expect(res.status).toBe(403);
    expect(res.body.message).toBe('Teams can only be created by someone aged 18 or over');
    expect(await teamsNamed(name)).toHaveLength(0);
    expect(await organiserFlag(minor.userId)).toBe(false);
  });

  test('a restricted-pending under-18 is refused (guardian consent pending), with a link to the consent status', async ({ page }) => {
    const minor = await pendingMinor('q3pend', 16);
    const name = teamName('Waiting');
    const res = await api('POST', '/teams', { token: minor.token, body: { name, city: cityName(), leagueType: 'informal' } });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('guardian_consent_pending');
    expect(res.body.message).toBe('This account is awaiting guardian consent and cannot access this feature yet.');

    await signIn(page, minor);
    // No form: the under-18 page, with the consent line and link under it.
    await page.goto('/grassroots/register');
    await expect(page.getByText('Teams can only be created by someone aged 18 or over', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Team name')).toHaveCount(0);
    const alert = page.getByRole('alert').filter({ hasText: 'Your account is awaiting guardian consent, so you can’t register a team yet.' });
    await expect(alert).toBeVisible();
    await expect(alert.getByRole('link', { name: 'Check your consent status' })).toHaveAttribute('href', '/guardian-consent');
    expect(await teamsNamed(name)).toHaveLength(0);
    expect(await organiserFlag(minor.userId)).toBe(false);
  });

  test('an account whose email is not verified is refused with the verify-your-email message', async ({ page }) => {
    // WORKAROUND (labelled): every account made through sign-up is verified, so the state is made by flipping the column
    // the verification link writes.
    const org = await adult('q3unver');
    await db().user.update({ where: { id: org.userId }, data: { verificationStatus: 'unverified' } });
    const name = teamName('Unverified');
    const res = await api('POST', '/teams', { token: org.token, body: { name, city: cityName(), leagueType: 'informal' } });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('email_verification_required');
    expect(res.body.message).toBe('Verify your email address to continue.');

    await signIn(page, org);
    await page.goto('/grassroots/register');
    await page.getByLabel('Team name').fill(name);
    await page.getByLabel('City', { exact: true }).fill(cityName());
    await page.getByRole('button', { name: 'Register team' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Verify your email address to continue.' })).toBeVisible();
    expect(await teamsNamed(name)).toHaveLength(0);
    expect(await organiserFlag(org.userId)).toBe(false);
  });

  test('a request that cannot reach the server shows the page error and creates nothing', async ({ page }) => {
    const org = await adult('q3net');
    const name = teamName('Offline');
    await signIn(page, org);
    await page.goto('/grassroots/register');
    await page.getByLabel('Team name').fill(name);
    await page.getByLabel('City', { exact: true }).fill(cityName());
    await page.route('**/teams', (route) => (route.request().method() === 'POST' ? route.abort('failed') : route.fallback()));
    await page.getByRole('button', { name: 'Register team' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Couldn\'t reach the Soccernity server.' })).toBeVisible();
    expect(await teamsNamed(name)).toHaveLength(0);
    // The button comes back so the person can try again.
    await expect(page.getByRole('button', { name: 'Register team' })).toBeEnabled();
  });
});

test.describe('Q3-1 register a team: taking over a team with no organiser', () => {
  test('a new organiser who registers the same name and city takes the team over; the old roster is cleared', async ({ page }) => {
    // WORKAROUND (labelled): the team is made dormant with makeDormant(), the column the account-deletion sweep writes.
    const oldOrg = await adult('q3old');
    const newOrg = await adult('q3new');
    const name = teamName('Heritage');
    const city = cityName();
    const team = await newTeam(oldOrg, { name, city, leagueType: 'school' });
    // A player and a fixture exist on the old organiser's team.
    const player = await adult('q3oldplayer');
    expect((await joinApi(player, team.id)).status).toBe(201);
    expect((await approveApi(oldOrg, team.id, player.userId)).status).toBe(200);
    const fixture = await newFixture(oldOrg, team.id, { opponentName: 'Riverside FC' });
    await makeDormant(team.id);

    // While it has no organiser nobody can ask to join and the roster is hidden.
    const asked = await joinApi(await adult('q3late'), team.id);
    expect(asked.status).toBe(404);
    expect(asked.body.message).toBe('Team not found');
    const roster = await api('GET', `/teams/${team.id}/members`, { token: newOrg.token });
    expect(roster.body).toMatchObject({ items: [], count: 0 });

    await signIn(page, newOrg);
    await page.goto('/grassroots/register');
    await page.getByLabel('Team name').fill(name.toUpperCase());
    await page.getByLabel('City', { exact: true }).fill(city);
    await page.getByRole('button', { name: 'Register team' }).click();

    await expect(page.getByRole('heading', { name: 'You’re now this team’s organiser' })).toBeVisible();
    await expect(
      page.getByText('This team was already registered on Soccernity but had no organiser. You are now its organiser, and its existing fixtures and results are unchanged.'),
    ).toBeVisible();
    // The existing name, city and type are kept, not the request's.
    await expect(page.getByText(`${city}  •  School`)).toBeVisible();

    expect(await teamsNamed(name)).toHaveLength(1);
    const row = await teamRow(team.id);
    expect(row).toMatchObject({ createdById: newOrg.userId, name, leagueType: 'school' });
    expect(await memberCount(team.id)).toBe(0);
    expect(await fixtureCount(team.id)).toBe(1);
    expect((await db().fixture.findUnique({ where: { id: fixture.id } })).opponentName).toBe('Riverside FC');
    expect(await organiserFlag(newOrg.userId)).toBe(true);
    // The player was told nothing; nothing carried over.
    expect(await notices(player.userId, 'roster_removed')).toHaveLength(0);
  });
});

test.describe('Q3-1 register a team: invitations to an under-18 are refused', () => {
  test('an organiser cannot invite a confirmed under-18, and the refusal reads the same as for an unknown name', async () => {
    const org = await adult('q3inv');
    const team = await newTeam(org);
    const minor = await confirmedMinor('q3invmin', 16);
    const ghost = 'q3nobodyatall';
    const a = await inviteApi(org, team.id, minor.username);
    const b = await inviteApi(org, team.id, ghost);
    expect(a.status).toBe(404);
    expect(b.status).toBe(404);
    expect(a.body.message).toBe('You can’t invite this account.');
    expect(b.body.message).toBe(a.body.message);
    expect(await memberCount(team.id)).toBe(0);
    expect(await userByEmail(minor.email)).toBeTruthy();
  });
});

test.describe('Q3-1 register a team: phone layout (390px)', () => {
  test.use({ viewport: MOBILE });

  test('the form, the sensitive warning and the confirmation fit the screen with 44px tap targets', async ({ page }) => {
    const org = await adult('q3mob');
    const name = teamName('Mobile');
    await signIn(page, org);
    await page.goto('/grassroots/register');
    await expect(page.getByRole('heading', { name: 'Register your team' })).toBeVisible();
    await expectNoSideScroll(page);
    await expectTapTargets(page, '.grassroots-segmented__option');
    await expect(page.getByRole('button', { name: 'Register team' })).toBeVisible();
    // The button is the full row: it is at least 44px tall.
    const box = await page.getByRole('button', { name: 'Register team' }).boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);

    // The warning step.
    await page.getByLabel('Team name').fill(`Q3 Church FC ${name}`);
    await page.getByLabel('City', { exact: true }).fill(cityName());
    await page.getByRole('button', { name: 'Register team' }).click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await expectNoSideScroll(page);
    for (const label of ['Edit what I wrote', 'Share anyway']) {
      const b = await page.getByRole('button', { name: label }).boundingBox();
      expect(b!.height, label).toBeGreaterThanOrEqual(44);
      expect(b!.x + b!.width, label).toBeLessThanOrEqual(MOBILE.width);
    }

    // The confirmation.
    await page.getByRole('button', { name: 'Share anyway' }).click();
    await expect(page.getByRole('heading', { name: 'Team registered' })).toBeVisible();
    await expectNoSideScroll(page);
    await expect(page.getByText('COMMUNITY TEAM · UNVERIFIED')).toBeVisible();
  });
});
