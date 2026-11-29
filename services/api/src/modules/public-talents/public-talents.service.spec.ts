import { PublicTalentsService, WEEKEND_CLIPS_CACHE_MS, oneLineCaption, weekendClipPostWhere } from './public-talents.service';

const NOW = new Date('2026-11-29T12:00:00Z');

function post(id: string, over: { authorId?: string; dob?: string | null; username?: string | null } = {}) {
  return {
    id,
    authorId: over.authorId ?? `author-${id}`,
    contentText: `Goal ${id}\nsecond line`,
    author: {
      username: over.username === undefined ? `user_${id}` : over.username,
      displayName: 'Real Name',
      dateOfBirth: over.dob === undefined ? '2000-01-01' : over.dob,
    },
    media: [{ publicUrl: `https://media.example/${id}.mp4`, durationSeconds: 12 }],
  };
}

function setup(posts: unknown[], reports: unknown[] = [], setAside: unknown[] = []) {
  const prisma = {
    post: { findMany: jest.fn().mockResolvedValue(posts) },
    report: { findMany: jest.fn().mockResolvedValue(reports) },
    suspectedIllegalMedia: { findMany: jest.fn().mockResolvedValue(setAside) },
  };
  const dob = {
    decrypt: (v: string) => {
      if (v === 'broken') throw new Error('bad');
      return new Date(v);
    },
  };
  let now = NOW;
  const clock = { now: () => now };
  const service = new PublicTalentsService(prisma as never, dob as never, clock as never);
  return { service, prisma, advance: (ms: number) => (now = new Date(now.getTime() + ms)) };
}

const ids = async (service: PublicTalentsService) => (await service.weekendClips()).items.map((i) => i.postId);

describe('weekendClipPostWhere (safeguarding filters)', () => {
  const parts = weekendClipPostWhere(NOW).AND as Array<Record<string, any>>;
  const author = parts.find((p) => 'author' in p)!.author.is;

  it('(a) requires an adult by both age flags and a stored date of birth', () => {
    expect(author).toMatchObject({ isMinor: false, isUnder16: false, dateOfBirth: { not: null } });
  });

  it('(b) requires the public profile switched on, with no minor exemption', () => {
    expect(author.isProfilePublic).toBe(true);
    expect(author.OR).toBeUndefined();
  });

  it('(c) requires approved, unheld, unreported, published media and no sensitive flag', () => {
    expect(parts).toEqual(
      expect.arrayContaining([
        { media: { none: { OR: [{ status: { not: 'approved' } }, { hiddenPendingReview: true }] } } },
        { media: { none: { reportCount: { gt: 0 } } } },
        {
          media: {
            some: expect.objectContaining({
              kind: 'video',
              status: 'approved',
              hiddenPendingReview: false,
              publishedAt: { not: null },
              deletedByModerationAt: null,
            }),
          },
        },
      ]),
    );
    expect(author.mediaSensitive).toBe(false);
  });

  it('(d) excludes removed and unrevealed posts, contest entries and anything over 7 days old', () => {
    expect(parts).toContainEqual({ removedByModerationAt: null });
    expect(parts).toContainEqual({ OR: [{ visibleFrom: null }, { visibleFrom: { lte: NOW } }] });
    expect(parts).toContainEqual({ contestEntry: { is: null } });
    expect(parts.find((p) => 'createdAt' in p)!.createdAt).toEqual({ gte: new Date('2026-11-22T12:00:00Z'), lte: NOW });
  });

  it('(e) requires an active, unsuspended author with no hold', () => {
    expect(author).toMatchObject({
      accountStatus: 'active',
      suspendedByReportId: null,
      pendingDeletionAt: null,
      anonymizedAt: null,
      accountHolds: { none: { liftedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: NOW } }] } },
    });
  });
});

describe('PublicTalentsService.weekendClips', () => {
  it('returns only the public fields: no real name, age, date of birth or club', async () => {
    const { service, prisma } = setup([post('a')]);
    expect(await service.weekendClips()).toEqual({
      items: [
        {
          postId: 'a',
          mediaUrl: 'https://media.example/a.mp4',
          poster: null,
          durationSeconds: 12,
          displayName: 'user_a',
          caption: 'Goal a',
        },
      ],
    });
    const select = prisma.post.findMany.mock.calls[0][0].select;
    expect(Object.keys(select.author.select).sort()).toEqual(['dateOfBirth', 'displayName', 'username']);
    expect(select.clubPageId).toBeUndefined();
  });

  it('returns at most 3', async () => {
    const { service } = setup(['a', 'b', 'c', 'd'].map((id) => post(id)));
    expect(await ids(service)).toEqual(['a', 'b', 'c']);
  });

  it('excludes under-18s by date of birth even with a stale adult flag, and unreadable dates', async () => {
    const { service } = setup([
      post('seventeen', { dob: '2008-11-30' }),
      post('nodob', { dob: null }),
      post('broken', { dob: 'broken' }),
      post('nan', { dob: 'not a date' }),
      post('nouser', { username: null }),
      post('eighteen', { dob: '2008-11-29' }),
    ]);
    expect(await ids(service)).toEqual(['eighteen']);
  });

  it('excludes a reported post, a reported author and a set-aside uploader', async () => {
    const { service, prisma } = setup(
      [post('a'), post('b', { authorId: 'u2' }), post('c', { authorId: 'u3' }), post('d')],
      [
        { targetType: 'post', targetId: 'a' },
        { targetType: 'user', targetId: 'u2' },
      ],
      [{ uploaderId: 'u3' }],
    );
    expect(await ids(service)).toEqual(['d']);
    expect(prisma.report.findMany.mock.calls[0][0].where.AND[1]).toEqual({
      OR: [{ status: 'open' }, { appealStatus: 'pending' }, { escalatedToAuthority: true }],
    });
  });

  it('caches for 60 seconds and shares one read between concurrent callers', async () => {
    const { service, prisma, advance } = setup([post('a')]);
    await Promise.all([service.weekendClips(), service.weekendClips()]);
    advance(WEEKEND_CLIPS_CACHE_MS - 1);
    await service.weekendClips();
    expect(prisma.post.findMany).toHaveBeenCalledTimes(1);
    advance(1);
    await service.weekendClips();
    expect(prisma.post.findMany).toHaveBeenCalledTimes(2);
  });

  it('does not cache a failed read', async () => {
    const { service, prisma } = setup([post('a')]);
    prisma.post.findMany.mockRejectedValueOnce(new Error('db down'));
    await expect(service.weekendClips()).rejects.toThrow('db down');
    expect(await ids(service)).toEqual(['a']);
  });
});

describe('oneLineCaption', () => {
  it('takes the first non-empty line and truncates it', () => {
    expect(oneLineCaption('\n  Last-minute   winner \nmore')).toBe('Last-minute winner');
    expect(oneLineCaption('x'.repeat(150))).toHaveLength(100);
    expect(oneLineCaption('')).toBe('');
  });
});
