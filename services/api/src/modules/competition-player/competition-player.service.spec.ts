import { PrismaService } from '../../prisma/prisma.service';
import { CompetitionPlayerService } from './competition-player.service';

// R116: entry limit, status and window refusal, the lock at kickoff, and that every prediction read is
// scoped to the caller. Prisma is mocked; competition-player.e2e-spec.ts runs the same on Postgres.

const NOW = new Date('2027-01-03T12:00:00Z');
const clock = { now: () => NOW };
const ME = 'me';

const competition = (over: Record<string, unknown> = {}) => ({
  id: 'c1',
  name: 'Scores',
  type: 'prediction',
  mechanism: 'accuracy',
  entryBrief: 'b',
  customScoringText: null,
  status: 'open',
  opensAt: new Date('2027-01-01T00:00:00Z'),
  closesAt: new Date('2027-01-08T00:00:00Z'),
  votingClosesAt: null,
  maxEntriesPerUser: 2,
  leaderboardVisible: true,
  publishedAt: null,
  ...over,
});

const PLAYER = { accountStatus: 'active', verificationStatus: 'verified', username: 'me', isMinor: false, guardian: null };

function mockPrisma(row: Record<string, unknown> = competition()) {
  const db = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    $transaction: jest.fn(),
    competition: { findUnique: jest.fn().mockResolvedValue(row), findMany: jest.fn().mockResolvedValue([]) },
    competitionEntry: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue({ id: 'e1', submittedAt: new Date('2027-01-02T00:00:00Z') }),
      create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'e-new', ...data })),
      update: jest.fn(),
      groupBy: jest.fn().mockResolvedValue([]),
    },
    competitionFixture: {
      findUnique: jest.fn().mockResolvedValue({
        id: 'f1',
        voidedAt: null,
        match: { status: 'scheduled', kickoffTime: new Date('2027-01-04T15:00:00Z') },
      }),
    },
    competitionPrediction: { findUnique: jest.fn().mockResolvedValue(null), upsert: jest.fn() },
    competitionVote: { findFirst: jest.fn().mockResolvedValue(null) },
    user: { findUnique: jest.fn().mockResolvedValue(PLAYER) },
    post: { findUnique: jest.fn() },
  };
  db.$transaction.mockImplementation((work: (tx: typeof db) => unknown) => work(db));
  return db;
}

const service = (db: ReturnType<typeof mockPrisma>) =>
  new CompetitionPlayerService(db as unknown as PrismaService, clock);

const code = (c: string) => ({ response: expect.objectContaining({ code: c }) });

describe('createEntry', () => {
  it('creates a prediction entry in the lowest free slot', async () => {
    const db = mockPrisma();
    db.competitionEntry.findMany.mockResolvedValue([{ sequence: 2 }]);
    const out = await service(db).createEntry(ME, 'c1');
    expect(out).toMatchObject({ entryId: 'e-new', sequence: 1, postId: null, submittedAt: NOW });
    expect(db.competitionEntry.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { competitionId: 'c1', userId: ME } }),
    );
  });

  it('refuses at the limit; a removed entry still holds its slot (every held sequence is counted)', async () => {
    const db = mockPrisma();
    db.competitionEntry.findMany.mockResolvedValue([{ sequence: 1 }, { sequence: 2 }]);
    await expect(service(db).createEntry(ME, 'c1')).rejects.toMatchObject(code('competition_entry_limit_reached'));
    expect(db.competitionEntry.create).not.toHaveBeenCalled();
    // The slot query does not filter removed entries out.
    expect(db.competitionEntry.findMany.mock.calls[0][0].where).not.toHaveProperty('post');
  });

  it.each([
    ['closed status inside the dates', { status: 'closed' }, 'competition_entries_closed'],
    ['scored', { status: 'scored' }, 'competition_entries_closed'],
    ['published', { status: 'published' }, 'competition_entries_closed'],
    ['open but past closesAt', { closesAt: NOW }, 'competition_entries_closed'],
    ['open but before opensAt', { opensAt: new Date('2027-01-04T00:00:00Z') }, 'competition_not_open_yet'],
    ['draft', { status: 'draft' }, 'competition_not_found'],
    ['cancelled', { status: 'cancelled' }, 'competition_not_found'],
  ])('refuses: %s', async (_label, over, expected) => {
    const db = mockPrisma(competition(over));
    await expect(service(db).createEntry(ME, 'c1')).rejects.toMatchObject(code(expected));
    expect(db.competitionEntry.create).not.toHaveBeenCalled();
  });

  it('refuses an account that is not eligible, with the reason', async () => {
    const db = mockPrisma();
    db.user.findUnique.mockResolvedValue({ ...PLAYER, accountStatus: 'suspended' });
    await expect(service(db).createEntry(ME, 'c1')).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'competition_not_eligible', notEligibleBecause: 'account_restricted' }),
    });
  });

  it('takes no post for a prediction and needs one for commentary', async () => {
    await expect(service(mockPrisma()).createEntry(ME, 'c1', 'p1')).rejects.toMatchObject(code('competition_post_not_allowed'));
    const commentary = mockPrisma(competition({ type: 'commentary', mechanism: 'community_vote' }));
    await expect(service(commentary).createEntry(ME, 'c1')).rejects.toMatchObject(code('competition_post_required'));
  });

  const ownPost = { authorId: ME, removedByModerationAt: null, contestEntry: null, competitionEntry: null, media: [] };

  it.each([
    ['a missing post', null, 'competition_post_not_found'],
    ['a removed post', { ...ownPost, removedByModerationAt: NOW }, 'competition_post_not_found'],
    ["someone else's post", { ...ownPost, authorId: 'them' }, 'competition_post_not_yours'],
    ['a post already entered', { ...ownPost, competitionEntry: { id: 'x' } }, 'competition_post_already_entered'],
    ['a Contest entry', { ...ownPost, contestEntry: { id: 'x' } }, 'competition_post_not_eligible'],
    ['a rejected file', { ...ownPost, media: [{ status: 'rejected' }] }, 'competition_post_not_eligible'],
  ])('refuses %s', async (_label, post, expected) => {
    const db = mockPrisma(competition({ type: 'commentary', mechanism: 'community_vote' }));
    db.post.findUnique.mockResolvedValue(post);
    await expect(service(db).createEntry(ME, 'c1', 'p1')).rejects.toMatchObject(code(expected));
  });

  it('accepts a post whose file is still being checked', async () => {
    const db = mockPrisma(competition({ type: 'commentary', mechanism: 'community_vote' }));
    db.post.findUnique.mockResolvedValue({ ...ownPost, media: [{ status: 'pending' }] });
    await expect(service(db).createEntry(ME, 'c1', 'p1')).resolves.toMatchObject({ postId: 'p1' });
  });
});

describe('setPrediction', () => {
  const goals = { homeGoals: 2, awayGoals: 1 };
  const set = (db: ReturnType<typeof mockPrisma>) => service(db).setPrediction(ME, 'c1', 'e1', 'm1', goals);

  it('stores it and moves the entry time to this change', async () => {
    const db = mockPrisma();
    await expect(set(db)).resolves.toMatchObject({ homeGoals: 2, awayGoals: 1, submittedAt: NOW });
    expect(db.competitionPrediction.upsert).toHaveBeenCalled();
    expect(db.competitionEntry.update).toHaveBeenCalledWith({ where: { id: 'e1' }, data: { submittedAt: NOW } });
  });

  it('moves nothing when the same score is sent again', async () => {
    const db = mockPrisma();
    db.competitionPrediction.findUnique.mockResolvedValue({ predictedHomeGoals: 2, predictedAwayGoals: 1 });
    await expect(set(db)).resolves.toMatchObject({ submittedAt: new Date('2027-01-02T00:00:00Z') });
    expect(db.competitionPrediction.upsert).not.toHaveBeenCalled();
    expect(db.competitionEntry.update).not.toHaveBeenCalled();
  });

  it('works after entries have closed, while kickoff is ahead', async () => {
    await expect(set(mockPrisma(competition({ status: 'closed' })))).resolves.toMatchObject({ homeGoals: 2 });
  });

  const fixture = (over: Record<string, unknown>) => ({
    id: 'f1',
    voidedAt: null,
    match: { status: 'scheduled', kickoffTime: new Date('2027-01-04T15:00:00Z') },
    ...over,
  });

  it.each([
    ['at kickoff', { match: { status: 'scheduled', kickoffTime: NOW } }, 'competition_prediction_locked'],
    ['a live match', { match: { status: 'live', kickoffTime: new Date('2027-01-04T15:00:00Z') } }, 'competition_prediction_locked'],
    [
      'a postponed match with a future kickoff',
      { match: { status: 'postponed', kickoffTime: new Date('2027-02-01T15:00:00Z') } },
      'competition_prediction_locked',
    ],
    ['a cancelled match', { match: { status: 'cancelled', kickoffTime: new Date('2027-02-01T15:00:00Z') } }, 'competition_prediction_locked'],
    ['a voided fixture', { voidedAt: NOW }, 'competition_fixture_voided'],
  ])('refuses %s', async (_label, over, expected) => {
    const db = mockPrisma();
    db.competitionFixture.findUnique.mockResolvedValue(fixture(over));
    await expect(set(db)).rejects.toMatchObject(code(expected));
    expect(db.competitionPrediction.upsert).not.toHaveBeenCalled();
  });

  it.each(['scored', 'published'])('refuses once the competition is %s', async (status) => {
    await expect(set(mockPrisma(competition({ status })))).rejects.toMatchObject(code('competition_predictions_closed'));
  });

  it.each(['draft', 'cancelled'])('a %s competition is not found', async (status) => {
    await expect(set(mockPrisma(competition({ status })))).rejects.toMatchObject(code('competition_not_found'));
  });

  it("someone else's entry is not found (the lookup is scoped to the caller)", async () => {
    const db = mockPrisma();
    db.competitionEntry.findFirst.mockResolvedValue(null);
    await expect(set(db)).rejects.toMatchObject(code('competition_entry_not_found'));
    expect(db.competitionEntry.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'e1', competitionId: 'c1', userId: ME } }),
    );
  });

  it('refuses a match that is not attached, and a commentary competition', async () => {
    const db = mockPrisma();
    db.competitionFixture.findUnique.mockResolvedValue(null);
    await expect(set(db)).rejects.toMatchObject(code('competition_fixture_not_found'));
    await expect(set(mockPrisma(competition({ type: 'commentary' })))).rejects.toMatchObject(
      code('competition_not_a_prediction'),
    );
  });
});

describe('reads', () => {
  const withInclude = (over: Record<string, unknown> = {}) => ({
    ...competition(over),
    _count: { entries: 5 },
    fixtures: [],
  });

  it('detail reads only the caller entries and predictions, and hides score and rank until published', async () => {
    const db = mockPrisma(withInclude({ status: 'scored' }));
    db.competitionEntry.findMany.mockResolvedValue([
      { id: 'e1', sequence: 1, postId: null, submittedAt: NOW, score: 9, rank: 1, post: null, predictions: [] },
    ]);
    const out = await service(db).detail(ME, 'c1');
    expect(db.competitionEntry.findMany).toHaveBeenCalledTimes(1);
    expect(db.competitionEntry.findMany.mock.calls[0][0].where).toEqual({ competitionId: 'c1', userId: ME });
    expect(out.myEntries[0]).toMatchObject({ score: null, rank: null });
  });

  it.each([
    ['open', {}, 0, true, null],
    ['limit reached', {}, 2, false, 'limit_reached'],
    ['closed', { status: 'closed' }, 0, false, 'closed'],
    ['not open yet', { opensAt: new Date('2027-01-04T00:00:00Z') }, 0, false, 'not_open_yet'],
  ])('canEnter: %s', async (_label, over, held, canEnter, reason) => {
    const db = mockPrisma(withInclude(over));
    db.competitionEntry.findMany.mockResolvedValue(
      Array.from({ length: held as number }, (_v, i) => ({
        id: `e${i}`,
        sequence: i + 1,
        post: null,
        predictions: [],
      })),
    );
    await expect(service(db).detail(ME, 'c1')).resolves.toMatchObject({ canEnter, cannotEnterReason: reason });
  });

  it('canEnter: not eligible comes first', async () => {
    const db = mockPrisma(withInclude({ status: 'closed' }));
    db.user.findUnique.mockResolvedValue({ ...PLAYER, username: null });
    await expect(service(db).detail(ME, 'c1')).resolves.toMatchObject({
      canEnter: false,
      cannotEnterReason: 'not_eligible',
      notEligibleBecause: 'profile_incomplete',
    });
  });

  it.each(['draft', 'cancelled'])('a %s competition is not found, and has no entry list', async (status) => {
    const db = mockPrisma(withInclude({ status, type: 'commentary' }));
    await expect(service(db).detail(ME, 'c1')).rejects.toMatchObject(code('competition_not_found'));
    await expect(service(db).listEntries(ME, 'c1', {})).rejects.toMatchObject(code('competition_not_found'));
  });

  it('never lists the entries of a prediction competition', async () => {
    const db = mockPrisma();
    await expect(service(db).listEntries(ME, 'c1', {})).rejects.toMatchObject(code('competition_entries_not_available'));
    expect(db.competitionEntry.findMany).not.toHaveBeenCalled();
  });

  it('lists commentary entries oldest first, with no vote count and no rank before publication', async () => {
    const db = mockPrisma(
      competition({ type: 'commentary', mechanism: 'community_vote', status: 'closed', votingClosesAt: new Date('2027-01-09') }),
    );
    db.competitionEntry.findMany.mockResolvedValue([
      { id: 'e1', userId: 'them', submittedAt: NOW, rank: 1, user: { username: 'them', displayName: 'T' }, post: { id: 'p1' } },
    ]);
    db.competitionVote.findFirst.mockResolvedValue({ entryId: 'e1' });
    const out = await service(db).listEntries(ME, 'c1', {});
    expect(db.competitionEntry.findMany.mock.calls[0][0].orderBy).toEqual([{ submittedAt: 'asc' }, { id: 'asc' }]);
    expect(out).toMatchObject({ votingOpen: true, callerVote: 'e1' });
    expect(out.items[0]).toMatchObject({ votedByCaller: true, rank: null });
    expect(JSON.stringify(out)).not.toMatch(/voteCount|_count/);
  });

  it('shows only the caller rank when the published leaderboard is private', async () => {
    const db = mockPrisma(competition({ type: 'commentary', status: 'published', leaderboardVisible: false }));
    const row = (userId: string, rank: number) => ({ id: userId, userId, submittedAt: NOW, rank, user: {}, post: { mediaUrls: [], media: [] } });
    db.competitionEntry.findMany.mockResolvedValue([row('them', 1), row(ME, 2)]);
    const out = await service(db).listEntries(ME, 'c1', {});
    expect(out.items.map((i) => i.rank)).toEqual([null, 2]);
  });

  it('asks for the four sections, or the one named, and a cursor needs its section', async () => {
    const db = mockPrisma();
    expect(Object.keys(await service(db).list(ME, {}))).toEqual(['open', 'voting', 'closed', 'past']);
    expect(Object.keys(await service(db).list(ME, { section: 'past' }))).toEqual(['past']);
    await expect(service(db).list(ME, { cursor: 'x' })).rejects.toMatchObject(code('competition_cursor_needs_section'));
    expect(db.competition.findMany.mock.calls[0][0].where).toEqual({ AND: [{ status: 'open' }] });
    expect(db.competition.findMany.mock.calls[3][0].where).toEqual({ AND: [{ status: 'published' }] });
  });
});
