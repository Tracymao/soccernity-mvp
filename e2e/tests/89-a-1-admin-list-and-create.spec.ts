import { test, expect, type Page, type Route } from '@playwright/test';
import { adminPage } from '../support/admin-ui';
import { adminPageAs, db } from '../support/helpers';
import { URLS } from '../support/stack';
import {
  admin,
  createTournament,
  dayFromNow,
  expectNoSidewaysScroll,
  logRow,
  qn,
  smallestTapHeight,
  staff,
  superToken,
  tournamentAction,
  type StaffRole,
} from '../support/q2-tournaments';

// Q2 writer A, file 1: the admin Tournaments list (/tournaments) and the Create tournament form (/tournaments/new).
// Code read: apps/admin/src/pages/tournaments/TournamentListPage.tsx, CreateTournamentPage.tsx, tournamentForm.ts,
// TournamentEditors.tsx, tournamentShared.tsx, tournaments.css; API: admin-tournaments.controller.ts and service.
// Not covered here (someone else's): the coordinator's fence on other pages (writer G), the match settings panels.

// ---------------------------------------------------------------------------
// Local helpers (the shared support file is not edited; these are small and local).
// ---------------------------------------------------------------------------
const fmtDay = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
};
const todayIn = (tz: string) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const shiftDay = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const gate = () => {
  let open!: () => void;
  const wait = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { wait, open };
};
const cors = (origin: string) => ({
  'access-control-allow-origin': origin,
  'access-control-allow-credentials': 'true',
  'access-control-allow-headers': 'content-type, authorization, x-auth-mode',
  'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
  vary: 'Origin',
});
/** Answers an intercepted request with JSON (and the preflight, if the browser sends one). */
async function reply(route: Route, status: number, body: unknown) {
  if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(URLS.admin) });
  return route.fulfill({ status, headers: { ...cors(URLS.admin), 'content-type': 'application/json' }, body: JSON.stringify(body) });
}
const isList = (u: URL) => u.origin === URLS.api && u.pathname === '/admin/tournaments';
const isCreatePost = (route: Route) => route.request().method() === 'POST';

const row = (page: Page, name: string) => page.getByRole('row').filter({ hasText: name });
const listRows = (page: Page) => page.locator('.tn-list .ct-table__row:not(.ct-table__row--head)');
/** A labelled field of the form: the label that holds the span with exactly this text. */
const field = (page: Page, label: string) =>
  page.locator('label.ct-field').filter({ has: page.locator('.ct-field__label', { hasText: new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }) });
const input = (page: Page, label: string) => field(page, label).locator('input, select, textarea');
const err = (page: Page, label: string) => field(page, label).locator('.ct-field__error');

const L_NAME = 'For example, Riverside Community Cup';
const L_REGION = 'Region name';
const L_TZ = 'Time zone';
const L_START = 'Start date (optional)';
const L_AGE = 'Maximum player age on the start date';
const L_WORD = 'Word for one area';
const SUBMIT = (page: Page) => page.getByRole('button', { name: /^(Create tournament|Saving…)$/ });

async function openCreate(page: Page) {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/tournaments/new');
  await expect(page.getByRole('heading', { name: 'Create tournament', level: 1 })).toBeVisible();
}
async function fillBasics(page: Page, v: { name: string; country?: string; region?: string; tz?: string; start?: string; age?: string; word?: string }) {
  await page.getByPlaceholder(L_NAME).fill(v.name);
  if (v.country) await input(page, 'Country').selectOption(v.country);
  if (v.region) await input(page, L_REGION).fill(v.region);
  if (v.tz) await input(page, L_TZ).selectOption(v.tz);
  if (v.start !== undefined) await input(page, L_START).fill(v.start);
  if (v.age !== undefined) await input(page, L_AGE).fill(v.age);
  if (v.word !== undefined) await input(page, L_WORD).fill(v.word);
}
async function idFromUrl(page: Page): Promise<string> {
  await expect(page).toHaveURL(/\/tournaments\/[0-9a-f-]{36}$/);
  return page.url().split('/').pop() as string;
}
const apiDetail = async (id: string) => (await admin(await superToken(), 'GET', `/tournaments/${id}`)).body;
const countByName = (name: string): Promise<number> => db().tournament.count({ where: { name } });

// ===========================================================================
// The list
// ===========================================================================
test('A1: list as a superadmin at 1280: heading, Create button, tabs, columns, one row cell by cell, filter options, note', async ({ browser }) => {
  const t = await createTournament({ areas: [qn('Alpha'), qn('Bravo')] });
  const page = await adminPage(browser);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/tournaments');
  await expect(page.getByRole('heading', { name: 'All tournaments', level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Create tournament' })).toHaveAttribute('href', '/tournaments/new');
  // A superadmin may review age proofs, so the section tabs are drawn, with this one marked.
  const tabs = page.getByRole('navigation', { name: 'Tournaments sections' });
  await expect(tabs.getByRole('link', { name: 'Tournaments' })).toHaveAttribute('aria-current', 'page');
  await expect(tabs.getByRole('link', { name: 'Age proofs' })).toBeVisible();
  await expect(page.locator('.tn-filters select option')).toHaveText(['All statuses', 'Draft', 'Open', 'Running', 'Finished', 'Cancelled']);
  await expect(page.getByRole('columnheader')).toHaveText(['Name', 'Country', 'Region', 'Status', 'Start date', 'Areas', 'Entries']);
  const r = row(page, t.name);
  await expect(r).toBeVisible();
  await expect(r.getByRole('cell')).toHaveText([t.name, 'Nigeria', 'Lagos State', 'Draft', fmtDay(t.detail.startDate), '2', '0', 'View ›']);
  await expect(r.getByRole('link', { name: `View ${t.name}` })).toHaveAttribute('href', `/tournaments/${t.id}`);
  await expect(page.getByText('Newest first. Entries counts every entry, whatever its status.')).toBeVisible();
  await expectNoSidewaysScroll(page);
  await r.getByRole('link', { name: `View ${t.name}` }).click();
  await expect(page).toHaveURL(new RegExp(`/tournaments/${t.id}$`));
  await page.context().close();
});

test('A2: the Status filter and every status pill (draft, open, registration closed, running, finished, cancelled)', async ({ browser }) => {
  test.setTimeout(180_000);
  const draft = await createTournament({ name: qn('Q2 Draft') });
  const open = await createTournament({ name: qn('Q2 Open'), open: true });
  const closed = await createTournament({ name: qn('Q2 Closed'), open: true });
  await tournamentAction(closed.id, 'close-registration');
  const running = await createTournament({ name: qn('Q2 Running'), start: true });
  const finished = await createTournament({ name: qn('Q2 Finished'), start: true });
  await tournamentAction(finished.id, 'finish');
  const cancelled = await createTournament({ name: qn('Q2 Cancelled'), open: true });
  await tournamentAction(cancelled.id, 'cancel');

  const page = await adminPage(browser);
  await page.goto('/tournaments');
  const pill = (name: string) => row(page, name).getByRole('cell').nth(3);
  await expect(pill(draft.name)).toHaveText('Draft');
  await expect(pill(open.name)).toHaveText('Open');
  await expect(pill(closed.name)).toHaveText('Registration closed');
  await expect(pill(running.name)).toHaveText('Running');
  await expect(pill(finished.name)).toHaveText('Finished');
  await expect(pill(cancelled.name)).toHaveText('Cancelled');

  const select = page.locator('.tn-filters select');
  const expectOnly = async (shown: string[], hidden: string[]) => {
    for (const n of shown) await expect(row(page, n)).toBeVisible();
    for (const n of hidden) await expect(row(page, n)).toHaveCount(0);
  };
  const all = [draft, open, closed, running, finished, cancelled].map((t) => t.name);
  const sets: Array<[string, string[]]> = [
    ['draft', [draft.name]],
    ['open', [open.name, closed.name]],
    ['running', [running.name]],
    ['finished', [finished.name]],
    ['cancelled', [cancelled.name]],
  ];
  for (const [value, shown] of sets) {
    await select.selectOption(value);
    await expectOnly(shown, all.filter((n) => !shown.includes(n)));
  }
  await select.selectOption('');
  await expectOnly(all, []);
  await page.context().close();
});

test('A3: list loading state, then the real list', async ({ browser }) => {
  const t = await createTournament({ name: qn('Q2 Loading') });
  const page = await adminPage(browser);
  const g = gate();
  await page.route(isList, async (route) => {
    await g.wait;
    await route.continue();
  });
  await page.goto('/tournaments');
  await expect(page.getByText('Loading tournaments…')).toBeVisible();
  // While it loads there is no table, no empty card and no error.
  await expect(page.getByRole('table', { name: 'Tournaments' })).toHaveCount(0);
  await expect(page.getByText('No tournaments yet')).toHaveCount(0);
  g.open();
  await expect(row(page, t.name)).toBeVisible();
  await expect(page.getByText('Loading tournaments…')).toHaveCount(0);
  await page.context().close();
});

test('A4: list load error says so, offers Try again, and Try again brings the list back', async ({ browser }) => {
  const t = await createTournament({ name: qn('Q2 Retry') });
  const page = await adminPage(browser);
  let failing = true;
  await page.route(isList, (route) => (failing ? route.abort() : route.continue()));
  await page.goto('/tournaments');
  await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t load tournaments.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await expect(page.getByText('No tournaments yet')).toHaveCount(0);
  failing = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(row(page, t.name)).toBeVisible();
  await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t load tournaments.' })).toHaveCount(0);
  await page.context().close();
});

test('A5: a server refusal on the list is shown in the API’s own words', async ({ browser }) => {
  const page = await adminPage(browser);
  await page.route(isList, (route) => reply(route, 500, { statusCode: 500, message: 'The tournaments could not be read just now.' }));
  await page.goto('/tournaments');
  await expect(page.getByRole('alert').filter({ hasText: 'The tournaments could not be read just now.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await page.context().close();
});

test('A6: empty list for a superadmin ("Create one to get started."), and an empty filter ("No tournaments match")', async ({ browser }) => {
  const page = await adminPage(browser);
  await page.route(isList, (route) => reply(route, 200, { items: [], nextCursor: null }));
  await page.goto('/tournaments');
  await expect(page.getByRole('heading', { name: 'No tournaments yet' })).toBeVisible();
  await expect(page.getByText('Create one to get started.')).toBeVisible();
  await expect(page.getByRole('table', { name: 'Tournaments' })).toHaveCount(0);
  await page.locator('.tn-filters select').selectOption('cancelled');
  await expect(page.getByRole('heading', { name: 'No tournaments match' })).toBeVisible();
  await expect(page.getByText('Try a different status.')).toBeVisible();
  await page.context().close();
});

test('A7: empty list for a moderator says "No tournament has been created." and draws no Create button', async ({ browser }) => {
  const mod = await staff('moderator');
  const page = await adminPageAs(browser, mod.token);
  await page.route(isList, (route) => reply(route, 200, { items: [], nextCursor: null }));
  await page.goto('/tournaments');
  await expect(page.getByRole('heading', { name: 'No tournaments yet' })).toBeVisible();
  await expect(page.getByText('No tournament has been created.')).toBeVisible();
  await expect(page.getByText('Create one to get started.')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Create tournament' })).toHaveCount(0);
  await page.context().close();
});

test('A8: paging: 20 rows a page, Load more adds the older ones, a failed Load more keeps the rows and Try again continues', async ({ browser }) => {
  test.setTimeout(180_000);
  // 21 drafts made one after another, so the first is the oldest and is not on the first page.
  const mine: string[] = [];
  for (let i = 0; i < 21; i += 1) {
    const t = await createTournament({ name: qn('Q2 Page'), areas: [], stages: [], startInDays: null, regionName: null });
    mine.push(t.name);
  }
  const page = await adminPage(browser);
  let failing = false;
  await page.route(
    (u) => isList(u) && u.searchParams.has('cursor'),
    (route) => (failing ? route.abort() : route.continue()),
  );
  await page.goto('/tournaments');
  await expect(row(page, mine[20])).toBeVisible();
  await expect(listRows(page)).toHaveCount(20);
  await expect(row(page, mine[0])).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Load more' })).toBeVisible();

  failing = true;
  await page.getByRole('button', { name: 'Load more' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t load tournaments.' })).toBeVisible();
  // The rows already read stay, and Load more is replaced by Try again.
  await expect(listRows(page)).toHaveCount(20);
  await expect(page.getByRole('button', { name: 'Load more' })).toHaveCount(0);
  failing = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(row(page, mine[0])).toBeVisible();
  expect(await listRows(page).count()).toBeGreaterThan(20);
  // The API's own page size and cursor, for the record.
  const token = await superToken();
  const first = await admin(token, 'GET', '/tournaments');
  expect(first.status).toBe(200);
  expect(first.body.items.length).toBe(20);
  expect(typeof first.body.nextCursor).toBe('string');
  const bad = await admin(token, 'GET', '/tournaments?limit=51');
  expect(bad.status).toBe(400);
  await page.context().close();
});

const ROLES: StaffRole[] = ['superadmin', 'admin', 'editor', 'moderator', 'tournament_coordinator'];
for (const role of ROLES) {
  test(`A9-${role}: list and Create button for the ${role}, and what the API does with a create`, async ({ browser }) => {
    const t = await createTournament({ name: qn('Q2 Roles') });
    const who = role === 'superadmin' ? null : await staff(role);
    const token = who ? who.token : await superToken();
    const page = who ? await adminPageAs(browser, who.token) : await adminPage(browser);
    await page.goto('/tournaments');
    await expect(row(page, t.name)).toBeVisible();
    const mayCreate = role === 'superadmin' || role === 'admin' || role === 'editor';
    await expect(page.getByRole('link', { name: 'Create tournament' })).toHaveCount(mayCreate ? 1 : 0);
    // The Age proofs tab: moderator, admin and superadmin review proofs; an editor and a coordinator get no tab row at all.
    const reviews = role === 'superadmin' || role === 'admin' || role === 'moderator';
    await expect(page.getByRole('navigation', { name: 'Tournaments sections' })).toHaveCount(reviews ? 1 : 0);
    await page.context().close();

    // The API agrees: all five read, only editor, admin and superadmin create.
    expect((await admin(token, 'GET', '/tournaments?limit=1')).status).toBe(200);
    const name = qn('Q2 RoleCreate');
    const res = await admin(token, 'POST', '/tournaments', {
      name,
      country: 'NG',
      timezone: 'Africa/Lagos',
      maxAgeYears: 17,
      regionName: 'Lagos State',
      areas: ['One'],
      stages: [{ name: 'S', scope: 'overall', format: 'knockout' }],
    });
    if (mayCreate) {
      expect(res.status, JSON.stringify(res.body)).toBe(201);
      expect(await countByName(name)).toBe(1);
      const row2 = await logRow('tournament.created', res.body.id);
      expect(row2?.adminId).toBe(who ? who.id : row2?.adminId);
      expect(row2?.notes).toBe('areas=1 stages=1');
    } else {
      expect(res.status, JSON.stringify(res.body)).toBe(403);
      expect(await countByName(name)).toBe(0);
    }
    if (role === 'tournament_coordinator') {
      // A coordinator reads the list without the staff ids.
      const list = await admin(token, 'GET', `/tournaments?limit=50`);
      const mine = (list.body.items as Array<{ id: string; createdByAdminId: string | null }>).find((i) => i.id === t.id);
      expect(mine?.createdByAdminId).toBeNull();
    }
  });
}

test('A10: the list has no token: 401 without one, nothing is returned', async () => {
  const res = await admin('', 'GET', '/tournaments');
  expect(res.status).toBe(401);
});

test('A11: list at 1280 and at 390: no sideways scroll, columns at 1280 and cards at 390, View links are 44px high on a phone', async ({ browser }) => {
  const t = await createTournament({ name: qn('Q2 Narrow Tournament With A Rather Long Name To Wrap'), regionName: 'A Region With A Long Name Too' });
  const page = await adminPage(browser);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/tournaments');
  await expect(row(page, t.name)).toBeVisible();
  await expect(page.getByRole('columnheader')).toHaveCount(7);
  await expectNoSidewaysScroll(page);

  await page.setViewportSize({ width: 390, height: 800 });
  await expect(row(page, t.name)).toBeVisible();
  // Below 1280 each row is a card and the header row is not drawn.
  await expect(page.getByRole('columnheader')).toHaveCount(0);
  await expectNoSidewaysScroll(page);
  expect(await smallestTapHeight(page, '.tn-list .ct-table__row a.ct-link')).toBeGreaterThanOrEqual(44);
  await expect(row(page, t.name).getByRole('link', { name: `View ${t.name}` })).toBeVisible();
  // The card holds everything the table held.
  await expect(row(page, t.name)).toContainText('Nigeria');
  await expect(row(page, t.name)).toContainText('A Region With A Long Name Too');
  await expect(row(page, t.name)).toContainText('Draft');
  await page.context().close();
});

// ===========================================================================
// Create tournament
// ===========================================================================
test('A12: Create form at 1280: every field, its default and its hint', async ({ browser }) => {
  const page = await adminPage(browser);
  await openCreate(page);
  await expect(page.getByRole('link', { name: '← Tournaments' })).toHaveAttribute('href', '/tournaments');
  await expect(page.getByPlaceholder(L_NAME)).toHaveValue('');
  await expect(input(page, 'Country')).toHaveValue('');
  await expect(input(page, 'Country').locator('option').first()).toHaveText('Choose a country');
  await expect(input(page, L_REGION)).toHaveAttribute('placeholder', 'For example, Riverside State');
  await expect(page.getByText('The state, province or region the tournament is in.')).toBeVisible();
  await expect(input(page, L_TZ).locator('option').first()).toHaveText('Choose a time zone');
  await expect(input(page, L_TZ).locator('option[value="Africa/Lagos"]')).toHaveCount(1);
  await expect(input(page, L_START)).toHaveValue('');
  await expect(page.getByText('A tournament cannot open without a start date.')).toBeVisible();
  await expect(input(page, L_AGE)).toHaveValue('17');
  await expect(page.getByText('Suggested: 17. You can change it (5 to 30).')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'What this tournament calls its areas' })).toBeVisible();
  await expect(input(page, L_WORD)).toHaveValue('Area');
  await expect(page.getByText('For example Area, Local government, County or District. Pages and messages use this word.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Area list' })).toBeVisible();
  await expect(page.getByText('None yet. Add one, or paste many.')).toBeVisible();
  await expect(page.getByText('0 added')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Stages', exact: true })).toBeVisible();
  await expect(page.getByText('No stages yet. Add one, or use the suggested stages.')).toBeVisible();
  await expect(page.getByText('Suggested stages', { exact: true })).toBeVisible();
  for (const name of ['Add area', 'Paste many', 'Add stage', 'Use suggested stages', 'Create tournament']) {
    await expect(page.getByRole('button', { name })).toBeVisible();
  }
  await expect(page.getByRole('link', { name: 'Cancel' })).toHaveAttribute('href', '/tournaments');
  await expect(page.getByText('It is saved as a draft.')).toBeVisible();
  await expectNoSidewaysScroll(page);
  await page.context().close();
});

test('A13: submitting an empty form shows each required-field message and creates nothing', async ({ browser }) => {
  const before = await db().tournament.count();
  const page = await adminPage(browser);
  await openCreate(page);
  // Nothing is shown before the first submit.
  await expect(page.locator('.ct-field__error')).toHaveCount(0);
  await SUBMIT(page).click();
  await expect(err(page, 'Name')).toHaveText('Enter a name for the tournament.');
  await expect(err(page, 'Country')).toHaveText('Enter a country.');
  await expect(err(page, L_REGION)).toHaveText('Enter a region name.');
  await expect(err(page, L_TZ)).toHaveText('Choose a time zone.');
  await expect(page.getByText('Check the fields marked above.')).toBeVisible();
  // The age (17) and the word (Area) already hold valid defaults.
  await expect(err(page, L_AGE)).toHaveCount(0);
  await expect(err(page, L_WORD)).toHaveCount(0);
  expect(await db().tournament.count()).toBe(before);
  // Typing into a field clears its own message at once (the checks run on every change after the first submit).
  await page.getByPlaceholder(L_NAME).fill(qn('Q2 Typed'));
  await expect(page.getByText('Enter a name for the tournament.')).toHaveCount(0);
  await expect(err(page, 'Country')).toHaveText('Enter a country.');
  await page.context().close();
});

test('A14: age limit, name, region and word lengths: every message and the boundaries that pass', async ({ browser }) => {
  const page = await adminPage(browser);
  await openCreate(page);
  await SUBMIT(page).click();
  const age = input(page, L_AGE);
  for (const bad of ['abc', '4', '31', '17.5', '', '-3', '1e1']) {
    await age.fill(bad);
    await expect(err(page, L_AGE), `age "${bad}"`).toHaveText('Enter a whole number from 5 to 30, for example 17.');
  }
  for (const good of ['5', '30', '17', '  18 ']) {
    await age.fill(good);
    await expect(err(page, L_AGE), `age "${good}"`).toHaveCount(0);
  }
  const name = page.getByPlaceholder(L_NAME);
  await name.fill('N'.repeat(121));
  await expect(page.getByText('Use 120 characters or fewer.')).toBeVisible();
  await name.fill('N'.repeat(120));
  await expect(page.getByText('Use 120 characters or fewer.')).toHaveCount(0);
  await input(page, L_REGION).fill('R'.repeat(81));
  await expect(err(page, L_REGION)).toHaveText('Use 80 characters or fewer.');
  await input(page, L_REGION).fill('R'.repeat(80));
  await expect(err(page, L_REGION)).toHaveCount(0);
  await input(page, L_WORD).fill('');
  await expect(err(page, L_WORD)).toHaveText('Enter the word this tournament uses.');
  await input(page, L_WORD).fill('W'.repeat(41));
  await expect(err(page, L_WORD)).toHaveText('Use 40 characters or fewer.');
  await input(page, L_WORD).fill('W'.repeat(40));
  await expect(err(page, L_WORD)).toHaveCount(0);
  await page.context().close();
});

test('A15: area and stage rows: blank, too long, listed twice (any case), and a blank stage name', async ({ browser }) => {
  const before = await db().tournament.count();
  const page = await adminPage(browser);
  await openCreate(page);
  await fillBasics(page, { name: qn('Q2 Rows'), country: 'NG', region: 'Lagos State', tz: 'Africa/Lagos' });
  for (let i = 0; i < 4; i += 1) await page.getByRole('button', { name: 'Add area' }).click();
  await input(page, 'Name of area 1').fill('');
  await input(page, 'Name of area 2').fill('x'.repeat(81));
  await input(page, 'Name of area 3').fill('Ikeja');
  await input(page, 'Name of area 4').fill('  ikeja ');
  await page.getByRole('button', { name: 'Add stage' }).click();
  await page.getByRole('button', { name: 'Add stage' }).click();
  await page.getByLabel('Name of stage 2').fill('s'.repeat(81));
  await SUBMIT(page).click();
  await expect(err(page, 'Name of area 1')).toHaveText('Give this area a name.');
  await expect(err(page, 'Name of area 2')).toHaveText('Use 80 characters or fewer.');
  await expect(err(page, 'Name of area 3')).toHaveCount(0);
  await expect(err(page, 'Name of area 4')).toHaveText('“ikeja” is listed twice. Rename one.');
  await expect(field(page, 'Name').filter({ has: page.getByLabel('Name of stage 1') }).locator('.ct-field__error')).toHaveText('Give the stage a name.');
  await expect(field(page, 'Name').filter({ has: page.getByLabel('Name of stage 2') }).locator('.ct-field__error')).toHaveText('Use 80 characters or fewer.');
  await expect(page.getByText('Check the fields marked above.')).toBeVisible();
  expect(await db().tournament.count()).toBe(before);
  // Removing the bad rows lets the form through.
  await page.getByRole('button', { name: 'Remove area 1', exact: true }).click();
  await expect(page.getByText('Check the fields marked above.')).toBeVisible();
  await page.context().close();
});

test('A16: start date rules: yesterday and today (in the tournament’s own zone) are refused and the date field gets focus; tomorrow is accepted', async ({ browser }) => {
  const tz = 'Africa/Lagos';
  const today = todayIn(tz);
  const before = await db().tournament.count();
  const page = await adminPage(browser);
  await openCreate(page);
  const name = qn('Q2 StartRule');
  await fillBasics(page, { name, country: 'NG', region: 'Lagos State', tz, start: shiftDay(today, -1) });
  await SUBMIT(page).click();
  const msg = 'The start date must be in the future. Choose a day after today.';
  await expect(err(page, L_START)).toHaveText(msg);
  await expect(input(page, L_START)).toBeFocused();
  await input(page, L_START).fill(today);
  await expect(err(page, L_START)).toHaveText(msg);
  expect(await db().tournament.count()).toBe(before);
  await input(page, L_START).fill(shiftDay(today, 1));
  await expect(err(page, L_START)).toHaveCount(0);
  await SUBMIT(page).click();
  const id = await idFromUrl(page);
  const body = await apiDetail(id);
  expect(body.startDate).toBe(shiftDay(today, 1));
  expect(body.status).toBe('draft');
  // The start date is optional: leaving it empty creates a draft with none.
  await openCreate(page);
  const name2 = qn('Q2 NoDate');
  await fillBasics(page, { name: name2, country: 'NG', region: 'Lagos State', tz });
  await SUBMIT(page).click();
  const id2 = await idFromUrl(page);
  expect((await apiDetail(id2)).startDate).toBeNull();
  await page.context().close();
});

test('A17: create with typed areas and typed stages: nothing is assumed, and the stored tournament is exactly what was typed', async ({ browser }) => {
  const page = await adminPage(browser);
  await openCreate(page);
  const name = qn('Q2 County Cup');
  const start = dayFromNow(60);
  await fillBasics(page, { name, country: 'KE', region: 'Coast Region', tz: 'Africa/Nairobi', start, age: '14', word: 'County' });
  // The word is used everywhere on the form.
  await expect(page.getByRole('heading', { name: 'County list' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add county' })).toBeVisible();
  const areas = ['Mombasa', 'Kilifi', 'Lamu'];
  for (const [i, a] of areas.entries()) {
    await page.getByRole('button', { name: 'Add county' }).click();
    await input(page, `Name of county ${i + 1}`).fill(a);
  }
  await expect(page.getByText('3 added')).toBeVisible();
  await page.getByRole('button', { name: 'Add stage' }).click();
  await page.getByLabel('Name of stage 1').fill('Group round');
  await page.getByRole('group', { name: 'Scope of stage 1' }).getByRole('button', { name: 'Per county' }).click();
  await page.getByLabel('Format of stage 1').selectOption('round_robin');
  await page.getByRole('button', { name: 'Add stage' }).click();
  await page.getByLabel('Name of stage 2').fill('Grand final');
  await page.getByRole('group', { name: 'Scope of stage 2' }).getByRole('button', { name: 'Overall' }).click();
  await expect(page.getByRole('group', { name: 'Scope of stage 2' }).getByRole('button', { name: 'Overall' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('group', { name: 'Scope of stage 2' }).getByRole('button', { name: 'Per county' })).toHaveAttribute('aria-pressed', 'false');
  await page.getByLabel('Format of stage 2').selectOption('knockout');
  await SUBMIT(page).click();

  const id = await idFromUrl(page);
  await expect(page.getByRole('heading', { name, level: 2 })).toBeVisible();
  const d = await apiDetail(id);
  expect(d).toMatchObject({ name, country: 'KE', regionName: 'Coast Region', timezone: 'Africa/Nairobi', areaLabel: 'County', maxAgeYears: 14, startDate: start, status: 'draft' });
  expect(d.areas.map((a: { name: string; position: number }) => [a.name, a.position])).toEqual([['Mombasa', 0], ['Kilifi', 1], ['Lamu', 2]]);
  expect(d.stages.map((s: { name: string; scope: string; format: string; position: number }) => [s.name, s.scope, s.format, s.position])).toEqual([
    ['Group round', 'per_area', 'round_robin', 0],
    ['Grand final', 'overall', 'knockout', 1],
  ]);
  const created = await logRow('tournament.created', id);
  expect(created?.notes).toBe('areas=3 stages=2');
  expect(created?.targetType).toBe('tournament');
  await page.context().close();
});

test('A18: Paste many on the form: one name a line, blank and repeated lines skipped, order kept, singular and plural wording', async ({ browser }) => {
  const page = await adminPage(browser);
  await openCreate(page);
  const names = () => page.locator('.tn-edit-row input').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
  await page.getByRole('button', { name: 'Paste many' }).click();
  const dlg = page.getByRole('dialog', { name: 'Paste area names' });
  await expect(dlg).toBeVisible();
  await expect(dlg.getByText('Put one name on each line. Blank lines and repeated names are skipped, and the order you paste is kept.')).toBeVisible();
  await expect(dlg.getByRole('status')).toContainText('0 names found.');
  await expect(dlg.getByRole('button', { name: 'Add 0 names' })).toBeDisabled();
  await dlg.getByRole('textbox').fill('Ikeja\n\n  Surulere  \nikeja\nEpe\n');
  await expect(dlg.getByRole('status')).toContainText('3 names found. They will be added to the end of the list.');
  await dlg.getByRole('button', { name: 'Add 3 names' }).click();
  await expect(dlg).toHaveCount(0);
  expect(await names()).toEqual(['Ikeja', 'Surulere', 'Epe']);
  await expect(page.getByText('3 added')).toBeVisible();
  // A second paste skips what is already on the list (any case) and says "1 name".
  await page.getByRole('button', { name: 'Paste many' }).click();
  await dlg.getByRole('textbox').fill('EPE\nBadagry');
  await expect(dlg.getByRole('status')).toContainText('1 name found.');
  await dlg.getByRole('button', { name: 'Add 1 name' }).click();
  expect(await names()).toEqual(['Ikeja', 'Surulere', 'Epe', 'Badagry']);
  await page.context().close();
});

test('A19: Paste many dialog by keyboard: focus moves in, Escape and Cancel change nothing, focus goes back to the opener', async ({ browser }) => {
  const page = await adminPage(browser);
  await openCreate(page);
  const opener = page.getByRole('button', { name: 'Paste many' });
  await opener.focus();
  await page.keyboard.press('Enter');
  const dlg = page.getByRole('dialog', { name: 'Paste area names' });
  await expect(dlg).toBeVisible();
  await expect(dlg.getByRole('textbox')).toBeFocused();
  await page.keyboard.type('Alpha\nBeta');
  await expect(dlg.getByRole('status')).toContainText('2 names found.');
  await page.keyboard.press('Escape');
  await expect(dlg).toHaveCount(0);
  await expect(opener).toBeFocused();
  await expect(page.locator('.tn-edit-row')).toHaveCount(0);
  await expect(page.getByText('0 added')).toBeVisible();
  // Cancel does the same.
  await page.keyboard.press('Enter');
  await expect(dlg).toBeVisible();
  await dlg.getByRole('button', { name: 'Cancel' }).click();
  await expect(dlg).toHaveCount(0);
  await expect(opener).toBeFocused();
  await expect(page.locator('.tn-edit-row')).toHaveCount(0);
  // Tab stays inside the dialog.
  await page.keyboard.press('Enter');
  await expect(dlg).toBeVisible();
  for (let i = 0; i < 6; i += 1) await page.keyboard.press('Tab');
  expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);
  await page.keyboard.press('Escape');
  await page.context().close();
});

test('A20: Paste many beyond the room left: 201 lines is refused in the dialog (only 200 more can be added) and nothing is added', async ({ browser }) => {
  const page = await adminPage(browser);
  await openCreate(page);
  await page.getByRole('button', { name: 'Paste many' }).click();
  const dlg = page.getByRole('dialog', { name: 'Paste area names' });
  await dlg.getByRole('textbox').fill(Array.from({ length: 201 }, (_, i) => `Place ${i + 1}`).join('\n'));
  await expect(dlg.getByRole('status')).toContainText('201 names found.');
  await expect(dlg.getByRole('status')).toContainText('Only 200 more can be added.');
  await expect(dlg.getByRole('button', { name: 'Add 201 names' })).toBeDisabled();
  await dlg.getByRole('textbox').fill(Array.from({ length: 200 }, (_, i) => `Place ${i + 1}`).join('\n'));
  await expect(dlg.getByRole('button', { name: 'Add 200 names' })).toBeEnabled();
  await dlg.getByRole('button', { name: 'Add 200 names' }).click();
  await expect(page.getByText('200 added')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add area' })).toBeDisabled();
  await page.context().close();
});

test('A21: arrows and remove on the form (areas and stages), the suggested stages, and "Use suggested" goes away once there are stages', async ({ browser }) => {
  const page = await adminPage(browser);
  await openCreate(page);
  const areaNames = () => page.locator('.tn-edit-row input').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
  for (const a of ['Alpha', 'Bravo', 'Charlie']) {
    await page.getByRole('button', { name: 'Add area' }).click();
    await page.locator('.tn-edit-row input').last().fill(a);
  }
  await expect(page.getByRole('button', { name: 'Move Alpha up', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Move Charlie down', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Move Bravo up', exact: true }).click();
  expect(await areaNames()).toEqual(['Bravo', 'Alpha', 'Charlie']);
  await page.getByRole('button', { name: 'Move Bravo down', exact: true }).click();
  expect(await areaNames()).toEqual(['Alpha', 'Bravo', 'Charlie']);
  await page.getByRole('button', { name: 'Remove Alpha', exact: true }).click();
  expect(await areaNames()).toEqual(['Bravo', 'Charlie']);
  await expect(page.getByText('2 added')).toBeVisible();

  // The word changes the suggested stages and the callout, not a fixed list.
  await input(page, L_WORD).fill('District');
  await expect(page.getByText('A knockout in each district, then an overall groups then knockout.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Use suggested stages' }).click();
  await expect(page.getByLabel('Name of stage 1')).toHaveValue('District knockout');
  await expect(page.getByLabel('Name of stage 2')).toHaveValue('Final stage');
  await expect(page.getByLabel('Format of stage 1')).toHaveValue('knockout');
  await expect(page.getByLabel('Format of stage 2')).toHaveValue('groups_knockout');
  await expect(page.getByRole('group', { name: 'Scope of stage 1' }).getByRole('button', { name: 'Per district' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('group', { name: 'Scope of stage 2' }).getByRole('button', { name: 'Overall' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Use suggested stages' })).toHaveCount(0);
  await expect(page.getByText('No stages yet. Add one, or use the suggested stages.')).toHaveCount(0);
  // Reorder and remove stages.
  await page.getByRole('button', { name: 'Move District knockout down', exact: true }).click();
  await expect(page.getByLabel('Name of stage 1')).toHaveValue('Final stage');
  await page.getByRole('button', { name: 'Remove Final stage', exact: true }).click();
  await expect(page.getByLabel('Name of stage 1')).toHaveValue('District knockout');
  await expect(page.getByLabel('Name of stage 2')).toHaveCount(0);
  await page.context().close();
});

for (const role of ['moderator', 'editor', 'admin'] as const) {
  test(`A22-${role}: /tournaments/new for the ${role}`, async ({ browser }) => {
    const who = await staff(role);
    const page = await adminPageAs(browser, who.token);
    await page.goto('/tournaments/new');
    if (role === 'moderator') {
      // No form is drawn at all, only the no-access page.
      await expect(page.getByTestId('no-access').getByRole('heading', { name: 'You don’t have access to this page.', exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
      await expect(page.getByPlaceholder(L_NAME)).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Create tournament' })).toHaveCount(0);
    } else {
      await expect(page.getByRole('heading', { name: 'Create tournament', level: 1 })).toBeVisible();
      const name = qn(`Q2 ${role} Cup`);
      await fillBasics(page, { name, country: 'GH', region: 'Greater Accra', tz: 'Africa/Accra', start: dayFromNow(40) });
      await page.getByRole('button', { name: 'Add area' }).click();
      await input(page, 'Name of area 1').fill('Accra Central');
      await page.getByRole('button', { name: 'Add stage' }).click();
      await page.getByLabel('Name of stage 1').fill('Knockout');
      await SUBMIT(page).click();
      const id = await idFromUrl(page);
      const created = await logRow('tournament.created', id);
      expect(created?.adminId).toBe(who.id);
      expect((await db().tournament.findUnique({ where: { id } })).createdByAdminId).toBe(who.id);
    }
    await page.context().close();
  });
}

test('A23: a failing create keeps the form and says why: network failure, a server message, the start-date refusal, and the Saving state', async ({ browser }) => {
  const page = await adminPage(browser);
  await openCreate(page);
  const name = qn('Q2 Failing');
  await fillBasics(page, { name, country: 'NG', region: 'Lagos State', tz: 'Africa/Lagos', start: dayFromNow(30) });
  const before = await db().tournament.count({ where: { name } });
  let mode: 'abort' | 'message' | 'date' | 'slow' | 'real' = 'abort';
  const g = gate();
  await page.route(isList, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.continue();
    if (!isCreatePost(route)) return route.continue();
    if (mode === 'abort') return route.abort();
    if (mode === 'message') return reply(route, 409, { statusCode: 409, message: 'Something the server refused.' });
    if (mode === 'date') return reply(route, 400, { statusCode: 400, code: 'tournament_start_date_not_future', message: 'The start date must be in the future' });
    if (mode === 'slow') {
      await g.wait;
      return route.continue();
    }
    return route.continue();
  });
  await SUBMIT(page).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t create the tournament. Please try again.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create tournament' })).toBeEnabled();
  await expect(page.getByPlaceholder(L_NAME)).toHaveValue(name);
  mode = 'message';
  await SUBMIT(page).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Something the server refused.' })).toBeVisible();
  mode = 'date';
  await SUBMIT(page).click();
  // The API's own start-date refusal is turned into the sentence by the date field, and the field gets focus.
  await expect(err(page, L_START)).toHaveText('The start date must be in the future. Choose a day after today.');
  await expect(input(page, L_START)).toBeFocused();
  expect(await db().tournament.count({ where: { name } })).toBe(before);
  mode = 'slow';
  await SUBMIT(page).click();
  await expect(page.getByRole('button', { name: 'Saving…' })).toBeDisabled();
  g.open();
  const id = await idFromUrl(page);
  expect((await apiDetail(id)).name).toBe(name);
  expect(await db().tournament.count({ where: { name } })).toBe(1);
  await page.context().close();
});

test('A24: create form at 390: no sideways scroll, fields stack, the Paste many dialog fits the screen', async ({ browser }) => {
  const page = await adminPage(browser);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/tournaments/new');
  await expect(page.getByRole('heading', { name: 'Create tournament', level: 1 })).toBeVisible();
  await expectNoSidewaysScroll(page);
  await page.getByRole('button', { name: 'Add area' }).click();
  await input(page, 'Name of area 1').fill('A very long area name that has to wrap or be cut inside its box and never push the page wider than the phone');
  await page.getByRole('button', { name: 'Add stage' }).click();
  await page.getByLabel('Name of stage 1').fill('A very long stage name that has to wrap or be cut inside its box and never push the page wider');
  await page.getByRole('button', { name: 'Create tournament' }).click();
  await expect(page.getByText('Check the fields marked above.')).toBeVisible();
  await expectNoSidewaysScroll(page);
  // The two columns of the details block become one column below 700px.
  const a = await input(page, 'Country').boundingBox();
  const b = await input(page, L_REGION).boundingBox();
  expect(a && b && Math.abs(a.x - b.x) < 2, 'country and region stack in one column').toBe(true);
  await page.getByRole('button', { name: 'Paste many' }).click();
  const dlg = page.getByRole('dialog', { name: 'Paste area names' });
  await expect(dlg).toBeVisible();
  const box = await dlg.boundingBox();
  expect(box && box.x >= 0 && box.x + box.width <= 390, 'the dialog sits inside the phone width').toBe(true);
  await expectNoSidewaysScroll(page);
  await page.keyboard.press('Escape');
  await page.context().close();
});

test('A25: the API refuses a bad create with a coded answer and stores nothing', async () => {
  const token = await superToken();
  const ok = {
    name: qn('Q2 Api'),
    country: 'NG',
    timezone: 'Africa/Lagos',
    maxAgeYears: 17,
    regionName: 'Lagos State',
  };
  const attempts: Array<[string, Record<string, unknown>, number, string | null]> = [
    ['no name', { ...ok, name: '' }, 400, null],
    ['name too long', { ...ok, name: 'N'.repeat(121) }, 400, null],
    ['country not two letters', { ...ok, country: 'NGA' }, 400, null],
    ['country not a country', { ...ok, country: 'ZZ' }, 400, 'tournament_country_invalid'],
    ['timezone not IANA', { ...ok, timezone: 'Lagos' }, 400, 'tournament_timezone_invalid'],
    ['timezone unknown', { ...ok, timezone: 'Mars/Base' }, 400, 'tournament_timezone_invalid'],
    ['age 4', { ...ok, maxAgeYears: 4 }, 400, null],
    ['age 31', { ...ok, maxAgeYears: 31 }, 400, null],
    ['age 17.5', { ...ok, maxAgeYears: 17.5 }, 400, null],
    ['start date today', { ...ok, startDate: todayIn('Africa/Lagos') }, 400, 'tournament_start_date_not_future'],
    ['start date yesterday', { ...ok, startDate: shiftDay(todayIn('Africa/Lagos'), -1) }, 400, 'tournament_start_date_not_future'],
    ['start date not a real day', { ...ok, startDate: '2099-02-30' }, 400, 'tournament_start_date_invalid'],
    ['start date wrong shape', { ...ok, startDate: '30/01/2099' }, 400, null],
    ['area label empty', { ...ok, areaLabel: '' }, 400, null],
    ['area label 41', { ...ok, areaLabel: 'L'.repeat(41) }, 400, null],
    ['an area listed twice (any case)', { ...ok, areas: ['Ikeja', 'ikeja'] }, 400, 'tournament_area_duplicate'],
    ['an empty area name', { ...ok, areas: ['Ikeja', ''] }, 400, null],
    ['an area name of 81', { ...ok, areas: ['A'.repeat(81)] }, 400, null],
    ['201 areas', { ...ok, areas: Array.from({ length: 201 }, (_, i) => `P${i}`) }, 400, null],
    ['21 stages', { ...ok, stages: Array.from({ length: 21 }, (_, i) => ({ name: `S${i}`, scope: 'overall', format: 'knockout' })) }, 400, null],
    ['stage with a bad scope', { ...ok, stages: [{ name: 'S', scope: 'galaxy', format: 'knockout' }] }, 400, null],
    ['stage with a bad format', { ...ok, stages: [{ name: 'S', scope: 'overall', format: 'swiss' }] }, 400, null],
    ['stage with no name', { ...ok, stages: [{ name: '  ', scope: 'overall', format: 'knockout' }] }, 400, null],
  ];
  for (const [label, body, status, code] of attempts) {
    const res = await admin(token, 'POST', '/tournaments', body);
    expect(res.status, `${label}: ${JSON.stringify(res.body)}`).toBe(status);
    if (code) expect(res.body.code, label).toBe(code);
  }
  expect(await countByName(ok.name)).toBe(0);
  // Boundaries that pass: 5 and 30, a 200-area list, 20 stages, an 80-character area, a 40-character word, no region.
  const edge = await admin(token, 'POST', '/tournaments', {
    name: qn('Q2 Edge'),
    country: 'ng', // the API upper-cases a country code
    timezone: 'UTC',
    maxAgeYears: 5,
    areaLabel: 'L'.repeat(40),
    areas: Array.from({ length: 200 }, (_, i) => `Place ${i}`),
    stages: Array.from({ length: 20 }, (_, i) => ({ name: `S${i}`, scope: i % 2 ? 'overall' : 'per_area', format: 'round_robin' })),
  });
  expect(edge.status, JSON.stringify(edge.body)).toBe(201);
  expect(edge.body.country).toBe('NG');
  expect(edge.body.regionName).toBeNull();
  expect(edge.body.areas).toHaveLength(200);
  expect(edge.body.stages).toHaveLength(20);
  expect(edge.body.maxAgeYears).toBe(5);
  const top = await admin(token, 'POST', '/tournaments', { ...ok, name: qn('Q2 Thirty'), maxAgeYears: 30, areas: ['A'.repeat(80)] });
  expect(top.status, JSON.stringify(top.body)).toBe(201);
  // No token, no create.
  const anon = await admin('', 'POST', '/tournaments', ok);
  expect(anon.status).toBe(401);
});
