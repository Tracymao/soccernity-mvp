import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { encodeClubCursor } from '../clubs/cursor.util';
import { AdminClubsService } from './admin-clubs.service';

type Club = { id: string; name: string; league: string | null; country: string | null; memberCount: number; disabledAt?: Date | null };

function setup(clubs: Club[]) {
  const norm = (s: string | null) => (s ?? '').toLowerCase();
  const prisma = {
    $queryRaw: jest.fn(async () => clubs.map((c) => ({ id: c.id }))),
    clubPage: {
      findMany: jest.fn(async (args: { where?: { country?: { equals: string }; league?: { equals: string }; id?: { not: string } } }) => {
        const w = args.where ?? {};
        return clubs.filter(
          (c) =>
            (!w.country || norm(c.country) === norm(w.country.equals)) &&
            (!w.league || norm(c.league) === norm(w.league.equals)) &&
            (!w.id?.not || c.id !== w.id.not),
        );
      }),
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => clubs.find((c) => c.id === where.id) ?? null),
      create: jest.fn(async ({ data }: { data: Partial<Club> }) => ({ id: 'new-1', memberCount: 0, ...data })),
      update: jest.fn(async ({ where, data }: { where: { id: string }; data: Partial<Club> }) => ({ ...clubs.find((c) => c.id === where.id), ...data })),
      // CH-H57: applies the write to the in-memory row only when the row still matches the asked-for opposite state.
      updateMany: jest.fn(async ({ where, data }: { where: { id: string; disabledAt: null | { not: null } }; data: { disabledAt: Date | null } }) => {
        const row = clubs.find((c) => c.id === where.id);
        const enabled = !row?.disabledAt;
        if (!row || (where.disabledAt === null ? !enabled : enabled)) return { count: 0 };
        row.disabledAt = data.disabledAt;
        return { count: 1 };
      }),
    },
  };
  // Changes run in a transaction; the stand-in hands the same fake client to the callback.
  (prisma as unknown as { $transaction: jest.Mock }).$transaction = jest.fn((fn: (tx: unknown) => unknown) => fn(prisma));
  const auditLog = { record: jest.fn(async () => ({})) };
  const service = new AdminClubsService(prisma as never, auditLog as never);
  return { service, prisma, auditLog };
}

const ARSENAL: Club = { id: 'c1', name: 'Arsenal', league: 'Premier League', country: 'England', memberCount: 7, disabledAt: null };
const RANGERS_PL: Club = { id: 'c2', name: 'Rangers', league: 'Scottish Premiership', country: 'Scotland', memberCount: 0, disabledAt: null };

describe('AdminClubsService', () => {
  describe('createClub', () => {
    it('creates the club and writes an Activity entry (club created, name, league, country)', async () => {
      const { service, prisma, auditLog } = setup([ARSENAL]);
      const club = await service.createClub('admin-1', { name: 'Chelsea', league: 'Premier League', country: 'England' });
      expect(prisma.clubPage.create).toHaveBeenCalledWith(expect.objectContaining({ data: { name: 'Chelsea', league: 'Premier League', country: 'England' } }));
      expect(club.memberCount).toBe(0);
      expect(auditLog.record).toHaveBeenCalledWith('admin-1', 'club.created', 'club', 'new-1', 'name "Chelsea"; league "Premier League"; country "England"', expect.anything());
    });

    it('rejects the same normalised name, country and league with 409 and the plain message, and logs nothing', async () => {
      const { service, prisma, auditLog } = setup([ARSENAL]);
      const attempt = service.createClub('admin-1', { name: 'ARSENAL', league: 'premier league', country: 'england' });
      await expect(attempt).rejects.toBeInstanceOf(ConflictException);
      await expect(attempt).rejects.toMatchObject({ message: 'A club with that name already exists in premier league, england.' });
      expect(prisma.clubPage.create).not.toHaveBeenCalled();
      expect(auditLog.record).not.toHaveBeenCalled();
    });

    it('treats accents and punctuation as the same name', async () => {
      const { service } = setup([{ ...ARSENAL, id: 'c9', name: 'Atlético Madrid', league: 'La Liga', country: 'Spain' }]);
      await expect(service.createClub('a', { name: 'Atletico  Madrid', league: 'La Liga', country: 'Spain' })).rejects.toBeInstanceOf(ConflictException);
    });

    it('accepts the same name and country in a DIFFERENT league', async () => {
      const { service, prisma } = setup([RANGERS_PL]);
      await service.createClub('a', { name: 'Rangers', league: 'Scottish Championship', country: 'Scotland' });
      expect(prisma.clubPage.create).toHaveBeenCalled();
    });

    it('accepts the same name and league in a different country', async () => {
      const { service, prisma } = setup([ARSENAL]);
      await service.createClub('a', { name: 'Arsenal', league: 'Premier League', country: 'Wales' });
      expect(prisma.clubPage.create).toHaveBeenCalled();
    });

    it('a race the pre-check missed (the unique index fires, P2002) is the same 409', async () => {
      const { service, prisma } = setup([]);
      prisma.clubPage.create.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError('x', { code: 'P2002', clientVersion: 'test' }));
      await expect(service.createClub('a', { name: 'Chelsea', league: 'Premier League', country: 'England' })).rejects.toMatchObject({
        status: 409,
        message: 'A club with that name already exists in Premier League, England.',
      });
    });

    it('any other database error is not turned into a 409', async () => {
      const { service, prisma } = setup([]);
      prisma.clubPage.create.mockRejectedValueOnce(new Error('connection lost'));
      await expect(service.createClub('a', { name: 'Chelsea', league: 'L', country: 'C' })).rejects.toThrow('connection lost');
    });

    it('rejects a name with no letters or digits', async () => {
      const { service } = setup([]);
      await expect(service.createClub('a', { name: '--', league: 'League', country: 'Land' })).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('updateClub', () => {
    it('edits a subset, never touches memberCount, and logs old and new values', async () => {
      const { service, prisma, auditLog } = setup([ARSENAL]);
      const club = await service.updateClub('admin-1', 'c1', { name: 'Arsenal Football Club' });
      expect(prisma.clubPage.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'c1' }, data: { name: 'Arsenal Football Club' } }));
      expect(club.memberCount).toBe(7);
      expect(auditLog.record).toHaveBeenCalledWith('admin-1', 'club.updated', 'club', 'c1', 'name "Arsenal" -> "Arsenal Football Club"', expect.anything());
    });

    it('logs every changed field old to new', async () => {
      const { service, auditLog } = setup([ARSENAL]);
      await service.updateClub('admin-1', 'c1', { league: 'Championship', country: 'Wales' });
      expect(auditLog.record).toHaveBeenCalledWith('admin-1', 'club.updated', 'club', 'c1', 'league "Premier League" -> "Championship"; country "England" -> "Wales"', expect.anything());
    });

    it('404 for an unknown id', async () => {
      const { service } = setup([ARSENAL]);
      await expect(service.updateClub('a', 'nope', { name: 'Zed' })).rejects.toBeInstanceOf(NotFoundException);
    });

    it('400 for an empty body', async () => {
      const { service } = setup([ARSENAL]);
      await expect(service.updateClub('a', 'c1', {})).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects an edit that makes it a duplicate (same name, country AND league) with 409', async () => {
      const { service, prisma, auditLog } = setup([ARSENAL, { id: 'c3', name: 'Chelsea', league: 'Premier League', country: 'England', memberCount: 0 }]);
      await expect(service.updateClub('a', 'c3', { name: 'arsenal' })).rejects.toMatchObject({
        status: 409,
        message: 'A club with that name already exists in Premier League, England.',
      });
      expect(prisma.clubPage.update).not.toHaveBeenCalled();
      expect(auditLog.record).not.toHaveBeenCalled();
    });

    it('rejects moving a club into a league and country that already hold its name', async () => {
      const { service } = setup([ARSENAL, { id: 'c4', name: 'Arsenal', league: 'Championship', country: 'England', memberCount: 0 }]);
      await expect(service.updateClub('a', 'c4', { league: 'Premier League' })).rejects.toBeInstanceOf(ConflictException);
    });

    it('a race on edit (P2002) is the same 409 and writes no Activity entry', async () => {
      const { service, prisma, auditLog } = setup([ARSENAL]);
      prisma.clubPage.update.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError('x', { code: 'P2002', clientVersion: 'test' }));
      await expect(service.updateClub('a', 'c1', { name: 'Gunners FC' })).rejects.toMatchObject({ status: 409 });
      expect(auditLog.record).not.toHaveBeenCalled();
    });

    it('accepts an edit into a DIFFERENT league that holds the same name and country', async () => {
      const { service, prisma } = setup([RANGERS_PL, { id: 'c5', name: 'Rangers', league: 'Scottish Championship', country: 'Scotland', memberCount: 0 }]);
      await service.updateClub('a', 'c5', { name: 'Rangers Reserves' });
      expect(prisma.clubPage.update).toHaveBeenCalled();
    });

    it('does not count the club itself as a duplicate (a case-only rename)', async () => {
      const { service, prisma } = setup([ARSENAL]);
      await service.updateClub('a', 'c1', { name: 'ARSENAL' });
      expect(prisma.clubPage.update).toHaveBeenCalled();
    });

    it('sending the same values back writes nothing and logs nothing', async () => {
      const { service, prisma, auditLog } = setup([ARSENAL]);
      await service.updateClub('a', 'c1', { name: 'Arsenal', country: 'England' });
      expect(prisma.clubPage.update).not.toHaveBeenCalled();
      expect(auditLog.record).not.toHaveBeenCalled();
    });
  });

  describe('setClubDisabled (CH-H57)', () => {
    it('disables an enabled club, returns it with disabledAt set and writes one club.disabled Activity entry with the name', async () => {
      const club = { ...ARSENAL };
      const { service, prisma, auditLog } = setup([club]);
      const result = await service.setClubDisabled('admin-1', 'c1', true);
      expect(prisma.clubPage.updateMany).toHaveBeenCalledWith({ where: { id: 'c1', disabledAt: null }, data: { disabledAt: expect.any(Date) } });
      expect(result.disabledAt).toBeInstanceOf(Date);
      expect(result.memberCount).toBe(7);
      expect(auditLog.record).toHaveBeenCalledTimes(1);
      expect(auditLog.record).toHaveBeenCalledWith('admin-1', 'club.disabled', 'club', 'c1', 'name "Arsenal"', expect.anything());
    });

    it('enables a disabled club (disabledAt back to null) and writes one club.enabled entry', async () => {
      const club = { ...ARSENAL, disabledAt: new Date('2026-12-16T10:00:00Z') };
      const { service, prisma, auditLog } = setup([club]);
      const result = await service.setClubDisabled('admin-1', 'c1', false);
      expect(prisma.clubPage.updateMany).toHaveBeenCalledWith({ where: { id: 'c1', disabledAt: { not: null } }, data: { disabledAt: null } });
      expect(result.disabledAt).toBeNull();
      expect(auditLog.record).toHaveBeenCalledWith('admin-1', 'club.enabled', 'club', 'c1', 'name "Arsenal"', expect.anything());
    });

    it('is idempotent: disabling a disabled club (or enabling an enabled one) returns it unchanged, with no write and no Activity entry', async () => {
      const at = new Date('2026-12-16T10:00:00Z');
      const disabled = setup([{ ...ARSENAL, disabledAt: at }]);
      expect((await disabled.service.setClubDisabled('a', 'c1', true)).disabledAt).toBe(at);
      const enabled = setup([{ ...ARSENAL }]);
      await enabled.service.setClubDisabled('a', 'c1', false);
      for (const t of [disabled, enabled]) {
        expect(t.prisma.clubPage.updateMany).not.toHaveBeenCalled();
        expect(t.auditLog.record).not.toHaveBeenCalled();
      }
    });

    it('a request that lost a race (the row changed state first) writes no second Activity entry', async () => {
      const t = setup([{ ...ARSENAL }]);
      t.prisma.clubPage.updateMany.mockResolvedValueOnce({ count: 0 });
      await t.service.setClubDisabled('a', 'c1', true);
      expect(t.auditLog.record).not.toHaveBeenCalled();
    });

    it('404 for an unknown id, and nothing is written', async () => {
      const t = setup([ARSENAL]);
      await expect(t.service.setClubDisabled('a', 'nope', true)).rejects.toBeInstanceOf(NotFoundException);
      expect(t.prisma.clubPage.updateMany).not.toHaveBeenCalled();
      expect(t.auditLog.record).not.toHaveBeenCalled();
    });

    it('a disabled club can still be edited, and still counts for the duplicate rule', async () => {
      const t = setup([{ ...ARSENAL, disabledAt: new Date() }]);
      await t.service.updateClub('a', 'c1', { name: 'Arsenal FC' });
      expect(t.prisma.clubPage.update).toHaveBeenCalled();
      await expect(t.service.createClub('a', { name: 'ARSENAL', league: 'Premier League', country: 'England' })).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('getFilters', () => {
    it('returns distinct countries and leagues, sorted case-insensitively, leagues unique by name plus country', async () => {
      const { service, prisma } = setup([]);
      prisma.clubPage.findMany
        .mockResolvedValueOnce([{ country: 'scotland' }, { country: 'England' }, { country: 'Nigeria' }] as never)
        .mockResolvedValueOnce([
          { league: 'Premier League', country: 'England' },
          { league: 'premiership', country: 'Scotland' },
          { league: 'Championship', country: 'England' },
          { league: 'Premier League', country: 'Scotland' },
        ] as never);
      const out = await service.getFilters();
      expect(out.countries).toEqual(['England', 'Nigeria', 'scotland']);
      expect(out.leagues).toEqual([
        { name: 'Championship', country: 'England' },
        { name: 'Premier League', country: 'England' },
        { name: 'Premier League', country: 'Scotland' },
        { name: 'premiership', country: 'Scotland' },
      ]);
      expect(prisma.clubPage.findMany).toHaveBeenCalledWith(expect.objectContaining({ distinct: ['country'] }));
      expect(prisma.clubPage.findMany).toHaveBeenCalledWith(expect.objectContaining({ distinct: ['league', 'country'] }));
    });

    it('an empty catalogue gives empty lists', async () => {
      const { service, prisma } = setup([]);
      prisma.clubPage.findMany.mockResolvedValueOnce([] as never).mockResolvedValueOnce([] as never);
      expect(await service.getFilters()).toEqual({ countries: [], leagues: [] });
    });
  });

  describe('listClubs', () => {
    it('pages 20 by default, 50 at most, with a next cursor, and returns only the five fields', async () => {
      const { service, prisma } = setup([]);
      prisma.clubPage.findMany.mockResolvedValueOnce(Array.from({ length: 21 }, (_, i) => ({ id: `i${i}`, name: `C${i}`, league: 'L', country: 'X', memberCount: 0 })) as never);
      const page = await service.listClubs({});
      expect(prisma.clubPage.findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 21, orderBy: [{ name: 'asc' }, { id: 'asc' }], select: { id: true, name: true, league: true, country: true, memberCount: true, disabledAt: true } }));
      expect(page.items).toHaveLength(20);
      expect(page.nextCursor).toBe(encodeClubCursor({ name: 'C19', id: 'i19' }));
      await service.listClubs({ limit: 500 });
      expect(prisma.clubPage.findMany).toHaveBeenLastCalledWith(expect.objectContaining({ take: 51 }));
    });

    it('CH-H57: status filters the list: active = disabledAt null, disabled = disabledAt not null, all (or absent) adds nothing', async () => {
      const { service, prisma } = setup([ARSENAL]);
      const whereOf = () => (prisma.clubPage.findMany.mock.calls.at(-1) as unknown as [{ where: unknown }])[0].where;
      await service.listClubs({ status: 'active' });
      expect(whereOf()).toEqual({ AND: [{ disabledAt: null }] });
      await service.listClubs({ status: 'disabled' });
      expect(whereOf()).toEqual({ AND: [{ disabledAt: { not: null } }] });
      await service.listClubs({ status: 'all' });
      expect(whereOf()).toEqual({});
      await service.listClubs({});
      expect(whereOf()).toEqual({});
    });

    it('filters by country and league (case insensitive) and by a substring name search', async () => {
      const { service, prisma } = setup([ARSENAL]);
      await service.listClubs({ country: 'england', league: 'premier league', q: 'senal' });
      const where = (prisma.clubPage.findMany.mock.calls.at(-1) as unknown as [{ where: { AND: unknown[] } }])[0].where;
      expect(where.AND).toEqual([
        { country: { equals: 'england', mode: 'insensitive' } },
        { league: { equals: 'premier league', mode: 'insensitive' } },
        { id: { in: ['c1'] } },
      ]);
      expect(prisma.$queryRaw).toHaveBeenCalled();
    });
  });
});

describe('AdminClubsService: the audit row shares the change\'s transaction', () => {
  it('create, edit and disable each write the row with the transaction client and nothing outside it', async () => {
    const { service, prisma, auditLog } = setup([{ ...ARSENAL }]);
    const tx = { ...(prisma as object), marker: 'tx' };
    (prisma as unknown as { $transaction: jest.Mock }).$transaction.mockImplementation((fn: (t: unknown) => unknown) => fn(tx));
    await service.createClub('admin-1', { name: 'Chelsea', league: 'Premier League', country: 'England' });
    await service.updateClub('admin-1', 'c1', { name: 'Arsenal FC' });
    await service.setClubDisabled('admin-1', 'c1', true);
    expect(auditLog.record).toHaveBeenCalledTimes(3);
    for (const call of auditLog.record.mock.calls as unknown as unknown[][]) expect(call[5]).toBe(tx);
    expect((prisma as unknown as { $transaction: jest.Mock }).$transaction).toHaveBeenCalledTimes(3);
  });

  it('a failed audit write fails the change (so it is rolled back, not committed without its row)', async () => {
    const { service, auditLog } = setup([{ ...ARSENAL }]);
    auditLog.record.mockRejectedValueOnce(new Error('audit down'));
    await expect(service.updateClub('admin-1', 'c1', { name: 'Arsenal FC' })).rejects.toThrow('audit down');
  });
});
