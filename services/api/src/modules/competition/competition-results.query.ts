import { Competition, Prisma } from '@prisma/client';
import { visibleAuthorWhere } from '../users/visible-author';
import { usersInContinent } from '../../continents/continent-filter';
import { Continent } from '../../continents/continents';
import { PrismaService } from '../../prisma/prisma.service';
import { PUBLIC_NAME_SELECT, resolvePublicName } from '../users/public-name.util';
import { COMPETITION_LIVE_ENTRY } from './competition-visibility.filters';

// R117 (B-100): the one reader of published (or ready) results, for the Leaderboard's Competition tab, the
// player's detail page and the admin preview. Stored ranks only; nothing is recomputed on read.

export type CompetitionMetric = 'accuracy' | 'votes' | null;

export function metricFor(mechanism: string): CompetitionMetric {
  if (mechanism === 'accuracy') return 'accuracy';
  return mechanism === 'community_vote' ? 'votes' : null;
}

const MEDALS = ['gold', 'silver', 'bronze'] as const;

export function medalFor(rank: number | null): (typeof MEDALS)[number] | null {
  return rank === null ? null : (MEDALS[rank - 1] ?? null);
}

export const RESULT_ENTRY_SELECT = {
  id: true,
  userId: true,
  score: true,
  accuracy: true,
  rank: true,
  submittedAt: true,
  user: { select: { ...PUBLIC_NAME_SELECT, representedClub: { select: { id: true, name: true } } } },
} satisfies Prisma.CompetitionEntrySelect;

type ResultEntry = Prisma.CompetitionEntryGetPayload<{ select: typeof RESULT_ENTRY_SELECT }>;

export function toResultRow(mechanism: string, e: ResultEntry, rank: number | null = e.rank) {
  return {
    entryId: e.id,
    userId: e.userId,
    publicName: resolvePublicName(e.user),
    // The club the person supports, public for everyone, under-18s included, on every competition surface
    // (founder decision 2026-12-01).
    club: e.user.representedClub ?? null,
    rank,
    overallRank: e.rank,
    score: e.score,
    accuracy: mechanism === 'accuracy' ? e.accuracy : null,
    votes: mechanism === 'community_vote' ? e.score : null,
    medal: medalFor(rank),
  };
}

/**
 * The placed entries, best first, keyset on the stored rank (unique per competition). With `clubId` the list
 * holds only the people who support that club, with `region` only those on that continent (the Overall
 * board's own rule, in the database so paging stays correct). Ranks are not renumbered (Decision Log #662).
 */
export async function readRankedRows(
  prisma: Pick<PrismaService, 'competitionEntry'>,
  competition: Pick<Competition, 'id' | 'mechanism'>,
  options: { clubId?: string; region?: Continent; afterRank?: number; limit: number },
) {
  const where: Prisma.CompetitionEntryWhereInput = {
    competitionId: competition.id,
    rank: { not: null },
    ...COMPETITION_LIVE_ENTRY,
    user: {
      is: {
        AND: [visibleAuthorWhere()],
        ...(options.clubId ? { representedClubId: options.clubId } : {}),
        ...(options.region ? usersInContinent(options.region) : {}),
      },
    },
  };
  const after = options.afterRank;
  const rows = await prisma.competitionEntry.findMany({
    where: after === undefined ? where : { ...where, rank: { gt: after } },
    orderBy: { rank: 'asc' },
    take: options.limit + 1,
    select: RESULT_ENTRY_SELECT,
  });
  const page = rows.slice(0, options.limit);
  const last = page[page.length - 1];
  return {
    items: page.map((e) => toResultRow(competition.mechanism, e)),
    nextCursor: rows.length > options.limit && last ? String(last.rank) : null,
  };
}
