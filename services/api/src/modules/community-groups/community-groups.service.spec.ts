import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { visibleAuthorWhere } from '../users/visible-author';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CommunityGroupsService } from './community-groups.service';
import { encodeCommunityGroupCursor } from './cursor.util';
import { fakeMinorsSeenGate, viewerReadRow } from '../users/test-support/minors-seen-fakes';
import { encodeUserNameCursor, USER_NAME_ORDER_BY } from '../users/user-name-keyset.util';

// Mocked-Prisma unit tests, following banter.service.spec.ts /
// clubs.service.spec.ts. The real CommunityGroupMember table, its
// @@unique constraint, the nameNormalized @@unique constraint, the
// onDelete: Cascade FKs, and the real transactional memberCount behavior
// are proven in test/community-groups.e2e-spec.ts against Postgres —
// this file covers the branching logic a mock can prove.

function p2002(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('unique', {
    code: 'P2002',
    clientVersion: 'x',
  });
}
function p2025(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('not found', {
    code: 'P2025',
    clientVersion: 'x',
  });
}

function buildPrismaMock() {
  const prisma = {
    communityGroup: {
      create: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    communityGroupMember: {
      create: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue(null),
      delete: jest.fn(),
    },
    user: {
      findMany: jest.fn().mockResolvedValue([]),
    },
    // getGroupMembers: the viewer's own follows and follow requests for the page, one batched read each.
    follow: { findMany: jest.fn().mockResolvedValue([]) },
    followRequest: { findMany: jest.fn().mockResolvedValue([]) },
  } as unknown as PrismaService;

  // Same interactive-transaction mock shape as banter.service.spec.ts /
  // clubs.service.spec.ts: invoke the callback with the same mock object
  // standing in for `tx`.
  (prisma as unknown as { $transaction: jest.Mock }).$transaction = jest.fn(
    (fn: (tx: unknown) => unknown) => fn(prisma),
  );

  return prisma;
}

function group(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'group-1',
    name: 'Lagos Strikers',
    city: 'Lagos',
    positionPlayed: null,
    careerTrack: null,
    createdById: 'user-1',
    memberCount: 3,
    createdAt: new Date('2026-09-01T10:00:00.000Z'),
    ...overrides,
  };
}

describe('CommunityGroupsService', () => {
  describe('createGroup', () => {
    it('creates the group with createdById = caller, a derived nameNormalized, auto-joins the creator, and starts memberCount at 1', async () => {
      const prisma = buildPrismaMock();
      (prisma.communityGroup.create as jest.Mock).mockResolvedValue(
        group({ id: 'group-9', memberCount: 1, name: '  Lagos Strikers  ' }),
      );
      (prisma.communityGroupMember.create as jest.Mock).mockResolvedValue({});

      const service = new CommunityGroupsService(prisma);
      const result = await service.createGroup('user-1', {
        name: '  Lagos Strikers  ',
        city: 'Lagos',
      });

      expect(prisma.communityGroup.create).toHaveBeenCalledWith({
        data: {
          name: '  Lagos Strikers  ',
          nameNormalized: 'lagos strikers',
          city: 'Lagos',
          positionPlayed: null,
          careerTrack: null,
          createdById: 'user-1',
          memberCount: 1,
        },
        select: expect.objectContaining({ id: true, name: true, memberCount: true }),
      });
      expect(prisma.communityGroupMember.create).toHaveBeenCalledWith({
        data: { userId: 'user-1', communityGroupId: 'group-9' },
      });
      expect(result.joined).toBe(true);
      expect((prisma as unknown as { $transaction: jest.Mock }).$transaction).toHaveBeenCalled();
    });

    it('rejects a duplicate normalized name with a 409, not a raw 500', async () => {
      const prisma = buildPrismaMock();
      (prisma.communityGroup.create as jest.Mock).mockRejectedValue(p2002());

      const service = new CommunityGroupsService(prisma);
      await expect(
        service.createGroup('user-1', { name: 'Lagos Strikers', city: 'Lagos' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('rethrows a non-P2002 error', async () => {
      const prisma = buildPrismaMock();
      (prisma.communityGroup.create as jest.Mock).mockRejectedValue(new Error('boom'));
      const service = new CommunityGroupsService(prisma);
      await expect(
        service.createGroup('user-1', { name: 'X', city: 'Lagos' }),
      ).rejects.toThrow('boom');
    });
  });

  describe('listGroups', () => {
    it('orders newest-first (createdAt desc, id desc), never selects `members`, and attaches per-caller joined', async () => {
      const prisma = buildPrismaMock();
      const rows = [
        group({ id: 'group-2', createdAt: new Date('2026-09-02T00:00:00.000Z') }),
        group({ id: 'group-1', createdAt: new Date('2026-09-01T00:00:00.000Z') }),
      ];
      (prisma.communityGroup.findMany as jest.Mock).mockResolvedValueOnce(rows);
      (prisma.communityGroupMember.findMany as jest.Mock).mockResolvedValueOnce([
        { communityGroupId: 'group-1' },
      ]);

      const service = new CommunityGroupsService(prisma);
      const result = await service.listGroups({}, 'viewer-1');

      const callArgs = (prisma.communityGroup.findMany as jest.Mock).mock.calls[0][0];
      expect(callArgs.orderBy).toEqual([{ createdAt: 'desc' }, { id: 'desc' }]);
      expect(callArgs.select).not.toHaveProperty('members');
      expect(result.items).toEqual([
        { ...rows[0], joined: false },
        { ...rows[1], joined: true },
      ]);
      expect(result.nextCursor).toBeNull();
    });

    it('ANDs city/positionPlayed/careerTrack filters and the (createdAt,id) cursor', async () => {
      const prisma = buildPrismaMock();
      (prisma.communityGroup.findMany as jest.Mock).mockResolvedValueOnce([]);
      const at = new Date('2026-09-01T00:00:00.000Z');
      const cursor = encodeCommunityGroupCursor({ createdAt: at, id: 'group-5' });

      const service = new CommunityGroupsService(prisma);
      await service.listGroups(
        { city: 'Lagos', positionPlayed: 'Striker', careerTrack: 'Coaching', cursor },
        'viewer-1',
      );

      const where = (prisma.communityGroup.findMany as jest.Mock).mock.calls[0][0].where;
      expect(where).toEqual({
        AND: [
          { city: 'Lagos' },
          { positionPlayed: 'Striker' },
          { careerTrack: 'Coaching' },
          { OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: 'group-5' } }] },
        ],
      });
    });

    it('builds a nextCursor from the last kept row when a lookahead row exists', async () => {
      const prisma = buildPrismaMock();
      const first = group({ id: 'group-2', createdAt: new Date('2026-09-02T00:00:00.000Z') });
      const lookahead = group({ id: 'group-1', createdAt: new Date('2026-09-01T00:00:00.000Z') });
      (prisma.communityGroup.findMany as jest.Mock).mockResolvedValueOnce([first, lookahead]);
      (prisma.communityGroupMember.findMany as jest.Mock).mockResolvedValueOnce([]);

      const service = new CommunityGroupsService(prisma);
      const result = await service.listGroups({ limit: 1 }, 'viewer-1');

      expect(result.items).toHaveLength(1);
      expect(result.nextCursor).toBe(
        encodeCommunityGroupCursor({ createdAt: first.createdAt, id: first.id }),
      );
    });

    it('rejects a malformed cursor with a 400-class error', async () => {
      const prisma = buildPrismaMock();
      const service = new CommunityGroupsService(prisma);
      await expect(service.listGroups({ cursor: 'not-base64-json' }, 'viewer-1')).rejects.toThrow();
    });

    it('empty result set issues zero membership-lookup queries', async () => {
      const prisma = buildPrismaMock();
      (prisma.communityGroup.findMany as jest.Mock).mockResolvedValueOnce([]);
      const service = new CommunityGroupsService(prisma);
      await service.listGroups({}, 'viewer-1');
      expect(prisma.communityGroupMember.findMany).not.toHaveBeenCalled();
    });
  });

  describe('getGroupById', () => {
    it('404s for an unknown id', async () => {
      const prisma = buildPrismaMock();
      (prisma.communityGroup.findUnique as jest.Mock).mockResolvedValue(null);
      const service = new CommunityGroupsService(prisma);
      await expect(service.getGroupById('nope', 'user-1')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('returns joined:true when a membership row exists for the caller, false otherwise', async () => {
      const prisma = buildPrismaMock();
      (prisma.communityGroup.findUnique as jest.Mock).mockResolvedValue(group());
      (prisma.communityGroupMember.findUnique as jest.Mock).mockResolvedValueOnce({ id: 'm-1' });
      const service = new CommunityGroupsService(prisma);
      expect((await service.getGroupById('group-1', 'user-1')).joined).toBe(true);

      (prisma.communityGroupMember.findUnique as jest.Mock).mockResolvedValueOnce(null);
      expect((await service.getGroupById('group-1', 'user-2')).joined).toBe(false);
    });
  });

  describe('joinGroup', () => {
    it('404s for an unknown group, writing nothing', async () => {
      const prisma = buildPrismaMock();
      (prisma.communityGroup.findUnique as jest.Mock).mockResolvedValue(null);
      const service = new CommunityGroupsService(prisma);
      await expect(service.joinGroup('user-1', 'nope')).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.communityGroupMember.create).not.toHaveBeenCalled();
    });

    it('creates the member row and increments memberCount in one transaction', async () => {
      const prisma = buildPrismaMock();
      (prisma.communityGroup.findUnique as jest.Mock)
        .mockResolvedValueOnce({ id: 'group-1' }) // assertGroupExists
        .mockResolvedValueOnce({ memberCount: 4 }); // currentMemberCount
      (prisma.communityGroupMember.create as jest.Mock).mockResolvedValue({});
      (prisma.communityGroup.update as jest.Mock).mockResolvedValue({});

      const service = new CommunityGroupsService(prisma);
      const result = await service.joinGroup('user-1', 'group-1');

      expect(prisma.communityGroupMember.create).toHaveBeenCalledWith({
        data: { userId: 'user-1', communityGroupId: 'group-1' },
      });
      expect(prisma.communityGroup.update).toHaveBeenCalledWith({
        where: { id: 'group-1' },
        data: { memberCount: { increment: 1 } },
      });
      expect(result).toEqual({ groupId: 'group-1', joined: true, memberCount: 4 });
    });

    it('is idempotent — a P2002 on the member create is swallowed and memberCount is NOT touched again', async () => {
      const prisma = buildPrismaMock();
      (prisma.communityGroup.findUnique as jest.Mock)
        .mockResolvedValueOnce({ id: 'group-1' })
        .mockResolvedValueOnce({ memberCount: 1 });
      (prisma.communityGroupMember.create as jest.Mock).mockRejectedValue(p2002());

      const service = new CommunityGroupsService(prisma);
      const result = await service.joinGroup('user-1', 'group-1');

      expect(prisma.communityGroup.update).not.toHaveBeenCalled();
      expect(result).toEqual({ groupId: 'group-1', joined: true, memberCount: 1 });
    });

    it('rethrows a non-P2002 error', async () => {
      const prisma = buildPrismaMock();
      (prisma.communityGroup.findUnique as jest.Mock).mockResolvedValueOnce({ id: 'group-1' });
      (prisma.communityGroupMember.create as jest.Mock).mockRejectedValue(new Error('boom'));
      const service = new CommunityGroupsService(prisma);
      await expect(service.joinGroup('user-1', 'group-1')).rejects.toThrow('boom');
    });
  });

  describe('leaveGroup', () => {
    it('is a no-op success when the caller was never a member (never opens a transaction, never a 404)', async () => {
      const prisma = buildPrismaMock();
      (prisma.communityGroup.findUnique as jest.Mock)
        .mockResolvedValueOnce({ id: 'group-1' })
        .mockResolvedValueOnce({ memberCount: 2 });
      (prisma.communityGroupMember.findUnique as jest.Mock).mockResolvedValue(null);

      const service = new CommunityGroupsService(prisma);
      const result = await service.leaveGroup('user-1', 'group-1');

      expect((prisma as unknown as { $transaction: jest.Mock }).$transaction).not.toHaveBeenCalled();
      expect(result).toEqual({ groupId: 'group-1', joined: false, memberCount: 2 });
    });

    it('deletes the member row and decrements memberCount with a gt:0 floor guard', async () => {
      const prisma = buildPrismaMock();
      (prisma.communityGroup.findUnique as jest.Mock)
        .mockResolvedValueOnce({ id: 'group-1' })
        .mockResolvedValueOnce({ memberCount: 1 });
      (prisma.communityGroupMember.findUnique as jest.Mock).mockResolvedValue({ id: 'm-1' });
      (prisma.communityGroupMember.delete as jest.Mock).mockResolvedValue({});
      (prisma.communityGroup.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

      const service = new CommunityGroupsService(prisma);
      const result = await service.leaveGroup('user-1', 'group-1');

      expect(prisma.communityGroup.updateMany).toHaveBeenCalledWith({
        where: { id: 'group-1', memberCount: { gt: 0 } },
        data: { memberCount: { decrement: 1 } },
      });
      expect(result).toEqual({ groupId: 'group-1', joined: false, memberCount: 1 });
    });

    it('swallows a P2025 concurrent-delete race', async () => {
      const prisma = buildPrismaMock();
      (prisma.communityGroup.findUnique as jest.Mock)
        .mockResolvedValueOnce({ id: 'group-1' })
        .mockResolvedValueOnce({ memberCount: 0 });
      (prisma.communityGroupMember.findUnique as jest.Mock).mockResolvedValue({ id: 'm-1' });
      (prisma.communityGroupMember.delete as jest.Mock).mockRejectedValue(p2025());

      const service = new CommunityGroupsService(prisma);
      const result = await service.leaveGroup('user-1', 'group-1');
      expect(result).toEqual({ groupId: 'group-1', joined: false, memberCount: 0 });
    });

    it('404s for an unknown group', async () => {
      const prisma = buildPrismaMock();
      (prisma.communityGroup.findUnique as jest.Mock).mockResolvedValue(null);
      const service = new CommunityGroupsService(prisma);
      await expect(service.leaveGroup('user-1', 'nope')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('getGroupMembers', () => {
    it('404s for an unknown group', async () => {
      const prisma = buildPrismaMock();
      (prisma.communityGroup.findUnique as jest.Mock).mockResolvedValue(null);
      const service = new CommunityGroupsService(prisma);
      await expect(service.getGroupMembers('nope', {})).rejects.toBeInstanceOf(NotFoundException);
    });

    it('filters by membership + the restricted-pending/inactive-account visibility rule, orders alphabetically by username, no-username last (B-034)', async () => {
      const prisma = buildPrismaMock();
      (prisma.communityGroup.findUnique as jest.Mock).mockResolvedValue({ id: 'group-1' });
      (prisma.communityGroupMember.findUnique as jest.Mock).mockResolvedValue({ id: 'member-row' }); // the viewer has joined
      (prisma.user.findMany as jest.Mock).mockResolvedValueOnce([
        { id: 'u-1', displayName: 'Alice' },
      ]);

      const service = new CommunityGroupsService(prisma);
      await service.getGroupMembers('group-1', {}, 'viewer-1');

      const args = (prisma.user.findMany as jest.Mock).mock.calls[0][0];
      expect(args.where).toEqual({
        AND: [
          { communityGroupMemberships: { some: { communityGroupId: 'group-1' } } },
          visibleAuthorWhere(),
          { blockedBy: { none: { blockerId: 'viewer-1' } }, blocksMade: { none: { blockedId: 'viewer-1' } } },
        ],
      });
      expect(args.orderBy).toEqual(USER_NAME_ORDER_BY);
      expect(JSON.stringify(args.orderBy)).not.toContain('displayName');
    });

    it('builds a nextCursor from the last kept row when a lookahead row exists', async () => {
      const prisma = buildPrismaMock();
      (prisma.communityGroup.findUnique as jest.Mock).mockResolvedValue({ id: 'group-1' });
      (prisma.communityGroupMember.findUnique as jest.Mock).mockResolvedValue({ id: 'member-row' }); // the viewer has joined
      (prisma.user.findMany as jest.Mock).mockResolvedValueOnce([
        { id: 'u-1', username: 'alice_9', displayName: 'Alice Real' },
        { id: 'u-2', username: null, displayName: 'Bob' }, // lookahead
      ]);

      const service = new CommunityGroupsService(prisma);
      const result = await service.getGroupMembers('group-1', { limit: 1 }, 'viewer-1');

      expect(result.items).toEqual([
        { id: 'u-1', publicName: 'alice_9', isFollowing: false, followRequested: false, picture: null },
      ]);
      expect(result.nextCursor).toBe(encodeUserNameCursor({ username: 'alice_9', id: 'u-1' }));
      expect(Buffer.from(result.nextCursor as string, 'base64url').toString('utf8')).not.toContain('Alice');
    });

    it('applies a username cursor after the named users and admits the no-username group; rejects a legacy cursor', async () => {
      const prisma = buildPrismaMock();
      (prisma.communityGroup.findUnique as jest.Mock).mockResolvedValue({ id: 'group-1' });
      (prisma.communityGroupMember.findUnique as jest.Mock).mockResolvedValue({ id: 'member-row' }); // the viewer has joined
      (prisma.user.findMany as jest.Mock).mockResolvedValueOnce([]);
      const service = new CommunityGroupsService(prisma);
      await service.getGroupMembers('group-1', { cursor: encodeUserNameCursor({ username: 'alice_9', id: 'u-1' }) }, 'viewer-1');
      const where = (prisma.user.findMany as jest.Mock).mock.calls[0][0].where;
      expect(where.AND[3]).toEqual({
        OR: [{ username: { gt: 'alice_9' } }, { username: 'alice_9', id: { gt: 'u-1' } }, { username: null }],
      });
      const legacy = Buffer.from(JSON.stringify({ name: 'Alice', id: 'u-1' })).toString('base64url');
      await expect(service.getGroupMembers('group-1', { cursor: legacy }, 'viewer-1')).rejects.toThrow('Invalid pagination cursor');
    });
  });

  describe('getGroupMembers: members only', () => {
    function setup(opts: { member: boolean }) {
      const prisma = buildPrismaMock();
      (prisma.communityGroup.findUnique as jest.Mock).mockResolvedValue({ id: 'group-1' });
      (prisma.communityGroupMember.findUnique as jest.Mock).mockResolvedValue(opts.member ? { id: 'member-row' } : null);
      (prisma.user.findMany as jest.Mock).mockResolvedValueOnce([{ id: 'u-1', username: 'ada_9', displayName: 'Ada', isMinor: false }]);
      return prisma;
    }

    it('a viewer who has not joined gets 403 group_members_only, and no member is read', async () => {
      const prisma = setup({ member: false });
      const err = await new CommunityGroupsService(prisma).getGroupMembers('group-1', {}, 'viewer-1').catch((e) => e);
      expect(err).toBeInstanceOf(ForbiddenException);
      expect(err.getResponse()).toEqual({ message: 'Join this group to see its members.', code: 'group_members_only' });
      expect(prisma.communityGroupMember.findUnique).toHaveBeenCalledWith({
        where: { userId_communityGroupId: { userId: 'viewer-1', communityGroupId: 'group-1' } },
        select: { id: true },
      });
      expect(prisma.user.findMany).not.toHaveBeenCalled();
    });

    it('a call with no viewer gets the same 403, and nothing is queried for membership or members', async () => {
      const prisma = setup({ member: true });
      const err = await new CommunityGroupsService(prisma).getGroupMembers('group-1', {}).catch((e) => e);
      expect(err).toBeInstanceOf(ForbiddenException);
      expect(err.getResponse()).toMatchObject({ code: 'group_members_only' });
      expect(prisma.communityGroupMember.findUnique).not.toHaveBeenCalled();
      expect(prisma.user.findMany).not.toHaveBeenCalled();
    });

    it('a missing group is still a 404, before the membership check', async () => {
      const prisma = setup({ member: true });
      (prisma.communityGroup.findUnique as jest.Mock).mockResolvedValue(null);
      await expect(new CommunityGroupsService(prisma).getGroupMembers('nope', {}, 'viewer-1')).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.communityGroupMember.findUnique).not.toHaveBeenCalled();
    });

    it('a member gets the list as before', async () => {
      const prisma = setup({ member: true });
      const result = await new CommunityGroupsService(prisma).getGroupMembers('group-1', {}, 'viewer-1');
      expect(result).toEqual({
        items: [{ id: 'u-1', publicName: 'ada_9', isFollowing: false, followRequested: false, picture: null }],
        nextCursor: null,
      });
    });
  });

  describe('getGroupMembers: daily limit on different under-18 members shown to an adult', () => {
    const row = (id: string, isMinor: boolean) => ({ id, username: id, displayName: id, isMinor });

    function setup(opts: { rows: unknown[]; allowed?: readonly string[] | 'all'; viewer?: { isMinor?: boolean } | null; followed?: string[] }) {
      const prisma = buildPrismaMock();
      (prisma.communityGroup.findUnique as jest.Mock).mockResolvedValue({ id: 'group-1' });
      (prisma.communityGroupMember.findUnique as jest.Mock).mockResolvedValue({ id: 'member-row' });
      (prisma.user.findMany as jest.Mock).mockResolvedValueOnce(opts.rows);
      const findViewer = jest.fn().mockResolvedValue(opts.viewer === null ? null : viewerReadRow(opts.viewer ?? {}));
      (prisma.user as unknown as { findUnique: jest.Mock }).findUnique = findViewer;
      (prisma.follow.findMany as jest.Mock).mockImplementation(async (args: { where: { followeeId: { in: string[] } } }) =>
        (opts.followed ?? []).filter((id) => args.where.followeeId.in.includes(id)).map((followeeId) => ({ followeeId })),
      );
      const { gate, allowedAmong } = fakeMinorsSeenGate(opts.allowed);
      return { service: new CommunityGroupsService(prisma, gate), allowedAmong, findViewer };
    }

    it('an adult at the ceiling still gets every adult and only the allowed under-18 members, with the same nextCursor', async () => {
      const rows = [row('a-1', false), row('m-1', true), row('a-2', false), row('m-2', true), row('lookahead', false)];
      const { service, allowedAmong } = setup({ rows, allowed: ['m-1'] });
      const result = await service.getGroupMembers('group-1', { limit: 4 }, 'viewer-1');
      expect(result.items.map((i) => i.id)).toEqual(['a-1', 'm-1', 'a-2']);
      expect(result.nextCursor).not.toBeNull();
      expect(allowedAmong).toHaveBeenCalledTimes(1);
      expect(allowedAmong.mock.calls[0][1]).toEqual(['m-1', 'm-2']);
    });

    it('an adult below the ceiling gets everyone', async () => {
      const { service } = setup({ rows: [row('a-1', false), row('m-1', true)], allowed: 'all' });
      const result = await service.getGroupMembers('group-1', {}, 'viewer-1');
      expect(result.items.map((i) => i.id)).toEqual(['a-1', 'm-1']);
    });

    it('a child viewer gets everyone, and the gate is not asked', async () => {
      const { service, allowedAmong } = setup({ rows: [row('a-1', false), row('m-1', true)], allowed: [], viewer: { isMinor: true } });
      const result = await service.getGroupMembers('group-1', {}, 'viewer-1');
      expect(result.items.map((i) => i.id)).toEqual(['a-1', 'm-1']);
      expect(allowedAmong).not.toHaveBeenCalled();
    });

    it('an under-18 member the viewer follows is shown and is not counted', async () => {
      const { service, allowedAmong } = setup({ rows: [row('m-1', true), row('m-2', true)], allowed: [], followed: ['m-1'] });
      const result = await service.getGroupMembers('group-1', {}, 'viewer-1');
      expect(result.items.map((i) => i.id)).toEqual(['m-1']);
      expect(allowedAmong.mock.calls[0][1]).toEqual(['m-2']);
    });

    it('a page with no under-18 row never asks the gate and never reads the viewer', async () => {
      const { service, allowedAmong, findViewer } = setup({ rows: [row('a-1', false), row('a-2', false)], allowed: [] });
      const result = await service.getGroupMembers('group-1', {}, 'viewer-1');
      expect(result.items).toHaveLength(2);
      expect(allowedAmong).not.toHaveBeenCalled();
      expect(findViewer).not.toHaveBeenCalled();
    });

    it('never returns isMinor on an item', async () => {
      const { service } = setup({ rows: [row('m-1', true)], allowed: 'all' });
      const result = await service.getGroupMembers('group-1', {}, 'viewer-1');
      expect(result.items[0]).not.toHaveProperty('isMinor');
    });
  });

  describe('getGroupMembers follow state', () => {
    const roster = [
      { id: 'u-followed', username: 'a_1', displayName: 'A' },
      { id: 'u-minor-a', username: 'b_2', displayName: 'B' },
      { id: 'u-minor-b', username: 'c_3', displayName: 'C' },
      { id: 'u-minor-c', username: 'd_4', displayName: 'D' },
      { id: 'viewer-1', username: 'e_5', displayName: 'E' },
      { id: 'u-plain', username: 'f_6', displayName: 'F' },
    ];
    function setup() {
      const prisma = buildPrismaMock();
      (prisma.communityGroup.findUnique as jest.Mock).mockResolvedValue({ id: 'group-1' });
      (prisma.communityGroupMember.findUnique as jest.Mock).mockResolvedValue({ id: 'member-row' }); // the viewer has joined
      (prisma.user.findMany as jest.Mock).mockResolvedValueOnce(roster);
      const db = prisma as unknown as {
        follow: { findMany: jest.Mock };
        followRequest: { findMany: jest.Mock };
      };
      return { prisma, db };
    }

    it('marks isFollowing for a followed member and followRequested for a minor with a waiting or recently declined request; the viewer own row is false/false', async () => {
      const { prisma, db } = setup();
      db.follow.findMany.mockResolvedValue([{ followeeId: 'u-followed' }]);
      db.followRequest.findMany.mockResolvedValue([
        { targetId: 'u-minor-a', status: 'pending', decidedAt: null },
        { targetId: 'u-minor-b', status: 'declined', decidedAt: new Date(Date.now() - 5 * 86_400_000) },
        { targetId: 'u-minor-c', status: 'declined', decidedAt: new Date(Date.now() - 40 * 86_400_000) },
        // a stale request for a member now followed must not show "Requested"
        { targetId: 'u-followed', status: 'pending', decidedAt: null },
      ]);

      const page = await new CommunityGroupsService(prisma).getGroupMembers('group-1', {}, 'viewer-1');

      expect(page.items.map((m) => [m.id, m.isFollowing, m.followRequested])).toEqual([
        ['u-followed', true, false],
        ['u-minor-a', false, true],
        ['u-minor-b', false, true],
        ['u-minor-c', false, false],
        ['viewer-1', false, false],
        ['u-plain', false, false],
      ]);
      expect(JSON.stringify(page)).not.toMatch(/declined|decidedAt|pending/);
      // one batched read each, never per row, and the viewer is not among the ids asked about
      expect(db.follow.findMany).toHaveBeenCalledTimes(1);
      expect(db.followRequest.findMany).toHaveBeenCalledTimes(1);
      expect(db.follow.findMany.mock.calls[0][0].where.followeeId.in).not.toContain('viewer-1');
    });

    it('with no viewer the roster is refused (members only) and no follow or request query is made', async () => {
      const { prisma, db } = setup();

      await expect(new CommunityGroupsService(prisma).getGroupMembers('group-1', {})).rejects.toBeInstanceOf(ForbiddenException);
      expect(db.follow.findMany).not.toHaveBeenCalled();
      expect(db.followRequest.findMany).not.toHaveBeenCalled();
    });
  });

  describe('getGroupMembers picture (Decision Log #934)', () => {
    it('carries { url } for an approved picture the viewer may see and null otherwise, from one batched read', async () => {
      const prisma = buildPrismaMock();
      (prisma.communityGroup.findUnique as jest.Mock).mockResolvedValue({ id: 'group-1' });
      (prisma.communityGroupMember.findUnique as jest.Mock).mockResolvedValue({ id: 'member-row' }); // the viewer has joined
      const pic = (id: string, over: Record<string, unknown> = {}) => ({
        id,
        accountStatus: 'active',
        isMinor: false,
        isProfilePublic: true,
        guardian: null,
        avatarUrl: `https://media.example/profile-media/${id}/a.jpg`,
        avatarKey: `profile-media/${id}/a.jpg`,
        avatarStatus: 'approved',
        followedBy: [],
        blockedBy: [],
        blocksMade: [],
        ...over,
      });
      const roster = [
        { id: 'u-1', username: 'a_1', displayName: 'A' },
        { id: 'u-2', username: 'b_2', displayName: 'B' },
      ];
      (prisma.user.findMany as jest.Mock)
        .mockResolvedValueOnce(roster)
        .mockResolvedValueOnce([pic('u-1'), pic('u-2', { avatarStatus: 'pending', avatarKey: 'private-profile/u-2/a.jpg' })]);
      const service = new CommunityGroupsService(prisma);

      const page = await service.getGroupMembers('group-1', {}, 'viewer-1');
      expect(page.items.map((m) => m.picture)).toEqual([{ url: 'https://media.example/profile-media/u-1/a.jpg' }, null]);
      expect(prisma.user.findMany).toHaveBeenCalledTimes(2);
    });
  });

  // B-039 (Block): a roster viewer's blocks (either direction) hide members; the count is untouched.
  describe('getGroupMembers Block filter', () => {
    it('appends the not-blocked filter for the viewer', async () => {
      const prisma = buildPrismaMock();
      (prisma.communityGroup.findUnique as jest.Mock).mockResolvedValue({ id: 'group-1' });
      (prisma.communityGroupMember.findUnique as jest.Mock).mockResolvedValue({ id: 'member-row' }); // the viewer has joined
      (prisma.user.findMany as jest.Mock).mockResolvedValue([]);
      const service = new CommunityGroupsService(prisma);

      await service.getGroupMembers('group-1', {}, 'viewer-1');

      const [withViewer] = (prisma.user.findMany as jest.Mock).mock.calls.map((c) => c[0].where.AND);
      expect(withViewer[withViewer.length - 1]).toEqual({ blockedBy: { none: { blockerId: 'viewer-1' } }, blocksMade: { none: { blockedId: 'viewer-1' } } });
    });
  });
});
