import { PrismaService } from '../../prisma/prisma.service';
import { deriveWeeklyPodium } from './contest-derivation';
import { ContestLifecycleService } from './contest-lifecycle.service';
import { onContestEntryPostRemoved } from './contest-entry-removal.util';
import { awardPoints } from '../points/points.util';

jest.mock('../points/points.util', () => ({ awardPoints: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../points/engagement-points.util', () => ({
  revokeEngagementPointsForRemoval: jest.fn().mockResolvedValue(undefined),
  restoreEngagementPointsForRemoval: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('./contest-finalists.util', () => ({
  freezeFinalistsIfDue: jest.fn().mockResolvedValue(false),
  readFinalistUserIds: jest.fn().mockResolvedValue([]),
}));

// CH-H51 (founder decision 2026-12-09): an entry with zero votes cannot place. Mocked database; the real
// ranking and tie-break code runs. Invented ids only.

const WEEK = { votesLockAt: new Date('2026-06-07T19:00:00.000Z') };
const T = (m: number) => new Date(Date.UTC(2026, 5, 5, 10, m));

interface E { id: string; userId: string; rank: number }
function entry(n: number): E & { submittedAt: Date; phase1Rank: number } {
  return { id: `e${n}`, userId: `u${n}`, rank: n, submittedAt: T(n), phase1Rank: n };
}
const vote = (entryId: string, voterId: string, minute = 1) => ({ entryId, voterId, createdAt: T(minute) });

function dbWith(entries: ReturnType<typeof entry>[], votes: ReturnType<typeof vote>[]) {
  return {
    contestEntry: { findMany: jest.fn().mockResolvedValue(entries) },
    contestVote: { findMany: jest.fn().mockResolvedValue(votes) },
  } as never;
}

describe('deriveWeeklyPodium (no-vote rule)', () => {
  it('places only entries with at least one vote; unfilled places stay empty', async () => {
    const entries = [1, 2, 3, 4, 5].map(entry);
    const votes = [vote('e4', 'v1'), vote('e4', 'v2')];
    const podium = await deriveWeeklyPodium(dbWith(entries, votes), 'r1', WEEK);
    expect(podium).toEqual([{ entryId: 'e4', userId: 'u4', position: 1 }]);
  });

  it('zero votes anywhere: nobody places (even though 10 entries qualified)', async () => {
    const entries = Array.from({ length: 10 }, (_v, i) => entry(i + 1));
    expect(await deriveWeeklyPodium(dbWith(entries, []), 'r1', WEEK)).toEqual([]);
  });

  it('two voted entries fill places 1 and 2 only; position numbers stay contiguous', async () => {
    const entries = [1, 2, 3, 4].map(entry);
    const votes = [vote('e3', 'v1'), vote('e3', 'v2'), vote('e1', 'v3')];
    const podium = await deriveWeeklyPodium(dbWith(entries, votes), 'r1', WEEK);
    expect(podium.map((p) => [p.entryId, p.position])).toEqual([['e3', 1], ['e1', 2]]);
  });

  it('keeps the tie-break rules among voted entries (the tally reached first wins, then Phase 1 rank)', async () => {
    const entries = [1, 2, 3].map(entry);
    // e2 and e3 each have 1 vote; e3 reached it first. e1 has 2 votes.
    const votes = [vote('e1', 'v1', 5), vote('e1', 'v2', 6), vote('e2', 'v3', 9), vote('e3', 'v4', 7)];
    const podium = await deriveWeeklyPodium(dbWith(entries, votes), 'r1', WEEK);
    expect(podium.map((p) => p.entryId)).toEqual(['e1', 'e3', 'e2']);
  });

  it('three or more voted entries still give the usual top 3', async () => {
    const entries = [1, 2, 3, 4].map(entry);
    const votes = [vote('e1', 'a'), vote('e2', 'b'), vote('e3', 'c'), vote('e4', 'd', 2)];
    const podium = await deriveWeeklyPodium(dbWith(entries, votes), 'r1', WEEK);
    expect(podium).toHaveLength(3);
  });

  it('a duplicate vote from one voter counts once', async () => {
    const entries = [1, 2].map(entry);
    const votes = [vote('e1', 'v1', 1), vote('e1', 'v1', 2), vote('e2', 'v2', 3), vote('e2', 'v3', 4)];
    const podium = await deriveWeeklyPodium(dbWith(entries, votes), 'r1', WEEK);
    expect(podium.map((p) => p.entryId)).toEqual(['e2', 'e1']);
  });
});

describe('ContestLifecycleService.lockWeek (no-vote rule)', () => {
  function build(entries: ReturnType<typeof entry>[], votes: ReturnType<typeof vote>[]) {
    const tx = {
      contestRound: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          cycleId: 'c1',
          cycle: { weeklyPoints1: 500, weeklyPoints2: 300, weeklyPoints3: 150 },
        }),
      },
      contestEntry: { findMany: jest.fn().mockResolvedValue(entries) },
      contestVote: { findMany: jest.fn().mockResolvedValue(votes) },
      contestRoundWinner: { create: jest.fn().mockResolvedValue({}) },
      notification: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = { $transaction: jest.fn((cb: (t: unknown) => unknown) => cb(tx)) } as unknown as PrismaService;
    return { tx, service: new ContestLifecycleService(prisma) };
  }

  beforeEach(() => (awardPoints as jest.Mock).mockClear());

  it('with one voted entry: one winner row, one points award, one notice; places 2 and 3 are empty', async () => {
    const { tx, service } = build([1, 2, 3].map(entry), [vote('e2', 'v1')]);
    expect(await service.lockWeek('r1', WEEK as never)).toBe(true);
    expect(tx.contestRoundWinner.create).toHaveBeenCalledTimes(1);
    expect(tx.contestRoundWinner.create).toHaveBeenCalledWith({
      data: { roundId: 'r1', entryId: 'e2', userId: 'u2', position: 1 },
    });
    expect(awardPoints).toHaveBeenCalledTimes(1);
    expect(awardPoints).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ userId: 'u2', quarterPoints: 2000 }));
    expect(tx.notification.create).toHaveBeenCalledTimes(1);
    expect(tx.notification.create).toHaveBeenCalledWith({ data: { userId: 'u2', type: 'contest_win', payloadRefId: 'c1' } });
  });

  it('with no votes at all: the week is judged, nobody is placed, no points, no notices', async () => {
    const { tx, service } = build([1, 2, 3, 4].map(entry), []);
    expect(await service.lockWeek('r1', WEEK as never)).toBe(true);
    expect(tx.contestRound.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'judged' }) }));
    expect(tx.contestRoundWinner.create).not.toHaveBeenCalled();
    expect(awardPoints).not.toHaveBeenCalled();
    expect(tx.notification.create).not.toHaveBeenCalled();
  });
});

describe('removal re-derivation (no-vote rule)', () => {
  const NOW = new Date('2026-06-09T10:00:00.000Z');

  function build(entries: ReturnType<typeof entry>[], votes: ReturnType<typeof vote>[], current: { entryId: string; userId: string; position: number }[], ledger: { id: string; userId: string; quarterPoints: number; revokedAt: Date | null }[]) {
    const tx = {
      contestEntry: {
        findUnique: jest.fn().mockResolvedValue({ id: 'e1', roundId: 'r1', cycleId: 'c1', round: { weekNumber: 1 } }),
        findMany: jest.fn().mockResolvedValue(entries),
      },
      contestVote: { findMany: jest.fn().mockResolvedValue(votes) },
      $queryRaw: jest.fn().mockResolvedValue([]),
      contestCycle: {
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          id: 'c1', monthKey: '2026-06', status: 'active', crownedAt: null, minimumTally: 1, followersExcludedWeek4: false,
          finalistsFrozenAt: null, weeklyPoints1: 500, weeklyPoints2: 300, weeklyPoints3: 150,
          monthlyPoints1: 2000, monthlyPoints2: 1200, monthlyPoints3: 600,
        }),
      },
      contestRound: {
        findUniqueOrThrow: jest.fn().mockResolvedValue({ id: 'r1', weekNumber: 1, status: 'judged', forfeited: false }),
      },
      contestRoundWinner: {
        findMany: jest.fn().mockResolvedValue(current),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
        update: jest.fn().mockResolvedValue({}),
        create: jest.fn().mockResolvedValue({}),
      },
      pointsLedgerEntry: {
        findMany: jest.fn().mockResolvedValue(ledger),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        update: jest.fn().mockResolvedValue({}),
      },
      notification: { create: jest.fn().mockResolvedValue({}) },
    };
    return tx;
  }

  beforeEach(() => (awardPoints as jest.Mock).mockClear());

  it('removing the only voted entry leaves the podium empty: its winner row goes, its points are revoked, and a zero-vote entry does NOT move up', async () => {
    // e1 was the only entry with a vote; the removal filter has already dropped it from the derivation.
    const tx = build(
      [2, 3, 4].map(entry),
      [],
      [{ entryId: 'e1', userId: 'u1', position: 1 }],
      [{ id: 'l1', userId: 'u1', quarterPoints: 2000, revokedAt: null }],
    );
    const outcome = await onContestEntryPostRemoved(tx as never, 'post-1', NOW);
    expect(outcome).toBe('weekly_podium_reconciled');
    expect(tx.contestRoundWinner.deleteMany).toHaveBeenCalledWith({ where: { roundId: 'r1', entryId: { in: ['e1'] } } });
    expect(tx.contestRoundWinner.create).not.toHaveBeenCalled();
    expect(tx.pointsLedgerEntry.updateMany).toHaveBeenCalledWith({ where: { id: { in: ['l1'] } }, data: { revokedAt: NOW } });
    expect(awardPoints).not.toHaveBeenCalled();
    expect(tx.notification.create).not.toHaveBeenCalled();
  });

  it('removing a placed entry promotes the next VOTED entry and pays it; places with no voted entry stay empty', async () => {
    const tx = build(
      [2, 3].map(entry),
      [vote('e2', 'v1'), vote('e3', 'v2'), vote('e3', 'v3')],
      [{ entryId: 'e1', userId: 'u1', position: 1 }, { entryId: 'e3', userId: 'u3', position: 2 }, { entryId: 'e2', userId: 'u2', position: 3 }],
      [
        { id: 'l1', userId: 'u1', quarterPoints: 2000, revokedAt: null },
        { id: 'l3', userId: 'u3', quarterPoints: 1200, revokedAt: null },
        { id: 'l2', userId: 'u2', quarterPoints: 600, revokedAt: null },
      ],
    );
    await onContestEntryPostRemoved(tx as never, 'post-1', NOW);
    expect(tx.contestRoundWinner.deleteMany).toHaveBeenCalledWith({ where: { roundId: 'r1', entryId: { in: ['e1'] } } });
    expect(tx.contestRoundWinner.update).toHaveBeenCalledWith(expect.objectContaining({ data: { position: 1, userId: 'u3' } }));
    expect(tx.contestRoundWinner.update).toHaveBeenCalledWith(expect.objectContaining({ data: { position: 2, userId: 'u2' } }));
    expect(tx.contestRoundWinner.create).not.toHaveBeenCalled();
    expect(tx.notification.create).not.toHaveBeenCalled(); // nobody is a first-time winner
  });
});
