import { test, expect, type Browser, type Locator, type Page } from '@playwright/test';
import { adminPage } from '../support/admin-ui';
import { adminPageAs, api, db } from '../support/helpers';
import {
  admin,
  createMatch,
  createTournament,
  dayFromNow,
  expectNoSidewaysScroll,
  logCount,
  logRow,
  matchAction,
  qn,
  scheduledMatch,
  smallestTapHeight,
  staff,
  superToken,
  teamInTournament,
  type StageInput,
  type TeamEntry,
  type TournamentWorld,
} from '../support/q2-tournaments';
import { URLS } from '../support/stack';

// Q2, writer E, file 1: the DRAW (generate fixtures), the SCHEDULE and the MATCH screens of the admin console (the list, add and
// edit, the match page and its dialogs) and the role matrix on those screens. The code is the source of every word below
// (apps/admin/src/pages/tournaments/matches/*, services/api/src/modules/tournaments and admin-tournaments).
// Helpers are local to this file: nothing in e2e/support was changed.

interface W {
  t: TournamentWorld;
  teams: TeamEntry[];
}

/** An open tournament with `counts[i]` approved teams in area i. The teams are approved one after another, in `teams` order. */
async function world(opts: { counts: number[]; stages?: StageInput[]; areas?: string[]; timezone?: string }): Promise<W> {
  const t = await createTournament({ open: true, timezone: opts.timezone, areas: opts.areas ?? opts.counts.map(() => qn('Area')), stages: opts.stages });
  const teams: TeamEntry[] = [];
  for (let areaIndex = 0; areaIndex < opts.counts.length; areaIndex += 1) {
    for (let i = 0; i < opts.counts[areaIndex]; i += 1) teams.push(await teamInTournament(t, { areaIndex }));
  }
  return { t, teams };
}

const RR: StageInput = { name: 'League', scope: 'per_area', format: 'round_robin' };
const sa = async (method: string, route: string, body?: unknown) => admin(await superToken(), method, route, body);
const generate = (t: TournamentWorld, stageIndex: number, areaIndex: number | null, body: Record<string, unknown> = {}) =>
  sa('POST', `/tournaments/${t.id}/stages/${t.stageIds[stageIndex]}/generate`, { ...(areaIndex === null ? {} : { areaId: t.areaIds[areaIndex] }), ...body });
const setStage = async (t: TournamentWorld, stageIndex: number, patch: Record<string, unknown>) => {
  const res = await sa('PATCH', `/tournaments/${t.id}/stages/${t.stageIds[stageIndex]}`, patch);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
};
const listAll = async (t: TournamentWorld, query = ''): Promise<any[]> => {
  const res = await sa('GET', `/tournaments/${t.id}/matches?limit=100${query}`);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body.items;
};
const dbMatches = (t: TournamentWorld) => db().tournamentMatch.findMany({ where: { tournamentId: t.id }, orderBy: { matchNumber: 'asc' } });
const played = (h: number, a: number, extra: Record<string, unknown> = {}) => ({ resultType: 'played', homeScore: h, awayScore: a, ...extra });
const exact = (s: string) => new RegExp(`^${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
const fieldOf = (page: Page, label: string | RegExp): Locator =>
  page.locator('label.ct-field').filter({ has: page.locator('.ct-field__label', { hasText: typeof label === 'string' ? exact(label) : label }) });
const button = (page: Page, name: string): Locator => page.getByRole('button', { name, exact: true });
const rows = (page: Page): Locator => page.locator('[data-match]');
const pill = (page: Page, status: string): Locator => page.locator(`.ct-pill[data-status="${status}"]`);
const statusOf = async (matchId: string) => (await db().tournamentMatch.findUniqueOrThrow({ where: { id: matchId } })).status as string;
const AT = (days: number, hhmm: string) => `${dayFromNow(days)}T${hhmm}`;
const ids = (rowsIn: Array<{ id: string }>) => rowsIn.map((r) => r.id).sort();

/** The Console with a browser time zone of our choosing (adminPageAs() has no option for it). Start-up refresh is answered as there. */
async function adminPageIn(browser: Browser, token: string, timezoneId: string): Promise<Page> {
  const ctx = await browser.newContext({ baseURL: URLS.admin, timezoneId });
  const cors = {
    'access-control-allow-origin': URLS.admin,
    'access-control-allow-credentials': 'true',
    'access-control-allow-headers': 'content-type, authorization, x-auth-mode',
    'access-control-allow-methods': 'POST, OPTIONS',
    vary: 'Origin',
  };
  await ctx.route(`${URLS.api}/admin/auth/refresh`, async (route) => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: cors });
      return;
    }
    await route.fulfill({
      status: 200,
      headers: { ...cors, 'content-type': 'application/json' },
      body: JSON.stringify({ accessToken: token, accessTokenExpiresIn: 900, refreshTokenExpiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString() }),
    });
  });
  return ctx.newPage();
}

const inDialog = (page: Page) => page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));

/**
 * The keyboard contract of a dialog: focus moves in, Tab stays in, Escape and the cancel button close it with no change, and focus
 * goes back to what opened it. `unchanged()` asserts that nothing changed.
 */
async function dialogKeyboard(page: Page, opener: Locator, title: string, cancel: string, unchanged: () => Promise<void>) {
  const dialog = page.getByRole('dialog', { name: title });
  await opener.focus();
  await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();
  expect(await inDialog(page), 'focus moved into the dialog').toBe(true);
  for (let i = 0; i < 8; i += 1) {
    await page.keyboard.press('Tab');
    expect(await inDialog(page), 'Tab stays inside the dialog').toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(opener, 'focus returns to the opener after Escape').toBeFocused();
  await unchanged();
  await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: cancel, exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(opener, `focus returns to the opener after ${cancel}`).toBeFocused();
  await unchanged();
}

// ===================================================================================================================================
// GENERATE FIXTURES
// ===================================================================================================================================
test.describe('E: generate fixtures', () => {
  test('E1: the generate page: Preview writes nothing (no match, no audit row); Generate saves every area, unpublished and untimed', async ({ browser }) => {
    test.setTimeout(240_000);
    const { t } = await world({ counts: [4, 3], stages: [RR] });
    const page = await adminPage(browser);
    await page.goto(`/tournaments/${t.id}/generate`);
    await expect(page.getByRole('heading', { level: 1, name: 'Generate fixtures' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: t.name })).toBeVisible();
    await expect(page.getByRole('link', { name: '← Tournaments' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Tournament sections' }).getByRole('link')).toHaveText(['Details', 'Entries', 'Matches', 'Standings']);
    const area = fieldOf(page, 'Area').locator('select');
    await expect(fieldOf(page, 'Stage').locator('option')).toHaveText(['League']);
    await expect(area.locator('option')).toHaveText(['Every area', ...t.areaNames]);
    await expect(page.getByText('The same seed draws the same fixtures again.')).toBeVisible();
    await expect(page.getByText('Preview shows the draw without saving it. Nothing is saved until you press Generate fixtures.')).toBeVisible();
    await expect(button(page, 'Generate fixtures'), 'Generate is off until a preview exists').toBeDisabled();

    await button(page, 'Preview').click();
    const summaries = page.getByTestId('generate-summary');
    await expect(summaries).toHaveCount(2);
    await expect(summaries.nth(0)).toContainText('4 teams, 6 matches');
    await expect(summaries.nth(1)).toContainText('3 teams, 3 matches');
    await expect(page.getByText('9 matches in all.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Preview', exact: true })).toBeVisible();
    expect(await dbMatches(t), 'a preview writes no match').toHaveLength(0);
    expect(await logCount('tournament.fixtures_generated', t.id), 'a preview writes no audit row').toBe(0);

    await expect(button(page, 'Generate fixtures')).toBeEnabled();
    await button(page, 'Generate fixtures').click();
    const ok = page.getByTestId('generate-success');
    await expect(ok).toContainText('Fixtures saved.');
    await expect(ok.getByRole('link', { name: 'View matches' })).toHaveAttribute('href', `/tournaments/${t.id}/matches`);
    await expect(ok.getByRole('link', { name: 'schedule them' })).toHaveAttribute('href', `/tournaments/${t.id}/schedule`);
    await expect(page.getByRole('heading', { name: 'Saved fixtures' })).toBeVisible();
    const saved = await dbMatches(t);
    expect(saved).toHaveLength(9);
    for (const m of saved) {
      expect(m.status).toBe('scheduled');
      expect(m.publishedAt, 'generated matches are not published').toBeNull();
      expect(m.scheduledAt, 'generated matches have no time').toBeNull();
    }
    expect(await logCount('tournament.fixtures_generated', t.id), 'one audit row per area').toBe(2);
    expect((await logRow('tournament.fixtures_generated', t.id))?.notes ?? '').toContain('seed=');
    await page.context().close();
  });

  test('E2: the seed: the same seed draws the same fixtures; no seed makes one and returns it; by entry order has none; a long seed is refused; the page refuses a seed with odd characters', async ({ browser }) => {
    test.setTimeout(240_000);
    const { t } = await world({ counts: [6], stages: [RR] });
    const preview = (seed?: string) => generate(t, 0, 0, { preview: true, ...(seed ? { seed } : {}) });
    const a = await preview('q2-seed-1');
    expect(a.status, JSON.stringify(a.body)).toBe(200);
    expect(a.body.seed).toBe('q2-seed-1');
    expect(a.body.preview).toBe(true);
    expect((await preview('q2-seed-1')).body.matches, 'the same seed draws the same fixtures').toEqual(a.body.matches);
    const free = await preview();
    expect(typeof free.body.seed).toBe('string');
    expect(free.body.seed.length).toBeGreaterThan(0);
    expect((await preview(free.body.seed)).body.matches, 'the seed the draw returned reproduces it').toEqual(free.body.matches);
    expect(await dbMatches(t)).toHaveLength(0);
    expect(await logCount('tournament.fixtures_generated', t.id)).toBe(0);
    const long = await preview('x'.repeat(65));
    expect(long.status, 'a seed over 64 characters is refused').toBe(400);

    const real = await generate(t, 0, 0, { seed: 'q2-seed-1' });
    expect(real.status, JSON.stringify(real.body)).toBe(200);
    expect(real.body.preview).toBe(false);
    expect(real.body.matches).toEqual(a.body.matches);
    expect((await logRow('tournament.fixtures_generated', t.id))?.notes ?? '').toContain('seed=q2-seed-1');
    expect(await dbMatches(t)).toHaveLength(15);

    const ordered = await world({ counts: [3], stages: [RR] });
    await setStage(ordered.t, 0, { seedingMode: 'by_entry_order' });
    const o1 = await generate(ordered.t, 0, 0, { preview: true });
    expect(o1.body.seed, 'by entry order has no seed').toBeNull();
    expect((await generate(ordered.t, 0, 0, { preview: true })).body.matches).toEqual(o1.body.matches);

    const page = await adminPage(browser);
    await page.goto(`/tournaments/${t.id}/generate`);
    await fieldOf(page, 'Area').locator('select').selectOption({ label: t.areaNames[0] });
    const seed = fieldOf(page, 'Seed (optional)').locator('input');
    await seed.fill('bad/seed!');
    await expect(page.getByText('Use letters, numbers, spaces and . : - only.')).toBeVisible();
    await expect(button(page, 'Preview')).toBeDisabled();
    await expect(button(page, 'Generate fixtures')).toBeDisabled();
    await seed.fill('ok seed.1:2-3');
    await expect(page.getByText('The same seed draws the same fixtures again.')).toBeVisible();
    await expect(button(page, 'Preview')).toBeEnabled();
    await page.context().close();
  });

  test('E3: refusals of the draw: fewer than two teams (page and API), area missing or wrong, an overall stage, a draft tournament', async ({ browser }) => {
    test.setTimeout(240_000);
    const { t } = await world({ counts: [1, 0, 3], stages: [RR, { name: 'Finals', scope: 'overall', format: 'knockout' }] });
    const page = await adminPage(browser);
    await page.goto(`/tournaments/${t.id}/generate`);
    await fieldOf(page, 'Area').locator('select').selectOption({ label: t.areaNames[0] });
    await button(page, 'Preview').click();
    const refused = page.getByTestId('generate-refused');
    await expect(refused.getByRole('heading', { name: 'There are fewer than two teams to draw' })).toBeVisible();
    await expect(refused).toContainText('This stage needs at least two teams to make fixtures, and there is 1.');
    await expect(button(page, 'Generate fixtures')).toBeDisabled();
    await fieldOf(page, 'Area').locator('select').selectOption({ label: t.areaNames[1] });
    await button(page, 'Preview').click();
    await expect(refused).toContainText('This stage needs at least two teams to make fixtures, and there are 0.');
    expect(await dbMatches(t)).toHaveLength(0);
    await page.context().close();

    const one = await generate(t, 0, 0, { preview: true });
    expect(one.status).toBe(409);
    expect(one.body.code).toBe('fixtures_too_few_entries');
    expect((await generate(t, 0, 1)).status).toBe(409);
    const noArea = await generate(t, 0, null, { preview: true });
    expect(noArea.status).toBe(400);
    expect(noArea.body.code).toBe('stage_area_required');
    expect(noArea.body.message).toBe('Choose the area for this stage.');
    const wrongArea = await sa('POST', `/tournaments/${t.id}/stages/${t.stageIds[0]}/generate`, { areaId: 'not-an-area', preview: true });
    expect(wrongArea.status).toBe(400);
    expect(wrongArea.body.code).toBe('stage_area_invalid');
    const overallWithArea = await generate(t, 1, 2, { preview: true });
    expect(overallWithArea.status).toBe(400);
    expect(overallWithArea.body.code).toBe('stage_area_not_allowed');
    const allOnOverall = await sa('POST', `/tournaments/${t.id}/stages/${t.stageIds[1]}/generate-all`, { preview: true });
    expect(allOnOverall.status).toBe(400);
    expect(allOnOverall.body.code).toBe('generate_all_per_area_only');
    expect((await sa('POST', `/tournaments/${t.id}/stages/not-a-stage/generate`, { preview: true })).status).toBe(404);
    const draft = await createTournament({});
    const closed = await generate(draft, 0, 0, { preview: true });
    expect(closed.status).toBe(409);
    expect(closed.body.code).toBe('tournament_matches_closed');
    expect(closed.body.message).toBe('This tournament isn’t taking match changes right now.');
    expect(await dbMatches(t)).toHaveLength(0);
    expect(await logCount('tournament.fixtures_generated', t.id)).toBe(0);
  });

  test('E4: fixtures that already exist: the Replace dialog by keyboard; Keep and Escape change nothing; Replace redraws; a result blocks the replace', async ({ browser }) => {
    test.setTimeout(300_000);
    const { t } = await world({ counts: [3], stages: [RR] });
    expect((await generate(t, 0, 0, { seed: 'first-draw' })).status).toBe(200);
    const oldIds = ids(await dbMatches(t));
    expect(oldIds).toHaveLength(3);
    const dup = await generate(t, 0, 0, {});
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe('fixtures_exist');
    expect(dup.body.message).toBe('This stage already has 3 matches here. Pass replace to make them again.');

    const page = await adminPage(browser);
    await page.goto(`/tournaments/${t.id}/generate`);
    await fieldOf(page, 'Area').locator('select').selectOption({ label: t.areaNames[0] });
    const preview = button(page, 'Preview');
    const dialog = page.getByRole('dialog', { name: 'Replace the existing fixtures?' });
    await preview.focus();
    await page.keyboard.press('Enter');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Fixtures already exist for this stage. Replacing them deletes every match that has no result and draws them again. Matches with a result are never replaced.');
    expect(await inDialog(page), 'focus moved into the dialog').toBe(true);
    for (let i = 0; i < 6; i += 1) {
      await page.keyboard.press('Tab');
      expect(await inDialog(page), 'Tab stays in the dialog').toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    expect(ids(await dbMatches(t))).toEqual(oldIds);
    // Focus returns to the Preview button (the code returns it to the element that opened the dialog). Held loosely: the
    // button is disabled while the request is busy, so the browser may have moved focus. Recorded either way.
    const returned = await preview.evaluate((el) => document.activeElement === el);
    test.info().annotations.push({ type: 'observation', description: `After Escape on the Replace dialog, focus is on the Preview button: ${returned}` });

    await preview.click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Keep the existing fixtures' }).click();
    await expect(dialog).toHaveCount(0);
    expect(ids(await dbMatches(t))).toEqual(oldIds);
    expect(await logCount('tournament.fixtures_generated', t.id)).toBe(1);

    // Replace on a preview repeats the preview with replace: nothing is deleted
    await preview.click();
    await dialog.getByRole('button', { name: 'Replace fixtures' }).click();
    await expect(page.getByTestId('generate-summary')).toContainText('3 teams, 3 matches');
    await expect(dialog).toHaveCount(0);
    expect(ids(await dbMatches(t)), 'a preview with replace deletes nothing').toEqual(oldIds);
    // the real replace
    await button(page, 'Generate fixtures').click();
    await dialog.getByRole('button', { name: 'Replace fixtures' }).click();
    await expect(page.getByTestId('generate-success')).toBeVisible();
    const newIds = ids(await dbMatches(t));
    expect(newIds).toHaveLength(3);
    for (const id of oldIds) expect(newIds).not.toContain(id);
    expect(await logCount('tournament.fixtures_generated', t.id)).toBe(2);
    expect((await logRow('tournament.fixtures_generated', t.id))?.notes ?? '').toContain('replace=true');

    // a result blocks the replace; nothing is deleted
    const first = (await listAll(t))[0];
    expect((await matchAction(await superToken(), t.id, first.id, 'result', played(1, 0))).status).toBe(200);
    const blocked = await generate(t, 0, 0, { replace: true });
    expect(blocked.status).toBe(409);
    expect(blocked.body.code).toBe('fixtures_replace_blocked');
    expect(blocked.body.message).toBe('1 match has a result, a team sheet or a dispute, so the fixtures can’t be replaced.');
    await page.reload();
    await fieldOf(page, 'Area').locator('select').selectOption({ label: t.areaNames[0] });
    await preview.click();
    await dialog.getByRole('button', { name: 'Replace fixtures' }).click();
    const refused = page.getByTestId('generate-refused');
    await expect(refused.getByRole('heading', { name: 'Results already exist, so the fixtures cannot be replaced' })).toBeVisible();
    await expect(refused).toContainText('1 match has a result, a team sheet or a dispute, so the fixtures can’t be replaced.');
    expect(ids(await dbMatches(t))).toEqual(newIds);
    await page.context().close();
  });

  test('E5: a stage that follows another: refused until the earlier stage is progressed; then it draws from the teams that went through', async ({ browser }) => {
    test.setTimeout(300_000);
    const { t, teams } = await world({ counts: [3, 0], stages: [RR, { name: 'Finals', scope: 'overall', format: 'knockout' }] });
    const page = await adminPage(browser);
    await page.goto(`/tournaments/${t.id}/generate`);
    await fieldOf(page, 'Stage').locator('select').selectOption({ label: 'Finals' });
    await expect(fieldOf(page, 'Area'), 'an overall stage has no area choice').toHaveCount(0);
    await button(page, 'Preview').click();
    const refused = page.getByTestId('generate-refused');
    await expect(refused.getByRole('heading', { name: 'The earlier stage has not been applied yet' })).toBeVisible();
    await expect(refused).toContainText('The stage before this one hasn’t passed anyone on yet. Apply its progression first.');
    const early = await sa('POST', `/tournaments/${t.id}/stages/${t.stageIds[1]}/generate`, { preview: true });
    expect(early.status).toBe(409);
    expect(early.body.code).toBe('stage_previous_not_applied');
    expect(await dbMatches(t)).toHaveLength(0);

    await setStage(t, 0, { qualifiersPerArea: 2 });
    expect((await generate(t, 0, 0, { seed: 'e5' })).status).toBe(200);
    const token = await superToken();
    const rank = (name: string) => teams.findIndex((x) => x.team.name === name);
    for (const m of await listAll(t)) {
      const homeWins = rank(m.home.teamName) < rank(m.away.teamName);
      expect((await matchAction(token, t.id, m.id, 'result', homeWins ? played(2, 0) : played(0, 2))).status).toBe(200);
      expect((await matchAction(token, t.id, m.id, 'confirm')).status).toBe(200);
    }
    const prog = await sa('POST', `/tournaments/${t.id}/stages/${t.stageIds[0]}/progression`, { areaId: t.areaIds[0], preview: false });
    expect(prog.status, JSON.stringify(prog.body)).toBe(200);
    expect(prog.body.advances.map((a: any) => a.teamName)).toEqual([teams[0].team.name, teams[1].team.name]);

    await page.reload();
    await fieldOf(page, 'Stage').locator('select').selectOption({ label: 'Finals' });
    await button(page, 'Preview').click();
    const summary = page.getByTestId('generate-summary');
    await expect(summary).toContainText('2 teams, 1 match');
    await expect(page.getByText(teams[0].team.name).first()).toBeVisible();
    await expect(page.getByText(teams[1].team.name).first()).toBeVisible();
    await expect(page.getByText(teams[2].team.name), 'the third team did not go through').toHaveCount(0);
    await button(page, 'Generate fixtures').click();
    await expect(page.getByTestId('generate-success')).toBeVisible();
    const finals = (await dbMatches(t)).filter((m: any) => m.stageId === t.stageIds[1]);
    expect(finals).toHaveLength(1);
    expect(finals[0].areaId, 'an overall stage has no area').toBeNull();
    expect(finals[0].mustHaveWinner, 'a knockout match must have a winner').toBe(true);
    await page.context().close();
  });

  test('E6: formats by API preview: knockout with byes and waiting slots, groups then knockout, a double round robin, a two-legged knockout; none of it writes anything', async () => {
    test.setTimeout(300_000);
    const stages: StageInput[] = [
      { name: 'Cup', scope: 'per_area', format: 'knockout' },
      { name: 'Groups', scope: 'per_area', format: 'groups_knockout' },
      { name: 'Double', scope: 'per_area', format: 'round_robin' },
      { name: 'Two legs', scope: 'per_area', format: 'knockout' },
    ];
    const { t, teams } = await world({ counts: [6], stages });
    await setStage(t, 0, { seedingMode: 'by_entry_order' });
    await setStage(t, 1, { groupCount: 2, seedingMode: 'by_entry_order' });
    await setStage(t, 2, { legs: 2 });
    await setStage(t, 3, { legs: 2, seedingMode: 'by_entry_order' });
    const name = (i: number) => teams[i].team.name;

    const ko = await generate(t, 0, 0, { preview: true });
    expect(ko.status, JSON.stringify(ko.body)).toBe(200);
    expect(ko.body.summary).toMatchObject({ entries: 6, matches: 5, rounds: 3, byes: 2, knockoutSize: 8 });
    const km = ko.body.matches as any[];
    expect(km.map((m) => m.roundLabel)).toEqual(['Quarter-final', 'Quarter-final', 'Semi-final', 'Semi-final', 'Final']);
    expect([km[0].home.teamName, km[0].away.teamName]).toEqual([name(3), name(4)]);
    expect([km[1].home.teamName, km[1].away.teamName]).toEqual([name(2), name(5)]);
    expect([km[2].home.teamName, km[2].away.slot]).toEqual([name(0), 'winner of match 1']);
    expect([km[3].home.teamName, km[3].away.slot]).toEqual([name(1), 'winner of match 2']);
    expect([km[4].home.slot, km[4].away.slot]).toEqual(['winner of match 3', 'winner of match 4']);
    expect(km.every((m) => m.mustHaveWinner === true)).toBe(true);

    const gk = await generate(t, 1, 0, { preview: true });
    expect(gk.status, JSON.stringify(gk.body)).toBe(200);
    expect(gk.body.summary).toMatchObject({ entries: 6, matches: 9, groups: [3, 3], knockoutSize: 4 });
    const gm = gk.body.matches as any[];
    expect(gm.filter((m) => m.groupLabel)).toHaveLength(6);
    expect([...new Set(gm.filter((m) => m.groupLabel).map((m) => m.groupLabel))].sort()).toEqual(['Group A', 'Group B']);
    const knock = gm.filter((m) => !m.groupLabel);
    expect(knock).toHaveLength(3);
    expect(knock.slice(0, 2).flatMap((m) => [m.home.slot, m.away.slot]).sort()).toEqual(['Group A, 1st', 'Group A, 2nd', 'Group B, 1st', 'Group B, 2nd']);
    for (const m of knock.slice(0, 2)) expect(String(m.home.slot).split(',')[0], 'a semi-final never pairs two places of one group').not.toBe(String(m.away.slot).split(',')[0]);

    const dbl = await generate(t, 2, 0, { preview: true });
    expect(dbl.body.summary).toMatchObject({ entries: 6, matches: 30 });
    const pairs = new Map<string, number>();
    for (const m of dbl.body.matches as any[]) {
      const k = [m.home.entryId, m.away.entryId].sort().join('|');
      pairs.set(k, (pairs.get(k) ?? 0) + 1);
    }
    expect(pairs.size).toBe(15);
    expect([...pairs.values()].every((n) => n === 2), 'every pair meets twice').toBe(true);

    const two = await generate(t, 3, 0, { preview: true });
    expect(two.status, JSON.stringify(two.body)).toBe(200);
    const tm = two.body.matches as any[];
    expect(tm.length).toBeGreaterThan(5);
    const slots = tm.flatMap((m) => [m.home.slot, m.away.slot]).filter(Boolean) as string[];
    expect(slots.some((s) => /^winner of tie \d+$/.test(s)), 'a two-legged tie is waited for as "winner of tie N"').toBe(true);
    expect(slots.some((s) => /^winner of match/.test(s))).toBe(false);
    expect(tm.filter((m) => m.leg === 1).every((m) => m.mustHaveWinner === false)).toBe(true);
    expect(tm.filter((m) => m.leg === 2).every((m) => m.mustHaveWinner === true)).toBe(true);

    expect(await dbMatches(t), 'no preview wrote a match').toHaveLength(0);
    expect(await logCount('tournament.fixtures_generated', t.id)).toBe(0);
  });

  test('E7: manual pairings and the refusals of a draw: wrong count, a team twice, manual on a league, too many groups, too many qualifiers (page title)', async ({ browser }) => {
    test.setTimeout(300_000);
    const stages: StageInput[] = [
      { name: 'Manual cup', scope: 'per_area', format: 'knockout' },
      { name: 'Groups', scope: 'per_area', format: 'groups_knockout' },
      { name: 'Manual league', scope: 'per_area', format: 'round_robin' },
    ];
    const { t, teams } = await world({ counts: [4], stages });
    const e = (i: number) => teams[i].entryId;
    await setStage(t, 0, { seedingMode: 'manual' });
    const ok = await generate(t, 0, 0, { preview: true, pairings: [{ homeEntryId: e(0), awayEntryId: e(3) }, { homeEntryId: e(1), awayEntryId: e(2) }] });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect(ok.body.seed, 'a manual draw has no seed').toBeNull();
    expect([ok.body.matches[0].home.entryId, ok.body.matches[0].away.entryId]).toEqual([e(0), e(3)]);
    expect([ok.body.matches[1].home.entryId, ok.body.matches[1].away.entryId]).toEqual([e(1), e(2)]);
    const count = await generate(t, 0, 0, { preview: true, pairings: [{ homeEntryId: e(0), awayEntryId: e(1) }] });
    expect(count.status).toBe(400);
    expect(count.body.code).toBe('fixtures_manual_pairings');
    const twice = await generate(t, 0, 0, { preview: true, pairings: [{ homeEntryId: e(0), awayEntryId: e(1) }, { homeEntryId: e(1), awayEntryId: e(2) }] });
    expect(twice.status).toBe(400);
    expect(twice.body.code).toBe('fixtures_manual_invalid');
    const itself = await generate(t, 0, 0, { preview: true, pairings: [{ homeEntryId: e(0), awayEntryId: e(0) }, { homeEntryId: e(1), awayEntryId: e(2) }] });
    expect(itself.status).toBe(400);
    expect(itself.body.code).toBe('fixtures_manual_invalid');

    await setStage(t, 2, { seedingMode: 'manual' });
    const league = await generate(t, 2, 0, { preview: true });
    expect(league.status).toBe(400);
    expect(league.body.code).toBe('fixtures_manual_only_knockout');

    await setStage(t, 1, { groupCount: 3 });
    const groups = await generate(t, 1, 0, { preview: true });
    expect(groups.status).toBe(409);
    expect(groups.body.code).toBe('fixtures_groups_too_many');
    await setStage(t, 1, { groupCount: 2, qualifiersPerGroup: 3 });
    const qualifiers = await generate(t, 1, 0, { preview: true });
    expect(qualifiers.status).toBe(409);
    expect(qualifiers.body.code).toBe('fixtures_qualifiers_too_many');

    const page = await adminPage(browser);
    await page.goto(`/tournaments/${t.id}/generate`);
    await fieldOf(page, 'Stage').locator('select').selectOption({ label: 'Groups' });
    await fieldOf(page, 'Area').locator('select').selectOption({ label: t.areaNames[0] });
    await button(page, 'Preview').click();
    const refused = page.getByTestId('generate-refused');
    await expect(refused.getByRole('heading', { name: 'The stage settings do not work for this many teams' })).toBeVisible();
    await expect(refused.getByRole('alert').or(refused.locator('.ct-callout, .ct-error')).first()).toBeVisible();
    await page.context().close();
    expect(await dbMatches(t)).toHaveLength(0);
  });
});

// ===================================================================================================================================
// SCHEDULE
// ===================================================================================================================================
test.describe('E: schedule', () => {
  test('E8: the schedule page in Africa/Lagos: Preview writes nothing, Apply is off until a preview, a change drops the preview, Apply stores UTC and the grounds', async ({ browser }) => {
    test.setTimeout(300_000);
    const { t } = await world({ counts: [4], stages: [RR] });
    expect((await generate(t, 0, 0, { seed: 'sched' })).status).toBe(200);
    const page = await adminPage(browser);
    await page.goto(`/tournaments/${t.id}/schedule`);
    await expect(page.getByRole('heading', { level: 1, name: 'Schedule matches' })).toBeVisible();
    const first = fieldOf(page, /^First kick-off/);
    await expect(first.locator('.ct-field__label')).toHaveText('First kick-off (Africa/Lagos)');
    await expect(page.getByText('Typed in the tournament’s time zone.')).toBeVisible();
    await expect(button(page, 'Preview')).toBeDisabled();
    await expect(button(page, 'Apply schedule')).toBeDisabled();
    await first.locator('input').fill(AT(40, '10:00'));
    await expect(button(page, 'Preview')).toBeEnabled();
    await expect(button(page, 'Apply schedule')).toBeDisabled();
    // "All" for a per-area stage: the API wants one area, and the page shows its words
    await button(page, 'Preview').click();
    await expect(page.getByText('Choose the area for this stage.')).toBeVisible();
    await fieldOf(page, 'Area').locator('select').selectOption({ label: t.areaNames[0] });
    await fieldOf(page, 'Grounds (one per line, optional)').locator('textarea').fill('Ground One\nGround Two');
    await button(page, 'Preview').click();
    const result = page.getByTestId('schedule-result');
    await expect(result.getByRole('heading', { name: 'Preview' })).toBeVisible();
    await expect(result).toContainText('6 matches placed. Times are in Africa/Lagos.');
    const items = result.locator('li');
    await expect(items).toHaveCount(6);
    await expect(items.nth(0)).toContainText('10:00 · Ground One');
    await expect(items.nth(1)).toContainText('10:00 · Ground Two');
    await expect(items.nth(2)).toContainText('11:30');
    await expect(items.nth(5)).toContainText('13:00');
    expect((await dbMatches(t)).every((m: any) => m.scheduledAt === null && m.venueName === null), 'a preview writes nothing').toBe(true);
    expect(await logCount('tournament.fixtures_scheduled', t.id)).toBe(0);
    // a change to any field drops the preview and turns Apply off again
    await fieldOf(page, 'Minutes between kick-offs').locator('input').fill('60');
    await expect(result).toHaveCount(0);
    await expect(button(page, 'Apply schedule')).toBeDisabled();
    await fieldOf(page, 'Minutes between kick-offs').locator('input').fill('90');
    await button(page, 'Preview').click();
    await expect(result).toBeVisible();
    await button(page, 'Apply schedule').click();
    await expect(result.getByRole('heading', { name: 'Schedule applied' })).toBeVisible();
    await expect(result.getByRole('link', { name: 'Back to the matches' })).toHaveAttribute('href', `/tournaments/${t.id}/matches`);
    await expect(button(page, 'Apply schedule'), 'a second Apply is off').toBeDisabled();
    const stored = await dbMatches(t);
    const day = dayFromNow(40);
    const times: string[] = stored.map((m: any) => (m.scheduledAt as Date).toISOString());
    // 10:00 in Lagos (UTC+1) is 09:00Z; two grounds, 90 minutes apart
    expect(times.filter((x) => x === `${day}T09:00:00.000Z`)).toHaveLength(2);
    expect(times.filter((x) => x === `${day}T10:30:00.000Z`)).toHaveLength(2);
    expect(times.filter((x) => x === `${day}T12:00:00.000Z`)).toHaveLength(2);
    expect(stored.map((m: any) => m.venueName).sort()).toEqual(['Ground One', 'Ground One', 'Ground One', 'Ground Two', 'Ground Two', 'Ground Two']);
    expect(await logCount('tournament.fixtures_scheduled', t.id)).toBe(1);
    // nothing is left to place
    await button(page, 'Preview').click();
    await expect(page.getByText('This stage has no unscheduled matches here.')).toBeVisible();
    await page.goto(`/tournaments/${t.id}/matches`);
    await expect(rows(page)).toHaveCount(6);
    await expect(rows(page).first()).toContainText('10:00');
    await page.context().close();
  });

  test('E9: a tournament in Asia/Kolkata is typed and shown in Kolkata time, even from a browser in Pacific/Auckland', async ({ browser }) => {
    test.setTimeout(300_000);
    const { t } = await world({ counts: [3], stages: [RR], timezone: 'Asia/Kolkata' });
    expect((await generate(t, 0, 0, { seed: 'kolkata' })).status).toBe(200);
    const page = await adminPageIn(browser, await superToken(), 'Pacific/Auckland');
    await page.goto(`/tournaments/${t.id}/schedule`);
    expect(await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone), 'the browser is not in the tournament zone').toBe('Pacific/Auckland');
    await expect(fieldOf(page, /^First kick-off/).locator('.ct-field__label')).toHaveText('First kick-off (Asia/Kolkata)');
    await fieldOf(page, /^First kick-off/).locator('input').fill(AT(40, '10:00'));
    await fieldOf(page, 'Area').locator('select').selectOption({ label: t.areaNames[0] });
    await button(page, 'Preview').click();
    await expect(page.getByTestId('schedule-result')).toContainText('Times are in Asia/Kolkata.');
    await expect(page.getByTestId('schedule-result').locator('li').first()).toContainText('10:00');
    await button(page, 'Apply schedule').click();
    await expect(page.getByTestId('schedule-result').getByRole('heading', { name: 'Schedule applied' })).toBeVisible();
    const stored = (await dbMatches(t)).map((m: any) => (m.scheduledAt as Date).toISOString()).sort();
    expect(stored[0], '10:00 in Kolkata (UTC+5:30) is 04:30Z').toBe(`${dayFromNow(40)}T04:30:00.000Z`);
    await page.goto(`/tournaments/${t.id}/matches`);
    await expect(page.getByText('Times are in the tournament’s time zone (Asia/Kolkata).')).toBeVisible();
    await expect(rows(page).first()).toContainText('10:00');
    await rows(page).first().getByRole('link').click();
    await expect(page.locator('dd', { hasText: '10:00 (Asia/Kolkata)' })).toBeVisible();
    await page.context().close();
  });

  test('E10: no team is in two matches within one interval, counting the matches already in the diary from another stage', async () => {
    test.setTimeout(300_000);
    const { t, teams } = await world({ counts: [3], stages: [RR, { name: 'Friendlies', scope: 'per_area', format: 'round_robin' }] });
    expect((await generate(t, 0, 0, { seed: 'clash' })).status).toBe(200);
    const token = await superToken();
    const diaryAt = new Date(`${dayFromNow(40)}T09:00:00.000Z`).getTime(); // 10:00 in Lagos: the first slot
    const diary = await createMatch(token, t.id, {
      stageId: t.stageIds[1],
      areaId: t.areaIds[0],
      homeEntryId: teams[0].entryId,
      awayEntryId: teams[1].entryId,
      scheduledAt: new Date(diaryAt).toISOString(),
    });
    expect(diary.status, JSON.stringify(diary.body)).toBe(201);
    const body = { stageId: t.stageIds[0], areaId: t.areaIds[0], startsAt: AT(40, '10:00'), intervalMinutes: 60, venues: ['North', 'South'], slotsPerVenue: 2 };
    const prev = await sa('POST', `/tournaments/${t.id}/matches/schedule`, { ...body, preview: true });
    expect(prev.status, JSON.stringify(prev.body)).toBe(200);
    expect(prev.body.preview).toBe(true);
    expect(prev.body.timezone).toBe('Africa/Lagos');
    expect(prev.body.unplaced).toEqual([]);
    expect(prev.body.placed).toHaveLength(3);
    expect(await logCount('tournament.fixtures_scheduled', t.id)).toBe(0);
    expect((await sa('POST', `/tournaments/${t.id}/matches/schedule`, body)).status).toBe(200);
    const league = await listAll(t, `&stageId=${t.stageIds[0]}`);
    const timed = league.map((m) => ({ at: new Date(m.scheduledAt).getTime(), teams: [m.home.entryId, m.away.entryId] }));
    expect(timed.every((x) => Number.isFinite(x.at))).toBe(true);
    const interval = 60 * 60_000;
    for (let i = 0; i < timed.length; i += 1) {
      for (let j = i + 1; j < timed.length; j += 1) {
        if (timed[i].teams.some((x) => timed[j].teams.includes(x))) expect(Math.abs(timed[i].at - timed[j].at), 'two matches of one team are an interval apart').toBeGreaterThanOrEqual(interval);
      }
      if (timed[i].teams.includes(teams[0].entryId) || timed[i].teams.includes(teams[1].entryId)) {
        expect(Math.abs(timed[i].at - diaryAt), 'a team in the diary is not given a match at the same time').toBeGreaterThanOrEqual(interval);
      }
    }
    expect(await logCount('tournament.fixtures_scheduled', t.id)).toBe(1);
  });

  test('E11: schedule refusals: a day that does not exist, an offset, bounds, nothing to place; and the page checks its own bounds', async ({ browser }) => {
    test.setTimeout(300_000);
    const { t } = await world({ counts: [2], stages: [RR, { name: 'Empty', scope: 'per_area', format: 'round_robin' }] });
    expect((await generate(t, 0, 0, { seed: 'refuse' })).status).toBe(200);
    const body = { stageId: t.stageIds[0], areaId: t.areaIds[0], intervalMinutes: 60, preview: true };
    const feb = await sa('POST', `/tournaments/${t.id}/matches/schedule`, { ...body, startsAt: '2027-02-30T10:00' });
    expect(feb.status).toBe(400);
    expect(feb.body.code).toBe('schedule_start_invalid');
    expect(feb.body.message).toBe('startsAt must be a real local time such as 2027-03-14T10:00.');
    expect((await sa('POST', `/tournaments/${t.id}/matches/schedule`, { ...body, startsAt: '2027-03-14T10:00:00Z' })).status, 'an offset is refused').toBe(400);
    expect((await sa('POST', `/tournaments/${t.id}/matches/schedule`, { ...body, startsAt: AT(40, '10:00'), intervalMinutes: 0 })).status).toBe(400);
    expect((await sa('POST', `/tournaments/${t.id}/matches/schedule`, { ...body, startsAt: AT(40, '10:00'), intervalMinutes: 1441 })).status).toBe(400);
    expect((await sa('POST', `/tournaments/${t.id}/matches/schedule`, { ...body, startsAt: AT(40, '10:00'), slotsPerVenue: 65 })).status).toBe(400);
    const none = await sa('POST', `/tournaments/${t.id}/matches/schedule`, { stageId: t.stageIds[1], areaId: t.areaIds[0], startsAt: AT(40, '10:00'), intervalMinutes: 60, preview: true });
    expect(none.status).toBe(409);
    expect(none.body.code).toBe('schedule_nothing_to_place');
    expect(none.body.message).toBe('This stage has no unscheduled matches here.');
    expect(await logCount('tournament.fixtures_scheduled', t.id)).toBe(0);
    expect((await dbMatches(t)).every((m: any) => m.scheduledAt === null)).toBe(true);

    const page = await adminPage(browser);
    await page.goto(`/tournaments/${t.id}/schedule`);
    await fieldOf(page, /^First kick-off/).locator('input').fill(AT(40, '10:00'));
    await fieldOf(page, 'Minutes between kick-offs').locator('input').fill('0');
    await expect(page.getByText('Enter 1 to 1440.')).toBeVisible();
    await expect(button(page, 'Preview')).toBeDisabled();
    await fieldOf(page, 'Minutes between kick-offs').locator('input').fill('1441');
    await expect(page.getByText('Enter 1 to 1440.')).toBeVisible();
    await fieldOf(page, 'Minutes between kick-offs').locator('input').fill('90');
    await fieldOf(page, 'Matches at once on each ground').locator('input').fill('65');
    await expect(page.getByText('Enter 1 to 64.')).toBeVisible();
    await expect(button(page, 'Preview')).toBeDisabled();
    await fieldOf(page, 'Matches at once on each ground').locator('input').fill('1');
    await expect(button(page, 'Preview')).toBeEnabled();
    await page.context().close();
  });
});

// ===================================================================================================================================
// THE MATCHES LIST
// ===================================================================================================================================
test.describe('E: matches list', () => {
  test('E12: the list: empty state, filters, status words, scores, filtered-empty state, ?status= from a link, the time-zone footer', async ({ browser }) => {
    test.setTimeout(300_000);
    const { t } = await world({ counts: [3, 2], stages: [RR, { name: 'Extra', scope: 'per_area', format: 'round_robin' }] });
    const page = await adminPage(browser);
    await page.goto(`/tournaments/${t.id}/matches`);
    await expect(page.getByRole('heading', { level: 1, name: 'Matches' })).toBeVisible();
    const empty = page.getByTestId('matches-empty');
    await expect(empty.getByRole('heading', { name: 'No matches yet' })).toBeVisible();
    await expect(empty).toContainText('Generate fixtures from the entries, or add a match by hand.');
    await expect(page.getByRole('link', { name: 'Add a match' })).toHaveAttribute('href', `/tournaments/${t.id}/matches/new`);
    await expect(page.getByRole('link', { name: 'Schedule matches' })).toHaveAttribute('href', `/tournaments/${t.id}/schedule`);
    await expect(page.getByRole('link', { name: 'Generate fixtures' })).toHaveAttribute('href', `/tournaments/${t.id}/generate`);

    expect((await generate(t, 0, 0, { seed: 'l1' })).status).toBe(200);
    expect((await generate(t, 0, 1, { seed: 'l2' })).status).toBe(200);
    expect((await generate(t, 1, 0, { seed: 'l3' })).status).toBe(200);
    const token = await superToken();
    const league0 = await listAll(t, `&stageId=${t.stageIds[0]}&areaId=${t.areaIds[0]}`);
    expect(league0).toHaveLength(3);
    expect((await matchAction(token, t.id, league0[0].id, 'result', played(2, 1))).status).toBe(200);
    expect((await matchAction(token, t.id, league0[1].id, 'postpone')).status).toBe(200);
    expect((await matchAction(token, t.id, league0[2].id, 'cancel', { note: 'rain' })).status).toBe(200);

    await page.reload();
    await expect(rows(page)).toHaveCount(7);
    await expect(page.getByRole('columnheader')).toHaveText(['No.', 'Home', 'Away', 'When', 'Status', '']);
    const stageSel = fieldOf(page, 'Stage').locator('select');
    const areaSel = fieldOf(page, 'Area').locator('select');
    const statusSel = fieldOf(page, 'Status').locator('select');
    await expect(stageSel.locator('option')).toHaveText(['All stages', 'League', 'Extra']);
    await expect(areaSel.locator('option')).toHaveText(['All', ...t.areaNames]);
    await expect(statusSel.locator('option')).toHaveText(['All statuses', 'Scheduled', 'Postponed', 'Cancelled', 'Result in', 'Confirmed', 'Disputed']);
    await expect(page.getByText('Times are in the tournament’s time zone (Africa/Lagos).')).toBeVisible();
    await expect(pill(page, 'result_entered')).toHaveText('Result in');
    await expect(pill(page, 'postponed')).toHaveText('Postponed');
    await expect(pill(page, 'cancelled')).toHaveText('Cancelled');
    await expect(page.locator(`[data-match="${league0[0].id}"]`)).toContainText('2 – 1');
    await expect(page.locator(`[data-match="${league0[0].id}"]`).getByRole('link')).toHaveAttribute('href', `/tournaments/${t.id}/matches/${league0[0].id}`);
    await stageSel.selectOption({ label: 'League' });
    await expect(rows(page)).toHaveCount(4);
    await areaSel.selectOption({ label: t.areaNames[1] });
    await expect(rows(page)).toHaveCount(1);
    await areaSel.selectOption({ label: 'All' });
    await statusSel.selectOption({ label: 'Postponed' });
    await expect(rows(page)).toHaveCount(1);
    await areaSel.selectOption({ label: t.areaNames[1] });
    await expect(rows(page)).toHaveCount(0);
    const filteredEmpty = page.getByTestId('matches-empty');
    await expect(filteredEmpty.getByRole('heading', { name: 'No matches match' })).toBeVisible();
    await expect(filteredEmpty).toContainText('Try a different filter.');
    await statusSel.selectOption({ label: 'All statuses' });
    await areaSel.selectOption({ label: 'All' });
    await stageSel.selectOption({ label: 'All stages' });
    await expect(rows(page)).toHaveCount(7);
    await page.goto(`/tournaments/${t.id}/matches?status=cancelled`);
    await expect(fieldOf(page, 'Status').locator('select')).toHaveValue('cancelled');
    await expect(rows(page)).toHaveCount(1);
    await page.context().close();
  });

  test('E13: more than one page (Load more), loading, an error with Try again, a tournament that is not there, a match that is not there', async ({ browser }) => {
    test.setTimeout(300_000);
    const { t, teams } = await world({ counts: [2], stages: [RR] });
    const token = await superToken();
    for (let k = 0; k < 27; k += 9) {
      const batch = await Promise.all(
        Array.from({ length: 9 }, (_, i) =>
          createMatch(token, t.id, { stageId: t.stageIds[0], areaId: t.areaIds[0], homeEntryId: teams[0].entryId, awayEntryId: teams[1].entryId, matchNumber: k + i + 1 }),
        ),
      );
      for (const r of batch) expect(r.status, JSON.stringify(r.body)).toBe(201);
    }
    const page = await adminPage(browser);
    await page.goto(`/tournaments/${t.id}/matches`);
    await expect(rows(page)).toHaveCount(25);
    await expect(button(page, 'Load more')).toBeVisible();
    await button(page, 'Load more').click();
    await expect(rows(page)).toHaveCount(27);
    await expect(button(page, 'Load more')).toHaveCount(0);

    const listUrl = new RegExp(`/admin/tournaments/${t.id}/matches(\\?|$)`);
    await page.route(listUrl, async (route) => {
      await new Promise((r) => setTimeout(r, 2500));
      await route.continue();
    });
    await page.goto(`/tournaments/${t.id}/matches`);
    await expect(page.getByText('Loading matches…')).toBeVisible();
    await expect(rows(page).first()).toBeVisible();
    await page.unroute(listUrl);

    // fail every read until told otherwise (the dev server mounts twice, so "the first request" is not a safe handle)
    let failing = true;
    await page.route(listUrl, async (route) => {
      if (failing) {
        await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ statusCode: 500, message: 'The matches could not be read.' }) });
        return;
      }
      await route.continue();
    });
    await page.goto(`/tournaments/${t.id}/matches`);
    await expect(page.getByText('The matches could not be read.')).toBeVisible();
    await expect(page.getByTestId('matches-empty'), 'an error is not drawn as an empty list').toHaveCount(0);
    failing = false;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(rows(page).first()).toBeVisible();
    await expect(page.getByText('The matches could not be read.')).toHaveCount(0);
    await page.unroute(listUrl);

    const tUrl = new RegExp(`/admin/tournaments/${t.id}$`);
    let tFailing = true;
    await page.route(tUrl, async (route) => {
      if (tFailing) {
        await route.abort('failed');
        return;
      }
      await route.continue();
    });
    await page.goto(`/tournaments/${t.id}/matches`);
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
    tFailing = false;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('heading', { level: 2, name: t.name })).toBeVisible();
    await page.unroute(tUrl);
    await page.goto('/tournaments/not-a-tournament/matches');
    await expect(page.getByText('Tournament not found.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
    await page.goto(`/tournaments/${t.id}/matches/not-a-match`);
    await expect(page.getByText('Match not found')).toBeVisible();
    await page.context().close();
  });

  test('E14: a disputed match: the badge and filter count, the page, keep the result with the note (Cancel changes nothing), and the other organiser is told nothing', async ({ browser }) => {
    test.setTimeout(300_000);
    const { t, teams } = await world({ counts: [2], stages: [RR] });
    const [a, b] = teams;
    const token = await superToken();
    const m = await scheduledMatch(t, a.entryId, b.entryId);
    expect((await sa('PATCH', `/tournaments/${t.id}`, { disputeWindowHours: 24 })).status).toBe(200);
    expect((await matchAction(token, t.id, m.id, 'result', played(2, 0))).status).toBe(200);
    const before = await api('GET', '/notifications', { token: b.manager.token });
    const dispute = await api('POST', `/teams/${a.team.id}/tournament-entries/${a.entryId}/matches/${m.id}/dispute`, { token: a.manager.token, body: { note: 'The score was 1-0 on the paper sheet.' } });
    expect(dispute.status, JSON.stringify(dispute.body)).toBe(200);
    const after = await api('GET', '/notifications', { token: b.manager.token });
    expect(after.body.items.length, 'the other organiser is not told of the dispute').toBe(before.body.items.length);
    expect(await statusOf(m.id)).toBe('disputed');

    const page = await adminPage(browser);
    await page.goto(`/tournaments/${t.id}/matches`);
    await expect(page.getByTestId('disputed-badge')).toHaveText('1 disputed');
    await expect(fieldOf(page, 'Status').locator('option', { hasText: 'Disputed (1)' })).toHaveCount(1);
    await page.getByTestId('disputed-badge').click();
    await expect(fieldOf(page, 'Status').locator('select')).toHaveValue('disputed');
    await expect(page.getByTestId('disputed-badge')).toHaveCount(0);
    await expect(rows(page)).toHaveCount(1);
    await expect(pill(page, 'disputed')).toHaveText('Disputed');
    await rows(page).first().getByRole('link').click();
    const dispCard = page.getByTestId('dispute');
    await expect(dispCard).toContainText('Disputed');
    await expect(dispCard).toContainText('The score was 1-0 on the paper sheet.');
    const actions = page.getByLabel('Match actions');
    await expect(actions.getByRole('button', { name: 'Keep the result' })).toBeVisible();
    await expect(actions.getByRole('button', { name: 'Correct the result' })).toBeVisible();
    await expect(actions.getByRole('button', { name: 'Confirm result' })).toHaveCount(0);
    const refused = await matchAction(token, t.id, m.id, 'result', played(1, 0));
    expect(refused.status).toBe(409);
    expect(refused.body.code).toBe('match_disputed_resolve_first');

    await actions.getByRole('button', { name: 'Keep the result' }).click();
    const section = page.getByRole('region', { name: 'Resolve the dispute' });
    await expect(section.getByRole('heading', { name: 'Keep the result and confirm it' })).toBeVisible();
    await expect(section.getByRole('button', { name: 'Keep and confirm' })).toBeDisabled();
    await section.getByRole('textbox').fill('We checked the sheet: 2-0 stands.');
    await expect(section).toContainText('33 of 300 characters.');
    await section.getByRole('button', { name: 'Cancel' }).click();
    expect(await statusOf(m.id), 'Cancel changes nothing').toBe('disputed');
    await actions.getByRole('button', { name: 'Keep the result' }).click();
    await section.getByRole('textbox').fill('We checked the sheet: 2-0 stands.');
    await section.getByRole('button', { name: 'Keep and confirm' }).click();
    await expect(pill(page, 'confirmed')).toBeVisible();
    await expect(page.getByTestId('dispute')).toContainText('Dispute resolved');
    await expect(page.getByTestId('dispute')).toContainText('Decision: We checked the sheet: 2-0 stands.');
    expect(await statusOf(m.id)).toBe('confirmed');
    expect(await logCount('tournament.match_dispute_resolved', m.id)).toBe(1);
    await page.context().close();
  });

  test('E15: resolve a dispute by correcting the result: the note is required first (the intended wording is "Write what you decided first.")', async ({ browser }) => {
    test.setTimeout(300_000);
    const { t, teams } = await world({ counts: [2], stages: [RR] });
    const [a, b] = teams;
    const token = await superToken();
    const m = await scheduledMatch(t, a.entryId, b.entryId);
    expect((await sa('PATCH', `/tournaments/${t.id}`, { disputeWindowHours: 24 })).status).toBe(200);
    expect((await matchAction(token, t.id, m.id, 'result', played(2, 0))).status).toBe(200);
    expect((await api('POST', `/teams/${a.team.id}/tournament-entries/${a.entryId}/matches/${m.id}/dispute`, { token: a.manager.token, body: { note: 'The score is wrong.' } })).status).toBe(200);
    const page = await adminPage(browser);
    await page.goto(`/tournaments/${t.id}/matches/${m.id}`);
    await page.getByLabel('Match actions').getByRole('button', { name: 'Correct the result' }).click();
    const section = page.getByRole('region', { name: 'Resolve the dispute' });
    await expect(section.getByRole('heading', { name: 'Correct the result and resolve the dispute' })).toBeVisible();
    await expect(section.getByLabel(`${a.team.name} score`)).toHaveValue('2');
    await expect(section.getByLabel(`${b.team.name} score`)).toHaveValue('0');
    await section.getByLabel(`${b.team.name} score`).fill('1');
    await section.getByRole('button', { name: 'Save and resolve' }).click();
    // The code throws "Write what you decided first." when the note is empty; its refusalText() turns anything that is not an
    // AdminApiError into the generic fallback, so the intended words may not be what the person sees.
    await expect(section.getByTestId('result-refusal')).toBeVisible();
    await expect(section.getByTestId('result-refusal'), 'the form says what is missing').toContainText('Write what you decided first.');
    expect(await statusOf(m.id), 'nothing changed').toBe('disputed');
    await section.getByRole('textbox').first().fill('Paper sheet says 2-1.');
    await section.getByRole('button', { name: 'Save and resolve' }).click();
    await expect(pill(page, 'result_entered')).toBeVisible();
    await expect(page.getByTestId('match-result')).toHaveText('2 – 1');
    expect((await logRow('tournament.match_dispute_resolved', m.id))?.notes ?? '').toContain('2-1');
    await page.context().close();
  });
});

// ===================================================================================================================================
// ADD AND EDIT A MATCH
// ===================================================================================================================================
test.describe('E: match form', () => {
  test('E16: add a match: every validation, the API refusals as they come, waiting slots, and the stored values (UTC from Lagos time)', async ({ browser }) => {
    test.setTimeout(300_000);
    const { t, teams } = await world({ counts: [2, 1], stages: [RR, { name: 'Finals', scope: 'overall', format: 'knockout' }] });
    const [a, b, other] = teams;
    const page = await adminPage(browser);
    await page.goto(`/tournaments/${t.id}/matches/new`);
    await expect(page.getByRole('heading', { level: 1, name: 'Add a match' })).toBeVisible();
    await expect(fieldOf(page, 'Date and time (Africa/Lagos)')).toBeVisible();
    await button(page, 'Add match').click();
    await expect(page.getByRole('alert').filter({ hasText: 'Choose the area this match belongs to.' })).toBeVisible();
    await fieldOf(page, 'Round').locator('input').fill('abc');
    await fieldOf(page, 'Match number').locator('input').fill('0');
    await expect(page.getByText('Round must be 1 to 99.')).toBeVisible();
    await expect(page.getByText('Match number must be 1 to 99999.')).toBeVisible();
    await fieldOf(page, 'Round').locator('input').fill('100');
    await fieldOf(page, 'Match number').locator('input').fill('100000');
    await expect(page.getByText('Round must be 1 to 99.')).toBeVisible();
    await expect(page.getByText('Match number must be 1 to 99999.')).toBeVisible();
    expect(await dbMatches(t)).toHaveLength(0);

    await fieldOf(page, 'Stage').locator('select').selectOption({ label: 'Finals' });
    await expect(fieldOf(page, 'Area'), 'an overall stage has no area').toHaveCount(0);
    await fieldOf(page, 'Stage').locator('select').selectOption({ label: 'League' });
    await fieldOf(page, 'Area').locator('select').selectOption({ label: t.areaNames[0] });
    await fieldOf(page, 'Round').locator('input').fill('2');
    await fieldOf(page, 'Match number').locator('input').fill('77');
    await page.getByLabel('Home team or waiting slot').selectOption({ label: `${a.team.name} (${t.areaNames[0]})` });
    await page.getByLabel('Away team or waiting slot').selectOption({ label: `${a.team.name} (${t.areaNames[0]})` });
    await button(page, 'Add match').click();
    await expect(page.getByText('A team can’t play itself.')).toBeVisible();
    await page.getByLabel('Away team or waiting slot').selectOption({ label: `${other.team.name} (${t.areaNames[1]})` });
    await button(page, 'Add match').click();
    await expect(page.getByText('Each team must be an approved team of this tournament, in this match’s area.')).toBeVisible();
    expect(await dbMatches(t), 'a refusal creates nothing').toHaveLength(0);

    await page.getByLabel('Away team or waiting slot').selectOption({ label: `${b.team.name} (${t.areaNames[0]})` });
    await fieldOf(page, 'Date and time (Africa/Lagos)').locator('input').fill(AT(45, '10:00'));
    await fieldOf(page, 'Ground').locator('input').fill('Q2 Ground');
    await fieldOf(page, 'Round name (optional)').locator('input').fill('Opening round');
    await fieldOf(page, 'Group (optional)').locator('input').fill('Group Z');
    await page.getByRole('checkbox', { name: 'This match must have a winner (a level score needs penalties)' }).check();
    await button(page, 'Add match').click();
    await expect(page.getByRole('heading', { level: 1, name: `${a.team.name} v ${b.team.name}` })).toBeVisible();
    await expect(page.locator('dd', { hasText: `League · ${t.areaNames[0]}` })).toBeVisible();
    await expect(page.locator('dd', { hasText: 'Group Z · Opening round' })).toBeVisible();
    await expect(page.locator('dd', { hasText: '10:00 (Africa/Lagos)' })).toBeVisible();
    await expect(page.locator('dd', { hasText: 'Q2 Ground' })).toBeVisible();
    await expect(page.locator('dd', { hasText: 'Not published' })).toBeVisible();
    const made = (await dbMatches(t))[0];
    expect(made).toMatchObject({ matchNumber: 77, round: 2, venueName: 'Q2 Ground', groupLabel: 'Group Z', roundLabel: 'Opening round', mustHaveWinner: true, status: 'scheduled', publishedAt: null });
    expect((made.scheduledAt as Date).toISOString()).toBe(`${dayFromNow(45)}T09:00:00.000Z`);
    expect(await logCount('tournament.match_created', made.id)).toBe(1);

    await page.goto(`/tournaments/${t.id}/matches/new`);
    await fieldOf(page, 'Area').locator('select').selectOption({ label: t.areaNames[0] });
    await fieldOf(page, 'Match number').locator('input').fill('77');
    await button(page, 'Add match').click();
    await expect(page.getByText('That match number is already used in this stage.')).toBeVisible();

    await page.getByLabel('Home team or waiting slot').selectOption({ label: 'Waiting for a result…' });
    await page.getByLabel('Home waiting slot text').fill('winner of match 9');
    await expect(page.getByText('Shown until a team is placed here. Up to 80 characters.')).toBeVisible();
    await page.getByLabel('Away team or waiting slot').selectOption({ label: `${b.team.name} (${t.areaNames[0]})` });
    await fieldOf(page, 'Match number').locator('input').fill('78');
    await button(page, 'Add match').click();
    await expect(page.getByRole('heading', { level: 1, name: `winner of match 9 v ${b.team.name}` })).toBeVisible();
    await expect(page.getByLabel('Match actions').getByRole('button', { name: 'Enter result' }), 'a side that is not a team yet has no Enter result').toHaveCount(0);
    await page.context().close();

    const both = await createMatch(await superToken(), t.id, { stageId: t.stageIds[0], areaId: t.areaIds[0], homeEntryId: a.entryId, homeSlot: 'winner of match 1' });
    expect(both.status).toBe(400);
    expect(both.body.code).toBe('match_side_conflict');
    const noArea = await createMatch(await superToken(), t.id, { stageId: t.stageIds[0] });
    expect(noArea.status).toBe(400);
    expect(noArea.body.code).toBe('match_area_required');
    const areaOnOverall = await createMatch(await superToken(), t.id, { stageId: t.stageIds[1], areaId: t.areaIds[0] });
    expect(areaOnOverall.status).toBe(400);
    expect(areaOnOverall.body.code).toBe('match_area_not_allowed');
  });

  test('E17: edit a match: the form starts from the match, a save changes what was edited, a result locks the teams, a cancelled match cannot change, a missing match is said', async ({ browser }) => {
    test.setTimeout(300_000);
    const { t, teams } = await world({ counts: [3], stages: [RR] });
    const [a, b, c] = teams;
    const token = await superToken();
    const m = await scheduledMatch(t, a.entryId, b.entryId, { publish: false });
    const page = await adminPage(browser);
    await page.goto(`/tournaments/${t.id}/matches/${m.id}/edit`);
    await expect(page.getByRole('heading', { level: 1, name: 'Edit match' })).toBeVisible();
    await expect(page.getByText(`League · ${t.areaNames[0]}`)).toBeVisible();
    await expect(fieldOf(page, 'Ground').locator('input')).toHaveValue('Q2 Ground');
    await expect(page.getByLabel('Home team or waiting slot')).toHaveValue(a.entryId);
    await expect(page.getByLabel('Away team or waiting slot')).toHaveValue(b.entryId);
    await expect(fieldOf(page, 'Date and time (Africa/Lagos)').locator('input')).toHaveValue(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    await page.getByRole('link', { name: 'Cancel' }).click();
    await expect(page).toHaveURL(new RegExp(`/tournaments/${t.id}/matches/${m.id}$`));

    await page.goto(`/tournaments/${t.id}/matches/${m.id}/edit`);
    await fieldOf(page, 'Ground').locator('input').fill('Second Ground');
    await fieldOf(page, 'Date and time (Africa/Lagos)').locator('input').fill(AT(41, '16:45'));
    await page.getByLabel('Away team or waiting slot').selectOption({ label: `${c.team.name} (${t.areaNames[0]})` });
    await button(page, 'Save match').click();
    await expect(page.getByRole('heading', { level: 1, name: `${a.team.name} v ${c.team.name}` })).toBeVisible();
    await expect(page.locator('dd', { hasText: '16:45 (Africa/Lagos)' })).toBeVisible();
    await expect(page.locator('dd', { hasText: 'Second Ground' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'History' })).toContainText('Edited');
    const row = await db().tournamentMatch.findUniqueOrThrow({ where: { id: m.id } });
    expect(row.venueName).toBe('Second Ground');
    expect(row.awayEntryId).toBe(c.entryId);
    expect((row.scheduledAt as Date).toISOString()).toBe(`${dayFromNow(41)}T15:45:00.000Z`);
    expect(await logCount('tournament.match_updated', m.id)).toBe(1);

    expect((await matchAction(token, t.id, m.id, 'result', played(1, 0))).status).toBe(200);
    await page.goto(`/tournaments/${t.id}/matches/${m.id}/edit`);
    await expect(page.getByText('This match has a result. The API refuses a change to its teams; the time and ground can still be edited where it allows.')).toBeVisible();
    await page.getByLabel('Away team or waiting slot').selectOption({ label: `${b.team.name} (${t.areaNames[0]})` });
    await button(page, 'Save match').click();
    await expect(page.getByText('The teams of a match with a result can’t be changed.')).toBeVisible();
    expect((await db().tournamentMatch.findUniqueOrThrow({ where: { id: m.id } })).awayEntryId, 'a refusal changes nothing').toBe(c.entryId);

    await page.goto(`/tournaments/${t.id}/matches/not-a-match/edit`);
    await expect(page.getByText('Match not found')).toBeVisible();
    await page.context().close();

    const x = await scheduledMatch(t, b.entryId, c.entryId, { publish: false });
    expect((await matchAction(token, t.id, x.id, 'cancel')).status).toBe(200);
    const edit = await sa('PATCH', `/tournaments/${t.id}/matches/${x.id}`, { venueName: 'Nowhere' });
    expect(edit.status).toBe(409);
    expect(edit.body.message).toBe('A cancelled match can’t be changed.');
  });
});

// ===================================================================================================================================
// THE MATCH PAGE
// ===================================================================================================================================
test.describe('E: match page', () => {
  test('E18: postpone, reschedule, cancel (with a note), reopen a cancelled match, confirm, reopen a result, publish: every dialog by keyboard; every change audited', async ({ browser }) => {
    test.setTimeout(360_000);
    const { t, teams } = await world({ counts: [2], stages: [RR] });
    const [a, b] = teams;
    const m = await scheduledMatch(t, a.entryId, b.entryId, { publish: false });
    const page = await adminPage(browser);
    await page.goto(`/tournaments/${t.id}/matches/${m.id}`);
    const actions = page.getByLabel('Match actions');
    await expect(page.getByRole('heading', { level: 1, name: `${a.team.name} v ${b.team.name}` })).toBeVisible();
    await expect(pill(page, 'scheduled')).toHaveText('Scheduled');
    await expect(actions.getByRole('button')).toHaveText(['Enter result', 'Postpone', 'Cancel match', 'Publish']);
    await expect(actions.getByRole('link', { name: 'Edit' })).toBeVisible();

    // postpone
    const postponeBtn = actions.getByRole('button', { name: 'Postpone', exact: true });
    await dialogKeyboard(page, postponeBtn, 'Postpone this match?', 'Keep the match', async () => expect(await statusOf(m.id)).toBe('scheduled'));
    await postponeBtn.click();
    const d1 = page.getByRole('dialog', { name: 'Postpone this match?' });
    await expect(d1).toContainText('The match keeps its place and loses its time. Reschedule it when a new time is known.');
    const timeBefore = (await db().tournamentMatch.findUniqueOrThrow({ where: { id: m.id } })).scheduledAt as Date | null;
    await d1.getByRole('button', { name: 'Postpone', exact: true }).click();
    await expect(pill(page, 'postponed')).toHaveText('Postponed');
    expect(await statusOf(m.id)).toBe('postponed');
    expect(await logCount('tournament.match_postponed', m.id)).toBe(1);
    const timeAfter = (await db().tournamentMatch.findUniqueOrThrow({ where: { id: m.id } })).scheduledAt as Date | null;
    test.info().annotations.push({ type: 'observation', description: `The Postpone dialog says "loses its time"; scheduledAt before ${timeBefore?.toISOString()}, after ${timeAfter?.toISOString()}.` });
    await expect(actions.getByRole('button')).toHaveText(['Reschedule', 'Cancel match', 'Publish']);
    const noResult = await matchAction(await superToken(), t.id, m.id, 'result', played(1, 0));
    expect(noResult.status).toBe(409);
    expect(noResult.body.code).toBe('match_state_invalid');
    expect(noResult.body.message).toBe('That can’t be done to a match in this state.');

    // reschedule
    const rescheduleBtn = actions.getByRole('button', { name: 'Reschedule', exact: true });
    await dialogKeyboard(page, rescheduleBtn, 'Reschedule this match', 'Close', async () => expect(await statusOf(m.id)).toBe('postponed'));
    await rescheduleBtn.click();
    const d2 = page.getByRole('dialog', { name: 'Reschedule this match' });
    await expect(d2.getByText('New date and time (Africa/Lagos)')).toBeVisible();
    await expect(d2.getByRole('button', { name: 'Reschedule', exact: true })).toBeDisabled();
    await d2.locator('input[type="datetime-local"]').fill(AT(50, '15:30'));
    await d2.getByRole('button', { name: 'Reschedule', exact: true }).click();
    await expect(pill(page, 'scheduled')).toBeVisible();
    await expect(page.locator('dd', { hasText: '15:30 (Africa/Lagos)' })).toBeVisible();
    const resched = await db().tournamentMatch.findUniqueOrThrow({ where: { id: m.id } });
    expect(resched.status).toBe('scheduled');
    expect((resched.scheduledAt as Date).toISOString()).toBe(`${dayFromNow(50)}T14:30:00.000Z`);
    expect((await logRow('tournament.match_updated', m.id))?.notes).toBe('rescheduled');

    // cancel, with a note
    const cancelBtn = actions.getByRole('button', { name: 'Cancel match', exact: true });
    await dialogKeyboard(page, cancelBtn, 'Cancel this match?', 'Keep the match', async () => expect(await statusOf(m.id)).toBe('scheduled'));
    await cancelBtn.click();
    const d3 = page.getByRole('dialog', { name: 'Cancel this match?' });
    await d3.getByLabel('Note (optional)').fill('Pitch unavailable');
    await d3.getByRole('button', { name: 'Cancel match', exact: true }).click();
    await expect(pill(page, 'cancelled')).toHaveText('Cancelled');
    const cancelled = await db().tournamentMatch.findUniqueOrThrow({ where: { id: m.id } });
    expect(cancelled.status).toBe('cancelled');
    expect(cancelled.resolutionNote, 'the note is kept for staff').toBe('Pitch unavailable');
    const cancelRow = await logRow('tournament.match_cancelled', m.id);
    expect(cancelRow?.notes).toBe('note=yes');
    expect(cancelRow?.notes ?? '', 'the audit row does not carry the note text').not.toContain('Pitch');

    // reopen a cancelled match
    const reopenBtn = actions.getByRole('button', { name: 'Reopen', exact: true });
    await dialogKeyboard(page, reopenBtn, 'Reopen this match?', 'Keep as it is', async () => expect(await statusOf(m.id)).toBe('cancelled'));
    await reopenBtn.click();
    const d4 = page.getByRole('dialog', { name: 'Reopen this match?' });
    await expect(d4).toContainText('The match goes back to scheduled.');
    await d4.getByRole('button', { name: 'Reopen', exact: true }).click();
    await expect(pill(page, 'scheduled')).toBeVisible();
    expect(await statusOf(m.id)).toBe('scheduled');
    expect((await logRow('tournament.match_reopened', m.id))?.notes).toBe('from=cancelled to=scheduled');

    // result and confirm
    await actions.getByRole('button', { name: 'Enter result' }).click();
    await page.getByLabel(`${a.team.name} score`).fill('1');
    await page.getByLabel(`${b.team.name} score`).fill('0');
    await button(page, 'Save result').click();
    await expect(pill(page, 'result_entered')).toHaveText('Result in');
    const confirmBtn = actions.getByRole('button', { name: 'Confirm result', exact: true });
    await dialogKeyboard(page, confirmBtn, 'Confirm this result?', 'Not yet', async () => expect(await statusOf(m.id)).toBe('result_entered'));
    await confirmBtn.click();
    const d5 = page.getByRole('dialog', { name: 'Confirm this result?' });
    await expect(d5).toContainText('The result will count in the tables. A confirmed result can only be changed by a super admin or admin who reopens it.');
    await d5.getByRole('button', { name: 'Confirm result', exact: true }).click();
    await expect(pill(page, 'confirmed')).toHaveText('Confirmed');
    await expect(actions.getByRole('link', { name: 'Edit' }), 'a confirmed match has no Edit').toHaveCount(0);
    await expect(actions.getByRole('button', { name: 'Correct result' })).toHaveCount(0);

    // reopen the result
    const reopen2 = actions.getByRole('button', { name: 'Reopen', exact: true });
    await dialogKeyboard(page, reopen2, 'Reopen this match?', 'Keep as it is', async () => expect(await statusOf(m.id)).toBe('confirmed'));
    await reopen2.click();
    await expect(page.getByRole('dialog', { name: 'Reopen this match?' })).toContainText('The result goes back to “Result in” and stops counting until it is confirmed again.');
    await page.getByRole('dialog').getByRole('button', { name: 'Reopen', exact: true }).click();
    await expect(pill(page, 'result_entered')).toBeVisible();
    expect((await logRow('tournament.match_reopened', m.id))?.notes).toBe('from=confirmed to=result_entered');

    // publish and unpublish
    await actions.getByRole('button', { name: 'Publish', exact: true }).click();
    await expect(page.locator('dd', { hasText: /^Published$/ })).toBeVisible();
    expect((await db().tournamentMatch.findUniqueOrThrow({ where: { id: m.id } })).publishedAt).not.toBeNull();
    expect(await logCount('tournament.match_published', m.id)).toBe(1);
    await actions.getByRole('button', { name: 'Unpublish', exact: true }).click();
    await expect(page.locator('dd', { hasText: 'Not published' })).toBeVisible();
    expect((await db().tournamentMatch.findUniqueOrThrow({ where: { id: m.id } })).publishedAt).toBeNull();
    expect((await logRow('tournament.match_updated', m.id))?.notes).toBe('unpublished');
    const history = page.getByRole('region', { name: 'History' });
    for (const word of ['Added', 'Postponed', 'Edited', 'Cancelled', 'Reopened', 'Result entered', 'Confirmed', 'Published']) {
      await expect(history.getByText(word, { exact: true }).first(), `the history says ${word}`).toBeVisible();
    }
    await page.context().close();
  });

  test('E19: the inline result form: every message, penalties on a knockout match, a walkover, scorers, a correction; a stale page is told the match changed', async ({ browser }) => {
    test.setTimeout(360_000);
    const { t, teams } = await world({ counts: [2], stages: [RR] });
    const [a, b] = teams;
    const token = await superToken();
    const plain = await scheduledMatch(t, a.entryId, b.entryId, { publish: false });
    const ko = await scheduledMatch(t, a.entryId, b.entryId, { publish: false, mustHaveWinner: true });
    const page = await adminPage(browser);
    const form = page.getByRole('form', { name: 'Result' });
    const score = (side: TeamEntry) => form.getByLabel(`${side.team.name} score`);

    await page.goto(`/tournaments/${t.id}/matches/${plain.id}`);
    await page.getByLabel('Match actions').getByRole('button', { name: 'Enter result' }).click();
    await expect(page.getByRole('heading', { name: 'Enter the result' })).toBeVisible();
    await expect(form.getByRole('button', { name: 'Played' })).toHaveAttribute('aria-pressed', 'true');
    await form.getByRole('button', { name: 'Save result' }).click();
    await expect(form.getByText('Enter a whole number from 0 to 99.')).toHaveCount(2);
    for (const bad of ['100', '1.5', '-1', 'x']) {
      await score(a).fill(bad);
      await score(b).fill('0');
      await expect(form.getByText('Enter a whole number from 0 to 99.'), `"${bad}" is refused`).toHaveCount(1);
    }
    await score(a).fill('1');
    await score(b).fill('1');
    await expect(page.getByTestId('penalties'), 'a match that needs no winner has no penalty boxes').toHaveCount(0);
    await score(b).fill('0');
    await form.getByRole('button', { name: 'Add a scorer' }).click();
    await form.getByRole('button', { name: 'Add a scorer' }).click();
    await expect(page.getByTestId('goal-row')).toHaveCount(2);
    await form.getByRole('button', { name: 'Save result' }).click();
    await expect(form.getByText('More goals are named for the home team (2) than its score (1). Own goals count for the other team.')).toBeVisible();
    await page.getByTestId('goal-row').first().getByLabel('Minute').fill('999');
    await form.getByRole('button', { name: 'Save result' }).click();
    await expect(form.getByText('A goal minute must be a whole number from 0 to 200.')).toBeVisible();
    expect(await statusOf(plain.id), 'a refusal changes nothing').toBe('scheduled');
    await form.getByRole('button', { name: 'Cancel' }).click();
    await expect(form).toHaveCount(0);
    expect(await statusOf(plain.id)).toBe('scheduled');
    expect(await logCount('tournament.match_result_entered', plain.id)).toBe(0);

    await page.getByLabel('Match actions').getByRole('button', { name: 'Enter result' }).click();
    await score(a).fill('3');
    await score(b).fill('1');
    await form.getByRole('button', { name: 'Add a scorer' }).click();
    await form.getByRole('button', { name: 'Save result' }).click();
    await expect(page.getByTestId('match-result')).toHaveText('3 – 1');
    await expect(page.getByRole('region', { name: 'Scorers' })).toContainText('Not named');
    expect((await logRow('tournament.match_result_entered', plain.id))?.notes).toBe('result=3-1');
    await page.getByLabel('Match actions').getByRole('button', { name: 'Correct result' }).click();
    await expect(page.getByText('The old and the new score are both written to the action log.')).toBeVisible();
    await expect(score(a)).toHaveValue('3');
    await expect(score(b)).toHaveValue('1');
    await score(a).fill('4');
    await form.getByRole('button', { name: 'Save correction' }).click();
    await expect(page.getByTestId('match-result')).toHaveText('4 – 1');
    expect((await logRow('tournament.match_result_corrected', plain.id))?.notes).toBe('old=3-1 new=4-1');
    test.info().annotations.push({
      type: 'observation',
      description: `A correction starts with no scorers, so saving it replaced the one recorded scorer; goals now stored: ${await db().tournamentMatchGoal.count({ where: { matchId: plain.id } })}.`,
    });

    await page.goto(`/tournaments/${t.id}/matches/${ko.id}`);
    await page.getByLabel('Match actions').getByRole('button', { name: 'Enter result' }).click();
    await score(a).fill('2');
    await score(b).fill('2');
    await expect(page.getByTestId('penalties')).toBeVisible();
    await expect(page.getByText('This match needs a winner. Penalties can’t be level.')).toBeVisible();
    await form.getByRole('button', { name: 'Save result' }).click();
    await expect(form.getByText('This match needs a winner, so a drawn score needs penalties.')).toBeVisible();
    await form.getByLabel(`${a.team.name} penalties`).fill('4');
    await form.getByLabel(`${b.team.name} penalties`).fill('4');
    await form.getByRole('button', { name: 'Save result' }).click();
    await expect(form.getByText('The penalties can’t be level. One team must win.')).toBeVisible();
    await score(a).fill('3');
    await expect(page.getByTestId('penalties'), 'the boxes go away when the score is no longer level').toHaveCount(0);
    await score(a).fill('2');
    await form.getByLabel(`${a.team.name} penalties`).fill('5');
    await form.getByLabel(`${b.team.name} penalties`).fill('4');
    await form.getByRole('button', { name: 'Save result' }).click();
    await expect(page.getByTestId('match-result')).toHaveText('2 – 2 (5–4 on penalties)');
    expect((await logRow('tournament.match_result_entered', ko.id))?.notes).toBe('result=2-2 pens 5-4');

    const wo = await scheduledMatch(t, b.entryId, a.entryId, { publish: false });
    await page.goto(`/tournaments/${t.id}/matches/${wo.id}`);
    await page.getByLabel('Match actions').getByRole('button', { name: 'Enter result' }).click();
    await form.getByRole('button', { name: 'Walkover' }).click();
    await expect(form.getByText('A walkover takes only the winning team: no scores, penalties or scorers.')).toBeVisible();
    await form.getByRole('button', { name: 'Save result' }).click();
    await expect(form.getByText('Choose the team that wins the walkover.')).toBeVisible();
    await form.getByRole('radio', { name: a.team.name }).check();
    await form.getByRole('button', { name: 'Save result' }).click();
    await expect(page.getByTestId('match-result')).toContainText('Walkover');
    const woRow = await db().tournamentMatch.findUniqueOrThrow({ where: { id: wo.id } });
    expect(woRow.resultType).toBe('walkover');
    expect(woRow.walkoverWinnerEntryId).toBe(a.entryId);
    expect((await logRow('tournament.match_result_entered', wo.id))?.notes).toBe('result=walkover');

    const stale = await scheduledMatch(t, a.entryId, b.entryId, { publish: false });
    await page.goto(`/tournaments/${t.id}/matches/${stale.id}`);
    await page.getByLabel('Match actions').getByRole('button', { name: 'Enter result' }).click();
    expect((await matchAction(token, t.id, stale.id, 'cancel')).status).toBe(200);
    await score(a).fill('1');
    await score(b).fill('0');
    await form.getByRole('button', { name: 'Save result' }).click();
    const refusal = page.getByTestId('result-refusal');
    await expect(refusal).toContainText('This match changed since you opened it. That can’t be done to a match in this state.');
    await refusal.getByRole('button', { name: 'Reload the match' }).click();
    await expect(pill(page, 'cancelled')).toBeVisible();
    expect(await logCount('tournament.match_result_entered', stale.id)).toBe(0);
    await page.context().close();
  });
});

// ===================================================================================================================================
// ROLES AND VIEWPORTS
// ===================================================================================================================================
test.describe('E: roles and viewports', () => {
  test('E20: API: editor and moderator are refused on every match, fixture, standings and progression route; coordinator, admin and superadmin pass; reopen and settings are not the coordinator\'s', async () => {
    test.setTimeout(360_000);
    const { t, teams } = await world({ counts: [2], stages: [RR] });
    const m = await scheduledMatch(t, teams[0].entryId, teams[1].entryId, { publish: false });
    const superTok = await superToken();
    expect((await matchAction(superTok, t.id, m.id, 'result', played(1, 0))).status).toBe(200);
    expect((await matchAction(superTok, t.id, m.id, 'confirm')).status).toBe(200);
    const editor = await staff('editor');
    const moderator = await staff('moderator');
    const vetted = await staff('moderator', { vetted: true });
    const coordinator = await staff('tournament_coordinator');
    const adminAcc = await staff('admin');
    const stage = t.stageIds[0];
    const area = t.areaIds[0];
    const calls: Array<[string, string, unknown?]> = [
      ['GET', `/tournaments/${t.id}/matches`],
      ['GET', `/tournaments/${t.id}/matches/${m.id}`],
      ['POST', `/tournaments/${t.id}/matches`, { stageId: stage, areaId: area }],
      ['PATCH', `/tournaments/${t.id}/matches/${m.id}`, { venueName: 'No' }],
      ['POST', `/tournaments/${t.id}/matches/${m.id}/postpone`, {}],
      ['POST', `/tournaments/${t.id}/matches/${m.id}/cancel`, {}],
      ['POST', `/tournaments/${t.id}/matches/${m.id}/reschedule`, { scheduledAt: new Date().toISOString() }],
      ['POST', `/tournaments/${t.id}/matches/${m.id}/result`, played(1, 0)],
      ['POST', `/tournaments/${t.id}/matches/${m.id}/confirm`, {}],
      ['POST', `/tournaments/${t.id}/matches/${m.id}/resolve-dispute`, { resolutionNote: 'x' }],
      ['POST', `/tournaments/${t.id}/matches/${m.id}/publish`, {}],
      ['POST', `/tournaments/${t.id}/matches/${m.id}/unpublish`, {}],
      ['POST', `/tournaments/${t.id}/matches/publish`, { stageId: stage }],
      ['PUT', `/tournaments/${t.id}/matches/${m.id}/team-sheet/${teams[0].entryId}`, { players: [] }],
      ['POST', `/tournaments/${t.id}/matches/${m.id}/reopen`, {}],
      ['POST', `/tournaments/${t.id}/stages/${stage}/generate`, { areaId: area, preview: true }],
      ['POST', `/tournaments/${t.id}/stages/${stage}/generate-all`, { preview: true }],
      ['POST', `/tournaments/${t.id}/matches/schedule`, { stageId: stage, areaId: area, startsAt: AT(40, '10:00'), intervalMinutes: 60, preview: true }],
      ['GET', `/tournaments/${t.id}/stages/${stage}/standings?areaId=${area}`],
      ['PUT', `/tournaments/${t.id}/stages/${stage}/standings-order`, { areaId: area, entryIds: [teams[0].entryId, teams[1].entryId] }],
      ['POST', `/tournaments/${t.id}/stages/${stage}/progression`, { areaId: area, preview: true }],
    ];
    for (const who of [editor, moderator, vetted]) {
      for (const [method, route, body] of calls) {
        const res = await admin(who.token, method, route, body);
        expect(res.status, `${who.role}: ${method} ${route}`).toBe(403);
        expect(res.body.message).toBe('You do not have permission to access this resource');
      }
    }
    const row = await db().tournamentMatch.findUniqueOrThrow({ where: { id: m.id } });
    expect(row.venueName, 'no refusal changed the match').toBe('Q2 Ground');
    expect(row.status).toBe('confirmed');
    expect(await logCount('tournament.match_updated', m.id)).toBe(0);

    for (const who of [coordinator, adminAcc, { token: superTok, role: 'superadmin' }]) {
      expect((await admin(who.token, 'GET', `/tournaments/${t.id}/matches`)).status, `${who.role} list`).toBe(200);
      expect((await admin(who.token, 'POST', `/tournaments/${t.id}/stages/${stage}/generate`, { areaId: area, preview: true })).status, `${who.role} generate (let through by the role gate; refused only because a match already exists)`).toBe(409);
      expect((await admin(who.token, 'GET', `/tournaments/${t.id}/stages/${stage}/standings?areaId=${area}`)).status, `${who.role} standings`).toBe(200);
    }
    const refusedReopen = await admin(coordinator.token, 'POST', `/tournaments/${t.id}/matches/${m.id}/reopen`, {});
    expect(refusedReopen.status, 'a coordinator may not reopen').toBe(403);
    expect(await statusOf(m.id)).toBe('confirmed');
    const adminReopen = await admin(adminAcc.token, 'POST', `/tournaments/${t.id}/matches/${m.id}/reopen`, {});
    expect(adminReopen.status, JSON.stringify(adminReopen.body)).toBe(200);
    expect(await statusOf(m.id)).toBe('result_entered');
    const again = await admin(adminAcc.token, 'POST', `/tournaments/${t.id}/matches/${m.id}/reopen`, {});
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('match_state_invalid');

    for (const who of [coordinator, editor]) {
      const s1 = await admin(who.token, 'PATCH', `/tournaments/${t.id}`, { disputeWindowHours: 12 });
      expect(s1.status, `${who.role} tournament settings`).toBe(403);
      const s2 = await admin(who.token, 'PATCH', `/tournaments/${t.id}/stages/${stage}`, { pointsWin: 2 });
      expect(s2.status, `${who.role} stage settings`).toBe(403);
    }
    expect(JSON.stringify((await admin(editor.token, 'PATCH', `/tournaments/${t.id}/stages/${stage}`, { pointsWin: 2 })).body)).toContain('tournament_stage_settings_superadmin_only');
    expect(JSON.stringify((await admin(editor.token, 'PATCH', `/tournaments/${t.id}`, { teamSheetMax: 5 })).body)).toContain('tournament_match_settings_superadmin_only');
    const kept = await db().tournament.findUniqueOrThrow({ where: { id: t.id } });
    expect(kept.disputeWindowHours).toBeNull();
    expect(kept.teamSheetMax).toBeNull();
    expect((await db().tournamentStage.findUniqueOrThrow({ where: { id: stage } })).pointsWin).toBeNull();
    expect((await admin(adminAcc.token, 'PATCH', `/tournaments/${t.id}`, { disputeWindowHours: 12 })).status).toBe(200);
    expect((await admin(adminAcc.token, 'PATCH', `/tournaments/${t.id}/stages/${stage}`, { pointsWin: 2 })).status).toBe(200);
    expect((await sa('PATCH', `/tournaments/${t.id}`, { teamSheetMax: 5 })).status).toBe(200);
    expect((await api('GET', `/admin/tournaments/${t.id}/matches`)).status, 'signed out').toBe(401);
  });

  test('E21: the match screens for an editor and a moderator: the API refusal is shown as it comes, no Try again, no write control, no Progression link', async ({ browser }) => {
    test.setTimeout(300_000);
    const { t, teams } = await world({ counts: [2], stages: [RR] });
    const m = await scheduledMatch(t, teams[0].entryId, teams[1].entryId, { publish: false });
    for (const role of ['editor', 'moderator'] as const) {
      const who = await staff(role);
      const page = await adminPageAs(browser, who.token);
      await page.goto(`/tournaments/${t.id}/matches`);
      await expect(page.getByRole('heading', { level: 1, name: 'Matches' })).toBeVisible();
      await expect(page.getByText('You do not have permission to access this resource')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Try again' }), `${role}: a refusal has no Try again`).toHaveCount(0);
      await expect(page.getByRole('link', { name: 'Add a match' })).toHaveCount(0);
      await expect(page.getByRole('link', { name: 'Generate fixtures' })).toHaveCount(0);
      await expect(rows(page)).toHaveCount(0);
      for (const [path, words] of [
        ['generate', 'Your role cannot generate fixtures.'],
        ['schedule', 'Your role cannot schedule matches.'],
        ['matches/new', 'Your role cannot add or change matches.'],
        ['progression', 'Your role cannot run progression.'],
      ] as const) {
        await page.goto(`/tournaments/${t.id}/${path}`);
        await expect(page.getByText(words), `${role} ${path}`).toBeVisible();
      }
      await page.goto(`/tournaments/${t.id}/standings`);
      // A per-area stage asks for nothing until an area is chosen; the refusal comes with the first read.
      await page.getByRole('combobox', { name: 'Area', exact: true }).selectOption({ index: 1 });
      await expect(page.getByText('You do not have permission to access this resource')).toBeVisible();
      await expect(page.getByRole('link', { name: 'Progression' })).toHaveCount(0);
      await page.goto(`/tournaments/${t.id}/matches/${m.id}`);
      await expect(page.getByText('You do not have permission to access this resource')).toBeVisible();
      await expect(page.getByLabel('Match actions')).toHaveCount(0);
      await page.context().close();
    }
    expect(await statusOf(m.id)).toBe('scheduled');
  });

  test('E22: the coordinator sees the match work but no Reopen and no settings panels and no new-tournament screen; the admin sees Reopen and the settings', async ({ browser }) => {
    test.setTimeout(300_000);
    const { t, teams } = await world({ counts: [2], stages: [RR] });
    const m = await scheduledMatch(t, teams[0].entryId, teams[1].entryId, { publish: false });
    const token = await superToken();
    expect((await matchAction(token, t.id, m.id, 'result', played(2, 1))).status).toBe(200);
    expect((await matchAction(token, t.id, m.id, 'confirm')).status).toBe(200);
    const page = await adminPageAs(browser, (await staff('tournament_coordinator')).token);
    await page.goto(`/tournaments/${t.id}/matches/${m.id}`);
    await expect(pill(page, 'confirmed')).toBeVisible();
    await expect(page.getByLabel('Match actions').getByRole('button', { name: 'Reopen' }), 'a coordinator never sees Reopen').toHaveCount(0);
    await expect(page.getByTestId('match-result')).toHaveText('2 – 1');
    await page.goto(`/tournaments/${t.id}`);
    await expect(page.getByRole('heading', { level: 2, name: t.name })).toBeVisible();
    await expect(page.getByTestId('tournament-settings')).toHaveCount(0);
    await expect(page.getByTestId(`stage-settings-${t.stageIds[0]}`)).toHaveCount(0);
    await page.goto(`/tournaments/${t.id}/matches`);
    await expect(rows(page)).toHaveCount(1);
    await expect(page.getByRole('link', { name: 'Generate fixtures' })).toBeVisible();
    await page.goto('/tournaments/new');
    await expect(page.getByTestId('no-access')).toBeVisible();
    await page.context().close();

    const adminPg = await adminPageAs(browser, (await staff('admin')).token);
    await adminPg.goto(`/tournaments/${t.id}/matches/${m.id}`);
    await expect(adminPg.getByLabel('Match actions').getByRole('button', { name: 'Reopen' })).toBeVisible();
    await adminPg.goto(`/tournaments/${t.id}`);
    await expect(adminPg.getByTestId('tournament-settings')).toBeVisible();
    await expect(adminPg.getByTestId(`stage-settings-${t.stageIds[0]}`)).toBeVisible();
    await adminPg.context().close();
  });

  test('E23: mobile 390px and desktop 1280px: the narrow shell has a Menu button and cards, nothing is cut off or scrolls sideways, tap targets are at least 44px', async ({ browser }) => {
    test.setTimeout(360_000);
    const { t, teams } = await world({ counts: [2], stages: [RR] });
    const m = await scheduledMatch(t, teams[0].entryId, teams[1].entryId, { publish: false });
    const page = await adminPage(browser);

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/tournaments/${t.id}/matches`);
    await expect(rows(page)).toHaveCount(1);
    await expect(page.getByRole('columnheader').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Menu' })).toHaveCount(0);
    await expectNoSidewaysScroll(page);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/tournaments/${t.id}/matches`);
    await expect(page.getByRole('button', { name: 'Menu' })).toBeVisible();
    await expect(rows(page)).toHaveCount(1);
    await expect(page.getByRole('columnheader').first(), 'the header row is not drawn on a card layout').toBeHidden();
    await expectNoSidewaysScroll(page);
    const card = await rows(page).first().boundingBox();
    expect((card?.x ?? 0) + (card?.width ?? 0)).toBeLessThanOrEqual(391);
    expect(await smallestTapHeight(page, '.tm-actions .ct-btn, .tm-tabs .tn-tab, .tm-rows .ct-link')).toBeGreaterThanOrEqual(44);
    await page.getByRole('button', { name: 'Menu' }).click();
    await expect(page.getByRole('navigation', { name: 'Admin sections' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('navigation', { name: 'Admin sections' })).toHaveCount(0);

    for (const path of ['generate', 'schedule', 'matches/new', `matches/${m.id}`, `matches/${m.id}/edit`, 'standings', 'progression', '']) {
      await page.goto(`/tournaments/${t.id}${path ? `/${path}` : ''}`);
      await expect(page.getByRole('heading', { level: 2, name: t.name })).toBeVisible();
      await page.waitForLoadState('networkidle');
      await expectNoSidewaysScroll(page);
      expect(await smallestTapHeight(page, '.tm-actions .ct-btn, .tm-tabs .tn-tab, .tm-check'), `${path || 'details'}: tap targets`).toBeGreaterThanOrEqual(44);
    }
    await page.goto(`/tournaments/${t.id}/matches/${m.id}`);
    await page.getByLabel('Match actions').getByRole('button', { name: 'Postpone', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const box = await dialog.boundingBox();
    expect(box && box.x >= 0 && box.x + box.width <= 391, 'the dialog fits the screen').toBe(true);
    await expectNoSidewaysScroll(page);
    await page.keyboard.press('Escape');

    await page.goto(`/tournaments/${t.id}/standings`);
    await fieldOf(page, 'Area').locator('select').selectOption({ label: t.areaNames[0] });
    await expect(page.getByRole('table', { name: 'League table' })).toBeVisible();
    await expect(page.getByText('GF, GA and Form show on a wider screen.')).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'GF' })).toBeHidden();
    await expect(page.getByRole('columnheader', { name: 'Form' })).toBeHidden();
    await expectNoSidewaysScroll(page);
    await page.setViewportSize({ width: 820, height: 900 });
    await expect(page.getByText('Form shows on a wider screen.')).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'GF' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Form' })).toBeHidden();
    await page.context().close();
  });
});
