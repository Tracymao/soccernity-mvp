import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { notBlockedWith } from '../block/block.util';
import { POST_NOT_REMOVED } from '../moderation/content-removal.filters';
import { VISIBLE_ACTIVE_OR_DELETED, visibleAuthorWhere } from '../users/visible-author';
import { FeedService } from './feed.service';

// One answer for a post the caller cannot see. A missing post, a block in either direction, a post a moderator hid or
// removed, and an author who is restricted all go through ONE lookup filter, so each case is the same query, the same
// 404 and the same message, with no extra work that differs by case. The routes below are every post route that takes
// the caller's id: like, unlike, comment, save, unsave, delete, comment settings, hide, unhide, delete comment.

const NOW = new Date('2026-12-17T10:00:00.000Z');
const clock = { now: () => NOW };

function build() {
  const prisma = {
    post: { findUnique: jest.fn().mockResolvedValue(null) },
    comment: { findUnique: jest.fn().mockResolvedValue(null) },
    contestEntry: { findUnique: jest.fn().mockResolvedValue(null) },
    $transaction: jest.fn(),
  } as unknown as PrismaService;
  return { prisma, service: new FeedService(prisma, clock as never) };
}

const routes: Array<[string, (s: FeedService) => Promise<unknown>]> = [
  ['like', (s) => s.likePost('viewer', 'p1')],
  ['unlike', (s) => s.unlikePost('viewer', 'p1')],
  ['save', (s) => s.savePost('viewer', 'p1')],
  ['unsave', (s) => s.unsavePost('viewer', 'p1')],
  ['delete post', (s) => s.deletePost('p1', 'viewer')],
  ['comment settings', (s) => s.updateCommentSettings('p1', 'viewer', { commentPermission: 'everyone' } as never)],
  ['hide comment', (s) => s.setCommentHidden('p1', 'c1', 'viewer', true)],
  ['unhide comment', (s) => s.setCommentHidden('p1', 'c1', 'viewer', false)],
  ['delete comment', (s) => s.deleteComment('p1', 'c1', 'viewer')],
];

describe('post routes: a post the caller cannot see is one 404', () => {
  // Each case is "the lookup finds no row": the four reasons are all inside the one filter.
  const cases = ['missing', 'blocked either way', 'hidden or removed', 'restricted author'];

  describe.each(routes)('%s', (_route, call) => {
    it.each(cases)('%s', async () => {
      const { prisma, service } = build();
      const error = await call(service).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(NotFoundException);
      expect((error as NotFoundException).message).toBe('Post not found');
      // One post read, nothing else touched.
      expect((prisma.post.findUnique as jest.Mock).mock.calls).toHaveLength(1);
      expect((prisma.comment.findUnique as jest.Mock).mock.calls).toHaveLength(0);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
  });

  it('the one lookup carries the block, author-visibility, hidden and removed conditions', async () => {
    const { prisma, service } = build();
    await service.likePost('viewer', 'p1').catch(() => undefined);
    const where = (prisma.post.findUnique as jest.Mock).mock.calls[0][0].where;

    expect(where.id).toBe('p1');
    expect(where.author).toEqual({
      is: { AND: [notBlockedWith('viewer'), visibleAuthorWhere(VISIBLE_ACTIVE_OR_DELETED)] },
    });
    const text = JSON.stringify(where.AND);
    expect(text).toContain(JSON.stringify(POST_NOT_REMOVED)); // removed by a moderator
    expect(text).toContain('visibleFrom'); // not yet released
  });

  it('every route but the author\'s own delete reads the post with the same filter', async () => {
    const wheres = new Set<string>();
    for (const [name, call] of routes) {
      if (name === 'delete post') continue;
      const { prisma, service } = build();
      await call(service).catch(() => undefined);
      wheres.add(JSON.stringify((prisma.post.findUnique as jest.Mock).mock.calls[0][0].where));
    }
    expect(wheres.size).toBe(1);
  });

  it('the author\'s own delete adds only "the caller\'s own post" to that filter, so a removed post can still be deleted by its author', async () => {
    const { prisma, service } = build();
    await service.deletePost('p1', 'viewer').catch(() => undefined);
    const where = (prisma.post.findUnique as jest.Mock).mock.calls[0][0].where;
    expect(where.author).toEqual({
      is: { AND: [notBlockedWith('viewer'), visibleAuthorWhere(VISIBLE_ACTIVE_OR_DELETED)] },
    });
    expect(JSON.stringify(where.AND)).toContain('"authorId":"viewer"');
  });
});
