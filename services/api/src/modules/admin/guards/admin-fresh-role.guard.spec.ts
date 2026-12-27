import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { InMemoryRedisFake } from '../../auth/token/test-support/in-memory-redis.fake';
import { AdminRefreshTokenStore } from '../token/admin-refresh-token.store';
import { AdminTokenService } from '../token/admin-token.service';
import { AdminAccessTokenPayload } from '../token/admin-token.types';
import { AdminJwtAuthGuard } from './admin-jwt-auth.guard';
import { SUPERADMIN_ONLY_KEY } from './admin-role-access';
import { ADMIN_ROLES_KEY } from './admin-roles.decorator';
import { AdminRolesGuard } from './admin-roles.guard';

// The REAL AdminJwtAuthGuard, AdminTokenService and AdminRolesGuard, in the order a controller runs them, over one stand-in
// for the admin table. What is proven: an admin is judged on the role and status the database holds at the moment of the
// request, not on the role inside the access token they were issued, with no refresh or sign-in in between.
const table = new Map<string, { role: string; accountStatus: string; removedAt: Date | null }>();
const prisma = { adminUser: { findUnique: jest.fn(async ({ where }: { where: { id: string } }) => table.get(where.id) ?? null) } };

function build() {
  const tokens = new AdminTokenService(
    new JwtService({ secret: 'unit-test-admin-secret-do-not-use-in-real-env' }),
    new AdminRefreshTokenStore(new InMemoryRedisFake()),
    new ConfigService({}),
    prisma as never,
  );
  const reflector = new Reflector();
  return { tokens, jwtGuard: new AdminJwtAuthGuard(tokens), rolesGuard: new AdminRolesGuard(reflector), reflector };
}

// A request that runs both guards for a route gated to `roles` (optionally @SuperadminOnly()).
async function run(
  built: ReturnType<typeof build>,
  accessToken: string,
  roles: string[] | undefined,
  superadminOnly = false,
): Promise<AdminAccessTokenPayload> {
  const request: { headers: Record<string, string>; admin?: AdminAccessTokenPayload } = {
    headers: { authorization: `Bearer ${accessToken}` },
  };
  const handler = () => undefined;
  const cls = class {};
  jest.spyOn(built.reflector, 'getAllAndOverride').mockImplementation((key: unknown) =>
    key === ADMIN_ROLES_KEY ? roles : key === SUPERADMIN_ONLY_KEY ? superadminOnly : undefined,
  );
  const context = {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => handler,
    getClass: () => cls,
  } as unknown as ExecutionContext;
  await built.jwtGuard.canActivate(context);
  built.rolesGuard.canActivate(context);
  return request.admin as AdminAccessTokenPayload;
}

describe('admin guards: the role and status are read from the database on every request', () => {
  beforeEach(() => {
    table.clear();
    prisma.adminUser.findUnique.mockClear();
    table.set('admin-1', { role: 'superadmin', accountStatus: 'active', removedAt: null });
  });

  it('request.admin carries the database role and the route is decided on it (one query by id per request)', async () => {
    const built = build();
    const pair = await built.tokens.issueTokenPair('admin-1', 'superadmin');

    const admin = await run(built, pair.accessToken.token, ['superadmin']);

    expect(admin).toEqual({ sub: 'admin-1', role: 'superadmin', aud: 'admin-console' });
    expect(prisma.adminUser.findUnique).toHaveBeenCalledTimes(1);
    expect(prisma.adminUser.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'admin-1' } }));
  });

  it('a demoted admin loses the route on their very next request, with the access token they already hold', async () => {
    const built = build();
    const pair = await built.tokens.issueTokenPair('admin-1', 'superadmin'); // the token still claims superadmin
    await run(built, pair.accessToken.token, ['superadmin']); // fine today

    table.set('admin-1', { role: 'editor', accountStatus: 'active', removedAt: null }); // demoted

    await expect(run(built, pair.accessToken.token, ['superadmin'])).rejects.toBeInstanceOf(ForbiddenException);
    // ...and they keep what an editor may do.
    await expect(run(built, pair.accessToken.token, ['editor', 'superadmin'])).resolves.toMatchObject({ role: 'editor' });
  });

  it('a promoted admin gains the route at once (the token claim is not a ceiling either)', async () => {
    const built = build();
    table.set('admin-1', { role: 'editor', accountStatus: 'active', removedAt: null });
    const pair = await built.tokens.issueTokenPair('admin-1', 'editor');
    await expect(run(built, pair.accessToken.token, ['superadmin'])).rejects.toBeInstanceOf(ForbiddenException);

    table.set('admin-1', { role: 'superadmin', accountStatus: 'active', removedAt: null });

    await expect(run(built, pair.accessToken.token, ['superadmin'])).resolves.toMatchObject({ role: 'superadmin' });
  });

  it.each([
    ['deactivated', { role: 'superadmin', accountStatus: 'deactivated', removedAt: null }],
    ['removed', { role: 'superadmin', accountStatus: 'removed', removedAt: new Date() }],
  ])('a %s admin gets the 401 of an invalid token on a route that names no role at all', async (_label, row) => {
    const built = build();
    const pair = await built.tokens.issueTokenPair('admin-1', 'superadmin');
    table.set('admin-1', row);

    const error = await run(built, pair.accessToken.token, undefined).then(() => null, (e: unknown) => e);

    expect(error).toBeInstanceOf(UnauthorizedException);
    expect((error as UnauthorizedException).message).toBe('Invalid or expired admin access token');
  });

  it('an admin whose row is gone gets the same 401', async () => {
    const built = build();
    const pair = await built.tokens.issueTokenPair('admin-1', 'superadmin');
    table.delete('admin-1');

    await expect(run(built, pair.accessToken.token, ['superadmin'])).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('the `admin` rule is unchanged: a database role of admin passes a gate naming superadmin, but not a @SuperadminOnly one', async () => {
    const built = build();
    table.set('admin-1', { role: 'admin', accountStatus: 'active', removedAt: null });
    const pair = await built.tokens.issueTokenPair('admin-1', 'admin');

    await expect(run(built, pair.accessToken.token, ['superadmin'])).resolves.toMatchObject({ role: 'admin' });
    await expect(run(built, pair.accessToken.token, ['superadmin'], true)).rejects.toBeInstanceOf(ForbiddenException);
  });
});
