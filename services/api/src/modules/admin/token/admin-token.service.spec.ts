import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UnauthorizedException } from '@nestjs/common';
import { InMemoryRedisFake } from '../../auth/token/test-support/in-memory-redis.fake';
import { InvalidRefreshTokenError } from '../../auth/token/token.errors';
import { AdminRefreshTokenStore } from './admin-refresh-token.store';
import { ADMIN_REFRESH_CHAIN_MAX_AGE_MS } from './admin-token.constants';
import { AdminTokenService } from './admin-token.service';
import { ADMIN_TOKEN_ISSUER, USER_TOKEN_AUDIENCE, USER_TOKEN_ISSUER } from '../../auth/token/jwt-claims';
import { createHmac } from 'crypto';

// The admin table, as the token service sees it: one `findUnique` by id, returning role, status and removedAt.
interface FakeAdminRow {
  role: string;
  accountStatus: string;
  removedAt?: Date | null;
}
const admins = new Map<string, FakeAdminRow>();
const prismaStub = {
  adminUser: { findUnique: jest.fn(async ({ where }: { where: { id: string } }) => admins.get(where.id) ?? null) },
};
// Every admin id the plain issue/verify tests use is a real, active admin unless a test changes it.
function seedAdmin(id: string, role: string, accountStatus = 'active', removedAt: Date | null = null) {
  admins.set(id, { role, accountStatus, removedAt });
}
beforeEach(() => {
  admins.clear();
  prismaStub.adminUser.findUnique.mockClear();
  for (const [id, role] of [
    ['admin-1', 'editor'], ['admin-7', 'moderator'], ['admin-9', 'editor'], ['admin-10', 'editor'], ['admin-42', 'moderator'],
  ] as const) seedAdmin(id, role);
});

// `new ConfigService(overrides)` reading `overrides` correctly (rather
// than losing to process.env) is already proven safe by @nestjs/config v4
// per token.service.spec.ts's own header comment / sprint-2/
// nestjs-11-upgrade's report — no withClearedProcessEnv() wrapper needed
// here, mirroring that file's own conclusion rather than re-litigating it.
function buildAdminTokenService(configOverrides: Record<string, unknown> = {}, redis = new InMemoryRedisFake()) {
  const jwtService = new JwtService({ secret: 'unit-test-admin-secret-do-not-use-in-real-env' });
  const refreshTokenStore = new AdminRefreshTokenStore(redis);
  const configService = new ConfigService(configOverrides);
  return new AdminTokenService(jwtService, refreshTokenStore, configService, prismaStub as never);
}

describe('AdminTokenService', () => {
  it('issues an access token whose decoded payload is exactly { sub, role, aud } plus standard JWT claims', () => {
    const tokenService = buildAdminTokenService();
    const jwtService = new JwtService({ secret: 'unit-test-admin-secret-do-not-use-in-real-env' });

    return tokenService.issueTokenPair('admin-42', 'moderator').then((pair) => {
      const decoded = jwtService.decode(pair.accessToken.token) as Record<string, unknown>;

      const keys = Object.keys(decoded).sort();
      expect(keys).toEqual(['aud', 'exp', 'iat', 'iss', 'role', 'sub'].sort());
      expect(decoded.sub).toBe('admin-42');
      expect(decoded.role).toBe('moderator');
      expect(decoded.aud).toBe('admin-console');
      // Same non-negotiable this file's User-facing sibling enforces —
      // nothing safety/state-sensitive (e.g. accountStatus) ever appears
      // inside the token itself.
      expect(decoded).not.toHaveProperty('accountStatus');
      expect(decoded).not.toHaveProperty('email');
      expect(decoded).not.toHaveProperty('fullName');
    });
  });

  it('verifies a token it just issued', async () => {
    const tokenService = buildAdminTokenService();
    const pair = await tokenService.issueTokenPair('admin-1', 'editor');

    const payload = tokenService.verifyAccessToken(pair.accessToken.token);

    expect(payload).toEqual({ sub: 'admin-1', role: 'editor', aud: 'admin-console' });
  });

  it('rejects a tampered access token', async () => {
    const tokenService = buildAdminTokenService();
    const pair = await tokenService.issueTokenPair('admin-1', 'editor');
    const tampered =
      pair.accessToken.token.slice(0, -2) + (pair.accessToken.token.endsWith('a') ? 'b' : 'a');

    expect(() => tokenService.verifyAccessToken(tampered)).toThrow(UnauthorizedException);
  });

  it('rejects an access token signed with a different secret', () => {
    const tokenService = buildAdminTokenService();
    const otherJwt = new JwtService({ secret: 'a-completely-different-secret' });
    const foreignToken = otherJwt.sign(
      { sub: 'admin-1', role: 'editor', aud: 'admin-console' },
      { expiresIn: '15m' },
    );

    expect(() => tokenService.verifyAccessToken(foreignToken)).toThrow(UnauthorizedException);
  });

  // The core isolation proof at this layer: AdminTokenService must never
  // accept a token signed by the User-facing TokenService/JwtService, even
  // though both happen to share the same { sub, role, ...(iat/exp) } shape
  // minus the `aud` claim — the separate signing secret alone already
  // guarantees this (jsonwebtoken fails signature verification before this
  // class's own `aud` check ever runs), proven directly here rather than
  // only at the guard/e2e layer.
  it('rejects a well-formed token that simply lacks the admin-console audience claim (wrong secret AND missing aud)', () => {
    const tokenService = buildAdminTokenService();
    const userStyleJwt = new JwtService({ secret: 'user-facing-secret-not-the-admin-one' });
    const userStyleToken = userStyleJwt.sign({ sub: 'user-1', role: 'fan' }, { expiresIn: '15m' });

    expect(() => tokenService.verifyAccessToken(userStyleToken)).toThrow(UnauthorizedException);
  });

  // Even if, hypothetically, ADMIN_JWT_SECRET and JWT_SECRET were ever
  // accidentally set to the same value, the `aud` claim is the second,
  // independent layer that still stops a User token from passing here.
  it('rejects a token signed with the SAME secret but missing the admin-console audience claim', () => {
    const sharedSecret = 'hypothetically-shared-secret';
    const tokenService = new AdminTokenService(
      new JwtService({ secret: sharedSecret }),
      new AdminRefreshTokenStore(new InMemoryRedisFake()),
      new ConfigService({}),
      prismaStub as never,
    );
    const userStyleJwt = new JwtService({ secret: sharedSecret });
    const userStyleToken = userStyleJwt.sign({ sub: 'user-1', role: 'admin' }, { expiresIn: '15m' });

    expect(() => tokenService.verifyAccessToken(userStyleToken)).toThrow(UnauthorizedException);
  });

  it('rejects an expired access token', async () => {
    jest.useFakeTimers();
    try {
      jest.setSystemTime(new Date('2024-01-01T00:00:00.000Z'));
      const tokenService = buildAdminTokenService({ ADMIN_JWT_ACCESS_TTL_SECONDS: -1 });
      const pair = await tokenService.issueTokenPair('admin-1', 'editor');

      expect(() => tokenService.verifyAccessToken(pair.accessToken.token)).toThrow(UnauthorizedException);
    } finally {
      jest.useRealTimers();
    }
  });

  it('rotates a refresh token: old token stops working, new pair works', async () => {
    const tokenService = buildAdminTokenService();
    const original = await tokenService.issueTokenPair('admin-7', 'moderator');

    const rotated = await tokenService.rotateRefreshToken(original.refreshToken.token);

    expect(rotated.refreshToken.token).not.toEqual(original.refreshToken.token);
    await expect(tokenService.rotateRefreshToken(original.refreshToken.token)).rejects.toThrow();
    const payload = tokenService.verifyAccessToken(rotated.accessToken.token);
    expect(payload).toEqual({ sub: 'admin-7', role: 'moderator', aud: 'admin-console' });
  });

  it('revokeRefreshToken invalidates that session', async () => {
    const tokenService = buildAdminTokenService();
    const pair = await tokenService.issueTokenPair('admin-9', 'editor');

    await tokenService.revokeRefreshToken(pair.refreshToken.token);

    await expect(tokenService.rotateRefreshToken(pair.refreshToken.token)).rejects.toThrow();
  });

  it('revokeAllSessionsForAdmin invalidates every session for that admin', async () => {
    const tokenService = buildAdminTokenService();
    const sessionA = await tokenService.issueTokenPair('admin-10', 'editor');
    const sessionB = await tokenService.issueTokenPair('admin-10', 'editor');

    await tokenService.revokeAllSessionsForAdmin('admin-10');

    await expect(tokenService.rotateRefreshToken(sessionA.refreshToken.token)).rejects.toThrow();
    await expect(tokenService.rotateRefreshToken(sessionB.refreshToken.token)).rejects.toThrow();
  });

  // W1-B: JWT hygiene for admin tokens.
  describe('claims and algorithm (W1-B)', () => {
    const SECRET = 'unit-test-admin-secret-do-not-use-in-real-env';
    const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const forge = (header: Record<string, unknown>, claims: Record<string, unknown>, alg: 'sha256' | 'sha512' | null = 'sha256') => {
      const data = `${b64(header)}.${b64(claims)}`;
      return alg ? `${data}.${createHmac(alg, SECRET).update(data).digest('base64url')}` : `${data}.`;
    };
    const base = () => ({ sub: 'admin-1', role: 'editor', aud: 'admin-console', iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 600 });

    it('signs HS256 with the admin issuer and the admin audience', async () => {
      const pair = await buildAdminTokenService().issueTokenPair('admin-1', 'editor');
      const [header, body] = pair.accessToken.token.split('.').slice(0, 2).map((p) => JSON.parse(Buffer.from(p, 'base64url').toString()));
      expect(header.alg).toBe('HS256');
      expect(body.iss).toBe(ADMIN_TOKEN_ISSUER);
      expect(body.aud).toBe('admin-console');
      expect(ADMIN_TOKEN_ISSUER).not.toBe(USER_TOKEN_ISSUER);
    });

    it('accepts a token minted BEFORE the issuer existed (aud only): admins are not signed out by the rollout', () => {
      const token = forge({ alg: 'HS256', typ: 'JWT' }, base());
      expect(buildAdminTokenService().verifyAccessToken(token)).toEqual({ sub: 'admin-1', role: 'editor', aud: 'admin-console' });
    });

    it('still requires the admin audience (a token without one is refused)', () => {
      const { aud: _aud, ...noAud } = base();
      void _aud;
      expect(() => buildAdminTokenService().verifyAccessToken(forge({ alg: 'HS256', typ: 'JWT' }, noAud))).toThrow(UnauthorizedException);
      expect(() =>
        buildAdminTokenService().verifyAccessToken(forge({ alg: 'HS256', typ: 'JWT' }, { ...base(), aud: USER_TOKEN_AUDIENCE })),
      ).toThrow(UnauthorizedException);
    });

    it.each([['a wrong issuer', 'someone-else'], ['the user issuer', USER_TOKEN_ISSUER]])('refuses a token with %s', (_label, iss) => {
      expect(() => buildAdminTokenService().verifyAccessToken(forge({ alg: 'HS256', typ: 'JWT' }, { ...base(), iss }))).toThrow(UnauthorizedException);
    });

    it('refuses HS512 and alg "none"', () => {
      const claims = { ...base(), iss: ADMIN_TOKEN_ISSUER };
      expect(() => buildAdminTokenService().verifyAccessToken(forge({ alg: 'HS512', typ: 'JWT' }, claims, 'sha512'))).toThrow(UnauthorizedException);
      expect(() => buildAdminTokenService().verifyAccessToken(forge({ alg: 'none', typ: 'JWT' }, claims, null))).toThrow(UnauthorizedException);
    });
  });
});

// The role and the account status are read from the database on every refresh and on every guarded request; nothing in the
// token or in the stored refresh record decides them.
describe('AdminTokenService: current role and status come from the database', () => {
  const DAY_MS = 24 * 60 * 60 * 1000;

  describe('rotateRefreshToken', () => {
    it('signs the new access token with the role in the database now, not the role the session started with', async () => {
      const tokenService = buildAdminTokenService();
      const original = await tokenService.issueTokenPair('admin-7', 'moderator');
      seedAdmin('admin-7', 'editor'); // demoted since sign-in

      const rotated = await tokenService.rotateRefreshToken(original.refreshToken.token);

      expect(tokenService.verifyAccessToken(rotated.accessToken.token).role).toBe('editor');
      // ...and the replacement refresh record carries the current role too, so the next rotation starts from it.
      seedAdmin('admin-7', 'superadmin');
      const again = await tokenService.rotateRefreshToken(rotated.refreshToken.token);
      expect(tokenService.verifyAccessToken(again.accessToken.token).role).toBe('superadmin');
    });

    it.each([
      ['a deactivated admin', () => seedAdmin('admin-7', 'moderator', 'deactivated')],
      ['a removed admin (status)', () => seedAdmin('admin-7', 'moderator', 'removed')],
      ['an admin with a removal time', () => seedAdmin('admin-7', 'moderator', 'active', new Date())],
      ['an admin whose row is gone', () => admins.delete('admin-7')],
    ])('refuses %s with the ordinary invalid-refresh-token error and ends every session of that admin', async (_label, change) => {
      const tokenService = buildAdminTokenService();
      const presented = await tokenService.issueTokenPair('admin-7', 'moderator');
      const otherSession = await tokenService.issueTokenPair('admin-7', 'moderator');
      change();

      const error = await tokenService.rotateRefreshToken(presented.refreshToken.token).then(() => null, (e: unknown) => e);
      expect(error).toBeInstanceOf(InvalidRefreshTokenError);

      // The OTHER session is dead too, even if the account is reactivated straight away.
      seedAdmin('admin-7', 'moderator');
      await expect(tokenService.rotateRefreshToken(otherSession.refreshToken.token)).rejects.toBeInstanceOf(InvalidRefreshTokenError);
    });

    it('an invalid refresh token never touches the database', async () => {
      const tokenService = buildAdminTokenService();
      await expect(tokenService.rotateRefreshToken('not-a-real-token')).rejects.toBeInstanceOf(InvalidRefreshTokenError);
      expect(prismaStub.adminUser.findUnique).not.toHaveBeenCalled();
    });

    it('a database error is a failed refresh: nothing is issued', async () => {
      const tokenService = buildAdminTokenService();
      const original = await tokenService.issueTokenPair('admin-7', 'moderator');
      prismaStub.adminUser.findUnique.mockRejectedValueOnce(new Error('db down'));

      await expect(tokenService.rotateRefreshToken(original.refreshToken.token)).rejects.toThrow('db down');
    });
  });

  describe('refresh chain maximum age (30 days from the sign-in)', () => {
    afterEach(() => jest.useRealTimers());

    it('refuses a rotation once 30 days have passed since the sign-in that started the chain, however often it rotated', async () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-12-01T00:00:00.000Z'));
      // A 40-day refresh TTL, so it is the chain cap (not the token's own expiry) that ends this chain.
      const tokenService = buildAdminTokenService({ ADMIN_JWT_REFRESH_TTL_DAYS: 40 });
      let pair = await tokenService.issueTokenPair('admin-1', 'editor');

      jest.setSystemTime(new Date(Date.now() + 10 * DAY_MS));
      pair = await tokenService.rotateRefreshToken(pair.refreshToken.token);
      jest.setSystemTime(new Date(Date.now() + 19 * DAY_MS)); // day 29: still inside
      pair = await tokenService.rotateRefreshToken(pair.refreshToken.token);

      jest.setSystemTime(new Date(Date.now() + 2 * DAY_MS)); // day 31: past the cap, though this token is 2 days old
      await expect(tokenService.rotateRefreshToken(pair.refreshToken.token)).rejects.toBeInstanceOf(InvalidRefreshTokenError);
    });

    it('a record written before the field existed is valid until its own expiry, and rotating it starts a bounded chain', async () => {
      const redis = new InMemoryRedisFake();
      const store = new AdminRefreshTokenStore(redis);
      const tokenService = buildAdminTokenService({}, redis);
      const legacy = await tokenService.issueTokenPair('admin-1', 'editor');
      // Strip the new field, as a record written by the previous release would be.
      const key = `admin:refresh:token:${legacy.refreshToken.token.split('.')[0]}`;
      const record = JSON.parse((await redis.get(key)) as string) as Record<string, unknown>;
      delete record.chainStartedAt;
      await redis.set(key, JSON.stringify(record), 'PX', 60_000);

      const rotated = await tokenService.rotateRefreshToken(legacy.refreshToken.token);

      const consumed = await store.verifyAndConsume(rotated.refreshToken.token);
      expect(consumed.chainStartedAt).toEqual(expect.any(Number));
      expect(Date.now() - (consumed.chainStartedAt as number)).toBeLessThan(5_000);
    });

    it('the chain start is carried unchanged through a rotation', async () => {
      const redis = new InMemoryRedisFake();
      const store = new AdminRefreshTokenStore(redis);
      const tokenService = buildAdminTokenService({}, redis);
      const first = await tokenService.issueTokenPair('admin-1', 'editor');
      const key = `admin:refresh:token:${first.refreshToken.token.split('.')[0]}`;
      const startedAt = (JSON.parse((await redis.get(key)) as string) as { chainStartedAt: number }).chainStartedAt;
      expect(startedAt).toEqual(expect.any(Number));

      const rotated = await tokenService.rotateRefreshToken(first.refreshToken.token);

      expect((await store.verifyAndConsume(rotated.refreshToken.token)).chainStartedAt).toBe(startedAt);
    });
  });

  describe('verifyActiveAccessToken (what AdminJwtAuthGuard calls on every request)', () => {
    it('returns the role in the database, not the role claim inside the token', async () => {
      const tokenService = buildAdminTokenService();
      const pair = await tokenService.issueTokenPair('admin-1', 'superadmin'); // token claims superadmin
      seedAdmin('admin-1', 'editor'); // database says editor now

      await expect(tokenService.verifyActiveAccessToken(pair.accessToken.token)).resolves.toEqual({
        sub: 'admin-1',
        role: 'editor',
        aud: 'admin-console',
      });
    });

    it.each([
      ['deactivated', () => seedAdmin('admin-1', 'editor', 'deactivated')],
      ['removed (status)', () => seedAdmin('admin-1', 'editor', 'removed')],
      ['removed (removal time)', () => seedAdmin('admin-1', 'editor', 'active', new Date())],
      ['missing', () => admins.delete('admin-1')],
    ])('refuses a %s admin with the same 401 as an invalid token', async (_label, change) => {
      const tokenService = buildAdminTokenService();
      const pair = await tokenService.issueTokenPair('admin-1', 'editor');
      change();

      const error = await tokenService.verifyActiveAccessToken(pair.accessToken.token).then(() => null, (e: unknown) => e);
      expect(error).toBeInstanceOf(UnauthorizedException);
      expect((error as UnauthorizedException).message).toBe('Invalid or expired admin access token');
    });

    it('a bad signature is refused before any database read', async () => {
      const tokenService = buildAdminTokenService();
      await expect(tokenService.verifyActiveAccessToken('not.a.token')).rejects.toBeInstanceOf(UnauthorizedException);
      expect(prismaStub.adminUser.findUnique).not.toHaveBeenCalled();
    });

    it('a database error fails the request (fail closed)', async () => {
      const tokenService = buildAdminTokenService();
      const pair = await tokenService.issueTokenPair('admin-1', 'editor');
      prismaStub.adminUser.findUnique.mockRejectedValueOnce(new Error('db down'));

      await expect(tokenService.verifyActiveAccessToken(pair.accessToken.token)).rejects.toThrow('db down');
    });

    it('Redis unreadable: the revocation marker check fails open, but the database check still applies', async () => {
      class FlakyRedis extends InMemoryRedisFake {
        override async get(key: string): Promise<string | null> {
          if (key.startsWith('admin:revoked-at:')) throw new Error('redis down');
          return super.get(key);
        }
      }
      const tokenService = buildAdminTokenService({}, new FlakyRedis());
      const pair = await tokenService.issueTokenPair('admin-1', 'editor');

      await expect(tokenService.verifyActiveAccessToken(pair.accessToken.token)).resolves.toMatchObject({ role: 'editor' });
      seedAdmin('admin-1', 'editor', 'deactivated');
      await expect(tokenService.verifyActiveAccessToken(pair.accessToken.token)).rejects.toBeInstanceOf(UnauthorizedException);
    });
  });

  it('keeps the 30-day cap as a named constant', () => {
    expect(ADMIN_REFRESH_CHAIN_MAX_AGE_MS).toBe(30 * 24 * 60 * 60 * 1000);
  });
});
