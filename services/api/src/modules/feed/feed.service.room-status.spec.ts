import { ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { FeedService } from './feed.service';

// POST /posts with a banterRoomId follows the same rule as POST /banter-rooms/:id/posts: a room that is not
// active takes no new posts from members.
describe('FeedService.createPost into a Banter Room that is not active', () => {
  it('refuses with a 403 and starts no transaction', async () => {
    const prisma = {
      banterRoom: { findUnique: jest.fn().mockResolvedValue({ status: 'inactive' }) },
      $transaction: jest.fn(),
      media: { findMany: jest.fn().mockResolvedValue([]) },
    } as unknown as PrismaService;
    const service = new FeedService(prisma);
    await expect(service.createPost('u1', { contentText: 'hi', banterRoomId: 'room-1' } as never)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('does not look at a room for a club post', async () => {
    const findUnique = jest.fn();
    const prisma = {
      banterRoom: { findUnique },
      $transaction: jest.fn().mockRejectedValue(new Error('stop here')),
      media: { findMany: jest.fn().mockResolvedValue([]) },
    } as unknown as PrismaService;
    await new FeedService(prisma).createPost('u1', { contentText: 'hi', clubPageId: 'club-1' } as never).catch(() => undefined);
    expect(findUnique).not.toHaveBeenCalled();
  });
});
