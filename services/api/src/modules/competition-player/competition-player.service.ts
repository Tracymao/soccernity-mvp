import { Inject, Injectable, Optional } from '@nestjs/common';
import { VISIBLE_ACTIVE_OR_DELETED, visibleAuthorWhere } from '../users/visible-author';
import { Competition, Prisma } from '@prisma/client';
import { APP_CLOCK, Clock, systemClock } from '../../clock/clock';
import { PrismaService } from '../../prisma/prisma.service';
import { DirectUploadStorageService } from '../../storage/direct-upload-storage.service';
import { notBlockedWith } from '../block/block.util';
import { competitionNotFound, lockCompetition } from '../competition/competition-lifecycle.service';
import { medalFor, metricFor, readRankedRows } from '../competition/competition-results.query';
import { CompetitionType } from '../competition/competition.constants';
import { badRequest, nextEntrySequence } from '../competition/competition.rules';
import { COMPETITION_LIVE_ENTRY } from '../competition/competition-visibility.filters';
import { decodeFeedCursor, encodeFeedCursor } from '../feed/cursor.util';
import { FEED_DEFAULT_PAGE_SIZE, FEED_MAX_PAGE_SIZE, FeedQueryDto } from '../feed/dto/feed-query.dto';
import { visibleToViewer } from '../feed/feed.service';
import { orderedPostMedia, ownMediaViewUrls } from '../post-media/own-media-view-urls.util';
import { PostMediaConfig } from '../post-media/post-media.config';
import { FixtureRefreshService } from '../sports/fixture-refresh.service';
import { PUBLIC_NAME_SELECT, resolvePublicName } from '../users/public-name.util';
import { ineligibleReason, PLAYER_FACTS_SELECT } from './competition-eligibility';
import { conflict, forbidden, notFound } from './competition-player.errors';
import {
  entryWindow,
  fixtureLocked,
  isPlayerVisible,
  predictionsAcceptedInStatus,
  votingState,
} from './competition-player.rules';
import { CompetitionSection, ListCompetitionsQueryDto } from './dto/list-competitions-query.dto';

// R116 (B-100 / B-052): the player's reads, entries and predictions. Voting is CompetitionVotingService.
// Scoring, points and notices are modules/competition (R117); `results` here only reads what they stored.
//
// PREDICTIONS ARE PRIVATE: every query in this file that reads CompetitionPrediction is reached through an
// entry filtered by the CALLER's userId. No endpoint returns another player's prediction.

const PICK_REFRESH_KICKOFF_WINDOW_MS = 3 * 60 * 60 * 1000;

const SECTION_ORDER = {
  open: { field: 'closesAt', direction: 'asc' },
  voting: { field: 'votingClosesAt', direction: 'asc' },
  // R120: waiting for results, most recently closed first.
  closed: { field: 'closesAt', direction: 'desc' },
  past: { field: 'publishedAt', direction: 'desc' },
} as const;

function sectionWhere(section: CompetitionSection, now: Date): Prisma.CompetitionWhereInput {
  if (section === 'open') return { status: 'open' };
  if (section === 'past') return { status: 'published' };
  const votingOpen: Prisma.CompetitionWhereInput = { type: 'commentary', mechanism: 'community_vote', votingClosesAt: { gt: now } };
  if (section === 'voting') return { status: 'closed', ...votingOpen };
  // R120: everything else that is no longer Open and not yet Published. Written as positive conditions,
  // because a NOT over the nullable votingClosesAt would drop the rows where it is null.
  return {
    OR: [
      { status: { in: ['scored', 'judged'] } },
      {
        status: 'closed',
        OR: [
          { type: { not: 'commentary' } },
          { mechanism: { not: 'community_vote' } },
          { votingClosesAt: null },
          { votingClosesAt: { lte: now } },
        ],
      },
    ],
  };
}

const OWN_ENTRY_SELECT = {
  id: true,
  sequence: true,
  postId: true,
  submittedAt: true,
  score: true,
  accuracy: true,
  rank: true,
  post: { select: { removedByModerationAt: true } },
  predictions: {
    select: { predictedHomeGoals: true, predictedAwayGoals: true, fixture: { select: { matchExternalRef: true } } },
  },
} satisfies Prisma.CompetitionEntrySelect;

@Injectable()
export class CompetitionPlayerService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() @Inject(APP_CLOCK) private readonly clock: Clock = systemClock,
    // R120. Optional as in FeedService: a unit test needs no provider and no object store.
    @Optional() private readonly fixtureRefresh?: FixtureRefreshService,
    @Optional() private readonly directStorage?: DirectUploadStorageService,
    @Optional() private readonly postMediaConfig?: PostMediaConfig,
  ) {}

  // ---- GET /competitions -------------------------------------------------------------------------

  async list(userId: string, query: ListCompetitionsQueryDto) {
    if (query.cursor && !query.section) {
      throw badRequest('competition_cursor_needs_section', 'A cursor belongs to one section; send section too');
    }
    const now = this.clock.now();
    const limit = Math.min(query.limit ?? FEED_DEFAULT_PAGE_SIZE, FEED_MAX_PAGE_SIZE);
    const sections: CompetitionSection[] = query.section ? [query.section] : ['open', 'voting', 'closed', 'past'];
    const pages = await Promise.all(sections.map((s) => this.section(s, userId, now, limit, query.cursor)));
    return Object.fromEntries(sections.map((s, i) => [s, pages[i]]));
  }

  private async section(section: CompetitionSection, userId: string, now: Date, limit: number, cursor?: string) {
    const { field, direction } = SECTION_ORDER[section];
    const filters: Prisma.CompetitionWhereInput[] = [sectionWhere(section, now)];
    if (cursor) {
      const c = decodeFeedCursor(cursor);
      const beyond = direction === 'asc' ? 'gt' : 'lt';
      filters.push({ OR: [{ [field]: { [beyond]: c.createdAt } }, { [field]: c.createdAt, id: { [beyond]: c.id } }] });
    }
    const rows = await this.prisma.competition.findMany({
      where: { AND: filters },
      orderBy: [{ [field]: direction }, { id: direction }],
      take: limit + 1,
      include: { _count: { select: { entries: { where: COMPETITION_LIVE_ENTRY } } } },
    });
    const page = rows.slice(0, limit);
    const mine = page.length
      ? await this.prisma.competitionEntry.groupBy({
          by: ['competitionId'],
          where: { userId, competitionId: { in: page.map((c) => c.id) } },
          _count: { _all: true },
        })
      : [];
    const mineBy = new Map(mine.map((m) => [m.competitionId, m._count._all]));
    const topBy = await this.topThree(page);
    const last = page[page.length - 1];
    return {
      items: page.map((c) => ({
        ...this.summary(c, c._count.entries, mineBy.get(c.id) ?? 0),
        entryBrief: c.entryBrief,
        maxEntriesPerUser: c.maxEntriesPerUser,
        topThree: topBy.get(c.id) ?? [],
      })),
      nextCursor: rows.length > limit && last ? encodeFeedCursor({ createdAt: last[field] as Date, id: last.id }) : null,
    };
  }

  // R120: ranks 1 to 3 of the Published competitions on this page whose leaderboard is public, in one query,
  // with the results table's own filters (a removed entry or an inactive account is not named).
  private async topThree(page: Competition[]) {
    const ids = page.filter((c) => c.status === 'published' && c.leaderboardVisible).map((c) => c.id);
    const rows = ids.length
      ? await this.prisma.competitionEntry.findMany({
          where: {
            competitionId: { in: ids },
            rank: { not: null, lte: 3 },
            ...COMPETITION_LIVE_ENTRY,
            user: { is: visibleAuthorWhere() },
          },
          orderBy: [{ competitionId: 'asc' }, { rank: 'asc' }],
          select: { competitionId: true, rank: true, user: { select: PUBLIC_NAME_SELECT } },
        })
      : [];
    const by = new Map<string, { rank: number; publicName: string; medal: ReturnType<typeof medalFor> }[]>();
    for (const r of rows) {
      const list = by.get(r.competitionId) ?? [];
      list.push({ rank: r.rank as number, publicName: resolvePublicName(r.user), medal: medalFor(r.rank) });
      by.set(r.competitionId, list);
    }
    return by;
  }

  private summary(c: Competition, entryCount: number, myEntryCount: number) {
    return {
      id: c.id,
      name: c.name,
      type: c.type,
      status: c.status,
      opensAt: c.opensAt,
      closesAt: c.closesAt,
      votingClosesAt: c.votingClosesAt,
      entryCount,
      myEntryCount,
    };
  }

  // ---- GET /competitions/:id ----------------------------------------------------------------------

  async detail(userId: string, id: string) {
    const c = await this.prisma.competition.findUnique({
      where: { id },
      include: {
        _count: { select: { entries: { where: COMPETITION_LIVE_ENTRY } } },
        fixtures: {
          orderBy: [{ match: { kickoffTime: 'asc' } }, { matchExternalRef: 'asc' }],
          select: {
            matchExternalRef: true,
            voidedAt: true,
            match: {
              select: { kickoffTime: true, status: true, leagueName: true, homeTeamName: true, awayTeamName: true },
            },
          },
        },
      },
    });
    if (!c || !isPlayerVisible(c.status)) throw competitionNotFound();

    const [entries, player, vote] = await Promise.all([
      this.prisma.competitionEntry.findMany({
        where: { competitionId: id, userId },
        orderBy: { sequence: 'asc' },
        select: OWN_ENTRY_SELECT,
      }),
      this.prisma.user.findUnique({ where: { id: userId }, select: PLAYER_FACTS_SELECT }),
      this.prisma.competitionVote.findFirst({
        where: { competitionId: id, voterId: userId, entry: COMPETITION_LIVE_ENTRY },
        select: { entryId: true },
      }),
    ]);

    const now = this.clock.now();
    const ineligible = ineligibleReason(player, c.type as CompetitionType);
    const window = entryWindow(c, now);
    const cannotEnterReason = ineligible
      ? 'not_eligible'
      : window !== 'open'
        ? window
        : entries.length >= c.maxEntriesPerUser
          ? 'limit_reached'
          : null;
    const published = c.status === 'published';

    return {
      ...this.summary(c, c._count.entries, entries.length),
      entryBrief: c.entryBrief,
      mechanism: c.mechanism,
      customScoringText: c.customScoringText,
      maxEntriesPerUser: c.maxEntriesPerUser,
      leaderboardVisible: c.leaderboardVisible,
      publishedAt: c.publishedAt,
      fixtures: c.fixtures.map((f) => ({
        matchId: f.matchExternalRef,
        kickoffTime: f.match.kickoffTime,
        matchStatus: f.match.status,
        leagueName: f.match.leagueName,
        homeTeamName: f.match.homeTeamName,
        awayTeamName: f.match.awayTeamName,
        voided: f.voidedAt !== null,
        locked: f.voidedAt !== null || !predictionsAcceptedInStatus(c.status) || fixtureLocked(f.match, now),
      })),
      myEntries: entries.map((e) => ({
        entryId: e.id,
        sequence: e.sequence,
        postId: e.postId,
        submittedAt: e.submittedAt,
        removed: Boolean(e.post?.removedByModerationAt),
        predictions: e.predictions.map((p) => ({
          matchId: p.fixture.matchExternalRef,
          homeGoals: p.predictedHomeGoals,
          awayGoals: p.predictedAwayGoals,
        })),
        // Results are shown only once published; a scored or judged competition is not published yet.
        score: published ? e.score : null,
        rank: published && !e.post?.removedByModerationAt ? e.rank : null,
      })),
      results: published ? await this.results(c, entries) : null,
      canEnter: cannotEnterReason === null,
      cannotEnterReason,
      notEligibleBecause: ineligible,
      votingOpen: votingState(c, now) === 'open',
      callerVote: vote?.entryId ?? null,
    };
  }

  // The first page of places (GET /leaderboard/competition-results pages the rest) and the caller's own:
  // their placed entry, else their best. A private leaderboard shows the caller their own only.
  private async results(c: Competition, entries: Prisma.CompetitionEntryGetPayload<{ select: typeof OWN_ENTRY_SELECT }>[]) {
    const top = c.leaderboardVisible ? await readRankedRows(this.prisma, c, { limit: FEED_MAX_PAGE_SIZE }) : null;
    const mine = entries
      .filter((e) => !e.post?.removedByModerationAt)
      .sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || (b.score ?? -1) - (a.score ?? -1))[0];
    return {
      metric: metricFor(c.mechanism),
      items: top?.items ?? [],
      hasMore: Boolean(top?.nextCursor),
      mine: mine
        ? {
            entryId: mine.id,
            rank: mine.rank,
            score: mine.score,
            accuracy: c.mechanism === 'accuracy' ? mine.accuracy : null,
            votes: c.mechanism === 'community_vote' ? mine.score : null,
            medal: medalFor(mine.rank),
          }
        : null,
    };
  }

  // ---- GET /competitions/my-posts ------------------------------------------------------------------

  // R120: the caller's own posts for the Commentary entry picker, newest first. Left out: posts a moderator
  // removed and Contest entries, which can never be entered. A post with a rejected file, or already in a
  // competition, is listed and marked, so the picker can say why it cannot be chosen.
  async listOwnPosts(userId: string, query: FeedQueryDto) {
    const limit = Math.min(query.limit ?? FEED_DEFAULT_PAGE_SIZE, FEED_MAX_PAGE_SIZE);
    const filters: Prisma.PostWhereInput[] = [{ authorId: userId, removedByModerationAt: null, contestEntry: { is: null } }];
    if (query.cursor) {
      const c = decodeFeedCursor(query.cursor);
      filters.push({ OR: [{ createdAt: { lt: c.createdAt } }, { createdAt: c.createdAt, id: { lt: c.id } }] });
    }
    const rows = await this.prisma.post.findMany({
      where: { AND: filters },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: {
        id: true,
        contentText: true,
        createdAt: true,
        mediaUrls: true,
        author: { select: { mediaSensitive: true } },
        media: { select: { id: true, kind: true, publicUrl: true, status: true, hiddenPendingReview: true } },
        competitionEntry: { select: { id: true } },
      },
    });
    const page = rows.slice(0, limit);
    const links = await this.ownViewUrls(userId, page.flatMap((p) => p.media.map((m) => m.id)));
    const last = page[page.length - 1];
    return {
      items: page.map((p) => ({
        postId: p.id,
        contentText: p.contentText,
        createdAt: p.createdAt,
        mediaUrls: p.mediaUrls,
        ...this.mediaFields(p, p.author.mediaSensitive, links),
        mediaState: p.media.some((m) => m.status === 'rejected')
          ? ('rejected' as const)
          : p.media.some((m) => m.status !== 'approved' || m.hiddenPendingReview)
            ? ('checking' as const)
            : ('ready' as const),
        inCompetition: p.competitionEntry !== null,
      })),
      nextCursor: rows.length > limit && last ? encodeFeedCursor({ createdAt: last.createdAt, id: last.id }) : null,
    };
  }

  private ownViewUrls(userId: string, mediaIds: string[]) {
    const ttl = this.postMediaConfig?.viewUrlTtlSeconds ?? 300;
    return ownMediaViewUrls(this.prisma, this.directStorage, ttl, userId, mediaIds);
  }

  // The feed's own fields (toFeedPost): files in mediaUrls order, viewUrl only on a link signed for the
  // viewer, and mediaSensitive true only for a post that has media whose author has the setting on.
  private mediaFields(
    post: { mediaUrls: string[]; media: { id: string; kind: string; publicUrl: string | null }[] },
    authorMediaSensitive: boolean,
    links: Map<string, string>,
  ) {
    const media = orderedPostMedia(post.mediaUrls, post.media).map((m) =>
      links.has(m.id) ? { ...m, viewUrl: links.get(m.id) } : m,
    );
    return {
      media,
      mediaKinds: media.map((m) => m.kind),
      mediaSensitive: (media.length > 0 || post.mediaUrls.length > 0) && authorMediaSensitive === true,
    };
  }

  // ---- POST /competitions/:id/entries --------------------------------------------------------------

  async createEntry(userId: string, competitionId: string, postId?: string) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        // FOR UPDATE: two submissions by one player serialise, so the limit cannot be passed.
        const c = await lockCompetition(tx, competitionId);
        if (!isPlayerVisible(c.status)) throw competitionNotFound();
        const now = this.clock.now();
        const window = entryWindow(c, now);
        if (window === 'not_open_yet') throw conflict('competition_not_open_yet', 'This competition has not opened yet.');
        if (window === 'closed') throw conflict('competition_entries_closed', 'Entries for this competition are closed.');
        await this.assertEligible(tx, userId, c.type as CompetitionType);

        if (c.type === 'prediction' && postId) {
          throw badRequest('competition_post_not_allowed', 'A prediction entry takes no post');
        }
        if (c.type === 'commentary' && !postId) {
          throw badRequest('competition_post_required', 'A commentary entry needs postId');
        }

        // Every entry the player holds, a removed one included: it keeps its slot.
        const used = await tx.competitionEntry.findMany({ where: { competitionId, userId }, select: { sequence: true } });
        const sequence = nextEntrySequence(
          used.map((u) => u.sequence),
          c.maxEntriesPerUser,
        );
        if (sequence === null) {
          throw conflict('competition_entry_limit_reached', 'You have used all your entries for this competition.');
        }
        if (postId) await this.assertEnterablePost(tx, userId, postId);

        const entry = await tx.competitionEntry.create({
          data: { competitionId, userId, sequence, postId: postId ?? null, submittedAt: now },
          select: { id: true, competitionId: true, sequence: true, postId: true, submittedAt: true },
        });
        const { id, ...rest } = entry;
        return { entryId: id, ...rest };
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        if (String(err.meta?.target ?? '').includes('postId')) {
          throw conflict('competition_post_already_entered', 'This post has already been entered.');
        }
        throw conflict('competition_entry_limit_reached', 'You have used all your entries for this competition.');
      }
      throw err;
    }
  }

  // The player's own post, not removed, which went through the normal upload, moderation and Checking
  // pipeline (media comes only from verified uploads). Media still being checked is accepted, as in the
  // Contest: the post stays visible to its author only until it is approved.
  private async assertEnterablePost(tx: Prisma.TransactionClient, userId: string, postId: string): Promise<void> {
    // R120: POST /contest/entries takes the same row lock, so one post cannot be entered into both at once.
    // NO KEY UPDATE: likes and comments on the post are not held up.
    await tx.$queryRaw`SELECT 1 FROM "Post" WHERE "id" = ${postId} FOR NO KEY UPDATE`;
    const post = await tx.post.findUnique({
      where: { id: postId },
      select: {
        authorId: true,
        removedByModerationAt: true,
        contestEntry: { select: { id: true } },
        competitionEntry: { select: { id: true } },
        media: { select: { status: true } },
      },
    });
    // A post that is missing, removed, or someone else's is one answer: the caller learns nothing about a post that
    // is not theirs.
    if (!post || post.removedByModerationAt || post.authorId !== userId) {
      throw notFound('competition_post_not_found', 'Post not found');
    }
    if (post.competitionEntry) throw conflict('competition_post_already_entered', 'This post has already been entered.');
    if (post.contestEntry) throw conflict('competition_post_not_eligible', 'A Contest entry cannot be entered here.');
    if (post.media.some((m) => m.status === 'rejected')) {
      throw conflict('competition_post_not_eligible', 'This post has a file that was not approved.');
    }
  }

  private async assertEligible(tx: Prisma.TransactionClient, userId: string, type: CompetitionType): Promise<void> {
    const player = await tx.user.findUnique({ where: { id: userId }, select: PLAYER_FACTS_SELECT });
    const reason = ineligibleReason(player, type);
    if (reason) {
      throw forbidden('competition_not_eligible', 'Your account cannot enter this competition.', {
        notEligibleBecause: reason,
      });
    }
  }

  // ---- PUT /competitions/:id/entries/:entryId/predictions/:matchId ---------------------------------

  async setPrediction(
    userId: string,
    competitionId: string,
    entryId: string,
    matchId: string,
    goals: { homeGoals: number; awayGoals: number },
  ) {
    // Before the transaction: no provider call is made while a row is locked.
    await this.refreshIfKickoffNear(competitionId, matchId);
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "Competition" WHERE "id" = ${competitionId} FOR SHARE`;
      const c = await tx.competition.findUnique({ where: { id: competitionId } });
      if (!c || !isPlayerVisible(c.status)) throw competitionNotFound();
      if (c.type !== 'prediction') throw conflict('competition_not_a_prediction', 'This competition takes no predictions.');

      // The entry row is locked so two writes of one entry serialise. Someone else's entry is a 404.
      await tx.$queryRaw`SELECT 1 FROM "CompetitionEntry" WHERE "id" = ${entryId} FOR UPDATE`;
      const entry = await tx.competitionEntry.findFirst({
        where: { id: entryId, competitionId, userId },
        select: { id: true, submittedAt: true },
      });
      if (!entry) throw notFound('competition_entry_not_found', 'Competition entry not found');
      await this.assertEligible(tx, userId, 'prediction');

      const fixture = await tx.competitionFixture.findUnique({
        where: { competitionId_matchExternalRef: { competitionId, matchExternalRef: matchId } },
        select: { id: true, voidedAt: true, match: { select: { status: true, kickoffTime: true } } },
      });
      if (!fixture) throw notFound('competition_fixture_not_found', 'That match is not part of this competition');
      if (!predictionsAcceptedInStatus(c.status)) {
        throw conflict('competition_predictions_closed', 'Predictions for this competition are closed.');
      }
      if (fixture.voidedAt) throw conflict('competition_fixture_voided', 'This match has been voided.');
      // The clock is read here, after the locks, never before them.
      const now = this.clock.now();
      if (fixtureLocked(fixture.match, now)) {
        throw conflict('competition_prediction_locked', 'This prediction is locked.');
      }

      const key = { entryId_fixtureId: { entryId, fixtureId: fixture.id } };
      const data = { predictedHomeGoals: goals.homeGoals, predictedAwayGoals: goals.awayGoals };
      const before = await tx.competitionPrediction.findUnique({
        where: key,
        select: { predictedHomeGoals: true, predictedAwayGoals: true },
      });
      const unchanged = before?.predictedHomeGoals === goals.homeGoals && before?.predictedAwayGoals === goals.awayGoals;
      let submittedAt = entry.submittedAt;
      if (!unchanged) {
        await tx.competitionPrediction.upsert({ where: key, create: { entryId, fixtureId: fixture.id, ...data }, update: data });
        // ASSUMED (R116): "earlier submission wins" is judged on the entry's LAST prediction change, so
        // CompetitionEntry.submittedAt moves with every real change. Re-sending the same score moves nothing.
        submittedAt = now;
        await tx.competitionEntry.update({ where: { id: entryId }, data: { submittedAt } });
      }
      return { entryId, matchId, homeGoals: goals.homeGoals, awayGoals: goals.awayGoals, submittedAt };
    });
  }

  // R120: the lock reads MatchData, which is only as fresh as the last provider read. A match kicking off within
  // 3 hours (on the stored time) is re-read first, with a short timeout; if that fails, or the read was recent,
  // or the day's budget is nearly spent, the stored row decides.
  private async refreshIfKickoffNear(competitionId: string, matchId: string): Promise<void> {
    if (!this.fixtureRefresh) return;
    const fixture = await this.prisma.competitionFixture.findUnique({
      where: { competitionId_matchExternalRef: { competitionId, matchExternalRef: matchId } },
      select: {
        voidedAt: true,
        competition: { select: { type: true, status: true } },
        match: { select: { status: true, kickoffTime: true } },
      },
    });
    if (!fixture || fixture.voidedAt) return;
    if (fixture.competition.type !== 'prediction' || !predictionsAcceptedInStatus(fixture.competition.status)) return;
    const now = this.clock.now();
    // Already locked on the stored row, or too far off.
    if (fixtureLocked(fixture.match, now)) return;
    if (fixture.match.kickoffTime.getTime() - now.getTime() > PICK_REFRESH_KICKOFF_WINDOW_MS) return;
    await this.fixtureRefresh.refresh(matchId, 'submit');
  }

  // ---- GET /competitions/:id/entries (Commentary only) ---------------------------------------------

  async listEntries(userId: string, competitionId: string, query: FeedQueryDto) {
    const c = await this.prisma.competition.findUnique({ where: { id: competitionId } });
    if (!c || !isPlayerVisible(c.status)) throw competitionNotFound();
    if (c.type !== 'commentary') {
      throw notFound('competition_entries_not_available', 'This competition has no entry list.');
    }
    const now = this.clock.now();
    const limit = Math.min(query.limit ?? FEED_DEFAULT_PAGE_SIZE, FEED_MAX_PAGE_SIZE);
    const filters: Prisma.CompetitionEntryWhereInput[] = [
      {
        competitionId,
        // The Contest's rules: an inactive account's content is hidden, a block hides in both directions,
        // and media still being checked is visible to its author only. A removed post is not visible.
        user: { is: { AND: [visibleAuthorWhere(VISIBLE_ACTIVE_OR_DELETED), notBlockedWith(userId)] } },
        post: { is: visibleToViewer(userId, now) },
      },
    ];
    if (query.cursor) {
      const cursor = decodeFeedCursor(query.cursor);
      filters.push({
        OR: [{ submittedAt: { gt: cursor.createdAt } }, { submittedAt: cursor.createdAt, id: { gt: cursor.id } }],
      });
    }
    const [rows, vote] = await Promise.all([
      this.prisma.competitionEntry.findMany({
        where: { AND: filters },
        // Oldest first: fixed when the entry is made, so the order says nothing about the votes.
        orderBy: [{ submittedAt: 'asc' }, { id: 'asc' }],
        take: limit + 1,
        select: {
          id: true,
          userId: true,
          submittedAt: true,
          rank: true,
          user: { select: { ...PUBLIC_NAME_SELECT, mediaSensitive: true } },
          post: {
            select: {
              id: true,
              contentText: true,
              mediaUrls: true,
              createdAt: true,
              likeCount: true,
              commentCount: true,
              media: { select: { id: true, kind: true, publicUrl: true } },
            },
          },
        },
      }),
      this.prisma.competitionVote.findFirst({
        where: { competitionId, voterId: userId, entry: COMPETITION_LIVE_ENTRY },
        select: { entryId: true },
      }),
    ]);
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    const published = c.status === 'published';
    const links = await this.ownViewUrls(
      userId,
      page.filter((r) => r.userId === userId).flatMap((r) => r.post?.media.map((m) => m.id) ?? []),
    );
    return {
      competitionId,
      votingOpen: votingState(c, now) === 'open',
      callerVote: vote?.entryId ?? null,
      items: page.map((r) => ({
        entryId: r.id,
        entrant: { userId: r.userId, publicName: resolvePublicName(r.user) },
        // `post` keeps its old keys; the file rows (and their stored URL) are not part of it.
        post: r.post && {
          id: r.post.id,
          contentText: r.post.contentText,
          mediaUrls: r.post.mediaUrls,
          createdAt: r.post.createdAt,
          likeCount: r.post.likeCount,
          commentCount: r.post.commentCount,
        },
        ...this.mediaFields(
          { mediaUrls: r.post?.mediaUrls ?? [], media: r.post?.media ?? [] },
          r.user.mediaSensitive,
          r.userId === userId ? links : new Map(),
        ),
        submittedAt: r.submittedAt,
        votedByCaller: vote?.entryId === r.id,
        // Published only. With the leaderboard set to private, a player sees their own rank and no other.
        rank: published && (c.leaderboardVisible || r.userId === userId) ? r.rank : null,
      })),
      nextCursor: rows.length > limit && last ? encodeFeedCursor({ createdAt: last.submittedAt, id: last.id }) : null,
    };
  }
}
