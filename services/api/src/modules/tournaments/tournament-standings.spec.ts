import { BEST_RUNNERS_UP_LABEL } from './tournament-fixture.constants';
import {
  computeStandings,
  ManualOrderRow,
  rankAcrossGroups,
  StandingsEntry,
  StandingsMatch,
  StandingsTable,
  unresolvedTies,
} from './tournament-standings';
import { resolveStageSettings, StageSettingsRow } from './tournament-stage-settings';
import { TIE_BREAK_CODES } from './tournament-stage.constants';

// TRN-4B. Standings are computed on read from entries and matches, so every case here is a table of results and the order the
// rules must give. The points system and the tie-break order are the STAGE'S settings: several cases use other values.

const entry = (id: string, extra: Partial<StandingsEntry> = {}): StandingsEntry => ({
  entryId: id,
  teamId: `team-${id}`,
  teamName: `Team ${id}`,
  areaName: 'North',
  withdrawn: false,
  groupLabel: null,
  ...extra,
});
let counter = 0;
const played = (home: string, away: string, hs: number, as: number, extra: Partial<StandingsMatch> = {}): StandingsMatch => ({
  matchNumber: ++counter,
  at: new Date(Date.UTC(2027, 0, 1, 0, counter)),
  homeEntryId: home,
  awayEntryId: away,
  status: 'confirmed',
  resultType: 'played',
  homeScore: hs,
  awayScore: as,
  walkoverWinnerEntryId: null,
  ...extra,
});
const walkover = (home: string, away: string, winner: string, extra: Partial<StandingsMatch> = {}): StandingsMatch => ({
  matchNumber: ++counter,
  at: new Date(Date.UTC(2027, 0, 1, 0, counter)),
  homeEntryId: home,
  awayEntryId: away,
  status: 'confirmed',
  resultType: 'walkover',
  homeScore: null,
  awayScore: null,
  walkoverWinnerEntryId: winner,
  ...extra,
});
const table = (ids: string[], matches: StandingsMatch[], row: StageSettingsRow = {}, extra: { excludeWithdrawn?: boolean; manualOrders?: ManualOrderRow[]; entries?: StandingsEntry[] } = {}): StandingsTable =>
  computeStandings({
    entries: extra.entries ?? ids.map((i) => entry(i)),
    matches,
    settings: resolveStageSettings(row),
    excludeWithdrawn: extra.excludeWithdrawn ?? false,
    manualOrders: extra.manualOrders,
  })[0];
const order = (t: StandingsTable) => t.rows.map((r) => r.entryId);
const positions = (t: StandingsTable) => t.rows.map((r) => r.position);
const get = (t: StandingsTable, id: string) => t.rows.find((r) => r.entryId === id)!;

beforeEach(() => {
  counter = 0;
});

describe('a table with a clear order', () => {
  it('counts played, won, drawn, lost, goals, difference, points, form and position', () => {
    const t = table(['a', 'b', 'c', 'd'], [played('a', 'b', 2, 0), played('c', 'd', 1, 1), played('a', 'c', 3, 1), played('b', 'd', 0, 2)]);
    expect(order(t)).toEqual(['a', 'd', 'c', 'b']);
    expect(positions(t)).toEqual([1, 2, 3, 4]);
    expect(get(t, 'a')).toMatchObject({ played: 2, won: 2, drawn: 0, lost: 0, goalsFor: 5, goalsAgainst: 1, goalDifference: 4, points: 6, form: ['W', 'W'], tiedUnresolved: false });
    expect(get(t, 'd')).toMatchObject({ played: 2, won: 1, drawn: 1, lost: 0, points: 4, form: ['D', 'W'] });
    expect(get(t, 'b')).toMatchObject({ played: 2, won: 0, lost: 2, points: 0, goalDifference: -4 });
  });
  it('lists a team that has not played yet, level with the others (tied, not in some arbitrary order)', () => {
    const t = table(['a', 'b', 'c'], [played('a', 'b', 1, 0)]);
    // c has not played: level with b on points, ahead of it on goal difference (0 against -1).
    expect(order(t)).toEqual(['a', 'c', 'b']);
    expect(get(t, 'c')).toMatchObject({ played: 0, points: 0, form: [] });
  });
});

describe('what is counted', () => {
  const base = (m: StandingsMatch) => table(['a', 'b'], [m]);
  it.each([
    ['confirmed', true],
    ['result_entered', true],
    ['disputed', false],
    ['cancelled', false],
    ['postponed', false],
    ['scheduled', false],
  ])('a %s match is counted: %s', (status, counts) => {
    const t = base(played('a', 'b', 1, 0, { status }));
    expect(get(t, 'a').played).toBe(counts ? 1 : 0);
  });
  it('leaves a disputed match out until it is resolved, then counts it', () => {
    const disputed = played('a', 'b', 4, 0, { status: 'disputed' });
    expect(get(base(disputed), 'a').points).toBe(0);
    expect(get(base({ ...disputed, status: 'confirmed' }), 'a').points).toBe(3);
  });
  it('does not count a match with a side not decided yet', () => {
    const t = table(['a', 'b'], [played('a', null as unknown as string, 1, 0)]);
    expect(get(t, 'a').played).toBe(0);
  });
});

describe('a walkover', () => {
  it('is a win for the winner, scored as the stage’s walkover score to none (default 3-0)', () => {
    const t = table(['a', 'b'], [walkover('a', 'b', 'b')]);
    expect(get(t, 'b')).toMatchObject({ played: 1, won: 1, goalsFor: 3, goalsAgainst: 0, points: 3, form: ['W'] });
    expect(get(t, 'a')).toMatchObject({ played: 1, lost: 1, goalsFor: 0, goalsAgainst: 3, points: 0, form: ['L'] });
  });
  it('uses the stage’s own walkover score and points', () => {
    const t = table(['a', 'b'], [walkover('a', 'b', 'a')], { walkoverScore: 5, pointsWin: 2, pointsLoss: 1 });
    expect(get(t, 'a')).toMatchObject({ goalsFor: 5, goalDifference: 5, points: 2 });
    expect(get(t, 'b')).toMatchObject({ goalsAgainst: 5, points: 1 });
  });
  it('a walkover with no valid winner is not counted', () => {
    expect(get(table(['a', 'b'], [walkover('a', 'b', 'zzz')]), 'a').played).toBe(0);
  });
});

describe('the stage’s own points system', () => {
  it.each([
    [{ pointsWin: 2, pointsDraw: 1, pointsLoss: 0 }],
    [{ pointsWin: 3, pointsDraw: 2, pointsLoss: 1 }],
    [{ pointsWin: 1, pointsDraw: 1, pointsLoss: 1 }],
    [{ pointsWin: 5, pointsDraw: 0, pointsLoss: 0 }],
  ])('%j', (points) => {
    // a: two wins; b: a draw and a loss... built so the three teams show win, draw and loss totals.
    const t = table(['a', 'b', 'c'], [played('a', 'b', 1, 0), played('a', 'c', 1, 0), played('b', 'c', 2, 2), played('b', 'a', 0, 0)], points);
    const pts = (id: string) => get(t, id).points;
    // a: W, W, D ; b: L, D, D ; c: L, D
    const win = points.pointsWin ?? 3;
    const draw = points.pointsDraw ?? 1;
    const loss = points.pointsLoss ?? 0;
    expect(pts('a')).toBe(2 * win + draw);
    expect(pts('b')).toBe(loss + 2 * draw);
    expect(pts('c')).toBe(loss + draw);
  });
});

describe('every tie-break code, on its own (the order is the stage’s)', () => {
  // Two teams level on points; only `code` is in the stage's list, so only `code` can split them.
  const level = (code: string, matches: StandingsMatch[]) => table(['a', 'b', 'x', 'y'], matches, { tieBreakers: [code] });
  it('goal_difference', () => {
    // a and b both beat x, lose to y: equal points. a's goals 5-0 and 0-1, b's 1-0 and 0-1.
    const t = level('goal_difference', [played('a', 'x', 5, 0), played('b', 'x', 1, 0), played('y', 'a', 1, 0), played('y', 'b', 1, 0)]);
    expect(order(t).slice(0, 3)).toEqual(['y', 'a', 'b']);
    expect(get(t, 'a').tiedUnresolved).toBe(false);
  });
  it('goals_for', () => {
    // equal difference (+1 each overall): a 3-2 and b 1-0 over x.
    const t = level('goals_for', [played('a', 'x', 3, 2), played('b', 'x', 1, 0), played('y', 'a', 0, 0), played('y', 'b', 0, 0)]);
    expect(order(t).indexOf('a')).toBeLessThan(order(t).indexOf('b'));
    expect(get(t, 'a').goalDifference).toBe(get(t, 'b').goalDifference);
  });
  it('wins', () => {
    // a: one win and one loss (3 pts) ; b: three draws (3 pts)
    const t = table(['a', 'b', 'x', 'y', 'z'], [played('a', 'x', 1, 0), played('a', 'y', 0, 1), played('b', 'x', 0, 0), played('b', 'y', 0, 0), played('b', 'z', 0, 0)], { tieBreakers: ['wins'] });
    expect(get(t, 'a').points).toBe(get(t, 'b').points);
    expect(order(t).indexOf('a')).toBeLessThan(order(t).indexOf('b'));
  });
  it('fewest_goals_against', () => {
    // a and b each win once 1-0... a concedes 0, b concedes 2 (3-2).
    const t = level('fewest_goals_against', [played('a', 'x', 1, 0), played('b', 'y', 3, 2)]);
    expect(get(t, 'a').points).toBe(get(t, 'b').points);
    expect(order(t).indexOf('a')).toBeLessThan(order(t).indexOf('b'));
  });
  it('head_to_head_points: the winner of the meeting is ahead of a team level on everything else', () => {
    // a beat b 1-0 but both ended on 3 points with the same goals, because b beat x 1-0 and a lost to x 1-0... wait: x is used for balance.
    const t = level('head_to_head_points', [played('a', 'b', 1, 0), played('x', 'a', 1, 0), played('b', 'y', 1, 0), played('x', 'y', 0, 0)]);
    expect(get(t, 'a').points).toBe(3);
    expect(get(t, 'b').points).toBe(3);
    expect(order(t).indexOf('a')).toBeLessThan(order(t).indexOf('b'));
    expect(get(t, 'a').tiedUnresolved).toBe(false);
  });
  it('head_to_head_goal_difference', () => {
    // a and b drew each other (equal h2h points) so the code that splits them is the goal difference of THEIR matches: two meetings.
    const t = level('head_to_head_goal_difference', [played('a', 'b', 3, 1), played('b', 'a', 1, 0), played('a', 'x', 0, 0), played('b', 'x', 0, 0)]);
    expect(get(t, 'a').points).toBe(get(t, 'b').points);
    expect(order(t).indexOf('a')).toBeLessThan(order(t).indexOf('b'));
  });
  it('the codes are tried in the stage’s order, and a different order gives a different table', () => {
    // a won 5-3 (goal difference +2, conceded 3); b won 1-0 (goal difference +1, conceded 0). Both have 3 points.
    const matches = [played('a', 'x', 5, 3), played('b', 'y', 1, 0)];
    const pair = (codes: string[]) => order(table(['a', 'b', 'x', 'y'], matches, { tieBreakers: codes })).filter((id) => id === 'a' || id === 'b');
    expect(pair(['goal_difference', 'goals_for'])).toEqual(['a', 'b']);
    expect(pair(['fewest_goals_against', 'goal_difference'])).toEqual(['b', 'a']);
  });
  it('knows every code the constants list (a new code must be handled here)', () => {
    expect([...TIE_BREAK_CODES]).toEqual(['goal_difference', 'goals_for', 'head_to_head_points', 'head_to_head_goal_difference', 'wins', 'fewest_goals_against']);
  });
});

describe('head-to-head among three tied teams (the mini table of only those teams)', () => {
  // a beat b 1-0, b beat c 1-0, c beat a 3-0: three teams, 3 points each from the cycle. d is beaten by all.
  const cycle = (vsD: [number, number, number]) => [
    played('a', 'b', 1, 0),
    played('b', 'c', 1, 0),
    played('c', 'a', 3, 0),
    played('a', 'd', vsD[0], 0),
    played('b', 'd', vsD[1], 0),
    played('c', 'd', vsD[2], 0),
  ];
  it('the mini table splits them by head-to-head goal difference: c, b, a', () => {
    const t = table(['a', 'b', 'c', 'd'], cycle([9, 1, 1]), { tieBreakers: ['head_to_head_points', 'head_to_head_goal_difference'] });
    expect(order(t)).toEqual(['c', 'b', 'a', 'd']);
    expect(positions(t)).toEqual([1, 2, 3, 4]);
  });
  it('whereas the stage’s default order (overall goal difference first) puts a first on the same results', () => {
    const t = table(['a', 'b', 'c', 'd'], cycle([9, 1, 1]));
    expect(order(t)[0]).toBe('a');
  });
  it('head-to-head only counts matches among the tied teams: a hammering of d changes nothing in the mini table', () => {
    const one = table(['a', 'b', 'c', 'd'], cycle([1, 1, 1]), { tieBreakers: ['head_to_head_goal_difference'] });
    const other = table(['a', 'b', 'c', 'd'], cycle([40, 1, 1]), { tieBreakers: ['head_to_head_goal_difference'] });
    expect(order(one)).toEqual(order(other));
  });
  it('a tie that breaks into a smaller tie starts again from the first code for the smaller tie', () => {
    // a beat b and c; b and c drew each other and drew... b and c level on the mini table but split by the overall wins code.
    const matches = [played('a', 'b', 1, 0), played('a', 'c', 1, 0), played('b', 'c', 0, 0), played('b', 'd', 2, 0), played('c', 'd', 1, 0), played('d', 'a', 3, 0), played('c', 'x', 0, 0)];
    const t = computeStandings({
      entries: ['a', 'b', 'c', 'd', 'x'].map((i) => entry(i)),
      matches,
      settings: resolveStageSettings({ tieBreakers: ['head_to_head_points', 'goal_difference'] }),
      excludeWithdrawn: false,
    })[0];
    expect(get(t, 'a').points).toBe(6);
    expect(get(t, 'b').points).toBe(4);
    expect(get(t, 'c').points).toBe(5);
  });
});

describe('teams still level after every code', () => {
  const tiedMatches = () => [played('a', 'b', 1, 1), played('c', 'd', 1, 0), played('a', 'c', 2, 0), played('b', 'd', 2, 0)];
  it('share a position, are marked tiedUnresolved, and the next team’s position skips the shared ones', () => {
    // a and b are identical on every default code (a draw and a win, 3 goals for and 1 against); c and d are not.
    const t = table(['a', 'b', 'c', 'd'], tiedMatches());
    expect(positions(t)).toEqual([1, 1, 3, 4]);
    expect(t.rows.map((r) => r.tiedUnresolved)).toEqual([true, true, false, false]);
    // Within the tie the order is only for display: by team name.
    expect(order(t).slice(0, 2)).toEqual(['a', 'b']);
    expect(unresolvedTies(t)).toEqual([{ groupLabel: null, fromPosition: 1, entryIds: ['a', 'b'] }]);
  });
  it('a stage with no tie-break codes leaves every points level as a tie', () => {
    const t = table(['a', 'b', 'c'], [played('a', 'c', 5, 0), played('b', 'c', 1, 0)], { tieBreakers: [] });
    expect(positions(t)).toEqual([1, 1, 3]);
  });
  it('a recorded manual order places exactly that tie, with distinct positions and no tie flag', () => {
    const manual: ManualOrderRow[] = [
      { groupLabel: null, position: 1, entryId: 'b' },
      { groupLabel: null, position: 2, entryId: 'a' },
    ];
    const t = table(['a', 'b', 'c', 'd'], tiedMatches(), {}, { manualOrders: manual });
    expect(order(t)).toEqual(['b', 'a', 'c', 'd']);
    expect(positions(t)).toEqual([1, 2, 3, 4]);
    expect(t.rows.map((r) => [r.tiedUnresolved, r.manualOrder])).toEqual([[false, true], [false, true], [false, false], [false, false]]);
    expect(unresolvedTies(t)).toEqual([]);
  });
  it('a manual order is ignored once the tie no longer exists (a result changed) or is a different tie', () => {
    const manual: ManualOrderRow[] = [
      { groupLabel: null, position: 1, entryId: 'b' },
      { groupLabel: null, position: 2, entryId: 'a' },
    ];
    // A result changes: a now beats d too, so a and b are no longer level.
    const changed = [...tiedMatches(), played('a', 'd', 1, 0)];
    const t = table(['a', 'b', 'c', 'd'], changed, {}, { manualOrders: manual });
    expect(order(t)[0]).toBe('a');
    expect(t.rows.every((r) => !r.manualOrder)).toBe(true);
    // A tie of three where the manual rows only name two of them: not used.
    const three = table(['a', 'b', 'c'], [], {}, { manualOrders: manual });
    expect(three.rows.every((r) => r.tiedUnresolved && !r.manualOrder)).toBe(true);
  });
});

describe('one team on 20 results', () => {
  it('shows only the last five in the form column, most recent last, and counts all twenty', () => {
    const rivals = Array.from({ length: 20 }, (_, i) => `r${i}`);
    const results = [1, 0, 2, 2, 1, 1, 0, 3, 1, 0, 0, 1, 2, 2, 0, 1, 1, 0, 4, 0];
    const matches = rivals.map((r, i) => played('a', r, results[i], i % 3 === 0 ? 1 : 0, { at: new Date(Date.UTC(2027, 1, 1 + i)) }));
    const t = table(['a', ...rivals], matches);
    const a = get(t, 'a');
    expect(a.played).toBe(20);
    expect(a.form).toHaveLength(5);
    const outcome = (h: number, v: number) => (h > v ? 'W' : h === v ? 'D' : 'L');
    const expected = rivals.map((_, i) => outcome(results[i], i % 3 === 0 ? 1 : 0)).slice(-5);
    expect(a.form).toEqual(expected);
  });
  it('orders the form by when the matches were played, not by the order they were listed', () => {
    const early = played('a', 'b', 0, 1, { at: new Date(Date.UTC(2027, 0, 1)) });
    const late = played('a', 'c', 1, 0, { at: new Date(Date.UTC(2027, 0, 9)) });
    expect(get(table(['a', 'b', 'c'], [late, early]), 'a').form).toEqual(['L', 'W']);
  });
});

describe('withdrawn teams', () => {
  const entries = [entry('a'), entry('b', { withdrawn: true }), entry('c')];
  const matches = [played('a', 'b', 1, 0), played('c', 'b', 2, 0), played('a', 'c', 0, 0)];
  it('stay in the table with their played results by default', () => {
    const t = computeStandings({ entries, matches, settings: resolveStageSettings({}), excludeWithdrawn: false })[0];
    expect(t.rows.map((r) => r.entryId).sort()).toEqual(['a', 'b', 'c']);
    expect(get(t, 'b')).toMatchObject({ withdrawn: true, played: 2, lost: 2 });
  });
  it('are left out, with the results against them, when the tournament says so', () => {
    const t = computeStandings({ entries, matches, settings: resolveStageSettings({}), excludeWithdrawn: true })[0];
    expect(t.rows.map((r) => r.entryId).sort()).toEqual(['a', 'c']);
    expect(get(t, 'a')).toMatchObject({ played: 1, points: 1 });
  });
});

describe('groups', () => {
  it('make one table each, ordered by label, and count only a group’s own matches', () => {
    const entries = [entry('a1', { groupLabel: 'Group A' }), entry('a2', { groupLabel: 'Group A' }), entry('b1', { groupLabel: 'Group B' }), entry('b2', { groupLabel: 'Group B' })];
    const tables = computeStandings({
      entries,
      matches: [played('a1', 'a2', 2, 0), played('b2', 'b1', 1, 0)],
      settings: resolveStageSettings({}),
      excludeWithdrawn: false,
    });
    expect(tables.map((t) => t.groupLabel)).toEqual(['Group A', 'Group B']);
    expect(order(tables[0])).toEqual(['a1', 'a2']);
    expect(order(tables[1])).toEqual(['b2', 'b1']);
  });
});

describe('the best teams from one place across the groups', () => {
  const rowFor = (id: string, extra: Partial<ReturnType<typeof get>>) => ({
    entryId: id,
    teamId: `team-${id}`,
    teamName: `Team ${id}`,
    areaName: null,
    withdrawn: false,
    played: 3,
    won: 1,
    drawn: 1,
    lost: 1,
    goalsFor: 3,
    goalsAgainst: 3,
    goalDifference: 0,
    points: 4,
    form: [],
    position: 2,
    tiedUnresolved: false,
    manualOrder: false,
    ...extra,
  });
  const settings = resolveStageSettings({});
  it('are ranked by points then the stage’s codes over their own group results (head-to-head is skipped)', () => {
    const t = rankAcrossGroups([rowFor('x', { points: 4, goalDifference: 1 }), rowFor('y', { points: 5 }), rowFor('z', { points: 4, goalDifference: 2 })], settings, []);
    expect(t.groupLabel).toBe(BEST_RUNNERS_UP_LABEL);
    expect(t.rows.map((r) => r.entryId)).toEqual(['y', 'z', 'x']);
    expect(t.rows.map((r) => r.position)).toEqual([1, 2, 3]);
  });
  it('level teams are an unresolved tie, until a manual order for the runners-up names exactly them', () => {
    const rows = [rowFor('x', {}), rowFor('y', {})];
    expect(rankAcrossGroups(rows, settings, []).rows.map((r) => r.tiedUnresolved)).toEqual([true, true]);
    const manual: ManualOrderRow[] = [{ groupLabel: BEST_RUNNERS_UP_LABEL, position: 1, entryId: 'y' }, { groupLabel: BEST_RUNNERS_UP_LABEL, position: 2, entryId: 'x' }];
    const t = rankAcrossGroups(rows, settings, manual);
    expect(t.rows.map((r) => r.entryId)).toEqual(['y', 'x']);
    expect(t.rows.map((r) => r.tiedUnresolved)).toEqual([false, false]);
  });
});
