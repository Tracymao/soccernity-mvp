// R117 (B-100): the pure half of scoring and ranking. No database, no clock. Founder decisions of 2026-11-30
// and 2026-12-01; see docs/r117-report.md.

export const EXACT_SCORE_POINTS = 3;
export const RIGHT_OUTCOME_POINTS = 1;

export interface Goals {
  home: number;
  away: number;
}

export interface PredictionScore {
  points: number;
  outcomeCorrect: boolean;
}

/** 3 for the exact score, 1 for the right outcome (home win, draw, away win), 0 otherwise or when missing. */
export function scorePrediction(prediction: Goals | null, result: Goals): PredictionScore {
  if (!prediction) return { points: 0, outcomeCorrect: false };
  if (prediction.home === result.home && prediction.away === result.away) {
    return { points: EXACT_SCORE_POINTS, outcomeCorrect: true };
  }
  const outcomeCorrect = Math.sign(prediction.home - prediction.away) === Math.sign(result.home - result.away);
  return { points: outcomeCorrect ? RIGHT_OUTCOME_POINTS : 0, outcomeCorrect };
}

export interface EntryScore {
  score: number;
  /** Right outcomes as a whole percentage (half rounds up) of the non-void fixtures; null when there is none. */
  accuracy: number | null;
}

/** One entry over the NON-VOID fixtures. `predictions` is keyed by fixture id; a missing one scores 0. */
export function scoreEntry(results: ReadonlyMap<string, Goals>, predictions: ReadonlyMap<string, Goals>): EntryScore {
  let score = 0;
  let right = 0;
  for (const [fixtureId, result] of results) {
    const s = scorePrediction(predictions.get(fixtureId) ?? null, result);
    score += s.points;
    if (s.outcomeCorrect) right += 1;
  }
  return { score, accuracy: results.size === 0 ? null : Math.round((right * 100) / results.size) };
}

export interface MatchState {
  status: string;
  statusDetail: string | null;
}

/**
 * A postponed, abandoned or cancelled match is void for everyone. MatchData.status has no "abandoned"
 * value: sports.service.ts derivePhase files an unknown description under 'live', so the provider's own
 * text (statusDetail) is what says it was abandoned.
 */
export function isVoidingMatch(match: MatchState): boolean {
  return match.status === 'postponed' || match.status === 'cancelled' || /abandon/i.test(match.statusDetail ?? '');
}

export interface Placeable {
  entryId: string;
  userId: string;
  score: number | null;
  /** Commentary: when the entry reached its vote count. null for every other mechanism. */
  reachedAt: Date | null;
  submittedAt: Date;
  /** Prediction: how many picks the entry has saved. null for a Commentary entry. */
  picks: number | null;
}

/**
 * The places, best first. Score descending, then whoever reached that count first (nulls last), then the
 * earlier submission, then the entry id. A Prediction entry with no saved pick does not place. A player places once: only their best entry takes a rank, and the
 * next rank goes to the next player. An entry with no score, or below `minimumScore`, does not place.
 * `entries` must already exclude removed entries and ineligible authors.
 */
export function placeEntries(entries: readonly Placeable[], minimumScore = 0): { entryId: string; userId: string; rank: number }[] {
  const reached = (d: Date | null) => d?.getTime() ?? Number.MAX_SAFE_INTEGER;
  const sorted = entries
    .filter((e): e is Placeable & { score: number } => e.picks !== 0 && e.score !== null && e.score >= minimumScore)
    .sort(
      (a, b) =>
        b.score - a.score ||
        reached(a.reachedAt) - reached(b.reachedAt) ||
        a.submittedAt.getTime() - b.submittedAt.getTime() ||
        a.entryId.localeCompare(b.entryId),
    );
  const placed = new Set<string>();
  const out: { entryId: string; userId: string; rank: number }[] = [];
  for (const e of sorted) {
    if (placed.has(e.userId)) continue;
    placed.add(e.userId);
    out.push({ entryId: e.entryId, userId: e.userId, rank: out.length + 1 });
  }
  return out;
}
