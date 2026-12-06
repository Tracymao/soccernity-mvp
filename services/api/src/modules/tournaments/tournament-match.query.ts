import { Prisma } from '@prisma/client';
import { MatchCursor } from './tournament.cursor';

// TRN-4A. The one ordering and the one keyset of every match list (admin and public): kick-off time ascending with
// matches that have no time yet last, then the match id. A cursor is only a position; each list's own where-clause is
// always applied on top of it, so a cursor can never bring back a row the request would not show.
export const MATCH_ORDER: Prisma.TournamentMatchOrderByWithRelationInput[] = [
  { scheduledAt: { sort: 'asc', nulls: 'last' } },
  { id: 'asc' },
];

export function matchKeyset(cursor: MatchCursor | null): Prisma.TournamentMatchWhereInput {
  if (!cursor) return {};
  if (cursor.at === null) return { scheduledAt: null, id: { gt: cursor.id } };
  return {
    OR: [
      { scheduledAt: { gt: cursor.at } },
      { scheduledAt: cursor.at, id: { gt: cursor.id } },
      { scheduledAt: null },
    ],
  };
}

export function nextMatchCursor<T extends { id: string; scheduledAt: Date | null }>(rows: T[], limit: number): MatchCursor | null {
  if (rows.length <= limit) return null;
  const last = rows[limit - 1];
  return { at: last.scheduledAt, id: last.id };
}

/** The public word for a status. A disputed match reads as the finished match it was: the word "disputed" never leaves staff. */
export function publicStatus(status: string): 'scheduled' | 'postponed' | 'cancelled' | 'finished' {
  switch (status) {
    case 'postponed':
      return 'postponed';
    case 'cancelled':
      return 'cancelled';
    case 'result_entered':
    case 'confirmed':
    case 'disputed':
      return 'finished';
    default:
      return 'scheduled';
  }
}
