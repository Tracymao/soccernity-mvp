import { PrismaService } from '../../prisma/prisma.service';
import { FeedPostWithViewerState, FeedService } from './feed.service';

// Decision Log #934 (founder decisions 2026-12-15): each author's approved picture on posts and comments, for
// what the viewer may see on that person's profile page. Mocked Prisma with a tiny fake `user` table, so the
// real rule (users/profile-picture-visibility.util.ts) runs end to end. The rule itself, and the proof that the
// profile page and the lists cannot disagree, are in users/profile-picture-visibility.util.spec.ts.

const NOW = new Date('2026-12-15T12:00:00.000Z');
const CLOCK = { now: () => new Date(NOW) };
const VIEWER = 'viewer-1';
const URL_OF = (id: string) => `https://media.example/profile-media/${id}/a.jpg`;

type Person = {
  id: string;
  username: string;
  accountStatus?: string;
  isProfilePublic?: boolean;
  avatarStatus?: string | null;
  avatarKey?: string | null;
  /** viewer follows / viewer blocked this person / this person blocked the viewer */
  followedByViewer?: boolean;
  blockedByViewer?: boolean;
  blockedViewer?: boolean;
};

function person(id: string, over: Partial<Person> = {}): Person {
  return { id, username: `user_${id}`, ...over };
}

function userRow(p: Person) {
  const status = p.avatarStatus === undefined ? 'approved' : p.avatarStatus;
  const key = p.avatarKey === undefined ? `profile-media/${p.id}/a.jpg` : p.avatarKey;
  const one = [{ id: 'x' }];
  return {
    id: p.id,
    accountStatus: p.accountStatus ?? 'active',
    isMinor: false,
    isProfilePublic: p.isProfilePublic ?? true,
    guardian: null,
    avatarUrl: URL_OF(p.id),
    avatarKey: key,
    avatarStatus: status,
    followedBy: p.followedByViewer ? one : [],
    blockedBy: p.blockedByViewer ? one : [],
    blocksMade: p.blockedViewer ? one : [],
  };
}

function postRow(p: Person, n: number) {
  return {
    id: `post-${n}`,
    sequence: n,
    authorId: p.id,
    author: { id: p.id, username: p.username, displayName: `Real ${p.id}`, mediaSensitive: false },
    contentText: `hello ${n}`,
    mediaUrls: [],
    media: [],
    clubPageId: null,
    banterRoomId: null,
    likeCount: 0,
    commentCount: 0,
    viewCount: 0,
    commentPermission: 'everyone',
    createdAt: new Date('2026-12-15T10:00:00.000Z'),
    contestEntry: null,
  };
}

function commentRow(p: Person, n: number) {
  return {
    id: `comment-${n}`,
    sequence: n,
    postId: 'post-1',
    authorId: p.id,
    author: { id: p.id, username: p.username, displayName: `Real ${p.id}` },
    contentText: `nice ${n}`,
    hidden: false,
    removedByModerationAt: null,
    createdAt: new Date('2026-12-15T10:05:00.000Z'),
  };
}

function build(people: Person[]) {
  const byId = new Map(people.map((p) => [p.id, p]));
  const prisma = {
    post: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(null),
      findUnique: jest.fn().mockResolvedValue({ id: 'post-1', authorId: 'someone', commentPermission: 'everyone' }),
    },
    comment: { findMany: jest.fn().mockResolvedValue([]) },
    like: { findMany: jest.fn().mockResolvedValue([]), findUnique: jest.fn().mockResolvedValue(null) },
    savedPost: { findMany: jest.fn().mockResolvedValue([]), findUnique: jest.fn().mockResolvedValue(null) },
    follow: { findMany: jest.fn().mockResolvedValue([]), findUnique: jest.fn().mockResolvedValue(null) },
    followRequest: { findMany: jest.fn().mockResolvedValue([]) },
    postMedia: { findMany: jest.fn().mockResolvedValue([]) },
    // The batched picture read: answers from the fake table, like Prisma would for `id in [...]`.
    user: {
      findMany: jest.fn(async (args: { where: { id: { in: string[] } } }) =>
        args.where.id.in.filter((id) => byId.has(id)).map((id) => userRow(byId.get(id) as Person)),
      ),
    },
  } as unknown as PrismaService;
  return { prisma, service: new FeedService(prisma, CLOCK) };
}

const feedOf = async (service: FeedService) => (await service.getFeed(VIEWER, {})).items;

describe('FeedService: the author picture on posts and comments (Decision Log #934 / #935)', () => {
  describe('posts', () => {
    it('an approved picture of a public-profile author appears as { url } and nothing else', async () => {
      const ada = person('ada');
      const { prisma, service } = build([ada]);
      (prisma.post.findMany as jest.Mock).mockResolvedValue([postRow(ada, 1)]);
      const [post] = await feedOf(service);
      expect(post.author.picture).toEqual({ url: URL_OF('ada') });
      expect(Object.keys(post.author.picture ?? {})).toEqual(['url']);
      // no status, no rejection reason, no signed link, no key anywhere in the payload
      expect(JSON.stringify(post)).not.toMatch(/avatarStatus|rejection|X-Amz|Signature|avatarKey|private-profile/);
    });

    it('a private-profile author shows the approved picture to a stranger and to a follower (Decision Log #935)', async () => {
      const priv = person('priv', { isProfilePublic: false });
      const followed = person('priv2', { isProfilePublic: false, followedByViewer: true });
      const { prisma, service } = build([priv, followed]);
      (prisma.post.findMany as jest.Mock).mockResolvedValue([postRow(priv, 1), postRow(followed, 2)]);
      const [a, b] = await feedOf(service);
      expect(a.author.picture).toEqual({ url: URL_OF('priv') });
      expect(b.author.picture).toEqual({ url: URL_OF('priv2') });
    });

    it('a private-profile author whose picture is pending shows none', async () => {
      const priv = person('priv', { isProfilePublic: false, avatarStatus: 'pending', avatarKey: 'private-profile/priv/a.jpg' });
      const { prisma, service } = build([priv]);
      (prisma.post.findMany as jest.Mock).mockResolvedValue([postRow(priv, 1)]);
      const [a] = await feedOf(service);
      expect(a.author.picture).toBeNull();
    });

    it.each(['pending', 'rejected', 'held', 'set_aside', null])('a %s picture never appears', async (status) => {
      const p = person('p1', { avatarStatus: status, avatarKey: 'private-profile/p1/a.jpg' });
      const { prisma, service } = build([p]);
      (prisma.post.findMany as jest.Mock).mockResolvedValue([postRow(p, 1)]);
      expect((await feedOf(service))[0].author.picture).toBeNull();
    });

    it('a deactivated author, or one who blocked the viewer, shows none', async () => {
      const off = person('off', { accountStatus: 'deactivated' });
      const gone = person('gone', { accountStatus: 'deleted' });
      const blocker = person('blocker', { blockedViewer: true });
      const { prisma, service } = build([off, gone, blocker]);
      (prisma.post.findMany as jest.Mock).mockResolvedValue([postRow(off, 1), postRow(gone, 2), postRow(blocker, 3)]);
      const items = await feedOf(service);
      expect(items.map((p) => p.author.picture)).toEqual([null, null, null]);
    });

    it('the single-post read carries it too', async () => {
      const ada = person('ada');
      const { prisma, service } = build([ada]);
      (prisma.post.findFirst as jest.Mock).mockResolvedValue(postRow(ada, 1));
      const post = (await service.getPostById('post-1', VIEWER)) as FeedPostWithViewerState;
      expect(post.author.picture).toEqual({ url: URL_OF('ada') });
    });

    it('loads the pictures of ALL authors on a page in ONE query, once per distinct author', async () => {
      const people = ['a', 'b', 'c', 'd'].map((id) => person(id));
      const { prisma, service } = build(people);
      // six posts by four authors
      (prisma.post.findMany as jest.Mock).mockResolvedValue(
        [0, 1, 2, 3, 0, 1].map((i, n) => postRow(people[i], n + 1)),
      );
      const items = await feedOf(service);
      expect(items).toHaveLength(6);
      expect(prisma.user.findMany).toHaveBeenCalledTimes(1);
      const args = (prisma.user.findMany as jest.Mock).mock.calls[0][0];
      expect(args.where).toEqual({ id: { in: ['a', 'b', 'c', 'd'] } });
      expect(items.every((p) => p.author.picture !== null)).toBe(true);
    });

    it('issues no picture query for an empty page', async () => {
      const { prisma, service } = build([]);
      expect(await feedOf(service)).toEqual([]);
      expect(prisma.user.findMany).not.toHaveBeenCalled();
    });

    it('the feed endpoint costs exactly one query for the pictures, none per post (5 → 6 for a page of posts)', async () => {
      const people = ['a', 'b', 'c'].map((id) => person(id));
      const { prisma, service } = build(people);
      (prisma.post.findMany as jest.Mock).mockResolvedValue(people.map((p, n) => postRow(p, n + 1)));
      await feedOf(service);
      const calls = (m: unknown) => (m as jest.Mock).mock.calls.length;
      const tables = prisma as unknown as Record<string, Record<string, jest.Mock>>;
      const total = Object.values(tables).reduce(
        (sum, table) => sum + Object.values(table).reduce((s, fn) => s + (jest.isMockFunction(fn) ? calls(fn) : 0), 0),
        0,
      );
      const withoutPictures = total - calls(prisma.user.findMany);
      // posts + likes + saved + follows + the one batched follow-request read (author.followRequested), plus the
      // one batched picture read: still one query for the pictures, none per post
      expect(withoutPictures).toBe(5);
      expect(total).toBe(6);
    });
  });

  describe('comments', () => {
    it('an approved picture appears for a public-profile commenter and for a private-profile one (Decision Log #935)', async () => {
      const ada = person('ada');
      const priv = person('priv', { isProfilePublic: false });
      const { prisma, service } = build([ada, priv]);
      (prisma.comment.findMany as jest.Mock).mockResolvedValue([commentRow(ada, 1), commentRow(priv, 2)]);
      const page = await service.getComments('post-1', {}, VIEWER);
      const [a, b] = page.items as Array<{ author: { picture: unknown } }>;
      expect(a.author.picture).toEqual({ url: URL_OF('ada') });
      expect(b.author.picture).toEqual({ url: URL_OF('priv') });
    });

    it.each(['pending', 'rejected', 'set_aside'])('a %s picture never appears on a comment', async (status) => {
      const p = person('p1', { avatarStatus: status, avatarKey: 'private-profile/p1/a.jpg' });
      const { prisma, service } = build([p]);
      (prisma.comment.findMany as jest.Mock).mockResolvedValue([commentRow(p, 1)]);
      const page = await service.getComments('post-1', {}, VIEWER);
      expect((page.items[0] as { author: { picture: unknown } }).author.picture).toBeNull();
    });

    it('a blocked or deactivated commenter shows none; a removed-comment stub has no author at all', async () => {
      const blocker = person('blocker', { blockedViewer: true });
      const off = person('off', { accountStatus: 'deactivated' });
      const { prisma, service } = build([blocker, off]);
      const removed = { ...commentRow(off, 3), removedByModerationAt: NOW };
      (prisma.comment.findMany as jest.Mock).mockResolvedValue([commentRow(blocker, 1), commentRow(off, 2), removed]);
      const page = await service.getComments('post-1', {}, VIEWER);
      expect((page.items[0] as { author: { picture: unknown } }).author.picture).toBeNull();
      expect((page.items[1] as { author: { picture: unknown } }).author.picture).toBeNull();
      expect(page.items[2]).toEqual({ id: 'comment-3', createdAt: removed.createdAt, removedByModeration: true });
    });

    it('loads all commenters of a page in one query; a signed-out read gets no picture and no query', async () => {
      const people = ['a', 'b', 'c'].map((id) => person(id));
      const { prisma, service } = build(people);
      (prisma.comment.findMany as jest.Mock).mockResolvedValue(
        [0, 1, 2, 0].map((i, n) => commentRow(people[i], n + 1)),
      );
      await service.getComments('post-1', {}, VIEWER);
      expect(prisma.user.findMany).toHaveBeenCalledTimes(1);

      (prisma.user.findMany as jest.Mock).mockClear();
      const anonymous = await service.getComments('post-1', {});
      expect(prisma.user.findMany).not.toHaveBeenCalled();
      expect(anonymous.items.every((c) => (c as { author: { picture: unknown } }).author.picture === null)).toBe(true);
    });
  });
});
