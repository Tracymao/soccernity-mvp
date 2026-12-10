import { ContestService } from './contest.service';

// CH-Q3 / CH-H54 clean-up B: GET /contest/rounds/:roundId/entries. No page draws a like or comment count, so a
// member's response carries none in ANY phase or round (the mock row below still carries them, to prove they do not
// ride along). The Voting page needs voteCount in voting and in a decided weekly round, and never in the final.
//
// Consumers of this endpoint, all in apps/web: ContestVotingPage (id, name, post text and media, voteCount,
// votedByCaller, qualified, position) and ContestEntriesSection (post id, caption, name). apps/admin does not read it
// (it has its own admin endpoint) and there is no mobile consumer.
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

function setup(status: 'open' | 'voting' | 'judged' | 'live', weekNumber = 1) {
  const prisma = {
    contestRound: {
      findUnique: jest.fn().mockResolvedValue({ id: 'r1', weekNumber, status, forfeited: false, cycle: {} }),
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

  it.each([
    ['open', 1],
    ['voting', 2],
    ['judged', 3],
    ['live', 4],
  ] as const)('sends no like or comment count in a %s round (week %s)', async (status, week) => {
    const res = await setup(status, week).listRoundEntries('r1', 'me', {}, NOW);
    expect(res.items).toHaveLength(1);
    expect(Object.keys(res.items[0].post).sort()).toEqual(['contentText', 'createdAt', 'id', 'mediaUrls']);
    expect(JSON.stringify(res)).not.toMatch(/likeCount|commentCount/);
  });

  it('never asks the database for the counts', async () => {
    const service = setup('voting');
    await service.listRoundEntries('r1', 'me', {}, NOW);
    const prisma = (service as unknown as { prisma: { contestEntry: { findMany: jest.Mock } } }).prisma;
    const select = prisma.contestEntry.findMany.mock.calls[0][0].select;
    expect(select.post.select).not.toHaveProperty('likeCount');
    expect(select.post.select).not.toHaveProperty('commentCount');
  });

  it('keeps the vote count in a decided weekly round, and sends none in the final', async () => {
    expect((await setup('judged', 2).listRoundEntries('r1', 'me', {}, NOW)).items[0].voteCount).toBe(4);
    expect((await setup('live', 4).listRoundEntries('r1', 'me', {}, NOW)).items[0].voteCount).toBeNull();
  });

  it('keeps the vote count the Voting page needs once voting is open', async () => {
    const res = await setup('voting').listRoundEntries('r1', 'me', {}, NOW);
    expect(res.items[0].voteCount).toBe(4);
  });
});
