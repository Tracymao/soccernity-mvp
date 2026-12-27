import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { UNDER_16_RESTRICTED_CODE } from '../auth/guards/under-16-restriction.guard';
import { Under16RoomPostGuard } from './under-16-room-post.guard';

function ctx(request: object): ExecutionContext {
  return { switchToHttp: () => ({ getRequest: () => request }) } as unknown as ExecutionContext;
}

function build(opts: { isUnder16: boolean | null; post?: { banterRoomId: string | null } | null }) {
  const prisma = {
    user: { findUnique: jest.fn().mockResolvedValue(opts.isUnder16 === null ? null : { isUnder16: opts.isUnder16 }) },
    post: { findUnique: jest.fn().mockResolvedValue(opts.post ?? null) },
  };
  return { guard: new Under16RoomPostGuard(prisma as unknown as PrismaService), prisma };
}

const user = { sub: 'u1', role: 'user' };

describe('Under16RoomPostGuard', () => {
  it('lets an account that is not under 16 through without reading the post', async () => {
    const { guard, prisma } = build({ isUnder16: false });
    await expect(guard.canActivate(ctx({ user, params: { id: 'p1' }, body: {} }))).resolves.toBe(true);
    expect(prisma.post.findUnique).not.toHaveBeenCalled();
  });

  it('refuses an under-16 who creates a post in a room', async () => {
    const { guard } = build({ isUnder16: true });
    const err = await guard.canActivate(ctx({ user, params: {}, body: { banterRoomId: 'room-1' } })).catch((e) => e);
    expect(err).toBeInstanceOf(ForbiddenException);
    expect(err.getResponse()).toMatchObject({ code: UNDER_16_RESTRICTED_CODE, feature: 'banter' });
  });

  it('lets an under-16 create a post with no room (a club post)', async () => {
    const { guard } = build({ isUnder16: true });
    await expect(guard.canActivate(ctx({ user, params: {}, body: { clubPageId: 'club-1' } }))).resolves.toBe(true);
  });

  it.each(['like', 'unlike', 'comment', 'comment delete', 'save', 'unsave'])(
    'refuses an under-16 on a post in a room (%s)',
    async () => {
      const { guard } = build({ isUnder16: true, post: { banterRoomId: 'room-1' } });
      await expect(guard.canActivate(ctx({ user, params: { id: 'p1' }, body: {} }))).rejects.toBeInstanceOf(ForbiddenException);
    },
  );

  it('lets an under-16 act on a post that is not in a room, and on one that does not exist (the route answers 404)', async () => {
    const outside = build({ isUnder16: true, post: { banterRoomId: null } });
    await expect(outside.guard.canActivate(ctx({ user, params: { id: 'p1' }, body: {} }))).resolves.toBe(true);
    const missing = build({ isUnder16: true, post: null });
    await expect(missing.guard.canActivate(ctx({ user, params: { id: 'nope' }, body: {} }))).resolves.toBe(true);
  });

  it('reads the flag fresh from the database for the caller', async () => {
    const { guard, prisma } = build({ isUnder16: false });
    await guard.canActivate(ctx({ user, params: { id: 'p1' }, body: {} }));
    expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { id: 'u1' }, select: { isUnder16: true } });
  });
});
