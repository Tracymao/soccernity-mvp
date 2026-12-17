import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { encodeFeedCursor } from '../feed/cursor.util';
import { FollowRequestService } from './follow-request.service';

function build() {
  const prisma = {
    followRequest: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    follow: { upsert: jest.fn().mockResolvedValue({}) },
    notification: { create: jest.fn() },
    notificationPreference: { findUnique: jest.fn().mockResolvedValue(null) },
    mute: { findUnique: jest.fn().mockResolvedValue(null) },
    user: { findMany: jest.fn().mockResolvedValue([]) },
  };
  (prisma as unknown as { $transaction: jest.Mock }).$transaction = jest.fn((fn: (tx: unknown) => unknown) => fn(prisma));
  return { prisma, service: new FollowRequestService(prisma as unknown as PrismaService) };
}

describe('FollowRequestService', () => {
  describe('listPending', () => {
    it("lists only the caller's own pending requests, newest first, from requesters the caller can see", async () => {
      const { prisma, service } = build();
      await service.listPending('minor-1', {});
      const args = (prisma.followRequest.findMany as jest.Mock).mock.calls[0][0];
      expect(args.where).toMatchObject({ targetId: 'minor-1', status: 'pending', target: { is: { isMinor: true } } });
      // the same visible-author rule and block rule every list uses
      expect(JSON.stringify(args.where.requester)).toContain('blocksMade');
      expect(JSON.stringify(args.where.requester)).toContain('accountStatus');
      expect(args.orderBy).toEqual([{ createdAt: 'desc' }, { id: 'desc' }]);
    });

    it('returns the public name and the picture the viewer may see, never anything else about the requester', async () => {
      const { prisma, service } = build();
      const createdAt = new Date('2026-12-01T10:00:00Z');
      (prisma.followRequest.findMany as jest.Mock).mockResolvedValue([
        { id: 'r1', createdAt, requester: { id: 'adult-1', username: 'coach_amy', displayName: 'Amy Real', email: 'x@y.z' } },
      ]);
      const page = await service.listPending('minor-1', {});
      expect(page).toEqual({
        items: [{ id: 'r1', createdAt, requester: { id: 'adult-1', publicName: 'coach_amy', picture: null } }],
        nextCursor: null,
      });
    });

    it('pages with a cursor and reports the next one', async () => {
      const { prisma, service } = build();
      const rows = [3, 2, 1].map((n) => ({
        id: `r${n}`,
        createdAt: new Date(`2026-12-0${n}T10:00:00Z`),
        requester: { id: `a${n}`, username: `u${n}`, displayName: 'x' },
      }));
      (prisma.followRequest.findMany as jest.Mock).mockResolvedValue(rows);
      const page = await service.listPending('minor-1', { limit: 2 });
      expect(page.items.map((i) => i.id)).toEqual(['r3', 'r2']);
      expect(page.nextCursor).toBe(encodeFeedCursor({ createdAt: rows[1].createdAt, id: 'r2' }));

      await service.listPending('minor-1', { limit: 2, cursor: page.nextCursor! });
      const second = (prisma.followRequest.findMany as jest.Mock).mock.calls[1][0];
      expect(second.where.OR).toEqual([
        { createdAt: { lt: rows[1].createdAt } },
        { createdAt: rows[1].createdAt, id: { lt: 'r2' } },
      ]);
    });
  });

  describe('approve', () => {
    it('creates the follow, marks the request approved and tells the requester, in one transaction', async () => {
      const { prisma, service } = build();
      (prisma.followRequest.findFirst as jest.Mock).mockResolvedValue({ id: 'r1', requesterId: 'adult-1' });

      await expect(service.approve('minor-1', 'r1')).resolves.toEqual({ id: 'r1', status: 'approved' });

      expect((prisma as unknown as { $transaction: jest.Mock }).$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.followRequest.updateMany).toHaveBeenCalledWith({
        where: { id: 'r1', status: 'pending' },
        data: { status: 'approved', decidedAt: expect.any(Date) },
      });
      expect(prisma.follow.upsert).toHaveBeenCalledWith({
        where: { followerId_followeeId: { followerId: 'adult-1', followeeId: 'minor-1' } },
        create: { followerId: 'adult-1', followeeId: 'minor-1' },
        update: {},
      });
      expect(prisma.notification.create).toHaveBeenCalledWith({
        data: { userId: 'adult-1', type: 'follow_request_approved', payloadRefId: 'minor-1' },
      });
    });

    it('does not touch follow pacing (no pacing dependency at all)', () => {
      expect(FollowRequestService.length).toBe(1); // constructor(prisma) only
    });

    it.each([
      ['a request that does not exist', null],
      ['a request addressed to someone else', null], // the one read filters on targetId, so it finds nothing
      ['a request already answered', null],
    ])('%s is the same 404, and nothing is written', async (_name, found) => {
      const { prisma, service } = build();
      (prisma.followRequest.findFirst as jest.Mock).mockResolvedValue(found);
      await expect(service.approve('minor-1', 'r1')).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.follow.upsert).not.toHaveBeenCalled();
      expect(prisma.notification.create).not.toHaveBeenCalled();
      const where = (prisma.followRequest.findFirst as jest.Mock).mock.calls[0][0].where;
      expect(where).toMatchObject({ id: 'r1', targetId: 'minor-1', status: 'pending' });
    });

    it('loses cleanly to a concurrent approval: 404, no second follow or notification', async () => {
      const { prisma, service } = build();
      (prisma.followRequest.findFirst as jest.Mock).mockResolvedValue({ id: 'r1', requesterId: 'adult-1' });
      (prisma.followRequest.updateMany as jest.Mock).mockResolvedValue({ count: 0 });
      await expect(service.approve('minor-1', 'r1')).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.follow.upsert).not.toHaveBeenCalled();
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });
  });

  describe('decline', () => {
    it('marks the request declined and tells the requester nothing', async () => {
      const { prisma, service } = build();
      (prisma.followRequest.findFirst as jest.Mock).mockResolvedValue({ id: 'r1', requesterId: 'adult-1' });
      await expect(service.decline('minor-1', 'r1')).resolves.toEqual({ id: 'r1', status: 'declined' });
      expect(prisma.followRequest.updateMany).toHaveBeenCalledWith({
        where: { id: 'r1', status: 'pending' },
        data: { status: 'declined', decidedAt: expect.any(Date) },
      });
      expect(prisma.notification.create).not.toHaveBeenCalled();
      expect(prisma.follow.upsert).not.toHaveBeenCalled();
    });

    it("someone else's request is the same 404", async () => {
      const { prisma, service } = build();
      (prisma.followRequest.findFirst as jest.Mock).mockResolvedValue(null);
      await expect(service.decline('minor-2', 'r1')).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.followRequest.updateMany).not.toHaveBeenCalled();
    });
  });
});
