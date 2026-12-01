import { Competition, Prisma } from '@prisma/client';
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
  user: { select: { ...PUBLIC_NAME_SELECT, isMinor: true, representedClub: { select: { id: true, name: true } } } },
} satisfies Prisma.CompetitionEntrySelect;

type ResultEntry = Prisma.CompetitionEntryGetPayload<{ select: typeof RESULT_ENTRY_SELECT }>;

export function toResultRow(mechanism: string, e: ResultEntry, rank: number | null = e.rank, showMinorClub = false) {
  return {
    entryId: e.id,
    userId: e.userId,
    publicName: resolvePublicName(e.user),
    // The leaderboard passes showMinorClub (Decision Log #662). The player's competition page and the admin
    // preview do not: they still return null for a minor.
    club: e.user.isMinor && !showMinorClub ? null : (e.user.representedClub ?? null),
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
 * holds only the people who support that club; ranks are not renumbered (Decision Log #662).
 */
export async function readRankedRows(
  prisma: Pick<PrismaService, 'competitionEntry'>,
  competition: Pick<Competition, 'id' | 'mechanism'>,
  options: { clubId?: string; afterRank?: number; limit: number; showMinorClub?: boolean },
) {
  const where: Prisma.CompetitionEntryWhereInput = {
    competitionId: competition.id,
    rank: { not: null },
    ...COMPETITION_LIVE_ENTRY,
    user: {
      is: { accountStatus: 'active', ...(options.clubId ? { representedClubId: options.clubId } : {}) },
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
    items: page.map((e) => toResultRow(competition.mechanism, e, e.rank, options.showMinorClub)),
    nextCursor: rows.length > options.limit && last ? String(last.rank) : null,
  };
}
