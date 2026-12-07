import { BEST_RUNNERS_UP_LABEL } from './tournament-fixture.constants';
import { ResolvedStageSettings } from './tournament-stage-settings';
import { FORM_LENGTH, FormResult, TieBreakCode } from './tournament-stage.constants';

// TRN-4B (Decision Log #803). STANDINGS, pure and COMPUTED ON READ (never stored). Entries and matches in; tables out.
//
//   counted   a match whose status is result_entered or confirmed AND whose resultType is played or walkover. A disputed, cancelled,
//             postponed or scheduled match is left out. A walkover is a win for its winner, recorded as `walkoverScore` goals to none.
//   points    from the stage's own points settings (win, draw, loss), never a fixed system.
//   order     points first, then the stage's tie-break codes in order. The head-to-head codes use a mini table of ONLY the tied teams.
//             When a tie breaks into smaller ties, every smaller tie starts again from the first code (the usual way).
//   ties      teams still level after every code share a position and are marked tiedUnresolved. Nothing here picks one at random.
//             A coordinator can record a manual order for such a tie (the lots are drawn on paper and typed in): it is used only while
//             exactly that tie still exists.

export const COUNTED_STATUSES = ['result_entered', 'confirmed'] as const;
export const COUNTED_RESULT_TYPES = ['played', 'walkover'] as const;

export interface StandingsEntry {
  entryId: string;
  teamId: string;
  teamName: string;
  areaName: string | null;
  /** The entry is no longer approved (it withdrew or was removed). */
  withdrawn: boolean;
  /** The group this team plays in, or null for a stage without groups. */
  groupLabel: string | null;
}

export interface StandingsMatch {
  matchNumber: number | null;
  /** Orders a team's matches for the form column. */
  at: Date | null;
  homeEntryId: string | null;
  awayEntryId: string | null;
  status: string;
  resultType: string | null;
  homeScore: number | null;
  awayScore: number | null;
  walkoverWinnerEntryId: string | null;
}

export interface ManualOrderRow {
  groupLabel: string | null;
  position: number;
  entryId: string;
}

export interface StandingsRow {
  entryId: string;
  teamId: string;
  teamName: string;
  areaName: string | null;
  withdrawn: boolean;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  form: FormResult[];
  position: number;
  /** Still level with at least one other team after every tie-break and no manual order recorded. */
  tiedUnresolved: boolean;
  /** Placed by a recorded manual order, not by the codes. */
  manualOrder: boolean;
}

export interface StandingsTable {
  groupLabel: string | null;
  rows: StandingsRow[];
}

interface Counted {
  home: string;
  away: string;
  homeGoals: number;
  awayGoals: number;
  at: number;
  matchNumber: number;
  /** The walkover's winner, or null for a played match. */
  walkoverWinner: string | null;
}

export function isCounted(m: Pick<StandingsMatch, 'status' | 'resultType'>): boolean {
  return (COUNTED_STATUSES as readonly string[]).includes(m.status) && (COUNTED_RESULT_TYPES as readonly string[]).includes(m.resultType ?? '');
}

/** The goals a counted match is worth to each side (a walkover is walkoverScore to none). Null when it cannot be counted. */
export function countedOf(m: StandingsMatch, walkoverScore: number): Counted | null {
  if (!isCounted(m) || !m.homeEntryId || !m.awayEntryId) return null;
  const base = { home: m.homeEntryId, away: m.awayEntryId, at: m.at ? m.at.getTime() : 0, matchNumber: m.matchNumber ?? 0 };
  if (m.resultType === 'walkover') {
    const winner = m.walkoverWinnerEntryId;
    if (winner !== m.homeEntryId && winner !== m.awayEntryId) return null;
    return { ...base, homeGoals: winner === m.homeEntryId ? walkoverScore : 0, awayGoals: winner === m.awayEntryId ? walkoverScore : 0, walkoverWinner: winner };
  }
  if (m.homeScore === null || m.awayScore === null) return null;
  return { ...base, homeGoals: m.homeScore, awayGoals: m.awayScore, walkoverWinner: null };
}

interface Stats {
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  points: number;
  results: Array<{ at: number; matchNumber: number; result: FormResult }>;
}

const blank = (): Stats => ({ played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0, results: [] });

/** Adds the counted matches among `ids` (both teams in the set) to blank stats, using the stage's points. */
function tally(ids: ReadonlySet<string>, counted: Counted[], s: Pick<ResolvedStageSettings, 'pointsWin' | 'pointsDraw' | 'pointsLoss'>): Map<string, Stats> {
  const stats = new Map<string, Stats>([...ids].map((id) => [id, blank()]));
  for (const m of counted) {
    if (!ids.has(m.home) || !ids.has(m.away)) continue;
    const h = stats.get(m.home) as Stats;
    const a = stats.get(m.away) as Stats;
    h.played++;
    a.played++;
    h.gf += m.homeGoals;
    h.ga += m.awayGoals;
    a.gf += m.awayGoals;
    a.ga += m.homeGoals;
    const outcome = m.homeGoals === m.awayGoals ? 'D' : m.homeGoals > m.awayGoals ? 'H' : 'A';
    if (outcome === 'D') {
      h.drawn++;
      a.drawn++;
      h.points += s.pointsDraw;
      a.points += s.pointsDraw;
    } else {
      const [win, lose] = outcome === 'H' ? [h, a] : [a, h];
      win.won++;
      lose.lost++;
      win.points += s.pointsWin;
      lose.points += s.pointsLoss;
    }
    const resultFor = (side: 'H' | 'A'): FormResult => (outcome === 'D' ? 'D' : outcome === side ? 'W' : 'L');
    h.results.push({ at: m.at, matchNumber: m.matchNumber, result: resultFor('H') });
    a.results.push({ at: m.at, matchNumber: m.matchNumber, result: resultFor('A') });
  }
  return stats;
}

type Better = number; // higher is better for every key (a lower-is-better count is negated)

function keyFor(code: TieBreakCode, id: string, group: readonly string[], overall: Map<string, Stats>, counted: Counted[], s: ResolvedStageSettings): Better | null {
  const o = overall.get(id) as Stats;
  switch (code) {
    case 'goal_difference':
      return o.gf - o.ga;
    case 'goals_for':
      return o.gf;
    case 'wins':
      return o.won;
    case 'fewest_goals_against':
      return -o.ga;
    case 'head_to_head_points':
    case 'head_to_head_goal_difference': {
      const mini = tally(new Set(group), counted, s).get(id) as Stats;
      return code === 'head_to_head_points' ? mini.points : mini.gf - mini.ga;
    }
  }
}

/** Orders `ids` (all level on points) by the codes. Returns the ties in order, best first; a part with more than one id is still level. */
function breakTies(ids: string[], codes: readonly TieBreakCode[], overall: Map<string, Stats>, counted: Counted[], s: ResolvedStageSettings): string[][] {
  if (ids.length <= 1) return [ids];
  for (const code of codes) {
    const keys = new Map(ids.map((id) => [id, keyFor(code, id, ids, overall, counted, s)]));
    if ([...keys.values()].some((k) => k === null)) continue;
    const distinct = [...new Set(keys.values() as Iterable<number>)].sort((a, b) => b - a);
    if (distinct.length < 2) continue;
    return distinct.flatMap((value) => breakTies(ids.filter((id) => keys.get(id) === value), codes, overall, counted, s));
  }
  return [ids];
}

interface RankArgs {
  entries: StandingsEntry[];
  counted: Counted[];
  settings: ResolvedStageSettings;
  manual: ManualOrderRow[];
}

function rankEntries({ entries, counted, settings, manual }: RankArgs): StandingsRow[] {
  const ids = new Set(entries.map((e) => e.entryId));
  const overall = tally(ids, counted, settings);
  const byId = new Map(entries.map((e) => [e.entryId, e]));
  const manualOf = new Map(manual.map((m) => [m.entryId, m.position]));

  // Points first, then the codes inside each points level.
  const levels = [...new Set([...overall.values()].map((v) => v.points))].sort((a, b) => b - a);
  const parts: string[][] = levels.flatMap((p) => breakTies([...ids].filter((id) => (overall.get(id) as Stats).points === p), settings.tieBreakers, overall, counted, settings));

  const rows: StandingsRow[] = [];
  let position = 1;
  for (const part of parts) {
    const byName = [...part].sort((a, b) => (byId.get(a) as StandingsEntry).teamName.localeCompare((byId.get(b) as StandingsEntry).teamName, 'en') || a.localeCompare(b));
    const tied = part.length > 1;
    const recorded = tied && part.every((id) => manualOf.has(id));
    const ordered = recorded ? [...part].sort((a, b) => (manualOf.get(a) as number) - (manualOf.get(b) as number) || a.localeCompare(b)) : byName;
    ordered.forEach((id, i) => rows.push(row(byId.get(id) as StandingsEntry, overall.get(id) as Stats, recorded ? position + i : position, tied && !recorded, recorded)));
    position += part.length;
  }
  return rows;
}

function row(e: StandingsEntry, s: Stats, position: number, tiedUnresolved: boolean, manualOrder: boolean): StandingsRow {
  const form = [...s.results].sort((a, b) => a.at - b.at || a.matchNumber - b.matchNumber).slice(-FORM_LENGTH).map((r) => r.result);
  return {
    entryId: e.entryId,
    teamId: e.teamId,
    teamName: e.teamName,
    areaName: e.areaName,
    withdrawn: e.withdrawn,
    played: s.played,
    won: s.won,
    drawn: s.drawn,
    lost: s.lost,
    goalsFor: s.gf,
    goalsAgainst: s.ga,
    goalDifference: s.gf - s.ga,
    points: s.points,
    form,
    position,
    tiedUnresolved,
    manualOrder,
  };
}

export interface ComputeInput {
  entries: StandingsEntry[];
  matches: StandingsMatch[];
  settings: ResolvedStageSettings;
  excludeWithdrawn: boolean;
  /** Recorded manual orders for this stage-area (every group). */
  manualOrders?: ManualOrderRow[];
}

/** One table per group (or a single table with a null group label). Tables are ordered by group label, rows by position. */
export function computeStandings(input: ComputeInput): StandingsTable[] {
  const entries = input.excludeWithdrawn ? input.entries.filter((e) => !e.withdrawn) : input.entries;
  const kept = new Set(entries.map((e) => e.entryId));
  const counted = input.matches
    .map((m) => countedOf(m, input.settings.walkoverScore))
    .filter((m): m is Counted => m !== null && kept.has(m.home) && kept.has(m.away));
  const labels = [...new Set(entries.map((e) => e.groupLabel))].sort((a, b) => (a ?? '').localeCompare(b ?? '', 'en', { numeric: true }));
  return labels.map((groupLabel) => ({
    groupLabel,
    rows: rankEntries({
      entries: entries.filter((e) => e.groupLabel === groupLabel),
      counted,
      settings: input.settings,
      manual: (input.manualOrders ?? []).filter((m) => m.groupLabel === groupLabel),
    }),
  }));
}

/**
 * The best teams from one place across the groups, ranked by the standings rules over their own group results (the head-to-head
 * codes are skipped: those teams never met). Ties here are unresolved unless a manual order for BEST_RUNNERS_UP_LABEL names them.
 */
export function rankAcrossGroups(rows: StandingsRow[], settings: ResolvedStageSettings, manualOrders: ManualOrderRow[]): StandingsTable {
  const ranked = rankFromRows(rows, settings, manualOrders.filter((m) => m.groupLabel === BEST_RUNNERS_UP_LABEL));
  return { groupLabel: BEST_RUNNERS_UP_LABEL, rows: ranked };
}

/** Ranking from finished rows (points, then the codes that need only the row's own totals). */
function rankFromRows(rows: StandingsRow[], settings: ResolvedStageSettings, manual: ManualOrderRow[]): StandingsRow[] {
  const manualOf = new Map(manual.map((m) => [m.entryId, m.position]));
  const value = (code: TieBreakCode, r: StandingsRow): number | null => {
    switch (code) {
      case 'goal_difference':
        return r.goalDifference;
      case 'goals_for':
        return r.goalsFor;
      case 'wins':
        return r.won;
      case 'fewest_goals_against':
        return -r.goalsAgainst;
      default:
        return null; // head-to-head codes: these teams never met
    }
  };
  const split = (part: StandingsRow[]): StandingsRow[][] => {
    if (part.length <= 1) return [part];
    for (const code of settings.tieBreakers) {
      const keys = part.map((r) => value(code, r));
      if (keys.some((k) => k === null)) continue;
      const distinct = [...new Set(keys as number[])].sort((a, b) => b - a);
      if (distinct.length < 2) continue;
      return distinct.flatMap((v) => split(part.filter((r) => value(code, r) === v)));
    }
    return [part];
  };
  const levels = [...new Set(rows.map((r) => r.points))].sort((a, b) => b - a);
  const out: StandingsRow[] = [];
  let position = 1;
  for (const p of levels) {
    for (const part of split(rows.filter((r) => r.points === p))) {
      const tied = part.length > 1;
      const recorded = tied && part.every((r) => manualOf.has(r.entryId));
      const ordered = recorded
        ? [...part].sort((a, b) => (manualOf.get(a.entryId) as number) - (manualOf.get(b.entryId) as number) || a.entryId.localeCompare(b.entryId))
        : [...part].sort((a, b) => a.teamName.localeCompare(b.teamName, 'en') || a.entryId.localeCompare(b.entryId));
      ordered.forEach((r, i) => out.push({ ...r, position: recorded ? position + i : position, tiedUnresolved: tied && !recorded, manualOrder: recorded }));
      position += part.length;
    }
  }
  return out;
}

/** The ties that are still unresolved in a table: the position they share, how many teams, and which. */
export function unresolvedTies(table: StandingsTable): Array<{ groupLabel: string | null; fromPosition: number; entryIds: string[] }> {
  const byPosition = new Map<number, string[]>();
  for (const r of table.rows) if (r.tiedUnresolved) byPosition.set(r.position, [...(byPosition.get(r.position) ?? []), r.entryId]);
  return [...byPosition.entries()].map(([fromPosition, entryIds]) => ({ groupLabel: table.groupLabel, fromPosition, entryIds }));
}
