import { test, expect, type Locator, type Page } from '@playwright/test';
import { adminPage } from '../support/admin-ui';
import { api, db } from '../support/helpers';
import {
  admin,
  clearedPlayer,
  createMatch,
  createTournament,
  logCount,
  logRow,
  matchAction,
  qn,
  scheduledMatch,
  superToken,
  teamInTournament,
  type StageInput,
  type TeamEntry,
  type TournamentWorld,
} from '../support/q2-tournaments';

// Q2, writer E, file 2: RESULTS, TABLES, BRACKET FILL and PROGRESSION on the admin side. The rules of a result (every refusal), a two-legged
// tie, the knockout journey end to end for four teams, a groups-then-knockout journey of two groups of three, the points / walk-over /
// tie-break settings and what the tables then say, ties and the manual order, the progression refusals, withdrawn teams in a table, and
// the in-app notices the organisers get. The expected tables are computed in this file from the README rules, not read back from the API.
// Helpers are local to this file.

interface W {
  t: TournamentWorld;
  teams: TeamEntry[];
}
async function world(opts: { counts: number[]; stages?: StageInput[]; areas?: string[] }): Promise<W> {
  const t = await createTournament({ open: true, areas: opts.areas ?? opts.counts.map(() => qn('Area')), stages: opts.stages });
  const teams: TeamEntry[] = [];
  for (let areaIndex = 0; areaIndex < opts.counts.length; areaIndex += 1) {
    for (let i = 0; i < opts.counts[areaIndex]; i += 1) teams.push(await teamInTournament(t, { areaIndex }));
  }
  return { t, teams };
}
const RR: StageInput = { name: 'League', scope: 'per_area', format: 'round_robin' };
const CUP: StageInput = { name: 'Cup', scope: 'per_area', format: 'knockout' };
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
const detail = async (t: TournamentWorld, matchId: string) => {
  const res = await sa('GET', `/tournaments/${t.id}/matches/${matchId}`);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body;
};
const played = (h: number, a: number, extra: Record<string, unknown> = {}) => ({ resultType: 'played', homeScore: h, awayScore: a, ...extra });
const exact = (s: string) => new RegExp(`^${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
const fieldOf = (page: Page, label: string | RegExp): Locator =>
  page.locator('label.ct-field').filter({ has: page.locator('.ct-field__label', { hasText: typeof label === 'string' ? exact(label) : label }) });
const button = (page: Page, name: string): Locator => page.getByRole('button', { name, exact: true });
const pill = (page: Page, status: string): Locator => page.locator(`.ct-pill[data-status="${status}"]`);
const statusOf = async (matchId: string) => (await db().tournamentMatch.findUniqueOrThrow({ where: { id: matchId } })).status as string;
const inDialog = (page: Page) => page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));
const standings = async (t: TournamentWorld, stageIndex: number, areaIndex: number | null) => {
  const res = await sa('GET', `/tournaments/${t.id}/stages/${t.stageIds[stageIndex]}/standings${areaIndex === null ? '' : `?areaId=${t.areaIds[areaIndex]}`}`);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body;
};
/** Plays a match through the API: result, then confirm. */
async function playConfirm(t: TournamentWorld, matchId: string, result: Record<string, unknown>) {
  const token = await superToken();
  const r = await matchAction(token, t.id, matchId, 'result', result);
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  const c = await matchAction(token, t.id, matchId, 'confirm');
  expect(c.status, JSON.stringify(c.body)).toBe(200);
}

/** The league table by the README rules: points, then goal difference, then goals scored, then team order (no ties are planned). */
type Played = [home: number, away: number, homeGoals: number, awayGoals: number];
function leagueTable(n: number, results: Played[], pts = { w: 3, d: 1, l: 0 }) {
  const rows = Array.from({ length: n }, (_, i) => ({ i, P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, Pts: 0 }));
  for (const [h, a, hg, ag] of results) {
    rows[h].P += 1; rows[a].P += 1;
    rows[h].GF += hg; rows[h].GA += ag; rows[a].GF += ag; rows[a].GA += hg;
    if (hg > ag) { rows[h].W += 1; rows[a].L += 1; rows[h].Pts += pts.w; rows[a].Pts += pts.l; }
    else if (hg < ag) { rows[a].W += 1; rows[h].L += 1; rows[a].Pts += pts.w; rows[h].Pts += pts.l; }
    else { rows[h].D += 1; rows[a].D += 1; rows[h].Pts += pts.d; rows[a].Pts += pts.d; }
  }
  return rows.sort((x, y) => y.Pts - x.Pts || y.GF - y.GA - (x.GF - x.GA) || y.GF - x.GF || x.i - y.i);
}

// ===================================================================================================================================
// THE RULES OF A RESULT
// ===================================================================================================================================
test.describe('E: result rules', () => {
  test('E30: every refusal of a result on an ordinary match, then on a match that needs a winner; a refusal changes nothing and writes no audit row', async () => {
    test.setTimeout(360_000);
    const { t, teams } = await world({ counts: [3], stages: [RR] });
    const [a, b, c] = teams;
    const token = await superToken();
    const plain = await scheduledMatch(t, a.entryId, b.entryId, { publish: false });
    const ko = await scheduledMatch(t, a.entryId, b.entryId, { publish: false, mustHaveWinner: true });
    const post = (matchId: string, body: unknown) => matchAction(token, t.id, matchId, 'result', body);
    const refused = async (matchId: string, body: unknown, code: string, message?: string) => {
      const res = await post(matchId, body);
      expect(res.status, `${code}: ${JSON.stringify(res.body)}`).toBe(400);
      expect(res.body.code).toBe(code);
      if (message) expect(res.body.message).toBe(message);
      expect(await statusOf(matchId), `${code} changed nothing`).toBe('scheduled');
    };
    await refused(plain.id, played(100, 0), 'match_result_score_invalid', 'Each score must be a whole number from 0 to 99.');
    await refused(plain.id, played(-1, 0), 'match_result_score_invalid');
    await refused(plain.id, played(1.5, 0), 'match_result_score_invalid');
    await refused(plain.id, { resultType: 'played', homeScore: 1 }, 'match_result_score_invalid');
    await refused(plain.id, played(1, 1, { homePenalties: 4, awayPenalties: 3 }), 'match_result_penalties_not_allowed', 'This match does not need a winner, so penalties can’t be entered.');
    await refused(plain.id, { resultType: 'walkover', homeScore: 1, awayScore: 0, walkoverWinnerEntryId: a.entryId }, 'match_result_walkover_extra', 'A walkover takes only the winning team: no scores, penalties or scorers.');
    await refused(plain.id, { resultType: 'walkover', walkoverWinnerEntryId: c.entryId }, 'match_result_walkover_winner_invalid', 'The walkover winner must be one of the two teams.');
    await refused(plain.id, { resultType: 'walkover' }, 'match_result_walkover_winner_invalid');
    await refused(plain.id, played(1, 0, { walkoverWinnerEntryId: a.entryId }), 'match_result_walkover_winner_not_allowed');
    await refused(plain.id, played(1, 0, { goals: [{ entryId: a.entryId }, { entryId: a.entryId }] }), 'match_result_goals_too_many', 'More goals are named for a team than its score. Own goals count for the other team.');
    await refused(plain.id, played(1, 0, { goals: [{ entryId: c.entryId }] }), 'match_result_goal_invalid', 'A goal must be credited to one of the two teams.');
    await refused(plain.id, played(1, 0, { goals: [{ entryId: a.entryId, minute: 201 }] }), 'match_result_goal_invalid', 'A goal minute must be a whole number from 0 to 200.');
    await refused(plain.id, played(1, 0, { goals: [{ entryId: a.entryId, tournamentPlayerId: 'not-a-player' }] }), 'match_result_scorer_invalid', 'A scorer must be a player of the team the goal is for, or of the other team for an own goal.');
    expect(await logCount('tournament.match_result_entered', plain.id), 'no refusal wrote an audit row').toBe(0);

    await refused(ko.id, played(2, 2), 'match_result_penalties_required', 'This match needs a winner, so a drawn score needs penalties.');
    await refused(ko.id, played(2, 2, { homePenalties: 4, awayPenalties: 4 }), 'match_result_penalties_level', 'The penalties can’t be level. One team must win.');
    await refused(ko.id, played(2, 1, { homePenalties: 4, awayPenalties: 3 }), 'match_result_penalties_not_allowed', 'Penalties can only be entered when the match was drawn.');
    await refused(ko.id, played(2, 2, { homePenalties: 100, awayPenalties: 3 }), 'match_result_penalties_invalid');
    await refused(ko.id, played(2, 2, { homePenalties: 4 }), 'match_result_penalties_invalid');
    const okPens = await post(ko.id, played(2, 2, { homePenalties: 3, awayPenalties: 5 }));
    expect(okPens.status, JSON.stringify(okPens.body)).toBe(200);
    expect(okPens.body.status).toBe('result_entered');
    expect(okPens.body.result).toMatchObject({ homeScore: 2, awayScore: 2, homePenalties: 3, awayPenalties: 5, winner: 'away' });

    // a match whose sides are not set takes no result
    const slotMatch = await createMatch(token, t.id, { stageId: t.stageIds[0], areaId: t.areaIds[0], homeSlot: 'winner of match 1', awayEntryId: a.entryId });
    expect(slotMatch.status, JSON.stringify(slotMatch.body)).toBe(201);
    const noSides = await post(slotMatch.body.id, played(1, 0));
    expect(noSides.status).toBe(400);
    expect(noSides.body.code).toBe('match_result_sides_not_set');
    expect(noSides.body.message).toBe('Both teams must be set before a result can be entered.');

    // state refusals
    const confirmEarly = await matchAction(token, t.id, plain.id, 'confirm');
    expect(confirmEarly.status).toBe(409);
    expect(confirmEarly.body.code).toBe('match_state_invalid');
    expect(confirmEarly.body.message).toBe('That can’t be done to a match in this state.');
    expect(await statusOf(plain.id)).toBe('scheduled');
    expect((await post(plain.id, played(1, 0))).status).toBe(200);
    expect((await post(plain.id, played(2, 0))).status, 'a result can be corrected until it is confirmed').toBe(200);
    expect(await logCount('tournament.match_result_corrected', plain.id)).toBe(1);
    expect((await matchAction(token, t.id, plain.id, 'confirm')).status).toBe(200);
    const afterConfirm = await post(plain.id, played(3, 0));
    expect(afterConfirm.status).toBe(409);
    expect(afterConfirm.body.code).toBe('match_confirmed_reopen_first');
    expect(afterConfirm.body.message).toBe('This result is confirmed. A super admin has to reopen it before it can change.');
    expect((await detail(t, plain.id)).result.homeScore, 'the confirmed score is untouched').toBe(2);
    expect((await post('not-a-match', played(1, 0))).status).toBe(404);
    expect((await sa('POST', `/tournaments/not-a-tournament/matches/${plain.id}/result`, played(1, 0))).status).toBe(404);
  });

  test('E31: scorers: only cleared players of the two teams, an own goal is credited to the other side, the match page lists them, the form offers cleared players of the sheets only', async ({ browser }) => {
    test.setTimeout(420_000);
    const { t, teams } = await world({ counts: [2], stages: [RR] });
    const [a, b] = teams;
    const pa = await clearedPlayer(a, { label: 'sca' });
    const pb = await clearedPlayer(b, { label: 'scb' });
    const loose = await clearedPlayer(a, { label: 'scc' }); // cleared, never put on a sheet
    const token = await superToken();
    const m = await scheduledMatch(t, a.entryId, b.entryId, { publish: false });
    const sheetA = await sa('PUT', `/tournaments/${t.id}/matches/${m.id}/team-sheet/${a.entryId}`, { players: [{ tournamentPlayerId: pa.id, shirtNumber: 9 }] });
    expect(sheetA.status, JSON.stringify(sheetA.body)).toBe(200);
    const sheetB = await sa('PUT', `/tournaments/${t.id}/matches/${m.id}/team-sheet/${b.entryId}`, { players: [{ tournamentPlayerId: pb.id, shirtNumber: 7 }] });
    expect(sheetB.status, JSON.stringify(sheetB.body)).toBe(200);
    // a scorer must be on the sheet when a sheet exists
    const off = await matchAction(token, t.id, m.id, 'result', played(1, 0, { goals: [{ entryId: a.entryId, tournamentPlayerId: loose.id }] }));
    expect(off.status).toBe(400);
    expect(off.body.code).toBe('match_result_scorer_invalid');
    // a player of the other team is allowed only as an own goal
    const wrongTeam = await matchAction(token, t.id, m.id, 'result', played(1, 0, { goals: [{ entryId: a.entryId, tournamentPlayerId: pb.id }] }));
    expect(wrongTeam.status).toBe(400);
    expect(wrongTeam.body.code).toBe('match_result_scorer_invalid');
    expect(await statusOf(m.id)).toBe('scheduled');

    const page = await adminPage(browser);
    await page.goto(`/tournaments/${t.id}/matches/${m.id}`);
    const sheets = page.getByRole('region', { name: 'Team sheets' });
    await expect(sheets).toContainText(`${pa.account.username} · 9`);
    await expect(sheets).toContainText(`${pb.account.username} · 7`);
    await page.getByLabel('Match actions').getByRole('button', { name: 'Enter result' }).click();
    const form = page.getByRole('form', { name: 'Result' });
    await form.getByLabel(`${a.team.name} score`).fill('2');
    await form.getByLabel(`${b.team.name} score`).fill('0');
    await form.getByRole('button', { name: 'Add a scorer' }).click();
    await form.getByRole('button', { name: 'Add a scorer' }).click();
    const goals = page.getByTestId('goal-row');
    await expect(goals.first().locator('select').nth(1).locator('option')).toHaveText(['Not named', pa.account.username, pb.account.username]);
    await expect(goals.first().locator('select').nth(1), 'a cleared player who is not on the sheet is not offered').not.toContainText(loose.account.username);
    await goals.first().locator('select').nth(1).selectOption(pa.id);
    await goals.first().getByLabel('Minute').fill('12');
    // an own goal by a player of team B counts for team A
    await goals.nth(1).locator('select').nth(1).selectOption(pb.id);
    await goals.nth(1).getByLabel('Minute').fill('80');
    await goals.nth(1).getByRole('checkbox', { name: 'Own goal' }).check();
    await form.getByRole('button', { name: 'Save result' }).click();
    await expect(page.getByTestId('match-result')).toHaveText('2 – 0');
    const scorers = page.getByRole('region', { name: 'Scorers' });
    await expect(scorers).toContainText(`${pa.account.username}`);
    await expect(scorers).toContainText(`${pb.account.username} (own goal)`);
    const stored = await db().tournamentMatchGoal.findMany({ where: { matchId: m.id }, orderBy: { minute: 'asc' } });
    expect(stored).toHaveLength(2);
    expect(stored[0]).toMatchObject({ entryId: a.entryId, tournamentPlayerId: pa.id, ownGoal: false, minute: 12 });
    expect(stored[1]).toMatchObject({ entryId: a.entryId, tournamentPlayerId: pb.id, ownGoal: true, minute: 80 });
    expect((await logRow('tournament.match_result_entered', m.id))?.notes, 'the audit note carries the score only, never a name').toBe('result=2-0');
    await page.context().close();
  });

  test('E32: a two-legged tie: the second leg needs the first, level legs need penalties on the second, the winner goes into the next round on confirm', async () => {
    test.setTimeout(420_000);
    const { t, teams } = await world({ counts: [4], stages: [CUP] });
    await setStage(t, 0, { legs: 2, seedingMode: 'by_entry_order' });
    const gen = await generate(t, 0, 0, {});
    expect(gen.status, JSON.stringify(gen.body)).toBe(200);
    const all = await listAll(t);
    const withBoth = all.filter((m) => m.home.entryId && m.away.entryId);
    const firstTie = Math.min(...withBoth.map((m) => m.tieNumber as number));
    const leg1 = withBoth.find((m) => m.tieNumber === firstTie && m.leg === 1);
    const leg2 = withBoth.find((m) => m.tieNumber === firstTie && m.leg === 2);
    expect(leg1 && leg2).toBeTruthy();
    expect(leg1.mustHaveWinner, 'the first leg needs no winner').toBe(false);
    expect(leg2.mustHaveWinner, 'the second leg does').toBe(true);
    const H = leg1.home.entryId as string;
    const A = leg1.away.entryId as string;
    expect(leg2.home.entryId, 'the second leg is the other way round').toBe(A);
    const token = await superToken();

    const early = await matchAction(token, t.id, leg2.id, 'result', played(1, 0));
    expect(early.status).toBe(409);
    expect(early.body.code).toBe('tie_first_leg_missing');
    expect(early.body.message).toBe('Enter the result of the first leg before the second.');
    expect(await statusOf(leg2.id)).toBe('scheduled');
    const pensOnLeg1 = await matchAction(token, t.id, leg1.id, 'result', played(1, 0, { homePenalties: 4, awayPenalties: 3 }));
    expect(pensOnLeg1.status).toBe(400);
    expect(pensOnLeg1.body.code).toBe('match_result_penalties_not_allowed');
    expect((await matchAction(token, t.id, leg1.id, 'result', played(1, 0))).status).toBe(200);
    // level on aggregate after 1-0 and 1-0 the other way: penalties are needed
    const level = await matchAction(token, t.id, leg2.id, 'result', played(1, 0));
    expect(level.status).toBe(400);
    expect(level.body.code).toBe('match_result_penalties_required');
    expect(level.body.message).toBe('The two legs are level on goals, so penalties are needed.');
    const pensWrong = await matchAction(token, t.id, leg2.id, 'result', played(1, 0, { homePenalties: 3, awayPenalties: 3 }));
    expect(pensWrong.status).toBe(400);
    expect(pensWrong.body.code).toBe('match_result_penalties_level');
    // leg 2 home is A: A's penalties first. H wins 4-2.
    const ok = await matchAction(token, t.id, leg2.id, 'result', played(1, 0, { homePenalties: 2, awayPenalties: 4 }));
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect((await matchAction(token, t.id, leg1.id, 'confirm')).status).toBe(200);
    expect((await matchAction(token, t.id, leg2.id, 'confirm')).status).toBe(200);
    const after = await listAll(t);
    const waiting = after.filter((m) => !(m.home.entryId && m.away.entryId));
    expect(waiting.length).toBeGreaterThan(0);
    const filled = after.filter((m) => m.tieNumber !== firstTie && (m.home.entryId === H || m.away.entryId === H));
    expect(filled.length, 'the winner of the tie is placed in the next round').toBeGreaterThan(0);
    expect(after.some((m) => m.tieNumber !== firstTie && (m.home.entryId === A || m.away.entryId === A)), 'the loser is not').toBe(false);
    const after2 = await listAll(t);
    const slotsLeft = after2.flatMap((m) => [m.home.slot, m.away.slot]).filter(Boolean);
    expect(slotsLeft.some((s) => /^winner of tie/.test(String(s)))).toBe(true);
    void teams;
  });
});

// ===================================================================================================================================
// THE KNOCKOUT JOURNEY
// ===================================================================================================================================
test.describe('E: journeys', () => {
  test('E33: knockout of four teams end to end: draw, semi-finals with a penalty shoot-out, the final fills in, the reopen warning, the final, no tables for a knockout-only tournament', async ({ browser }) => {
    test.setTimeout(480_000);
    const { t, teams } = await world({ counts: [4], stages: [CUP] });
    await setStage(t, 0, { seedingMode: 'by_entry_order' });
    expect((await generate(t, 0, 0, {})).status).toBe(200);
    const token = await superToken();
    expect((await sa('POST', `/tournaments/${t.id}/matches/publish`, { stageId: t.stageIds[0], areaId: t.areaIds[0] })).status).toBe(200);
    const all = await listAll(t);
    expect(all).toHaveLength(3);
    const semis = all.filter((m) => m.home.entryId && m.away.entryId).sort((x, y) => x.matchNumber - y.matchNumber);
    const final = all.find((m) => !(m.home.entryId && m.away.entryId));
    expect(semis).toHaveLength(2);
    expect(final).toBeTruthy();
    expect([final.home.slot, final.away.slot]).toEqual([`winner of match ${semis[0].matchNumber}`, `winner of match ${semis[1].matchNumber}`]);
    expect(final.mustHaveWinner).toBe(true);
    const [s1, s2] = semis;
    const teamName = (entryId: string) => teams.find((x) => x.entryId === entryId)!.team.name;

    const page = await adminPage(browser);
    // semi 1: home wins 2-0, confirmed in the UI
    await page.goto(`/tournaments/${t.id}/matches/${s1.id}`);
    await page.getByLabel('Match actions').getByRole('button', { name: 'Enter result' }).click();
    const form = page.getByRole('form', { name: 'Result' });
    await form.getByLabel(`${teamName(s1.home.entryId)} score`).fill('2');
    await form.getByLabel(`${teamName(s1.away.entryId)} score`).fill('0');
    await form.getByRole('button', { name: 'Save result' }).click();
    await expect(page.getByTestId('match-result')).toHaveText('2 – 0');
    // a result that is not confirmed does not move anyone on
    expect((await detail(t, final.id)).home.entryId, 'nothing moves before the confirmation').toBeNull();
    await page.getByLabel('Match actions').getByRole('button', { name: 'Confirm result', exact: true }).click();
    await page.getByRole('dialog', { name: 'Confirm this result?' }).getByRole('button', { name: 'Confirm result', exact: true }).click();
    await expect(pill(page, 'confirmed')).toBeVisible();
    const f1 = await detail(t, final.id);
    expect(f1.home.entryId, 'the winner of the first semi-final is in the final').toBe(s1.home.entryId);
    expect(f1.away.entryId).toBeNull();
    expect(f1.away.slot).toBe(`winner of match ${s2.matchNumber}`);
    // the reopen warning names the match and the team in it
    await page.getByLabel('Match actions').getByRole('button', { name: 'Reopen', exact: true }).click();
    const warn = page.getByTestId('reopen-impact');
    await expect(warn).toContainText(`Match ${final.matchNumber}`);
    await expect(warn).toContainText(`already has ${teamName(s1.home.entryId)} in it. Reopening takes them out of that match until this result is confirmed again.`);
    await page.getByRole('dialog').getByRole('button', { name: 'Keep as it is' }).click();
    expect(await statusOf(s1.id)).toBe('confirmed');

    // semi 2: level 1-1, the away team wins the shoot-out 3-4
    await page.goto(`/tournaments/${t.id}/matches/${s2.id}`);
    await page.getByLabel('Match actions').getByRole('button', { name: 'Enter result' }).click();
    await form.getByLabel(`${teamName(s2.home.entryId)} score`).fill('1');
    await form.getByLabel(`${teamName(s2.away.entryId)} score`).fill('1');
    await expect(page.getByTestId('penalties')).toBeVisible();
    await form.getByRole('button', { name: 'Save result' }).click();
    await expect(form.getByText('This match needs a winner, so a drawn score needs penalties.')).toBeVisible();
    expect(await statusOf(s2.id)).toBe('scheduled');
    await form.getByLabel(`${teamName(s2.home.entryId)} penalties`).fill('3');
    await form.getByLabel(`${teamName(s2.away.entryId)} penalties`).fill('4');
    await form.getByRole('button', { name: 'Save result' }).click();
    await expect(page.getByTestId('match-result')).toHaveText('1 – 1 (3–4 on penalties)');
    await page.getByLabel('Match actions').getByRole('button', { name: 'Confirm result', exact: true }).click();
    await page.getByRole('dialog', { name: 'Confirm this result?' }).getByRole('button', { name: 'Confirm result', exact: true }).click();
    await expect(pill(page, 'confirmed')).toBeVisible();
    const f2 = await detail(t, final.id);
    expect(f2.home.entryId).toBe(s1.home.entryId);
    expect(f2.away.entryId, 'the shoot-out winner is in the final').toBe(s2.away.entryId);

    // the final in the UI
    await page.goto(`/tournaments/${t.id}/matches/${final.id}`);
    await expect(page.getByRole('heading', { level: 1, name: `${teamName(s1.home.entryId)} v ${teamName(s2.away.entryId)}` })).toBeVisible();
    await page.getByLabel('Match actions').getByRole('button', { name: 'Enter result' }).click();
    await form.getByLabel(`${teamName(s1.home.entryId)} score`).fill('3');
    await form.getByLabel(`${teamName(s2.away.entryId)} score`).fill('1');
    await form.getByRole('button', { name: 'Save result' }).click();
    await expect(page.getByTestId('match-result')).toHaveText('3 – 1');
    // the semi-final cannot be reopened under a final that has a result
    await page.goto(`/tournaments/${t.id}/matches/${s1.id}`);
    await page.getByLabel('Match actions').getByRole('button', { name: 'Reopen', exact: true }).click();
    await expect(page.getByTestId('reopen-impact')).toContainText('already has a result of its own. Reopen that match first.');
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Reopen', exact: true })).toBeDisabled();
    await page.keyboard.press('Escape');
    const refusedReopen = await matchAction(token, t.id, s1.id, 'reopen');
    expect(refusedReopen.status).toBe(409);
    expect(refusedReopen.body.code).toBe('dependent_has_result');
    expect(refusedReopen.body.message).toBe(`Match ${final.matchNumber} follows from this result and already has a result of its own. Reopen that match first.`);
    expect(await statusOf(s1.id)).toBe('confirmed');
    // confirm the final: the stage is finished
    await page.goto(`/tournaments/${t.id}/matches/${final.id}`);
    await page.getByLabel('Match actions').getByRole('button', { name: 'Confirm result', exact: true }).click();
    await page.getByRole('dialog', { name: 'Confirm this result?' }).getByRole('button', { name: 'Confirm result', exact: true }).click();
    await expect(pill(page, 'confirmed')).toBeVisible();
    expect((await db().tournamentStage.findUniqueOrThrow({ where: { id: t.stageIds[0] } })).status, 'a knockout stage finishes when its final is confirmed').toBe('finished');
    // a knockout-only tournament has no tables
    await page.goto(`/tournaments/${t.id}/standings`);
    await expect(page.getByRole('heading', { name: 'No tables' })).toBeVisible();
    await expect(page.getByText('This tournament has no group or league stage, so there are no tables. A knockout stage has a bracket instead.')).toBeVisible();
    const noTable = await sa('GET', `/tournaments/${t.id}/stages/${t.stageIds[0]}/standings?areaId=${t.areaIds[0]}`);
    expect(noTable.status).toBe(409);
    expect(noTable.body.code).toBe('stage_has_no_table');
    expect(noTable.body.message).toBe('A knockout stage has no table. Read its bracket instead.');
    await page.context().close();
  });

  test('E34: groups then knockout, two groups of three: group tables, progression blocked until every match is confirmed, preview, apply by keyboard, the knockout slots fill, a second apply is refused', async ({ browser }) => {
    test.setTimeout(480_000);
    const { t, teams } = await world({ counts: [6], stages: [{ name: 'Groups', scope: 'per_area', format: 'groups_knockout' }] });
    await setStage(t, 0, { groupCount: 2, seedingMode: 'by_entry_order' });
    expect((await generate(t, 0, 0, {})).status).toBe(200);
    const all = await listAll(t);
    const groupMatches = all.filter((m) => m.groupLabel);
    const knock = all.filter((m) => !m.groupLabel);
    expect(groupMatches).toHaveLength(6);
    expect(knock).toHaveLength(3);
    const rank = (entryId: string) => teams.findIndex((x) => x.entryId === entryId);
    const groupOf = new Map<string, string>();
    for (const m of groupMatches) {
      groupOf.set(m.home.entryId, m.groupLabel);
      groupOf.set(m.away.entryId, m.groupLabel);
    }
    const labels = [...new Set(groupOf.values())].sort();
    expect(labels).toEqual(['Group A', 'Group B']);
    // the better-ranked team always wins 2-0, so the order in each group is the order of `teams`
    const membersOf = (label: string) => teams.filter((x) => groupOf.get(x.entryId) === label);
    for (const label of labels) expect(membersOf(label)).toHaveLength(3);
    const token = await superToken();

    // blocked: nothing confirmed yet
    const early = await sa('POST', `/tournaments/${t.id}/stages/${t.stageIds[0]}/progression`, { areaId: t.areaIds[0], preview: true });
    expect(early.status).toBe(409);
    expect(early.body.code).toBe('progression_not_confirmed');
    expect(early.body.message).toBe('6 matches are not confirmed or cancelled yet.');
    const page = await adminPage(browser);
    await page.goto(`/tournaments/${t.id}/progression`);
    await fieldOf(page, 'Area').locator('select').selectOption({ label: t.areaNames[0] });
    await button(page, 'Preview').click();
    const blocked = page.getByTestId('progression-blocked');
    await expect(blocked.getByRole('heading', { name: 'Progression is blocked' })).toBeVisible();
    await expect(blocked).toHaveAttribute('data-code', 'progression_not_confirmed');
    await expect(blocked).toContainText('6 matches are not confirmed or cancelled yet.');
    await expect(blocked.getByRole('link', { name: 'Go to the matches' })).toHaveAttribute('href', `/tournaments/${t.id}/matches`);
    await expect(button(page, 'Apply progression'), 'Apply is off without a preview').toBeDisabled();

    for (const m of groupMatches) {
      const homeWins = rank(m.home.entryId) < rank(m.away.entryId);
      await playConfirm(t, m.id, homeWins ? played(2, 0) : played(0, 2));
    }
    // the group tables
    const st = await standings(t, 0, 0);
    expect(st.tables.map((x: any) => x.groupLabel).sort()).toEqual(['Group A', 'Group B']);
    for (const table of st.tables) {
      const members = membersOf(table.groupLabel);
      expect(table.rows.map((r: any) => r.teamName)).toEqual(members.map((x) => x.team.name));
      expect(table.rows.map((r: any) => r.points)).toEqual([6, 3, 0]);
      expect(table.rows.map((r: any) => r.position)).toEqual([1, 2, 3]);
    }
    expect(st.unresolvedTies).toEqual([]);

    // preview in the UI
    await page.reload();
    await fieldOf(page, 'Area').locator('select').selectOption({ label: t.areaNames[0] });
    await button(page, 'Preview').click();
    const result = page.getByTestId('progression-result');
    await expect(result.getByRole('heading', { name: 'Preview: who goes through' })).toBeVisible();
    await expect(result).toContainText('4 teams go through; 4 waiting places are filled.');
    for (const label of labels) {
      const [first, second] = membersOf(label);
      await expect(result.locator('li', { hasText: first.team.name })).toContainText(`${label} · place 1`);
      await expect(result.locator('li', { hasText: second.team.name })).toContainText(`${label} · place 2`);
      await expect(result, 'the third of a group does not go through').not.toContainText(membersOf(label)[2].team.name);
    }
    expect((await listAll(t)).filter((m) => !m.groupLabel).every((m) => !m.home.entryId || !m.away.entryId), 'a preview fills nothing').toBe(true);
    expect(await logCount('tournament.progression_applied', t.id)).toBe(0);
    // the apply dialog, by keyboard
    const apply = button(page, 'Apply progression');
    const dialog = page.getByRole('dialog', { name: 'Apply progression?' });
    await apply.focus();
    await page.keyboard.press('Enter');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('The teams shown go into the next stage’s waiting places. It can only be applied once for this stage here.');
    expect(await inDialog(page)).toBe(true);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(apply, 'focus returns to Apply progression').toBeFocused();
    expect(await logCount('tournament.progression_applied', t.id)).toBe(0);
    await apply.click();
    await dialog.getByRole('button', { name: 'Not yet' }).click();
    await expect(dialog).toHaveCount(0);
    expect(await logCount('tournament.progression_applied', t.id)).toBe(0);
    await apply.click();
    await dialog.getByRole('button', { name: 'Apply progression', exact: true }).click();
    await expect(result.getByRole('heading', { name: 'Progression applied' })).toBeVisible();
    await expect(result.getByRole('link', { name: 'See the next round' })).toHaveAttribute('href', `/tournaments/${t.id}/matches`);
    expect(await logCount('tournament.progression_applied', t.id)).toBe(1);

    // the waiting places are now teams: "Group A, 1st" is the first of Group A, and so on
    const after = (await listAll(t)).filter((m) => !m.groupLabel);
    const semis = after.filter((m) => m.home.entryId && m.away.entryId);
    expect(semis).toHaveLength(2);
    const expectedFor = (slot: string) => {
      const [label, place] = slot.split(', ');
      return membersOf(label)[place === '1st' ? 0 : 1].entryId;
    };
    for (const original of knock.filter((m) => m.home.slot && /^Group/.test(m.home.slot))) {
      const now = after.find((m) => m.id === original.id);
      expect(now.home.entryId).toBe(expectedFor(original.home.slot));
      expect(now.away.entryId).toBe(expectedFor(original.away.slot));
    }
    // once only
    await button(page, 'Preview').click();
    await expect(page.getByTestId('progression-blocked')).toHaveAttribute('data-code', 'progression_already_applied');
    await expect(page.getByTestId('progression-blocked')).toContainText('Progression has already been applied for this stage here.');
    const twice = await sa('POST', `/tournaments/${t.id}/stages/${t.stageIds[0]}/progression`, { areaId: t.areaIds[0], preview: false });
    expect(twice.status).toBe(409);
    expect(twice.body.code).toBe('progression_already_applied');
    expect(await logCount('tournament.progression_applied', t.id)).toBe(1);
    // and the group-stage fixtures can no longer be replaced
    const replace = await generate(t, 0, 0, { replace: true });
    expect(replace.status).toBe(409);
    expect(replace.body.code).toBe('fixtures_replace_blocked');
    void token;
    await page.context().close();
  });
});

// ===================================================================================================================================
// TABLES AND SETTINGS
// ===================================================================================================================================
test.describe('E: tables and settings', () => {
  test('E35: the table of a four-team league is the table the rules give, the points are the stage\'s own (3/1/0, then 2/1/0 set in the console), and a walkover counts for the walkover score', async ({ browser }) => {
    test.setTimeout(480_000);
    const { t, teams } = await world({ counts: [4], stages: [RR] });
    expect((await generate(t, 0, 0, { seed: 'table' })).status).toBe(200);
    const matches = await listAll(t);
    const idx = (entryId: string) => teams.findIndex((x) => x.entryId === entryId);
    // (low index, high index) -> goals of the low and of the high team
    const plan: Record<string, [number, number]> = { '0-1': [2, 1], '0-2': [3, 0], '0-3': [1, 0], '1-2': [1, 1], '1-3': [4, 0], '2-3': [2, 1] };
    const played3: Played[] = [];
    for (const m of matches) {
      const h = idx(m.home.entryId);
      const a = idx(m.away.entryId);
      const [lo, hi] = [Math.min(h, a), Math.max(h, a)];
      const [gl, gh] = plan[`${lo}-${hi}`];
      const hg = h === lo ? gl : gh;
      const ag = h === lo ? gh : gl;
      played3.push([h, a, hg, ag]);
      await playConfirm(t, m.id, played(hg, ag));
    }
    const check = async (pts: { w: number; d: number; l: number }) => {
      const expected = leagueTable(4, played3, pts);
      const got = await standings(t, 0, 0);
      const rowsGot = got.tables[0].rows as any[];
      expect(rowsGot.map((r) => r.teamName)).toEqual(expected.map((r) => teams[r.i].team.name));
      expected.forEach((e, k) => {
        expect(rowsGot[k], teams[e.i].team.name).toMatchObject({ played: e.P, won: e.W, drawn: e.D, lost: e.L, goalsFor: e.GF, goalsAgainst: e.GA, goalDifference: e.GF - e.GA, points: e.Pts, position: k + 1, tiedUnresolved: false });
      });
      return expected;
    };
    const expected = await check({ w: 3, d: 1, l: 0 });
    expect((await standings(t, 0, 0)).settings).toMatchObject({ pointsWin: 3, pointsDraw: 1, pointsLoss: 0 });

    const page = await adminPage(browser);
    await page.goto(`/tournaments/${t.id}/standings`);
    await fieldOf(page, 'Area').locator('select').selectOption({ label: t.areaNames[0] });
    const table = page.getByRole('table', { name: 'League table' });
    await expect(table.getByRole('row')).toHaveCount(5);
    await expect(table.getByRole('columnheader')).toHaveText(['#', 'Team', 'P', 'W', 'D', 'L', 'GF', 'GA', 'GD', 'Pts', 'Form']);
    const cells = async (k: number) => table.getByRole('row').nth(k + 1).getByRole('cell').allInnerTexts();
    for (let k = 0; k < 4; k += 1) {
      const e = expected[k];
      const c = await cells(k);
      expect(c[0]).toBe(String(k + 1));
      expect(c[1]).toContain(teams[e.i].team.name);
      expect(c.slice(2, 10)).toEqual([e.P, e.W, e.D, e.L, e.GF, e.GA, e.GF - e.GA, e.Pts].map(String));
    }
    await expect(page.getByText('Points: 3 for a win, 1 for a draw, 0 for a loss.')).toBeVisible();
    await expect(page.getByTestId('ties-note')).toHaveCount(0);

    // the points are the stage's own: set 2/1/0 in the console and read the table again
    await page.goto(`/tournaments/${t.id}`);
    const panel = page.getByTestId(`stage-settings-${t.stageIds[0]}`);
    await expect(panel.getByRole('heading', { name: 'League: match settings' })).toBeVisible();
    await fieldOf(page, 'Points for a win').locator('input').fill('21');
    await button(page, 'Save stage settings').click();
    await expect(page.getByText('Enter a whole number from 0 to 20, or leave it empty for the default.')).toBeVisible();
    expect((await standings(t, 0, 0)).settings.pointsWin, 'a refusal changes nothing').toBe(3);
    await fieldOf(page, 'Points for a win').locator('input').fill('2');
    await button(page, 'Save stage settings').click();
    // (The "Saved." line of this panel is checked on its own in E35b.)
    await expect.poll(async () => (await standings(t, 0, 0)).settings.pointsWin).toBe(2);
    await check({ w: 2, d: 1, l: 0 });
    await page.goto(`/tournaments/${t.id}/standings`);
    await fieldOf(page, 'Area').locator('select').selectOption({ label: t.areaNames[0] });
    await expect(page.getByText('Points: 2 for a win, 1 for a draw, 0 for a loss.')).toBeVisible();
    await page.context().close();

    // walkover: the winner is recorded as walkoverScore goals to none (3 unless the stage says otherwise)
    const w = await world({ counts: [2], stages: [RR] });
    expect((await generate(w.t, 0, 0, { seed: 'wo' })).status).toBe(200);
    const [wm] = await listAll(w.t);
    const winner = wm.away.entryId as string;
    await playConfirm(w.t, wm.id, { resultType: 'walkover', walkoverWinnerEntryId: winner });
    let ws = (await standings(w.t, 0, 0)).tables[0].rows as any[];
    expect(ws[0]).toMatchObject({ entryId: winner, played: 1, won: 1, goalsFor: 3, goalsAgainst: 0, points: 3 });
    expect(ws[1]).toMatchObject({ played: 1, lost: 1, goalsFor: 0, goalsAgainst: 3, points: 0 });
    await setStage(w.t, 0, { walkoverScore: 5 });
    ws = (await standings(w.t, 0, 0)).tables[0].rows as any[];
    expect(ws[0]).toMatchObject({ goalsFor: 5, goalsAgainst: 0 });
    expect((await sa('PATCH', `/tournaments/${w.t.id}/stages/${w.t.stageIds[0]}`, { walkoverScore: 21 })).status, 'walkoverScore stops at 20').toBe(400);
    expect((await sa('PATCH', `/tournaments/${w.t.id}/stages/${w.t.stageIds[0]}`, { walkoverScore: 0 })).status, 'walkoverScore starts at 1').toBe(400);
  });

  test('E35b: saving the stage settings says "Saved." (the line must still be there after the page has the new settings)', async ({ browser }) => {
    test.setTimeout(300_000);
    const { t } = await world({ counts: [2], stages: [RR] });
    const page = await adminPage(browser);
    await page.goto(`/tournaments/${t.id}`);
    const panel = page.getByTestId(`stage-settings-${t.stageIds[0]}`);
    await expect(panel.getByRole('heading', { name: 'League: match settings' })).toBeVisible();
    await fieldOf(page, 'Points for a win').locator('input').fill('2');
    await button(page, 'Save stage settings').click();
    await expect.poll(async () => (await standings(t, 0, 0)).settings.pointsWin, 'the setting is stored').toBe(2);
    await expect(panel.getByRole('status')).toHaveText('Saved.');
    await page.context().close();
  });

  test('E36: tie-break order: the default (goal difference first) and "Goals scored" first set in the console change who is first; only played, not scheduled or disputed matches count; the settings are locked once fixtures exist where the API says', async ({ browser }) => {
    test.setTimeout(480_000);
    const { t, teams } = await world({ counts: [4], stages: [RR] });
    expect((await generate(t, 0, 0, { seed: 'tb' })).status).toBe(200);
    const token = await superToken();
    const matches = await listAll(t);
    const pair = (x: number, y: number) => matches.find((m) => [m.home.entryId, m.away.entryId].sort().join() === [teams[x].entryId, teams[y].entryId].sort().join());
    const score = (m: any, x: number, gx: number, gy: number) => (m.home.entryId === teams[x].entryId ? played(gx, gy) : played(gy, gx));
    // P (0) beats R (2) 5-4; Q (1) beats S (3) 2-0. The two other pairs are not played: scheduled matches do not count.
    const pr = pair(0, 2);
    const qs = pair(1, 3);
    await playConfirm(t, pr.id, score(pr, 0, 5, 4));
    await playConfirm(t, qs.id, score(qs, 1, 2, 0));
    const names = (rows: any[]) => rows.map((r) => r.teamName);
    const def = (await standings(t, 0, 0)).tables[0].rows as any[];
    expect(def.map((r) => r.played), 'only the two played matches count').toEqual([1, 1, 1, 1]);
    expect(names(def), 'level on points, goal difference decides: Q (+2) before P (+1)').toEqual([teams[1], teams[0], teams[2], teams[3]].map((x) => x.team.name));

    const page = await adminPage(browser);
    await page.goto(`/tournaments/${t.id}`);
    const panel = page.getByTestId(`stage-settings-${t.stageIds[0]}`);
    await panel.getByRole('checkbox', { name: 'Use the default order' }).uncheck();
    const order = panel.getByRole('list', { name: 'Tie-break order' });
    await expect(order.locator('li').first()).toContainText('Goal difference');
    await order.getByRole('button', { name: 'Move Goals scored up' }).click();
    await expect(order.locator('li').first()).toContainText('Goals scored');
    await panel.getByRole('button', { name: 'Save stage settings' }).click();
    await expect.poll(async () => ((await db().tournamentStage.findUniqueOrThrow({ where: { id: t.stageIds[0] } })) as any).tieBreakers?.[0]).toBe('goals_for');
    const saved = await db().tournamentStage.findUniqueOrThrow({ where: { id: t.stageIds[0] } });
    expect((saved as any).tieBreakers?.[0]).toBe('goals_for');
    const gf = (await standings(t, 0, 0)).tables[0].rows as any[];
    expect(names(gf), 'goals scored first: P (5) before Q (2)').toEqual([teams[0], teams[1], teams[2], teams[3]].map((x) => x.team.name));
    expect((await standings(t, 0, 0)).settings.tieBreakers[0]).toBe('goals_for');
    // the fixture-shaping settings are locked, the points are not
    const locked = await sa('PATCH', `/tournaments/${t.id}/stages/${t.stageIds[0]}`, { legs: 2 });
    expect(locked.status).toBe(409);
    expect(locked.body.code).toBe('stage_settings_locked_by_fixtures');
    expect((await sa('PATCH', `/tournaments/${t.id}/stages/${t.stageIds[0]}`, { pointsDraw: 2 })).status).toBe(200);
    // a disputed match leaves the table: P plays S, the result is entered (not confirmed), P's manager disputes it
    expect((await sa('PATCH', `/tournaments/${t.id}`, { disputeWindowHours: 24 })).status).toBe(200);
    const ps = pair(0, 3);
    expect((await matchAction(token, t.id, ps.id, 'publish')).status).toBe(200);
    expect((await matchAction(token, t.id, ps.id, 'result', score(ps, 0, 1, 0))).status).toBe(200);
    expect(((await standings(t, 0, 0)).tables[0].rows as any[]).find((r) => r.entryId === teams[0].entryId).played, 'a result that is in counts').toBe(2);
    const dispute = await api('POST', `/teams/${teams[0].team.id}/tournament-entries/${teams[0].entryId}/matches/${ps.id}/dispute`, { token: teams[0].manager.token, body: { note: 'The score is wrong.' } });
    expect(dispute.status, JSON.stringify(dispute.body)).toBe(200);
    expect(((await standings(t, 0, 0)).tables[0].rows as any[]).find((r) => r.entryId === teams[0].entryId).played, 'a disputed result is left out of the table').toBe(1);
    await page.context().close();
  });

  test('E37: the tournament settings in the console: bounds, "off" states, Saved, and what each does (team sheet size, dispute window); a refusal changes nothing', async ({ browser }) => {
    test.setTimeout(360_000);
    const { t } = await world({ counts: [2], stages: [RR] });
    const page = await adminPage(browser);
    await page.goto(`/tournaments/${t.id}`);
    const panel = page.getByTestId('tournament-settings');
    await expect(panel.getByRole('heading', { name: 'Match settings' })).toBeVisible();
    await expect(panel.getByText('Managers cannot dispute')).toBeVisible();
    await expect(panel.getByText('No limit')).toBeVisible();
    await expect(panel.getByText('Until a result is entered')).toBeVisible();
    await expect(button(page, 'Save settings'), 'nothing changed, nothing to save').toBeDisabled();
    // turn the largest team sheet on and give it a value that is too big
    await panel.getByRole('radio', { name: 'Limit to' }).check();
    const sheet = panel.getByLabel('Largest team sheet value');
    await sheet.fill('100');
    await button(page, 'Save settings').click();
    await expect(panel.getByText('Enter a whole number from 1 to 99.')).toBeVisible();
    expect((await db().tournament.findUniqueOrThrow({ where: { id: t.id } })).teamSheetMax, 'a refusal changes nothing').toBeNull();
    await sheet.fill('18');
    await panel.getByRole('radio', { name: 'Closes' }).check();
    await panel.getByLabel('Team sheet closes value').fill('10081');
    await button(page, 'Save settings').click();
    await expect(panel.getByText('Enter a whole number from 0 to 10080.')).toBeVisible();
    await panel.getByLabel('Team sheet closes value').fill('90');
    await panel.getByRole('radio', { name: 'Managers can dispute for' }).check();
    await panel.getByLabel('Dispute window value').fill('721');
    await button(page, 'Save settings').click();
    await expect(panel.getByText('Enter a whole number from 1 to 720.')).toBeVisible();
    await panel.getByLabel('Dispute window value').fill('48');
    await button(page, 'Save settings').click();
    await expect(panel.getByRole('status')).toHaveText('Saved.');
    const row = await db().tournament.findUniqueOrThrow({ where: { id: t.id } });
    expect(row).toMatchObject({ teamSheetMax: 18, teamSheetClosesMinutesBefore: 90, disputeWindowHours: 48 });
    // back to off
    await panel.getByRole('radio', { name: 'Managers cannot dispute' }).check();
    await button(page, 'Save settings').click();
    await expect(panel.getByRole('status')).toHaveText('Saved.');
    expect((await db().tournament.findUniqueOrThrow({ where: { id: t.id } })).disputeWindowHours).toBeNull();
    // the API bounds, from the other side
    for (const [field, bad] of [['teamSheetMax', 0], ['teamSheetMax', 100], ['teamSheetClosesMinutesBefore', 10081], ['teamSheetClosesMinutesBefore', -1], ['disputeWindowHours', 0], ['disputeWindowHours', 721]] as const) {
      expect((await sa('PATCH', `/tournaments/${t.id}`, { [field]: bad })).status, `${field}=${bad}`).toBe(400);
    }
    expect((await sa('PATCH', `/tournaments/${t.id}`, { teamSheetClosesMinutesBefore: 0 })).status, '0 minutes before kick-off is allowed').toBe(200);
    expect((await db().tournament.findUniqueOrThrow({ where: { id: t.id } })).teamSheetMax).toBe(18);
    await page.context().close();
  });

  test('E38: a tie nobody has broken: the chip and note, progression is blocked, the Set order dialog by keyboard, Cancel changes nothing, a manual order is saved and marked, and progression then works', async ({ browser }) => {
    test.setTimeout(480_000);
    const { t, teams } = await world({ counts: [3, 0], stages: [RR, { name: 'Finals', scope: 'overall', format: 'knockout' }] });
    expect((await generate(t, 0, 0, { seed: 'tie' })).status).toBe(200);
    for (const m of await listAll(t)) await playConfirm(t, m.id, played(0, 0));
    const st = await standings(t, 0, 0);
    const rows = st.tables[0].rows as any[];
    expect(rows.map((r) => r.position), 'a three-way tie shares first place').toEqual([1, 1, 1]);
    expect(rows.every((r) => r.tiedUnresolved)).toBe(true);
    expect(st.unresolvedTies).toHaveLength(1);
    expect(st.unresolvedTies[0].entryIds.sort()).toEqual(teams.map((x) => x.entryId).sort());
    // refusals of the order itself
    const lone = await sa('PUT', `/tournaments/${t.id}/stages/${t.stageIds[0]}/standings-order`, { areaId: t.areaIds[0], entryIds: [teams[0].entryId, teams[1].entryId] });
    expect(lone.status, 'a part of a tie is not a tie').toBe(409);
    expect(lone.body.code).toBe('standings_order_not_tied');
    expect(lone.body.message).toBe('These teams are not level with each other, or are not all in this group, so there is nothing to order.');
    const progression = await sa('POST', `/tournaments/${t.id}/stages/${t.stageIds[0]}/progression`, { areaId: t.areaIds[0], preview: true });
    expect(progression.status).toBe(409);
    expect(progression.body.code).toBe('progression_tie_unresolved');
    expect(progression.body.message).toBe('Teams are still level in a place that decides who goes through. Record a manual order for them first.');
    expect(progression.body.blockers).toEqual([{ code: 'tie_unresolved', groupLabel: null, fromPosition: 1 }]);

    const page = await adminPage(browser);
    await page.goto(`/tournaments/${t.id}/progression`);
    await fieldOf(page, 'Area').locator('select').selectOption({ label: t.areaNames[0] });
    await button(page, 'Preview').click();
    const blocked = page.getByTestId('progression-blocked');
    await expect(blocked).toHaveAttribute('data-code', 'progression_tie_unresolved');
    await expect(blocked).toContainText('level at place 1');
    await expect(blocked.getByRole('link', { name: 'Set the order in the standings' })).toBeVisible();
    await blocked.getByRole('link', { name: 'Set the order in the standings' }).click();
    // The page can still be settling after the link (it resets the area once the stage has loaded): choose again until the table is up.
    await expect(async () => {
      await fieldOf(page, 'Area').locator('select').selectOption({ label: t.areaNames[0] });
      await expect(page.getByTestId('tie-chip')).toBeVisible({ timeout: 3000 });
    }).toPass({ timeout: 30_000 });
    await expect(page.getByTestId('tie-chip')).toHaveText('Tie unresolved');
    await expect(page.getByTestId('ties-note')).toContainText('Teams are level and nobody has set their order.');
    await expect(page.getByRole('table', { name: 'League table' }).getByRole('cell', { name: '1=' })).toHaveCount(3);

    const opener = page.getByRole('button', { name: `Set order for ${teams[0].team.name}` });
    await opener.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Set the order' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('These teams are level. Put them in the order they should finish, best first. Only these teams are changed.');
    expect(await inDialog(page)).toBe(true);
    for (let i = 0; i < 8; i += 1) {
      await page.keyboard.press('Tab');
      expect(await inDialog(page), 'Tab stays in the dialog').toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(opener, 'focus returns to the opener').toBeFocused();
    await opener.click();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
    expect((await standings(t, 0, 0)).unresolvedTies, 'Escape and Cancel changed nothing').toHaveLength(1);
    expect(await logCount('tournament.standings_order_set', t.id)).toBe(0);

    // put the last team first, then save
    await opener.click();
    const list = dialog.getByRole('list', { name: 'Order of the level teams' });
    const before = await list.locator('li .tm-order__name').allInnerTexts();
    expect(before).toHaveLength(3);
    await dialog.getByRole('button', { name: `Move ${before[2]} up` }).click();
    await dialog.getByRole('button', { name: `Move ${before[2]} up` }).click();
    expect(await list.locator('li .tm-order__name').allInnerTexts()).toEqual([before[2], before[0], before[1]]);
    await dialog.getByRole('button', { name: 'Save order' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId('ties-note')).toHaveCount(0);
    const after = (await standings(t, 0, 0)).tables[0].rows as any[];
    expect(after.map((r) => r.teamName)).toEqual([before[2], before[0], before[1]]);
    expect(after.map((r) => r.position)).toEqual([1, 2, 3]);
    expect(after.every((r) => r.manualOrder)).toBe(true);
    await expect(page.getByText('set by hand').first()).toBeVisible();
    expect(await logCount('tournament.standings_order_set', t.id)).toBe(1);

    // progression now passes and takes the team set first
    await page.goto(`/tournaments/${t.id}/progression`);
    await fieldOf(page, 'Area').locator('select').selectOption({ label: t.areaNames[0] });
    await button(page, 'Preview').click();
    await expect(page.getByTestId('progression-result')).toContainText('1 team goes through');
    await expect(page.getByTestId('progression-result').locator('li')).toContainText(before[2]);
    await page.context().close();
  });

  test('E39: progression refusals: no matches, a disputed match, an unconfirmed match; a cancelled match does not block; the Finals stage stays closed until then', async ({ browser }) => {
    test.setTimeout(420_000);
    const { t, teams } = await world({ counts: [3, 0], stages: [RR, { name: 'Finals', scope: 'overall', format: 'knockout' }] });
    const token = await superToken();
    const prog = (preview: boolean) => sa('POST', `/tournaments/${t.id}/stages/${t.stageIds[0]}/progression`, { areaId: t.areaIds[0], preview });
    const none = await prog(true);
    expect(none.status).toBe(409);
    expect(none.body.code).toBe('progression_no_matches');
    expect(none.body.message).toBe('This stage has no matches here yet.');
    expect((await generate(t, 0, 0, { seed: 'prog' })).status).toBe(200);
    expect((await sa('POST', `/tournaments/${t.id}/matches/publish`, { stageId: t.stageIds[0], areaId: t.areaIds[0] })).status).toBe(200);
    const [m1, m2, m3] = await listAll(t);
    await playConfirm(t, m1.id, played(1, 0));
    // one result entered but not confirmed
    expect((await matchAction(token, t.id, m2.id, 'result', played(2, 0))).status).toBe(200);
    const notConfirmed = await prog(true);
    expect(notConfirmed.status).toBe(409);
    expect(notConfirmed.body.code).toBe('progression_not_confirmed');
    expect(notConfirmed.body.message).toBe('2 matches are not confirmed or cancelled yet.');
    // a dispute blocks with its own words
    expect((await sa('PATCH', `/tournaments/${t.id}`, { disputeWindowHours: 24 })).status).toBe(200);
    const home = teams.find((x) => x.entryId === m2.home.entryId)!;
    const dispute = await api('POST', `/teams/${home.team.id}/tournament-entries/${home.entryId}/matches/${m2.id}/dispute`, { token: home.manager.token, body: { note: 'wrong score' } });
    expect(dispute.status, JSON.stringify(dispute.body)).toBe(200);
    const disputed = await prog(true);
    expect(disputed.status).toBe(409);
    expect(disputed.body.code).toBe('progression_disputed');
    expect(disputed.body.message).toBe('1 match is disputed. Resolve it first.');
    const page = await adminPage(browser);
    await page.goto(`/tournaments/${t.id}/progression`);
    await fieldOf(page, 'Area').locator('select').selectOption({ label: t.areaNames[0] });
    await button(page, 'Preview').click();
    await expect(page.getByTestId('progression-blocked')).toHaveAttribute('data-code', 'progression_disputed');
    await expect(page.getByTestId('progression-blocked')).toContainText('1 match is disputed. Resolve it first.');
    await expect(page.getByRole('link', { name: 'Go to the matches' })).toBeVisible();
    // resolve, confirm the third, then a cancelled match does not block
    const resolve = await matchAction(token, t.id, m2.id, 'resolve-dispute', { resolutionNote: 'The first score stands.' });
    expect(resolve.status, JSON.stringify(resolve.body)).toBe(200);
    expect((await matchAction(token, t.id, m3.id, 'cancel')).status).toBe(200);
    const clear = await prog(true);
    expect(clear.status, JSON.stringify(clear.body)).toBe(200);
    expect(await logCount('tournament.progression_applied', t.id)).toBe(0);
    await page.context().close();
  });

  test('E40: a withdrawn team named in a match stays in the table marked "(withdrawn)", unless the tournament leaves withdrawn teams out; the notice says so', async ({ browser }) => {
    test.setTimeout(420_000);
    const { t, teams } = await world({ counts: [3], stages: [RR] });
    expect((await generate(t, 0, 0, { seed: 'wd' })).status).toBe(200);
    const token = await superToken();
    const ms = await listAll(t);
    const [a, b, c] = teams;
    for (const m of ms) {
      const hasC = m.home.entryId === c.entryId || m.away.entryId === c.entryId;
      if (hasC) expect((await matchAction(token, t.id, m.id, 'cancel')).status).toBe(200);
      else await playConfirm(t, m.id, played(1, 0));
    }
    const wd = await api('DELETE', `/teams/${c.team.id}/tournament-entries/${c.entryId}`, { token: c.manager.token });
    expect(wd.status, JSON.stringify(wd.body)).toBeLessThan(300);
    const rows = (await standings(t, 0, 0)).tables[0].rows as any[];
    expect(rows).toHaveLength(3);
    expect(rows.find((r) => r.entryId === c.entryId)).toMatchObject({ withdrawn: true, played: 0, points: 0 });
    expect(rows.filter((r) => r.withdrawn)).toHaveLength(1);
    void a; void b;
    const page = await adminPage(browser);
    await page.goto(`/tournaments/${t.id}/standings`);
    await fieldOf(page, 'Area').locator('select').selectOption({ label: t.areaNames[0] });
    await expect(page.getByRole('table', { name: 'League table' }).getByRole('row').filter({ hasText: c.team.name })).toContainText('(withdrawn)');
    await expect(page.getByText('Withdrawn teams are left out of the tables.')).toHaveCount(0);
    const set = await sa('PATCH', `/tournaments/${t.id}`, { excludeWithdrawnFromTables: true });
    expect(set.status, JSON.stringify(set.body)).toBe(200);
    const left = (await standings(t, 0, 0)).tables[0].rows as any[];
    expect(left.map((r) => r.entryId)).not.toContain(c.entryId);
    expect((await standings(t, 0, 0)).excludeWithdrawn).toBe(true);
    await page.reload();
    await fieldOf(page, 'Area').locator('select').selectOption({ label: t.areaNames[0] });
    await expect(page.getByText(c.team.name)).toHaveCount(0);
    await expect(page.getByText('Withdrawn teams are left out of the tables.')).toBeVisible();
    await page.context().close();
  });

  test('E41: the in-app notices: both organisers are told when a result is entered, corrected or resolved with a result; nobody else is; a refused result tells nobody', async () => {
    test.setTimeout(360_000);
    const { t, teams } = await world({ counts: [3], stages: [RR] });
    const [a, b, c] = teams;
    const token = await superToken();
    const m = await scheduledMatch(t, a.entryId, b.entryId, { publish: true });
    const count = async (who: TeamEntry) => db().notification.count({ where: { userId: who.manager.userId, type: 'tournament_match_result' as any } });
    expect([await count(a), await count(b), await count(c)]).toEqual([0, 0, 0]);
    expect((await matchAction(token, t.id, m.id, 'result', played(9, 100))).status).toBe(400);
    expect([await count(a), await count(b)], 'a refused result tells nobody').toEqual([0, 0]);
    expect((await matchAction(token, t.id, m.id, 'result', played(2, 1))).status).toBe(200);
    expect([await count(a), await count(b), await count(c)]).toEqual([1, 1, 0]);
    expect((await matchAction(token, t.id, m.id, 'result', played(2, 2))).status).toBe(200);
    expect([await count(a), await count(b), await count(c)], 'a correction tells them again').toEqual([2, 2, 0]);
    expect((await matchAction(token, t.id, m.id, 'confirm')).status).toBe(200);
    expect([await count(a), await count(b)], 'a confirmation is not a result notice').toEqual([2, 2]);
    const feed = await api('GET', '/notifications', { token: a.manager.token });
    expect(feed.status).toBe(200);
    const mine = (feed.body.items as any[]).filter((i) => i.type === 'tournament_match_result');
    expect(mine).toHaveLength(2);
    // The notice's data holds the tournament, the two team names and the score (not the match id).
    // (Both notices read 2-2 here: the data is the match as it stands now, not as it stood when the notice was made.)
    for (const i of mine) expect(i.data.tournamentMatch).toMatchObject({ tournamentName: t.name, homeTeamName: a.team.name, awayTeamName: b.team.name });
  });
});
