import { Prisma } from '@prisma/client';
import { onCompetitionEntryPostRemoved, onCompetitionEntryPostRestored } from './competition-removal.util';

// R116: a moderator removal frees an entry's votes while voting is open, and a restore returns only the ones
// whose voter has not used the slot since.

const NOW = new Date('2027-01-09T12:00:00Z');
const CAST_AT = new Date('2027-01-09T09:00:00Z');
const VOTING = { status: 'closed', mechanism: 'community_vote', votingClosesAt: new Date('2027-01-11T00:00:00Z') };

function mockTx(competition: Record<string, unknown> = VOTING) {
  return {
    $queryRaw: jest.fn().mockResolvedValue([]),
    competitionEntry: { findUnique: jest.fn().mockResolvedValue({ id: 'e1', competitionId: 'c1' }) },
    competition: { findUniqueOrThrow: jest.fn().mockResolvedValue(competition) },
    competitionVote: { findMany: jest.fn().mockResolvedValue([]), deleteMany: jest.fn(), createMany: jest.fn() },
    competitionVoteEvent: { findMany: jest.fn().mockResolvedValue([]), createMany: jest.fn() },
    // The baseline like and comment points on the post.
    pointsLedgerEntry: { updateMany: jest.fn().mockResolvedValue({ count: 0 }), findMany: jest.fn().mockResolvedValue([]) },
  };
}
type Tx = ReturnType<typeof mockTx>;
const asTx = (t: Tx) => t as unknown as Prisma.TransactionClient;

const untouched = (t: Tx) => {
  expect(t.competitionVote.deleteMany).not.toHaveBeenCalled();
  expect(t.competitionVote.createMany).not.toHaveBeenCalled();
  expect(t.competitionVoteEvent.createMany).not.toHaveBeenCalled();
};

describe('removal', () => {
  it('frees the votes and keeps a release event for each', async () => {
    const t = mockTx();
    t.competitionVote.findMany.mockResolvedValue([{ voterId: 'v1', createdAt: CAST_AT }]);
    await onCompetitionEntryPostRemoved(asTx(t), 'p1', NOW);
    expect(t.competitionVote.deleteMany).toHaveBeenCalledWith({ where: { entryId: 'e1' } });
    expect(t.competitionVoteEvent.createMany).toHaveBeenCalledWith({
      data: [{ competitionId: 'c1', voterId: 'v1', entryId: 'e1', action: 'release', occurredAt: NOW }],
    });
  });

  it.each([
    ['entries still open', { ...VOTING, status: 'open' }],
    ['voting over by the clock', { ...VOTING, votingClosesAt: NOW }],
    ['custom mechanism', { status: 'closed', mechanism: 'custom', votingClosesAt: null }],
  ])('changes no vote when %s', async (_label, competition) => {
    const t = mockTx(competition);
    t.competitionVote.findMany.mockResolvedValue([{ voterId: 'v1', createdAt: CAST_AT }]);
    await onCompetitionEntryPostRemoved(asTx(t), 'p1', NOW);
    await onCompetitionEntryPostRestored(asTx(t), 'p1', NOW);
    untouched(t);
  });

  it('revokes the like and comment points on the post whatever the state (#495 a)', async () => {
    const t = mockTx({ ...VOTING, status: 'open' });
    await onCompetitionEntryPostRemoved(asTx(t), 'p1', NOW);
    expect(t.pointsLedgerEntry.updateMany).toHaveBeenCalledWith({
      where: { postId: 'p1', source: { in: expect.arrayContaining(['engagement_like_given']) }, revokedAt: null },
      data: { revokedAt: NOW, revokedForRemovalAt: NOW },
    });
  });

  it('does nothing for a post that is not an entry', async () => {
    const t = mockTx();
    t.competitionEntry.findUnique.mockResolvedValue(null);
    await onCompetitionEntryPostRemoved(asTx(t), 'p1', NOW);
    expect(t.$queryRaw).not.toHaveBeenCalled();
    untouched(t);
  });
});

describe('restore', () => {
  const event = (voterId: string, entryId: string, action: string, hour: number) => ({
    voterId,
    entryId,
    action,
    occurredAt: new Date(Date.UTC(2027, 0, 9, hour)),
  });

  it('returns a freed vote at its original time, but not to a voter who has used the slot since', async () => {
    const t = mockTx();
    t.competitionVoteEvent.findMany
      .mockResolvedValueOnce([{ voterId: 'kept' }, { voterId: 'moved' }, { voterId: 'moved-then-retracted' }])
      .mockResolvedValueOnce([
        event('kept', 'e1', 'cast', 9),
        event('kept', 'e1', 'release', 10),
        event('moved', 'e1', 'cast', 9),
        event('moved', 'e1', 'release', 10),
        event('moved', 'e2', 'cast', 11),
        event('moved-then-retracted', 'e1', 'cast', 9),
        event('moved-then-retracted', 'e1', 'release', 10),
        event('moved-then-retracted', 'e2', 'cast', 11),
        event('moved-then-retracted', 'e2', 'retract', 12),
      ]);
    t.competitionVote.findMany.mockResolvedValue([{ voterId: 'moved' }]);
    await onCompetitionEntryPostRestored(asTx(t), 'p1', NOW);
    expect(t.competitionVote.createMany).toHaveBeenCalledWith({
      data: [{ competitionId: 'c1', voterId: 'kept', entryId: 'e1', createdAt: CAST_AT }],
      skipDuplicates: true,
    });
    expect(t.competitionVoteEvent.createMany).toHaveBeenCalledWith({
      data: [{ competitionId: 'c1', voterId: 'kept', entryId: 'e1', action: 'restore', occurredAt: NOW }],
    });
  });
});

// R117: after the lock the places and points follow the removal. The database half is proved end to end in
// test/competition-scoring.e2e-spec.ts; here only which state does what.
describe('after the lock', () => {
  const state = (status: string) => ({
    type: 'commentary',
    mechanism: 'community_vote',
    status,
    votingClosesAt: NOW,
    publishedAt: status === 'published' ? CAST_AT : null,
  });
  const row = (id: string, userId: string, score: number) => ({ id, userId, score, tieReachedAt: CAST_AT, submittedAt: CAST_AT });

  function resultsTx(status: string) {
    const t = mockTx(state(status));
    return Object.assign(t, {
      competitionEntry: {
        ...t.competitionEntry,
        findMany: jest.fn().mockResolvedValue([row('e2', 'u2', 3), row('e3', 'u3', 1)]),
        updateMany: jest.fn(),
      },
      competitionFixture: { count: jest.fn() },
      $executeRaw: jest.fn(),
      pointsLedgerEntry: {
        ...t.pointsLedgerEntry,
        // u1's entry was removed (it is no longer placeable); u2 was second, u3 third.
        findMany: jest.fn().mockResolvedValue([
          { id: 'l1', userId: 'u1', quarterPoints: 2000, revokedAt: null },
          { id: 'l2', userId: 'u2', quarterPoints: 1200, revokedAt: null },
        ]),
        update: jest.fn(),
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      user: { findUnique: jest.fn().mockResolvedValue({ representedClubId: null }) },
      notification: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
    });
  }

  it.each(['scored', 'judged'])('re-ranks a %s competition and pays nothing', async (status) => {
    const t = resultsTx(status);
    await onCompetitionEntryPostRemoved(asTx(t), 'p1', NOW);
    expect(t.$executeRaw).toHaveBeenCalled();
    expect(t.pointsLedgerEntry.findMany).not.toHaveBeenCalled();
    expect(t.pointsLedgerEntry.createMany).not.toHaveBeenCalled();
    expect(t.notification.createMany).not.toHaveBeenCalled();
  });

  it('published: revokes, promotes, and tells only the first-time winner', async () => {
    const t = resultsTx('published');
    await onCompetitionEntryPostRemoved(asTx(t), 'p1', NOW);
    expect(t.pointsLedgerEntry.updateMany).toHaveBeenCalledWith({ where: { id: { in: ['l1'] } }, data: { revokedAt: NOW } });
    expect(t.pointsLedgerEntry.update).toHaveBeenCalledWith({ where: { id: 'l2' }, data: { revokedAt: null, quarterPoints: 2000 } });
    expect(t.pointsLedgerEntry.createMany.mock.calls[0][0].data).toEqual([
      expect.objectContaining({ userId: 'u3', source: 'competition_result', refId: 'c1', quarterPoints: 1200, occurredAt: CAST_AT }),
    ]);
    expect(t.notification.createMany.mock.calls[0][0].data).toEqual([
      expect.objectContaining({ userId: 'u3', type: 'competition_placed', dedupeKey: 'competition_placed|c1|-|u3' }),
    ]);
  });
});
