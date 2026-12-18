import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UnauthorizedException } from '@nestjs/common';
import { InMemoryRedisFake } from './test-support/in-memory-redis.fake';
import { RefreshTokenStore } from './refresh-token.store';
import { TokenService } from './token.service';
import { USER_TOKEN_AUDIENCE, USER_TOKEN_ISSUER } from './jwt-claims';
import { createHmac } from 'crypto';

// @nestjs/config v3's ConfigService.get() checked process.env BEFORE the
// internalConfig object passed to `new ConfigService(...)` (see
// node_modules/@nestjs/config/dist/config.service.js: validated-env,
// then process.env, then internalConfig, then default, under v3). If a real
// .env had already loaded a key this test is trying to override —
// JWT_ACCESS_TTL_SECONDS=900, say — into process.env, the override
// below was silently ignored and ConfigService returned the .env value
// instead. Clearing the overridden keys from process.env for the
// duration of construction (TokenService reads config exactly once,
// in its own constructor, and caches it) closed that gap.
//
// UPDATE (NestJS 10 -> 11 / @nestjs/config v3 -> v4 upgrade,
// sprint-2/nestjs-11-upgrade): v4 inverts this precedence —
// getFromInternalConfig() now runs BEFORE getFromProcessEnv() (confirmed
// directly against v4's own config.service.js, and by a dedicated
// regression test in src/config-precedence.spec.ts). That means the
// scenario this helper exists to prevent is now structurally impossible:
// `new ConfigService(configOverrides)` always has its overrides win over
// process.env regardless of what's already set, with or without this
// helper. withClearedProcessEnv() is left in place deliberately —
// redundant-but-harmless, not wrong — rather than removed, since deleting
// it buys nothing and this comment is the explicit record for why it's no
// longer load-bearing, per this upgrade's own report.
function withClearedProcessEnv<T>(keys: string[], fn: () => T): T {
  const saved = new Map<string, string | undefined>();
  for (const key of keys) {
    saved.set(key, process.env[key]);
    delete process.env[key];
  }
  try {
    return fn();
  } finally {
    for (const [key, value] of saved) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
}

// These tests are about tokens, not account state (AccountStatusGate has its own spec): every account is open here.
const openAccountGate = { isBlocked: async () => false, forget: async () => undefined } as never;

function buildTokenService(configOverrides: Record<string, unknown> = {}) {
  return withClearedProcessEnv(Object.keys(configOverrides), () => {
    const jwtService = new JwtService({ secret: 'unit-test-secret-do-not-use-in-real-env' });
    const refreshTokenStore = new RefreshTokenStore(new InMemoryRedisFake());
    const configService = new ConfigService(configOverrides);
    return new TokenService(jwtService, refreshTokenStore, configService, openAccountGate);
  });
}

describe('TokenService', () => {
  it('issues an access token whose decoded payload is exactly { sub, role } plus standard JWT claims', () => {
    const tokenService = buildTokenService();
    const jwtService = new JwtService({ secret: 'unit-test-secret-do-not-use-in-real-env' });

    return tokenService.issueTokenPair('user-42', 'fan').then((pair) => {
      const decoded = jwtService.decode(pair.accessToken.token) as Record<string, unknown>;

      // The non-negotiable from CLAUDE.md / Build Plan Section 5.7: no
      // isMinor, no consentStatus, no other field — just identity + role
      // (plus jsonwebtoken's own iat/exp).
      const keys = Object.keys(decoded).sort();
      expect(keys).toEqual(['aud', 'exp', 'iat', 'iss', 'role', 'sub'].sort());
      expect(decoded.sub).toBe('user-42');
      expect(decoded.role).toBe('fan');
      expect(decoded).not.toHaveProperty('isMinor');
      expect(decoded).not.toHaveProperty('is_minor');
      expect(decoded).not.toHaveProperty('consentStatus');
      expect(decoded).not.toHaveProperty('consent_status');
    });
  });

  it('verifies a token it just issued', async () => {
    const tokenService = buildTokenService();
    const pair = await tokenService.issueTokenPair('user-1', 'player');

    const payload = tokenService.verifyAccessToken(pair.accessToken.token);

    expect(payload).toEqual({ sub: 'user-1', role: 'player' });
  });

  it('rejects a tampered access token', async () => {
    const tokenService = buildTokenService();
    const pair = await tokenService.issueTokenPair('user-1', 'player');
    const tampered = pair.accessToken.token.slice(0, -2) + (pair.accessToken.token.endsWith('a') ? 'b' : 'a');

    expect(() => tokenService.verifyAccessToken(tampered)).toThrow(UnauthorizedException);
  });

  it('rejects an access token signed with a different secret', () => {
    const tokenService = buildTokenService();
    const otherJwt = new JwtService({ secret: 'a-completely-different-secret' });
    const foreignToken = otherJwt.sign({ sub: 'user-1', role: 'player' }, { expiresIn: '15m' });

    expect(() => tokenService.verifyAccessToken(foreignToken)).toThrow(UnauthorizedException);
  });

  it('rejects an expired access token', async () => {
    // Was previously `JWT_ACCESS_TTL_SECONDS: -1` against the real clock:
    // signing and verifying both read Date.now(), so "already expired"
    // depended on the two calls landing in the same wall-clock second —
    // true almost always, but not guaranteed under CI/full-suite load, which
    // made this test flaky (confirmed 5/5 pass in isolation, intermittent
    // failures alongside the full suite). Freezing the clock removes the
    // race entirely: sign and verify now read the identical fake "now", so
    // exp = iat - 1 is deterministically in the past every run.
    jest.useFakeTimers();
    try {
      jest.setSystemTime(new Date('2024-01-01T00:00:00.000Z'));
      const tokenService = buildTokenService({ JWT_ACCESS_TTL_SECONDS: -1 });
      const pair = await tokenService.issueTokenPair('user-1', 'player');

      expect(() => tokenService.verifyAccessToken(pair.accessToken.token)).toThrow(UnauthorizedException);
    } finally {
      jest.useRealTimers();
    }
  });

  it('rotates a refresh token: old token stops working, new pair works', async () => {
    const tokenService = buildTokenService();
    const original = await tokenService.issueTokenPair('user-7', 'fan');

    const rotated = await tokenService.rotateRefreshToken(original.refreshToken.token);

    expect(rotated.refreshToken.token).not.toEqual(original.refreshToken.token);
    // Old refresh token is now dead.
    await expect(tokenService.rotateRefreshToken(original.refreshToken.token)).rejects.toThrow();
    // New one works and reflects the same identity.
    const payload = tokenService.verifyAccessToken(rotated.accessToken.token);
    expect(payload).toEqual({ sub: 'user-7', role: 'fan' });
  });

  it('revokeRefreshToken invalidates that session', async () => {
    const tokenService = buildTokenService();
    const pair = await tokenService.issueTokenPair('user-9', 'fan');

    await tokenService.revokeRefreshToken(pair.refreshToken.token);

    await expect(tokenService.rotateRefreshToken(pair.refreshToken.token)).rejects.toThrow();
  });

  it('revokeAllSessionsForUser invalidates every session for that user', async () => {
    const tokenService = buildTokenService();
    const sessionA = await tokenService.issueTokenPair('user-10', 'fan');
    const sessionB = await tokenService.issueTokenPair('user-10', 'fan');

    await tokenService.revokeAllSessionsForUser('user-10');

    await expect(tokenService.rotateRefreshToken(sessionA.refreshToken.token)).rejects.toThrow();
    await expect(tokenService.rotateRefreshToken(sessionB.refreshToken.token)).rejects.toThrow();
  });

  // W1-B: JWT hygiene. HS256 pinned, an issuer and an audience on user tokens, and a grace window for tokens minted before them.
  describe('claims and algorithm (W1-B)', () => {
    const SECRET = 'unit-test-secret-do-not-use-in-real-env';
    const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
    // Signs by hand so a test can choose the header and claims freely.
    const forge = (header: Record<string, unknown>, claims: Record<string, unknown>, alg: 'sha256' | 'sha512' | null = 'sha256') => {
      const data = `${b64(header)}.${b64(claims)}`;
      return alg ? `${data}.${createHmac(alg, SECRET).update(data).digest('base64url')}` : `${data}.`;
    };
    const base = () => ({ sub: 'user-1', role: 'fan', iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 600 });

    it('signs HS256 with the user issuer and audience', async () => {
      const pair = await buildTokenService().issueTokenPair('user-1', 'fan');
      const [header, body] = pair.accessToken.token.split('.').slice(0, 2).map((p) => JSON.parse(Buffer.from(p, 'base64url').toString()));
      expect(header.alg).toBe('HS256');
      expect(body.iss).toBe(USER_TOKEN_ISSUER);
      expect(body.aud).toBe(USER_TOKEN_AUDIENCE);
    });

    it('the user issuer and audience differ from the admin ones', () => {
      expect(USER_TOKEN_ISSUER).not.toBe('soccernity-api:admin');
      expect(USER_TOKEN_AUDIENCE).not.toBe('admin-console');
    });

    it('accepts a token minted BEFORE the claims existed (no iss, no aud): nobody is signed out by the rollout', () => {
      const token = forge({ alg: 'HS256', typ: 'JWT' }, base());
      expect(buildTokenService().verifyAccessToken(token)).toEqual({ sub: 'user-1', role: 'fan' });
    });

    it('accepts a token with the right iss and aud', () => {
      const token = forge({ alg: 'HS256', typ: 'JWT' }, { ...base(), iss: USER_TOKEN_ISSUER, aud: USER_TOKEN_AUDIENCE });
      expect(buildTokenService().verifyAccessToken(token).sub).toBe('user-1');
    });

    it.each([
      ['a wrong issuer', { iss: 'someone-else' }],
      ['the admin issuer', { iss: 'soccernity-api:admin' }],
      ['a wrong audience', { aud: 'someone-else' }],
      ['the admin audience', { aud: 'admin-console' }],
      ['an audience list without ours', { aud: ['a', 'b'] }],
      ['a non-string audience', { aud: 7 }],
    ])('refuses a token with %s (a WRONG claim is never accepted, grace or not)', (_label, extra) => {
      const token = forge({ alg: 'HS256', typ: 'JWT' }, { ...base(), ...extra });
      expect(() => buildTokenService().verifyAccessToken(token)).toThrow(UnauthorizedException);
    });

    it('refuses a token signed with another algorithm, even with the right secret (HS512)', () => {
      const token = forge({ alg: 'HS512', typ: 'JWT' }, { ...base(), iss: USER_TOKEN_ISSUER, aud: USER_TOKEN_AUDIENCE }, 'sha512');
      expect(() => buildTokenService().verifyAccessToken(token)).toThrow(UnauthorizedException);
    });

    it('refuses alg "none"', () => {
      const token = forge({ alg: 'none', typ: 'JWT' }, { ...base(), iss: USER_TOKEN_ISSUER, aud: USER_TOKEN_AUDIENCE }, null);
      expect(() => buildTokenService().verifyAccessToken(token)).toThrow(UnauthorizedException);
    });
  });
});

describe('TokenService.verifyActiveAccessToken -- account state', () => {
  function build(blocked: boolean) {
    const jwtService = new JwtService({ secret: 'unit-test-secret-do-not-use-in-real-env' });
    const store = new RefreshTokenStore(new InMemoryRedisFake());
    const gate = { isBlocked: jest.fn(async () => blocked), forget: jest.fn(async () => undefined) };
    const service = new TokenService(jwtService, store, new ConfigService({}), gate as never);
    return { service, store, gate };
  }

  it('accepts a valid token for an account that may use the API, after asking the gate about that user', async () => {
    const { service, gate } = build(false);
    const pair = await service.issueTokenPair('user-1', 'fan');
    await expect(service.verifyActiveAccessToken(pair.accessToken.token)).resolves.toEqual({ sub: 'user-1', role: 'fan' });
    expect(gate.isBlocked).toHaveBeenCalledWith('user-1');
  });

  it('refuses a still-valid token (same 401 as an invalid one) when the account is suspended or pending deletion', async () => {
    const { service } = build(true);
    const pair = await service.issueTokenPair('user-1', 'fan');
    await expect(service.verifyActiveAccessToken(pair.accessToken.token)).rejects.toThrow(UnauthorizedException);
    await expect(service.verifyActiveAccessToken(pair.accessToken.token)).rejects.toThrow('Invalid or expired access token');
  });

  it('still asks the gate when the revocation marker cannot be read (Redis down is no longer a way past it)', async () => {
    const { service, store, gate } = build(true);
    const pair = await service.issueTokenPair('user-1', 'fan');
    jest.spyOn(store, 'getSessionsRevokedAt').mockRejectedValue(new Error('redis down'));
    await expect(service.verifyActiveAccessToken(pair.accessToken.token)).rejects.toThrow(UnauthorizedException);
    expect(gate.isBlocked).toHaveBeenCalled();
  });

  it('drops the cached account status when a session is issued and when sessions are revoked', async () => {
    const { service, gate } = build(false);
    await service.issueTokenPair('user-1', 'fan');
    expect(gate.forget).toHaveBeenCalledWith('user-1');
    gate.forget.mockClear();
    await service.revokeAllSessionsForUser('user-1');
    expect(gate.forget).toHaveBeenCalledWith('user-1');
  });

  it('does not ask the gate for a token that is already invalid', async () => {
    const { service, gate } = build(false);
    await expect(service.verifyActiveAccessToken('not-a-token')).rejects.toThrow(UnauthorizedException);
    expect(gate.isBlocked).not.toHaveBeenCalled();
  });
});
