import { NotFoundException } from '@nestjs/common';
import { visiblePostAuthorWhere } from '../users/visible-author';
import { Clock } from '../../clock/clock';
import { PrismaService } from '../../prisma/prisma.service';
import { notBlockedWith } from '../block/block.util';
import { profileVisibleTo } from '../users/profile-visibility.util';
import { decodeFeedSequenceCursor } from './cursor.util';
import { FeedService, visibleToViewer } from './feed.service';

// CH-H33: GET /users/:id/posts and /media. Prisma is mocked, so these pin WHICH shared predicates the
// query carries (each is proved on its own elsewhere) and the 404 / pagination behaviour.

const NOW = new Date('2026-12-02T09:00:00.000Z');
const clock: Clock = { now: () => NOW };
const OWNER = 'owner-1';
const VIEWER = 'viewer-1';
const ADULT = { accountStatus: 'active', isMinor: false, guardian: null };

function row(n: number, authorId = OWNER) {
  return {
    id: `post-${n}`,
    sequence: n,
    authorId,
    author: { id: authorId, username: 'invented_player', displayName: 'Invented Player', mediaSensitive: false },
    contentText: `post ${n}`,
    mediaUrls: [],
    media: [],
    contestEntry: null,
    createdAt: new Date(Date.UTC(2026, 10, n)),
  };
}

function build(options: { user?: unknown; blocks?: unknown[]; rows?: unknown[] } = {}) {
  const prisma = {
    user: {
      findUnique: jest.fn().mockResolvedValue(options.user === undefined ? ADULT : options.user),
      findMany: jest.fn().mockResolvedValue([]),
    },
    block: { findMany: jest.fn().mockResolvedValue(options.blocks ?? []) },
    post: { findMany: jest.fn().mockResolvedValue(options.rows ?? []) },
    like: { findMany: jest.fn().mockResolvedValue([]) },
    savedPost: { findMany: jest.fn().mockResolvedValue([]) },
    follow: { findMany: jest.fn().mockResolvedValue([]) },
    followRequest: { findMany: jest.fn().mockResolvedValue([]) },
  };
  return { prisma, service: new FeedService(prisma as unknown as PrismaService, clock) };
}

// The where the pipeline builds: AND [scope, not blocked, visibleToViewer].
function scopeOf(prisma: ReturnType<typeof build>['prisma'], viewerId: string) {
  const [scope, notBlocked, visible] = prisma.post.findMany.mock.calls[0][0].where.AND;
  expect(notBlocked).toEqual({ author: { is: notBlockedWith(viewerId) } });
  // Removed posts, unapproved media and hidden final entries are all inside this shared filter.
  expect(visible).toEqual(visibleToViewer(viewerId, NOW));
  expect(visible.AND).toContainEqual({ removedByModerationAt: null });
  return scope.AND;
}

describe('FeedService.getUserPosts', () => {
  it.each([
    ['their own profile', OWNER],
    ["another person's profile", VIEWER],
  ])('lists one author newest first through the feed predicates (%s)', async (_label, viewer) => {
    const { prisma, service } = build({ rows: [row(2), row(1)] });
    const page = await service.getUserPosts(OWNER, viewer, {});
    const scope = scopeOf(prisma, viewer);
    expect(scope).toContainEqual({ authorId: OWNER });
    expect(scope).toContainEqual(visiblePostAuthorWhere());
    expect(prisma.post.findMany.mock.calls[0][0].orderBy).toEqual([{ createdAt: 'desc' }, { sequence: 'desc' }]);
    expect(page.items.map((p) => p.id)).toEqual(['post-2', 'post-1']);
    expect(page.items[0]).toMatchObject({ isLiked: false, isSaved: false, author: { isFollowing: false } });
    expect(page.items[0]).not.toHaveProperty('sequence');
    expect(page.nextCursor).toBeNull();
  });

  // A private profile: stranger gets nothing, follower and owner everything, a minor is always visible.
  // All four are the one shared filter, ANDed in so Banter Room / contest posts do not slip through.
  it('requires the PROFILE to be visible to the viewer (private / follower / owner / minor)', async () => {
    const { prisma, service } = build();
    await service.getUserPosts(OWNER, VIEWER, {});
    expect(scopeOf(prisma, VIEWER)).toContainEqual({ author: { is: profileVisibleTo(VIEWER) } });
    expect(profileVisibleTo(VIEWER).OR).toEqual([
      { isProfilePublic: true },
      { isMinor: true },
      { id: VIEWER },
      { followedBy: { some: { followerId: VIEWER } } },
    ]);
  });

  it('serves a minor with confirmed consent', async () => {
    const { service } = build({
      user: { accountStatus: 'active', isMinor: true, guardian: { consentStatus: 'confirmed' } },
      rows: [row(1)],
    });
    expect((await service.getUserPosts(OWNER, VIEWER, {})).items).toHaveLength(1);
  });

  it.each([
    ['a missing user', { user: null }],
    ['a deactivated account', { user: { ...ADULT, accountStatus: 'deactivated' } }],
    ['a restricted-pending minor', { user: { accountStatus: 'active', isMinor: true, guardian: { consentStatus: 'pending' } } }],
    ['a viewer the owner blocked', { blocks: [{ blockerId: OWNER, blockedId: VIEWER }] }],
  ])('answers %s with the plain 404 and reads no posts', async (_label, options) => {
    const { prisma, service } = build(options);
    const error = await service.getUserPosts(OWNER, VIEWER, {}).catch((e) => e);
    expect(error).toBeInstanceOf(NotFoundException);
    expect(error.message).toBe('User not found');
    expect(prisma.post.findMany).not.toHaveBeenCalled();
  });

  it('gives the viewer who did the blocking an empty page through the block filter, not a 404', async () => {
    const { prisma, service } = build({ blocks: [{ blockerId: VIEWER, blockedId: OWNER }] });
    await expect(service.getUserPosts(OWNER, VIEWER, {})).resolves.toEqual({ items: [], nextCursor: null });
    scopeOf(prisma, VIEWER);
  });

  it('mediaOnly adds the approved image-or-video filter; the posts list does not', async () => {
    const media = {
      media: { some: { status: 'approved', hiddenPendingReview: false, kind: { in: ['image', 'video'] } } },
    };
    const withMedia = build();
    await withMedia.service.getUserPosts(OWNER, OWNER, {}, { mediaOnly: true });
    expect(scopeOf(withMedia.prisma, OWNER)).toContainEqual(media);
    const all = build();
    await all.service.getUserPosts(OWNER, OWNER, {});
    expect(scopeOf(all.prisma, OWNER)).not.toContainEqual(media);
  });

  it('pages with the feed keyset cursor', async () => {
    const first = build({ rows: [row(3), row(2), row(1)] });
    const page = await first.service.getUserPosts(OWNER, VIEWER, { limit: 2 });
    expect(page.items.map((p) => p.id)).toEqual(['post-3', 'post-2']);
    expect(first.prisma.post.findMany.mock.calls[0][0].take).toBe(3);
    expect(decodeFeedSequenceCursor(page.nextCursor as string)).toEqual({ createdAt: row(2).createdAt, sequence: 2 });

    const second = build();
    await second.service.getUserPosts(OWNER, VIEWER, { cursor: page.nextCursor as string });
    expect(scopeOf(second.prisma, VIEWER)).toContainEqual({
      OR: [{ createdAt: { lt: row(2).createdAt } }, { createdAt: row(2).createdAt, sequence: { lt: 2 } }],
    });
  });
});
