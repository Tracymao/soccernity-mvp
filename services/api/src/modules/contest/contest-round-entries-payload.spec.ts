import { ContestService } from './contest.service';

// CH-Q3: GET /contest/rounds/:roundId/entries. While a weekly round is in Phase 1 the "Entries so far" list
// shows no counts, so a member's response carries none. From Phase 2 on the Voting page needs voteCount.
const NOW = new Date('2027-01-02T12:00:00Z');

function row() {
  return {
    id: 'e1',
    roundId: 'r1',
    userId: 'them',
    submittedAt: new Date('2027-01-02T10:00:00Z'),
    qualified: true,
    phase1Rank: 1,
    pinnedUntil: null,
    pinRemovedAt: null,
    round: { weekNumber: 1 },
    user: { id: 'them', username: 'testplayer', displayName: 'Test Player' },
    post: {
      id: 'p1',
      contentText: 'clip',
      mediaUrls: ['https://x.test/clip.mp4'],
      createdAt: new Date('2027-01-02T09:00:00Z'),
      likeCount: 7,
      commentCount: 3,
    },
    winner: null,
  };
}

function setup(status: 'open' | 'voting') {
  const prisma = {
    contestRound: {
      findUnique: jest.fn().mockResolvedValue({ id: 'r1', weekNumber: 1, status, forfeited: false, cycle: {} }),
    },
    contestEntry: { findMany: jest.fn().mockResolvedValue([row()]) },
    contestVote: {
      groupBy: jest.fn().mockResolvedValue([{ entryId: 'e1', _count: { _all: 4 } }]),
      findFirst: jest.fn().mockResolvedValue(null),
    },
  };
  const readModel = { build: jest.fn().mockResolvedValue({ rounds: [{ id: 'r1' }], calendarState: null }) };
  const service = Object.create(ContestService.prototype) as ContestService;
  Object.assign(service as unknown as Record<string, unknown>, { prisma, readModel });
  return service;
}

describe('listRoundEntries payload', () => {
  it('sends a member no like, comment or vote count while the round is in Phase 1', async () => {
    const res = await setup('open').listRoundEntries('r1', 'me', {}, NOW);
    expect(res.items).toHaveLength(1);
    expect(res.items[0].post).not.toHaveProperty('likeCount');
    expect(res.items[0].post).not.toHaveProperty('commentCount');
    expect(res.items[0].voteCount).toBeNull();
    expect(res.items[0].post).toMatchObject({ id: 'p1', contentText: 'clip' });
  });

  it('keeps the vote count the Voting page needs once voting is open', async () => {
    const res = await setup('voting').listRoundEntries('r1', 'me', {}, NOW);
    expect(res.items[0].voteCount).toBe(4);
  });
});
