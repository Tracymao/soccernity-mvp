import { Competition, Prisma } from '@prisma/client';
import { CONTEST_ELIGIBLE_USER } from '../contest/contest-eligibility';
import { planPlacementPoints } from '../contest/contest-removal.rules';
import { POST_NOT_REMOVED } from '../moderation/content-removal.filters';
import { COMPETITION_PLACEMENT_POINTS } from '../points/points.constants';
import { awardPoints } from '../points/points.util';
import { pointsToQuarters } from '../points/quarter-points.util';
import { POST_MEDIA_ALL_APPROVED } from '../post-media/post-media-visibility.util';
import { Goals, isVoidingMatch, placeEntries, scoreEntry, scorePrediction } from './competition-ranking.util';

// R117 (B-100): the I/O half of scoring, ranking and placement points. Every function takes a transaction
// client and runs with the competition row locked, so the lifecycle, the scheduler and a moderator removal
// all derive from the same loaders (the Contest's "derive, then reconcile", contest-entry-removal.util.ts).
//
// FROZEN TALLY: score, accuracy and tieReachedAt are written ONCE, when the competition leaves Closed.
// Ranks are re-derived from them, so published results never change except through a removal or restore.

type Tx = Prisma.TransactionClient;

export const POINTS_SOURCE_COMPETITION = 'competition_result';

const CHUNK = 1000;

function chunks<T>(items: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += CHUNK) out.push(items.slice(i, i + CHUNK));
  return out;
}

/** Marks every postponed, abandoned or cancelled fixture of the matching competitions void, once. */
export async function voidFixtures(
  db: Pick<Tx, 'competitionFixture'>,
  competition: Prisma.CompetitionWhereInput,
  now: Date,
): Promise<number> {
  const rows = await db.competitionFixture.findMany({
    where: { voidedAt: null, competition: { is: competition } },
    select: { id: true, match: { select: { status: true, statusDetail: true } } },
  });
  const ids = rows.filter((r) => isVoidingMatch(r.match)).map((r) => r.id);
  if (ids.length === 0) return 0;
  const done = await db.competitionFixture.updateMany({ where: { id: { in: ids }, voidedAt: null }, data: { voidedAt: now } });
  return done.count;
}

/** The final score of every non-void fixture, or null while any of them is not finished with a score. */
export async function finishedResults(tx: Tx, competitionId: string): Promise<Map<string, Goals> | null> {
  const fixtures = await tx.competitionFixture.findMany({
    where: { competitionId, voidedAt: null },
    select: { id: true, match: { select: { status: true, homeScore: true, awayScore: true } } },
  });
  const results = new Map<string, Goals>();
  for (const { id, match } of fixtures) {
    if (match.status !== 'finished' || match.homeScore === null || match.awayScore === null) return null;
    results.set(id, { home: match.homeScore, away: match.awayScore });
  }
  return results;
}

/** Writes every prediction's points and every entry's score and accuracy. */
export async function scorePredictionEntries(tx: Tx, competitionId: string, results: ReadonlyMap<string, Goals>) {
  const entries = await tx.competitionEntry.findMany({
    where: { competitionId },
    select: {
      id: true,
      predictions: { select: { id: true, fixtureId: true, predictedHomeGoals: true, predictedAwayGoals: true } },
    },
  });
  const byPrediction = new Map<string, { points: number; outcomeCorrect: boolean; ids: string[] }>();
  const byEntry = new Map<string, { score: number; accuracy: number | null; ids: string[] }>();
  for (const entry of entries) {
    const goals = new Map<string, Goals>();
    for (const p of entry.predictions) {
      const predicted = { home: p.predictedHomeGoals, away: p.predictedAwayGoals };
      goals.set(p.fixtureId, predicted);
      const result = results.get(p.fixtureId);
      if (!result) continue; // a void fixture: the prediction keeps no points
      const s = scorePrediction(predicted, result);
      const key = `${s.points}:${s.outcomeCorrect}`;
      const group = byPrediction.get(key) ?? { ...s, ids: [] };
      group.ids.push(p.id);
      byPrediction.set(key, group);
    }
    const total = scoreEntry(results, goals);
    const key = `${total.score}:${total.accuracy}`;
    const group = byEntry.get(key) ?? { ...total, ids: [] };
    group.ids.push(entry.id);
    byEntry.set(key, group);
  }
  for (const { points, outcomeCorrect, ids } of byPrediction.values()) {
    for (const part of chunks(ids)) {
      await tx.competitionPrediction.updateMany({ where: { id: { in: part } }, data: { points, outcomeCorrect } });
    }
  }
  for (const { score, accuracy, ids } of byEntry.values()) {
    for (const part of chunks(ids)) {
      await tx.competitionEntry.updateMany({ where: { id: { in: part } }, data: { score, accuracy } });
    }
  }
}

/**
 * Freezes the community vote: score = the votes of ELIGIBLE voters cast before voting closed (eligibility is
 * judged now, as the Contest does), tieReachedAt = when the last of them landed.
 */
export async function tallyCommunityVotes(tx: Tx, competition: Pick<Competition, 'id' | 'votingClosesAt'>) {
  const grouped = await tx.competitionVote.groupBy({
    by: ['entryId'],
    where: {
      competitionId: competition.id,
      voter: CONTEST_ELIGIBLE_USER,
      ...(competition.votingClosesAt ? { createdAt: { lt: competition.votingClosesAt } } : {}),
    },
    _count: { _all: true },
    _max: { createdAt: true },
  });
  await tx.competitionEntry.updateMany({ where: { competitionId: competition.id }, data: { score: 0, tieReachedAt: null } });
  for (const g of grouped) {
    await tx.competitionEntry.update({
      where: { id: g.entryId },
      data: { score: g._count._all, tieReachedAt: g._max.createdAt },
    });
  }
}

type RankedCompetition = Pick<Competition, 'id' | 'type' | 'mechanism'>;

/** The entries that can place: an eligible author and, for Commentary, an approved post not removed. */
export function placeableWhere(competition: RankedCompetition): Prisma.CompetitionEntryWhereInput {
  return {
    competitionId: competition.id,
    user: CONTEST_ELIGIBLE_USER,
    ...(competition.type === 'commentary' ? { post: { is: { AND: [POST_MEDIA_ALL_APPROVED, POST_NOT_REMOVED] } } } : {}),
  };
}

/** Rewrites every rank from the stored tally. Returns the places, best first. */
export async function rerankCompetition(tx: Tx, competition: RankedCompetition) {
  // An accuracy competition whose every fixture is void has no placings.
  const nothingToScore =
    competition.mechanism === 'accuracy' &&
    (await tx.competitionFixture.count({ where: { competitionId: competition.id, voidedAt: null } })) === 0;
  const entries = nothingToScore
    ? []
    : await tx.competitionEntry.findMany({
        where: placeableWhere(competition),
        select: {
          id: true,
          userId: true,
          score: true,
          tieReachedAt: true,
          submittedAt: true,
          _count: { select: { predictions: true } },
        },
      });
  const places = placeEntries(
    entries.map((e) => ({
      entryId: e.id,
      userId: e.userId,
      score: e.score,
      reachedAt: e.tieReachedAt,
      submittedAt: e.submittedAt,
      picks: competition.type === 'prediction' ? e._count.predictions : null,
    })),
    // A community-voted entry needs at least one vote to place.
    competition.mechanism === 'community_vote' ? 1 : 0,
  );
  await tx.competitionEntry.updateMany({ where: { competitionId: competition.id, rank: { not: null } }, data: { rank: null } });
  for (const part of chunks(places)) {
    const values = part.map((p) => Prisma.sql`(${p.entryId}::text, ${p.rank}::int)`);
    await tx.$executeRaw`
      UPDATE "CompetitionEntry" AS e SET "rank" = v.rank
      FROM (VALUES ${Prisma.join(values)}) AS v(id, rank)
      WHERE e."id" = v.id`;
  }
  return places;
}

/**
 * Placement points follow the places: fixed 500 / 300 / 150, one ledger row per (competition, user), revoked
 * and never deleted (the Contest's planPlacementPoints). Returns the people paid here for the first time.
 */
export async function reconcileCompetitionPoints(
  tx: Tx,
  competitionId: string,
  places: readonly { userId: string; rank: number }[],
  occurredAt: Date,
  now: Date,
): Promise<string[]> {
  const desired = new Map(
    places
      .filter((p) => p.rank <= COMPETITION_PLACEMENT_POINTS.length)
      .map((p) => [p.userId, pointsToQuarters(COMPETITION_PLACEMENT_POINTS[p.rank - 1])]),
  );
  const rows = await tx.pointsLedgerEntry.findMany({
    where: { source: POINTS_SOURCE_COMPETITION, refId: competitionId },
    select: { id: true, userId: true, quarterPoints: true, revokedAt: true },
  });
  const plan = planPlacementPoints(rows, desired);
  if (plan.revoke.length > 0) {
    await tx.pointsLedgerEntry.updateMany({ where: { id: { in: plan.revoke } }, data: { revokedAt: now } });
  }
  for (const s of plan.set) {
    await tx.pointsLedgerEntry.update({ where: { id: s.id }, data: { revokedAt: null, quarterPoints: s.quarterPoints } });
  }
  for (const i of plan.insert) {
    await awardPoints(tx, {
      userId: i.userId,
      source: POINTS_SOURCE_COMPETITION,
      refId: competitionId,
      quarterPoints: i.quarterPoints,
      occurredAt,
    });
  }
  return plan.firstTime;
}
