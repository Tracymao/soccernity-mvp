import { MAX_GOAL_MINUTE, MAX_GOALS_PER_MATCH, MAX_MATCH_SCORE, TournamentMatchResultType } from './tournament-match.constants';

// TRN-4A (Decision Log #792). THE ONE RESULT RULE, pure: given what a coordinator typed and the match's own facts
// (its two sides and whether it must produce a winner), either a refusal with a code or the exact values to store.
// `winnerEntryId` is COMPUTED here from the scores and penalties and is never accepted from a client.
//
//   played    both scores are whole numbers from 0 to MAX_MATCH_SCORE (a typo guard).
//             mustHaveWinner false: penalties are refused.
//             mustHaveWinner true:  a drawn match needs penalties that are not level; a match that was not drawn takes none.
//   walkover  takes walkoverWinnerEntryId (one of the two sides) and nothing else: no scores, no penalties, no scorers.
//             The scores are stored as null and the match is shown as "Walkover".
//   goals     optional scorers. The goals credited to a side may not exceed that side's score (fewer is fine: scorers are
//             optional and an unknown scorer is a row with no player). For an own goal, `entryId` is the side that is
//             CREDITED with it, i.e. the opponent of the player's own side.
// Whether a named scorer is on a sheet or cleared is a question for the database; the service asks it (stage 3 of TRN-4A).

export interface GoalInput {
  /** The side that is credited with the goal. */
  entryId: string;
  tournamentPlayerId?: string | null;
  ownGoal?: boolean;
  minute?: number | null;
}

export interface ResultInput {
  resultType: TournamentMatchResultType;
  homeScore?: number | null;
  awayScore?: number | null;
  homePenalties?: number | null;
  awayPenalties?: number | null;
  walkoverWinnerEntryId?: string | null;
  goals?: GoalInput[] | null;
}

export interface MatchFacts {
  homeEntryId: string | null;
  awayEntryId: string | null;
  mustHaveWinner: boolean;
  /**
   * TRN-4B, two-legged ties only: the goals this match's home and away side scored in the EARLIER leg. When given, penalties are
   * for the TIE (the aggregate is level after this leg), not for this match alone. Absent for every other match, which keeps
   * the rule exactly as TRN-4A wrote it.
   */
  priorGoals?: { home: number; away: number } | null;
}

export interface StoredResult {
  resultType: TournamentMatchResultType;
  homeScore: number | null;
  awayScore: number | null;
  homePenalties: number | null;
  awayPenalties: number | null;
  winnerEntryId: string | null;
  walkoverWinnerEntryId: string | null;
  goals: Array<{ entryId: string; tournamentPlayerId: string | null; ownGoal: boolean; minute: number | null }>;
}

export type ResultCheck = { ok: true; value: StoredResult } | { ok: false; code: string; message: string };

const refuse = (code: string, message: string): ResultCheck => ({ ok: false, code, message });
const isCount = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= MAX_MATCH_SCORE;
const absent = (n: unknown) => n === undefined || n === null;

export function evaluateResult(input: ResultInput, match: MatchFacts): ResultCheck {
  const { homeEntryId, awayEntryId } = match;
  if (!homeEntryId || !awayEntryId) {
    return refuse('match_result_sides_not_set', 'Both teams must be set before a result can be entered.');
  }
  if (input.resultType === 'walkover') return evaluateWalkover(input, homeEntryId, awayEntryId);
  if (input.resultType !== 'played') return refuse('match_result_type_invalid', 'The result must be played or a walkover.');
  if (!absent(input.walkoverWinnerEntryId)) {
    return refuse('match_result_walkover_winner_not_allowed', 'A walkover winner can only be set on a walkover.');
  }
  if (!isCount(input.homeScore) || !isCount(input.awayScore)) {
    return refuse('match_result_score_invalid', `Each score must be a whole number from 0 to ${MAX_MATCH_SCORE}.`);
  }
  const { homeScore, awayScore } = input;
  const drawn = homeScore === awayScore;
  // Is a decider (penalties) needed? For one match, a draw; for the second leg of a tie, a level aggregate.
  const needsDecider = match.priorGoals ? homeScore + match.priorGoals.home === awayScore + match.priorGoals.away : drawn;
  const hasPens = !absent(input.homePenalties) || !absent(input.awayPenalties);

  let homePenalties: number | null = null;
  let awayPenalties: number | null = null;
  if (hasPens) {
    if (!match.mustHaveWinner) {
      return refuse('match_result_penalties_not_allowed', 'This match does not need a winner, so penalties can’t be entered.');
    }
    if (!needsDecider) {
      return refuse(
        'match_result_penalties_not_allowed',
        match.priorGoals ? 'Penalties can only be entered when the two legs are level on goals.' : 'Penalties can only be entered when the match was drawn.',
      );
    }
    if (!isCount(input.homePenalties) || !isCount(input.awayPenalties)) {
      return refuse('match_result_penalties_invalid', `Each penalty count must be a whole number from 0 to ${MAX_MATCH_SCORE}.`);
    }
    if (input.homePenalties === input.awayPenalties) {
      return refuse('match_result_penalties_level', 'The penalties can’t be level. One team must win.');
    }
    homePenalties = input.homePenalties;
    awayPenalties = input.awayPenalties;
  } else if (needsDecider && match.mustHaveWinner) {
    return refuse(
      'match_result_penalties_required',
      match.priorGoals ? 'The two legs are level on goals, so penalties are needed.' : 'This match needs a winner, so a drawn score needs penalties.',
    );
  }

  let winnerEntryId: string | null = null;
  if (!drawn) winnerEntryId = homeScore > awayScore ? homeEntryId : awayEntryId;
  else if (homePenalties !== null && awayPenalties !== null) winnerEntryId = homePenalties > awayPenalties ? homeEntryId : awayEntryId;

  const goals = evaluateGoals(input.goals, homeEntryId, awayEntryId, homeScore, awayScore);
  if (!goals.ok) return goals;

  return {
    ok: true,
    value: {
      resultType: 'played',
      homeScore,
      awayScore,
      homePenalties,
      awayPenalties,
      winnerEntryId,
      walkoverWinnerEntryId: null,
      goals: goals.goals,
    },
  };
}

function evaluateWalkover(input: ResultInput, homeEntryId: string, awayEntryId: string): ResultCheck {
  if (
    !absent(input.homeScore) ||
    !absent(input.awayScore) ||
    !absent(input.homePenalties) ||
    !absent(input.awayPenalties) ||
    (input.goals && input.goals.length > 0)
  ) {
    return refuse('match_result_walkover_extra', 'A walkover takes only the winning team: no scores, penalties or scorers.');
  }
  const winner = input.walkoverWinnerEntryId;
  if (winner !== homeEntryId && winner !== awayEntryId) {
    return refuse('match_result_walkover_winner_invalid', 'The walkover winner must be one of the two teams.');
  }
  return {
    ok: true,
    value: {
      resultType: 'walkover',
      homeScore: null,
      awayScore: null,
      homePenalties: null,
      awayPenalties: null,
      winnerEntryId: winner,
      walkoverWinnerEntryId: winner,
      goals: [],
    },
  };
}

function evaluateGoals(
  goals: GoalInput[] | null | undefined,
  homeEntryId: string,
  awayEntryId: string,
  homeScore: number,
  awayScore: number,
): { ok: true; goals: StoredResult['goals'] } | { ok: false; code: string; message: string } {
  const list = goals ?? [];
  if (list.length > MAX_GOALS_PER_MATCH) {
    return { ok: false, code: 'match_result_goals_too_many', message: 'There are more goals than a score can have.' };
  }
  const credited = new Map<string, number>([
    [homeEntryId, 0],
    [awayEntryId, 0],
  ]);
  const out: StoredResult['goals'] = [];
  for (const g of list) {
    if (!credited.has(g.entryId)) {
      return { ok: false, code: 'match_result_goal_invalid', message: 'A goal must be credited to one of the two teams.' };
    }
    const minute = g.minute ?? null;
    if (minute !== null && (!Number.isInteger(minute) || minute < 0 || minute > MAX_GOAL_MINUTE)) {
      return { ok: false, code: 'match_result_goal_invalid', message: `A goal minute must be a whole number from 0 to ${MAX_GOAL_MINUTE}.` };
    }
    credited.set(g.entryId, (credited.get(g.entryId) ?? 0) + 1);
    out.push({ entryId: g.entryId, tournamentPlayerId: g.tournamentPlayerId ?? null, ownGoal: g.ownGoal === true, minute });
  }
  if ((credited.get(homeEntryId) ?? 0) > homeScore || (credited.get(awayEntryId) ?? 0) > awayScore) {
    return {
      ok: false,
      code: 'match_result_goals_too_many',
      message: 'More goals are named for a team than its score. Own goals count for the other team.',
    };
  }
  return { ok: true, goals: out };
}

/** Scores and codes only, for an audit note: never a name, a username or an id of a person. */
export function describeResult(r: Pick<StoredResult, 'resultType' | 'homeScore' | 'awayScore' | 'homePenalties' | 'awayPenalties'>): string {
  if (r.resultType === 'walkover') return 'walkover';
  const pens = r.homePenalties !== null && r.awayPenalties !== null ? ` pens ${r.homePenalties}-${r.awayPenalties}` : '';
  return `${r.homeScore}-${r.awayScore}${pens}`;
}
