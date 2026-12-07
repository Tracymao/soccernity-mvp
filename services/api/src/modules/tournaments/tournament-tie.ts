// TRN-4B (Decision Log #805). THE OUTCOME OF A KNOCKOUT TIE, pure. One leg: the match's own winner (the result rule computes it,
// with penalties when the match was drawn). Two legs: the AGGREGATE decides, summed per team over both legs; if the aggregate is
// level, the penalties entered on the second leg decide (the result rule asks for them exactly then). A walkover counts as the
// stage's walkover score to none for the winner, in the same way as in a table. No away-goals rule, no extra time (not in this phase).

export interface TieLeg {
  leg: number;
  status: string;
  homeEntryId: string | null;
  awayEntryId: string | null;
  resultType: string | null;
  homeScore: number | null;
  awayScore: number | null;
  homePenalties: number | null;
  awayPenalties: number | null;
  winnerEntryId: string | null;
  walkoverWinnerEntryId: string | null;
}

export type TieOutcome =
  | { decided: true; winnerEntryId: string; loserEntryId: string; aggregate: Record<string, number> }
  | { decided: false; reason: 'waiting' | 'level' | 'incomplete' };

/** Goals a leg is worth to each of its sides, or null if it has no result that counts. */
export function legGoals(l: TieLeg, walkoverScore: number): { home: number; away: number } | null {
  if (l.resultType === 'walkover') {
    if (l.walkoverWinnerEntryId !== l.homeEntryId && l.walkoverWinnerEntryId !== l.awayEntryId) return null;
    return { home: l.walkoverWinnerEntryId === l.homeEntryId ? walkoverScore : 0, away: l.walkoverWinnerEntryId === l.awayEntryId ? walkoverScore : 0 };
  }
  if (l.resultType === 'played' && l.homeScore !== null && l.awayScore !== null) return { home: l.homeScore, away: l.awayScore };
  return null;
}

/** What each side of `l` scored in the legs before it, from the point of view of THIS match's own home and away sides. */
export function priorGoalsFor(target: TieLeg, siblings: TieLeg[], walkoverScore: number): { home: number; away: number } | null {
  const earlier = siblings.filter((s) => s.leg < target.leg);
  if (earlier.length === 0) return null;
  let home = 0;
  let away = 0;
  for (const s of earlier) {
    const g = legGoals(s, walkoverScore);
    if (!g) continue;
    if (s.homeEntryId === target.homeEntryId) {
      home += g.home;
      away += g.away;
    } else {
      home += g.away;
      away += g.home;
    }
  }
  return { home, away };
}

/** `confirmedOnly` true: a tie is decided only once every one of its legs is confirmed (what places a winner in the next round). */
export function tieOutcome(legs: TieLeg[], legCount: number, walkoverScore: number, confirmedOnly = true): TieOutcome {
  const ordered = [...legs].sort((a, b) => a.leg - b.leg);
  const counted = confirmedOnly ? ['confirmed'] : ['confirmed', 'result_entered'];
  if (ordered.length < legCount || ordered.some((l) => !counted.includes(l.status))) return { decided: false, reason: 'waiting' };
  const first = ordered[0];
  if (!first.homeEntryId || !first.awayEntryId) return { decided: false, reason: 'incomplete' };
  const sides = [first.homeEntryId, first.awayEntryId];
  const aggregate: Record<string, number> = { [sides[0]]: 0, [sides[1]]: 0 };
  for (const l of ordered) {
    const g = legGoals(l, walkoverScore);
    if (!g || !l.homeEntryId || !l.awayEntryId || !sides.includes(l.homeEntryId) || !sides.includes(l.awayEntryId)) return { decided: false, reason: 'incomplete' };
    aggregate[l.homeEntryId] += g.home;
    aggregate[l.awayEntryId] += g.away;
  }
  const [a, b] = sides;
  const finish = (winner: string): TieOutcome => ({ decided: true, winnerEntryId: winner, loserEntryId: winner === a ? b : a, aggregate });
  if (aggregate[a] !== aggregate[b]) return finish(aggregate[a] > aggregate[b] ? a : b);
  // Level on goals: the deciding (last) leg's penalties, or its walkover winner.
  const last = ordered[ordered.length - 1];
  if (last.resultType === 'walkover' && last.walkoverWinnerEntryId) return finish(last.walkoverWinnerEntryId);
  if (last.homePenalties !== null && last.awayPenalties !== null && last.homePenalties !== last.awayPenalties && last.homeEntryId && last.awayEntryId) {
    return finish(last.homePenalties > last.awayPenalties ? last.homeEntryId : last.awayEntryId);
  }
  return { decided: false, reason: 'level' };
}

/** A match row as a leg of a tie. */
export const toTieLeg = (m: {
  leg: number | null;
  status: string;
  homeEntryId: string | null;
  awayEntryId: string | null;
  resultType: string | null;
  homeScore: number | null;
  awayScore: number | null;
  homePenalties: number | null;
  awayPenalties: number | null;
  winnerEntryId: string | null;
  walkoverWinnerEntryId: string | null;
}): TieLeg => ({
  leg: m.leg ?? 1,
  status: m.status,
  homeEntryId: m.homeEntryId,
  awayEntryId: m.awayEntryId,
  resultType: m.resultType,
  homeScore: m.homeScore,
  awayScore: m.awayScore,
  homePenalties: m.homePenalties,
  awayPenalties: m.awayPenalties,
  winnerEntryId: m.winnerEntryId,
  walkoverWinnerEntryId: m.walkoverWinnerEntryId,
});

