import { test, expect, type Page, type Route } from '@playwright/test';
import { api, db, verifiedAccount, type Verified } from '../support/helpers';
import { URLS } from '../support/stack';
import {
  addPlayer,
  admin,
  approveEntry,
  clearedPlayer,
  createTournament,
  dayFromNow,
  enterTeam,
  expectNoSidewaysScroll,
  makeManager,
  makeTeam,
  playerOnEntry,
  qn,
  reviewer,
  rosterJoin,
  setPlayerNames,
  smallestTapHeight,
  superToken,
  teamInTournament,
  tournamentAction,
  webSignIn,
  type TournamentWorld,
} from '../support/q2-tournaments';

// Q2 writer A, file 3: the public tournament pages of the web app (list, tournament, area, tab bar), what a signed-out visitor
// and a signed-in account see of player names, and the age band ("born on or after") a player reads on My tournaments.
// Code read: apps/web/src/pages/grassroots/tournaments/{TournamentsListPage,TournamentPage,TournamentAreaPage,TournamentTabs,
// tournamentShared,MyTournamentsPage,tournamentPlayerShared}.tsx, tournaments.css, matches.css, GrassrootsPage.css;
// services/api public-tournaments.{controller,service}.ts, tournament-eligibility.util.ts, tournament-players.service.ts.
// Public reads are limited to 60 a minute per IP: every page here loads once or twice and no test loops over pages.

// ---------------------------------------------------------------------------
// Local helpers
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
const cors = () => ({
  'access-control-allow-origin': URLS.web,
  'access-control-allow-headers': 'content-type, authorization, x-auth-mode, x-consent-token',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  vary: 'Origin',
});
async function reply(route: Route, status: number, body: unknown) {
  if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors() });
  return route.fulfill({ status, headers: { ...cors(), 'content-type': 'application/json' }, body: JSON.stringify(body) });
}
const apiPath = (u: URL, path: string | RegExp) => u.origin === URLS.api && (typeof path === 'string' ? u.pathname === path : path.test(u.pathname));
const isPublicList = (u: URL) => apiPath(u, '/public/tournaments');

/** bornOnOrAfter, written out here the way tournament-eligibility.util.ts describes it (UTC date arithmetic). */
function bornOnOrAfter(startIso: string, maxAge: number): string {
  const [y, m, d] = startIso.split('-').map(Number);
  let latest = new Date(Date.UTC(y - (maxAge + 1), m - 1, d));
  if (latest.getUTCMonth() !== m - 1) latest = new Date(Date.UTC(y - (maxAge + 1), m, 0));
  return new Date(latest.getTime() + 86_400_000).toISOString().slice(0, 10);
}
/** Whole years on a day, by plain calendar arithmetic (no leap-day rule: callers skip the 28 Feb to 1 Mar window). */
function ageOn(dobIso: string, onIso: string): number {
  const [y1, m1, d1] = dobIso.split('-').map(Number);
  const [y2, m2, d2] = onIso.split('-').map(Number);
  return y2 - y1 - (m2 < m1 || (m2 === m1 && d2 < d1) ? 1 : 0);
}
const nearLeapDay = (iso: string) => ['02-27', '02-28', '02-29', '03-01', '03-02'].includes(iso.slice(5));

async function pub(path: string, token?: string) {
  const res = await fetch(`${URLS.api}${path}`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  const text = await res.text();
  let body: any = text;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    /* not JSON */
  }
  return { status: res.status, body, headers: res.headers };
}
async function entry(mgr: Verified, team: { id: string }, t: TournamentWorld, areaIndex = 0, decide: 'approve' | 'reject' | 'none' = 'approve'): Promise<string> {
  const res = await enterTeam(mgr, team.id, t.id, t.areaIds[areaIndex]);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  const id = res.body.id as string;
  if (decide === 'approve') await approveEntry(t.id, id);
  if (decide === 'reject') {
    const r = await admin(await superToken(), 'POST', `/tournaments/${t.id}/entries/${id}/reject`, { decisionNote: 'Not this time' });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
  }
  return id;
}
const tournamentUrl = (id: string) => `/grassroots/tournaments/${id}`;
const cardFor = (page: Page, name: string) => page.locator('.grassroots-list li').filter({ hasText: name });
const pill = (page: Page) => page.locator('.tn-head .tn-pill');
const NOT_FOUND_TITLE = 'Tournament not found';
const NOT_FOUND_BODY = 'This tournament may not be open to the public, or the link may be wrong.';

// ===========================================================================
// The list: /grassroots/tournaments
// ===========================================================================
test('A52: public list as a signed-out visitor: open, registration closed, running and finished are listed with place and date lines; draft and cancelled are never listed', async ({ page }) => {
  test.setTimeout(120_000);
  const tag = qn('Q2 Public');
  const open = await createTournament({ name: `${tag} Open`, open: true, regionName: 'Oyo State' });
  const closed = await createTournament({ name: `${tag} Closed`, open: true, country: 'GH', timezone: 'Africa/Accra', regionName: 'Ashanti' });
  await tournamentAction(closed.id, 'close-registration');
  const running = await createTournament({ name: `${tag} Running`, start: true });
  const finished = await createTournament({ name: `${tag} Finished`, start: true });
  await tournamentAction(finished.id, 'finish');
  // A finished tournament whose planned start has gone by: "Started <that day>".
  const longAgo = shiftDay(todayIn('Africa/Lagos'), -3);
  await db().tournament.update({ where: { id: finished.id }, data: { startDate: new Date(`${longAgo}T00:00:00.000Z`) } });
  const draft = await createTournament({ name: `${tag} Draft` });
  const cancelled = await createTournament({ name: `${tag} Cancelled`, open: true });
  await tournamentAction(cancelled.id, 'cancel');

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/grassroots/tournaments');
  await expect(page.getByRole('heading', { name: 'Tournaments', level: 1 })).toBeVisible();
  await expect(page.getByText('See each tournament, its areas and the teams taking part.')).toBeVisible();
  await expect(page.getByRole('link', { name: '← Grassroots' })).toHaveAttribute('href', '/grassroots');
  await expect(cardFor(page, `${tag} Open`)).toBeVisible();
  // The status pill is drawn in capitals by the stylesheet, so innerText reads "OPEN" for the code's "Open": compare without case.
  const text = async (name: string) => (await cardFor(page, name).innerText()).replace(/\s+/g, ' ').trim().toLowerCase();
  expect(await text(`${tag} Open`)).toBe(`${tag} Open Open Oyo State, Nigeria Starts ${fmtDay(open.detail.startDate)}`.toLowerCase());
  expect(await text(`${tag} Closed`)).toBe(`${tag} Closed Registration closed Ashanti, Ghana Starts ${fmtDay(closed.detail.startDate)}`.toLowerCase());
  // A running or finished tournament whose planned start is still ahead says only "Started" (the list read has no real start day).
  expect(await text(`${tag} Running`)).toBe(`${tag} Running Running Lagos State, Nigeria Started`.toLowerCase());
  expect(await text(`${tag} Finished`)).toBe(`${tag} Finished Finished Lagos State, Nigeria Started ${fmtDay(longAgo)}`.toLowerCase());
  await expect(cardFor(page, `${tag} Open`).getByRole('link')).toHaveAttribute('href', tournamentUrl(open.id));
  await expect(page.getByText(`${tag} Draft`)).toHaveCount(0);
  await expect(page.getByText(`${tag} Cancelled`)).toHaveCount(0);
  // Signed out: no way into "My tournaments".
  await expect(page.getByRole('link', { name: 'My tournaments' })).toHaveCount(0);
  await expectNoSidewaysScroll(page);
  // And the API agrees about what is public.
  expect((await pub(`/public/tournaments/${draft.id}`)).status).toBe(404);
  expect((await pub(`/public/tournaments/${cancelled.id}`)).status).toBe(404);
  const asked = await pub('/public/tournaments?status=draft');
  expect(asked.status).toBe(400);
  const cancelledAsked = await pub('/public/tournaments?status=cancelled');
  expect(cancelledAsked.status).toBe(400);
  await page.getByRole('link', { name: `${tag} Open` }).click();
  await expect(page).toHaveURL(new RegExp(`${tournamentUrl(open.id)}$`));
});

test('A53: public list as a signed-in account shows the "My tournaments" link, which opens an empty page for someone with no registration; signed out it asks to sign in', async ({ page }) => {
  const fan = await verifiedAccount('fan', 30);
  await createTournament({ name: qn('Q2 Signed In'), open: true });
  // Signed out first (a fresh page): the page asks to sign in.
  await page.goto('/grassroots/my-tournaments');
  await expect(page.getByRole('heading', { name: 'Sign in to see your tournaments' })).toBeVisible();
  await expect(page.getByText('Your tournaments show here once you sign in.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
  await expect(page.getByRole('link', { name: '← Tournaments' })).toHaveAttribute('href', '/grassroots/tournaments');
  await webSignIn(page, fan);
  await page.goto('/grassroots/tournaments');
  const mine = page.getByRole('link', { name: 'My tournaments' });
  await expect(mine).toBeVisible();
  await expect(mine).toHaveAttribute('href', '/grassroots/my-tournaments');
  await mine.click();
  await expect(page).toHaveURL(/\/grassroots\/my-tournaments$/);
  await expect(page.getByRole('heading', { name: 'My tournaments', level: 1 })).toBeVisible();
  await expect(page.getByText('The tournaments your team’s manager has put you forward for.')).toBeVisible();
  await expect(page.getByText('No tournaments yet')).toBeVisible();
  await expect(page.getByText('When your team’s manager puts you forward for a tournament, it shows here.')).toBeVisible();
});

test('A54: public list states: loading, the error with Try again, and the empty page', async ({ page }) => {
  const t = await createTournament({ name: qn('Q2 Public States'), open: true });
  const g = gate();
  let mode: 'gate' | 'fail' | 'empty' | 'real' = 'gate';
  await page.route(isPublicList, async (route) => {
    if (mode === 'gate') {
      await g.wait;
      return route.continue();
    }
    if (mode === 'fail') return route.abort();
    if (mode === 'empty') return reply(route, 200, { items: [], nextCursor: null });
    return route.continue();
  });
  await page.goto('/grassroots/tournaments');
  // The spinner is drawn after 150 ms; its words are for screen readers and are in the page at once.
  await expect(page.getByRole('status').filter({ hasText: 'Loading tournaments…' })).toBeAttached();
  await expect(page.getByText('No tournaments yet')).toHaveCount(0);
  g.open();
  await expect(cardFor(page, t.name)).toBeVisible();
  mode = 'fail';
  await page.goto('/grassroots/tournaments');
  await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t load tournaments. Please try again shortly.' })).toBeVisible();
  await expect(page.getByText('No tournaments yet')).toHaveCount(0);
  mode = 'real';
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(cardFor(page, t.name)).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  mode = 'empty';
  await page.goto('/grassroots/tournaments');
  await expect(page.getByText('No tournaments yet')).toBeVisible();
  await expect(page.getByText('A tournament shows here once it is open for teams to enter.')).toBeVisible();
  await expect(page.locator('.grassroots-list')).toHaveCount(0);
});

test('A55: Show more: the page holds 24 tournaments, Show more reads the next ones, a failed read keeps the rows and offers Try again, and the last page says so', async ({ page }) => {
  test.setTimeout(240_000);
  const mine: string[] = [];
  for (let i = 0; i < 25; i += 1) {
    const t = await createTournament({ name: qn('Q2 Many'), open: true, areas: ['One'], regionName: null });
    mine.push(t.name);
  }
  let mode: 'real' | 'fail' | 'end' = 'real';
  await page.route(
    (u) => isPublicList(u) && u.searchParams.has('cursor'),
    async (route) => {
      if (mode === 'fail') return route.abort();
      if (mode === 'end') return reply(route, 200, { items: [], nextCursor: null });
      return route.continue();
    },
  );
  await page.goto('/grassroots/tournaments');
  await expect(cardFor(page, mine[24])).toBeVisible();
  await expect(page.locator('.grassroots-list > li')).toHaveCount(24);
  await expect(cardFor(page, mine[0])).toHaveCount(0);
  const more = page.getByRole('button', { name: 'Show more' });
  await expect(more).toBeVisible();
  // The end line shows only after Show more was used.
  await expect(page.getByText('That’s all the tournaments.')).toHaveCount(0);

  mode = 'fail';
  await more.click();
  await expect(page.getByText('We couldn’t load more tournaments.')).toBeVisible();
  await expect(page.locator('.grassroots-list > li')).toHaveCount(24);
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  mode = 'real';
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(cardFor(page, mine[0])).toBeVisible();
  expect(await page.locator('.grassroots-list > li').count()).toBeGreaterThan(24);
  await expect(page.getByText('We couldn’t load more tournaments.')).toHaveCount(0);

  // The last page (the server says there is no next one): the end line replaces the button.
  mode = 'end';
  await page.goto('/grassroots/tournaments');
  await page.getByRole('button', { name: 'Show more' }).click();
  await expect(page.getByText('That’s all the tournaments.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Show more' })).toHaveCount(0);
  await expect(page.locator('.grassroots-list > li')).toHaveCount(24);
});

test('A56: the public API pages with limit and cursor, clamps a big limit, and refuses a bad limit or cursor', async () => {
  const a = await createTournament({ name: qn('Q2 Api Page'), open: true });
  const b = await createTournament({ name: qn('Q2 Api Page'), open: true });
  const first = await pub('/public/tournaments?limit=1');
  expect(first.status).toBe(200);
  expect(first.body.items).toHaveLength(1);
  expect(first.body.items[0].id).toBe(b.id);
  expect(typeof first.body.nextCursor).toBe('string');
  expect(first.headers.get('cache-control')).toBe('public, max-age=300');
  const second = await pub(`/public/tournaments?limit=1&cursor=${encodeURIComponent(first.body.nextCursor)}`);
  expect(second.status).toBe(200);
  expect(second.body.items[0].id).toBe(a.id);
  const big = await pub('/public/tournaments?limit=100000');
  expect(big.status).toBe(200);
  expect(big.body.items.length).toBeLessThanOrEqual(100);
  expect((await pub('/public/tournaments?limit=0')).status).toBe(400);
  expect((await pub('/public/tournaments?limit=abc')).status).toBe(400);
  expect((await pub('/public/tournaments?cursor=not-a-cursor')).status).toBe(400);
  expect((await pub('/public/tournaments?country=NGA')).status).toBe(400);
  // The item shape: nothing about a person, stage ids only on the one-tournament read.
  expect(Object.keys(first.body.items[0]).sort()).toEqual(['areaLabel', 'country', 'id', 'maxAgeYears', 'name', 'regionName', 'registrationOpen', 'stages', 'startDate', 'status']);
  expect(first.body.items[0].stages[0].id).toBeUndefined();
  const one = await pub(`/public/tournaments/${a.id}`);
  expect(one.status).toBe(200);
  expect(one.body.stages[0].id).toBe(a.stageIds[0]);
  expect(one.body.areas.map((x: { name: string }) => x.name)).toEqual(a.areaNames);
});

// ===========================================================================
// One tournament: /grassroots/tournaments/:id
// ===========================================================================
test('A57: tournament page, each status: pill, the sentence under the title, the date line, the stages, and the tab bar (Overview current)', async ({ page }) => {
  test.setTimeout(120_000);
  const stages = [
    { name: 'Pools', scope: 'per_area' as const, format: 'round_robin' as const },
    { name: 'Grand final', scope: 'overall' as const, format: 'knockout' as const },
  ];
  const open = await createTournament({ name: qn('Q2 View Open'), open: true, stages, areaLabel: 'County', regionName: 'Oyo State' });
  const closed = await createTournament({ name: qn('Q2 View Closed'), open: true, stages });
  await tournamentAction(closed.id, 'close-registration');
  const running = await createTournament({ name: qn('Q2 View Running'), start: true, stages });
  const finished = await createTournament({ name: qn('Q2 View Finished'), start: true, stages });
  await tournamentAction(finished.id, 'finish');
  const startedToday = fmtDay(todayIn('Africa/Lagos'));

  const cases: Array<[TournamentWorld, string, string, string, string[]]> = [
    [open, 'Open', 'Registration is open. Team organisers can enter a team in any county.', `Starts ${fmtDay(open.detail.startDate)}`, []],
    [closed, 'Registration closed', 'Registration is closed. No more teams can be entered right now.', `Starts ${fmtDay(closed.detail.startDate)}`, []],
    [running, 'Running', 'This tournament is under way.', `Started ${startedToday}`, []],
    // Finishing marks every stage finished, and the page says so under each stage.
    [finished, 'Finished', 'This tournament has finished.', `Started ${startedToday}`, ['Finished', 'Finished']],
  ];
  for (const [t, pillText, note, when, subs] of cases) {
    await page.goto(tournamentUrl(t.id));
    await expect(page.getByRole('heading', { name: t.name, level: 1 })).toBeVisible();
    await expect(pill(page)).toHaveText(pillText);
    await expect(page.locator('.tn-note')).toHaveText(note);
    const place = t === open ? 'Oyo State, Nigeria' : 'Lagos State, Nigeria';
    await expect(page.locator('.tn-head .tn-meta')).toHaveText([place, when]);
    await expect(page.getByRole('link', { name: '← Tournaments' })).toHaveAttribute('href', '/grassroots/tournaments');
    await expect(page.locator('.tn-stage__name')).toHaveText(['Pools', 'Grand final']);
    await expect(page.locator('.tn-stage__number')).toHaveText(['1', '2']);
    await expect(page.locator('.tn-stage__sub')).toHaveText(subs);
    const tabs = page.getByRole('navigation', { name: 'Tournament sections' });
    await expect(tabs.getByRole('link')).toHaveText(['Overview', 'Fixtures', 'Results', 'Tables', 'Bracket']);
    await expect(tabs.getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page');
    await expect(tabs.getByRole('link', { name: 'Tables' })).toHaveAttribute('href', `${tournamentUrl(t.id)}/tables`);
    await expect(tabs.getByRole('link', { name: 'Bracket' })).toHaveAttribute('href', `${tournamentUrl(t.id)}/bracket`);
  }
  // The label is the tournament's own word everywhere on the page.
  await page.goto(tournamentUrl(open.id));
  await expect(page.getByRole('heading', { name: 'Teams by county' })).toBeVisible();
});

test('A58: a draft, a cancelled and an unknown tournament all answer "Tournament not found", with the way back', async ({ page }) => {
  const draft = await createTournament({});
  const cancelled = await createTournament({ open: true });
  await tournamentAction(cancelled.id, 'cancel');
  for (const id of [draft.id, cancelled.id, '00000000-0000-4000-8000-000000000000', 'not-an-id']) {
    await page.goto(tournamentUrl(id));
    await expect(page.getByText(NOT_FOUND_TITLE, { exact: true })).toBeVisible();
    await expect(page.getByText(NOT_FOUND_BODY)).toBeVisible();
    await expect(page.getByRole('link', { name: '← Tournaments' })).toBeVisible();
    // The only h1 is the stand-in that names the page for screen readers (#1514), never a tournament's name.
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(['Tournament']);
    await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
  }
  // The area page says the same for a draft's area.
  await page.goto(`${tournamentUrl(draft.id)}/areas/${draft.areaIds[0]}`);
  await expect(page.getByText(NOT_FOUND_TITLE, { exact: true })).toBeVisible();
});

test('A59: tournament page loading and error: spinner words at once, the error sentence with Try again, and Try again brings the page back', async ({ page }) => {
  const t = await createTournament({ name: qn('Q2 View States'), open: true });
  const isDetail = (u: URL) => apiPath(u, `/public/tournaments/${t.id}`);
  const g = gate();
  let mode: 'gate' | 'fail' | 'real' = 'gate';
  await page.route(isDetail, async (route) => {
    if (mode === 'gate') {
      await g.wait;
      return route.continue();
    }
    if (mode === 'fail') return reply(route, 500, { statusCode: 500, message: 'Internal' });
    return route.continue();
  });
  await page.goto(tournamentUrl(t.id));
  await expect(page.getByRole('status').filter({ hasText: 'Loading tournament…' })).toBeAttached();
  g.open();
  await expect(page.getByRole('heading', { name: t.name, level: 1 })).toBeVisible();
  mode = 'fail';
  await page.goto(tournamentUrl(t.id));
  await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t load this tournament. Please try again shortly.' })).toBeVisible();
  await expect(page.getByRole('link', { name: '← Tournaments' })).toBeVisible();
  await expect(page.getByText(NOT_FOUND_TITLE)).toHaveCount(0);
  mode = 'real';
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { name: t.name, level: 1 })).toBeVisible();
});

test('A60: the area list shows each area with its approved-team count, and the search box appears only above 24 areas (own word for the area, case-insensitive, no-match line)', async ({ page }) => {
  test.setTimeout(120_000);
  const names24 = Array.from({ length: 24 }, (_, i) => `${i % 2 ? 'Beta' : 'Alpha'} Zone ${i + 1}`);
  const names25 = [...names24, 'Beta Zone 25'];
  const small = await createTournament({ name: qn('Q2 Areas 24'), open: true, areas: names24, areaLabel: 'County' });
  const large = await createTournament({ name: qn('Q2 Areas 25'), open: true, areas: names25, areaLabel: 'County' });
  const mgr = await makeManager();
  const team = await makeTeam(mgr, qn('Q2 Counted FC'));
  await entry(mgr, team, large, 0, 'approve');
  const mgr2 = await makeManager();
  const team2 = await makeTeam(mgr2, qn('Q2 Waiting FC'));
  await entry(mgr2, team2, large, 1, 'none');

  await page.goto(tournamentUrl(small.id));
  await expect(page.getByRole('heading', { name: 'Teams by county' })).toBeVisible();
  await expect(page.locator('.tn-area')).toHaveCount(24);
  await expect(page.locator('.tn-search')).toHaveCount(0);

  await page.goto(tournamentUrl(large.id));
  await expect(page.locator('.tn-area')).toHaveCount(25);
  const search = page.getByRole('searchbox', { name: 'Search county by name' });
  await expect(search).toBeVisible();
  await expect(search).toHaveAttribute('placeholder', 'Search by name');
  // Counts: approved teams only (the waiting one is not counted), singular and none.
  await expect(page.locator('.tn-area').filter({ hasText: 'Alpha Zone 1' }).filter({ hasNotText: 'Zone 1' }).first()).toHaveCount(0);
  await expect(page.locator('.tn-area').nth(0)).toContainText('Alpha Zone 1');
  await expect(page.locator('.tn-area').nth(0).locator('.tn-area__count')).toHaveText('1 team');
  await expect(page.locator('.tn-area').nth(1).locator('.tn-area__count')).toHaveText('No teams yet');
  await expect(page.locator('.tn-area').nth(1)).toContainText('Beta Zone 2');
  await expect(page.locator('.tn-area').nth(0)).toHaveAttribute('href', `${tournamentUrl(large.id)}/areas/${large.areaIds[0]}`);
  // Search: by name, any case; every match shown, others hidden.
  await search.fill('BETA');
  await expect(page.locator('.tn-area')).toHaveCount(13);
  await expect(page.locator('.tn-area').first()).toContainText('Beta Zone 2');
  await search.fill('zone 25');
  await expect(page.locator('.tn-area')).toHaveCount(1);
  await search.fill('  nothing here  ');
  await expect(page.getByRole('status').filter({ hasText: 'No county matches “nothing here”.' })).toBeVisible();
  await expect(page.locator('.tn-area')).toHaveCount(0);
  await search.fill('');
  await expect(page.locator('.tn-area')).toHaveCount(25);
});

test('A61: a tournament with no area or stage on the public page says so plainly; a stage that has no id (older API) leaves out Tables and Bracket', async ({ page }) => {
  const bare = await createTournament({ name: qn('Q2 Bare'), areas: ['Only'], stages: [{ name: 'Only stage', scope: 'overall', format: 'knockout' }], open: true });
  await db().tournamentArea.deleteMany({ where: { tournamentId: bare.id } });
  await db().tournamentStage.deleteMany({ where: { tournamentId: bare.id } });
  await page.goto(tournamentUrl(bare.id));
  await expect(page.getByRole('heading', { name: bare.name, level: 1 })).toBeVisible();
  await expect(page.getByText('No stages have been added yet.')).toBeVisible();
  await expect(page.getByText('Nothing has been added here yet.')).toBeVisible();
  // No stage means no stage id, so only three tabs are drawn.
  await expect(page.getByRole('navigation', { name: 'Tournament sections' }).getByRole('link')).toHaveText(['Overview', 'Fixtures', 'Results']);

  const t = await createTournament({ name: qn('Q2 Old Api'), open: true });
  await page.route(
    (u) => apiPath(u, `/public/tournaments/${t.id}`),
    async (route) => {
      if (route.request().method() === 'OPTIONS') return route.continue();
      const real = await route.fetch();
      const body = await real.json();
      body.stages = body.stages.map((s: { id?: string; name: string; status: string }) => ({ name: s.name, status: s.status }));
      await route.fulfill({ response: real, json: body });
    },
  );
  await page.goto(tournamentUrl(t.id));
  await expect(page.getByRole('heading', { name: t.name, level: 1 })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Tournament sections' }).getByRole('link')).toHaveText(['Overview', 'Fixtures', 'Results']);
  await expect(page.locator('.tn-stage__name')).toHaveText(['League']);
});

// ===========================================================================
// An area: /grassroots/tournaments/:id/areas/:areaId  (shared world: approved, waiting, rejected and withdrawn teams)
// ===========================================================================
test.describe('area page', () => {
  test.describe.configure({ mode: 'serial' });
  let w: TournamentWorld;
  let closedWorld: TournamentWorld;
  let viewer: Verified;
  const names = { aardvark: '', zebra: '', mango: '', kiwi: '', plum: '', bison: '' };

  test.beforeAll(async () => {
    test.setTimeout(240_000);
    w = await createTournament({ name: qn('Q2 Area World'), open: true, areas: [qn('North'), qn('South'), qn('East')], regionName: 'Lagos State' });
    const mk = async (key: keyof typeof names, label: string, areaIndex: number, decide: 'approve' | 'reject' | 'none' | 'withdraw') => {
      const mgr = await makeManager(key);
      const team = await makeTeam(mgr, qn(label));
      names[key] = team.name;
      const id = await entry(mgr, team, w, areaIndex, decide === 'withdraw' ? 'approve' : decide);
      if (decide === 'withdraw') {
        const res = await api('DELETE', `/teams/${team.id}/tournament-entries/${id}`, { token: mgr.token });
        expect(res.status, JSON.stringify(res.body)).toBeLessThan(300);
      }
    };
    // North: two approved (listed by name, not by entry order), one waiting, one rejected, one withdrawn.
    await mk('zebra', 'Zebra FC', 0, 'approve');
    await mk('aardvark', 'Aardvark FC', 0, 'approve');
    await mk('mango', 'Mango FC', 0, 'none');
    await mk('kiwi', 'Kiwi FC', 0, 'reject');
    await mk('plum', 'Plum FC', 0, 'withdraw');
    // South: one approved. East: none.
    await mk('bison', 'Bison FC', 1, 'approve');
    closedWorld = await createTournament({ name: qn('Q2 Area Closed'), open: true });
    await tournamentAction(closedWorld.id, 'close-registration');
    viewer = await verifiedAccount('viewer', 30);
  });

  test('A62: area page for a signed-out visitor: the heading, the approved teams only (by name), the count, no "Enter your team"', async ({ page }) => {
    await page.goto(`${tournamentUrl(w.id)}/areas/${w.areaIds[0]}`);
    await expect(page.getByRole('heading', { name: w.areaNames[0], level: 1 })).toBeVisible();
    await expect(page.locator('.tn-head .tn-meta')).toHaveText(`Area in ${w.name}`);
    await expect(pill(page)).toHaveText('Open');
    await expect(page.getByRole('link', { name: `← ${w.name}` })).toHaveAttribute('href', tournamentUrl(w.id));
    await expect(page.getByRole('heading', { name: 'Approved teams' })).toBeVisible();
    await expect(page.locator('.tn-count')).toHaveText('2 teams');
    await expect(page.locator('.grassroots-card__name')).toHaveText([names.aardvark, names.zebra]);
    await expect(page.locator('.grassroots-card__meta')).toHaveText(['Lagos', 'Lagos']);
    await expect(page.locator('.grassroots-card__monogram')).toHaveText(['A', 'Z']);
    for (const hidden of [names.mango, names.kiwi, names.plum, names.bison]) await expect(page.getByText(hidden)).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Enter your team' })).toHaveCount(0);
    // Names are off by default: no squad control at all.
    await expect(page.getByRole('button', { name: /squad/i })).toHaveCount(0);
    await expect(page.getByText('That’s all the teams in this area.')).toHaveCount(0);
    await expectNoSidewaysScroll(page);
  });

  test('A63: one approved team says "1 team"; an area with none shows the empty state', async ({ page }) => {
    await page.goto(`${tournamentUrl(w.id)}/areas/${w.areaIds[1]}`);
    await expect(page.locator('.tn-count')).toHaveText('1 team');
    await expect(page.locator('.grassroots-card__name')).toHaveText([names.bison]);
    await page.goto(`${tournamentUrl(w.id)}/areas/${w.areaIds[2]}`);
    await expect(page.locator('.tn-count')).toHaveText('No teams yet');
    await expect(page.getByText('No approved teams yet')).toBeVisible();
    await expect(page.getByText('A team shows here once an admin has approved its entry.')).toBeVisible();
    await expect(page.locator('.grassroots-card')).toHaveCount(0);
  });

  test('A64: a bad area, an area of another tournament and a bad tournament all say "Tournament not found"', async ({ page }) => {
    for (const url of [
      `${tournamentUrl(w.id)}/areas/00000000-0000-4000-8000-000000000000`,
      `${tournamentUrl(w.id)}/areas/${closedWorld.areaIds[0]}`,
      `${tournamentUrl('00000000-0000-4000-8000-000000000000')}/areas/${w.areaIds[0]}`,
    ]) {
      await page.goto(url);
      await expect(page.getByText(NOT_FOUND_TITLE, { exact: true }), url).toBeVisible();
      await expect(page.getByText(NOT_FOUND_BODY)).toBeVisible();
    }
  });

  test('A65: "Enter your team" is for a signed-in visitor while registration is open, and goes to the enter page with this area chosen', async ({ page }) => {
    await webSignIn(page, viewer);
    await page.goto(`${tournamentUrl(w.id)}/areas/${w.areaIds[0]}`);
    const enter = page.getByRole('link', { name: 'Enter your team' });
    await expect(enter).toBeVisible();
    await expect(enter).toHaveAttribute('href', `${tournamentUrl(w.id)}/enter?area=${encodeURIComponent(w.areaIds[0])}`);
    // Registration closed: the same signed-in visitor gets no link.
    await page.goto(`${tournamentUrl(closedWorld.id)}/areas/${closedWorld.areaIds[0]}`);
    await expect(pill(page)).toHaveText('Registration closed');
    await expect(page.getByRole('link', { name: 'Enter your team' })).toHaveCount(0);
  });

  test('A66: area page loading and error states', async ({ page }) => {
    const isTeams = (u: URL) => apiPath(u, `/public/tournaments/${w.id}/areas/${w.areaIds[0]}/teams`);
    const g = gate();
    let mode: 'gate' | 'fail' | 'real' = 'gate';
    await page.route(isTeams, async (route) => {
      if (mode === 'gate') {
        await g.wait;
        return route.continue();
      }
      if (mode === 'fail') return route.abort();
      return route.continue();
    });
    await page.goto(`${tournamentUrl(w.id)}/areas/${w.areaIds[0]}`);
    await expect(page.getByRole('status').filter({ hasText: 'Loading…' })).toBeAttached();
    g.open();
    await expect(page.getByRole('heading', { name: w.areaNames[0], level: 1 })).toBeVisible();
    mode = 'fail';
    await page.goto(`${tournamentUrl(w.id)}/areas/${w.areaIds[0]}`);
    await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t load this page. Please try again shortly.' })).toBeVisible();
    await expect(page.getByRole('link', { name: `← ${w.name}` })).toBeVisible();
    mode = 'real';
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('heading', { name: w.areaNames[0], level: 1 })).toBeVisible();
  });

  test('A67: Show more on the area page (real two-page read, page size shrunk to 1 in the browser): the rest loads, a failed read keeps the rows, the last page says so', async ({ page }) => {
    let mode: 'real' | 'fail' = 'real';
    await page.route(
      (u) => apiPath(u, `/public/tournaments/${w.id}/areas/${w.areaIds[0]}/teams`),
      async (route) => {
        const url = new URL(route.request().url());
        if (route.request().method() === 'OPTIONS') return route.continue();
        if (!url.searchParams.has('cursor')) {
          url.searchParams.set('limit', '1');
          return route.continue({ url: url.toString() });
        }
        if (mode === 'fail') return route.abort();
        return route.continue();
      },
    );
    await page.goto(`${tournamentUrl(w.id)}/areas/${w.areaIds[0]}`);
    await expect(page.locator('.grassroots-card__name')).toHaveText([names.aardvark]);
    // While more remain, the count is the tournament page's approved count for the area.
    await expect(page.locator('.tn-count')).toHaveText('2 teams');
    await expect(page.getByText('That’s all the teams in this area.')).toHaveCount(0);
    mode = 'fail';
    await page.getByRole('button', { name: 'Show more' }).click();
    await expect(page.getByText('We couldn’t load more teams in this area.')).toBeVisible();
    await expect(page.locator('.grassroots-card__name')).toHaveText([names.aardvark]);
    mode = 'real';
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.locator('.grassroots-card__name')).toHaveText([names.aardvark, names.zebra]);
    await expect(page.getByText('That’s all the teams in this area.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Show more' })).toHaveCount(0);
    // The API paging itself: by team name, then team id; a cursor is only a position.
    const first = await pub(`/public/tournaments/${w.id}/areas/${w.areaIds[0]}/teams?limit=1`);
    expect(first.body.teams.map((x: { name: string }) => x.name)).toEqual([names.aardvark]);
    const next = await pub(`/public/tournaments/${w.id}/areas/${w.areaIds[0]}/teams?limit=1&cursor=${encodeURIComponent(first.body.nextCursor)}`);
    expect(next.body.teams.map((x: { name: string }) => x.name)).toEqual([names.zebra]);
    expect(next.body.nextCursor).toBeNull();
    expect(Object.keys(first.body.teams[0]).sort()).toEqual(['city', 'name', 'playersShown', 'teamId']);
    expect((await pub(`/public/tournaments/${w.id}/areas/${w.areaIds[0]}/teams?cursor=junk`)).status).toBe(400);
  });
});

// ===========================================================================
// The tab bar at narrow widths
// ===========================================================================
test('A68: the tab bar: five tabs fit at 390, scroll sideways inside the bar at 320 (the page does not), and the current tab is brought into view', async ({ page }) => {
  const t = await createTournament({ name: qn('Q2 Tabs'), open: true });
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(tournamentUrl(t.id));
  const nav = page.getByRole('navigation', { name: 'Tournament sections' });
  await expect(nav.getByRole('link')).toHaveCount(5);
  await expectNoSidewaysScroll(page);
  const fits = await nav.evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
  expect(fits, 'all five tabs fit a 390 phone').toBe(true);
  expect(await smallestTapHeight(page, '.tm-tab')).toBeGreaterThanOrEqual(44);
  expect(await smallestTapHeight(page, '.tn-back')).toBeGreaterThanOrEqual(44);
  expect(await smallestTapHeight(page, '.tn-area')).toBeGreaterThanOrEqual(44);

  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto(`${tournamentUrl(t.id)}/bracket`);
  const bracket = nav.getByRole('link', { name: 'Bracket' });
  await expect(bracket).toHaveAttribute('aria-current', 'page');
  await expectNoSidewaysScroll(page);
  const inView = await page.evaluate(() => {
    const bar = document.querySelector('nav[aria-label="Tournament sections"]') as HTMLElement;
    const tab = bar.querySelector('[aria-current="page"]') as HTMLElement;
    const b = bar.getBoundingClientRect();
    const r = tab.getBoundingClientRect();
    return { scrolls: bar.scrollWidth > bar.clientWidth, inside: r.left >= b.left - 1 && r.right <= b.right + 1 };
  });
  expect(inView.scrolls, 'five tabs are wider than a 320 phone, so the bar scrolls').toBe(true);
  expect(inView.inside, 'the current tab is fully in view').toBe(true);
});

test('A69: public pages at 1280 and 390: no sideways scroll and 44px targets (back link, area rows, search box, buttons)', async ({ page }) => {
  test.setTimeout(120_000);
  const t = await createTournament({ name: qn('Q2 Narrow Public With A Long Name That Has To Wrap On A Phone'), open: true, areas: Array.from({ length: 25 }, (_, i) => `A fairly long area name number ${i + 1} to wrap`), areaLabel: 'County' });
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/grassroots/tournaments');
    await expect(cardFor(page, t.name)).toBeVisible();
    await expectNoSidewaysScroll(page);
    if (width === 390) expect(await smallestTapHeight(page, '.tn-back')).toBeGreaterThanOrEqual(44);
    await page.goto(tournamentUrl(t.id));
    await expect(page.getByRole('heading', { name: t.name, level: 1 })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expect(page.locator('.tn-search').getByRole('searchbox')).toBeVisible();
    if (width === 390) {
      expect(await smallestTapHeight(page, '.tn-area')).toBeGreaterThanOrEqual(44);
      expect(await smallestTapHeight(page, '.tn-search input')).toBeGreaterThanOrEqual(44);
      expect(await smallestTapHeight(page, '.tm-tab')).toBeGreaterThanOrEqual(44);
      expect(await smallestTapHeight(page, '.tn-back')).toBeGreaterThanOrEqual(44);
    }
    await page.goto(`${tournamentUrl(t.id)}/areas/${t.areaIds[0]}`);
    await expect(page.getByRole('heading', { name: t.areaNames[0], level: 1 })).toBeVisible();
    await expectNoSidewaysScroll(page);
  }
  // Error and empty states at 390 keep their buttons 44px high.
  await page.setViewportSize({ width: 390, height: 800 });
  let failing = true;
  await page.route(
    (u) => isPublicList(u),
    (route) => (failing ? route.abort() : route.continue()),
  );
  await page.goto('/grassroots/tournaments');
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  expect(await smallestTapHeight(page, '.grassroots-btn--inline')).toBeGreaterThanOrEqual(44);
  await expectNoSidewaysScroll(page);
  failing = false;
});

// ===========================================================================
// Player names: what a signed-out visitor and a signed-in account see
// ===========================================================================
test.describe('player names', () => {
  test.describe.configure({ mode: 'serial' });
  let t: TournamentWorld;
  let teamId: string;
  let teamName: string;
  let adult: Awaited<ReturnType<typeof clearedPlayer>>;
  let minor: Awaited<ReturnType<typeof clearedPlayer>>;
  let waiting: Awaited<ReturnType<typeof playerOnEntry>>;
  let viewer: Verified;

  test.beforeAll(async () => {
    test.setTimeout(300_000);
    t = await createTournament({ name: qn('Q2 Names'), open: true });
    const te = await teamInTournament(t);
    teamId = te.team.id;
    teamName = te.team.name;
    const rev = await reviewer();
    adult = await clearedPlayer(te, { age: 25, label: 'adult', reviewer: rev });
    minor = await clearedPlayer(te, { age: 15, label: 'minor', reviewer: rev });
    // On the entry but not cleared: no consent and no proof yet.
    waiting = await playerOnEntry(te, { age: 22, label: 'wait' });
    viewer = await verifiedAccount('viewer', 30);
  });

  const area = () => `${tournamentUrl(t.id)}/areas/${t.areaIds[0]}`;
  const squadPath = () => `/public/tournaments/${t.id}/teams/${teamId}/players`;

  test('A70: names off (the default): nobody gets a name, the area page draws no squad control, whoever is signed in', async ({ page }) => {
    const signedOut = await pub(squadPath());
    expect(signedOut.status).toBe(200);
    expect(signedOut.body).toEqual({ players: [] });
    const signedIn = await pub(squadPath(), viewer.token);
    expect(signedIn.status).toBe(200);
    expect(signedIn.body).toEqual({ players: [] });
    const teams = await pub(`/public/tournaments/${t.id}/areas/${t.areaIds[0]}/teams`);
    expect(teams.body.teams).toEqual([expect.objectContaining({ teamId, name: teamName, playersShown: false })]);
    await webSignIn(page, viewer);
    await page.goto(area());
    await expect(page.locator('.grassroots-card__name')).toHaveText([teamName]);
    await expect(page.getByRole('button', { name: /squad/i })).toHaveCount(0);
    await expect(page.getByText(adult.account.username)).toHaveCount(0);
  });

  test('A71: names on: the API gives a signed-out visitor an empty list (200) and a signed-in account the usernames of cleared players only, sorted; cache headers differ', async () => {
    expect((await setPlayerNames(t.id, true)).status).toBe(200);
    const out = await pub(squadPath());
    expect(out.status).toBe(200);
    expect(out.body).toEqual({ players: [] });
    expect(out.headers.get('cache-control')).toBe('public, max-age=300');
    expect(out.headers.get('vary') ?? '').toMatch(/authorization/i);
    const inn = await pub(squadPath(), viewer.token);
    expect(inn.status).toBe(200);
    const want = [adult.account.username, minor.account.username].sort((a, b) => a.localeCompare(b));
    expect(inn.body.players.map((p: { publicName: string }) => p.publicName)).toEqual(want);
    // Nothing but the username: no id, no age, no name, no email.
    expect(inn.body.players.every((p: object) => Object.keys(p).join() === 'publicName')).toBe(true);
    expect(JSON.stringify(inn.body)).not.toContain(waiting.account.username);
    expect(inn.headers.get('cache-control')).toMatch(/no-store/);
    const teams = await pub(`/public/tournaments/${t.id}/areas/${t.areaIds[0]}/teams`);
    expect(teams.body.teams[0].playersShown).toBe(true);
    // A team that is not in this tournament, and a hidden tournament, give the same empty list.
    const other = await createTournament({ open: true });
    expect((await pub(`/public/tournaments/${other.id}/teams/${teamId}/players`, viewer.token)).body).toEqual({ players: [] });
    expect((await pub(`/public/tournaments/00000000-0000-4000-8000-000000000000/teams/${teamId}/players`, viewer.token)).body).toEqual({ players: [] });
    // The cleared player's own sign-in also reads names (any signed-in account may).
    const self = await pub(squadPath(), adult.account.accessToken);
    expect(self.body.players).toHaveLength(2);
  });

  test('A72: names on, signed out in the browser: the area page offers "Show squad" but it shows "No players to show", and no username is anywhere on the page', async ({ page }) => {
    await page.goto(area());
    const toggle = page.getByRole('button', { name: 'Show squad' });
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    await expect(page.getByRole('button', { name: 'Hide squad' })).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByText('No players to show')).toBeVisible();
    await expect(page.locator('.tp-squad__list')).toHaveCount(0);
    const body = await page.locator('body').innerText();
    for (const u of [adult.account.username, minor.account.username, waiting.account.username]) expect(body).not.toContain(u);
    await page.getByRole('button', { name: 'Hide squad' }).click();
    await expect(page.locator('.tp-squad')).toHaveCount(0);
  });

  test('A74: names on at 390: the squad button is 44px high and the page does not scroll sideways', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(area());
    await expect(page.getByRole('button', { name: 'Show squad' })).toBeVisible();
    expect(await smallestTapHeight(page, '.tp-squad-toggle')).toBeGreaterThanOrEqual(44);
    await page.getByRole('button', { name: 'Show squad' }).click();
    await expect(page.locator('.tp-squad')).toBeVisible();
    await expectNoSidewaysScroll(page);
  });

  test('A75: switching names off again takes the squad control and the usernames away at once (signed in too)', async ({ browser }) => {
    expect((await setPlayerNames(t.id, false)).status).toBe(200);
    const inn = await pub(squadPath(), viewer.token);
    expect(inn.body).toEqual({ players: [] });
    const ctx = await browser.newContext({ baseURL: URLS.web });
    const page = await ctx.newPage();
    await page.goto(area());
    await expect(page.locator('.grassroots-card__name')).toHaveText([teamName]);
    await expect(page.getByRole('button', { name: /squad/i })).toHaveCount(0);
    await ctx.close();
  });

  test('A76: a cancelled tournament names nobody, even if its switch was on', async () => {
    const c = await createTournament({ open: true });
    const te = await teamInTournament(c);
    const p = await clearedPlayer(te, { age: 25, label: 'canc' });
    await setPlayerNames(c.id, true);
    const before = await pub(`/public/tournaments/${c.id}/teams/${te.team.id}/players`, viewer.token);
    expect(before.body.players.map((x: { publicName: string }) => x.publicName)).toEqual([p.account.username]);
    await tournamentAction(c.id, 'cancel');
    const after = await pub(`/public/tournaments/${c.id}/teams/${te.team.id}/players`, viewer.token);
    expect(after.body).toEqual({ players: [] });
    expect((await pub(`/public/tournaments/${c.id}`)).status).toBe(404);
  });

  test('A73: names on, signed in in the browser: "Show squad" lists the cleared players’ usernames and not the one still waiting', async ({ page }) => {
    // Names are switched on again here: A75 switched them off, and this test is last so that its failure skips nothing.
    expect((await setPlayerNames(t.id, true)).status).toBe(200);
    await webSignIn(page, viewer);
    await page.goto(area());
    await page.getByRole('button', { name: 'Show squad' }).click();
    const want = [adult.account.username, minor.account.username].sort((a, b) => a.localeCompare(b));
    await expect(page.locator('.tp-squad__list li')).toHaveText(want);
    await expect(page.getByText(waiting.account.username)).toHaveCount(0);
    await expect(page.locator('.tp-squad__label')).toHaveText('Squad');
  });
});

// ===========================================================================
// The age band: who may be added, and the "born on or after" date a player reads
// ===========================================================================
test.describe('age band', () => {
  test.describe.configure({ mode: 'serial' });
  const worlds: Record<string, TournamentWorld> = {};
  const entries: Record<string, string> = {};
  let mgr: Verified;
  let team: { id: string; name: string };
  let adult: Verified;
  let minor15: Verified;
  let edge: Verified;
  let edgeNo: Verified;

  test.beforeAll(async () => {
    test.setTimeout(300_000);
    mgr = await makeManager('band');
    team = await makeTeam(mgr, qn('Q2 Band FC'));
    const specs: Array<[string, number, number]> = [
      ['limit17', 17, 30],
      ['limit30far', 30, 200],
      ['limit17far', 17, 250],
      ['limit25', 25, 30],
      ['limit24', 24, 30],
      ['limit12', 12, 30],
    ];
    for (const [key, maxAgeYears, startInDays] of specs) {
      worlds[key] = await createTournament({ name: qn(`Q2 Band ${key}`), open: true, maxAgeYears, startInDays });
      entries[key] = await entry(mgr, team, worlds[key]);
    }
    adult = await verifiedAccount('adult', 25);
    await rosterJoin(mgr, team.id, adult);
    minor15 = await verifiedAccount('minor', 15);
    await rosterJoin(mgr, team.id, minor15);
    edge = await verifiedAccount('edge', 17);
    await rosterJoin(mgr, team.id, edge);
    edgeNo = await verifiedAccount('edgeno', 17);
    await rosterJoin(mgr, team.id, edgeNo);
  });

  const add = (key: string, who: Verified) => addPlayer(mgr, team.id, entries[key], who.userId, who.guardianEmail ? '+234 803 555 0199' : undefined);
  const registrations = (key: string, who: Verified): Promise<number> => db().tournamentPlayer.count({ where: { tournamentId: worlds[key].id, userId: who.userId } });
  const myBand = async (who: Verified, key: string): Promise<string | null> => {
    const res = await api('GET', '/users/me/tournament-players', { token: who.token });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const items = (res.body.items ?? res.body) as Array<{ tournamentName: string; bornOnOrAfter: string | null }>;
    return items.find((i) => i.tournamentName === worlds[key].name)?.bornOnOrAfter ?? null;
  };

  test('A77: a 25 year old is refused by a limit of 17 ("You can’t add this player.", nothing stored), a 15 year old is accepted', async () => {
    const refused = await add('limit17', adult);
    expect(refused.status, JSON.stringify(refused.body)).toBe(403);
    expect(refused.body.message).toBe('You can’t add this player.');
    expect(await registrations('limit17', adult)).toBe(0);
    const ok = await add('limit17', minor15);
    expect(ok.status, JSON.stringify(ok.body)).toBe(201);
    expect(await registrations('limit17', minor15)).toBe(1);
    // The refusal never says why: the same words for a person who is not on the roster at all.
    const stranger = await verifiedAccount('stranger', 25);
    const nobody = await add('limit17', stranger);
    expect(nobody.status).toBe(403);
    expect(nobody.body.message).toBe(refused.body.message);
  });

  test('A78: the limit is the tournament’s own: the same 25 year old is refused at 24 and accepted at 25 and at 30; a 15 year old is refused at 12', async () => {
    const at24 = await add('limit24', adult);
    expect(at24.status).toBe(403);
    expect(at24.body.message).toBe('You can’t add this player.');
    expect(await registrations('limit24', adult)).toBe(0);
    const at25 = await add('limit25', adult);
    expect(at25.status, JSON.stringify(at25.body)).toBe(201);
    const at30 = await add('limit30far', adult);
    expect(at30.status, JSON.stringify(at30.body)).toBe(201);
    const young = await add('limit12', minor15);
    expect(young.status).toBe(403);
    expect(await registrations('limit12', minor15)).toBe(0);
  });

  test('A79: the band is counted on the START date: a 17 and a half year old fits a limit of 17 for a start in 30 days, and is refused for a start in 250 days', async () => {
    const soon = await add('limit17', edge);
    expect(soon.status, JSON.stringify(soon.body)).toBe(201);
    const late = await add('limit17far', edgeNo);
    expect(late.status, JSON.stringify(late.body)).toBe(403);
    expect(late.body.message).toBe('You can’t add this player.');
    expect(await registrations('limit17far', edgeNo)).toBe(0);
  });

  test('A80: "born on or after" for two different limits and start dates: the API date matches the rule, and a person born on it is exactly the limit on the start day', async () => {
    const cases: Array<[Verified, string]> = [[minor15, 'limit17'], [edge, 'limit17'], [adult, 'limit25'], [adult, 'limit30far']];
    for (const [who, key] of cases) {
      const w = worlds[key];
      const start = w.detail.startDate as string;
      const expected = bornOnOrAfter(start, w.detail.maxAgeYears);
      expect(await myBand(who, key), key).toBe(expected);
      if (!nearLeapDay(start)) {
        expect(ageOn(expected, start), `${key}: born on ${expected}`).toBe(w.detail.maxAgeYears);
        expect(ageOn(shiftDay(expected, -1), start), `${key}: born the day before`).toBe(w.detail.maxAgeYears + 1);
      }
    }
    // The two limits give two different dates for the same adult.
    expect(await myBand(adult, 'limit25')).not.toBe(await myBand(adult, 'limit30far'));
  });

  test('A81: My tournaments shows that date as a day, per card, for a player with two tournaments; a minor sees the same sentence', async ({ page }) => {
    await webSignIn(page, adult);
    await page.goto('/grassroots/my-tournaments');
    await expect(page.getByRole('heading', { name: 'My tournaments', level: 1 })).toBeVisible();
    for (const key of ['limit25', 'limit30far']) {
      const w = worlds[key];
      const card = page.locator('li.tp-card').filter({ hasText: w.name });
      await expect(card).toBeVisible();
      await expect(card.locator('.tp-born')).toHaveText(`You can play in this tournament if you were born on or after ${fmtDay(bornOnOrAfter(w.detail.startDate, w.detail.maxAgeYears))}`);
      await expect(card).toContainText(team.name);
    }
    await expect(page.locator('li.tp-card').filter({ hasText: worlds.limit24.name })).toHaveCount(0);
    await expect(page.locator('li.tp-card').filter({ hasText: worlds.limit17.name })).toHaveCount(0);
    await expectNoSidewaysScroll(page);
    // A minor (with a confirmed guardian) reads the same kind of line for their own tournament.
    await page.context().clearCookies();
    await webSignIn(page, minor15);
    await page.goto('/grassroots/my-tournaments');
    const card = page.locator('li.tp-card').filter({ hasText: worlds.limit17.name });
    await expect(card.locator('.tp-born')).toHaveText(`You can play in this tournament if you were born on or after ${fmtDay(bornOnOrAfter(worlds.limit17.detail.startDate, 17))}`);
    await page.setViewportSize({ width: 390, height: 800 });
    await expectNoSidewaysScroll(page);
    await expect(card.locator('.tp-born')).toBeVisible();
  });

  test('A82: the player-facing date never shows a date of birth or an age; the public tournament read carries only the limit as a number', async () => {
    const res = await api('GET', '/users/me/tournament-players', { token: adult.token });
    const text = JSON.stringify(res.body);
    expect(text).not.toMatch(/dateOfBirth|"age"|dob/i);
    const pubDetail = await pub(`/public/tournaments/${worlds.limit25.id}`);
    expect(pubDetail.body.maxAgeYears).toBe(25);
    expect(JSON.stringify(pubDetail.body)).not.toMatch(/dateOfBirth|bornOnOrAfter/i);
  });
});
