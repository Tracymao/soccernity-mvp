import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { encodeFixtureCursor, encodeTeamCursor } from './cursor.util';
import { GrassrootsService } from './grassroots.service';

function buildPrismaMock() {
  const prisma = {
    grassrootsTeam: {
      create: jest.fn(),
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
    },
    grassrootsTeamMember: { deleteMany: jest.fn() },
    // TRN-2A: a team's tournament entries (refuse delete while in play, delete with the team, withdraw on reclaim).
    tournamentEntry: { findFirst: jest.fn().mockResolvedValue(null), findMany: jest.fn().mockResolvedValue([]), deleteMany: jest.fn(), updateMany: jest.fn() },
    tournamentPlayer: { findMany: jest.fn().mockResolvedValue([]), deleteMany: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
    // TRN-4A: a team in a match cannot be deleted; sheet rows and goals are detached before players go.
    tournamentMatch: { findFirst: jest.fn().mockResolvedValue(null) },
    tournamentMatchPlayer: { deleteMany: jest.fn() },
    tournamentMatchGoal: { updateMany: jest.fn() },
    // TRN-3D1: deleteAgeProofObjects asks the evidence rule (no record here, so nothing is held).
    suspectedIllegalMedia: { findMany: jest.fn().mockResolvedValue([]) },
    postMediaDeferredDeletion: { createMany: jest.fn() },
    // The team delete records who removed it, in the same transaction.
    adminActionLog: { create: jest.fn().mockResolvedValue({}) },
    fixture: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      update: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    result: {
      create: jest.fn(),
    },
    // B-197 (Decision Log #411 item 5): the notification triggers check for a Block
    // between actor and recipient inside their transaction.
    block: {
      findFirst: jest.fn().mockResolvedValue(null),
    },
    notification: {
      create: jest.fn(),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    // Pre-publication sensitive-content screen: a flagged-and-confirmed
    // submission is logged to the Moderation Queue (Report) in-transaction.
    report: {
      create: jest.fn(),
    },
    // backend/team-organiser-flag — createTeam now flips
    // User.isTeamOrganiser inside the same transaction as the team row.
    user: {
      update: jest.fn(),
      // The creator is an adult unless a test says otherwise (createTeam refuses an under-18).
      findUnique: jest.fn().mockResolvedValue({ isMinor: false }),
    },
    $executeRaw: jest.fn(),
  } as unknown as PrismaService;

  // Interactive-transaction mock: invoke the callback with the same mock
  // object standing in for `tx`, so normal await/throw control flow
  // behaves like a real transaction — same shape as clubs.service.spec.ts.
  (prisma as unknown as { $transaction: jest.Mock }).$transaction = jest.fn(
    (fn: (tx: unknown) => unknown) => fn(prisma),
  );

  return prisma;
}

const P2002 = new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
  code: 'P2002',
  clientVersion: 'test',
});

describe('GrassrootsService', () => {
  // ---------- Teams ----------

  describe('createTeam', () => {
    const DTO = { name: 'Hackney Wick FC', city: 'London', leagueType: 'informal' } as const;
    const LIVE = { id: 't-9', name: 'Hackney Wick FC', city: 'London', leagueType: 'informal', createdById: 'someone-else', verified: false };
    const DORMANT = { ...LIVE, createdById: null };

    it('refuses an under-18 caller with a 403 and writes nothing, for a new team and for a takeover alike', async () => {
      for (const existing of [[], [DORMANT]]) {
        const prisma = buildPrismaMock();
        (prisma.user.findUnique as jest.Mock).mockResolvedValue({ isMinor: true });
        (prisma.grassrootsTeam.findMany as jest.Mock).mockResolvedValue(existing);
        await expect(new GrassrootsService(prisma).createTeam('user-1', DTO)).rejects.toBeInstanceOf(ForbiddenException);
        expect(prisma.$transaction).not.toHaveBeenCalled();
        expect(prisma.grassrootsTeam.create).not.toHaveBeenCalled();
        expect(prisma.grassrootsTeam.updateMany).not.toHaveBeenCalled();
        expect(prisma.user.update).not.toHaveBeenCalled();
      }
    });

    it('refuses a caller whose account cannot be found', async () => {
      const prisma = buildPrismaMock();
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);
      await expect(new GrassrootsService(prisma).createTeam('user-1', DTO)).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('creates a team with createdById = the caller (never the body), and passes name/city/leagueType through', async () => {
      const prisma = buildPrismaMock();
      const created = { id: 't-1', name: 'Hackney Wick FC', city: 'London', leagueType: 'informal', createdById: 'user-1', verified: false };
      (prisma.grassrootsTeam.create as jest.Mock).mockResolvedValue(created);

      const service = new GrassrootsService(prisma);
      const result = await service.createTeam('user-1', DTO);

      expect((prisma.grassrootsTeam.create as jest.Mock).mock.calls[0][0].data).toEqual({
        name: 'Hackney Wick FC',
        city: 'London',
        leagueType: 'informal',
        createdById: 'user-1',
      });
      expect(result).toEqual({ ...created, reclaimed: false });
    });

    it('matches existing teams on trimmed, case-insensitive name + city, under an advisory lock', async () => {
      const prisma = buildPrismaMock();
      (prisma.grassrootsTeam.create as jest.Mock).mockResolvedValue({});

      const service = new GrassrootsService(prisma);
      await service.createTeam('user-1', { name: '  Hackney Wick FC ', city: ' London', leagueType: 'informal' });

      expect((prisma.grassrootsTeam.findMany as jest.Mock).mock.calls[0][0].where).toEqual({
        name: { equals: 'Hackney Wick FC', mode: 'insensitive' },
        city: { equals: 'London', mode: 'insensitive' },
      });
      expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
      // the trimmed values are what get stored
      expect((prisma.grassrootsTeam.create as jest.Mock).mock.calls[0][0].data.name).toBe('Hackney Wick FC');
    });

    it('never selects the organiser\'s nested User / email on the response', async () => {
      const prisma = buildPrismaMock();
      (prisma.grassrootsTeam.create as jest.Mock).mockResolvedValue({});

      const service = new GrassrootsService(prisma);
      await service.createTeam('user-1', { name: 'AA', city: 'BB', leagueType: 'school' });

      const select = (prisma.grassrootsTeam.create as jest.Mock).mock.calls[0][0].select;
      expect(select).not.toHaveProperty('createdBy');
      expect(select).not.toHaveProperty('email');
      expect(select).toEqual({ id: true, name: true, city: true, leagueType: true, createdById: true, verified: true });
    });

    it('flips User.isTeamOrganiser to true for the caller, in the same transaction as the team row', async () => {
      const prisma = buildPrismaMock();
      (prisma.grassrootsTeam.create as jest.Mock).mockResolvedValue({});

      const service = new GrassrootsService(prisma);
      await service.createTeam('user-1', DTO);

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { isTeamOrganiser: true },
      });
    });

    it('409s on a match whose organiser is live — no create, no reassignment, no organiser flag', async () => {
      const prisma = buildPrismaMock();
      (prisma.grassrootsTeam.findMany as jest.Mock).mockResolvedValue([LIVE]);

      const service = new GrassrootsService(prisma);
      await expect(service.createTeam('user-1', DTO)).rejects.toBeInstanceOf(ConflictException);

      expect(prisma.grassrootsTeam.create).not.toHaveBeenCalled();
      expect(prisma.grassrootsTeam.updateMany).not.toHaveBeenCalled();
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('409s when the caller already organises the matching team (same rule, no special case)', async () => {
      const prisma = buildPrismaMock();
      (prisma.grassrootsTeam.findMany as jest.Mock).mockResolvedValue([{ ...LIVE, createdById: 'user-1' }]);

      const service = new GrassrootsService(prisma);
      await expect(service.createTeam('user-1', DTO)).rejects.toBeInstanceOf(ConflictException);
    });

    it('409s if any match is live even when another match is dormant (legacy duplicates)', async () => {
      const prisma = buildPrismaMock();
      (prisma.grassrootsTeam.findMany as jest.Mock).mockResolvedValue([DORMANT, LIVE]);

      const service = new GrassrootsService(prisma);
      await expect(service.createTeam('user-1', DTO)).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.grassrootsTeam.updateMany).not.toHaveBeenCalled();
    });

    it('reassigns a DORMANT match to the caller instead of creating a duplicate, and says so', async () => {
      const prisma = buildPrismaMock();
      (prisma.grassrootsTeam.findMany as jest.Mock).mockResolvedValue([DORMANT]);
      (prisma.grassrootsTeam.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

      const service = new GrassrootsService(prisma);
      const result = await service.createTeam('user-1', { ...DTO, leagueType: 'school' });

      expect(prisma.grassrootsTeam.create).not.toHaveBeenCalled();
      expect(prisma.grassrootsTeam.updateMany).toHaveBeenCalledWith({
        where: { id: 't-9', createdById: null },
        data: { createdById: 'user-1' },
      });
      expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: 'user-1' }, data: { isTeamOrganiser: true } });
      // existing team data is kept, the request's leagueType is ignored
      expect(result).toMatchObject({ id: 't-9', createdById: 'user-1', leagueType: 'informal', reclaimed: true });
      expect(result.message).toMatch(/no organiser/);
    });

    it('TRN-2A: taking over a dormant team withdraws the previous organiser’s entries in a tournament that has not started', async () => {
      const prisma = buildPrismaMock();
      (prisma.grassrootsTeam.findMany as jest.Mock).mockResolvedValue([DORMANT]);
      (prisma.grassrootsTeam.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
      (prisma.tournamentEntry.findMany as jest.Mock).mockResolvedValue([{ id: 'e-1' }]);

      await new GrassrootsService(prisma).createTeam('user-1', DTO);

      expect(prisma.tournamentEntry.findMany).toHaveBeenCalledWith({
        where: {
          teamId: 't-9',
          status: { in: ['submitted', 'approved'] },
          tournament: { is: { status: { in: ['draft', 'open'] } } },
          // TRN-4A: an entry named in a match that is not cancelled stays, like an entry in a running tournament.
          homeMatches: { none: { status: { not: 'cancelled' } } },
          awayMatches: { none: { status: { not: 'cancelled' } } },
        },
        select: { id: true },
      });
      expect(prisma.tournamentEntry.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ['e-1'] }, status: { in: ['submitted', 'approved'] } },
        data: { status: 'withdrawn' },
      });
      // TRN-3D1: the players on the withdrawn entry are released in the same transaction.
      expect(prisma.tournamentPlayer.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ emergencyPhone: null, guardianPhone: null, consentTokenHash: null }) }),
      );
      // never deleted, and a running tournament's entry is outside that filter
      expect(prisma.tournamentEntry.deleteMany).not.toHaveBeenCalled();
    });

    it('TRN-2A: a brand-new team, and a refused takeover, touch no tournament entry', async () => {
      const prisma = buildPrismaMock();
      (prisma.grassrootsTeam.create as jest.Mock).mockResolvedValue({});
      await new GrassrootsService(prisma).createTeam('user-1', DTO);
      (prisma.grassrootsTeam.findMany as jest.Mock).mockResolvedValue([DORMANT]);
      (prisma.grassrootsTeam.updateMany as jest.Mock).mockResolvedValue({ count: 0 });
      await expect(new GrassrootsService(prisma).createTeam('user-1', DTO)).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.tournamentEntry.updateMany).not.toHaveBeenCalled();
    });

    it('409s if a concurrent claimant wins the dormant team first (guarded updateMany matches 0 rows)', async () => {
      const prisma = buildPrismaMock();
      (prisma.grassrootsTeam.findMany as jest.Mock).mockResolvedValue([DORMANT]);
      (prisma.grassrootsTeam.updateMany as jest.Mock).mockResolvedValue({ count: 0 });

      const service = new GrassrootsService(prisma);
      await expect(service.createTeam('user-1', DTO)).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });
  });

  describe('deleteDormantTeam', () => {
    const row = (over: object = {}) => ({
      id: 't-1',
      createdById: null,
      _count: { fixturesHome: 0, fixturesAway: 0 },
      ...over,
    });

    it('deletes a dormant team with no fixtures', async () => {
      const prisma = buildPrismaMock();
      (prisma.grassrootsTeam.findUnique as jest.Mock).mockResolvedValue(row());
      (prisma.grassrootsTeam.deleteMany as jest.Mock).mockResolvedValue({ count: 1 });

      await new GrassrootsService(prisma).deleteDormantTeam('t-1', 'admin-1');

      expect(prisma.grassrootsTeam.deleteMany).toHaveBeenCalledWith({ where: { id: 't-1', createdById: null } });
    });

    it('records who deleted it, in the same transaction, after the team row is gone', async () => {
      const prisma = buildPrismaMock();
      (prisma.grassrootsTeam.findUnique as jest.Mock).mockResolvedValue(row({ name: 'Park Rangers' }));
      (prisma.grassrootsTeam.deleteMany as jest.Mock).mockResolvedValue({ count: 1 });

      await new GrassrootsService(prisma).deleteDormantTeam('t-1', 'admin-1');

      expect(prisma.adminActionLog.create).toHaveBeenCalledTimes(1);
      expect(prisma.adminActionLog.create).toHaveBeenCalledWith({
        data: { adminId: 'admin-1', action: 'grassroots_team.deleted', targetType: 'grassroots_team', targetId: 't-1', notes: 'name "Park Rangers"' },
      });
      expect((prisma.grassrootsTeam.deleteMany as jest.Mock).mock.invocationCallOrder[0]).toBeLessThan(
        (prisma.adminActionLog.create as jest.Mock).mock.invocationCallOrder[0],
      );
    });

    it('records nothing when the delete is refused (live team, fixtures, or a lost race)', async () => {
      const prisma = buildPrismaMock();
      (prisma.grassrootsTeam.findUnique as jest.Mock).mockResolvedValue(row({ createdById: 'someone' }));
      await expect(new GrassrootsService(prisma).deleteDormantTeam('t-1', 'admin-1')).rejects.toBeInstanceOf(ConflictException);
      (prisma.grassrootsTeam.findUnique as jest.Mock).mockResolvedValue(row());
      (prisma.grassrootsTeam.deleteMany as jest.Mock).mockResolvedValue({ count: 0 });
      await expect(new GrassrootsService(prisma).deleteDormantTeam('t-1', 'admin-1')).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.adminActionLog.create).not.toHaveBeenCalled();
    });

    it('TRN-2A: deletes the team’s tournament entries with it, before the team row (RESTRICT foreign key)', async () => {
      const prisma = buildPrismaMock();
      (prisma.grassrootsTeam.findUnique as jest.Mock).mockResolvedValue(row());
      (prisma.grassrootsTeam.deleteMany as jest.Mock).mockResolvedValue({ count: 1 });

      await new GrassrootsService(prisma).deleteDormantTeam('t-1', 'admin-1');

      expect(prisma.tournamentEntry.deleteMany).toHaveBeenCalledWith({ where: { teamId: 't-1' } });
      // TRN-3A: the players registered on those entries go first (RESTRICT foreign key).
      expect(prisma.tournamentPlayer.deleteMany).toHaveBeenCalledWith({ where: { entry: { is: { teamId: 't-1' } } } });
      expect((prisma.tournamentPlayer.deleteMany as jest.Mock).mock.invocationCallOrder[0]).toBeLessThan(
        (prisma.tournamentEntry.deleteMany as jest.Mock).mock.invocationCallOrder[0],
      );
      const entries = (prisma.tournamentEntry.deleteMany as jest.Mock).mock.invocationCallOrder[0];
      const team = (prisma.grassrootsTeam.deleteMany as jest.Mock).mock.invocationCallOrder[0];
      expect(entries).toBeLessThan(team);
    });

    it('TRN-2A: refuses with a plain 409 while the team has a live entry in an open or running tournament, and deletes nothing', async () => {
      const prisma = buildPrismaMock();
      (prisma.grassrootsTeam.findUnique as jest.Mock).mockResolvedValue(row());
      (prisma.tournamentEntry.findFirst as jest.Mock).mockResolvedValue({ id: 'e-1' });

      await expect(new GrassrootsService(prisma).deleteDormantTeam('t-1', 'admin-1')).rejects.toMatchObject({
        status: 409,
        message: expect.stringContaining('open or running'),
      });
      expect((prisma.tournamentEntry.findFirst as jest.Mock).mock.calls[0][0].where).toEqual({
        teamId: 't-1',
        status: { in: ['submitted', 'approved'] },
        tournament: { is: { status: { in: ['open', 'running'] } } },
      });
      expect(prisma.tournamentEntry.deleteMany).not.toHaveBeenCalled();
      expect(prisma.grassrootsTeamMember.deleteMany).not.toHaveBeenCalled();
      expect(prisma.grassrootsTeam.deleteMany).not.toHaveBeenCalled();
    });

    it('TRN-4A: refuses with a plain 409 when the team is in ANY match, whatever the tournament status, and deletes nothing', async () => {
      const prisma = buildPrismaMock();
      (prisma.grassrootsTeam.findUnique as jest.Mock).mockResolvedValue(row());
      (prisma.tournamentMatch.findFirst as jest.Mock).mockResolvedValue({ id: 'm-1' });

      await expect(new GrassrootsService(prisma).deleteDormantTeam('t-1', 'admin-1')).rejects.toMatchObject({ status: 409 });
      expect((prisma.tournamentMatch.findFirst as jest.Mock).mock.calls[0][0].where).toEqual({
        OR: [{ homeEntry: { is: { teamId: 't-1' } } }, { awayEntry: { is: { teamId: 't-1' } } }],
      });
      expect(prisma.tournamentEntry.deleteMany).not.toHaveBeenCalled();
      expect(prisma.grassrootsTeam.deleteMany).not.toHaveBeenCalled();
    });

    it('404s for a non-existent team', async () => {
      const prisma = buildPrismaMock();
      (prisma.grassrootsTeam.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(new GrassrootsService(prisma).deleteDormantTeam('nope', 'admin-1')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('409s for a LIVE team and never deletes it', async () => {
      const prisma = buildPrismaMock();
      (prisma.grassrootsTeam.findUnique as jest.Mock).mockResolvedValue(row({ createdById: 'organiser-1' }));

      await expect(new GrassrootsService(prisma).deleteDormantTeam('t-1', 'admin-1')).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.grassrootsTeam.deleteMany).not.toHaveBeenCalled();
    });

    it('409s for a dormant team that has fixtures as either side', async () => {
      const prisma = buildPrismaMock();
      const service = new GrassrootsService(prisma);

      (prisma.grassrootsTeam.findUnique as jest.Mock).mockResolvedValue(row({ _count: { fixturesHome: 1, fixturesAway: 0 } }));
      await expect(service.deleteDormantTeam('t-1', 'admin-1')).rejects.toBeInstanceOf(ConflictException);

      (prisma.grassrootsTeam.findUnique as jest.Mock).mockResolvedValue(row({ _count: { fixturesHome: 0, fixturesAway: 2 } }));
      await expect(service.deleteDormantTeam('t-1', 'admin-1')).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.grassrootsTeam.deleteMany).not.toHaveBeenCalled();
    });

    it('409s if the team is claimed between the read and the delete (guarded deleteMany matches 0 rows)', async () => {
      const prisma = buildPrismaMock();
      (prisma.grassrootsTeam.findUnique as jest.Mock).mockResolvedValue(row());
      (prisma.grassrootsTeam.deleteMany as jest.Mock).mockResolvedValue({ count: 0 });

      await expect(new GrassrootsService(prisma).deleteDormantTeam('t-1', 'admin-1')).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('getTeamById', () => {
    it('throws NotFoundException for a non-existent id', async () => {
      const prisma = buildPrismaMock();
      (prisma.grassrootsTeam.findUnique as jest.Mock).mockResolvedValue(null);

      const service = new GrassrootsService(prisma);
      await expect(service.getTeamById('missing')).rejects.toThrow(NotFoundException);
    });

    it('returns the lean team shape (no organiser PII)', async () => {
      const prisma = buildPrismaMock();
      const row = { id: 't-1', name: 'X', city: 'Y', leagueType: 'academy', createdById: 'user-9', verified: true };
      (prisma.grassrootsTeam.findUnique as jest.Mock).mockResolvedValue(row);

      const service = new GrassrootsService(prisma);
      expect(await service.getTeamById('t-1')).toEqual(row);
      const select = (prisma.grassrootsTeam.findUnique as jest.Mock).mock.calls[0][0].select;
      expect(select).not.toHaveProperty('createdBy');
    });
  });

  describe('listTeams', () => {
    const teamRow = (id: string, name: string) => ({ id, name, city: 'London', leagueType: 'informal', createdById: 'u', verified: false });

    it('orders by name asc, id asc and returns the lean shape', async () => {
      const prisma = buildPrismaMock();
      (prisma.grassrootsTeam.findMany as jest.Mock).mockResolvedValue([teamRow('t-1', 'Alpha')]);

      const service = new GrassrootsService(prisma);
      const result = await service.listTeams({});

      expect((prisma.grassrootsTeam.findMany as jest.Mock).mock.calls[0][0].orderBy).toEqual([{ name: 'asc' }, { id: 'asc' }]);
      expect(result).toEqual({ items: [teamRow('t-1', 'Alpha')], nextCursor: null });
    });

    it('applies an optional city filter as an exact-match equality, ANDed with the cursor filter', async () => {
      const prisma = buildPrismaMock();
      (prisma.grassrootsTeam.findMany as jest.Mock).mockResolvedValue([]);
      const cursor = encodeTeamCursor({ name: 'Alpha', id: 't-1' });

      const service = new GrassrootsService(prisma);
      await service.listTeams({ city: 'Bristol', cursor });

      expect((prisma.grassrootsTeam.findMany as jest.Mock).mock.calls[0][0].where).toEqual({
        AND: [
          { city: 'Bristol' },
          { OR: [{ name: { gt: 'Alpha' } }, { name: 'Alpha', id: { gt: 't-1' } }] },
        ],
      });
    });

    it('builds a nextCursor from the last kept row when a lookahead row exists', async () => {
      const prisma = buildPrismaMock();
      (prisma.grassrootsTeam.findMany as jest.Mock).mockResolvedValue([teamRow('t-1', 'Alpha'), teamRow('t-2', 'Beta')]);

      const service = new GrassrootsService(prisma);
      const result = await service.listTeams({ limit: 1 });

      expect(result.items).toHaveLength(1);
      expect(result.nextCursor).toBe(encodeTeamCursor({ name: 'Alpha', id: 't-1' }));
    });

    it('rejects a malformed cursor with a 400', async () => {
      const prisma = buildPrismaMock();
      const service = new GrassrootsService(prisma);
      await expect(service.listTeams({ cursor: 'not-valid' })).rejects.toThrow(BadRequestException);
    });
  });

  // ---------- Fixtures ----------

  describe('createFixture', () => {
    const dto = { teamAId: 'a', teamBId: 'b', scheduledAt: '2099-10-01T14:00:00.000Z', venue: 'Hackney Marshes' };

    function armTeamExists(prisma: PrismaService, existing: Record<string, boolean>) {
      (prisma.grassrootsTeam.findUnique as jest.Mock).mockImplementation(async (args: { where: { id: string } }) =>
        existing[args.where.id] ? { id: args.where.id } : null,
      );
    }

    it('404s when teamA does not exist, before the authz check', async () => {
      const prisma = buildPrismaMock();
      armTeamExists(prisma, { b: true });

      const service = new GrassrootsService(prisma);
      await expect(service.createFixture('user-1', dto)).rejects.toThrow(NotFoundException);
      expect(prisma.grassrootsTeam.findUniqueOrThrow).not.toHaveBeenCalled();
    });

    it('404s when the provided teamB does not exist', async () => {
      const prisma = buildPrismaMock();
      armTeamExists(prisma, { a: true });

      const service = new GrassrootsService(prisma);
      await expect(service.createFixture('user-1', dto)).rejects.toThrow(NotFoundException);
    });

    // Decision Log #1063: a new fixture is for a match still to come, with two hours' grace after kick-off.
    it.each([
      ['refuses a match three hours ago', 3, false],
      ['accepts a match that kicked off an hour ago', 1, true],
    ])('%s', async (_label, hoursAgo, accepted) => {
      const prisma = buildPrismaMock();
      armTeamExists(prisma, { a: true });
      (prisma.grassrootsTeam.findUniqueOrThrow as jest.Mock).mockResolvedValue({ createdById: 'user-1' });
      (prisma.fixture.create as jest.Mock).mockResolvedValue({ id: 'f-1', status: 'scheduled' });
      const scheduledAt = new Date(Date.now() - hoursAgo * 3_600_000).toISOString();
      const attempt = new GrassrootsService(prisma).createFixture('user-1', { teamAId: 'a', scheduledAt });
      if (accepted) await attempt;
      else await expect(attempt).rejects.toThrow('Choose a date and time that has not passed yet.');
      expect(prisma.fixture.create).toHaveBeenCalledTimes(accepted ? 1 : 0);
    });

    it('400s when teamB === teamA', async () => {
      const prisma = buildPrismaMock();
      armTeamExists(prisma, { a: true });

      const service = new GrassrootsService(prisma);
      await expect(
        service.createFixture('user-1', { ...dto, teamBId: 'a' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('403s when the caller is not the creator of teamA', async () => {
      const prisma = buildPrismaMock();
      armTeamExists(prisma, { a: true, b: true });
      (prisma.grassrootsTeam.findUniqueOrThrow as jest.Mock).mockResolvedValue({ createdById: 'someone-else' });

      const service = new GrassrootsService(prisma);
      await expect(service.createFixture('user-1', dto)).rejects.toThrow(ForbiddenException);
      expect(prisma.fixture.create).not.toHaveBeenCalled();
    });

    it('creates a scheduled fixture when the caller owns teamA; teamBId null when omitted (Opponent TBC)', async () => {
      const prisma = buildPrismaMock();
      armTeamExists(prisma, { a: true });
      (prisma.grassrootsTeam.findUniqueOrThrow as jest.Mock).mockResolvedValue({ createdById: 'user-1' });
      (prisma.fixture.create as jest.Mock).mockResolvedValue({ id: 'f-1', status: 'scheduled' });

      const service = new GrassrootsService(prisma);
      await service.createFixture('user-1', { teamAId: 'a', scheduledAt: '2099-10-01T14:00:00.000Z' });

      const data = (prisma.fixture.create as jest.Mock).mock.calls[0][0].data;
      expect(data.teamBId).toBeNull();
      expect(data.opponentName).toBeNull();
      expect(data.venue).toBeNull();
      expect(data).not.toHaveProperty('status'); // relies on the @default('scheduled')
      expect(data.scheduledAt).toEqual(new Date('2099-10-01T14:00:00.000Z'));
    });

    it('against another organiser\'s team, the fixture is created waiting for acceptance (teamBAcceptedAt null)', async () => {
      const prisma = buildPrismaMock();
      armTeamExists(prisma, { a: true, b: true });
      (prisma.grassrootsTeam.findUniqueOrThrow as jest.Mock)
        .mockResolvedValueOnce({ createdById: 'user-1' })
        .mockResolvedValueOnce({ createdById: 'owner-b' });
      (prisma.fixture.create as jest.Mock).mockResolvedValue({ id: 'f-1' });

      await new GrassrootsService(prisma).createFixture('user-1', dto);
      expect((prisma.fixture.create as jest.Mock).mock.calls[0][0].data.teamBAcceptedAt).toBeNull();
    });

    it('when one person organises both teams, nobody else needs to accept: teamBAcceptedAt is set at creation', async () => {
      const prisma = buildPrismaMock();
      armTeamExists(prisma, { a: true, b: true });
      (prisma.grassrootsTeam.findUniqueOrThrow as jest.Mock)
        .mockResolvedValueOnce({ createdById: 'user-1' })
        .mockResolvedValueOnce({ createdById: 'user-1' });
      (prisma.fixture.create as jest.Mock).mockResolvedValue({ id: 'f-1' });

      await new GrassrootsService(prisma).createFixture('user-1', dto);
      expect((prisma.fixture.create as jest.Mock).mock.calls[0][0].data.teamBAcceptedAt).toBeInstanceOf(Date);
    });

    // ---------- opponentName cross-field rule (Decision Log #256) ----------

    it('400s when BOTH teamBId and a non-empty opponentName are supplied', async () => {
      const prisma = buildPrismaMock();
      armTeamExists(prisma, { a: true, b: true });

      const service = new GrassrootsService(prisma);
      await expect(
        service.createFixture('user-1', {
          teamAId: 'a',
          teamBId: 'b',
          opponentName: 'Riverside FC',
          scheduledAt: '2099-10-01T14:00:00.000Z',
        }),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.fixture.create).not.toHaveBeenCalled();
    });

    it('team-only (no opponentName): stores opponentName as null', async () => {
      const prisma = buildPrismaMock();
      armTeamExists(prisma, { a: true, b: true });
      (prisma.grassrootsTeam.findUniqueOrThrow as jest.Mock).mockResolvedValue({ createdById: 'user-1' });
      (prisma.fixture.create as jest.Mock).mockResolvedValue({ id: 'f-1' });

      const service = new GrassrootsService(prisma);
      await service.createFixture('user-1', {
        teamAId: 'a',
        teamBId: 'b',
        scheduledAt: '2099-10-01T14:00:00.000Z',
      });

      const data = (prisma.fixture.create as jest.Mock).mock.calls[0][0].data;
      expect(data.teamBId).toBe('b');
      expect(data.opponentName).toBeNull();
    });

    it('name-only (no teamBId): stores the trimmed opponentName, teamBId null', async () => {
      const prisma = buildPrismaMock();
      armTeamExists(prisma, { a: true });
      (prisma.grassrootsTeam.findUniqueOrThrow as jest.Mock).mockResolvedValue({ createdById: 'user-1' });
      (prisma.fixture.create as jest.Mock).mockResolvedValue({ id: 'f-1' });

      const service = new GrassrootsService(prisma);
      await service.createFixture('user-1', {
        teamAId: 'a',
        opponentName: '  Riverside FC  ',
        scheduledAt: '2099-10-01T14:00:00.000Z',
      });

      const data = (prisma.fixture.create as jest.Mock).mock.calls[0][0].data;
      expect(data.teamBId).toBeNull();
      expect(data.opponentName).toBe('Riverside FC');
    });

    it('whitespace-only opponentName is treated as absent — stored as null, not "" (fully-TBD fixture)', async () => {
      const prisma = buildPrismaMock();
      armTeamExists(prisma, { a: true });
      (prisma.grassrootsTeam.findUniqueOrThrow as jest.Mock).mockResolvedValue({ createdById: 'user-1' });
      (prisma.fixture.create as jest.Mock).mockResolvedValue({ id: 'f-1' });

      const service = new GrassrootsService(prisma);
      await service.createFixture('user-1', {
        teamAId: 'a',
        opponentName: '   ',
        scheduledAt: '2099-10-01T14:00:00.000Z',
      });

      const data = (prisma.fixture.create as jest.Mock).mock.calls[0][0].data;
      expect(data.teamBId).toBeNull();
      expect(data.opponentName).toBeNull();
    });

    it('a whitespace-only opponentName alongside teamBId is NOT "both set" — the fixture is created (name treated absent)', async () => {
      const prisma = buildPrismaMock();
      armTeamExists(prisma, { a: true, b: true });
      (prisma.grassrootsTeam.findUniqueOrThrow as jest.Mock).mockResolvedValue({ createdById: 'user-1' });
      (prisma.fixture.create as jest.Mock).mockResolvedValue({ id: 'f-1' });

      const service = new GrassrootsService(prisma);
      await service.createFixture('user-1', {
        teamAId: 'a',
        teamBId: 'b',
        opponentName: '   ',
        scheduledAt: '2099-10-01T14:00:00.000Z',
      });

      const data = (prisma.fixture.create as jest.Mock).mock.calls[0][0].data;
      expect(data.teamBId).toBe('b');
      expect(data.opponentName).toBeNull();
    });

    // ---------- fixture_scheduled Notification (Decision Log #87) ----------

    function armCreatedBy(prisma: PrismaService, byId: Record<string, string>) {
      (prisma.grassrootsTeam.findUniqueOrThrow as jest.Mock).mockImplementation(
        async (args: { where: { id: string } }) => ({ createdById: byId[args.where.id] }),
      );
    }

    it('creates a fixture_scheduled Notification for teamB\'s organiser when teamB is a real registered team owned by someone else', async () => {
      const prisma = buildPrismaMock();
      armTeamExists(prisma, { a: true, b: true });
      armCreatedBy(prisma, { a: 'user-1', b: 'owner-b' });
      (prisma.fixture.create as jest.Mock).mockResolvedValue({ id: 'f-1' });

      const service = new GrassrootsService(prisma);
      await service.createFixture('user-1', dto);

      expect(prisma.notification.create).toHaveBeenCalledWith({
        data: { userId: 'owner-b', type: 'fixture_scheduled', payloadRefId: 'f-1' },
      });
    });

    it('B-197: does NOT create a fixture_scheduled Notification when a Block stands between the two organisers (the fixture is still created)', async () => {
      const prisma = buildPrismaMock();
      armTeamExists(prisma, { a: true, b: true });
      armCreatedBy(prisma, { a: 'user-1', b: 'owner-b' });
      (prisma.fixture.create as jest.Mock).mockResolvedValue({ id: 'f-1' });
      (prisma.block.findFirst as jest.Mock).mockResolvedValue({ id: 'block-1' });

      const service = new GrassrootsService(prisma);
      await service.createFixture('user-1', dto);

      expect(prisma.fixture.create).toHaveBeenCalled();
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('does NOT create a fixture_scheduled Notification when the away side is a free-text opponentName, not a registered team', async () => {
      const prisma = buildPrismaMock();
      armTeamExists(prisma, { a: true });
      armCreatedBy(prisma, { a: 'user-1' });
      (prisma.fixture.create as jest.Mock).mockResolvedValue({ id: 'f-1' });

      const service = new GrassrootsService(prisma);
      await service.createFixture('user-1', {
        teamAId: 'a',
        opponentName: 'Riverside FC',
        scheduledAt: '2099-10-01T14:00:00.000Z',
      });

      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('does NOT create a fixture_scheduled Notification when the same person registered both teamA and teamB (self-notification guard)', async () => {
      const prisma = buildPrismaMock();
      armTeamExists(prisma, { a: true, b: true });
      armCreatedBy(prisma, { a: 'user-1', b: 'user-1' });
      (prisma.fixture.create as jest.Mock).mockResolvedValue({ id: 'f-1' });

      const service = new GrassrootsService(prisma);
      await service.createFixture('user-1', dto);

      expect(prisma.notification.create).not.toHaveBeenCalled();
    });
  });

  describe('getFixtureById', () => {
    it('404s for a non-existent id', async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue(null);
      const service = new GrassrootsService(prisma);
      await expect(service.getFixtureById('missing')).rejects.toThrow(NotFoundException);
    });

    it('includes status, both teams and the result via select', async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue({ id: 'f-1' });
      const service = new GrassrootsService(prisma);
      await service.getFixtureById('f-1');
      const select = (prisma.fixture.findUnique as jest.Mock).mock.calls[0][0].select;
      expect(select.status).toBe(true);
      expect(select.teamA).toBeDefined();
      expect(select.teamB).toBeDefined();
      expect(select.result).toBeDefined();
    });
  });

  describe('listTeamFixtures', () => {
    it('404s when the team is missing', async () => {
      const prisma = buildPrismaMock();
      (prisma.grassrootsTeam.findUnique as jest.Mock).mockResolvedValue(null);
      const service = new GrassrootsService(prisma);
      await expect(service.listTeamFixtures('missing', {})).rejects.toThrow(NotFoundException);
    });

    it('scopes to fixtures where the team is teamA OR teamB, ordered scheduledAt desc, id desc', async () => {
      const prisma = buildPrismaMock();
      (prisma.grassrootsTeam.findUnique as jest.Mock).mockResolvedValue({ id: 't-1' });
      (prisma.fixture.findMany as jest.Mock).mockResolvedValue([]);

      const service = new GrassrootsService(prisma);
      await service.listTeamFixtures('t-1', {});

      const args = (prisma.fixture.findMany as jest.Mock).mock.calls[0][0];
      // teamB's side only lists fixtures that teamB's organiser has accepted.
      expect(args.where.AND[0]).toEqual({
        OR: [{ teamAId: 't-1' }, { teamBId: 't-1', teamBAcceptedAt: { not: null } }],
      });
      expect(args.orderBy).toEqual([{ scheduledAt: 'desc' }, { id: 'desc' }]);
    });

    it('applies the cursor as a strict "before this (scheduledAt, id)" descending filter', async () => {
      const prisma = buildPrismaMock();
      (prisma.grassrootsTeam.findUnique as jest.Mock).mockResolvedValue({ id: 't-1' });
      const when = new Date('2099-10-01T14:00:00.000Z');
      const cursor = encodeFixtureCursor({ scheduledAt: when, id: 'f-1' });

      const service = new GrassrootsService(prisma);
      await service.listTeamFixtures('t-1', { cursor });

      const where = (prisma.fixture.findMany as jest.Mock).mock.calls[0][0].where;
      expect(where.AND[1]).toEqual({
        OR: [
          { scheduledAt: { lt: when } },
          { scheduledAt: when, id: { lt: 'f-1' } },
        ],
      });
    });
  });

  // ---------- logResult ----------

  describe('logResult', () => {
    const dto = { scoreA: 2, scoreB: 1 };

    function armFixture(prisma: PrismaService, row: Record<string, unknown>) {
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue(row);
    }

    it('404s for a non-existent fixture', async () => {
      const prisma = buildPrismaMock();
      armFixture(prisma, null as unknown as Record<string, unknown>);
      const service = new GrassrootsService(prisma);
      await expect(service.logResult('user-1', 'missing', dto)).rejects.toThrow(NotFoundException);
    });

    it('403s (before any status/result check) when the caller manages neither team', async () => {
      const prisma = buildPrismaMock();
      armFixture(prisma, {
        id: 'f-1', status: 'scheduled', teamBId: 'b',
        teamA: { createdById: 'owner-a' }, teamB: { createdById: 'owner-b' }, result: null,
      });
      const service = new GrassrootsService(prisma);
      await expect(service.logResult('stranger', 'f-1', dto)).rejects.toThrow(ForbiddenException);
      expect(prisma.result.create).not.toHaveBeenCalled();
    });

    it('409s while teamB\'s organiser has not accepted the fixture, for either organiser, and writes nothing', async () => {
      const prisma = buildPrismaMock();
      armFixture(prisma, {
        id: 'f-1', status: 'scheduled', teamBId: 'b', teamBAcceptedAt: null,
        teamA: { createdById: 'owner-a' }, teamB: { createdById: 'owner-b' }, result: null,
      });
      const service = new GrassrootsService(prisma);
      await expect(service.logResult('owner-a', 'f-1', dto)).rejects.toThrow(/waiting for the opposing team/);
      await expect(service.logResult('owner-b', 'f-1', dto)).rejects.toThrow(ConflictException);
      expect(prisma.result.create).not.toHaveBeenCalled();
      expect(prisma.fixture.update).not.toHaveBeenCalled();
    });

    it('allows the creator of teamB (not just teamA) to log the result', async () => {
      const prisma = buildPrismaMock();
      armFixture(prisma, {
        id: 'f-1', status: 'live', teamBId: 'b',
        teamA: { createdById: 'owner-a' }, teamB: { createdById: 'owner-b' }, result: null,
      });
      (prisma.fixture.findUniqueOrThrow as jest.Mock)
        .mockResolvedValueOnce({ status: 'live', result: null })
        .mockResolvedValueOnce({ id: 'f-1', status: 'full_time' });
      (prisma.result.create as jest.Mock).mockResolvedValue({});
      (prisma.fixture.update as jest.Mock).mockResolvedValue({});

      const service = new GrassrootsService(prisma);
      const out = await service.logResult('owner-b', 'f-1', dto);
      expect(out).toEqual({ id: 'f-1', status: 'full_time' });
    });

    it('409s with a "wrong status" message when the fixture is full_time with NO result (PATCH live -> full_time path)', async () => {
      const prisma = buildPrismaMock();
      armFixture(prisma, {
        id: 'f-1', status: 'full_time', teamBId: null,
        teamA: { createdById: 'owner-a' }, teamB: null, result: null,
      });
      const service = new GrassrootsService(prisma);
      await expect(service.logResult('owner-a', 'f-1', dto)).rejects.toThrow(/can only be recorded/);
    });

    it('409s with an "already recorded" message (checked BEFORE the status check) when a Result already exists', async () => {
      const prisma = buildPrismaMock();
      armFixture(prisma, {
        id: 'f-1', status: 'full_time', teamBId: null,
        teamA: { createdById: 'owner-a' }, teamB: null, result: { id: 'r-1' },
      });
      const service = new GrassrootsService(prisma);
      await expect(service.logResult('owner-a', 'f-1', dto)).rejects.toThrow(/already been recorded/);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('409s inside the transaction if a Result appears between the pre-check and the transaction', async () => {
      const prisma = buildPrismaMock();
      armFixture(prisma, {
        id: 'f-1', status: 'live', teamBId: null,
        teamA: { createdById: 'owner-a' }, teamB: null, result: null,
      });
      (prisma.fixture.findUniqueOrThrow as jest.Mock).mockResolvedValueOnce({ status: 'live', result: { id: 'r-late' } });

      const service = new GrassrootsService(prisma);
      await expect(service.logResult('owner-a', 'f-1', dto)).rejects.toThrow(ConflictException);
      expect(prisma.result.create).not.toHaveBeenCalled();
    });

    it('re-throws a genuine concurrent P2002 on result.create as the same 409, never a 500', async () => {
      const prisma = buildPrismaMock();
      armFixture(prisma, {
        id: 'f-1', status: 'scheduled', teamBId: null,
        teamA: { createdById: 'owner-a' }, teamB: null, result: null,
      });
      (prisma.fixture.findUniqueOrThrow as jest.Mock).mockResolvedValueOnce({ status: 'scheduled', result: null });
      (prisma.result.create as jest.Mock).mockRejectedValue(P2002);

      const service = new GrassrootsService(prisma);
      await expect(service.logResult('owner-a', 'f-1', dto)).rejects.toThrow(ConflictException);
    });

    it('on success creates the Result with enteredById = caller and moves the fixture to full_time', async () => {
      const prisma = buildPrismaMock();
      armFixture(prisma, {
        id: 'f-1', status: 'scheduled', teamBId: 'b',
        teamA: { createdById: 'owner-a' }, teamB: { createdById: 'owner-b' }, result: null,
      });
      (prisma.fixture.findUniqueOrThrow as jest.Mock)
        .mockResolvedValueOnce({ status: 'scheduled', result: null })
        .mockResolvedValueOnce({ id: 'f-1', status: 'full_time', result: { scoreA: 2, scoreB: 1 } });
      (prisma.result.create as jest.Mock).mockResolvedValue({});
      (prisma.fixture.update as jest.Mock).mockResolvedValue({});

      const service = new GrassrootsService(prisma);
      const out = await service.logResult('owner-a', 'f-1', dto);

      expect((prisma.result.create as jest.Mock).mock.calls[0][0].data).toEqual({
        fixtureId: 'f-1', scoreA: 2, scoreB: 1, enteredById: 'owner-a',
      });
      expect(prisma.fixture.update).toHaveBeenCalledWith({ where: { id: 'f-1' }, data: { status: 'full_time' } });
      expect(out).toEqual({ id: 'f-1', status: 'full_time', result: { scoreA: 2, scoreB: 1 } });
    });

    // ---------- result_logged Notification (Decision Log #87) ----------

    it('creates a result_logged Notification for the OTHER team\'s organiser, never the submitter', async () => {
      const prisma = buildPrismaMock();
      armFixture(prisma, {
        id: 'f-1', status: 'scheduled', teamBId: 'b',
        teamA: { createdById: 'owner-a' }, teamB: { createdById: 'owner-b' }, result: null,
      });
      (prisma.fixture.findUniqueOrThrow as jest.Mock)
        .mockResolvedValueOnce({ status: 'scheduled', result: null })
        .mockResolvedValueOnce({ id: 'f-1', status: 'full_time' });
      (prisma.result.create as jest.Mock).mockResolvedValue({});
      (prisma.fixture.update as jest.Mock).mockResolvedValue({});

      const service = new GrassrootsService(prisma);
      await service.logResult('owner-a', 'f-1', dto);

      expect(prisma.notification.create).toHaveBeenCalledWith({
        data: { userId: 'owner-b', type: 'result_logged', payloadRefId: 'f-1' },
      });
    });

    it('B-197: does NOT create a result_logged Notification when a Block stands between the two organisers (the result is still recorded)', async () => {
      const prisma = buildPrismaMock();
      armFixture(prisma, {
        id: 'f-1', status: 'scheduled', teamBId: 'b',
        teamA: { createdById: 'owner-a' }, teamB: { createdById: 'owner-b' }, result: null,
      });
      (prisma.fixture.findUniqueOrThrow as jest.Mock)
        .mockResolvedValueOnce({ status: 'scheduled', result: null })
        .mockResolvedValueOnce({ id: 'f-1', status: 'full_time' });
      (prisma.result.create as jest.Mock).mockResolvedValue({});
      (prisma.fixture.update as jest.Mock).mockResolvedValue({});
      (prisma.block.findFirst as jest.Mock).mockResolvedValue({ id: 'block-1' });

      const service = new GrassrootsService(prisma);
      await service.logResult('owner-a', 'f-1', dto);

      expect(prisma.result.create).toHaveBeenCalled();
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('does NOT create a result_logged Notification when there is no registered teamB (free-text opponent — no one to notify)', async () => {
      const prisma = buildPrismaMock();
      armFixture(prisma, {
        id: 'f-1', status: 'scheduled', teamBId: null,
        teamA: { createdById: 'owner-a' }, teamB: null, result: null,
      });
      (prisma.fixture.findUniqueOrThrow as jest.Mock)
        .mockResolvedValueOnce({ status: 'scheduled', result: null })
        .mockResolvedValueOnce({ id: 'f-1', status: 'full_time' });
      (prisma.result.create as jest.Mock).mockResolvedValue({});
      (prisma.fixture.update as jest.Mock).mockResolvedValue({});

      const service = new GrassrootsService(prisma);
      await service.logResult('owner-a', 'f-1', dto);

      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('does NOT create a result_logged Notification when the same person manages both teams (self-notification guard)', async () => {
      const prisma = buildPrismaMock();
      armFixture(prisma, {
        id: 'f-1', status: 'scheduled', teamBId: 'b',
        teamA: { createdById: 'owner-a' }, teamB: { createdById: 'owner-a' }, result: null,
      });
      (prisma.fixture.findUniqueOrThrow as jest.Mock)
        .mockResolvedValueOnce({ status: 'scheduled', result: null })
        .mockResolvedValueOnce({ id: 'f-1', status: 'full_time' });
      (prisma.result.create as jest.Mock).mockResolvedValue({});
      (prisma.fixture.update as jest.Mock).mockResolvedValue({});

      const service = new GrassrootsService(prisma);
      await service.logResult('owner-a', 'f-1', dto);

      expect(prisma.notification.create).not.toHaveBeenCalled();
    });
  });

  // ---------- updateFixtureStatus ----------

  describe('updateFixtureStatus', () => {
    function armFixture(prisma: PrismaService, status: string, opts: { teamBId?: string | null; ownerB?: string } = {}) {
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue({
        id: 'f-1', status, teamBId: opts.teamBId ?? null,
        teamA: { createdById: 'owner-a' },
        teamB: opts.ownerB ? { createdById: opts.ownerB } : null,
        result: null,
      });
      (prisma.fixture.findUniqueOrThrow as jest.Mock).mockResolvedValue({ id: 'f-1', status: 'x' });
      (prisma.fixture.update as jest.Mock).mockResolvedValue({});
    }

    it('404s for a non-existent fixture', async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue(null);
      const service = new GrassrootsService(prisma);
      await expect(service.updateFixtureStatus('owner-a', 'missing', { status: 'live' })).rejects.toThrow(NotFoundException);
    });

    it('403s when the caller manages neither team', async () => {
      const prisma = buildPrismaMock();
      armFixture(prisma, 'scheduled');
      const service = new GrassrootsService(prisma);
      await expect(service.updateFixtureStatus('stranger', 'f-1', { status: 'live' })).rejects.toThrow(ForbiddenException);
      expect(prisma.fixture.update).not.toHaveBeenCalled();
    });

    it('409s while teamB\'s organiser has not accepted the fixture', async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue({
        id: 'f-1', status: 'scheduled', teamBId: 'b', teamBAcceptedAt: null,
        teamA: { createdById: 'owner-a' }, teamB: { createdById: 'owner-b' }, result: null,
      });
      const service = new GrassrootsService(prisma);
      await expect(service.updateFixtureStatus('owner-a', 'f-1', { status: 'live' })).rejects.toThrow(ConflictException);
      expect(prisma.fixture.update).not.toHaveBeenCalled();
    });

    it('a fixture with no registered teamB (free-text or TBC opponent) needs no acceptance', async () => {
      const prisma = buildPrismaMock();
      armFixture(prisma, 'scheduled');
      await new GrassrootsService(prisma).updateFixtureStatus('owner-a', 'f-1', { status: 'live' });
      expect(prisma.fixture.update).toHaveBeenCalled();
    });

    it('allows scheduled -> live', async () => {
      const prisma = buildPrismaMock();
      armFixture(prisma, 'scheduled');
      const service = new GrassrootsService(prisma);
      await service.updateFixtureStatus('owner-a', 'f-1', { status: 'live' });
      expect(prisma.fixture.update).toHaveBeenCalledWith({ where: { id: 'f-1' }, data: { status: 'live' } });
    });

    it('allows live -> full_time (by either team\'s creator)', async () => {
      const prisma = buildPrismaMock();
      armFixture(prisma, 'live', { teamBId: 'b', ownerB: 'owner-b' });
      const service = new GrassrootsService(prisma);
      await service.updateFixtureStatus('owner-b', 'f-1', { status: 'full_time' });
      expect(prisma.fixture.update).toHaveBeenCalledWith({ where: { id: 'f-1' }, data: { status: 'full_time' } });
    });

    it('409s on scheduled -> full_time (that path is result-only, not via PATCH)', async () => {
      const prisma = buildPrismaMock();
      armFixture(prisma, 'scheduled');
      const service = new GrassrootsService(prisma);
      await expect(service.updateFixtureStatus('owner-a', 'f-1', { status: 'full_time' })).rejects.toThrow(ConflictException);
    });

    it('409s on a no-op same-status PATCH (live -> live)', async () => {
      const prisma = buildPrismaMock();
      armFixture(prisma, 'live');
      const service = new GrassrootsService(prisma);
      await expect(service.updateFixtureStatus('owner-a', 'f-1', { status: 'live' })).rejects.toThrow(ConflictException);
    });

    it('409s on any move out of full_time, naming the current and requested status', async () => {
      const prisma = buildPrismaMock();
      armFixture(prisma, 'full_time');
      const service = new GrassrootsService(prisma);
      await expect(service.updateFixtureStatus('owner-a', 'f-1', { status: 'live' })).rejects.toThrow(
        /"full_time" to "live"/,
      );
    });
  });

  describe('acceptFixture', () => {
    const waiting = {
      id: 'f-1', status: 'scheduled', teamBId: 'b', teamBAcceptedAt: null,
      teamA: { createdById: 'owner-a' }, teamB: { createdById: 'owner-b' }, result: null,
    };

    it('404s for a non-existent fixture', async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue(null);
      await expect(new GrassrootsService(prisma).acceptFixture('owner-b', 'missing')).rejects.toThrow(NotFoundException);
    });

    it('403s for anyone but teamB\'s organiser, including teamA\'s, and accepts nothing', async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue(waiting);
      const service = new GrassrootsService(prisma);
      await expect(service.acceptFixture('owner-a', 'f-1')).rejects.toThrow(ForbiddenException);
      await expect(service.acceptFixture('stranger', 'f-1')).rejects.toThrow(ForbiddenException);
      expect(prisma.fixture.updateMany).not.toHaveBeenCalled();
    });

    it('409s when the fixture has no registered teamB (teamA\'s organiser), 403 for anyone else', async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue({ ...waiting, teamBId: null, teamB: null });
      const service = new GrassrootsService(prisma);
      await expect(service.acceptFixture('owner-a', 'f-1')).rejects.toThrow(ConflictException);
      await expect(service.acceptFixture('stranger', 'f-1')).rejects.toThrow(ForbiddenException);
      expect(prisma.fixture.updateMany).not.toHaveBeenCalled();
    });

    it('lets teamB\'s organiser accept: sets teamBAcceptedAt once, guarded on it still being null', async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue(waiting);
      (prisma.fixture.findUniqueOrThrow as jest.Mock).mockResolvedValue({ id: 'f-1' });
      await expect(new GrassrootsService(prisma).acceptFixture('owner-b', 'f-1')).resolves.toEqual({ id: 'f-1' });
      expect(prisma.fixture.updateMany).toHaveBeenCalledWith({
        where: { id: 'f-1', teamBAcceptedAt: null },
        data: { teamBAcceptedAt: expect.any(Date) },
      });
    });

    it('accepting again changes nothing and returns the fixture', async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue({ ...waiting, teamBAcceptedAt: new Date() });
      (prisma.fixture.findUniqueOrThrow as jest.Mock).mockResolvedValue({ id: 'f-1' });
      await expect(new GrassrootsService(prisma).acceptFixture('owner-b', 'f-1')).resolves.toEqual({ id: 'f-1' });
      expect(prisma.fixture.updateMany).not.toHaveBeenCalled();
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('tells the creating organiser once, with a fixture_accepted notification about this fixture', async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue(waiting);
      (prisma.fixture.findUniqueOrThrow as jest.Mock).mockResolvedValue({ id: 'f-1' });
      await new GrassrootsService(prisma).acceptFixture('owner-b', 'f-1');
      expect(prisma.notification.create).toHaveBeenCalledTimes(1);
      expect(prisma.notification.create).toHaveBeenCalledWith({
        data: { userId: 'owner-a', type: 'fixture_accepted', payloadRefId: 'f-1' },
      });
    });

    it('two taps at once: the one that did not change the row sends nothing', async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue(waiting);
      (prisma.fixture.updateMany as jest.Mock).mockResolvedValue({ count: 0 });
      (prisma.fixture.findUniqueOrThrow as jest.Mock).mockResolvedValue({ id: 'f-1' });
      await new GrassrootsService(prisma).acceptFixture('owner-b', 'f-1');
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('409s, and tells nobody, when the other organiser declined it at the same moment (the row is gone)', async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValueOnce(waiting).mockResolvedValueOnce(null);
      (prisma.fixture.updateMany as jest.Mock).mockResolvedValue({ count: 0 });
      await expect(new GrassrootsService(prisma).acceptFixture('owner-b', 'f-1')).rejects.toThrow(ConflictException);
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('sends nothing where the two organisers have a Block between them, but still accepts', async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue(waiting);
      (prisma.block.findFirst as jest.Mock).mockResolvedValue({ id: 'blk' });
      (prisma.fixture.findUniqueOrThrow as jest.Mock).mockResolvedValue({ id: 'f-1' });
      await new GrassrootsService(prisma).acceptFixture('owner-b', 'f-1');
      expect(prisma.fixture.updateMany).toHaveBeenCalled();
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('sends nothing when the creating team has no organiser any more (dormant team)', async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue({ ...waiting, teamA: { createdById: null } });
      (prisma.fixture.findUniqueOrThrow as jest.Mock).mockResolvedValue({ id: 'f-1' });
      await new GrassrootsService(prisma).acceptFixture('owner-b', 'f-1');
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });
  });

  describe('cancelFixture', () => {
    const accepted = {
      id: 'f-1', status: 'scheduled', teamBId: 'b', teamBAcceptedAt: new Date(),
      teamA: { createdById: 'owner-a' }, teamB: { createdById: 'owner-b' }, result: null,
    };
    function arm(fixture: object, view: object = { id: 'f-1', status: 'cancelled' }) {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue(fixture);
      (prisma.fixture.findUniqueOrThrow as jest.Mock).mockResolvedValue(view);
      return prisma;
    }

    it('404s for a non-existent fixture', async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue(null);
      await expect(new GrassrootsService(prisma).cancelFixture('owner-a', 'x')).rejects.toThrow(NotFoundException);
    });

    it('403s for anyone who organises neither team, and changes nothing', async () => {
      const prisma = arm(accepted);
      await expect(new GrassrootsService(prisma).cancelFixture('stranger', 'f-1')).rejects.toThrow(ForbiddenException);
      expect(prisma.fixture.updateMany).not.toHaveBeenCalled();
    });

    it("lets EITHER team's organiser cancel: status goes to cancelled, guarded on it still being scheduled", async () => {
      for (const who of ['owner-a', 'owner-b']) {
        const prisma = arm(accepted);
        await expect(new GrassrootsService(prisma).cancelFixture(who, 'f-1')).resolves.toEqual({ id: 'f-1', status: 'cancelled' });
        expect(prisma.fixture.updateMany).toHaveBeenCalledWith({
          where: { id: 'f-1', status: 'scheduled' },
          data: { status: 'cancelled' },
        });
      }
    });

    it('tells the OTHER organiser once, whichever side cancelled', async () => {
      const a = arm(accepted);
      await new GrassrootsService(a).cancelFixture('owner-a', 'f-1');
      expect(a.notification.create).toHaveBeenCalledTimes(1);
      expect(a.notification.create).toHaveBeenCalledWith({
        data: { userId: 'owner-b', type: 'fixture_cancelled', payloadRefId: 'f-1' },
      });
      const b = arm(accepted);
      await new GrassrootsService(b).cancelFixture('owner-b', 'f-1');
      expect(b.notification.create).toHaveBeenCalledWith({
        data: { userId: 'owner-a', type: 'fixture_cancelled', payloadRefId: 'f-1' },
      });
    });

    it('sends nothing for a free-text opponent, one organiser of both teams, a Block, or a lost race', async () => {
      const free = arm({ ...accepted, teamBId: null, teamB: null, teamBAcceptedAt: null });
      await new GrassrootsService(free).cancelFixture('owner-a', 'f-1');
      expect(free.fixture.updateMany).toHaveBeenCalled();
      expect(free.notification.create).not.toHaveBeenCalled();

      const self = arm({ ...accepted, teamB: { createdById: 'owner-a' } });
      await new GrassrootsService(self).cancelFixture('owner-a', 'f-1');
      expect(self.notification.create).not.toHaveBeenCalled();

      const blocked = arm(accepted);
      (blocked.block.findFirst as jest.Mock).mockResolvedValue({ id: 'blk' });
      await new GrassrootsService(blocked).cancelFixture('owner-a', 'f-1');
      expect(blocked.fixture.updateMany).toHaveBeenCalled();
      expect(blocked.notification.create).not.toHaveBeenCalled();

      const raced = arm(accepted);
      (raced.fixture.updateMany as jest.Mock).mockResolvedValue({ count: 0 });
      (raced.fixture.findUniqueOrThrow as jest.Mock)
        .mockResolvedValueOnce({ status: 'cancelled' })
        .mockResolvedValueOnce({ id: 'f-1', status: 'cancelled' });
      await expect(new GrassrootsService(raced).cancelFixture('owner-a', 'f-1')).resolves.toEqual({ id: 'f-1', status: 'cancelled' });
      expect(raced.notification.create).not.toHaveBeenCalled();
    });

    it('cancelling again is a harmless no-op that returns the fixture', async () => {
      const prisma = arm({ ...accepted, status: 'cancelled' });
      await expect(new GrassrootsService(prisma).cancelFixture('owner-a', 'f-1')).resolves.toEqual({ id: 'f-1', status: 'cancelled' });
      expect(prisma.fixture.updateMany).not.toHaveBeenCalled();
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('409s on a fixture still waiting to be accepted (that is a decline, not a cancel)', async () => {
      const prisma = arm({ ...accepted, teamBAcceptedAt: null });
      await expect(new GrassrootsService(prisma).cancelFixture('owner-a', 'f-1')).rejects.toThrow(/waiting to be accepted/);
      await expect(new GrassrootsService(prisma).cancelFixture('owner-b', 'f-1')).rejects.toThrow(ConflictException);
      expect(prisma.fixture.updateMany).not.toHaveBeenCalled();
    });

    it('409s once the match has started or ended, naming the status', async () => {
      for (const status of ['live', 'full_time']) {
        const prisma = arm({ ...accepted, status });
        await expect(new GrassrootsService(prisma).cancelFixture('owner-a', 'f-1')).rejects.toThrow(new RegExp(`"${status}"`));
        expect(prisma.fixture.updateMany).not.toHaveBeenCalled();
      }
    });

    it('409s when a start or result got in between the check and the write', async () => {
      const prisma = arm(accepted);
      (prisma.fixture.updateMany as jest.Mock).mockResolvedValue({ count: 0 });
      (prisma.fixture.findUniqueOrThrow as jest.Mock).mockResolvedValueOnce({ status: 'live' });
      await expect(new GrassrootsService(prisma).cancelFixture('owner-a', 'f-1')).rejects.toThrow(/"live"/);
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('a cancelled fixture cannot be started, ended or given a result', async () => {
      const prisma = arm({ ...accepted, status: 'cancelled' });
      const service = new GrassrootsService(prisma);
      await expect(service.updateFixtureStatus('owner-a', 'f-1', { status: 'live' })).rejects.toThrow(ConflictException);
      await expect(service.logResult('owner-a', 'f-1', { scoreA: 1, scoreB: 0 })).rejects.toThrow(ConflictException);
    });
  });

  describe('declineFixture', () => {
    const waiting = {
      id: 'f-1', status: 'scheduled', teamAId: 'team-a', teamBId: 'team-b', teamBAcceptedAt: null,
      teamA: { createdById: 'owner-a' }, teamB: { createdById: 'owner-b' }, result: null,
    };
    const service = (prisma: PrismaService) => new GrassrootsService(prisma);

    it('404s for a non-existent fixture, and again for a second decline once it is gone', async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue(null);
      await expect(service(prisma).declineFixture('owner-b', 'f-1')).rejects.toThrow(NotFoundException);
      await expect(service(prisma).declineFixture('owner-b', 'f-1')).rejects.toThrow(NotFoundException);
      expect(prisma.fixture.deleteMany).not.toHaveBeenCalled();
    });

    it("403s for anyone but teamB's organiser (teamA's organiser and a stranger included) and deletes nothing", async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue(waiting);
      await expect(service(prisma).declineFixture('owner-a', 'f-1')).rejects.toThrow(ForbiddenException);
      await expect(service(prisma).declineFixture('stranger', 'f-1')).rejects.toThrow(ForbiddenException);
      expect(prisma.fixture.deleteMany).not.toHaveBeenCalled();
      expect(prisma.notification.deleteMany).not.toHaveBeenCalled();
    });

    it('answers a free-text or TBC opponent like accept: 409 for teamA\'s organiser, 403 for anyone else', async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue({ ...waiting, teamBId: null, teamB: null });
      await expect(service(prisma).declineFixture('owner-a', 'f-1')).rejects.toThrow(ConflictException);
      await expect(service(prisma).declineFixture('stranger', 'f-1')).rejects.toThrow(ForbiddenException);
      expect(prisma.fixture.deleteMany).not.toHaveBeenCalled();
    });

    it.each([
      ['already accepted', { teamBAcceptedAt: new Date() }],
      ['started', { status: 'live' }],
      ['finished', { status: 'full_time', result: { id: 'r-1' } }],
      ['given a result', { result: { id: 'r-1' } }],
    ])('409s for a fixture that is %s, and deletes nothing', async (_label, patch) => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue({ ...waiting, ...patch });
      await expect(service(prisma).declineFixture('owner-b', 'f-1')).rejects.toThrow(ConflictException);
      expect(prisma.fixture.deleteMany).not.toHaveBeenCalled();
      expect(prisma.notification.deleteMany).not.toHaveBeenCalled();
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it("deletes the fixture guarded on the state that was read, with its fixture notices, in one transaction", async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue(waiting);
      await expect(service(prisma).declineFixture('owner-b', 'f-1')).resolves.toBeUndefined();
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.fixture.deleteMany).toHaveBeenCalledWith({
        where: { id: 'f-1', teamBId: 'team-b', teamBAcceptedAt: null, status: 'scheduled', result: { is: null } },
      });
      expect(prisma.notification.deleteMany).toHaveBeenCalledWith({
        where: { payloadRefId: 'f-1', type: { in: ['fixture_scheduled', 'fixture_accepted', 'result_logged'] } },
      });
      // Only the fixture and the notices about it are touched.
      expect(prisma.result.create).not.toHaveBeenCalled();
      expect(prisma.fixture.updateMany).not.toHaveBeenCalled();
      expect(prisma.fixture.update).not.toHaveBeenCalled();
    });

    it('tells the creating organiser once, naming both teams in the row itself and the decliner as its actor', async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue(waiting);
      await service(prisma).declineFixture('owner-b', 'f-1');
      expect(prisma.notification.create).toHaveBeenCalledTimes(1);
      expect(prisma.notification.create).toHaveBeenCalledWith({
        data: { userId: 'owner-a', type: 'fixture_declined', payloadRefId: 'team-a:team-b', actorId: 'owner-b' },
      });
    });

    it('sends no notice where the two organisers have a Block between them, but still removes the fixture', async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue(waiting);
      (prisma.block.findFirst as jest.Mock).mockResolvedValue({ id: 'blk' });
      await service(prisma).declineFixture('owner-b', 'f-1');
      expect(prisma.fixture.deleteMany).toHaveBeenCalled();
      expect(prisma.notification.deleteMany).toHaveBeenCalled();
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('sends no notice when the creating team has no organiser any more (dormant team), or it is the same person', async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue({ ...waiting, teamA: { createdById: null } });
      await service(prisma).declineFixture('owner-b', 'f-1');
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue({ ...waiting, teamA: { createdById: 'owner-b' } });
      await service(prisma).declineFixture('owner-b', 'f-1');
      expect(prisma.fixture.deleteMany).toHaveBeenCalledTimes(2);
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('a decline that loses to an accept at the same moment is a 409 and writes nothing else', async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValueOnce(waiting).mockResolvedValueOnce({ id: 'f-1' });
      (prisma.fixture.deleteMany as jest.Mock).mockResolvedValue({ count: 0 });
      await expect(service(prisma).declineFixture('owner-b', 'f-1')).rejects.toThrow(ConflictException);
      expect(prisma.notification.deleteMany).not.toHaveBeenCalled();
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('a second decline at the same moment, after the row is already gone, is a 404', async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValueOnce(waiting).mockResolvedValueOnce(null);
      (prisma.fixture.deleteMany as jest.Mock).mockResolvedValue({ count: 0 });
      await expect(service(prisma).declineFixture('owner-b', 'f-1')).rejects.toThrow(NotFoundException);
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });
  });

  describe('withdrawFixture (A33-A)', () => {
    const waiting = {
      id: 'f-1', status: 'scheduled', teamAId: 'team-a', teamBId: 'team-b', teamBAcceptedAt: null,
      teamA: { createdById: 'owner-a' }, teamB: { createdById: 'owner-b' }, result: null,
    };
    const service = (prisma: PrismaService) => new GrassrootsService(prisma);

    it('404s for a non-existent fixture and deletes nothing', async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue(null);
      await expect(service(prisma).withdrawFixture('owner-a', 'f-1')).rejects.toThrow(NotFoundException);
      expect(prisma.fixture.deleteMany).not.toHaveBeenCalled();
    });

    it("403s for anyone but teamA's organiser (the opposing organiser and a stranger included) and deletes nothing", async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue(waiting);
      await expect(service(prisma).withdrawFixture('owner-b', 'f-1')).rejects.toThrow(ForbiddenException);
      await expect(service(prisma).withdrawFixture('stranger', 'f-1')).rejects.toThrow(ForbiddenException);
      expect(prisma.fixture.deleteMany).not.toHaveBeenCalled();
      expect(prisma.notification.deleteMany).not.toHaveBeenCalled();
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it.each([
      ['already accepted', { teamBAcceptedAt: new Date() }],
      ['started', { status: 'live' }],
      ['finished', { status: 'full_time', result: { id: 'r-1' } }],
      ['given a result', { result: { id: 'r-1' } }],
      ['already cancelled', { status: 'cancelled' }],
      ['against a free-text opponent (nothing waits; the existing cancel applies)', { teamBId: null, teamB: null }],
    ])('409s for a fixture that is %s, and deletes nothing', async (_label, patch) => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue({ ...waiting, ...patch });
      await expect(service(prisma).withdrawFixture('owner-a', 'f-1')).rejects.toThrow(ConflictException);
      expect(prisma.fixture.deleteMany).not.toHaveBeenCalled();
      expect(prisma.notification.deleteMany).not.toHaveBeenCalled();
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('the 409 for a fixture that was answered carries the "no longer waiting" message', async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue({ ...waiting, teamBAcceptedAt: new Date() });
      await expect(service(prisma).withdrawFixture('owner-a', 'f-1')).rejects.toThrow(
        'This fixture is no longer waiting for the opposing team to answer',
      );
    });

    it('deletes the fixture guarded on the state that was read, with its fixture notices, in one transaction', async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue(waiting);
      await expect(service(prisma).withdrawFixture('owner-a', 'f-1')).resolves.toBeUndefined();
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.fixture.deleteMany).toHaveBeenCalledWith({
        where: { id: 'f-1', teamBId: 'team-b', teamBAcceptedAt: null, status: 'scheduled', result: { is: null } },
      });
      expect(prisma.notification.deleteMany).toHaveBeenCalledWith({
        where: { payloadRefId: 'f-1', type: { in: ['fixture_scheduled', 'fixture_accepted', 'result_logged'] } },
      });
      expect(prisma.result.create).not.toHaveBeenCalled();
      expect(prisma.fixture.updateMany).not.toHaveBeenCalled();
      expect(prisma.fixture.update).not.toHaveBeenCalled();
    });

    it('tells the opposing organiser once, naming both teams in the row itself and the withdrawing organiser as its actor', async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue(waiting);
      await service(prisma).withdrawFixture('owner-a', 'f-1');
      expect(prisma.notification.create).toHaveBeenCalledTimes(1);
      expect(prisma.notification.create).toHaveBeenCalledWith({
        data: { userId: 'owner-b', type: 'fixture_withdrawn', payloadRefId: 'team-a:team-b', actorId: 'owner-a' },
      });
    });

    it('sends no notice where the two organisers have a Block between them, but still removes the fixture', async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue(waiting);
      (prisma.block.findFirst as jest.Mock).mockResolvedValue({ id: 'blk' });
      await service(prisma).withdrawFixture('owner-a', 'f-1');
      expect(prisma.fixture.deleteMany).toHaveBeenCalled();
      expect(prisma.notification.deleteMany).toHaveBeenCalled();
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('sends no notice when the opposing team has no organiser (dormant team), or both teams have the same organiser', async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue({ ...waiting, teamB: { createdById: null } });
      await service(prisma).withdrawFixture('owner-a', 'f-1');
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValue({ ...waiting, teamB: { createdById: 'owner-a' } });
      await service(prisma).withdrawFixture('owner-a', 'f-1');
      expect(prisma.fixture.deleteMany).toHaveBeenCalledTimes(2);
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('a withdraw that loses to an accept at the same moment is a 409 and writes nothing else', async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValueOnce(waiting).mockResolvedValueOnce({ id: 'f-1' });
      (prisma.fixture.deleteMany as jest.Mock).mockResolvedValue({ count: 0 });
      await expect(service(prisma).withdrawFixture('owner-a', 'f-1')).rejects.toThrow(ConflictException);
      expect(prisma.notification.deleteMany).not.toHaveBeenCalled();
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('a second withdraw (or a decline) at the same moment, after the row is already gone, is a 404', async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findUnique as jest.Mock).mockResolvedValueOnce(waiting).mockResolvedValueOnce(null);
      (prisma.fixture.deleteMany as jest.Mock).mockResolvedValue({ count: 0 });
      await expect(service(prisma).withdrawFixture('owner-a', 'f-1')).rejects.toThrow(NotFoundException);
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });
  });

  describe('listFixturesWaitingForMe', () => {
    const ROW = {
      id: 'f-1',
      scheduledAt: new Date('2026-12-30T15:00:00Z'),
      venue: 'Hackney Marshes',
      teamA: { id: 'a', name: 'Marshes FC' },
      teamB: { id: 'b', name: 'My Team' },
    };

    it("asks only for fixtures whose second team the caller organises and that are not yet accepted, newest first, with no Block between the organisers", async () => {
      const prisma = buildPrismaMock();
      (prisma.fixture.findMany as jest.Mock).mockResolvedValue([ROW]);
      await expect(new GrassrootsService(prisma).listFixturesWaitingForMe('owner-b', {})).resolves.toEqual({
        items: [ROW],
        nextCursor: null,
      });
      const args = (prisma.fixture.findMany as jest.Mock).mock.calls[0][0];
      expect(args.where.AND[0]).toMatchObject({
        teamBId: { not: null },
        teamBAcceptedAt: null,
        teamB: { is: { createdById: 'owner-b' } },
      });
      // the creator must not be someone with a Block between them and the caller (both directions)
      expect(JSON.stringify(args.where.AND[0].teamA)).toContain('"blockedBy":{"none":{"blockerId":"owner-b"}}');
      expect(JSON.stringify(args.where.AND[0].teamA)).toContain('"blocksMade":{"none":{"blockedId":"owner-b"}}');
      expect(args.orderBy).toEqual([{ scheduledAt: 'desc' }, { id: 'desc' }]);
    });

    it('selects only the creating team, the second team, the date and the venue: no contact details', async () => {
      const prisma = buildPrismaMock();
      await new GrassrootsService(prisma).listFixturesWaitingForMe('owner-b', {});
      const { select } = (prisma.fixture.findMany as jest.Mock).mock.calls[0][0];
      expect(select).toEqual({
        id: true,
        scheduledAt: true,
        venue: true,
        teamA: { select: { id: true, name: true } },
        teamB: { select: { id: true, name: true } },
      });
    });

    it('pages with the fixture cursor: one extra row means a next cursor, and a cursor narrows to older fixtures', async () => {
      const prisma = buildPrismaMock();
      const rows = [ROW, { ...ROW, id: 'f-0', scheduledAt: new Date('2026-12-29T15:00:00Z') }];
      (prisma.fixture.findMany as jest.Mock).mockResolvedValue(rows);
      const page = await new GrassrootsService(prisma).listFixturesWaitingForMe('owner-b', { limit: 1 });
      expect(page.items).toEqual([ROW]);
      expect(page.nextCursor).toBe(encodeFixtureCursor({ scheduledAt: ROW.scheduledAt, id: 'f-1' }));

      await new GrassrootsService(prisma).listFixturesWaitingForMe('owner-b', { cursor: page.nextCursor as string });
      const where = (prisma.fixture.findMany as jest.Mock).mock.calls[1][0].where;
      expect(where.AND).toHaveLength(2);
    });
  });

  // ---------- Pre-publication sensitive-content screen ----------

  describe('sensitive-content screen', () => {
    const CLEAN_TEAM = { name: 'Hackney Wick FC', city: 'London', leagueType: 'informal' } as const;
    const FLAGGED_TEAM = { name: 'Diabetes Awareness FC', city: 'London', leagueType: 'informal' } as const;

    async function expect422(promise: Promise<unknown>) {
      const err = await promise.then(
        () => null,
        (e: unknown) => e,
      );
      expect(err).toBeInstanceOf(UnprocessableEntityException);
      return (err as UnprocessableEntityException).getResponse() as Record<string, unknown>;
    }

    it('createTeam: a flagged name is refused with a 422 + code + field names (never the text), and nothing is written', async () => {
      const prisma = buildPrismaMock();
      const service = new GrassrootsService(prisma);

      const body = await expect422(service.createTeam('user-1', FLAGGED_TEAM));

      expect(body.code).toBe('sensitive_content_review_required');
      expect(body.flaggedFields).toEqual([{ field: 'name', categories: ['health'] }]);
      expect(JSON.stringify(body)).not.toMatch(/diabet/i);
      expect(prisma.grassrootsTeam.create).not.toHaveBeenCalled();
      expect(prisma.report.create).not.toHaveBeenCalled();
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('createTeam: a flagged name with confirmSensitive creates the team AND logs a system Report against it', async () => {
      const prisma = buildPrismaMock();
      (prisma.grassrootsTeam.create as jest.Mock).mockResolvedValue({ id: 't-1', ...FLAGGED_TEAM });
      const service = new GrassrootsService(prisma);

      await service.createTeam('user-1', { ...FLAGGED_TEAM, confirmSensitive: true });

      expect(prisma.grassrootsTeam.create).toHaveBeenCalledTimes(1);
      // confirmSensitive is a control flag, never persisted on the team.
      expect((prisma.grassrootsTeam.create as jest.Mock).mock.calls[0][0].data).not.toHaveProperty('confirmSensitive');
      const data = (prisma.report.create as jest.Mock).mock.calls[0][0].data;
      expect(data).toMatchObject({ reporterId: null, targetType: 'grassroots_team', targetId: 't-1' });
      expect(data).not.toHaveProperty('reporterContactEmail');
      expect(data.reason).toMatch(/^\[Automated: pre-publication sensitive-content screen\]/);
      expect(data.reason).toContain('name (health)');
      expect(data.reason).not.toMatch(/diabet/i);
    });

    it('createTeam: a clean submission is not reported', async () => {
      const prisma = buildPrismaMock();
      (prisma.grassrootsTeam.create as jest.Mock).mockResolvedValue({ id: 't-1' });
      const service = new GrassrootsService(prisma);

      await service.createTeam('user-1', CLEAN_TEAM);

      expect(prisma.report.create).not.toHaveBeenCalled();
    });

    it('createTeam: taking over a dormant team is not screened (the name/city are already public and unchanged)', async () => {
      const prisma = buildPrismaMock();
      (prisma.grassrootsTeam.findMany as jest.Mock).mockResolvedValue([
        { id: 't-9', ...FLAGGED_TEAM, createdById: null, verified: false },
      ]);
      (prisma.grassrootsTeam.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
      const service = new GrassrootsService(prisma);

      const result = await service.createTeam('user-1', FLAGGED_TEAM);

      expect(result.reclaimed).toBe(true);
      expect(prisma.report.create).not.toHaveBeenCalled();
    });

    describe('createFixture', () => {
      const BASE = { teamAId: 'a', scheduledAt: '2099-10-01T14:00:00.000Z' };

      function arm(prisma: PrismaService) {
        (prisma.grassrootsTeam.findUnique as jest.Mock).mockResolvedValue({ id: 'a' });
        (prisma.grassrootsTeam.findUniqueOrThrow as jest.Mock).mockResolvedValue({ createdById: 'user-1' });
        (prisma.fixture.create as jest.Mock).mockResolvedValue({ id: 'f-1', status: 'scheduled' });
      }

      it('a flagged venue is refused with a 422 and nothing is written', async () => {
        const prisma = buildPrismaMock();
        arm(prisma);
        const service = new GrassrootsService(prisma);

        const body = await expect422(service.createFixture('user-1', { ...BASE, venue: 'St Mary Church Hall' }));

        expect(body.code).toBe('sensitive_content_review_required');
        expect(body.flaggedFields).toEqual([{ field: 'venue', categories: ['religion'] }]);
        expect(prisma.fixture.create).not.toHaveBeenCalled();
        expect(prisma.report.create).not.toHaveBeenCalled();
      });

      it('a flagged opponentName is refused too', async () => {
        const prisma = buildPrismaMock();
        arm(prisma);
        const service = new GrassrootsService(prisma);

        const body = await expect422(service.createFixture('user-1', { ...BASE, opponentName: 'Muslim Youth FC' }));

        expect(body.flaggedFields).toEqual([{ field: 'opponentName', categories: ['religion'] }]);
      });

      it('confirmSensitive creates the fixture and logs a system Report against the fixture, in the same transaction', async () => {
        const prisma = buildPrismaMock();
        arm(prisma);
        const service = new GrassrootsService(prisma);

        await service.createFixture('user-1', { ...BASE, venue: 'St Mary Church Hall', confirmSensitive: true });

        expect((prisma.fixture.create as jest.Mock).mock.calls[0][0].data).not.toHaveProperty('confirmSensitive');
        const data = (prisma.report.create as jest.Mock).mock.calls[0][0].data;
        expect(data).toMatchObject({ reporterId: null, targetType: 'fixture', targetId: 'f-1' });
        expect(data.reason).toContain('venue (religion)');
      });

      it('403s a non-organiser BEFORE revealing the screen (no 422 for someone who may not create the fixture)', async () => {
        const prisma = buildPrismaMock();
        arm(prisma);
        (prisma.grassrootsTeam.findUniqueOrThrow as jest.Mock).mockResolvedValue({ createdById: 'someone-else' });
        const service = new GrassrootsService(prisma);

        await expect(
          service.createFixture('user-1', { ...BASE, venue: 'St Mary Church Hall' }),
        ).rejects.toThrow(ForbiddenException);
      });

      it('a clean venue is not reported', async () => {
        const prisma = buildPrismaMock();
        arm(prisma);
        const service = new GrassrootsService(prisma);

        await service.createFixture('user-1', { ...BASE, venue: 'Hackney Marshes' });

        expect(prisma.report.create).not.toHaveBeenCalled();
      });
    });
  });
});
