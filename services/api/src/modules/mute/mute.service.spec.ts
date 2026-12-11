import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { MuteController } from './mute.controller';
import { encodeMuteCursor } from './mute.cursor';
import { MuteService } from './mute.service';

function p2002() {
  return new Prisma.PrismaClientKnownRequestError('unique', { code: 'P2002', clientVersion: 'x' });
}

function buildPrisma() {
  return {
    user: { findUnique: jest.fn() },
    mute: { create: jest.fn(), deleteMany: jest.fn().mockResolvedValue({ count: 1 }), findMany: jest.fn().mockResolvedValue([]) },
  } as unknown as PrismaService;
}

const visibleUser = { id: 't', isMinor: false, accountStatus: 'active', guardian: null };

describe('MuteService (sprint-6/muted-accounts-list)', () => {
  let prisma: PrismaService;
  let service: MuteService;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const p = () => prisma as any;
  beforeEach(() => {
    prisma = buildPrisma();
    service = new MuteService(prisma);
  });

  it('mutes a visible person', async () => {
    p().user.findUnique.mockResolvedValue(visibleUser);
    expect(await service.muteUser('me', 't')).toEqual({ userId: 't', muted: true });
    expect(p().mute.create).toHaveBeenCalledWith({ data: { muterId: 'me', mutedId: 't' } });
  });

  it('cannot mute yourself (400, before any read)', async () => {
    await expect(service.muteUser('me', 'me')).rejects.toBeInstanceOf(BadRequestException);
    expect(p().user.findUnique).not.toHaveBeenCalled();
    expect(p().mute.create).not.toHaveBeenCalled();
  });

  it('muting twice is a harmless 200', async () => {
    p().user.findUnique.mockResolvedValue(visibleUser);
    p().mute.create.mockRejectedValue(p2002());
    expect(await service.muteUser('me', 't')).toEqual({ userId: 't', muted: true });
  });

  it('rethrows any other database error', async () => {
    p().user.findUnique.mockResolvedValue(visibleUser);
    p().mute.create.mockRejectedValue(new Error('db down'));
    await expect(service.muteUser('me', 't')).rejects.toThrow('db down');
  });

  it.each([
    ['missing', null],
    ['not active', { ...visibleUser, accountStatus: 'deactivated' }],
    ['restricted-pending minor', { ...visibleUser, isMinor: true, guardian: { consentStatus: 'pending' } }],
  ])('a %s account is a 404 (no existence signal)', async (_n, user) => {
    p().user.findUnique.mockResolvedValue(user);
    await expect(service.muteUser('me', 't')).rejects.toBeInstanceOf(NotFoundException);
    expect(p().mute.create).not.toHaveBeenCalled();
  });

  it('unmute is idempotent (not muted is still 200) and cannot target yourself', async () => {
    p().mute.deleteMany.mockResolvedValue({ count: 0 });
    expect(await service.unmuteUser('me', 't')).toEqual({ userId: 't', muted: false });
    expect(p().mute.deleteMany).toHaveBeenCalledWith({ where: { muterId: 'me', mutedId: 't' } });
    await expect(service.unmuteUser('me', 'me')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('lists the caller only, newest first, cursor by sequence, public name only, no dates', async () => {
    p().mute.findMany.mockResolvedValue([
      { sequence: 9, muted: { id: 'a', username: 'ada_9', displayName: 'Ada Obi' } },
      { sequence: 8, muted: { id: 'b', username: null, displayName: 'Real Name' } },
      { sequence: 7, muted: { id: 'c', username: 'cy', displayName: 'Cy' } },
    ]);
    const page = await service.listMuted('me', { limit: 2 });
    const args = p().mute.findMany.mock.calls[0][0];
    expect(args.where).toEqual({ muterId: 'me' });
    expect(args.orderBy).toEqual({ sequence: 'desc' });
    expect(args.take).toBe(3);
    expect(page.items).toEqual([
      { id: 'a', publicName: 'ada_9' },
      { id: 'b', publicName: 'Soccernity member' },
    ]);
    expect(page.nextCursor).toBe(encodeMuteCursor(8));
    expect(JSON.stringify(page)).not.toMatch(/createdAt|Real Name|Ada Obi/);
  });

  it('the next page starts after the cursor and ends with a null cursor', async () => {
    await service.listMuted('me', { cursor: encodeMuteCursor(8) });
    expect(p().mute.findMany.mock.calls[0][0].where).toEqual({ muterId: 'me', sequence: { lt: 8 } });
    expect((await service.listMuted('me', {})).nextCursor).toBeNull();
    await expect(service.listMuted('me', { cursor: 'garbage' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('the controller acts as the TOKEN subject and serves the list to its owner only', async () => {
    const svc = { muteUser: jest.fn(), unmuteUser: jest.fn(), listMuted: jest.fn().mockResolvedValue({ items: [], nextCursor: null }) };
    const ctl = new MuteController(svc as unknown as MuteService);
    const me = { sub: 'me' } as never;
    await ctl.mute('t', me);
    await ctl.unmute('t', me);
    expect(svc.muteUser).toHaveBeenCalledWith('me', 't');
    expect(svc.unmuteUser).toHaveBeenCalledWith('me', 't');
    await expect(ctl.list('someone-else', me, {})).rejects.toBeInstanceOf(ForbiddenException);
    expect(svc.listMuted).not.toHaveBeenCalled();
    await ctl.list('me', me, {});
    expect(svc.listMuted).toHaveBeenCalledWith('me', {});
  });
});
