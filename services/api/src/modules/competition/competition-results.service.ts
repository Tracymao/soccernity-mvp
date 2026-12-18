import { Inject, Injectable, Optional } from '@nestjs/common';
import { Competition, Prisma } from '@prisma/client';
import { APP_CLOCK, Clock, systemClock } from '../../clock/clock';
import { PrismaService } from '../../prisma/prisma.service';
import { CONTEST_ELIGIBLE_USER } from '../contest/contest-eligibility';
import { COMPETITION_PLACEMENT_POINTS } from '../points/points.constants';
import {
  CompetitionLifecycleService,
  competitionConflict,
  competitionNotFound,
  lockCompetition,
  TransitionAudit,
  TransitionResult,
} from './competition-lifecycle.service';
import { COMPETITION_OPENS_AUDIENCE, markOpensNotificationsRead, notifyCompetition } from './competition-notification.util';
import { metricFor, RESULT_ENTRY_SELECT, toResultRow } from './competition-results.query';
import {
  finishedResults,
  placeableWhere,
  reconcileCompetitionPoints,
  rerankCompetition,
  scorePredictionEntries,
  tallyCommunityVotes,
  voidFixtures,
} from './competition-results.util';
import { COMPETITION_LIVE_ENTRY } from './competition-visibility.filters';
import { badRequest } from './competition.rules';

// R117 (B-100): scoring, judging, publishing and their notifications. The scheduler and the admin API both
// call these. Every method is safe to run twice: the lifecycle runs `work` only on a real transition, and
// notifications are deduplicated.

type PreviewEntry = Prisma.CompetitionEntryGetPayload<{ select: typeof RESULT_ENTRY_SELECT }>;

export type CannotPlaceReason =
  | 'account_not_eligible'
  | 'media_not_approved'
  | 'no_picks'
  | 'all_matches_void'
  | 'no_score'
  | 'no_votes'
  | 'not_best_entry'
  | 'not_ranked';

/** The first rule that keeps an entry out of the places, or null. `ranked` is false before places exist. */
export function cannotPlaceReason(e: {
  accountEligible: boolean;
  placeable: boolean;
  hasPick: boolean | null;
  liveFixtures: number | null;
  mechanism: string;
  score: number | null;
  rank: number | null;
  ranked: boolean;
  playerPlacedElsewhere: boolean;
}): CannotPlaceReason | null {
  if (!e.accountEligible) return 'account_not_eligible';
  if (!e.placeable) return 'media_not_approved';
  if (e.hasPick === false) return 'no_picks';
  if (e.liveFixtures === 0) return 'all_matches_void';
  if (e.mechanism === 'custom' && e.score === null) return 'no_score';
  if (!e.ranked || e.rank !== null) return null;
  if (e.mechanism === 'community_vote' && !e.score) return 'no_votes';
  return e.playerPlacedElsewhere ? 'not_best_entry' : 'not_ranked';
}

export interface CustomScore {
  entryId: string;
  score: number;
}

@Injectable()
export class CompetitionResultsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lifecycle: CompetitionLifecycleService,
    @Optional() @Inject(APP_CLOCK) private readonly clock: Clock = systemClock,
  ) {}

  /** Accuracy Prediction: Closed to Scored once every non-void fixture has finished. 409 until then. */
  score(id: string, now: Date = this.clock.now()): Promise<TransitionResult> {
    return this.lifecycle.markScored(id, now, async (tx, c) => {
      this.assertMechanism(c, 'accuracy');
      await voidFixtures(tx, { id }, now);
      const results = await finishedResults(tx, id);
      if (!results) throw competitionConflict('competition_results_not_ready', 'Not every match has finished');
      await scorePredictionEntries(tx, id, results);
      await rerankCompetition(tx, c);
    });
  }

  /** Community-voted Commentary: Closed to Judged at votingClosesAt. */
  judge(id: string, now: Date = this.clock.now()): Promise<TransitionResult> {
    return this.lifecycle.markJudged(id, now, async (tx, c) => {
      this.assertMechanism(c, 'community_vote');
      await tallyCommunityVotes(tx, c);
      await rerankCompetition(tx, c);
    });
  }

  /** Custom mechanism, while Closed: the admin's score for each entry. Partial lists are allowed. */
  async setCustomScores(
    id: string,
    scores: readonly CustomScore[],
    // Runs in the same transaction when at least one score changed (the admin route's audit row).
    audit?: (tx: Prisma.TransactionClient, changed: number) => Promise<unknown>,
  ): Promise<{ changed: number }> {
    const wanted = new Map(scores.map((s) => [s.entryId, s.score]));
    if (wanted.size !== scores.length) throw badRequest('competition_entry_duplicate', 'An entry is listed twice');
    return this.prisma.$transaction(async (tx) => {
      const c = await lockCompetition(tx, id);
      this.assertMechanism(c, 'custom');
      if (c.status !== 'closed') {
        throw competitionConflict('competition_not_scorable', `Scores cannot be set on a ${c.status} competition`, {
          from: c.status,
        });
      }
      const entries = await tx.competitionEntry.findMany({
        where: { competitionId: id, id: { in: [...wanted.keys()] }, ...COMPETITION_LIVE_ENTRY },
        select: { id: true, score: true },
      });
      if (entries.length !== wanted.size) {
        throw badRequest('competition_entry_not_found', 'One of those entries is not in this competition');
      }
      const changed = entries.filter((e) => e.score !== wanted.get(e.id));
      for (const e of changed) {
        await tx.competitionEntry.update({ where: { id: e.id }, data: { score: wanted.get(e.id) } });
      }
      if (audit && changed.length > 0) await audit(tx, changed.length);
      return { changed: changed.length };
    });
  }

  /** Custom mechanism: Closed to Scored (Prediction) or Judged (Commentary). Every entry needs a score. */
  async markReady(id: string, now: Date = this.clock.now(), audit?: TransitionAudit): Promise<TransitionResult> {
    const competition = await this.find(id);
    this.assertMechanism(competition, 'custom');
    const work = async (tx: Prisma.TransactionClient, c: Competition) => {
      this.assertMechanism(c, 'custom');
      const missing = await tx.competitionEntry.count({
        where: { competitionId: id, score: null, ...COMPETITION_LIVE_ENTRY },
      });
      if (missing > 0) {
        throw competitionConflict('competition_scores_missing', 'Every entry needs a score first', { missing });
      }
      await rerankCompetition(tx, c);
    };
    return competition.type === 'prediction'
      ? this.lifecycle.markScored(id, now, work, audit)
      : this.lifecycle.markJudged(id, now, work, audit);
  }

  /**
   * Points and the Published status commit together; the notices follow. Calling it again pays nothing and
   * finishes any notice a crash left unsent.
   */
  async publish(id: string, now: Date = this.clock.now(), audit?: TransitionAudit): Promise<TransitionResult> {
    const result = await this.lifecycle.publish(
      id,
      now,
      async (tx, c) => {
        // Re-derived here so an entry removed or an account closed since scoring is not paid.
        const places = await rerankCompetition(tx, c);
        await reconcileCompetitionPoints(tx, id, places, now, now);
      },
      audit,
    );
    await this.sendResultsNotifications(id, now);
    return result;
  }

  /** To every eligible entrant, and the personal notice to ranks 1 to 3. Once per competition. */
  async sendResultsNotifications(id: string, now: Date = this.clock.now()): Promise<number> {
    const c = await this.find(id);
    if (c.status !== 'published' || c.resultsNotifiedAt) return 0;
    let created = await notifyCompetition(this.prisma, 'competition_results', id, {
      AND: [CONTEST_ELIGIBLE_USER, { competitionEntries: { some: { competitionId: id } } }],
    });
    created += await notifyCompetition(this.prisma, 'competition_placed', id, {
      AND: [
        CONTEST_ELIGIBLE_USER,
        { competitionEntries: { some: { competitionId: id, rank: { lte: COMPETITION_PLACEMENT_POINTS.length } } } },
      ],
    });
    await this.prisma.competition.updateMany({ where: { id, resultsNotifiedAt: null }, data: { resultsNotifiedAt: now } });
    return created;
  }

  /** "It opened": once, when opensAt has passed on a competition still Open and still taking entries. */
  async sendOpensNotifications(id: string, now: Date = this.clock.now()): Promise<number> {
    const c = await this.find(id);
    if (c.status !== 'open' || c.opensNotifiedAt || c.opensAt > now || c.closesAt <= now) return 0;
    const created = await notifyCompetition(this.prisma, 'competition_opens', id, COMPETITION_OPENS_AUDIENCE);
    await this.prisma.competition.updateMany({ where: { id, opensNotifiedAt: null }, data: { opensNotifiedAt: now } });
    // R120: a cancel that landed while the notices were being written has not seen the later rows.
    if ((await this.find(id)).status === 'cancelled') await markOpensNotificationsRead(this.prisma, id);
    return created;
  }

  /**
   * The admin's preview of a Scored or Judged competition (also a Published one, and a Closed custom one so
   * its entries can be listed for scoring). Every live entry, placed ones first.
   */
  async preview(id: string, query: { cursor?: number; limit: number }) {
    const c = await this.find(id);
    const ready = c.status === 'scored' || c.status === 'judged' || c.status === 'published';
    if (!ready && !(c.status === 'closed' && c.mechanism === 'custom')) {
      throw competitionConflict('competition_results_not_ready', `A ${c.status} competition has no results to show`, {
        from: c.status,
      });
    }
    const skip = query.cursor ?? 0;
    const rows = await this.prisma.competitionEntry.findMany({
      where: { competitionId: id, ...COMPETITION_LIVE_ENTRY },
      orderBy: [
        { rank: { sort: 'asc', nulls: 'last' } },
        { score: { sort: 'desc', nulls: 'last' } },
        { submittedAt: 'asc' },
        { id: 'asc' },
      ],
      skip,
      take: query.limit + 1,
      select: RESULT_ENTRY_SELECT,
    });
    const page = rows.slice(0, query.limit);
    return {
      competitionId: id,
      status: c.status,
      mechanism: c.mechanism,
      metric: metricFor(c.mechanism),
      items: await this.previewItems(c, page, ready),
      nextCursor: rows.length > query.limit ? String(skip + query.limit) : null,
    };
  }

  // R120: why an entry cannot place, judged on today's facts (publish re-derives the places the same way).
  private async previewItems(c: Competition, page: PreviewEntry[], ranked: boolean) {
    if (page.length === 0) return [];
    const ids = page.map((e) => e.id);
    const [eligible, approved, picked, liveFixtures, placed] = await Promise.all([
      this.prisma.competitionEntry.findMany({ where: { id: { in: ids }, user: CONTEST_ELIGIBLE_USER }, select: { id: true } }),
      this.prisma.competitionEntry.findMany({ where: { ...placeableWhere(c), id: { in: ids } }, select: { id: true } }),
      c.type === 'prediction'
        ? this.prisma.competitionEntry.findMany({ where: { id: { in: ids }, predictions: { some: {} } }, select: { id: true } })
        : [],
      c.mechanism === 'accuracy' ? this.prisma.competitionFixture.count({ where: { competitionId: c.id, voidedAt: null } }) : null,
      this.prisma.competitionEntry.findMany({
        where: { competitionId: c.id, userId: { in: page.map((e) => e.userId) }, rank: { not: null } },
        select: { userId: true },
      }),
    ]);
    const has = (rows: { id: string }[]) => new Set(rows.map((r) => r.id));
    const [eligibleIds, placeableIds, pickedIds] = [has(eligible), has(approved), has(picked)];
    const placedUsers = new Set(placed.map((p) => p.userId));

    return page.map((e) => {
      const reason = cannotPlaceReason({
        accountEligible: eligibleIds.has(e.id),
        placeable: placeableIds.has(e.id),
        hasPick: c.type === 'prediction' ? pickedIds.has(e.id) : null,
        liveFixtures,
        mechanism: c.mechanism,
        score: e.score,
        rank: e.rank,
        ranked,
        playerPlacedElsewhere: placedUsers.has(e.userId),
      });
      return {
        ...toResultRow(c.mechanism, e),
        submittedAt: e.submittedAt,
        placementPoints: e.rank === null ? null : (COMPETITION_PLACEMENT_POINTS[e.rank - 1] ?? null),
        eligibleToPlace: reason === null,
        cannotPlaceReason: reason,
      };
    });
  }

  private async find(id: string): Promise<Competition> {
    const competition = await this.prisma.competition.findUnique({ where: { id } });
    if (!competition) throw competitionNotFound();
    return competition;
  }

  private assertMechanism(c: Competition, mechanism: string): void {
    if (c.mechanism !== mechanism) {
      throw competitionConflict('competition_wrong_mechanism', `A ${c.mechanism} competition cannot do this`, {
        mechanism: c.mechanism,
      });
    }
  }
}
