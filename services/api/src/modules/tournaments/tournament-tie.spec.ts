import { evaluateResult } from './tournament-match-result';
import { legGoals, priorGoalsFor, TieLeg, tieOutcome } from './tournament-tie';

// TRN-4B. The outcome of a knockout tie: one leg, or two legs by aggregate with the penalties of the second leg as the decider.

const leg = (n: number, home: string, away: string, hs: number | null, as: number | null, extra: Partial<TieLeg> = {}): TieLeg => ({
  leg: n,
  status: 'confirmed',
  homeEntryId: home,
  awayEntryId: away,
  resultType: 'played',
  homeScore: hs,
  awayScore: as,
  homePenalties: null,
  awayPenalties: null,
  winnerEntryId: hs === null || as === null ? null : hs > as ? home : hs < as ? away : null,
  walkoverWinnerEntryId: null,
  ...extra,
});

describe('a single-leg tie', () => {
  it('is won by the team with more goals, or by penalties after a draw', () => {
    expect(tieOutcome([leg(1, 'a', 'b', 2, 1)], 1, 3)).toMatchObject({ decided: true, winnerEntryId: 'a', loserEntryId: 'b' });
    expect(tieOutcome([leg(1, 'a', 'b', 1, 1, { homePenalties: 3, awayPenalties: 5 })], 1, 3)).toMatchObject({ decided: true, winnerEntryId: 'b' });
  });
  it('is not decided until the leg is confirmed', () => {
    expect(tieOutcome([leg(1, 'a', 'b', 2, 1, { status: 'result_entered' })], 1, 3)).toEqual({ decided: false, reason: 'waiting' });
    expect(tieOutcome([leg(1, 'a', 'b', 2, 1, { status: 'result_entered' })], 1, 3, false)).toMatchObject({ decided: true });
  });
  it('is won by the walkover winner', () => {
    const w = leg(1, 'a', 'b', null, null, { resultType: 'walkover', walkoverWinnerEntryId: 'b', winnerEntryId: 'b' });
    expect(tieOutcome([w], 1, 3)).toMatchObject({ decided: true, winnerEntryId: 'b', aggregate: { a: 0, b: 3 } });
  });
});

describe('a two-legged tie', () => {
  it.each([
    ['more goals over the two legs', [leg(1, 'a', 'b', 2, 0), leg(2, 'b', 'a', 1, 0)], 'a', { a: 2, b: 1 }],
    ['wins the aggregate while losing the second leg', [leg(1, 'a', 'b', 3, 0), leg(2, 'b', 'a', 2, 0)], 'a', { a: 3, b: 2 }],
    ['the second leg’s home side can win the aggregate', [leg(1, 'a', 'b', 0, 1), leg(2, 'b', 'a', 1, 0)], 'b', { a: 0, b: 2 }],
  ] as Array<[string, TieLeg[], string, Record<string, number>]>)('%s', (_name, legs, winner, aggregate) => {
    expect(tieOutcome(legs, 2, 3)).toMatchObject({ decided: true, winnerEntryId: winner, aggregate });
  });
  it('level on goals: the penalties of the second leg decide', () => {
    const legs = [leg(1, 'a', 'b', 1, 1), leg(2, 'b', 'a', 0, 0, { homePenalties: 2, awayPenalties: 4 })];
    expect(tieOutcome(legs, 2, 3)).toMatchObject({ decided: true, winnerEntryId: 'a' });
  });
  it('level on goals with penalties on a second leg that was not itself drawn', () => {
    const legs = [leg(1, 'a', 'b', 0, 1), leg(2, 'b', 'a', 0, 1, { homePenalties: 1, awayPenalties: 3 })];
    expect(tieOutcome(legs, 2, 3)).toMatchObject({ decided: true, winnerEntryId: 'a' });
  });
  it('level on goals with no penalties is not decided (the coordinator must correct the second leg)', () => {
    expect(tieOutcome([leg(1, 'a', 'b', 1, 0), leg(2, 'b', 'a', 1, 0)], 2, 3)).toEqual({ decided: false, reason: 'level' });
  });
  it('waits for both legs to be confirmed', () => {
    expect(tieOutcome([leg(1, 'a', 'b', 1, 0)], 2, 3)).toEqual({ decided: false, reason: 'waiting' });
    expect(tieOutcome([leg(1, 'a', 'b', 1, 0), leg(2, 'b', 'a', 0, 0, { status: 'scheduled' })], 2, 3)).toEqual({ decided: false, reason: 'waiting' });
  });
  it('counts a walkover as the stage’s walkover score to none', () => {
    const w = leg(1, 'a', 'b', null, null, { resultType: 'walkover', walkoverWinnerEntryId: 'a' });
    expect(tieOutcome([w, leg(2, 'b', 'a', 2, 0)], 2, 3)).toMatchObject({ decided: true, winnerEntryId: 'a', aggregate: { a: 3, b: 2 } });
    expect(tieOutcome([w, leg(2, 'b', 'a', 2, 0)], 2, 1)).toMatchObject({ decided: true, winnerEntryId: 'b', aggregate: { a: 1, b: 2 } });
  });
  it('legGoals reads a played leg and a walkover, and nothing else', () => {
    expect(legGoals(leg(1, 'a', 'b', 2, 1), 3)).toEqual({ home: 2, away: 1 });
    expect(legGoals(leg(1, 'a', 'b', null, null, { resultType: 'walkover', walkoverWinnerEntryId: 'b' }), 3)).toEqual({ home: 0, away: 3 });
    expect(legGoals(leg(1, 'a', 'b', null, null, { resultType: null }), 3)).toBeNull();
  });
});

describe('the second leg’s result rule knows the first leg (penalties are for the TIE)', () => {
  const first = leg(1, 'a', 'b', 2, 0);
  const second = leg(2, 'b', 'a', null, null);
  const facts = (prior: { home: number; away: number } | null) => ({ homeEntryId: 'b', awayEntryId: 'a', mustHaveWinner: true, priorGoals: prior });
  const result = (hs: number, as: number, pens?: [number, number]) => ({ resultType: 'played' as const, homeScore: hs, awayScore: as, homePenalties: pens?.[0], awayPenalties: pens?.[1] });

  it('priorGoalsFor turns the first leg into this match’s own home and away', () => {
    expect(priorGoalsFor(second, [first, second], 3)).toEqual({ home: 0, away: 2 });
    expect(priorGoalsFor(first, [first, second], 3)).toBeNull();
  });
  it('a second leg that is not drawn but leaves the tie level NEEDS penalties', () => {
    const prior = priorGoalsFor(second, [first, second], 3);
    const out = evaluateResult(result(2, 0), facts(prior));
    expect(out).toMatchObject({ ok: false, code: 'match_result_penalties_required' });
    const ok = evaluateResult(result(2, 0, [4, 2]), facts(prior));
    expect(ok).toMatchObject({ ok: true, value: { winnerEntryId: 'b', homePenalties: 4, awayPenalties: 2 } });
  });
  it('a second leg that is drawn but leaves the tie decided takes NO penalties', () => {
    const prior = priorGoalsFor(second, [first, second], 3);
    expect(evaluateResult(result(1, 1), facts(prior))).toMatchObject({ ok: true });
    expect(evaluateResult(result(1, 1, [3, 1]), facts(prior))).toMatchObject({ ok: false, code: 'match_result_penalties_not_allowed' });
  });
  it('with no prior goals the rule is exactly the TRN-4A rule (a draw needs penalties, a win takes none)', () => {
    expect(evaluateResult(result(1, 1), { homeEntryId: 'b', awayEntryId: 'a', mustHaveWinner: true })).toMatchObject({ ok: false, code: 'match_result_penalties_required' });
    expect(evaluateResult(result(2, 0, [4, 2]), { homeEntryId: 'b', awayEntryId: 'a', mustHaveWinner: true })).toMatchObject({ ok: false, code: 'match_result_penalties_not_allowed' });
  });
});
