import { Prisma } from '@prisma/client';
import { releaseOccurredAt, votesToRestore } from '../contest/contest-removal.rules';
import {
  restoreEngagementPointsForRemoval,
  revokeEngagementPointsForRemoval,
} from '../points/engagement-points.util';
import { createCompetitionNotifications } from './competition-notification.util';
import { reconcileCompetitionPoints, rerankCompetition } from './competition-results.util';
import { hasVoting } from './competition.rules';

// R116 / R117 (B-100; #661 item 7, "removed entries behave as in the Contest"). What a moderator's removal (or
// an overturned appeal's restore) of a Commentary entry's post does:
//   WHILE VOTING IS OPEN   the votes on it are freed, and come back on a restore only for a voter who has not
//                          used the slot since (the Contest's pure rules, contest-removal.rules.ts).
//   SCORED / JUDGED        ranks are recomputed from the frozen tally; no points exist yet.
//   PUBLISHED              ranks and placement points are recomputed: the next entry is promoted, a restore
//                          reverses it, ledger rows are revoked and never deleted, and only a person paid for
//                          the first time is told.
//   otherwise              no votes or places change: the removed state is read from the post at the tally.
// In EVERY state the like and comment points earned on the entry's post are revoked with it and come back on a
// restore (Decision Log #495 (a), as the Contest does).

type Tx = Prisma.TransactionClient;

export function onCompetitionEntryPostRemoved(tx: Tx, postId: string, now: Date): Promise<void> {
  return reconcile(tx, postId, now, 'removed');
}

export function onCompetitionEntryPostRestored(tx: Tx, postId: string, now: Date): Promise<void> {
  return reconcile(tx, postId, now, 'restored');
}

async function reconcile(tx: Tx, postId: string, now: Date, trigger: 'removed' | 'restored'): Promise<void> {
  const entry = await tx.competitionEntry.findUnique({ where: { postId }, select: { id: true, competitionId: true } });
  if (!entry) return;
  const { id: entryId, competitionId } = entry;
  if (trigger === 'removed') await revokeEngagementPointsForRemoval(tx, postId, now);
  else await restoreEngagementPointsForRemoval(tx, postId);
  // FOR UPDATE waits for every vote in flight (each holds a share lock on this row), so none slips past, and
  // serialises with scoring and publishing.
  await tx.$queryRaw`SELECT 1 FROM "Competition" WHERE "id" = ${competitionId} FOR UPDATE`;
  const c = await tx.competition.findUniqueOrThrow({
    where: { id: competitionId },
    select: { type: true, status: true, mechanism: true, votingClosesAt: true, publishedAt: true },
  });
  if (c.status === 'scored' || c.status === 'judged' || c.status === 'published') {
    const places = await rerankCompetition(tx, { id: competitionId, type: c.type, mechanism: c.mechanism });
    if (c.status !== 'published') return;
    const firstTime = await reconcileCompetitionPoints(tx, competitionId, places, c.publishedAt ?? now, now);
    await createCompetitionNotifications(tx, 'competition_placed', competitionId, firstTime);
    return;
  }
  const votingOpen =
    c.status === 'closed' &&
    hasVoting(c.mechanism) &&
    c.votingClosesAt !== null &&
    now.getTime() < c.votingClosesAt.getTime();
  if (!votingOpen) return;

  if (trigger === 'removed') {
    const votes = await tx.competitionVote.findMany({ where: { entryId }, select: { voterId: true, createdAt: true } });
    if (votes.length === 0) return;
    await tx.competitionVote.deleteMany({ where: { entryId } });
    await tx.competitionVoteEvent.createMany({
      data: votes.map((v) => ({
        competitionId,
        voterId: v.voterId,
        entryId,
        action: 'release',
        occurredAt: releaseOccurredAt(now, v.createdAt),
      })),
    });
    return;
  }

  const released = await tx.competitionVoteEvent.findMany({
    where: { competitionId, entryId, action: 'release' },
    select: { voterId: true },
    distinct: ['voterId'],
  });
  if (released.length === 0) return;
  const voterIds = released.map((r) => r.voterId);
  // An anonymised voter's events are deleted with the account, so no vote is recreated for one.
  const [events, holding] = await Promise.all([
    tx.competitionVoteEvent.findMany({
      where: { competitionId, voterId: { in: voterIds } },
      select: { voterId: true, entryId: true, action: true, occurredAt: true },
    }),
    tx.competitionVote.findMany({ where: { competitionId, voterId: { in: voterIds } }, select: { voterId: true } }),
  ]);
  const plan = votesToRestore(events, new Set(holding.map((h) => h.voterId)), entryId);
  if (plan.length === 0) return;
  await tx.competitionVote.createMany({
    data: plan.map((p) => ({ competitionId, voterId: p.voterId, entryId, createdAt: p.createdAt })),
    skipDuplicates: true,
  });
  await tx.competitionVoteEvent.createMany({
    data: plan.map((p) => ({ competitionId, voterId: p.voterId, entryId, action: 'restore', occurredAt: now })),
  });
}
