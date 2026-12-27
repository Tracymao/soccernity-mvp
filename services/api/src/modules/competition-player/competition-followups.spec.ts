import { PrismaService } from '../../prisma/prisma.service';
import { visibleAuthorWhere } from '../users/visible-author';
import { fixtureLocked } from './competition-player.rules';
import { CompetitionPlayerService } from './competition-player.service';

// R120: the list's new fields and "closed" section, own posts, the entry list's media fields and the pick
// lock's refresh. Prisma is mocked; competition-followups.e2e-spec.ts runs these on Postgres.

const NOW = new Date('2027-01-03T12:00:00Z');
const clock = { now: () => NOW };
const hours = (h: number) => new Date(NOW.getTime() + h * 3_600_000);

const competition = (over: Record<string, unknown> = {}) => ({
  id: 'c1',
  name: 'Scores',
  type: 'commentary',
  mechanism: 'community_vote',
  entryBrief: 'Say what you saw',
  status: 'published',
  opensAt: hours(-72),
  closesAt: hours(-48),
  votingClosesAt: hours(-1),
  maxEntriesPerUser: 3,
  leaderboardVisible: true,
  _count: { entries: 4 },
  ...over,
});

// Every key a list item had before R120.
const OLD_SUMMARY_KEYS = ['id', 'name', 'type', 'status', 'opensAt', 'closesAt', 'votingClosesAt', 'entryCount', 'myEntryCount'];

function listDb(rows: unknown[], ranked: unknown[] = []) {
  return {
    competition: { findMany: jest.fn().mockResolvedValue(rows), findUnique: jest.fn() },
    competitionEntry: { findMany: jest.fn().mockResolvedValue(ranked), groupBy: jest.fn().mockResolvedValue([]) },
  };
}

const make = (db: unknown, ...rest: unknown[]) =>
  new CompetitionPlayerService(db as PrismaService, clock, ...(rest as []));

describe('GET /competitions', () => {
  const winner = (rank: number, user: Record<string, unknown>) => ({ competitionId: 'c1', rank, user });

  it('adds entryBrief, maxEntriesPerUser and topThree, keeping every old field as it was', async () => {
    const db = listDb([competition()], [winner(1, { username: 'ann', displayName: 'Ann' }), winner(2, { username: 'ben' })]);
    const out = await make(db).list('me', { section: 'past' });
    const item = out.past.items[0];
    expect(Object.keys(item)).toEqual([...OLD_SUMMARY_KEYS, 'entryBrief', 'maxEntriesPerUser', 'topThree']);
    expect(item).toMatchObject({
      id: 'c1',
      name: 'Scores',
      type: 'commentary',
      status: 'published',
      opensAt: hours(-72),
      closesAt: hours(-48),
      votingClosesAt: hours(-1),
      entryCount: 4,
      myEntryCount: 0,
      entryBrief: 'Say what you saw',
      maxEntriesPerUser: 3,
    });
    expect(item.topThree.map((t: { rank: number; medal: string | null }) => [t.rank, t.medal])).toEqual([
      [1, 'gold'],
      [2, 'silver'],
    ]);
    expect(item.topThree.every((t: { publicName: string }) => t.publicName.length > 0)).toBe(true);
    expect(db.competitionEntry.findMany.mock.calls[0][0].where).toMatchObject({
      competitionId: { in: ['c1'] },
      rank: { not: null, lte: 3 },
      user: { is: visibleAuthorWhere() },
    });
  });

  it.each([
    ['a private leaderboard', { leaderboardVisible: false }],
    ['nothing published', { status: 'judged' }],
  ])('gives an empty topThree, and reads no places, for %s', async (_label, over) => {
    const db = listDb([competition(over)]);
    const out = await make(db).list('me', { section: 'past' });
    expect(out.past.items[0].topThree).toEqual([]);
    expect(db.competitionEntry.findMany).not.toHaveBeenCalled();
  });

  it('the closed section is Scored, Judged, or Closed with no voting still to come', async () => {
    const db = listDb([]);
    await make(db).list('me', { section: 'closed' });
    const { where, orderBy } = db.competition.findMany.mock.calls[0][0];
    expect(where.AND[0]).toEqual({
      OR: [
        { status: { in: ['scored', 'judged'] } },
        {
          status: 'closed',
          OR: [
            { type: { not: 'commentary' } },
            { mechanism: { not: 'community_vote' } },
            { votingClosesAt: null },
            { votingClosesAt: { lte: NOW } },
          ],
        },
      ],
    });
    expect(orderBy).toEqual([{ closesAt: 'desc' }, { id: 'desc' }]);
  });
});

const storage = { createDownloadUrl: jest.fn(async (key: string) => `https://signed.test/${key}`) };
const pendingRow = { id: 'm1', status: 'pending', hiddenPendingReview: false, publishedAt: null, publicKey: null, privateKey: 'k1' };
const file = { id: 'm1', kind: 'video', publicUrl: 'https://cdn.test/a', status: 'pending', hiddenPendingReview: false };

describe('GET /competitions/my-posts', () => {
  const post = (id: string, media: unknown[] = [], over: Record<string, unknown> = {}) => ({
    id,
    contentText: id,
    createdAt: NOW,
    mediaUrls: media.map(() => 'https://cdn.test/a'),
    author: { mediaSensitive: true },
    media,
    competitionEntry: null,
    ...over,
  });

  it('lists the caller’s own posts with media state, a signed link and the competition flag', async () => {
    const db = {
      post: {
        findMany: jest.fn().mockResolvedValue([
          post('text'),
          post('checking', [file]),
          post('rejected', [{ ...file, id: 'm2', status: 'rejected' }]),
          post('entered', [{ ...file, id: 'm3', status: 'approved' }], { competitionEntry: { id: 'x' } }),
        ]),
      },
      postMedia: { findMany: jest.fn().mockResolvedValue([pendingRow]) },
    };
    const out = await make(db, undefined, storage).listOwnPosts('me', {});

    expect(out.items.map((i) => [i.postId, i.mediaState, i.inCompetition, i.mediaSensitive])).toEqual([
      ['text', 'ready', false, false],
      ['checking', 'checking', false, true],
      ['rejected', 'rejected', false, true],
      ['entered', 'ready', true, true],
    ]);
    expect(out.items[1].media).toEqual([{ id: 'm1', kind: 'video', viewUrl: 'https://signed.test/k1' }]);
    expect(out.items[1].mediaKinds).toEqual(['video']);
    expect(out.nextCursor).toBeNull();
    // The author, no removed post, no Contest entry; and only the caller's own uploads are ever signed.
    expect(db.post.findMany.mock.calls[0][0].where).toEqual({
      AND: [{ authorId: 'me', removedByModerationAt: null, contestEntry: { is: null } }],
    });
    expect(db.postMedia.findMany.mock.calls[0][0].where).toMatchObject({ uploaderId: 'me' });
  });

  it('pages with a cursor', async () => {
    const id = '11111111-1111-4111-8111-111111111111';
    const db = { post: { findMany: jest.fn().mockResolvedValue([post(id), post('b')]) }, postMedia: { findMany: jest.fn() } };
    const first = await make(db).listOwnPosts('me', { limit: 1 });
    expect(first.items).toHaveLength(1);
    await make(db).listOwnPosts('me', { limit: 1, cursor: first.nextCursor as string });
    expect(db.post.findMany.mock.calls[1][0].where.AND).toHaveLength(2);
    expect(db.post.findMany.mock.calls[1][0].take).toBe(2);
  });
});

describe('GET /competitions/:id/entries media fields', () => {
  const row = (userId: string, mediaId: string, sensitive: boolean) => ({
    id: `e-${userId}`,
    userId,
    submittedAt: NOW,
    rank: null,
    user: { username: userId, mediaSensitive: sensitive },
    post: {
      id: `p-${userId}`,
      contentText: 't',
      mediaUrls: ['https://cdn.test/a'],
      createdAt: NOW,
      likeCount: 1,
      commentCount: 2,
      media: [{ id: mediaId, kind: 'video', publicUrl: 'https://cdn.test/a' }],
    },
  });

  it('adds mediaKinds, media and mediaSensitive; signs only the caller’s own; keeps the old fields', async () => {
    const db = {
      competition: { findUnique: jest.fn().mockResolvedValue(competition({ status: 'closed' })) },
      competitionEntry: { findMany: jest.fn().mockResolvedValue([row('me', 'm1', false), row('them', 'm9', true)]) },
      competitionVote: { findFirst: jest.fn().mockResolvedValue(null) },
      postMedia: { findMany: jest.fn().mockResolvedValue([pendingRow]) },
    };
    const out = await make(db, undefined, storage).listEntries('me', 'c1', {});
    const [mine, theirs] = out.items;

    expect(mine.media).toEqual([{ id: 'm1', kind: 'video', viewUrl: 'https://signed.test/k1' }]);
    expect(theirs.media).toEqual([{ id: 'm9', kind: 'video' }]);
    expect([mine.mediaKinds, mine.mediaSensitive, theirs.mediaSensitive]).toEqual([['video'], false, true]);
    expect(db.postMedia.findMany.mock.calls[0][0].where).toMatchObject({ id: { in: ['m1'] }, uploaderId: 'me' });

    expect(Object.keys(mine)).toEqual([
      'entryId',
      'entrant',
      'post',
      'media',
      'mediaKinds',
      'mediaSensitive',
      'submittedAt',
      'votedByCaller',
      'rank',
    ]);
    expect(mine.post).toEqual({
      id: 'p-me',
      contentText: 't',
      mediaUrls: ['https://cdn.test/a'],
      createdAt: NOW,
      likeCount: 1,
      commentCount: 2,
    });
    expect(mine.entrant).toMatchObject({ userId: 'me' });
    expect(JSON.stringify(out)).not.toMatch(/voteCount|publicUrl/);
  });
});

describe('the pick lock refresh', () => {
  function setup(match: { status: string; kickoffTime: Date }, over: Record<string, unknown> = {}) {
    const stored = { ...match };
    const db = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      $transaction: jest.fn(),
      competition: { findUnique: jest.fn().mockResolvedValue({ type: 'prediction', status: 'open' }) },
      competitionEntry: { findFirst: jest.fn().mockResolvedValue({ id: 'e1', submittedAt: hours(-1) }), update: jest.fn() },
      competitionFixture: {
        findUnique: jest.fn(async () => ({
          id: 'f1',
          voidedAt: null,
          competition: { type: 'prediction', status: 'open' },
          match: { ...stored },
          ...over,
        })),
      },
      competitionPrediction: { findUnique: jest.fn().mockResolvedValue(null), upsert: jest.fn() },
      user: {
        findUnique: jest.fn().mockResolvedValue({
          accountStatus: 'active',
          verificationStatus: 'verified',
          username: 'me',
          isMinor: false,
          guardian: null,
        }),
      },
    };
    db.$transaction.mockImplementation((work: (tx: typeof db) => unknown) => work(db));
    const refresh = jest.fn().mockResolvedValue('refreshed');
    const predict = () => make(db, { refresh }).setPrediction('me', 'c1', 'e1', 'm1', { homeGoals: 1, awayGoals: 0 });
    return { db, stored, refresh, predict };
  }

  const scheduled = (h: number) => ({ status: 'scheduled', kickoffTime: hours(h) });

  it('re-reads a match within 3 hours before the transaction, and refuses if it was brought forward', async () => {
    const t = setup(scheduled(2));
    t.refresh.mockImplementation(async () => {
      expect(t.db.$transaction).not.toHaveBeenCalled();
      t.stored.kickoffTime = hours(-0.5);
      return 'refreshed';
    });
    await expect(t.predict()).rejects.toMatchObject({ response: expect.objectContaining({ code: 'competition_prediction_locked' }) });
    expect(t.refresh).toHaveBeenCalledWith('m1', 'submit');
  });

  it.each(['failed', 'recent', 'budget'])('falls back to the stored row when the refresh answers %s', async (outcome) => {
    const t = setup(scheduled(1));
    t.refresh.mockResolvedValue(outcome);
    await expect(t.predict()).resolves.toMatchObject({ homeGoals: 1 });
  });

  it.each([
    ['more than 3 hours off', scheduled(4), {}],
    ['already past kickoff', scheduled(-1), {}],
    ['already live', { status: 'live', kickoffTime: hours(1) }, {}],
    ['voided', scheduled(1), { voidedAt: NOW }],
  ])('spends no call for a match %s', async (_label, match, over) => {
    const t = setup(match, over);
    await t.predict().catch(() => undefined);
    expect(t.refresh).not.toHaveBeenCalled();
  });

  it('a postponed match back to scheduled with a new date keeps its pick and takes the new kickoff', async () => {
    // Not voided: the stored row simply carries the new date.
    const t = setup(scheduled(48));
    t.db.competitionPrediction.findUnique.mockResolvedValue({ predictedHomeGoals: 1, predictedAwayGoals: 0 });
    await expect(t.predict()).resolves.toMatchObject({ submittedAt: hours(-1) });
    expect(t.db.competitionPrediction.upsert).not.toHaveBeenCalled();
    expect(fixtureLocked(scheduled(48), NOW)).toBe(false);
    expect(fixtureLocked(scheduled(48), hours(48))).toBe(true);
  });
});
