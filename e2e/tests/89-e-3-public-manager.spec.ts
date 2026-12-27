import { test, expect, type Browser, type Page } from '@playwright/test';
import { adminPage } from '../support/admin-ui';
import { api, db, verifiedAccount } from '../support/helpers';
import {
  admin,
  clearedPlayer,
  createTournament,
  dayFromNow,
  expectNoSidewaysScroll,
  logCount,
  matchAction,
  qn,
  scheduledMatch,
  setPlayerNames,
  smallestTapHeight,
  staff,
  superToken,
  teamInTournament,
  webSignIn,
  type StageInput,
  type TeamEntry,
  type TournamentWorld,
} from '../support/q2-tournaments';
import { URLS } from '../support/stack';

// Q2, writer E, file 3: the PUBLIC match pages (Fixtures, Results, Tables, Bracket, one match; signed out and signed in) and the
// MANAGER side under "My entries" on /grassroots (Fixtures, Team sheet, Report a problem with a result). Public reads are cached for
// five minutes by the API (Cache-Control: public, max-age=300), so every re-check below opens a FRESH browser context.
// Public tournament reads are limited to 60 per minute per IP: each test keeps to about 25 public reads. Helpers are local.

interface W {
  t: TournamentWorld;
  teams: TeamEntry[];
}
async function world(opts: { counts: number[]; stages?: StageInput[] }): Promise<W> {
  const t = await createTournament({ open: true, areas: opts.counts.map(() => qn('Area')), stages: opts.stages });
  const teams: TeamEntry[] = [];
  for (let areaIndex = 0; areaIndex < opts.counts.length; areaIndex += 1) {
    for (let i = 0; i < opts.counts[areaIndex]; i += 1) teams.push(await teamInTournament(t, { areaIndex }));
  }
  return { t, teams };
}
const RR: StageInput = { name: 'League', scope: 'per_area', format: 'round_robin' };
const CUP: StageInput = { name: 'Cup', scope: 'per_area', format: 'knockout' };
const sa = async (method: string, route: string, body?: unknown) => admin(await superToken(), method, route, body);
const played = (h: number, a: number, extra: Record<string, unknown> = {}) => ({ resultType: 'played', homeScore: h, awayScore: a, ...extra });
const at = (days: number, hhmmZ: string) => `${dayFromNow(days)}T${hhmmZ}:00.000Z`;
/** A published match with a fixed time (09:00Z is 10:00 in Lagos). */
const fixed = (w: W, home: number, away: number, opts: { days?: number; publish?: boolean; mustHaveWinner?: boolean; hhmm?: string } = {}) =>
  scheduledMatch(w.t, w.teams[home].entryId, w.teams[away].entryId, { scheduledAt: at(opts.days ?? 40, opts.hhmm ?? '09:00'), publish: opts.publish, mustHaveWinner: opts.mustHaveWinner });
const result = async (w: W, m: { id: string }, body: Record<string, unknown>, confirm = false) => {
  const token = await superToken();
  const r = await matchAction(token, w.t.id, m.id, 'result', body);
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  if (confirm) expect((await matchAction(token, w.t.id, m.id, 'confirm')).status).toBe(200);
};
/** A fresh signed-out browser context on the web app: no cache from an earlier look. */
async function visitor(browser: Browser, width = 1280, height = 900): Promise<Page> {
  const ctx = await browser.newContext({ baseURL: URLS.web, viewport: { width, height } });
  return ctx.newPage();
}
const base = (t: TournamentWorld) => `/grassroots/tournaments/${t.id}`;
const rowsOf = (page: Page) => page.locator('a.tm-row');
const loadingText = (page: Page, text: string) => page.getByText(text).or(page.getByLabel(text)).first();

type Played = [home: number, away: number, homeGoals: number, awayGoals: number];
function leagueTable(n: number, results: Played[]) {
  const rows = Array.from({ length: n }, (_, i) => ({ i, P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, Pts: 0 }));
  for (const [h, a, hg, ag] of results) {
    rows[h].P += 1; rows[a].P += 1;
    rows[h].GF += hg; rows[h].GA += ag; rows[a].GF += ag; rows[a].GA += hg;
    if (hg > ag) { rows[h].W += 1; rows[a].L += 1; rows[h].Pts += 3; }
    else if (hg < ag) { rows[a].W += 1; rows[h].L += 1; rows[a].Pts += 3; }
    else { rows[h].D += 1; rows[a].D += 1; rows[h].Pts += 1; rows[a].Pts += 1; }
  }
  return rows.sort((x, y) => y.Pts - x.Pts || y.GF - y.GA - (x.GF - x.GA) || y.GF - x.GF || x.i - y.i);
}

// ===================================================================================================================================
// PUBLIC PAGES
// ===================================================================================================================================
test.describe('E: public match pages', () => {
  test('E50: Fixtures and Results: published matches only, public words only, times in the tournament zone, empty / loading / error / not found, and "Show more"', async ({ browser }) => {
    test.setTimeout(420_000);
    const w = await world({ counts: [4], stages: [RR] });
    const [t0, t1, t2, t3] = w.teams;
    const m1 = await fixed(w, 0, 1); // scheduled
    const m2 = await fixed(w, 0, 2); // postponed
    const m3 = await fixed(w, 0, 3); // cancelled
    const m4 = await fixed(w, 1, 2); // result in, not confirmed
    const m5 = await fixed(w, 1, 3); // confirmed
    const hidden = await fixed(w, 2, 3, { publish: false });
    const token = await superToken();
    expect((await matchAction(token, w.t.id, m2.id, 'postpone')).status).toBe(200);
    expect((await matchAction(token, w.t.id, m3.id, 'cancel', { note: 'rain' })).status).toBe(200);
    await result(w, m4, played(2, 1));
    await result(w, m5, played(0, 0), true);

    // empty first (a tournament with nothing published)
    const lonely = await world({ counts: [2], stages: [RR] });
    const empty = await visitor(browser);
    await empty.goto(`${base(lonely.t)}/fixtures`);
    await expect(empty.getByRole('heading', { name: 'No fixtures yet' })).toBeVisible();
    await expect(empty.getByText('Fixtures appear here once the organisers have published them.')).toBeVisible();
    await empty.goto(`${base(lonely.t)}/results`);
    await expect(empty.getByRole('heading', { name: 'No results yet' })).toBeVisible();
    await expect(empty.getByText('Results appear here once matches have been played and the organisers have published them.')).toBeVisible();
    await empty.context().close();

    const page = await visitor(browser);
    await page.goto(`${base(w.t)}/fixtures`);
    await expect(page.getByRole('heading', { level: 1, name: w.t.name })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Fixtures' })).toBeVisible();
    await expect(page.getByText('All times are Africa/Lagos time')).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Tournament sections' }).getByRole('link')).toHaveText(['Overview', 'Fixtures', 'Results', 'Tables', 'Bracket']);
    await expect(rowsOf(page), 'the unpublished match is not listed').toHaveCount(5);
    const label = (a: TeamEntry, b: TeamEntry, word: string) => `${a.team.name} v ${b.team.name}, ${word}`;
    await expect(page.getByRole('link', { name: label(t0, t1, 'scheduled') })).toBeVisible();
    await expect(page.getByRole('link', { name: label(t0, t2, 'postponed') })).toBeVisible();
    await expect(page.getByRole('link', { name: label(t0, t3, 'cancelled') })).toBeVisible();
    await expect(page.getByRole('link', { name: label(t1, t2, 'result in') })).toBeVisible();
    await expect(page.getByRole('link', { name: label(t1, t3, 'result in') }), 'a confirmed result reads "result in" too').toBeVisible();
    await expect(page.getByRole('link', { name: `${t2.team.name} v ${t3.team.name}` })).toHaveCount(0);
    const body = await page.locator('.grassroots-page').innerText();
    expect(body, 'the words disputed and confirmed never leave staff').not.toMatch(/disputed|confirmed/i);
    const scheduledRow = page.getByRole('link', { name: label(t0, t1, 'scheduled') });
    await expect(scheduledRow).toContainText('· 10:00');
    await expect(scheduledRow).toContainText('Q2 Ground');
    await expect(scheduledRow.locator('.tm-chip')).toHaveText('Scheduled');
    await expect(page.getByRole('link', { name: label(t1, t2, 'result in') }).locator('.tm-team__score')).toHaveText(['2', '1']);
    await expect(page.getByRole('link', { name: label(t0, t3, 'cancelled') }).locator('.tm-chip')).toHaveText('Cancelled');
    await expect(page.getByRole('link', { name: label(t0, t2, 'postponed') }).locator('.tm-chip')).toHaveText('Postponed');
    await expect(page.locator('.tm-day__heading')).toHaveCount(1);
    await scheduledRow.click();
    await expect(page).toHaveURL(new RegExp(`${base(w.t)}/matches/${m1.id}$`));
    await expect(page.getByRole('heading', { level: 1 })).toContainText(`${t0.team.name}`);

    await page.goto(`${base(w.t)}/results`);
    await expect(page.getByRole('heading', { level: 2, name: 'Results' })).toBeVisible();
    await expect(rowsOf(page), 'results are the matches with a result').toHaveCount(2);
    await expect(page.getByRole('link', { name: label(t1, t3, 'result in') }).locator('.tm-team__score')).toHaveText(['0', '0']);
    await page.context().close();

    // the match that is not published has no page
    const out = await visitor(browser);
    await out.goto(`${base(w.t)}/matches/${hidden.id}`);
    await expect(out.getByText('Match not found')).toBeVisible();
    await expect(out.getByText('This match may not be published yet, or the link may be wrong.')).toBeVisible();
    await out.goto(`/grassroots/tournaments/not-a-tournament/fixtures`);
    await expect(out.getByText('Tournament not found')).toBeVisible();
    await expect(out.getByText('This tournament may not be open to the public, or the link may be wrong.')).toBeVisible();
    const draft = await createTournament({});
    await out.goto(`${base(draft)}/fixtures`);
    await expect(out.getByText('Tournament not found'), 'a draft tournament is not public').toBeVisible();
    await out.context().close();

    // loading, then an error with Try again (the first read of the matches is dropped)
    const slow = await visitor(browser);
    await slow.route(new RegExp(`/public/tournaments/${w.t.id}/matches\\?`), async (route) => {
      await new Promise((r) => setTimeout(r, 2500));
      await route.continue();
    });
    await slow.goto(`${base(w.t)}/fixtures`);
    await expect(loadingText(slow, 'Loading the fixtures…')).toBeVisible();
    await expect(rowsOf(slow).first()).toBeVisible();
    await slow.context().close();
    const broken = await visitor(browser);
    let failing = true;
    await broken.route(new RegExp(`/public/tournaments/${w.t.id}/matches\\?`), async (route) => {
      if (failing) await route.abort('failed');
      else await route.continue();
    });
    await broken.goto(`${base(w.t)}/fixtures`);
    await expect(broken.getByRole('alert').filter({ hasText: 'Couldn\'t reach the Soccernity server.' })).toBeVisible();
    await expect(broken.getByRole('heading', { name: 'No fixtures yet' }), 'an error is not an empty list').toHaveCount(0);
    failing = false;
    await broken.getByRole('button', { name: 'Try again' }).click();
    await expect(rowsOf(broken)).toHaveCount(5);
    await broken.context().close();

    // "Show more": the page asks for 50; ask for 2 so five matches take three reads
    const paged = await visitor(browser);
    await paged.route(new RegExp(`/public/tournaments/${w.t.id}/matches\\?`), async (route) => {
      await route.continue({ url: route.request().url().replace(/limit=\d+/, 'limit=2') });
    });
    await paged.goto(`${base(w.t)}/fixtures`);
    await expect(rowsOf(paged)).toHaveCount(2);
    await paged.getByRole('button', { name: 'Show more' }).click();
    await expect(rowsOf(paged)).toHaveCount(4);
    await paged.getByRole('button', { name: 'Show more' }).click();
    await expect(rowsOf(paged)).toHaveCount(5);
    await expect(paged.getByText('That’s every match.')).toBeVisible();
    await paged.context().close();

    // the API says the same, with the public words and the cache header
    const list = await api('GET', `/public/tournaments/${w.t.id}/matches?limit=50`);
    expect(list.status).toBe(200);
    expect((list.body.items as any[]).map((i) => i.status).sort()).toEqual(['cancelled', 'finished', 'finished', 'postponed', 'scheduled']);
    expect(list.body.timezone).toBe('Africa/Lagos');
    const one = await fetch(`${URLS.api}/public/tournaments/${w.t.id}/matches/${m1.id}`);
    expect(one.headers.get('cache-control')).toBe('public, max-age=300');
    expect((await fetch(`${URLS.api}/public/tournaments/${w.t.id}/matches/${hidden.id}`)).status).toBe(404);
  });

  test('E51: the Area and Stage filters of Fixtures, a stage whose matches are in the past, and the "Not played" word in a finished tournament', async ({ browser }) => {
    test.setTimeout(420_000);
    const w = await world({ counts: [2, 2], stages: [RR, { name: 'Extra', scope: 'per_area', format: 'round_robin' }] });
    const a = await scheduledMatch(w.t, w.teams[0].entryId, w.teams[1].entryId, { areaIndex: 0, stageIndex: 0, scheduledAt: at(40, '09:00') });
    const b = await scheduledMatch(w.t, w.teams[2].entryId, w.teams[3].entryId, { areaIndex: 1, stageIndex: 0, scheduledAt: at(41, '09:00') });
    const c = await scheduledMatch(w.t, w.teams[0].entryId, w.teams[1].entryId, { areaIndex: 0, stageIndex: 1, scheduledAt: at(42, '09:00') });
    const page = await visitor(browser);
    await page.goto(`${base(w.t)}/fixtures`);
    await expect(rowsOf(page)).toHaveCount(3);
    await expect(page.locator('.tm-day__heading')).toHaveCount(3);
    const stage = page.locator('label.tm-field', { hasText: 'Stage' }).locator('select');
    const area = page.locator('label.tm-field', { hasText: 'Area' }).locator('select');
    await expect(stage.locator('option')).toHaveText(['All stages', 'League', 'Extra']);
    await expect(area.locator('option')).toHaveText(['All', ...w.t.areaNames]);
    await area.selectOption({ label: w.t.areaNames[1] });
    await expect(rowsOf(page)).toHaveCount(1);
    await expect(rowsOf(page).first()).toContainText(w.teams[2].team.name);
    await area.selectOption({ label: 'All' });
    await stage.selectOption({ label: 'Extra' });
    await expect(rowsOf(page)).toHaveCount(1);
    await stage.selectOption({ label: 'All stages' });
    await expect(rowsOf(page)).toHaveCount(3);
    await page.context().close();

    // a finished tournament: a match that was never played reads "Not played"
    const token = await superToken();
    expect((await matchAction(token, w.t.id, b.id, 'cancel')).status).toBe(200);
    await result(w, a, played(1, 0), true);
    expect((await sa('POST', `/tournaments/${w.t.id}/start`, {})).status).toBe(200);
    const fin = await sa('POST', `/tournaments/${w.t.id}/finish`, { acknowledgeOpenMatches: true });
    expect(fin.status, JSON.stringify(fin.body)).toBe(200);
    const after = await visitor(browser);
    await after.goto(`${base(w.t)}/fixtures`);
    await expect(rowsOf(after)).toHaveCount(3);
    await expect(rowsOf(after).filter({ hasText: w.teams[0].team.name }).filter({ has: after.locator('.tm-chip', { hasText: 'Not played' }) }), 'a match that was never played reads "Not played" once the tournament is finished').toHaveCount(1);
    await expect(after.getByRole('link', { name: /, not played$/ })).toHaveCount(1);
    await after.context().close();
  });

  test('E52: one match page: scheduled, result, penalties, walkover, postponed; the time and place in the tournament zone; the back link', async ({ browser }) => {
    test.setTimeout(420_000);
    const w = await world({ counts: [4], stages: [RR] });
    const [t0, t1, t2, t3] = w.teams;
    const sched = await fixed(w, 0, 1);
    const ko = await fixed(w, 0, 2, { mustHaveWinner: true });
    const wo = await fixed(w, 1, 3);
    const postponed = await fixed(w, 2, 3);
    await result(w, ko, played(1, 1, { homePenalties: 4, awayPenalties: 3 }), true);
    await result(w, wo, { resultType: 'walkover', walkoverWinnerEntryId: t3.entryId });
    expect((await matchAction(await superToken(), w.t.id, postponed.id, 'postpone')).status).toBe(200);
    const page = await visitor(browser);

    await page.goto(`${base(w.t)}/matches/${sched.id}`);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(t0.team.name);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(t1.team.name);
    await expect(page.getByRole('heading', { level: 1 }).getByLabel('Score'), 'no score before a result').toHaveCount(0);
    await expect(page.getByText(/10:00 Africa\/Lagos time · Q2 Ground/)).toBeVisible();
    await expect(page.getByText('Scheduled', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: '← Fixtures and results' })).toHaveAttribute('href', `${base(w.t)}/fixtures`);

    await page.goto(`${base(w.t)}/matches/${ko.id}`);
    await expect(page.getByLabel('Score')).toHaveText('1 – 1');
    await expect(page.getByText('Penalties 4–3')).toBeVisible();
    await expect(page.getByText('Result in', { exact: true })).toBeVisible();
    await page.goto(`${base(w.t)}/matches/${wo.id}`);
    await expect(page.getByText(`Walkover: ${t3.team.name} awarded the win`)).toBeVisible();
    await page.goto(`${base(w.t)}/matches/${postponed.id}`);
    await expect(page.getByText('Postponed', { exact: true })).toBeVisible();
    await expect(page.locator('.grassroots-page')).not.toContainText(/disputed|confirmed/i);
    void t2;
    await page.context().close();
  });

  test('E53: scorers and team sheets: shown only when the tournament shows player names, the match has a result and the visitor is signed in; usernames of cleared players only', async ({ browser }) => {
    test.setTimeout(480_000);
    const w = await world({ counts: [2], stages: [RR] });
    const [a, b] = w.teams;
    const pa = await clearedPlayer(a, { label: 'pubA' });
    const pb = await clearedPlayer(b, { label: 'pubB' });
    const m = await fixed(w, 0, 1);
    const token = await superToken();
    expect((await sa('PUT', `/tournaments/${w.t.id}/matches/${m.id}/team-sheet/${a.entryId}`, { players: [{ tournamentPlayerId: pa.id, shirtNumber: 9 }] })).status).toBe(200);
    expect((await sa('PUT', `/tournaments/${w.t.id}/matches/${m.id}/team-sheet/${b.entryId}`, { players: [{ tournamentPlayerId: pb.id, shirtNumber: 7 }] })).status).toBe(200);
    await result(w, m, played(2, 0, { goals: [{ entryId: a.entryId, tournamentPlayerId: pa.id, minute: 12 }, { entryId: a.entryId, tournamentPlayerId: pb.id, ownGoal: true, minute: 80 }] }));
    const viewer = await verifiedAccount('viewer', 30);
    const url = `${URLS.api}/public/tournaments/${w.t.id}/matches/${m.id}`;
    const signedIn = { headers: { authorization: `Bearer ${viewer.token}` } };
    const text = async (init?: RequestInit) => JSON.stringify(await (await fetch(url, init)).json());

    // names are off by default: nothing about people, signed in or not
    expect(await text(), 'names off, signed out').not.toContain(pa.account.username);
    expect(await text(signedIn), 'names off, signed in').not.toContain(pa.account.username);
    expect((await setPlayerNames(w.t.id, true)).status ?? 200).toBeLessThan(300);
    expect(await text(), 'names on, signed out: still nothing').not.toContain(pa.account.username);
    const withNames = await text(signedIn);
    expect(withNames, 'names on, signed in').toContain(pa.account.username);
    expect(withNames).toContain(pb.account.username);
    expect(withNames, 'no shirt number and no id of a person on the public read').not.toMatch(/shirt/i);

    const anon = await visitor(browser);
    await anon.goto(`${base(w.t)}/matches/${m.id}`);
    await expect(anon.getByLabel('Score')).toHaveText('2 – 0');
    await expect(anon.getByRole('heading', { name: 'Scorers' })).toHaveCount(0);
    await expect(anon.getByRole('heading', { name: 'Team sheets' })).toHaveCount(0);
    await expect(anon.getByText('Players are shown by username only.')).toHaveCount(0);
    await anon.context().close();

    // switch the names off again: gone at once for a fresh visitor
    expect((await setPlayerNames(w.t.id, false)).status ?? 200).toBeLessThan(300);
    expect(await text(signedIn)).not.toContain(pa.account.username);
    void token;
    // Last, because a signed-in browser does not get the names today (the page reads the match without the sign-in): a failure here
    // must not hide the checks above.
    expect((await setPlayerNames(w.t.id, true)).status ?? 200).toBeLessThan(300);
    const ctx = await browser.newContext({ baseURL: URLS.web });
    const page = await ctx.newPage();
    await webSignIn(page, viewer);
    await page.goto(`${base(w.t)}/matches/${m.id}`);
    const scorers = page.getByRole('region', { name: 'Scorers' }).or(page.locator('section', { has: page.getByRole('heading', { name: 'Scorers' }) })).first();
    await expect(scorers).toContainText(`12′`);
    await expect(scorers).toContainText(pa.account.username);
    await expect(scorers).toContainText(`${pb.account.username} (own goal)`);
    const sheets = page.locator('section', { has: page.getByRole('heading', { name: 'Team sheets' }) });
    await expect(sheets.getByRole('heading', { name: a.team.name })).toBeVisible();
    await expect(sheets).toContainText(pa.account.username);
    await expect(sheets).toContainText(pb.account.username);
    await expect(sheets).toContainText('Players are shown by username only.');
    await ctx.close();

  });
});

// ===================================================================================================================================
// TABLES AND BRACKET (PUBLIC)
// ===================================================================================================================================
test.describe('E: public tables and bracket', () => {
  test('E54: Tables: the table the rules give from the PUBLISHED matches only; ties are marked; empty state; a knockout-only tournament sends you to the Bracket tab', async ({ browser }) => {
    test.setTimeout(480_000);
    const w = await world({ counts: [4], stages: [RR] });
    const plan: Record<string, [number, number]> = { '0-1': [2, 1], '0-2': [3, 0], '0-3': [1, 0], '1-2': [1, 1], '1-3': [4, 0] };
    const results: Played[] = [];
    for (const [key, [lo, hi]] of Object.entries(plan)) {
      const [x, y] = key.split('-').map(Number);
      const m = await fixed(w, x, y);
      await result(w, m, played(lo, hi), true);
      results.push([x, y, lo, hi]);
    }
    // a confirmed result of a match that is NOT published does not count in the public table
    const quiet = await fixed(w, 2, 3, { publish: false });
    await result(w, quiet, played(9, 0), true);

    const expected = leagueTable(4, results);
    const page = await visitor(browser);
    await page.goto(`${base(w.t)}/tables`);
    const table = page.getByRole('table');
    await expect(table.getByRole('columnheader')).toHaveText(['#', 'Team', 'P', 'W', 'D', 'L', 'GF', 'GA', 'GD', 'Pts', 'Form']);
    await expect(table.locator('tbody tr')).toHaveCount(4);
    for (let k = 0; k < 4; k += 1) {
      const e = expected[k];
      const cells = await table.locator('tbody tr').nth(k).locator('td').allInnerTexts();
      expect(cells[0]).toBe(String(k + 1));
      expect(cells[1]).toContain(w.teams[e.i].team.name);
      const gd = e.GF - e.GA;
      expect(cells.slice(2, 10)).toEqual([e.P, e.W, e.D, e.L, e.GF, e.GA, gd > 0 ? `+${gd}` : gd, e.Pts].map(String));
    }
    await expect(page.getByText('Points: win 3, draw 1, loss 0.')).toBeVisible();
    await expect(page.getByText('Level on every tie-break', { exact: true })).toHaveCount(0);
    await expect(table.locator('tbody tr').first().locator('.tm-form__item').first()).toHaveAttribute('aria-label', /Won|Drawn|Lost/);
    await page.context().close();

    // a three-way tie shares a position
    const tied = await world({ counts: [3], stages: [RR] });
    for (const [x, y] of [[0, 1], [0, 2], [1, 2]]) await result(tied, await fixed(tied, x, y), played(0, 0), true);
    const tp = await visitor(browser);
    await tp.goto(`${base(tied.t)}/tables`);
    await expect(tp.getByText('Level on every tie-break', { exact: true })).toHaveCount(3);
    await expect(tp.getByText('Teams that are level on every tie-break share a position.')).toBeVisible();
    await expect(tp.locator('tbody tr td:first-child')).toHaveText(['1', '1', '1']);
    await tp.context().close();

    // nothing published: no table yet
    const none = await world({ counts: [2], stages: [RR] });
    const np = await visitor(browser);
    await np.goto(`${base(none.t)}/tables`);
    await expect(np.getByRole('heading', { name: 'No table yet' })).toBeVisible();
    await expect(np.getByText('A table appears once a result has been published.')).toBeVisible();
    await np.context().close();

    // a knockout-only tournament: the server's words and the link to the other tab, no Try again
    const cup = await world({ counts: [2], stages: [CUP] });
    const cp = await visitor(browser);
    await cp.goto(`${base(cup.t)}/tables`);
    await expect(cp.getByRole('alert').filter({ hasText: 'A knockout stage has no table. Read its bracket instead.' })).toBeVisible();
    await expect(cp.getByRole('link', { name: 'Go to the Bracket tab' })).toHaveAttribute('href', `${base(cup.t)}/bracket`);
    await expect(cp.getByRole('button', { name: 'Try again' })).toHaveCount(0);
    await cp.context().close();
    // and a league-only tournament has no bracket
    const lp = await visitor(browser);
    await lp.goto(`${base(none.t)}/bracket`);
    await expect(lp.getByRole('alert').filter({ hasText: /no bracket/i })).toBeVisible();
    await expect(lp.getByRole('link', { name: 'Go to the Tables tab' })).toBeVisible();
    await expect(lp.getByRole('button', { name: 'Try again' })).toHaveCount(0);
    await lp.context().close();
  });

  test('E55: Bracket: rounds, waiting slots, the winner shown only when the tie is confirmed, a match that is not published is not drawn, empty state, error with Try again', async ({ browser }) => {
    test.setTimeout(480_000);
    const w = await world({ counts: [4], stages: [CUP] });
    await sa('PATCH', `/tournaments/${w.t.id}/stages/${w.t.stageIds[0]}`, { seedingMode: 'by_entry_order' });
    const token = await superToken();
    // empty before the draw is published
    const empty = await visitor(browser);
    await empty.goto(`${base(w.t)}/bracket`);
    await expect(empty.getByRole('heading', { name: 'No bracket yet' })).toBeVisible();
    await expect(empty.getByText('The bracket appears once its matches have been published.')).toBeVisible();
    await empty.context().close();

    expect((await sa('POST', `/tournaments/${w.t.id}/stages/${w.t.stageIds[0]}/generate`, { areaId: w.t.areaIds[0] })).status).toBe(200);
    const all = (await sa('GET', `/tournaments/${w.t.id}/matches?limit=100`)).body.items as any[];
    const semis = all.filter((m) => m.home.entryId && m.away.entryId).sort((x, y) => x.matchNumber - y.matchNumber);
    const final = all.find((m) => !(m.home.entryId && m.away.entryId));
    const nameOf = (id: string) => w.teams.find((x) => x.entryId === id)!.team.name;
    // publish only the two semi-finals
    for (const s of semis) expect((await matchAction(token, w.t.id, s.id, 'publish')).status).toBe(200);
    const one = await visitor(browser);
    await one.goto(`${base(w.t)}/bracket`);
    await expect(one.getByText('Teams with a bye go straight to the next round. Undecided places show who they are waiting for.')).toBeVisible();
    await expect(one.locator('section.tm-round')).toHaveCount(1);
    await expect(one.locator('li.tm-tie')).toHaveCount(2);
    await expect(one.getByText(/^Winner: /)).toHaveCount(0);
    await one.context().close();

    // publish the final; semi 1 is played and confirmed, semi 2 has a result that is not confirmed
    expect((await matchAction(token, w.t.id, final.id, 'publish')).status).toBe(200);
    expect((await matchAction(token, w.t.id, semis[0].id, 'result', played(2, 0))).status).toBe(200);
    const unconfirmed = await visitor(browser);
    await unconfirmed.goto(`${base(w.t)}/bracket`);
    await expect(unconfirmed.locator('section.tm-round')).toHaveCount(2);
    await expect(unconfirmed.locator('section.tm-round h2')).toHaveText(['Semi-final', 'Final']);
    await expect(unconfirmed.getByText(/^Winner: /), 'a result that is not confirmed names no winner').toHaveCount(0);
    await expect(unconfirmed.getByText(`winner of match ${semis[0].matchNumber}`, { exact: false }).first()).toBeVisible();
    await unconfirmed.context().close();

    expect((await matchAction(token, w.t.id, semis[0].id, 'confirm')).status).toBe(200);
    expect((await matchAction(token, w.t.id, semis[1].id, 'result', played(1, 1, { homePenalties: 3, awayPenalties: 4 }))).status).toBe(200);
    expect((await matchAction(token, w.t.id, semis[1].id, 'confirm')).status).toBe(200);
    const done = await visitor(browser);
    await done.goto(`${base(w.t)}/bracket`);
    await expect(done.getByText(`Winner: ${nameOf(semis[0].home.entryId)}`)).toBeVisible();
    await expect(done.getByText(`Winner: ${nameOf(semis[1].away.entryId)}`)).toBeVisible();
    await expect(done.getByText('Penalties 3–4')).toBeVisible();
    const finalTie = done.locator('li.tm-tie', { hasText: `Match ${final.matchNumber}` });
    await expect(finalTie).toContainText(nameOf(semis[0].home.entryId));
    await expect(finalTie).toContainText(nameOf(semis[1].away.entryId));
    await expect(finalTie.getByText(/^Winner: /), 'the final is not played yet').toHaveCount(0);
    // the filters of the page: the area is chosen, there is one stage
    await expect(done.locator('label.tm-field', { hasText: 'Area' }).locator('select')).toHaveValue(w.t.areaIds[0]);
    await done.context().close();

    // an error with Try again
    const broken = await visitor(browser);
    let failing = true;
    await broken.route(new RegExp(`/public/tournaments/${w.t.id}/stages/[^/]+/bracket`), async (route) => {
      if (failing) await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ statusCode: 500, message: 'The bracket could not be read.' }) });
      else await route.continue();
    });
    await broken.goto(`${base(w.t)}/bracket`);
    await expect(broken.getByRole('alert').filter({ hasText: 'The bracket could not be read.' })).toBeVisible();
    failing = false;
    await broken.getByRole('button', { name: 'Try again' }).click();
    await expect(broken.locator('li.tm-tie').first()).toBeVisible();
    await broken.context().close();
  });

  test('E56: mobile 390px and desktop 1280px on every public match page: nothing cut off, no sideways scroll of the page, the tab bar scrolls inside itself, tap targets at least 44px', async ({ browser }) => {
    test.setTimeout(480_000);
    const w = await world({ counts: [4], stages: [RR, CUP] });
    const token = await superToken();
    await sa('PATCH', `/tournaments/${w.t.id}/stages/${w.t.stageIds[1]}`, { seedingMode: 'by_entry_order' });
    const m1 = await fixed(w, 0, 1);
    const m2 = await fixed(w, 2, 3);
    await result(w, m1, played(3, 1), true);
    await result(w, m2, played(1, 1), true);
    // the knockout stage is drawn and published so the Bracket tab has something to show (its first stage, the league, has no bracket)
    expect((await sa('POST', `/tournaments/${w.t.id}/stages/${w.t.stageIds[1]}/generate`, { areaId: w.t.areaIds[0] })).status).toBe(200);
    expect((await sa('POST', `/tournaments/${w.t.id}/matches/publish`, { stageId: w.t.stageIds[1], areaId: w.t.areaIds[0] })).status).toBe(200);
    void token;
    for (const [width, label] of [[1280, 'desktop'], [390, 'mobile']] as const) {
      const page = await visitor(browser, width, 900);
      for (const path of ['', '/fixtures', '/results', '/tables', '/bracket', `/matches/${m1.id}`]) {
        await page.goto(`${base(w.t)}${path}`);
        await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
        await page.waitForLoadState('networkidle');
        await expectNoSidewaysScroll(page);
        if (width === 390) {
          expect(await smallestTapHeight(page, 'a.tm-tab, a.tm-row, button.tm-link'), `${label} ${path || 'overview'}: tap targets`).toBeGreaterThanOrEqual(44);
        }
      }
      // the tab bar may scroll inside itself, never the page
      await page.goto(`${base(w.t)}/bracket`);
      const bar = await page.getByRole('navigation', { name: 'Tournament sections' }).evaluate((el) => ({ inner: el.scrollWidth, outer: el.clientWidth }));
      if (width === 390) expect(bar.inner).toBeGreaterThanOrEqual(bar.outer);
      await expectNoSidewaysScroll(page);
      await expect(page.getByRole('link', { name: 'Bracket', exact: true })).toHaveAttribute('aria-current', 'page');
      // the table fits (it may scroll inside its own box)
      await page.goto(`${base(w.t)}/tables`);
      await expect(page.getByRole('table')).toBeVisible();
      await expectNoSidewaysScroll(page);
      await page.context().close();
    }
  });
});

// ===================================================================================================================================
// THE MANAGER'S SIDE
// ===================================================================================================================================
async function managerPage(browser: Browser, who: TeamEntry, width = 1280): Promise<Page> {
  const ctx = await browser.newContext({ baseURL: URLS.web, viewport: { width, height: 900 } });
  const page = await ctx.newPage();
  await webSignIn(page, who.manager);
  await page.goto('/grassroots');
  return page;
}
const entrySection = (page: Page, te: TeamEntry) => page.locator('#my-entries');
const sub = (page: Page, name: string) => page.locator('#my-entries').getByRole('tab', { name, exact: true });

test.describe('E: the manager side', () => {
  test('E60: My entries, Fixtures tab: loading, error with Try again, empty, the published matches of the entry in the tournament zone, the Result and Team sheet links', async ({ browser }) => {
    test.setTimeout(480_000);
    const w = await world({ counts: [3], stages: [RR] });
    const [a, b, c] = w.teams;
    // empty first
    const first = await managerPage(browser, c);
    await sub(first, 'Fixtures').click();
    await expect(first.getByRole('heading', { name: 'No fixtures yet' })).toBeVisible();
    await expect(first.getByText('Your fixtures appear here once the organisers have published them.')).toBeVisible();
    await first.context().close();

    const m1 = await fixed(w, 0, 1); // A home, no result
    const m2 = await fixed(w, 1, 0, { days: 41 }); // A away, a result
    const m3 = await fixed(w, 0, 2, { days: 42 }); // cancelled
    const hidden = await fixed(w, 0, 1, { days: 43, publish: false });
    const token = await superToken();
    await result(w, m2, played(3, 2));
    expect((await matchAction(token, w.t.id, m3.id, 'cancel')).status).toBe(200);
    const api1 = await api('GET', `/teams/${a.team.id}/tournament-entries/${a.entryId}/matches`, { token: a.manager.token });
    expect(api1.status).toBe(200);
    expect((api1.body.items as any[]).map((i) => i.id).sort(), 'only published matches').toEqual([m1.id, m2.id, m3.id].sort());
    expect(api1.body.timezone).toBe('Africa/Lagos');
    expect(JSON.stringify(api1.body)).not.toMatch(/disputed|confirmed|result_entered/);
    const stranger = await api('GET', `/teams/${a.team.id}/tournament-entries/${a.entryId}/matches`, { token: b.manager.token });
    expect(stranger.status, 'another manager sees nothing of this entry').toBe(404);
    expect((await api('GET', `/teams/${a.team.id}/tournament-entries/${a.entryId}/matches`)).status).toBe(401);

    const page = await managerPage(browser, a);
    const fixturesUrl = new RegExp(`/teams/${a.team.id}/tournament-entries/${a.entryId}/matches`);
    // loading
    await page.route(fixturesUrl, async (route) => {
      await new Promise((r) => setTimeout(r, 2000));
      await route.continue();
    });
    await sub(page, 'Fixtures').click();
    await expect(loadingText(page, 'Loading your fixtures…')).toBeVisible();
    await expect(page.getByText('Times are in Africa/Lagos time.')).toBeVisible();
    await page.unroute(fixturesUrl);
    // the rows: the entry's own team in its own place (home or away), the score the right way round, the links
    const section = page.locator('#my-entries');
    const rows3 = section.locator('li.tm-mrow');
    await expect(rows3).toHaveCount(3);
    const home = rows3.filter({ hasText: a.team.name }).first();
    await expect(rows3.nth(0).locator('.tm-team__name')).toHaveText([a.team.name, b.team.name]);
    await expect(rows3.nth(1).locator('.tm-team__name'), 'a match away from home lists the other team first').toHaveText([b.team.name, a.team.name]);
    await expect(rows3.nth(1).locator('.tm-team__score')).toHaveText(['3', '2']);
    await expect(rows3.nth(0).getByRole('button', { name: 'Team sheet' })).toBeVisible();
    await expect(rows3.nth(1).getByRole('button', { name: 'Result' })).toBeVisible();
    await expect(rows3.nth(2).locator('.tm-chip')).toHaveText('Cancelled');
    await expect(rows3.nth(2).getByRole('button'), 'a cancelled match has no link').toHaveCount(0);
    await expect(rows3.nth(0)).toContainText('· 10:00');
    await expect(section.getByText(b.team.name).first()).toBeVisible();
    void home; void hidden;
    // the Team sheet tab lists the matches that are not cancelled
    await sub(page, 'Team sheet').click();
    await expect(section.getByText('Choose a match to name the players for.')).toBeVisible();
    await expect(section.locator('li.tm-mrow')).toHaveCount(2);
    await page.context().close();

    // an error, then Try again (the first read of the fixtures is dropped)
    const broken = await managerPage(browser, a);
    let failing = true;
    await broken.route(fixturesUrl, async (route) => {
      if (failing) await route.abort('failed');
      else await route.continue();
    });
    await sub(broken, 'Fixtures').click();
    await expect(broken.locator('#my-entries').getByRole('alert')).toContainText('Couldn\'t reach the Soccernity server.');
    failing = false;
    await broken.locator('#my-entries').getByRole('button', { name: 'Try again' }).click();
    await expect(broken.locator('#my-entries li.tm-mrow')).toHaveCount(3);
    await broken.context().close();
  });

  test('E61: the team sheet: cleared players only, shirt numbers, the checks of the page and of the API, the cap, the closing time (the manager is closed out, the coordinator is not), a result locks it', async ({ browser }) => {
    test.setTimeout(540_000);
    const w = await world({ counts: [2], stages: [RR] });
    const [a, b] = w.teams;
    const p1 = await clearedPlayer(a, { label: 'tsA' });
    const p2 = await clearedPlayer(a, { label: 'tsB' });
    const pending = await (async () => {
      // on the entry, never cleared
      const { playerOnEntry } = await import('../support/q2-tournaments');
      return playerOnEntry(a, { age: 25, label: 'tsC' });
    })();
    const m = await fixed(w, 0, 1);
    const sheetUrl = `/teams/${a.team.id}/tournament-entries/${a.entryId}/matches/${m.id}/team-sheet`;
    const put = (players: unknown) => api('PUT', sheetUrl, { token: a.manager.token, body: { players } });

    // the API first
    const notCleared = await put([{ tournamentPlayerId: pending.id, shirtNumber: 5 }]);
    expect(notCleared.status).toBe(400);
    expect(notCleared.body.code).toBe('team_sheet_player_not_allowed');
    expect(notCleared.body.message).toBe('One of those players can’t be named for this match.');
    const dup = await put([{ tournamentPlayerId: p1.id, shirtNumber: 5 }, { tournamentPlayerId: p2.id, shirtNumber: 5 }]);
    expect(dup.status).toBe(400);
    expect(dup.body.code).toBe('team_sheet_shirt_invalid');
    const big = await put([{ tournamentPlayerId: p1.id, shirtNumber: 100 }]);
    expect(big.status).toBe(400);
    // (100 is stopped by the request's own validation, which answers with a list of messages and no code.)
    expect(JSON.stringify(big.body.message)).toContain('must not be greater than 99');
    // (Shirt number 0 is checked on its own in E61b.)
    expect((await api('PUT', sheetUrl, { token: b.manager.token, body: { players: [] } })).status, 'another entry\'s manager').toBe(404);

    // the page
    const page = await managerPage(browser, a);
    const section = page.locator('#my-entries');
    await sub(page, 'Team sheet').click();
    await section.locator('li.tm-mrow', { hasText: b.team.name }).getByRole('button', { name: 'Team sheet' }).click();
    await expect(section.getByRole('heading', { name: `Team sheet for ${a.team.name}` })).toBeVisible();
    await expect(section.getByText('0 picked')).toBeVisible();
    await expect(section.getByRole('list', { name: 'Players' }).locator('li')).toHaveCount(2);
    await expect(section.getByText(pending.account.username), 'a player who is not cleared is not offered').toHaveCount(0);
    await section.getByRole('checkbox', { name: `${p1.account.username} on the team sheet` }).check();
    await section.getByRole('checkbox', { name: `${p2.account.username} on the team sheet` }).check();
    await expect(section.getByText('2 picked')).toBeVisible();
    await section.getByLabel(`Shirt number for ${p1.account.username}`).fill('abc');
    await section.getByRole('button', { name: 'Save team sheet' }).click();
    await expect(section.getByRole('alert')).toContainText(`Shirt numbers are whole numbers. Check ${p1.account.username}.`);
    await section.getByLabel(`Shirt number for ${p1.account.username}`).fill('9');
    await section.getByLabel(`Shirt number for ${p2.account.username}`).fill('9');
    await section.getByRole('button', { name: 'Save team sheet' }).click();
    await expect(section.getByRole('alert')).toContainText('Two players have shirt number 9. Each number can be used once.');
    expect(await db().tournamentMatchPlayer.count({ where: { matchId: m.id } }), 'a refusal saves nothing').toBe(0);
    await section.getByLabel(`Shirt number for ${p2.account.username}`).fill('10');
    await section.getByRole('button', { name: 'Save team sheet' }).click();
    await expect(section.getByRole('status').filter({ hasText: 'Team sheet saved.' })).toBeVisible();
    expect(await db().tournamentMatchPlayer.count({ where: { matchId: m.id } })).toBe(2);
    expect(await logCount('tournament.match_team_sheet_set', m.id), 'the manager\'s save is not an admin action').toBe(0);
    // Cancel goes back to the list
    await section.getByRole('button', { name: 'Cancel' }).click();
    await expect(section.getByText('Choose a match to name the players for.')).toBeVisible();
    await page.context().close();

    // the cap
    expect((await sa('PATCH', `/tournaments/${w.t.id}`, { teamSheetMax: 1 })).status).toBe(200);
    const over = await put([{ tournamentPlayerId: p1.id, shirtNumber: 9 }, { tournamentPlayerId: p2.id, shirtNumber: 10 }]);
    expect(over.status).toBe(400);
    expect(over.body.code).toBe('team_sheet_too_many');
    expect(over.body.message).toBe('A team sheet can name at most 1 players.');
    expect((await put([{ tournamentPlayerId: p1.id, shirtNumber: 9 }])).status).toBe(200);
    expect((await sa('PATCH', `/tournaments/${w.t.id}`, { teamSheetMax: null })).status).toBe(200);

    // the closing time: 60 minutes before a kick-off 30 minutes away is already closed for the manager, not for the coordinator
    const soon = await scheduledMatch(w.t, a.entryId, b.entryId, { scheduledAt: new Date(Date.now() + 30 * 60_000).toISOString() });
    expect((await sa('PATCH', `/tournaments/${w.t.id}`, { teamSheetClosesMinutesBefore: 60 })).status).toBe(200);
    const closedPut = await api('PUT', `/teams/${a.team.id}/tournament-entries/${a.entryId}/matches/${soon.id}/team-sheet`, { token: a.manager.token, body: { players: [{ tournamentPlayerId: p1.id, shirtNumber: 1 }] } });
    expect(closedPut.status).toBe(409);
    expect(closedPut.body.code).toBe('team_sheet_closed');
    expect(closedPut.body.message).toBe('The team sheet for this match has closed.');
    const coordinator = await staff('tournament_coordinator');
    const coordPut = await admin(coordinator.token, 'PUT', `/tournaments/${w.t.id}/matches/${soon.id}/team-sheet/${a.entryId}`, { players: [{ tournamentPlayerId: p1.id, shirtNumber: 1 }] });
    expect(coordPut.status, 'the closing time does not apply to the coordinator').toBe(200);
    expect(await logCount('tournament.match_team_sheet_set', soon.id)).toBe(1);
    const closed = await managerPage(browser, a);
    await sub(closed, 'Team sheet').click();
    await closed.locator('#my-entries li.tm-mrow', { hasText: b.team.name }).first().getByRole('button', { name: 'Team sheet' }).click(); // the soonest match is listed first
    await expect(closed.locator('#my-entries').getByText('The team sheet is closed.')).toBeVisible();
    await expect(closed.locator('#my-entries').getByRole('button', { name: 'Save team sheet' })).toHaveCount(0);
    await closed.context().close();

    // a result locks the sheet
    await result(w, m, played(1, 0));
    const locked = await put([{ tournamentPlayerId: p1.id, shirtNumber: 9 }]);
    expect(locked.status).toBe(409);
    expect(locked.body.code).toBe('team_sheet_has_result');
    expect(locked.body.message).toBe('This match already has a result, so its team sheet can’t be changed.');
  });

  test('E61b: shirt number 0 is refused: Decision #798 and the module README say shirt numbers run from 1 to 99', async () => {
    test.setTimeout(300_000);
    const w = await world({ counts: [2], stages: [RR] });
    const [a] = w.teams;
    const p1 = await clearedPlayer(a, { label: 'zeroA' });
    const m = await fixed(w, 0, 1);
    const sheetUrl = `/teams/${a.team.id}/tournament-entries/${a.entryId}/matches/${m.id}/team-sheet`;
    const zero = await api('PUT', sheetUrl, { token: a.manager.token, body: { players: [{ tournamentPlayerId: p1.id, shirtNumber: 0 }] } });
    expect(zero.status, `shirt number 0 is outside the decided range 1 to 99: ${JSON.stringify(zero.body)}`).toBe(400);
    const one = await api('PUT', sheetUrl, { token: a.manager.token, body: { players: [{ tournamentPlayerId: p1.id, shirtNumber: 1 }] } });
    expect(one.status, JSON.stringify(one.body)).toBe(200);
  });

  test('E62: Report a problem with a result: closed without a dispute window, the form (counter, 300 characters), Cancel, send once; the window closing; the organisers see it; a second report is refused', async ({ browser }) => {
    test.setTimeout(540_000);
    const w = await world({ counts: [2], stages: [RR] });
    const [a, b] = w.teams;
    const m = await fixed(w, 0, 1);
    await result(w, m, played(2, 0));
    const url = `/teams/${a.team.id}/tournament-entries/${a.entryId}/matches/${m.id}/dispute`;
    // no window: managers cannot dispute
    const noWindow = await api('POST', url, { token: a.manager.token, body: { note: 'x' } });
    expect(noWindow.status).toBe(409);
    expect(noWindow.body.code).toBe('match_dispute_not_available');
    expect(noWindow.body.message).toBe('This result can’t be disputed.');
    const page0 = await managerPage(browser, a);
    await sub(page0, 'Fixtures').click();
    await page0.locator('#my-entries li.tm-mrow').first().getByRole('button', { name: 'Result' }).click();
    await expect(page0.locator('#my-entries').getByText('Reporting a problem with this result is closed.')).toBeVisible();
    await expect(page0.locator('#my-entries').getByRole('button', { name: 'Send report' })).toHaveCount(0);
    await page0.context().close();

    expect((await sa('PATCH', `/tournaments/${w.t.id}`, { disputeWindowHours: 24 })).status).toBe(200);
    const page = await managerPage(browser, a);
    const section = page.locator('#my-entries');
    await sub(page, 'Fixtures').click();
    await section.locator('li.tm-mrow').first().getByRole('button', { name: 'Result' }).click();
    await expect(section.getByRole('region', { name: 'Result' })).toContainText(`${a.team.name}`);
    await expect(section.getByLabel('Score')).toHaveText('2 – 0');
    await expect(section.getByRole('heading', { name: 'Report a problem with this result' })).toBeVisible();
    const send = section.getByRole('button', { name: 'Send report' });
    await expect(send, 'an empty report cannot be sent').toBeDisabled();
    const note = section.getByLabel('What is wrong with this result?');
    await note.fill('x'.repeat(301));
    await expect(section.getByText('301 of 300')).toBeVisible();
    await expect(section.getByRole('alert')).toContainText('Write 300 characters or fewer.');
    await expect(send).toBeDisabled();
    await note.fill('The score was 1-0 on the paper sheet.');
    await expect(section.getByText('37 of 300')).toBeVisible();
    await section.getByRole('button', { name: 'Cancel' }).click();
    expect((await db().tournamentMatch.findUniqueOrThrow({ where: { id: m.id } })).status, 'Cancel sends nothing').toBe('result_entered');
    await section.locator('li.tm-mrow').first().getByRole('button', { name: 'Result' }).click();
    await section.getByLabel('What is wrong with this result?').fill('The score was 1-0 on the paper sheet.');
    await section.getByRole('button', { name: 'Send report' }).click();
    await expect(section.getByText('Your report has been sent. The result stays as it is until the organisers have looked at it.')).toBeVisible();
    expect((await db().tournamentMatch.findUniqueOrThrow({ where: { id: m.id } })).status).toBe('disputed');
    await page.context().close();
    // the other organiser is told nothing; the admin console shows the report
    const adminPg = await adminPage(browser);
    await adminPg.goto(`/tournaments/${w.t.id}/matches/${m.id}`);
    await expect(adminPg.getByTestId('dispute')).toContainText('The score was 1-0 on the paper sheet.');
    await adminPg.context().close();
    // once resolved with a corrected result, a second report is refused ("once")
    const fix = await sa('POST', `/tournaments/${w.t.id}/matches/${m.id}/resolve-dispute`, { resolutionNote: 'Checked: 1-0.', result: played(1, 0) });
    expect(fix.status, JSON.stringify(fix.body)).toBe(200);
    const again = await api('POST', url, { token: a.manager.token, body: { note: 'still wrong' } });
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('match_dispute_already');
    expect(again.body.message).toBe('This result has already been disputed once.');
    // note limits, a stranger, the window passing
    const w2 = await world({ counts: [2], stages: [RR] });
    const m2 = await fixed(w2, 0, 1);
    await result(w2, m2, played(1, 1));
    expect((await sa('PATCH', `/tournaments/${w2.t.id}`, { disputeWindowHours: 1 })).status).toBe(200);
    const url2 = `/teams/${w2.teams[0].team.id}/tournament-entries/${w2.teams[0].entryId}/matches/${m2.id}/dispute`;
    expect((await api('POST', url2, { token: w2.teams[0].manager.token, body: { note: 'x'.repeat(301) } })).status).toBe(400);
    expect((await api('POST', url2, { token: w2.teams[0].manager.token, body: { note: '   ' } })).status, 'a blank note').toBe(400);
    expect((await api('POST', url2, { token: w.teams[0].manager.token, body: { note: 'not mine' } })).status, 'a manager of another tournament').toBe(404);
    await db().tournamentMatch.update({ where: { id: m2.id }, data: { resultEnteredAt: new Date(Date.now() - 2 * 3_600_000) } });
    const late = await api('POST', url2, { token: w2.teams[0].manager.token, body: { note: 'too late' } });
    expect(late.status).toBe(409);
    expect(late.body.code).toBe('match_dispute_window_passed');
    expect(late.body.message).toBe('The time to dispute this result has passed.');
    expect((await db().tournamentMatch.findUniqueOrThrow({ where: { id: m2.id } })).status, 'a refusal changes nothing').toBe('result_entered');
    void b;
  });

  test('E63: the manager pages on a phone (390px): Fixtures, Team sheet and the report form fit, nothing scrolls sideways, tap targets are at least 44px', async ({ browser }) => {
    test.setTimeout(420_000);
    const w = await world({ counts: [2], stages: [RR] });
    const [a] = w.teams;
    const pl = await clearedPlayer(a, { label: 'mob' });
    const m = await fixed(w, 0, 1);
    const done = await fixed(w, 1, 0, { days: 41 });
    await result(w, done, played(1, 0));
    expect((await sa('PATCH', `/tournaments/${w.t.id}`, { disputeWindowHours: 24 })).status).toBe(200);
    const page = await managerPage(browser, a, 390);
    const section = page.locator('#my-entries');
    await expectNoSidewaysScroll(page);
    await sub(page, 'Fixtures').click();
    await expect(section.locator('li.tm-mrow')).toHaveCount(2);
    await expectNoSidewaysScroll(page);
    expect(await smallestTapHeight(page, '#my-entries button.tm-link, #my-entries button.tm-subtab, #my-entries [role="tab"]')).toBeGreaterThanOrEqual(44);
    await section.locator('li.tm-mrow').filter({ hasText: 'Team sheet' }).first().getByRole('button', { name: 'Team sheet' }).click();
    await expect(section.getByRole('heading', { name: `Team sheet for ${a.team.name}` })).toBeVisible();
    await section.getByRole('checkbox', { name: `${pl.account.username} on the team sheet` }).check();
    await expectNoSidewaysScroll(page);
    expect(await smallestTapHeight(page, '#my-entries .grassroots-btn, #my-entries .tm-link')).toBeGreaterThanOrEqual(44);
    await section.getByRole('button', { name: 'Cancel' }).click();
    await sub(page, 'Fixtures').click();
    await section.locator('li.tm-mrow').filter({ hasText: 'Result' }).first().getByRole('button', { name: 'Result' }).click();
    await expect(section.getByRole('heading', { name: 'Report a problem with this result' })).toBeVisible();
    await expectNoSidewaysScroll(page);
    expect(await smallestTapHeight(page, '#my-entries .grassroots-btn, #my-entries .tm-link')).toBeGreaterThanOrEqual(44);
    await page.context().close();
    void m;
  });
});
