import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CompetitionVotingService } from './competition-voting.service';

// R116: the Contest's vote rules, per competition. Prisma is mocked.

const NOW = new Date('2027-01-09T12:00:00Z');
const clock = { now: () => NOW };

function mockPrisma(over: Record<string, unknown> = {}) {
  const db = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    $transaction: jest.fn(),
    competition: {
      findUnique: jest.fn().mockResolvedValue({
        type: 'commentary',
        mechanism: 'community_vote',
        status: 'closed',
        votingClosesAt: new Date('2027-01-11T00:00:00Z'),
        ...over,
      }),
    },
    competitionEntry: { findFirst: jest.fn().mockResolvedValue({ id: 'e1' }), count: jest.fn().mockResolvedValue(1) },
    competitionVote: {
      findUnique: jest.fn().mockResolvedValue(null),
      findFirst: jest.fn().mockResolvedValue({ entryId: 'e1' }),
      create: jest.fn(),
      delete: jest.fn(),
    },
    competitionVoteEvent: { create: jest.fn() },
  };
  db.$transaction.mockImplementation((work: (tx: typeof db) => unknown) => work(db));
  return db;
}

const service = (db: ReturnType<typeof mockPrisma>) =>
  new CompetitionVotingService(db as unknown as PrismaService, clock);
const code = (c: string) => ({ response: expect.objectContaining({ code: c }) });

describe('casting a vote', () => {
  it('records the vote and its event, and returns no count', async () => {
    const db = mockPrisma();
    const out = await service(db).castVote('v1', 'c1', 'e1');
    expect(db.competitionVote.create).toHaveBeenCalledWith({
      data: { competitionId: 'c1', voterId: 'v1', entryId: 'e1', createdAt: NOW },
    });
    expect(db.competitionVoteEvent.create).toHaveBeenCalledWith({
      data: { competitionId: 'c1', voterId: 'v1', entryId: 'e1', action: 'cast', occurredAt: NOW },
    });
    expect(out).toEqual({ competitionId: 'c1', entryId: 'e1', voted: true, callerVote: 'e1' });
  });

  it('is a no-op for the same entry again', async () => {
    const db = mockPrisma();
    db.competitionVote.findUnique.mockResolvedValue({ id: 'v', entryId: 'e1' });
    await service(db).castVote('v1', 'c1', 'e1');
    expect(db.competitionVote.create).not.toHaveBeenCalled();
    expect(db.competitionVoteEvent.create).not.toHaveBeenCalled();
  });

  it('refuses a second entry with 409 competition_already_voted', async () => {
    const db = mockPrisma();
    db.competitionVote.findUnique.mockResolvedValue({ id: 'v', entryId: 'other' });
    await expect(service(db).castVote('v1', 'c1', 'e1')).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'competition_already_voted', votedEntryId: 'other' }),
    });
  });

  it('gives the same 409 when a concurrent vote wins the race', async () => {
    const db = mockPrisma();
    db.competitionVote.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: '5' }),
    );
    db.competitionVote.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ entryId: 'other' });
    await expect(service(db).castVote('v1', 'c1', 'e1')).rejects.toMatchObject(code('competition_already_voted'));
  });

  it('refuses an entry removed by a moderator', async () => {
    const db = mockPrisma();
    db.competitionEntry.count.mockResolvedValue(0);
    await expect(service(db).castVote('v1', 'c1', 'e1')).rejects.toMatchObject(code('competition_entry_not_votable'));
  });

  it("refuses another competition's entry", async () => {
    const db = mockPrisma();
    db.competitionEntry.findFirst.mockResolvedValue(null);
    await expect(service(db).castVote('v1', 'c1', 'e1')).rejects.toMatchObject(code('competition_entry_not_found'));
  });
});

describe.each(['castVote', 'retractVote'] as const)('%s outside the voting window', (method) => {
  it.each([
    ['while entries are open', { status: 'open' }, 'competition_voting_not_open'],
    ['at votingClosesAt', { votingClosesAt: NOW }, 'competition_voting_closed'],
    ['once judged', { status: 'judged' }, 'competition_voting_closed'],
    ['once published', { status: 'published' }, 'competition_voting_closed'],
    ['once cancelled', { status: 'cancelled' }, 'competition_not_found'],
    ['on a prediction', { type: 'prediction', mechanism: 'accuracy' }, 'competition_voting_not_available'],
  ])('is refused %s', async (_label, over, expected) => {
    const db = mockPrisma(over);
    await expect(service(db)[method]('v1', 'c1', 'e1')).rejects.toMatchObject(code(expected));
    expect(db.competitionVote.create).not.toHaveBeenCalled();
    expect(db.competitionVote.delete).not.toHaveBeenCalled();
  });
});

describe('removing a vote', () => {
  it('deletes the row and keeps a retract event', async () => {
    const db = mockPrisma();
    db.competitionVote.findUnique.mockResolvedValue({ id: 'v', entryId: 'e1' });
    db.competitionVote.findFirst.mockResolvedValue(null);
    await expect(service(db).retractVote('v1', 'c1', 'e1')).resolves.toMatchObject({ voted: false, callerVote: null });
    expect(db.competitionVote.delete).toHaveBeenCalledWith({ where: { id: 'v' } });
    expect(db.competitionVoteEvent.create.mock.calls[0][0].data.action).toBe('retract');
  });

  it('is a no-op when the vote is elsewhere', async () => {
    const db = mockPrisma();
    db.competitionVote.findUnique.mockResolvedValue({ id: 'v', entryId: 'other' });
    await service(db).retractVote('v1', 'c1', 'e1');
    expect(db.competitionVote.delete).not.toHaveBeenCalled();
  });
});
