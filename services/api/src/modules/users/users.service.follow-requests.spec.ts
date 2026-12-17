import { NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { buildTestDobEncryption } from '../../crypto/test-dob-encryption';
import { PrismaService } from '../../prisma/prisma.service';
import { FollowPacingExceeded, FollowPacingService } from './follow-pacing.service';
import { policyStub } from './test-username-policy';
import { UsersService } from './users.service';

const DAY = 24 * 60 * 60 * 1000;
const CREATED = new Date(Date.now() - 100 * DAY);

interface World {
  follower?: { createdAt: Date; isMinor: boolean; role: string } | null;
  // null = the visibility read finds nobody (missing, blocked, closed or restricted: one filter)
  target?: { id: string; isMinor: boolean } | null;
  existingFollow?: boolean;
  request?: { id: string; status: string; decidedAt: Date | null } | null;
}

function build(world: World = {}) {
  const w: Required<World> = {
    follower: { createdAt: CREATED, isMinor: false, role: 'fan' },
    target: { id: 'target', isMinor: false },
    existingFollow: false,
    request: null,
    ...world,
  };
  const order: string[] = [];
  const prisma = {
    user: {
      findUnique: jest.fn(async (args: { where: { id: string } }) => {
        if (args.where.id === 'caller') {
          order.push('read caller');
          return w.follower;
        }
        order.push('read target');
        return w.target;
      }),
    },
    block: { findMany: jest.fn().mockResolvedValue([]), findFirst: jest.fn().mockResolvedValue(null) },
    follow: {
      create: jest.fn().mockResolvedValue({ id: 'f1' }),
      delete: jest.fn().mockResolvedValue({}),
      findUnique: jest.fn(async () => (w.existingFollow ? { id: 'f0' } : null)),
    },
    followRequest: {
      findUnique: jest.fn(async () => w.request),
      create: jest.fn().mockResolvedValue({ id: 'r1' }),
      update: jest.fn().mockResolvedValue({ id: 'r1' }),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    notification: { create: jest.fn(), findFirst: jest.fn().mockResolvedValue(null) },
    notificationPreference: { findUnique: jest.fn().mockResolvedValue(null) },
    mute: { findUnique: jest.fn().mockResolvedValue(null) },
  };
  (prisma as unknown as { $transaction: jest.Mock }).$transaction = jest.fn((fn: (tx: unknown) => unknown) => fn(prisma));
  const pacing = {
    assertUnderLimits: jest.fn(async () => {
      order.push('check pacing');
    }),
    reserve: jest.fn(async () => ({ userId: 'caller', member: 'm1' })),
    release: jest.fn().mockResolvedValue(undefined),
  };
  const service = new UsersService(
    prisma as unknown as PrismaService,
    buildTestDobEncryption(),
    policyStub(),
    undefined,
    pacing as unknown as FollowPacingService,
  );
  return { prisma, pacing, service, order };
}

const unique = () => new Prisma.PrismaClientKnownRequestError('Unique constraint failed', { code: 'P2002', clientVersion: '5' });

describe('UsersService.followUser — follow requests for under-18 accounts', () => {
  describe('an adult following a minor', () => {
    it('creates a pending request, one notification for the minor, and answers requested', async () => {
      const { prisma, pacing, service } = build({ target: { id: 'target', isMinor: true } });

      await expect(service.followUser('caller', 'target')).resolves.toEqual({ following: false, requested: true });

      expect(prisma.followRequest.create).toHaveBeenCalledWith({ data: { requesterId: 'caller', targetId: 'target' } });
      expect(prisma.follow.create).not.toHaveBeenCalled();
      expect(prisma.notification.create).toHaveBeenCalledWith({
        data: { userId: 'target', type: 'follow_request', payloadRefId: 'caller' },
      });
      expect(pacing.reserve).toHaveBeenCalledTimes(1);
    });

    it('respects the minor\'s notification options (the request is stored, the notification is not)', async () => {
      const { prisma, service } = build({ target: { id: 'target', isMinor: true } });
      (prisma.notificationPreference.findUnique as jest.Mock).mockResolvedValue({
        qualityFilter: false,
        muteNonFollowing: true,
        muteNonFollowers: false,
        muteNewAccounts: false,
      });
      await service.followUser('caller', 'target');
      expect(prisma.followRequest.create).toHaveBeenCalled();
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('writes at most one request notification per requester in 24 hours', async () => {
      const { prisma, service } = build({ target: { id: 'target', isMinor: true } });
      (prisma.notification.findFirst as jest.Mock).mockResolvedValue({ id: 'n1' });
      await service.followUser('caller', 'target');
      expect(prisma.notification.create).not.toHaveBeenCalled();
      expect(prisma.notification.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ userId: 'target', type: 'follow_request', payloadRefId: 'caller' }) }),
      );
    });

    it('a repeat press on a pending request creates nothing and counts nothing', async () => {
      const { prisma, pacing, service } = build({
        target: { id: 'target', isMinor: true },
        request: { id: 'r1', status: 'pending', decidedAt: null },
      });
      await expect(service.followUser('caller', 'target')).resolves.toEqual({ following: false, requested: true });
      expect(prisma.followRequest.create).not.toHaveBeenCalled();
      expect(prisma.followRequest.update).not.toHaveBeenCalled();
      expect(prisma.notification.create).not.toHaveBeenCalled();
      expect(pacing.reserve).not.toHaveBeenCalled();
    });

    it('a request declined less than 30 days ago answers the same words as a pending one, and counts nothing', async () => {
      const { prisma, pacing, service } = build({
        target: { id: 'target', isMinor: true },
        request: { id: 'r1', status: 'declined', decidedAt: new Date(Date.now() - 29 * DAY) },
      });
      await expect(service.followUser('caller', 'target')).resolves.toEqual({ following: false, requested: true });
      expect(prisma.followRequest.update).not.toHaveBeenCalled();
      expect(prisma.notification.create).not.toHaveBeenCalled();
      expect(pacing.reserve).not.toHaveBeenCalled();
    });

    it('a request declined 30 or more days ago can be made again (a new request that counts)', async () => {
      const { prisma, pacing, service } = build({
        target: { id: 'target', isMinor: true },
        request: { id: 'r1', status: 'declined', decidedAt: new Date(Date.now() - 31 * DAY) },
      });
      await expect(service.followUser('caller', 'target')).resolves.toEqual({ following: false, requested: true });
      expect(prisma.followRequest.update).toHaveBeenCalledWith({
        where: { id: 'r1' },
        data: expect.objectContaining({ status: 'pending', decidedAt: null }),
      });
      expect(pacing.reserve).toHaveBeenCalledTimes(1);
      expect(prisma.notification.create).toHaveBeenCalled();
    });

    it('a request approved earlier, after which the adult unfollowed, starts a new request', async () => {
      const { prisma, service } = build({
        target: { id: 'target', isMinor: true },
        request: { id: 'r1', status: 'approved', decidedAt: new Date(Date.now() - DAY) },
      });
      await expect(service.followUser('caller', 'target')).resolves.toEqual({ following: false, requested: true });
      expect(prisma.followRequest.update).toHaveBeenCalled();
    });

    it('an adult who already follows the minor stays a follower: nothing created, nothing counted', async () => {
      const { prisma, pacing, service } = build({ target: { id: 'target', isMinor: true }, existingFollow: true });
      await expect(service.followUser('caller', 'target')).resolves.toEqual({ following: true });
      expect(prisma.followRequest.create).not.toHaveBeenCalled();
      expect(prisma.follow.create).not.toHaveBeenCalled();
      expect(pacing.reserve).not.toHaveBeenCalled();
    });

    it('two presses at once: the loser of the unique index answers the same and counts nothing', async () => {
      const { prisma, pacing, service } = build({ target: { id: 'target', isMinor: true } });
      (prisma.followRequest.create as jest.Mock).mockRejectedValue(unique());
      await expect(service.followUser('caller', 'target')).resolves.toEqual({ following: false, requested: true });
      expect(pacing.reserve).not.toHaveBeenCalled(); // the create failed before the slot was taken
    });

    it('a restricted-pending, closed or blocking minor is the same 404 as a missing user', async () => {
      const { prisma, service } = build({ target: null });
      await expect(service.followUser('caller', 'target')).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.followRequest.create).not.toHaveBeenCalled();
    });
  });

  describe('every other follow is as before', () => {
    it.each([
      ['an adult following an adult', false, false],
      ['a minor following a minor', true, true],
      ['a minor following an adult', true, false],
    ])('%s is a direct follow', async (_name, callerIsMinor, targetIsMinor) => {
      const { prisma, pacing, service } = build({
        follower: { createdAt: CREATED, isMinor: callerIsMinor, role: 'fan' },
        target: { id: 'target', isMinor: targetIsMinor },
      });
      await expect(service.followUser('caller', 'target')).resolves.toEqual({ following: true });
      expect(prisma.follow.create).toHaveBeenCalledWith({ data: { followerId: 'caller', followeeId: 'target' } });
      expect(prisma.followRequest.create).not.toHaveBeenCalled();
      expect(pacing.reserve).toHaveBeenCalledTimes(1);
    });
  });

  describe('pacing', () => {
    it('reads the counters BEFORE the target is looked at', async () => {
      const { service, order } = build();
      await service.followUser('caller', 'target');
      expect(order).toEqual(['read caller', 'check pacing', 'read target']);
    });

    it.each([
      ['a missing user', null],
      ['a blocked or restricted-pending user (one filter)', null],
      ['a normal adult', { id: 'target', isMinor: false }],
      ['a minor', { id: 'target', isMinor: true }],
    ])('over the limit the answer is the same 429 for %s, and the target is never read', async (_name, target) => {
      const { prisma, pacing, service } = build({ target });
      pacing.assertUnderLimits.mockRejectedValue(new FollowPacingExceeded(120));
      const err = await service.followUser('caller', 'target').catch((e) => e);
      expect(err).toBeInstanceOf(FollowPacingExceeded);
      expect(err.getStatus()).toBe(429);
      expect(prisma.user.findUnique).toHaveBeenCalledTimes(1); // only the caller's own row
      expect(prisma.follow.create).not.toHaveBeenCalled();
      expect(prisma.followRequest.create).not.toHaveBeenCalled();
    });

    it('answers the same 429 when the atomic step loses, and nothing is stored (the transaction throws)', async () => {
      const { prisma, pacing, service } = build();
      pacing.reserve.mockRejectedValue(new FollowPacingExceeded(30));
      await expect(service.followUser('caller', 'target')).rejects.toBeInstanceOf(FollowPacingExceeded);
      expect(prisma.notification.create).not.toHaveBeenCalled();
      expect(pacing.release).not.toHaveBeenCalled(); // no slot was taken
    });

    it('pressing Follow on someone already followed counts nothing (the create is refused before a slot is taken)', async () => {
      const { prisma, pacing, service } = build();
      (prisma.follow.create as jest.Mock).mockRejectedValue(unique());
      await expect(service.followUser('caller', 'target')).resolves.toEqual({ following: true });
      expect(pacing.reserve).not.toHaveBeenCalled();
    });

    it('unfollow and follow again counts again', async () => {
      const { pacing, service } = build();
      await service.followUser('caller', 'target');
      await service.unfollowUser('caller', 'target');
      await service.followUser('caller', 'target');
      expect(pacing.reserve).toHaveBeenCalledTimes(2);
    });

    it('a slot that was taken is given back when the transaction fails afterwards', async () => {
      const { prisma, pacing, service } = build();
      (prisma.notification.create as jest.Mock).mockRejectedValue(new Error('boom'));
      await expect(service.followUser('caller', 'target')).rejects.toThrow('boom');
      expect(pacing.release).toHaveBeenCalledWith({ userId: 'caller', member: 'm1' });
    });

    it('Redis down: a generic 503 and nothing is created', async () => {
      const { prisma, pacing, service } = build();
      pacing.assertUnderLimits.mockRejectedValue(new ServiceUnavailableException());
      await expect(service.followUser('caller', 'target')).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(prisma.follow.create).not.toHaveBeenCalled();
    });

    it('staff accounts are not paced', async () => {
      const { pacing, service } = build({ follower: { createdAt: CREATED, isMinor: false, role: 'admin' } });
      await expect(service.followUser('caller', 'target')).resolves.toEqual({ following: true });
      expect(pacing.assertUnderLimits).not.toHaveBeenCalled();
      expect(pacing.reserve).not.toHaveBeenCalled();
    });

    it('a self-follow is still a 400 before anything is read', async () => {
      const { prisma, service } = build();
      await expect(service.followUser('caller', 'caller')).rejects.toThrow('You cannot follow yourself');
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });
  });

  describe('unfollow', () => {
    it('cancels a pending request but never touches a declined one', async () => {
      const { prisma, service } = build();
      await service.unfollowUser('caller', 'target');
      expect(prisma.followRequest.deleteMany).toHaveBeenCalledWith({
        where: { requesterId: 'caller', targetId: 'target', status: 'pending' },
      });
    });
  });
});
