import { MAX_MATCH_SCORE } from './tournament-match.constants';
import { describeResult, evaluateResult, ResultInput } from './tournament-match-result';

// TRN-4A. Every result rule, as a pure function: no database here.

const HOME = 'entry-home';
const AWAY = 'entry-away';
const facts = (mustHaveWinner = false) => ({ homeEntryId: HOME, awayEntryId: AWAY, mustHaveWinner });
const played = (extra: Partial<ResultInput> = {}): ResultInput => ({ resultType: 'played', homeScore: 2, awayScore: 1, ...extra });
const refusal = (input: ResultInput, mustHaveWinner = false) => {
  const r = evaluateResult(input, facts(mustHaveWinner));
  if (r.ok) throw new Error(`expected a refusal, got ${JSON.stringify(r.value)}`);
  return r.code;
};
const value = (input: ResultInput, mustHaveWinner = false) => {
  const r = evaluateResult(input, facts(mustHaveWinner));
  if (!r.ok) throw new Error(`expected a result, got ${r.code}`);
  return r.value;
};

describe('both sides must be set', () => {
  it.each([
    [{ homeEntryId: null, awayEntryId: AWAY }],
    [{ homeEntryId: HOME, awayEntryId: null }],
    [{ homeEntryId: null, awayEntryId: null }],
  ])('refuses %j', (sides) => {
    const r = evaluateResult(played(), { ...sides, mustHaveWinner: false });
    expect(r.ok === false && r.code).toBe('match_result_sides_not_set');
  });
});

describe('a played result', () => {
  it('stores the scores and computes the winner from them, never from the client', () => {
    expect(value(played({ homeScore: 3, awayScore: 1 })).winnerEntryId).toBe(HOME);
    expect(value(played({ homeScore: 0, awayScore: 4 })).winnerEntryId).toBe(AWAY);
  });
  it('ignores a winner the client tries to send (the field does not exist on the input)', () => {
    const input = { ...played({ homeScore: 0, awayScore: 1 }), winnerEntryId: HOME } as ResultInput;
    expect(value(input).winnerEntryId).toBe(AWAY);
  });
  it('a draw with no need for a winner has no winner and takes no penalties', () => {
    const v = value(played({ homeScore: 2, awayScore: 2 }));
    expect(v.winnerEntryId).toBeNull();
    expect(v.homePenalties).toBeNull();
  });
  it.each([-1, 1.5, '2', null, undefined, MAX_MATCH_SCORE + 1, NaN])('refuses a score of %p', (bad) => {
    expect(refusal(played({ homeScore: bad as number }))).toBe('match_result_score_invalid');
    expect(refusal(played({ awayScore: bad as number }))).toBe('match_result_score_invalid');
  });
  it('accepts 0 and the upper typo guard', () => {
    expect(value(played({ homeScore: 0, awayScore: MAX_MATCH_SCORE })).winnerEntryId).toBe(AWAY);
  });
  it('refuses a walkover winner on a played result', () => {
    expect(refusal(played({ walkoverWinnerEntryId: HOME }))).toBe('match_result_walkover_winner_not_allowed');
  });
  it('refuses an unknown result type', () => {
    expect(refusal({ resultType: 'abandoned' as never })).toBe('match_result_type_invalid');
  });
});

describe('penalties', () => {
  it('are refused when the match does not need a winner', () => {
    expect(refusal(played({ homeScore: 1, awayScore: 1, homePenalties: 4, awayPenalties: 3 }), false)).toBe('match_result_penalties_not_allowed');
  });
  it('are required for a drawn match that must have a winner', () => {
    expect(refusal(played({ homeScore: 1, awayScore: 1 }), true)).toBe('match_result_penalties_required');
  });
  it('may not be level', () => {
    expect(refusal(played({ homeScore: 1, awayScore: 1, homePenalties: 3, awayPenalties: 3 }), true)).toBe('match_result_penalties_level');
  });
  it('decide the winner of a drawn match that must have one', () => {
    const v = value(played({ homeScore: 1, awayScore: 1, homePenalties: 3, awayPenalties: 5 }), true);
    expect(v.winnerEntryId).toBe(AWAY);
    expect([v.homePenalties, v.awayPenalties]).toEqual([3, 5]);
  });
  it('are refused when the match was not drawn, even when a winner is needed', () => {
    expect(refusal(played({ homeScore: 2, awayScore: 1, homePenalties: 3, awayPenalties: 1 }), true)).toBe('match_result_penalties_not_allowed');
  });
  it('need both numbers, whole and in range', () => {
    expect(refusal(played({ homeScore: 1, awayScore: 1, homePenalties: 3 }), true)).toBe('match_result_penalties_invalid');
    expect(refusal(played({ homeScore: 1, awayScore: 1, homePenalties: -1, awayPenalties: 2 }), true)).toBe('match_result_penalties_invalid');
    expect(refusal(played({ homeScore: 1, awayScore: 1, homePenalties: 100, awayPenalties: 2 }), true)).toBe('match_result_penalties_invalid');
  });
  it('a knockout win in normal time takes no penalties and has a winner', () => {
    expect(value(played({ homeScore: 2, awayScore: 0 }), true).winnerEntryId).toBe(HOME);
  });
});

describe('a walkover', () => {
  it('takes the winner, stores the scores as null and names the winner', () => {
    expect(value({ resultType: 'walkover', walkoverWinnerEntryId: AWAY })).toEqual({
      resultType: 'walkover',
      homeScore: null,
      awayScore: null,
      homePenalties: null,
      awayPenalties: null,
      winnerEntryId: AWAY,
      walkoverWinnerEntryId: AWAY,
      goals: [],
    });
  });
  it('works for a match that must have a winner, with no penalties', () => {
    expect(value({ resultType: 'walkover', walkoverWinnerEntryId: HOME }, true).winnerEntryId).toBe(HOME);
  });
  it.each([undefined, null, 'someone-else'])('refuses a winner of %p', (winner) => {
    expect(refusal({ resultType: 'walkover', walkoverWinnerEntryId: winner as string })).toBe('match_result_walkover_winner_invalid');
  });
  it('refuses scores, penalties and scorers', () => {
    const base = { resultType: 'walkover' as const, walkoverWinnerEntryId: HOME };
    expect(refusal({ ...base, homeScore: 3 })).toBe('match_result_walkover_extra');
    expect(refusal({ ...base, awayPenalties: 3 })).toBe('match_result_walkover_extra');
    expect(refusal({ ...base, goals: [{ entryId: HOME }] })).toBe('match_result_walkover_extra');
  });
});

describe('scorers', () => {
  const goal = (entryId: string, extra = {}) => ({ entryId, ...extra });
  it('are optional: a score with no goals is valid', () => {
    expect(value(played()).goals).toEqual([]);
  });
  it('fewer goals than the score are allowed, including an unknown scorer', () => {
    const v = value(played({ homeScore: 3, awayScore: 0, goals: [goal(HOME, { tournamentPlayerId: 'p1', minute: 12 }), goal(HOME)] }));
    expect(v.goals).toEqual([
      { entryId: HOME, tournamentPlayerId: 'p1', ownGoal: false, minute: 12 },
      { entryId: HOME, tournamentPlayerId: null, ownGoal: false, minute: null },
    ]);
  });
  it('as many goals as the score are allowed', () => {
    expect(evaluateResult(played({ homeScore: 1, awayScore: 1, goals: [goal(HOME), goal(AWAY)] }), facts()).ok).toBe(true);
  });
  it('more goals than a side’s score are refused', () => {
    expect(refusal(played({ homeScore: 1, awayScore: 0, goals: [goal(HOME), goal(HOME)] }))).toBe('match_result_goals_too_many');
    expect(refusal(played({ homeScore: 1, awayScore: 0, goals: [goal(AWAY)] }))).toBe('match_result_goals_too_many');
  });
  it('an own goal counts for the side it is credited to, which is the other side', () => {
    // 1-0 to HOME, the only goal an own goal credited to HOME.
    expect(evaluateResult(played({ homeScore: 1, awayScore: 0, goals: [goal(HOME, { ownGoal: true, tournamentPlayerId: 'p-away' })] }), facts()).ok).toBe(true);
    // It cannot also be counted against AWAY's 0.
    expect(refusal(played({ homeScore: 1, awayScore: 0, goals: [goal(HOME, { ownGoal: true }), goal(AWAY)] }))).toBe('match_result_goals_too_many');
  });
  it('a goal credited to a team that is not in the match is refused', () => {
    expect(refusal(played({ goals: [goal('stranger')] }))).toBe('match_result_goal_invalid');
  });
  it.each([-1, 1.5, 1000])('refuses a goal minute of %p', (minute) => {
    expect(refusal(played({ goals: [goal(HOME, { minute })] }))).toBe('match_result_goal_invalid');
  });
});

describe('describeResult (audit notes carry scores and codes only)', () => {
  it('writes the score, the penalties, or "walkover"', () => {
    expect(describeResult({ resultType: 'played', homeScore: 2, awayScore: 1, homePenalties: null, awayPenalties: null })).toBe('2-1');
    expect(describeResult({ resultType: 'played', homeScore: 1, awayScore: 1, homePenalties: 4, awayPenalties: 3 })).toBe('1-1 pens 4-3');
    expect(describeResult({ resultType: 'walkover', homeScore: null, awayScore: null, homePenalties: null, awayPenalties: null })).toBe('walkover');
  });
});
