import { Prisma } from '@prisma/client';
import { FOLLOW_REQUEST_REPEAT_AFTER_DECLINE_DAYS } from './follow-pacing.constants';

// A follow request still blocks a new one: it is waiting, or it was declined less than 30 days ago. A decline looks
// exactly like a wait to the person who asked.
//
// This is the ONE place that rule lives. The profile (UsersService.getPublicProfile, followRequested), the follow
// route and the lists that draw a Follow button (the feed's post author, the club member rows) all use it, so the
// button reads the same everywhere. It is a leaf file (no service imports) so the feed and clubs services can use it
// without importing the whole users service. users.service.ts re-exports followRequestStillCounts, so every existing
// import keeps working.
export function followRequestStillCounts(
  row: { status: string; decidedAt: Date | null } | null,
  now: Date,
): boolean {
  if (!row) return false;
  if (row.status === 'pending') return true;
  if (row.status === 'declined' && row.decidedAt) {
    return now.getTime() - row.decidedAt.getTime() < FOLLOW_REQUEST_REPEAT_AFTER_DECLINE_DAYS * 24 * 60 * 60 * 1000;
  }
  return false;
}

/** The part of PrismaService the batched lookup needs (so a spec can hand it a fake). */
export interface FollowRequestDb {
  followRequest: { findMany: (args: Prisma.FollowRequestFindManyArgs) => Promise<unknown[]> };
}

/** The part of PrismaService the batched follow lookup needs (so a spec can hand it a fake). */
export interface FollowDb {
  follow: { findMany: (args: Prisma.FollowFindManyArgs) => Promise<unknown[]> };
}

/**
 * Of `candidateIds`, the people (under 18) the viewer has asked to follow whose request still counts
 * (followRequestStillCounts: waiting, or declined less than 30 days ago), for a whole page in ONE query, never one
 * per row. No query at all for an empty list, when there is no viewer, or when the viewer is the only candidate.
 *
 * The result only ever tells the viewer about THEIR OWN request, as a yes/no: a wait and a recent decline give the
 * same answer, and nothing about the status or a date leaves this function. Callers still decide that a person the
 * viewer already follows, or the viewer's own row, is never flagged.
 */
export async function followRequestedAmong(
  db: FollowRequestDb,
  viewerId: string | undefined,
  candidateIds: Iterable<string>,
  now: Date,
): Promise<Set<string>> {
  if (!viewerId) return new Set();
  const ids = [...new Set(candidateIds)].filter((id) => id !== viewerId);
  if (ids.length === 0) return new Set();
  const rows = (await db.followRequest.findMany({
    where: {
      requesterId: viewerId,
      targetId: { in: ids },
      target: { is: { isMinor: true } },
      status: { in: ['pending', 'declined'] },
    },
    select: { targetId: true, status: true, decidedAt: true },
  })) as { targetId: string; status: string; decidedAt: Date | null }[];
  return new Set(rows.filter((row) => followRequestStillCounts(row, now)).map((row) => row.targetId));
}

/**
 * Of `candidateIds`, the people the viewer follows, for a whole page in ONE query (none for an empty list, when there
 * is no viewer, or when the viewer is the only candidate). Used by the Community Group roster; the club roster keeps
 * its own lookup (ClubsService.followedSubset).
 */
export async function followedAmong(
  db: FollowDb,
  viewerId: string | undefined,
  candidateIds: Iterable<string>,
): Promise<Set<string>> {
  if (!viewerId) return new Set();
  const ids = [...new Set(candidateIds)].filter((id) => id !== viewerId);
  if (ids.length === 0) return new Set();
  const rows = (await db.follow.findMany({
    where: { followerId: viewerId, followeeId: { in: ids } },
    select: { followeeId: true },
  })) as { followeeId: string }[];
  return new Set(rows.map((row) => row.followeeId));
}
