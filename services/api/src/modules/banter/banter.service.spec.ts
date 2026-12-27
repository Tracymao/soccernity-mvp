import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { FeedService } from '../feed/feed.service';
import { BanterService } from './banter.service';
import { encodeBanterRoomCursor, encodeMyBantsCursor } from './cursor.util';

// Mocked-Prisma + mocked-FeedService unit tests, following
// clubs.service.spec.ts / grassroots.service.spec.ts. The real
// _BanterRoomMember_ table, its @@unique constraint, the onDelete:
// Cascade FKs and the real transactional memberCount behavior are proven
// in test/banter.e2e-spec.ts against Postgres — this file covers the
// branching logic a mock can prove.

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
    banterRoom: {
      create: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    banterRoomMember: {
      create: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue(null),
      delete: jest.fn(),
    },
    // sprint-3/banter-room-scope-ref — club scope resolution + affiliation.
    clubPage: {
      findUnique: jest.fn().mockResolvedValue(null),
      findFirst: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
    },
    // sprint-3/banter-room-topics (Decision Log #276).
    topic: {
      upsert: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn(),
    },
    banterRoomTopic: {
      upsert: jest.fn(),
      deleteMany: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
    },
    // backend/room-staff-reactivation (Decision Log #515): the creator guard reads the creator's account status.
    user: { findUnique: jest.fn().mockResolvedValue({ accountStatus: 'active' }) },
    $queryRaw: jest.fn().mockResolvedValue([]),
  } as unknown as PrismaService;

  // Same interactive-transaction mock shape as clubs.service.spec.ts /
  // feed.service.spec.ts: invoke the callback with the same mock object
  // standing in for `tx`, so normal await/throw control flow behaves
  // like a real transaction.
  (prisma as unknown as { $transaction: jest.Mock }).$transaction = jest.fn(
    (fn: (tx: unknown) => unknown) => fn(prisma),
  );

  return prisma;
}

function buildFeedMock() {
  return {
    createPost: jest.fn(),
    getBanterRoomFeed: jest.fn(),
  } as unknown as FeedService;
}

// `topics: []` by default — sprint-3/banter-room-topics (Decision Log
// #276) added a `topics` field to ROOM_SELECT's raw shape (a junction
// array `{ topic: {...} }[]`) that toRoomSummary() flattens to
// `TopicSummary[]`. Every existing test below attaches no topics, so the
// raw and flattened shapes are identical (`[].map(...) === []`) — no
// other test literal needs to change because of this field.
function room(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'room-1',
    name: 'Gooners Only',
    description: null,
    scopeType: 'club',
    scopeRef: 'club-1',
    scopeName: 'Arsenal',
    createdBy: 'user-1',
    memberCount: 3,
    topics: [],
    ...overrides,
  };
}

function topic(overrides: Partial<Record<string, unknown>> = {}) {
  return { id: 'topic-1', name: 'Transfers', ...overrides };
}

describe('BanterService', () => {
  describe('createRoom', () => {
    it('creates the room with createdBy = caller, auto-joins the creator, and starts memberCount at 1', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.create as jest.Mock).mockResolvedValue(
        room({ id: 'room-9', memberCount: 1 }),
      );
      (prisma.banterRoomMember.create as jest.Mock).mockResolvedValue({});

      const service = new BanterService(prisma, buildFeedMock());
      const result = await service.createRoom('user-1', { name: 'Gooners Only', scopeType: 'topic' });

      expect(prisma.banterRoom.create).toHaveBeenCalledWith({
        data: {
          name: 'Gooners Only',
          description: null,
          scopeType: 'topic',
          scopeRef: null,
          scopeName: null,
          createdBy: 'user-1',
          memberCount: 1,
        },
        select: expect.objectContaining({ id: true, name: true, scopeType: true, memberCount: true }),
      });
      expect(prisma.banterRoomMember.create).toHaveBeenCalledWith({
        data: { userId: 'user-1', banterRoomId: 'room-9' },
      });
      expect(result).toEqual({ ...room({ id: 'room-9', memberCount: 1 }), joined: true });
      // Both writes went through the interactive transaction.
      expect((prisma as unknown as { $transaction: jest.Mock }).$transaction).toHaveBeenCalled();
    });
  });

  describe('createRoom description (founder decision 2026-11-14)', () => {
    async function create(description: string | undefined, returned: string | null) {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.create as jest.Mock).mockResolvedValue(room({ id: 'room-9', description: returned }));
      (prisma.banterRoomMember.create as jest.Mock).mockResolvedValue({});
      const service = new BanterService(prisma, buildFeedMock());
      const result = await service.createRoom('user-1', {
        name: 'Gooners Only',
        scopeType: 'topic',
        ...(description === undefined ? {} : { description }),
      });
      return { prisma, result };
    }

    it('stores the description and returns it on the create response', async () => {
      const { prisma, result } = await create('Where we argue about the offside rule.', 'Where we argue about the offside rule.');
      expect((prisma.banterRoom.create as jest.Mock).mock.calls[0][0].data.description).toBe(
        'Where we argue about the offside rule.',
      );
      expect(result.description).toBe('Where we argue about the offside rule.');
    });

    it('stores null when no description is sent, and the response carries description: null', async () => {
      const { prisma, result } = await create(undefined, null);
      expect((prisma.banterRoom.create as jest.Mock).mock.calls[0][0].data.description).toBeNull();
      expect(result).toHaveProperty('description', null);
    });

    it.each(['', '   ', '\n\t '])('stores a blank description (%j) as null, never an empty string', async (blank) => {
      const { prisma } = await create(blank, null);
      expect((prisma.banterRoom.create as jest.Mock).mock.calls[0][0].data.description).toBeNull();
    });

    it('trims surrounding whitespace even when called directly (not through the DTO pipe)', async () => {
      const { prisma } = await create('  padded  ', 'padded');
      expect((prisma.banterRoom.create as jest.Mock).mock.calls[0][0].data.description).toBe('padded');
    });

    it('selects description on every read path (it is part of the shared ROOM_SELECT)', async () => {
      const { prisma } = await create('x', 'x');
      expect((prisma.banterRoom.create as jest.Mock).mock.calls[0][0].select).toEqual(
        expect.objectContaining({ description: true }),
      );
    });
  });

  // Decision Log #276 item (b) — sprint-3/banter-room-scope-ref.
  describe('createRoom scope target (scopeRef / scopeName)', () => {
    function clubMock(prisma: PrismaService, opts: { club: boolean; affiliated: boolean }) {
      (prisma.clubPage.findUnique as jest.Mock).mockResolvedValue(
        opts.club ? { id: 'club-1', name: 'Arsenal' } : null,
      );
      (prisma.clubPage.findFirst as jest.Mock).mockResolvedValue(
        opts.affiliated ? { id: 'club-1' } : null,
      );
    }

    it('accepts a club room whose scopeRef is a club the caller is a member of, storing the live club name as scopeName', async () => {
      const prisma = buildPrismaMock();
      clubMock(prisma, { club: true, affiliated: true });
      (prisma.banterRoom.create as jest.Mock).mockResolvedValue(
        room({ id: 'room-9', scopeRef: 'club-1', scopeName: 'Arsenal' }),
      );
      (prisma.banterRoomMember.create as jest.Mock).mockResolvedValue({});

      const service = new BanterService(prisma, buildFeedMock());
      await service.createRoom('user-1', { name: 'Gooners', scopeType: 'club', scopeRef: 'club-1' });

      // Affiliation is checked through ClubPage.members (the populated
      // membership mechanism), scoped to the calling user.
      expect(prisma.clubPage.findFirst).toHaveBeenCalledWith({
        where: { id: 'club-1', members: { some: { id: 'user-1' } } },
        select: { id: true },
      });
      expect(prisma.banterRoom.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ scopeRef: 'club-1', scopeName: 'Arsenal' }),
        }),
      );
    });

    it('rejects a club room with no scopeRef (400) before any write', async () => {
      const prisma = buildPrismaMock();
      const service = new BanterService(prisma, buildFeedMock());
      await expect(
        service.createRoom('user-1', { name: 'Gooners', scopeType: 'club' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.banterRoom.create).not.toHaveBeenCalled();
    });

    it('rejects a club scopeRef that is not a real ClubPage (404) before any write', async () => {
      const prisma = buildPrismaMock();
      clubMock(prisma, { club: false, affiliated: false });
      const service = new BanterService(prisma, buildFeedMock());
      await expect(
        service.createRoom('user-1', { name: 'Gooners', scopeType: 'club', scopeRef: 'nope' }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.banterRoom.create).not.toHaveBeenCalled();
    });

    it('CH-H58: rejects a club that staff have disabled (404 "Club not found") even for a member, never storing the room', async () => {
      const prisma = buildPrismaMock();
      (prisma.clubPage.findUnique as jest.Mock).mockResolvedValue({
        id: 'club-1',
        name: 'Arsenal',
        disabledAt: new Date('2026-12-01T00:00:00Z'),
      });
      (prisma.clubPage.findFirst as jest.Mock).mockResolvedValue({ id: 'club-1' });
      const service = new BanterService(prisma, buildFeedMock());
      const attempt = service.createRoom('user-1', { name: 'Gooners', scopeType: 'club', scopeRef: 'club-1' });
      await expect(attempt).rejects.toBeInstanceOf(NotFoundException);
      await expect(attempt).rejects.toThrow('Club not found');
      expect(prisma.banterRoom.create).not.toHaveBeenCalled();
      expect(prisma.banterRoomMember.create).not.toHaveBeenCalled();
    });

    it('rejects a club the caller is NOT affiliated with (403), never storing the room', async () => {
      const prisma = buildPrismaMock();
      clubMock(prisma, { club: true, affiliated: false });
      const service = new BanterService(prisma, buildFeedMock());
      await expect(
        service.createRoom('user-1', { name: 'Gooners', scopeType: 'club', scopeRef: 'club-1' }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.banterRoom.create).not.toHaveBeenCalled();
      expect(prisma.banterRoomMember.create).not.toHaveBeenCalled();
    });

    it.each(['league', 'country', 'topic'] as const)('rejects a scopeRef on a %s room (400) — mismatched scopeType/scopeRef', async (scopeType) => {
      const prisma = buildPrismaMock();
      const service = new BanterService(prisma, buildFeedMock());
      await expect(
        service.createRoom('user-1', { name: 'Derby', scopeType, scopeRef: 'club-1' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.banterRoom.create).not.toHaveBeenCalled();
      // The rejection happens before any entity lookup — there is no
      // entity table to look in for these scope types.
      expect(prisma.clubPage.findUnique).not.toHaveBeenCalled();
    });

    it.each(['league', 'country', 'topic'] as const)(
      'stores scopeRef/scopeName as null for a %s room with no scopeRef',
      async (scopeType) => {
        const prisma = buildPrismaMock();
        (prisma.banterRoom.create as jest.Mock).mockResolvedValue(room({ id: 'room-9' }));
        (prisma.banterRoomMember.create as jest.Mock).mockResolvedValue({});
        const service = new BanterService(prisma, buildFeedMock());
        await service.createRoom('user-1', { name: 'Open Room', scopeType });
        expect(prisma.banterRoom.create).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({ scopeRef: null, scopeName: null }),
          }),
        );
      },
    );
  });

  // The scopeName-stays-in-sync requirement: a club rename must be visible
  // on the next read, not frozen at the creation-time snapshot.
  describe('scopeName sync on read', () => {
    it('re-resolves a stale snapshot after the club is renamed, writes it back, and returns the fresh name', async () => {
      const prisma = buildPrismaMock();
      const service = new BanterService(prisma, buildFeedMock());
      (prisma.banterRoom.findUnique as jest.Mock).mockResolvedValue(
        room({ id: 'room-1', scopeType: 'club', scopeRef: 'club-1', scopeName: 'Arsenal' }),
      );
      (prisma.banterRoomMember.findUnique as jest.Mock).mockResolvedValue(null);

      // Before the rename: live name matches the snapshot — no write.
      (prisma.clubPage.findMany as jest.Mock).mockResolvedValueOnce([{ id: 'club-1', name: 'Arsenal' }]);
      const before = await service.getRoomById('room-1', 'viewer-1');
      expect(before.scopeName).toBe('Arsenal');
      expect(prisma.banterRoom.updateMany).not.toHaveBeenCalled();

      // The club is renamed out-of-band (no club rename endpoint exists).
      (prisma.clubPage.findMany as jest.Mock).mockResolvedValueOnce([
        { id: 'club-1', name: 'Arsenal FC' },
      ]);
      const after = await service.getRoomById('room-1', 'viewer-1');
      expect(after.scopeName).toBe('Arsenal FC');
      expect(prisma.banterRoom.updateMany).toHaveBeenCalledWith({
        where: {
          scopeType: 'club',
          scopeRef: 'club-1',
          OR: [{ scopeName: null }, { scopeName: { not: 'Arsenal FC' } }],
        },
        data: { scopeName: 'Arsenal FC' },
      });
    });

    it('re-syncs stale names on list reads too, one write per renamed club', async () => {
      const prisma = buildPrismaMock();
      const service = new BanterService(prisma, buildFeedMock());
      (prisma.banterRoom.findMany as jest.Mock).mockResolvedValue([
        room({ id: 'room-1', name: 'A', scopeType: 'club', scopeRef: 'club-1', scopeName: 'Old' }),
        room({ id: 'room-2', name: 'B', scopeType: 'club', scopeRef: 'club-1', scopeName: 'Old' }),
        room({ id: 'room-3', name: 'C', scopeType: 'topic', scopeRef: null, scopeName: null }),
      ]);
      (prisma.clubPage.findMany as jest.Mock).mockResolvedValue([{ id: 'club-1', name: 'New' }]);

      const page = await service.listRooms({}, 'viewer-1');
      expect(page.items.map((r) => r.scopeName)).toEqual(['New', 'New', null]);
      // Two rooms share one club: a single updateMany, not one per room.
      expect(prisma.banterRoom.updateMany).toHaveBeenCalledTimes(1);
    });

    it('issues no ClubPage lookup at all for a page with no club-scoped rooms', async () => {
      const prisma = buildPrismaMock();
      const service = new BanterService(prisma, buildFeedMock());
      (prisma.banterRoom.findMany as jest.Mock).mockResolvedValue([
        room({ id: 'room-3', scopeType: 'topic', scopeRef: null, scopeName: null }),
      ]);
      await service.listRooms({}, 'viewer-1');
      expect(prisma.clubPage.findMany).not.toHaveBeenCalled();
    });
  });

  describe('listRooms', () => {
    it('orders alphabetically by name asc, id asc, never selects `members`, and attaches per-caller joined', async () => {
      const prisma = buildPrismaMock();
      const rows = [room({ id: 'room-1', name: 'Alpha' }), room({ id: 'room-2', name: 'Beta' })];
      (prisma.banterRoom.findMany as jest.Mock).mockResolvedValueOnce(rows);
      (prisma.banterRoomMember.findMany as jest.Mock).mockResolvedValueOnce([
        { banterRoomId: 'room-2' },
      ]);

      const service = new BanterService(prisma, buildFeedMock());
      const result = await service.listRooms({}, 'viewer-1');

      const callArgs = (prisma.banterRoom.findMany as jest.Mock).mock.calls[0][0];
      expect(callArgs.orderBy).toEqual([{ name: 'asc' }, { id: 'asc' }]);
      expect(callArgs.select).not.toHaveProperty('members');
      expect(result.items).toEqual([
        { ...rows[0], joined: false },
        { ...rows[1], joined: true },
      ]);
      expect(result.nextCursor).toBeNull();
    });

    it('ANDs a scopeType filter, a case-insensitive name filter, and the (name,id) cursor', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findMany as jest.Mock).mockResolvedValueOnce([]);
      const cursor = encodeBanterRoomCursor({ name: 'Alpha', id: 'room-1' });

      const service = new BanterService(prisma, buildFeedMock());
      await service.listRooms({ scopeType: 'league', q: 'derby', cursor }, 'viewer-1');

      const where = (prisma.banterRoom.findMany as jest.Mock).mock.calls[0][0].where;
      expect(where).toEqual({
        AND: [
          { scopeType: 'league' },
          { name: { contains: 'derby', mode: 'insensitive' } },
          { OR: [{ name: { gt: 'Alpha' } }, { name: 'Alpha', id: { gt: 'room-1' } }] },
        ],
      });
    });

    // sprint-3/banter-room-topics (Decision Log #276) — "filter rooms by
    // topic" (ListBanterRoomsQueryDto.topicId).
    it('ANDs a topicId filter against the BanterRoomTopic join', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findMany as jest.Mock).mockResolvedValueOnce([]);

      const service = new BanterService(prisma, buildFeedMock());
      await service.listRooms({ topicId: 'topic-1' }, 'viewer-1');

      const where = (prisma.banterRoom.findMany as jest.Mock).mock.calls[0][0].where;
      expect(where).toEqual({ AND: [{ topics: { some: { topicId: 'topic-1' } } }] });
    });

    // Single free-text "Tag" search — resolves matching room ids via one raw
    // query, then ANDs `id IN (...)` alongside the other filters.
    it('ANDs a tagQuery as an id-in filter from the raw match, trimmed', async () => {
      const prisma = buildPrismaMock();
      (prisma.$queryRaw as jest.Mock).mockResolvedValueOnce([{ id: 'room-7' }]);

      const service = new BanterService(prisma, buildFeedMock());
      await service.listRooms({ tagQuery: '  arsenal  ', scopeType: 'club' }, 'viewer-1');

      const bound = (prisma.$queryRaw as jest.Mock).mock.calls[0];
      expect(bound[0].values).toEqual(['arsenal', 'arsenal', 'arsenal']);
      const where = (prisma.banterRoom.findMany as jest.Mock).mock.calls[0][0].where;
      expect(where).toEqual({
        AND: [{ scopeType: 'club' }, { id: { in: ['room-7'] } }],
      });
    });

    it('treats a whitespace-only tagQuery as absent and skips the raw match', async () => {
      const prisma = buildPrismaMock();
      const service = new BanterService(prisma, buildFeedMock());
      await service.listRooms({ tagQuery: '   ' }, 'viewer-1');

      expect(prisma.$queryRaw).not.toHaveBeenCalled();
      const where = (prisma.banterRoom.findMany as jest.Mock).mock.calls[0][0].where;
      expect(where).toEqual({});
    });

    // Decision Log #358 — dateFrom/dateTo filter on BanterRoom.createdAt.
    it('ANDs a date-only dateFrom/dateTo range as whole UTC days', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findMany as jest.Mock).mockResolvedValueOnce([]);

      const service = new BanterService(prisma, buildFeedMock());
      await service.listRooms({ dateFrom: '2026-10-01', dateTo: '2026-10-04' }, 'viewer-1');

      const where = (prisma.banterRoom.findMany as jest.Mock).mock.calls[0][0].where;
      expect(where).toEqual({
        AND: [
          {
            createdAt: {
              gte: new Date('2026-10-01T00:00:00.000Z'),
              lte: new Date('2026-10-04T23:59:59.999Z'),
            },
          },
        ],
      });
    });

    it('takes a full timestamp bound as given and allows a one-sided range', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findMany as jest.Mock).mockResolvedValueOnce([]);

      const service = new BanterService(prisma, buildFeedMock());
      await service.listRooms({ dateFrom: '2026-10-02T09:30:00.000Z' }, 'viewer-1');

      const where = (prisma.banterRoom.findMany as jest.Mock).mock.calls[0][0].where;
      expect(where).toEqual({ AND: [{ createdAt: { gte: new Date('2026-10-02T09:30:00.000Z') } }] });
    });

    it('rejects dateFrom later than dateTo with a 400, before querying', async () => {
      const prisma = buildPrismaMock();
      const service = new BanterService(prisma, buildFeedMock());

      await expect(
        service.listRooms({ dateFrom: '2026-10-05', dateTo: '2026-10-01' }, 'viewer-1'),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.banterRoom.findMany).not.toHaveBeenCalled();
    });

    it('flattens the raw topics junction shape to a plain TopicSummary[]', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findMany as jest.Mock).mockResolvedValueOnce([
        room({ id: 'room-1', topics: [{ topic: topic() }, { topic: topic({ id: 'topic-2', name: 'Deadline Day' }) }] }),
      ]);
      (prisma.banterRoomMember.findMany as jest.Mock).mockResolvedValueOnce([]);

      const service = new BanterService(prisma, buildFeedMock());
      const result = await service.listRooms({}, 'viewer-1');

      expect(result.items[0].topics).toEqual([topic(), topic({ id: 'topic-2', name: 'Deadline Day' })]);
    });

    it('builds a nextCursor from the last kept row when a lookahead row exists', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findMany as jest.Mock).mockResolvedValueOnce([
        room({ id: 'room-1', name: 'Alpha' }),
        room({ id: 'room-2', name: 'Beta' }), // lookahead
      ]);
      (prisma.banterRoomMember.findMany as jest.Mock).mockResolvedValueOnce([]);

      const service = new BanterService(prisma, buildFeedMock());
      const result = await service.listRooms({ limit: 1 }, 'viewer-1');

      expect(result.items).toHaveLength(1);
      expect(result.nextCursor).toBe(encodeBanterRoomCursor({ name: 'Alpha', id: 'room-1' }));
    });

    it('rejects a malformed cursor with a 400', async () => {
      const prisma = buildPrismaMock();
      const service = new BanterService(prisma, buildFeedMock());
      await expect(service.listRooms({ cursor: 'not-base64-json' }, 'viewer-1')).rejects.toThrow();
    });
  });

  describe('getMyRooms', () => {
    it('returns the caller\'s joined rooms newest-joined-first, all joined:true, with a joinedAt cursor', async () => {
      const prisma = buildPrismaMock();
      const joinedAt = new Date('2026-09-01T10:00:00.000Z');
      (prisma.banterRoomMember.findMany as jest.Mock).mockResolvedValueOnce([
        { joinedAt, banterRoomId: 'room-1', banterRoom: room({ id: 'room-1' }) },
        { joinedAt, banterRoomId: 'room-0', banterRoom: room({ id: 'room-0' }) }, // lookahead
      ]);

      const service = new BanterService(prisma, buildFeedMock());
      const result = await service.getMyRooms('user-1', { limit: 1 });

      const args = (prisma.banterRoomMember.findMany as jest.Mock).mock.calls[0][0];
      expect(args.where).toEqual({ userId: 'user-1' });
      expect(args.orderBy).toEqual([{ joinedAt: 'desc' }, { banterRoomId: 'desc' }]);
      expect(result.items).toEqual([{ ...room({ id: 'room-1' }), joined: true }]);
      expect(result.nextCursor).toBe(encodeMyBantsCursor({ joinedAt, id: 'room-1' }));
    });

    it('applies a My Bants cursor as a strict "before this (joinedAt, banterRoomId)" filter', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoomMember.findMany as jest.Mock).mockResolvedValueOnce([]);
      const at = new Date('2026-09-01T10:00:00.000Z');
      const cursor = encodeMyBantsCursor({ joinedAt: at, id: 'room-5' });

      const service = new BanterService(prisma, buildFeedMock());
      await service.getMyRooms('user-1', { cursor });

      const where = (prisma.banterRoomMember.findMany as jest.Mock).mock.calls[0][0].where;
      expect(where).toEqual({
        userId: 'user-1',
        OR: [
          { joinedAt: { lt: at } },
          { joinedAt: at, banterRoomId: { lt: 'room-5' } },
        ],
      });
    });
  });

  describe('getRoomById', () => {
    it('404s for an unknown id', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findUnique as jest.Mock).mockResolvedValue(null);
      const service = new BanterService(prisma, buildFeedMock());
      await expect(service.getRoomById('nope', 'user-1')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('returns joined:true when a membership row exists for the caller, false otherwise', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findUnique as jest.Mock).mockResolvedValue(room());
      (prisma.banterRoomMember.findUnique as jest.Mock).mockResolvedValueOnce({ id: 'm-1' });
      const service = new BanterService(prisma, buildFeedMock());
      expect((await service.getRoomById('room-1', 'user-1')).joined).toBe(true);

      (prisma.banterRoomMember.findUnique as jest.Mock).mockResolvedValueOnce(null);
      expect((await service.getRoomById('room-1', 'user-2')).joined).toBe(false);
    });
  });

  describe('joinRoom', () => {
    it('404s for an unknown room, writing nothing', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findUnique as jest.Mock).mockResolvedValue(null);
      const service = new BanterService(prisma, buildFeedMock());
      await expect(service.joinRoom('user-1', 'nope')).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.banterRoomMember.create).not.toHaveBeenCalled();
    });

    it('creates the member row and increments memberCount in one transaction', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findUnique as jest.Mock)
        .mockResolvedValueOnce({ id: 'room-1', status: 'active' }) // assertRoomExists
        .mockResolvedValueOnce({ memberCount: 4 }); // currentMemberCount
      (prisma.banterRoomMember.create as jest.Mock).mockResolvedValue({});
      (prisma.banterRoom.update as jest.Mock).mockResolvedValue({});

      const service = new BanterService(prisma, buildFeedMock());
      const result = await service.joinRoom('user-1', 'room-1');

      expect(prisma.banterRoomMember.create).toHaveBeenCalledWith({
        data: { userId: 'user-1', banterRoomId: 'room-1' },
      });
      expect(prisma.banterRoom.update).toHaveBeenCalledWith({
        where: { id: 'room-1' },
        data: { memberCount: { increment: 1 } },
      });
      expect(result).toEqual({ roomId: 'room-1', joined: true, memberCount: 4 });
    });

    it('is idempotent — a P2002 on the member create is swallowed and memberCount is NOT touched again', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findUnique as jest.Mock)
        .mockResolvedValueOnce({ id: 'room-1', status: 'active' })
        .mockResolvedValueOnce({ memberCount: 1 });
      (prisma.banterRoomMember.create as jest.Mock).mockRejectedValue(p2002());

      const service = new BanterService(prisma, buildFeedMock());
      const result = await service.joinRoom('user-1', 'room-1');

      expect(prisma.banterRoom.update).not.toHaveBeenCalled();
      expect(result).toEqual({ roomId: 'room-1', joined: true, memberCount: 1 });
    });

    it('rethrows a non-P2002 error', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findUnique as jest.Mock).mockResolvedValueOnce({ id: 'room-1', status: 'active' });
      (prisma.banterRoomMember.create as jest.Mock).mockRejectedValue(new Error('boom'));
      const service = new BanterService(prisma, buildFeedMock());
      await expect(service.joinRoom('user-1', 'room-1')).rejects.toThrow('boom');
    });
  });

  describe('leaveRoom', () => {
    it('is a no-op success when the caller was never a member (never opens a transaction, never a 404)', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findUnique as jest.Mock)
        .mockResolvedValueOnce({ id: 'room-1', status: 'active' })
        .mockResolvedValueOnce({ memberCount: 2 });
      (prisma.banterRoomMember.findUnique as jest.Mock).mockResolvedValue(null);

      const service = new BanterService(prisma, buildFeedMock());
      const result = await service.leaveRoom('user-1', 'room-1');

      expect((prisma as unknown as { $transaction: jest.Mock }).$transaction).not.toHaveBeenCalled();
      expect(result).toEqual({ roomId: 'room-1', joined: false, memberCount: 2 });
    });

    it('deletes the member row and decrements memberCount with a gt:0 floor guard', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findUnique as jest.Mock)
        .mockResolvedValueOnce({ id: 'room-1', status: 'active' })
        .mockResolvedValueOnce({ memberCount: 1 });
      (prisma.banterRoomMember.findUnique as jest.Mock).mockResolvedValue({ id: 'm-1' });
      (prisma.banterRoomMember.delete as jest.Mock).mockResolvedValue({});
      (prisma.banterRoom.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

      const service = new BanterService(prisma, buildFeedMock());
      const result = await service.leaveRoom('user-1', 'room-1');

      expect(prisma.banterRoom.updateMany).toHaveBeenCalledWith({
        where: { id: 'room-1', memberCount: { gt: 0 } },
        data: { memberCount: { decrement: 1 } },
      });
      expect(result).toEqual({ roomId: 'room-1', joined: false, memberCount: 1 });
    });

    it('swallows a P2025 concurrent-delete race', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findUnique as jest.Mock)
        .mockResolvedValueOnce({ id: 'room-1', status: 'active' })
        .mockResolvedValueOnce({ memberCount: 0 });
      (prisma.banterRoomMember.findUnique as jest.Mock).mockResolvedValue({ id: 'm-1' });
      (prisma.banterRoomMember.delete as jest.Mock).mockRejectedValue(p2025());

      const service = new BanterService(prisma, buildFeedMock());
      const result = await service.leaveRoom('user-1', 'room-1');
      expect(result).toEqual({ roomId: 'room-1', joined: false, memberCount: 0 });
    });

    it('404s for an unknown room', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findUnique as jest.Mock).mockResolvedValue(null);
      const service = new BanterService(prisma, buildFeedMock());
      await expect(service.leaveRoom('user-1', 'nope')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('postToRoom', () => {
    it('404s for an unknown room before anything else', async () => {
      const prisma = buildPrismaMock();
      const feed = buildFeedMock();
      (prisma.banterRoom.findUnique as jest.Mock).mockResolvedValue(null);
      const service = new BanterService(prisma, feed);

      await expect(
        service.postToRoom('user-1', 'nope', { contentText: 'hi' }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.banterRoomMember.findUnique).not.toHaveBeenCalled();
      expect(feed.createPost).not.toHaveBeenCalled();
    });

    it('B-117: a non-member posts without joining (no membership read, no 403, memberCount untouched)', async () => {
      const prisma = buildPrismaMock();
      const feed = buildFeedMock();
      (prisma.banterRoom.findUnique as jest.Mock).mockResolvedValue({ id: 'room-1', status: 'active' });
      (feed.createPost as jest.Mock).mockResolvedValue({ id: 'post-1' });
      const service = new BanterService(prisma, feed);

      await expect(
        service.postToRoom('user-1', 'room-1', { contentText: 'hi' }),
      ).resolves.toEqual({ id: 'post-1' });
      expect(prisma.banterRoomMember.findUnique).not.toHaveBeenCalled();
      expect(prisma.banterRoomMember.create).not.toHaveBeenCalled();
      expect(prisma.banterRoom.update).not.toHaveBeenCalled();
      expect(feed.createPost).toHaveBeenCalledTimes(1);
    });

    it('delegates to FeedService.createPost with banterRoomId set', async () => {
      const prisma = buildPrismaMock();
      const feed = buildFeedMock();
      (prisma.banterRoom.findUnique as jest.Mock).mockResolvedValue({ id: 'room-1', status: 'active' });
      (feed.createPost as jest.Mock).mockResolvedValue({ id: 'post-1' });
      const service = new BanterService(prisma, feed);

      const result = await service.postToRoom('user-1', 'room-1', {
        contentText: 'up the arse',
        mediaIds: ['3f1b8c7e-6a53-4f0e-9d77-2f6f6f0a1b11'],
      });

      expect(feed.createPost).toHaveBeenCalledWith('user-1', {
        contentText: 'up the arse',
        mediaIds: ['3f1b8c7e-6a53-4f0e-9d77-2f6f6f0a1b11'],
        banterRoomId: 'room-1',
      });
      expect(result).toEqual({ id: 'post-1' });
    });
  });

  describe('getRoomFeed', () => {
    it('forwards to FeedService.getBanterRoomFeed', async () => {
      const prisma = buildPrismaMock();
      const feed = buildFeedMock();
      (feed.getBanterRoomFeed as jest.Mock).mockResolvedValue({ items: [], nextCursor: null });
      const service = new BanterService(prisma, feed);

      await service.getRoomFeed('room-1', 'user-1', { limit: 10 });
      expect(feed.getBanterRoomFeed).toHaveBeenCalledWith('room-1', 'user-1', { limit: 10 });
    });
  });

  // ---------- Topics (sprint-3/banter-room-topics, Decision Log #276) ----------

  describe('attachTopics', () => {
    it('404s for an unknown room, writing nothing', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findUnique as jest.Mock).mockResolvedValue(null);
      const service = new BanterService(prisma, buildFeedMock());

      await expect(
        service.attachTopics('user-1', 'nope', { names: ['Transfers'] }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.banterRoom.findUniqueOrThrow).not.toHaveBeenCalled();
      expect(prisma.topic.upsert).not.toHaveBeenCalled();
    });

    it('403s when the caller is not the room creator (existence settled first)', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findUnique as jest.Mock).mockResolvedValue({ id: 'room-1', status: 'active' });
      (prisma.banterRoom.findUniqueOrThrow as jest.Mock).mockResolvedValue({
        createdBy: 'someone-else',
      });
      const service = new BanterService(prisma, buildFeedMock());

      await expect(
        service.attachTopics('user-1', 'room-1', { names: ['Transfers'] }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.topic.upsert).not.toHaveBeenCalled();
    });

    it('upserts the Topic by its normalized name and upserts the join row, returning the room\'s full current topics', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findUnique as jest.Mock).mockResolvedValue({ id: 'room-1', status: 'active' });
      (prisma.banterRoom.findUniqueOrThrow as jest.Mock).mockResolvedValue({ createdBy: 'user-1' });
      (prisma.topic.upsert as jest.Mock).mockResolvedValue(topic({ id: 'topic-9', name: 'Transfers' }));
      (prisma.banterRoomTopic.upsert as jest.Mock).mockResolvedValue({});
      (prisma.banterRoomTopic.findMany as jest.Mock).mockResolvedValue([
        { topic: topic({ id: 'topic-9', name: 'Transfers' }) },
      ]);

      const service = new BanterService(prisma, buildFeedMock());
      const result = await service.attachTopics('user-1', 'room-1', { names: ['Transfers'] });

      // upsert, never create/findUnique — see banter.service.ts's own
      // comment on why a create-then-catch-and-recover design on a
      // shared transaction is unsafe (a real bug this file's e2e suite
      // caught, fixed here).
      expect(prisma.topic.upsert).toHaveBeenCalledWith({
        where: { nameNormalized: 'transfers' },
        create: { name: 'Transfers', nameNormalized: 'transfers' },
        update: { name: 'Transfers' },
        select: expect.objectContaining({ id: true, name: true }),
      });
      expect(prisma.banterRoomTopic.upsert).toHaveBeenCalledWith({
        where: { banterRoomId_topicId: { banterRoomId: 'room-1', topicId: 'topic-9' } },
        create: { banterRoomId: 'room-1', topicId: 'topic-9' },
        update: {},
      });
      expect(result).toEqual({
        roomId: 'room-1',
        topics: [topic({ id: 'topic-9', name: 'Transfers' })],
      });
    });

    it('normalizes case/whitespace before upserting — different input, same normalized key', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findUnique as jest.Mock).mockResolvedValue({ id: 'room-1', status: 'active' });
      (prisma.banterRoom.findUniqueOrThrow as jest.Mock).mockResolvedValue({ createdBy: 'user-1' });
      (prisma.topic.upsert as jest.Mock).mockResolvedValue(topic({ id: 'topic-1', name: 'Transfers' }));
      (prisma.banterRoomTopic.upsert as jest.Mock).mockResolvedValue({});
      (prisma.banterRoomTopic.findMany as jest.Mock).mockResolvedValue([]);

      const service = new BanterService(prisma, buildFeedMock());
      await service.attachTopics('user-1', 'room-1', { names: ['  TRANSFERS  '] });

      expect(prisma.topic.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ where: { nameNormalized: 'transfers' } }),
      );
    });

    // A real bug, found by test/banter.e2e-spec.ts against real Postgres
    // (not by this mocked suite, which can't reproduce genuine Postgres
    // transaction-abort semantics) and fixed by retrying the WHOLE
    // per-name transaction, not by catching-and-recovering inside it.
    it('retries the whole per-name transaction on a genuine concurrent-write race (P2002), and succeeds', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findUnique as jest.Mock).mockResolvedValue({ id: 'room-1', status: 'active' });
      (prisma.banterRoom.findUniqueOrThrow as jest.Mock).mockResolvedValue({ createdBy: 'user-1' });
      (prisma.topic.upsert as jest.Mock)
        .mockRejectedValueOnce(p2002())
        .mockResolvedValueOnce(topic({ id: 'topic-1', name: 'Transfers' }));
      (prisma.banterRoomTopic.upsert as jest.Mock).mockResolvedValue({});
      (prisma.banterRoomTopic.findMany as jest.Mock).mockResolvedValue([]);

      const service = new BanterService(prisma, buildFeedMock());
      await service.attachTopics('user-1', 'room-1', { names: ['Transfers'] });

      expect(prisma.topic.upsert).toHaveBeenCalledTimes(2);
    });

    it('gives up after 3 retries and rethrows a persistent P2002 (4 attempts total)', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findUnique as jest.Mock).mockResolvedValue({ id: 'room-1', status: 'active' });
      (prisma.banterRoom.findUniqueOrThrow as jest.Mock).mockResolvedValue({ createdBy: 'user-1' });
      (prisma.topic.upsert as jest.Mock).mockRejectedValue(p2002());

      const service = new BanterService(prisma, buildFeedMock());
      await expect(
        service.attachTopics('user-1', 'room-1', { names: ['Transfers'] }),
      ).rejects.toBeInstanceOf(Prisma.PrismaClientKnownRequestError);
      expect(prisma.topic.upsert).toHaveBeenCalledTimes(4); // initial + 3 retries
    });

    it('rethrows a non-P2002 error immediately, without retrying', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findUnique as jest.Mock).mockResolvedValue({ id: 'room-1', status: 'active' });
      (prisma.banterRoom.findUniqueOrThrow as jest.Mock).mockResolvedValue({ createdBy: 'user-1' });
      (prisma.topic.upsert as jest.Mock).mockRejectedValue(new Error('boom'));

      const service = new BanterService(prisma, buildFeedMock());
      await expect(
        service.attachTopics('user-1', 'room-1', { names: ['Transfers'] }),
      ).rejects.toThrow('boom');
      expect(prisma.topic.upsert).toHaveBeenCalledTimes(1);
    });

    it('processes multiple names in one call, upserting each independently', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findUnique as jest.Mock).mockResolvedValue({ id: 'room-1', status: 'active' });
      (prisma.banterRoom.findUniqueOrThrow as jest.Mock).mockResolvedValue({ createdBy: 'user-1' });
      (prisma.topic.upsert as jest.Mock)
        .mockResolvedValueOnce(topic({ id: 'topic-1', name: 'Transfers' }))
        .mockResolvedValueOnce(topic({ id: 'topic-2', name: 'Deadline Day' }));
      (prisma.banterRoomTopic.upsert as jest.Mock).mockResolvedValue({});
      (prisma.banterRoomTopic.findMany as jest.Mock).mockResolvedValue([]);

      const service = new BanterService(prisma, buildFeedMock());
      await service.attachTopics('user-1', 'room-1', { names: ['Transfers', 'Deadline Day'] });

      expect(prisma.banterRoomTopic.upsert).toHaveBeenCalledTimes(2);
      expect(prisma.banterRoomTopic.upsert).toHaveBeenNthCalledWith(1, {
        where: { banterRoomId_topicId: { banterRoomId: 'room-1', topicId: 'topic-1' } },
        create: { banterRoomId: 'room-1', topicId: 'topic-1' },
        update: {},
      });
      expect(prisma.banterRoomTopic.upsert).toHaveBeenNthCalledWith(2, {
        where: { banterRoomId_topicId: { banterRoomId: 'room-1', topicId: 'topic-2' } },
        create: { banterRoomId: 'room-1', topicId: 'topic-2' },
        update: {},
      });
    });
  });

  describe('detachTopic', () => {
    it('404s for an unknown room, touching nothing', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findUnique as jest.Mock).mockResolvedValue(null);
      const service = new BanterService(prisma, buildFeedMock());

      await expect(service.detachTopic('user-1', 'nope', 't-1')).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.topic.findUnique).not.toHaveBeenCalled();
      expect(prisma.banterRoomTopic.deleteMany).not.toHaveBeenCalled();
    });

    it('403s a non-creator (existence settled first) before the topic is even looked up', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findUnique as jest.Mock).mockResolvedValue({ id: 'room-1', status: 'active' });
      (prisma.banterRoom.findUniqueOrThrow as jest.Mock).mockResolvedValue({ createdBy: 'someone-else' });
      const service = new BanterService(prisma, buildFeedMock());

      await expect(service.detachTopic('user-1', 'room-1', 't-1')).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.topic.findUnique).not.toHaveBeenCalled();
      expect(prisma.banterRoomTopic.deleteMany).not.toHaveBeenCalled();
    });

    it('404s for a topic id that matches no Topic, deleting nothing', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findUnique as jest.Mock).mockResolvedValue({ id: 'room-1', status: 'active' });
      (prisma.banterRoom.findUniqueOrThrow as jest.Mock).mockResolvedValue({ createdBy: 'user-1' });
      (prisma.topic.findUnique as jest.Mock).mockResolvedValue(null);
      const service = new BanterService(prisma, buildFeedMock());

      await expect(service.detachTopic('user-1', 'room-1', 'garbage')).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.banterRoomTopic.deleteMany).not.toHaveBeenCalled();
    });

    it('deletes only the junction row for this room and topic, never the Topic', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findUnique as jest.Mock).mockResolvedValue({ id: 'room-1', status: 'active' });
      (prisma.banterRoom.findUniqueOrThrow as jest.Mock).mockResolvedValue({ createdBy: 'user-1' });
      (prisma.topic.findUnique as jest.Mock).mockResolvedValue({ id: 't-1' });
      (prisma.banterRoomTopic.deleteMany as jest.Mock).mockResolvedValue({ count: 1 });
      const service = new BanterService(prisma, buildFeedMock());

      await expect(service.detachTopic('user-1', 'room-1', 't-1')).resolves.toBeUndefined();
      expect(prisma.banterRoomTopic.deleteMany).toHaveBeenCalledWith({
        where: { banterRoomId: 'room-1', topicId: 't-1' },
      });
      expect((prisma.topic as unknown as Record<string, jest.Mock>).delete).toBeUndefined();
    });

    it('is a no-op success when the topic exists but is not attached (count 0)', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findUnique as jest.Mock).mockResolvedValue({ id: 'room-1', status: 'active' });
      (prisma.banterRoom.findUniqueOrThrow as jest.Mock).mockResolvedValue({ createdBy: 'user-1' });
      (prisma.topic.findUnique as jest.Mock).mockResolvedValue({ id: 't-1' });
      (prisma.banterRoomTopic.deleteMany as jest.Mock).mockResolvedValue({ count: 0 });
      const service = new BanterService(prisma, buildFeedMock());

      await expect(service.detachTopic('user-1', 'room-1', 't-1')).resolves.toBeUndefined();
    });
  });

  describe('updateRoomStatus (Decision Log #357)', () => {
    it('404s for an unknown room, writing nothing', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findUnique as jest.Mock).mockResolvedValue(null);
      const service = new BanterService(prisma, buildFeedMock());

      await expect(service.updateRoomStatus('user-1', 'nope', { status: 'inactive' })).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(prisma.banterRoom.updateMany).not.toHaveBeenCalled();
    });

    it('403s when the caller is not the room creator, writing nothing', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findUnique as jest.Mock).mockResolvedValue({ id: 'room-1', status: 'active' });
      (prisma.banterRoom.findUniqueOrThrow as jest.Mock).mockResolvedValue({ createdBy: 'someone-else' });
      const service = new BanterService(prisma, buildFeedMock());

      await expect(service.updateRoomStatus('user-1', 'room-1', { status: 'inactive' })).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(prisma.banterRoom.updateMany).not.toHaveBeenCalled();
    });

    it('the creator sets the status and gets the room back', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findUnique as jest.Mock)
        .mockResolvedValueOnce({ id: 'room-1', status: 'active' })
        .mockResolvedValueOnce({
          id: 'room-1',
          name: 'Room',
          scopeType: 'topic',
          scopeRef: null,
          scopeName: null,
          createdBy: 'user-1',
          status: 'inactive',
          memberCount: 1,
          topics: [],
        });
      (prisma.banterRoom.findUniqueOrThrow as jest.Mock).mockResolvedValue({ createdBy: 'user-1' });
      (prisma.banterRoom.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
      const service = new BanterService(prisma, buildFeedMock());

      const result = await service.updateRoomStatus('user-1', 'room-1', { status: 'inactive' });

      expect(prisma.banterRoom.updateMany).toHaveBeenCalledWith({
        where: { id: 'room-1' },
        data: { status: 'inactive' },
      });
      expect(result.status).toBe('inactive');
    });
  });

  // backend/room-staff-reactivation (Decision Log #515): the creator's controls need an ACTIVE creator account.
  // Same 403 a non-creator gets, for every control (status, attach topic, detach topic), whatever the reason.
  describe('creator controls need an active creator account (Decision Log #515)', () => {
    const controls: Array<[string, (service: BanterService) => Promise<unknown>]> = [
      ['updateRoomStatus', (service) => service.updateRoomStatus('user-1', 'room-1', { status: 'inactive' })],
      ['attachTopics', (service) => service.attachTopics('user-1', 'room-1', { names: ['Transfers'] })],
      ['detachTopic', (service) => service.detachTopic('user-1', 'room-1', 't-1')],
    ];

    it.each(['deleted', 'suspended', 'deactivated', 'pending_deletion'])(
      'refuses the creator whose account is %s, for every control, writing nothing',
      async (accountStatus) => {
        for (const [, run] of controls) {
          const prisma = buildPrismaMock();
          (prisma.banterRoom.findUnique as jest.Mock).mockResolvedValue({ id: 'room-1', status: 'active' });
          (prisma.banterRoom.findUniqueOrThrow as jest.Mock).mockResolvedValue({ createdBy: 'user-1' });
          (prisma.user.findUnique as jest.Mock).mockResolvedValue({ accountStatus });
          const service = new BanterService(prisma, buildFeedMock());

          await expect(run(service)).rejects.toBeInstanceOf(ForbiddenException);
          expect(prisma.banterRoom.updateMany).not.toHaveBeenCalled();
          expect(prisma.topic.upsert).not.toHaveBeenCalled();
          expect(prisma.banterRoomTopic.deleteMany).not.toHaveBeenCalled();
        }
      },
    );

    it('refuses when the creator row is gone (a dangling createdBy), the same 403 and message as a non-creator', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findUnique as jest.Mock).mockResolvedValue({ id: 'room-1', status: 'active' });
      (prisma.banterRoom.findUniqueOrThrow as jest.Mock).mockResolvedValue({ createdBy: 'user-1' });
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);
      const service = new BanterService(prisma, buildFeedMock());
      const gone = await service
        .updateRoomStatus('user-1', 'room-1', { status: 'inactive' })
        .then(() => undefined as unknown as ForbiddenException, (e: ForbiddenException) => e);

      (prisma.banterRoom.findUniqueOrThrow as jest.Mock).mockResolvedValue({ createdBy: 'someone-else' });
      const other = await service
        .updateRoomStatus('user-1', 'room-1', { status: 'inactive' })
        .then(() => undefined as unknown as ForbiddenException, (e: ForbiddenException) => e);

      expect(gone).toBeInstanceOf(ForbiddenException);
      expect(gone.getResponse()).toEqual(other.getResponse());
    });

    it('does not look the creator up for a caller who is not the creator', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findUnique as jest.Mock).mockResolvedValue({ id: 'room-1', status: 'active' });
      (prisma.banterRoom.findUniqueOrThrow as jest.Mock).mockResolvedValue({ createdBy: 'someone-else' });
      const service = new BanterService(prisma, buildFeedMock());

      await expect(service.updateRoomStatus('user-1', 'room-1', { status: 'inactive' })).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it('an active creator still passes the guard', async () => {
      const prisma = buildPrismaMock();
      (prisma.banterRoom.findUnique as jest.Mock).mockResolvedValue({ id: 'room-1', status: 'active' });
      (prisma.banterRoom.findUniqueOrThrow as jest.Mock).mockResolvedValue({ createdBy: 'user-1' });
      (prisma.banterRoom.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
      const service = new BanterService(prisma, buildFeedMock());

      await service.updateRoomStatus('user-1', 'room-1', { status: 'inactive' }).catch(() => undefined);
      expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { id: 'user-1' }, select: { accountStatus: true } });
      expect(prisma.banterRoom.updateMany).toHaveBeenCalled();
    });
  });

  describe('listTopics', () => {
    it('orders alphabetically by name asc, id asc', async () => {
      const prisma = buildPrismaMock();
      (prisma.topic.findMany as jest.Mock).mockResolvedValueOnce([
        topic({ id: 'topic-1', name: 'Alpha' }),
        topic({ id: 'topic-2', name: 'Beta' }),
      ]);

      const service = new BanterService(prisma, buildFeedMock());
      const result = await service.listTopics({});

      const callArgs = (prisma.topic.findMany as jest.Mock).mock.calls[0][0];
      expect(callArgs.orderBy).toEqual([{ name: 'asc' }, { id: 'asc' }]);
      expect(result.items).toEqual([
        topic({ id: 'topic-1', name: 'Alpha' }),
        topic({ id: 'topic-2', name: 'Beta' }),
      ]);
      expect(result.nextCursor).toBeNull();
    });

    it('applies a (name,id) cursor filter and builds a nextCursor from the last kept row', async () => {
      const prisma = buildPrismaMock();
      const cursor = encodeBanterRoomCursor({ name: 'Alpha', id: 'topic-1' });
      (prisma.topic.findMany as jest.Mock).mockResolvedValueOnce([
        topic({ id: 'topic-2', name: 'Beta' }),
        topic({ id: 'topic-3', name: 'Gamma' }), // lookahead
      ]);

      const service = new BanterService(prisma, buildFeedMock());
      const result = await service.listTopics({ cursor, limit: 1 });

      const where = (prisma.topic.findMany as jest.Mock).mock.calls[0][0].where;
      expect(where).toEqual({
        AND: [{ OR: [{ name: { gt: 'Alpha' } }, { name: 'Alpha', id: { gt: 'topic-1' } }] }],
      });
      expect(result.items).toHaveLength(1);
      expect(result.nextCursor).toBe(encodeBanterRoomCursor({ name: 'Beta', id: 'topic-2' }));
    });

    it('rejects a malformed cursor with a 400', async () => {
      const prisma = buildPrismaMock();
      const service = new BanterService(prisma, buildFeedMock());
      await expect(service.listTopics({ cursor: 'not-base64-json' })).rejects.toThrow();
    });
  });
});

describe('BanterService: a room that is not active (members are read-only)', () => {
  function inactiveRoom() {
    const prisma = buildPrismaMock();
    (prisma.banterRoom.findUnique as jest.Mock).mockResolvedValue({ id: 'room-1', status: 'inactive' });
    (prisma.banterRoom.findUniqueOrThrow as jest.Mock).mockResolvedValue({ createdBy: 'user-1' });
    const feed = buildFeedMock();
    return { prisma, feed, service: new BanterService(prisma, feed) };
  }

  it('refuses joining with a 403 and a plain message, writing nothing', async () => {
    const { prisma, service } = inactiveRoom();
    const err = await service.joinRoom('user-1', 'room-1').catch((e) => e);
    expect(err).toBeInstanceOf(ForbiddenException);
    expect(err.message).toMatch(/not active/i);
    expect(prisma.banterRoomMember.create).not.toHaveBeenCalled();
  });

  it('refuses posting with a 403 and creates no post', async () => {
    const { feed, service } = inactiveRoom();
    await expect(service.postToRoom('user-1', 'room-1', { contentText: 'hello' } as never)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(feed.createPost).not.toHaveBeenCalled();
  });

  it('refuses adding topics, even for the creator', async () => {
    const { prisma, service } = inactiveRoom();
    await expect(service.attachTopics('user-1', 'room-1', { topics: ['Transfers'] } as never)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(prisma.topic.upsert).not.toHaveBeenCalled();
  });

  it('refuses removing topics, even for the creator', async () => {
    const { prisma, service } = inactiveRoom();
    (prisma.topic.findUnique as jest.Mock).mockResolvedValue({ id: 't1' });
    await expect(service.detachTopic('user-1', 'room-1', 't1')).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.banterRoomTopic.deleteMany).not.toHaveBeenCalled();
  });

  it('still answers a missing room with the usual 404', async () => {
    const prisma = buildPrismaMock();
    (prisma.banterRoom.findUnique as jest.Mock).mockResolvedValue(null);
    const service = new BanterService(prisma, buildFeedMock());
    await expect(service.joinRoom('user-1', 'nope')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('does not change reading: the room feed is forwarded as before', async () => {
    const { feed, service } = inactiveRoom();
    await service.getRoomFeed('room-1', 'user-1', {} as never);
    expect(feed.getBanterRoomFeed).toHaveBeenCalled();
  });

  it('leaving an inactive room still works', async () => {
    const { prisma, service } = inactiveRoom();
    (prisma.banterRoomMember.findUnique as jest.Mock).mockResolvedValue(null);
    (prisma.banterRoom.findUnique as jest.Mock).mockResolvedValue({ id: 'room-1', status: 'inactive', memberCount: 2 });
    await expect(service.leaveRoom('user-1', 'room-1')).resolves.toMatchObject({ joined: false });
  });
});
