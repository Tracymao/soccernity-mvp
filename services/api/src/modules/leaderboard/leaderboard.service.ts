import { quartersToDisplayPoints } from '../points/quarter-points.util';
import { ForbiddenException, Injectable } from '@nestjs/common';
import { competitionNotFound } from '../competition/competition-lifecycle.service';
import { metricFor, readRankedRows } from '../competition/competition-results.query';
import { decodeFeedCursor, encodeFeedCursor } from '../feed/cursor.util';
import { PrismaService } from '../../prisma/prisma.service';
import { decodeLeaderboardCursor, encodeLeaderboardCursor } from './cursor.util';
import { getCurrentIsoWeekPeriod, parseIsoWeekPeriod } from './iso-week.util';
import { computeRankChange7d, isAllTimePeriod } from './leaderboard-period.util';
import {
  GLOBAL_BOARD_CLUB_ID,
  LEADERBOARD_DEFAULT_PAGE_SIZE,
  LEADERBOARD_MAX_PAGE_SIZE,
} from './leaderboard.constants';
import { LeaderboardClubView, LeaderboardEntryView, LeaderboardPage } from './leaderboard.types';
import { CompetitionBoardQueryDto, CompetitionListQueryDto } from './dto/competition-board-query.dto';
import { LeaderboardQueryDto } from './dto/leaderboard-query.dto';
import { PUBLIC_NAME_SELECT, resolvePublicName } from '../users/public-name.util';

// GET /leaderboard's READ side only — Build Plan Section 4.9. Reads
// EXCLUSIVELY from the materialized LeaderboardEntry table (joined to
// User for displayName and the active-account filter); it never
// aggregates PointsLedgerEntry on read, and never backfills a period the
// rollup hasn't touched yet — a period with no LeaderboardEntry rows
// simply returns an empty page, not an error. See
// LeaderboardRollupService (leaderboard-rollup.service.ts) for the write
// side that populates this table, and leaderboard/README.md for the
// full design.
@Injectable()
export class LeaderboardService {
  constructor(private readonly prisma: PrismaService) {}

  // JwtAuthGuard-only at the controller (Decision Log #129: no
  // logged-out Leaderboard view) — this method itself is not scoped to
  // any particular caller (no @CurrentUser() needed), matching
  // GET /clubs / GET /banter-rooms's own "reading the directory isn't
  // caller-specific" shape, NOT GET /posts/feed's caller-scoped shape.
  async getLeaderboard(callerId: string, query: LeaderboardQueryDto): Promise<LeaderboardPage> {
    const period = query.period ?? getCurrentIsoWeekPeriod();
    // Throws BadRequestException for a malformed/out-of-range period —
    // see iso-week.util.ts. Return value discarded; this call is purely
    // for validation before it's used as a literal WHERE-clause value.
    // B-053: 'all-time' is the one non-weekly period; it has no week to validate.
    if (!isAllTimePeriod(period)) parseIsoWeekPeriod(period);

    // Decision Log #128 -- the club board is only ever the caller's OWN
    // represented club. Checked here, server-side, against a fresh read,
    // so the API can't be used as a club-directory browser the UI doesn't
    // offer. A club the caller doesn't represent, or any clubId when they
    // represent none, is a 403.
    const boardClubId = query.clubId ?? GLOBAL_BOARD_CLUB_ID;
    // B-053: on a club board every row belongs to THAT club (the board only exists because the points were
    // attributed to it), which is the caller's own represented club. Null on the Overall board, where each
    // row carries its person's own represented club instead.
    let boardClub: LeaderboardClubView | null = null;
    if (query.clubId !== undefined) {
      const caller = await this.prisma.user.findUnique({
        where: { id: callerId },
        select: { representedClubId: true, representedClub: { select: { id: true, name: true } } },
      });
      if (caller?.representedClubId !== query.clubId) {
        throw new ForbiddenException('You can only view the leaderboard for the club you represent.');
      }
      boardClub = caller.representedClub ?? null;
    }

    const limit = Math.min(query.limit ?? LEADERBOARD_DEFAULT_PAGE_SIZE, LEADERBOARD_MAX_PAGE_SIZE);
    const cursor = query.cursor ? decodeLeaderboardCursor(query.cursor) : null;

    const rows = await this.prisma.leaderboardEntry.findMany({
      where: {
        period,
        clubId: boardClubId,
        // Defensive, second-stage active-account exclusion (Decision Log
        // #221) — mirrors feed.service.ts's ACTIVE_AUTHOR_POST_FILTER /
        // users.service.ts's ACTIVE_FOLLOW_ENTRY_FILTER exactly. The
        // rollup (LeaderboardRollupService) already excludes non-active
        // users from what it WRITES, so in the common case this filter
        // matches everything the rollup wrote for this period anyway —
        // but a user who deactivates in the gap between two 15-minute
        // rollup ticks would otherwise stay visible here with a stale
        // row until the next tick. This filter hides them immediately,
        // at read time, with no dependency on rollup cadence.
        user: { accountStatus: 'active' },
        ...(cursor
          ? {
              OR: [
                { rank: { gt: cursor.rank } },
                { rank: cursor.rank, userId: { gt: cursor.userId } },
              ],
            }
          : {}),
      },
      include: {
        user: {
          select: {
            ...PUBLIC_NAME_SELECT,
            // B-053: the club column and its minor rule.
            isMinor: true,
            representedClub: { select: { id: true, name: true } },
          },
        },
      },
      // rank ASC — ties (RANK() gives equal ranks on a points tie,
      // Decision Log #61(c)) are broken by userId ASC for a
      // deterministic keyset order. Postgres's own default null
      // ordering already puts NULLs last on an ascending sort (the
      // opposite of MySQL's default), which is exactly the "nulls last"
      // requirement — no explicit NULLS LAST needed. In practice no row
      // this query can return has a null rank at all (see
      // LeaderboardEntryView's own comment).
      orderBy: [{ rank: 'asc' }, { userId: 'asc' }],
      take: limit + 1,
    });

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const last = page[page.length - 1];

    const items: LeaderboardEntryView[] = page.map((row) => ({
      userId: row.userId,
      publicName: resolvePublicName(row.user),
      // Display value: the exact quarter units rounded to the nearest whole point, half up (spec 9b).
      // Rank was computed on the exact units, so rounding never creates a false tie.
      points: quartersToDisplayPoints(row.quarterPoints),
      rank: row.rank ?? 0,
      // B-053 (Decision Log #472). A minor's club is NEVER returned (adopted default, veto-able, same as
      // B-234): null whatever board it is. Otherwise the board's club on a club board, else the person's
      // current represented club, else null.
      club: row.user.isMinor ? null : (boardClub ?? row.user.representedClub ?? null),
      // Rank now minus rank on this board seven days earlier (negative = moved up); null when they were
      // not on it then. Never a made-up 0.
      rankChange7d: computeRankChange7d(row.rank, row.rankSevenDaysAgo),
    }));

    return {
      items,
      nextCursor: hasMore && last ? encodeLeaderboardCursor({ rank: last.rank ?? 0, userId: last.userId }) : null,
    };
  }

  // ---- R117 (B-100 / B-052): the Competition tab --------------------------------------------------

  // Published AND leaderboardVisible only, newest first.
  async listCompetitions(query: CompetitionListQueryDto) {
    const limit = Math.min(query.limit ?? LEADERBOARD_DEFAULT_PAGE_SIZE, LEADERBOARD_MAX_PAGE_SIZE);
    const cursor = query.cursor ? decodeFeedCursor(query.cursor) : null;
    const rows = await this.prisma.competition.findMany({
      where: {
        ...BOARD_COMPETITION,
        ...(cursor
          ? { OR: [{ publishedAt: { lt: cursor.createdAt } }, { publishedAt: cursor.createdAt, id: { lt: cursor.id } }] }
          : {}),
      },
      orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: BOARD_COMPETITION_SELECT,
    });
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    return {
      items: page.map(toBoardCompetition),
      nextCursor:
        rows.length > limit && last ? encodeFeedCursor({ createdAt: last.publishedAt as Date, id: last.id }) : null,
    };
  }

  // One competition's places; the newest published one when none is named.
  async getCompetitionResults(callerId: string, query: CompetitionBoardQueryDto) {
    const competition = await this.prisma.competition.findFirst({
      where: { ...BOARD_COMPETITION, ...(query.competitionId ? { id: query.competitionId } : {}) },
      orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
      select: BOARD_COMPETITION_SELECT,
    });
    if (!competition) {
      if (query.competitionId) throw competitionNotFound();
      return { competition: null, items: [], nextCursor: null };
    }
    // The Contest tab's club rule (Decision Log #660): a club the caller has not joined matches nobody.
    if (query.clubId) {
      const joined = await this.prisma.clubPage.findFirst({
        where: { id: query.clubId, members: { some: { id: callerId } } },
        select: { id: true },
      });
      if (!joined) return { competition: toBoardCompetition(competition), items: [], nextCursor: null };
    }
    const rows = await readRankedRows(this.prisma, competition, {
      clubId: query.clubId,
      afterRank: query.cursor,
      limit: Math.min(query.limit ?? LEADERBOARD_DEFAULT_PAGE_SIZE, LEADERBOARD_MAX_PAGE_SIZE),
    });
    return { competition: toBoardCompetition(competition), ...rows };
  }
}

const BOARD_COMPETITION = { status: 'published', leaderboardVisible: true } as const;
const BOARD_COMPETITION_SELECT = { id: true, name: true, type: true, mechanism: true, publishedAt: true } as const;

function toBoardCompetition(c: { id: string; name: string; type: string; mechanism: string; publishedAt: Date | null }) {
  return { id: c.id, name: c.name, type: c.type, publishedAt: c.publishedAt, metric: metricFor(c.mechanism) };
}
