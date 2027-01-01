import { buildTestDobEncryption } from '../../crypto/test-dob-encryption';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UnauthorizedException } from '@nestjs/common';
import { InMemoryRedisFake } from './token/test-support/in-memory-redis.fake';
import { RefreshTokenStore } from './token/refresh-token.store';
import { TokenService } from './token/token.service';
import { PasswordService } from './password/password.service';
import { ACCOUNT_DEACTIVATED_CODE, AuthService } from './auth.service';
import { AuthResponse } from './auth-response.mapper';

// Minimal fake standing in for PrismaService — only the methods AuthService
// actually calls. Keeps this a fast unit test while still exercising
// AuthService's real logic (including the real PasswordService and a real
// TokenService/RefreshTokenStore pair, same as token.service.spec.ts's
// pattern) rather than mocking those away too.
//
// The seeded record now carries the full set of fields
// auth-response.mapper.ts's toAuthUserSummary() reads (email, phone,
// displayName, dateOfBirth, isMinor, verificationStatus, createdAt), not
// just the {id, role, passwordHash} login previously needed — since login()
// now shapes a `user` object into its response too.
//
// sprint-1/f5-f6-missing-endpoints added accountStatus (defaulting to
// 'active', matching prisma/schema.prisma's own column default) plus a
// findUnique-by-id path and a real update() -- changePassword/
// deactivateAccount/deleteAccount/reactivateAccount all read/write a user
// by id, not just by email the way login() alone needed.
interface FakeUserRecord {
  id: string;
  role: string;
  passwordHash: string;
  email: string;
  phone: string | null;
  displayName: string;
  username: string | null;
  dateOfBirth: string; // ciphertext
  isMinor: boolean;
  verificationStatus: string;
  createdAt: Date;
  accountStatus: string;
  pendingDeletionAt: Date | null;
}

const DEFAULT_SEED_FIELDS = {
  phone: null,
  displayName: 'Test Player',
  username: null,
  dateOfBirth: buildTestDobEncryption().encrypt(new Date('1995-01-01')),
  isMinor: false,
  verificationStatus: 'unverified',
  createdAt: new Date('2026-08-16T00:00:00.000Z'),
  accountStatus: 'active',
  pendingDeletionAt: null,
};

class FakePrismaUsers {
  private usersByEmail = new Map<string, FakeUserRecord>();
  private usersById = new Map<string, FakeUserRecord>();
  // B-030: login() looks a MINOR's Guardian.consentStatus up fresh so the
  // response can carry the onboarding state. Records every lookup so a test
  // can prove adults never trigger one.
  private guardianStatusByMinorId = new Map<string, string>();
  guardianLookups: string[] = [];

  guardian = {
    findUnique: async ({ where }: { where: { minorUserId: string } }) => {
      this.guardianLookups.push(where.minorUserId);
      const status = this.guardianStatusByMinorId.get(where.minorUserId);
      return status === undefined ? null : { consentStatus: status };
    },
  };

  seedGuardian(minorUserId: string, consentStatus: string) {
    this.guardianStatusByMinorId.set(minorUserId, consentStatus);
  }

  user = {
    findUnique: async ({ where }: { where: { email?: string; id?: string } }) => {
      if (where.email !== undefined) return this.usersByEmail.get(where.email) ?? null;
      if (where.id !== undefined) return this.usersById.get(where.id) ?? null;
      return null;
    },
    update: async ({
      where: { id },
      data,
    }: {
      where: { id: string };
      data: Partial<FakeUserRecord>;
    }) => {
      const existing = this.usersById.get(id);
      if (!existing) {
        throw new Error(`FakePrismaUsers.update: no seeded user with id ${id}`);
      }
      const updated: FakeUserRecord = { ...existing, ...data };
      this.usersById.set(id, updated);
      this.usersByEmail.set(updated.email, updated);
      return updated;
    },
  };

  seed(
    email: string,
    record: { id: string; role: string; passwordHash: string } & Partial<
      Omit<FakeUserRecord, 'id' | 'role' | 'passwordHash'>
    >,
  ) {
    const full: FakeUserRecord = { email, ...DEFAULT_SEED_FIELDS, ...record };
    this.usersByEmail.set(email, full);
    this.usersById.set(full.id, full);
  }
}

// B-086: login() and reactivateAccount() may now answer with a two-factor challenge. Every account seeded in this
// file has two-factor OFF, so a challenge here would be a bug; this subclass narrows the declared return type back
// to the session so the (many) assertions below keep reading tokens off the result. Two-factor sign-in itself is
// covered by two-factor/*.spec.ts and test/two-factor.e2e-spec.ts.
class SessionAuthService extends AuthService {
  override async login(...args: Parameters<AuthService['login']>): Promise<AuthResponse> {
    const result = await super.login(...args);
    if ('twoFactorRequired' in result) throw new Error('unexpected two-factor challenge');
    return result;
  }

  override async reactivateAccount(...args: Parameters<AuthService['reactivateAccount']>): Promise<AuthResponse> {
    const result = await super.reactivateAccount(...args);
    if ('twoFactorRequired' in result) throw new Error('unexpected two-factor challenge');
    return result;
  }
}

async function buildHarness() {
  const passwordService = new PasswordService();
  const jwtService = new JwtService({ secret: 'unit-test-secret-do-not-use-in-real-env' });
  const refreshTokenStore = new RefreshTokenStore(new InMemoryRedisFake());
  const configService = new ConfigService({});
  const tokenService = new TokenService(jwtService, refreshTokenStore, configService, { isBlocked: async () => false, forget: async () => undefined } as never);
  const prisma = new FakePrismaUsers();

  // Two-factor has its own specs; accounts seeded here have it off, so the service is never reached.
  const twoFactorStub = { issueChallenge: jest.fn(), completeChallenge: jest.fn() };
  const authService = new SessionAuthService(
    prisma as never,
    passwordService,
    tokenService,
    buildTestDobEncryption(),
    twoFactorStub as never,
    // B-276: no recovery request is waiting; accounts here have two-factor off, so it is never reached.
    { findWaiting: jest.fn(), cancelWaitingOnSignIn: jest.fn() } as never,
  );
  await authService.onModuleInit();

  return { authService, prisma, passwordService, tokenService };
}

describe('AuthService', () => {
  describe('login', () => {
    it('issues a token pair on correct credentials', async () => {
      const { authService, prisma, passwordService } = await buildHarness();
      const passwordHash = await passwordService.hash('correct-horse-battery-staple');
      prisma.seed('player@example.com', { id: 'user-1', role: 'fan', passwordHash });

      const result = await authService.login('player@example.com', 'correct-horse-battery-staple');

      expect(result.accessToken).toEqual(expect.any(String));
      expect(result.refreshToken).toEqual(expect.any(String));
      expect(result.accessTokenExpiresIn).toBeGreaterThan(0);
    });

    // sprint-2/auth-response-shape-reconciliation: login's response now
    // also carries a `user` summary (auth-response.mapper.ts's
    // toAuthUserSummary/AuthResponse), matching /auth/register's shape.
    // isMinor/verificationStatus are DELIBERATELY present here -- this is
    // a fresh HTTP response reading the caller's own current state back to
    // them, not the JWT payload. See auth-response.mapper.ts's
    // TokenPairResponse/AuthResponse comments for the distinction.
    it('includes a real, correctly-shaped user object (including isMinor/verificationStatus)', async () => {
      const { authService, prisma, passwordService } = await buildHarness();
      const passwordHash = await passwordService.hash('correct-horse-battery-staple');
      prisma.seed('player@example.com', {
        id: 'user-1',
        role: 'fan',
        passwordHash,
        isMinor: true,
        verificationStatus: 'verified',
        displayName: 'Player One',
      });

      const result = await authService.login('player@example.com', 'correct-horse-battery-staple');

      expect(Object.keys(result).sort()).toEqual(
        ['accessToken', 'accessTokenExpiresIn', 'refreshToken', 'refreshTokenExpiresAt', 'user'].sort(),
      );
      expect(result.user).toEqual({
        id: 'user-1',
        email: 'player@example.com',
        phone: null,
        displayName: 'Player One',
        username: null,
        publicName: 'Soccernity member',
        dateOfBirth: new Date('1995-01-01'),
        isMinor: true,
        role: 'fan',
        verificationStatus: 'verified',
        createdAt: new Date('2026-08-16T00:00:00.000Z'),
        // B-027 / B-030: this seeded minor has no username, a verified email and
        // no Guardian row (fail-closed -> pending) => restricted_pending.
        profileComplete: false,
        guardianConsentStatus: 'pending',
        nextStep: 'restricted_pending',
      });
      expect(result.user).not.toHaveProperty('passwordHash');
      // The raw Guardian row (token, email, name) is never part of the response;
      // only the caller's OWN derived consent state is (B-030). The non-negotiable
      // that consent state stays out of the TOKEN is the next test.
      expect(JSON.stringify(result).toLowerCase()).not.toContain('consenttoken');
    });

    // B-030 (Decision Log #394 A6): the response tells the web app where to send
    // the account on EVERY login. The Guardian row is read fresh, for minors only.
    describe('onboarding state (B-030 / B-027)', () => {
      const PW = 'correct-horse-battery-staple';

      it('a pending minor is routed to restricted_pending, and the status is read from the Guardian row', async () => {
        const { authService, prisma, passwordService } = await buildHarness();
        prisma.seed('kid@example.com', {
          id: 'kid-1', role: 'fan', passwordHash: await passwordService.hash(PW),
          isMinor: true, verificationStatus: 'verified', username: 'kid_9',
        });
        prisma.seedGuardian('kid-1', 'pending');
        const { user } = await authService.login('kid@example.com', PW);
        expect(user).toMatchObject({ nextStep: 'restricted_pending', guardianConsentStatus: 'pending', profileComplete: true });
        expect(prisma.guardianLookups).toEqual(['kid-1']);
      });

      it("a declined minor is reported as 'declined' (not folded into pending) and still restricted_pending", async () => {
        const { authService, prisma, passwordService } = await buildHarness();
        prisma.seed('kid@example.com', {
          id: 'kid-1', role: 'fan', passwordHash: await passwordService.hash(PW), isMinor: true, verificationStatus: 'verified',
        });
        prisma.seedGuardian('kid-1', 'declined');
        const { user } = await authService.login('kid@example.com', PW);
        expect(user).toMatchObject({ nextStep: 'restricted_pending', guardianConsentStatus: 'declined' });
      });

      it('an approved minor without a username goes to create_profile; with one, nowhere', async () => {
        const { authService, prisma, passwordService } = await buildHarness();
        prisma.seed('a@example.com', {
          id: 'm-1', role: 'fan', passwordHash: await passwordService.hash(PW), isMinor: true, verificationStatus: 'verified', username: null,
        });
        prisma.seed('b@example.com', {
          id: 'm-2', role: 'fan', passwordHash: await passwordService.hash(PW), isMinor: true, verificationStatus: 'verified', username: 'done_9',
        });
        prisma.seedGuardian('m-1', 'confirmed');
        prisma.seedGuardian('m-2', 'confirmed');
        expect((await authService.login('a@example.com', PW)).user.nextStep).toBe('create_profile');
        expect((await authService.login('b@example.com', PW)).user.nextStep).toBe('none');
      });

      it('an adult never triggers a Guardian lookup; unverified -> verify_email, then no username -> create_profile', async () => {
        const { authService, prisma, passwordService } = await buildHarness();
        prisma.seed('adult@example.com', {
          id: 'ad-1', role: 'fan', passwordHash: await passwordService.hash(PW), verificationStatus: 'unverified', username: null,
        });
        const first = await authService.login('adult@example.com', PW);
        expect(first.user).toMatchObject({ nextStep: 'verify_email', guardianConsentStatus: 'not_applicable', profileComplete: false });
        expect(prisma.guardianLookups).toEqual([]);

        prisma.user.update({ where: { id: 'ad-1' }, data: { verificationStatus: 'verified' } });
        const second = await authService.login('adult@example.com', PW);
        expect(second.user.nextStep).toBe('create_profile');
      });

      it('a legacy account (no username) is shown as the placeholder, never its real name', async () => {
        const { authService, prisma, passwordService } = await buildHarness();
        prisma.seed('legacy@example.com', {
          id: 'lg-1', role: 'fan', passwordHash: await passwordService.hash(PW), verificationStatus: 'verified',
          displayName: 'Legacy Realname', username: null,
        });
        const { user } = await authService.login('legacy@example.com', PW);
        expect(user.publicName).toBe('Soccernity member');
        // The owner still gets their own real name back; only OTHERS see the placeholder.
        expect(user.displayName).toBe('Legacy Realname');
      });
    });

    // The non-negotiable this test guards is about the JWT *payload*
    // specifically (Build Plan Section 5.7): TokenService must keep
    // putting only { sub, role } in the access token, regardless of what
    // the surrounding HTTP response now includes.
    it('still never puts isMinor or consentStatus inside the access token payload itself', async () => {
      const { authService, prisma, passwordService } = await buildHarness();
      const passwordHash = await passwordService.hash('correct-horse-battery-staple');
      prisma.seed('player@example.com', {
        id: 'user-1',
        role: 'fan',
        passwordHash,
        isMinor: true,
      });

      const result = await authService.login('player@example.com', 'correct-horse-battery-staple');

      const payload = JSON.parse(
        Buffer.from(result.accessToken.split('.')[1], 'base64').toString('utf8'),
      );
      const serializedPayload = JSON.stringify(payload).toLowerCase();
      expect(serializedPayload).not.toContain('isminor');
      expect(serializedPayload).not.toContain('is_minor');
      expect(serializedPayload).not.toContain('consentstatus');
      expect(serializedPayload).not.toContain('consent_status');
      expect(Object.keys(payload).sort()).toEqual(['aud', 'exp', 'iat', 'iss', 'role', 'sub'].sort());
    });

    it('rejects a wrong password with a generic message', async () => {
      const { authService, prisma, passwordService } = await buildHarness();
      const passwordHash = await passwordService.hash('correct-horse-battery-staple');
      prisma.seed('player@example.com', { id: 'user-1', role: 'fan', passwordHash });

      await expect(authService.login('player@example.com', 'wrong-password')).rejects.toThrow(
        UnauthorizedException,
      );
      await expect(authService.login('player@example.com', 'wrong-password')).rejects.toThrow(
        'Invalid credentials',
      );
    });

    it('rejects an unknown email with the exact same generic message (no enumeration)', async () => {
      const { authService } = await buildHarness();

      await expect(authService.login('nobody@example.com', 'whatever')).rejects.toThrow(
        UnauthorizedException,
      );
      await expect(authService.login('nobody@example.com', 'whatever')).rejects.toThrow(
        'Invalid credentials',
      );
    });

    // Decision Log #16 (Build Plan Section 9): email is stored lowercase
    // on write, so login must normalize the same way for matching to be
    // case-insensitive.
    it.each(['Player@Example.com', 'PLAYER@EXAMPLE.COM', 'player@EXAMPLE.com'])(
      'logs in a user stored as "player@example.com" when the email is typed as %s',
      async (typedEmail) => {
        const { authService, prisma, passwordService } = await buildHarness();
        const passwordHash = await passwordService.hash('correct-horse-battery-staple');
        prisma.seed('player@example.com', { id: 'user-1', role: 'fan', passwordHash });

        const result = await authService.login(typedEmail, 'correct-horse-battery-staple');

        expect(result.accessToken).toEqual(expect.any(String));
      },
    );
  });

  describe('refresh', () => {
    it('rotates a valid refresh token into a new pair', async () => {
      const { authService, prisma, passwordService } = await buildHarness();
      const passwordHash = await passwordService.hash('pw');
      prisma.seed('a@example.com', { id: 'user-1', role: 'fan', passwordHash });
      const first = await authService.login('a@example.com', 'pw');

      const rotated = await authService.refresh(first.refreshToken);

      // The refresh token is always a fresh opaque value (that's the
      // rotation contract). The access token is a JWT over {sub, role,
      // iat, exp} — if rotation happens within the same wall-clock second
      // as the original issue, iat/exp are identical and so is the
      // resulting token string; that's expected determinism, not a bug,
      // so this deliberately doesn't assert the access token differs.
      expect(rotated.refreshToken).not.toEqual(first.refreshToken);
      expect(rotated.accessToken).toEqual(expect.any(String));
    });

    it('rejects reuse of an already-rotated token and leaves the family dead', async () => {
      const { authService, prisma, passwordService } = await buildHarness();
      const passwordHash = await passwordService.hash('pw');
      prisma.seed('a@example.com', { id: 'user-1', role: 'fan', passwordHash });
      const first = await authService.login('a@example.com', 'pw');
      const rotated = await authService.refresh(first.refreshToken);

      // Replay the original (already-consumed) refresh token.
      await expect(authService.refresh(first.refreshToken)).rejects.toThrow(UnauthorizedException);
      await expect(authService.refresh(first.refreshToken)).rejects.toThrow(/reuse detected/i);

      // The legitimately rotated token is now also dead — the whole
      // family was revoked by the reuse detection, not just the replayed one.
      await expect(authService.refresh(rotated.refreshToken)).rejects.toThrow(UnauthorizedException);
    });

    it('rejects a malformed/unknown refresh token', async () => {
      const { authService } = await buildHarness();

      await expect(authService.refresh('not-a-real-token')).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('logout', () => {
    it('revokes only the presented refresh token by default', async () => {
      const { authService, prisma, passwordService } = await buildHarness();
      const passwordHash = await passwordService.hash('pw');
      prisma.seed('a@example.com', { id: 'user-1', role: 'fan', passwordHash });
      const sessionA = await authService.login('a@example.com', 'pw');
      const sessionB = await authService.login('a@example.com', 'pw');

      await authService.logout(sessionA.refreshToken, false);

      await expect(authService.refresh(sessionA.refreshToken)).rejects.toThrow(UnauthorizedException);
      // Session B is untouched.
      await expect(authService.refresh(sessionB.refreshToken)).resolves.toBeDefined();
    });

    it('allSessions=true with a valid access token revokes every session for that user', async () => {
      const { authService, prisma, passwordService } = await buildHarness();
      const passwordHash = await passwordService.hash('pw');
      prisma.seed('a@example.com', { id: 'user-1', role: 'fan', passwordHash });
      const sessionA = await authService.login('a@example.com', 'pw');
      const sessionB = await authService.login('a@example.com', 'pw');

      await authService.logout(sessionA.refreshToken, true, sessionA.accessToken);

      await expect(authService.refresh(sessionA.refreshToken)).rejects.toThrow(UnauthorizedException);
      await expect(authService.refresh(sessionB.refreshToken)).rejects.toThrow(UnauthorizedException);
    });

    it('allSessions=true without an access token is rejected', async () => {
      const { authService, prisma, passwordService } = await buildHarness();
      const passwordHash = await passwordService.hash('pw');
      prisma.seed('a@example.com', { id: 'user-1', role: 'fan', passwordHash });
      const session = await authService.login('a@example.com', 'pw');

      await expect(authService.logout(session.refreshToken, true, undefined)).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('changePassword', () => {
    it('changes the password on a correct current password, and the new one works on a subsequent login', async () => {
      const { authService, prisma, passwordService } = await buildHarness();
      const passwordHash = await passwordService.hash('old-password-123');
      prisma.seed('a@example.com', { id: 'user-1', role: 'fan', passwordHash });

      await authService.changePassword('user-1', 'old-password-123', 'new-password-456');

      // The new password now works...
      const result = await authService.login('a@example.com', 'new-password-456');
      expect(result.accessToken).toEqual(expect.any(String));
      // ...and the old one no longer does.
      await expect(authService.login('a@example.com', 'old-password-123')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('rejects a wrong current password and leaves the stored hash untouched', async () => {
      const { authService, prisma, passwordService } = await buildHarness();
      const passwordHash = await passwordService.hash('old-password-123');
      prisma.seed('a@example.com', { id: 'user-1', role: 'fan', passwordHash });

      await expect(
        authService.changePassword('user-1', 'totally-wrong-password', 'new-password-456'),
      ).rejects.toThrow(UnauthorizedException);
      await expect(
        authService.changePassword('user-1', 'totally-wrong-password', 'new-password-456'),
      ).rejects.toThrow('Current password is incorrect');

      // Old password still works -- nothing was written.
      const result = await authService.login('a@example.com', 'old-password-123');
      expect(result.accessToken).toEqual(expect.any(String));
    });

    // Revoking other sessions on a successful password change is a
    // deliberate decision (see auth.service.ts's comment on
    // changePassword) -- proven here, not just asserted in a comment.
    it('revokes every existing refresh-token session on a successful change', async () => {
      const { authService, prisma, passwordService } = await buildHarness();
      const passwordHash = await passwordService.hash('old-password-123');
      prisma.seed('a@example.com', { id: 'user-1', role: 'fan', passwordHash });
      const sessionA = await authService.login('a@example.com', 'old-password-123');
      const sessionB = await authService.login('a@example.com', 'old-password-123');

      await authService.changePassword('user-1', 'old-password-123', 'new-password-456');

      await expect(authService.refresh(sessionA.refreshToken)).rejects.toThrow(UnauthorizedException);
      await expect(authService.refresh(sessionB.refreshToken)).rejects.toThrow(UnauthorizedException);
    });

    // B-310: the caller is issued a fresh session after the revoke, everything else stays revoked.
    describe('fresh session for the caller (B-310)', () => {
      async function seededUser() {
        const harness = await buildHarness();
        const passwordHash = await harness.passwordService.hash('old-password-123');
        harness.prisma.seed('a@example.com', { id: 'user-1', role: 'fan', passwordHash });
        return harness;
      }

      it('issues a usable access token and a refresh token that rotates, in a NEW family', async () => {
        const { authService, tokenService } = await seededUser();
        const current = await authService.login('a@example.com', 'old-password-123');

        const { response } = await authService.changePassword(
          'user-1', 'old-password-123', 'new-password-456', current.refreshToken,
        );

        expect(response.accessToken).toEqual(expect.any(String));
        expect(response.refreshToken).toEqual(expect.any(String));
        expect(response.refreshToken).not.toEqual(current.refreshToken);
        // The new access token is accepted by the revocation-aware verifier (iat >= the marker second).
        await expect(tokenService.verifyActiveAccessToken(response.accessToken)).resolves.toMatchObject({ sub: 'user-1' });
        // ... and the new refresh token rotates normally.
        await expect(authService.refresh(response.refreshToken)).resolves.toMatchObject({
          accessToken: expect.any(String),
        });
      });

      it('leaves every OTHER session revoked', async () => {
        const { authService } = await seededUser();
        const current = await authService.login('a@example.com', 'old-password-123');
        const other = await authService.login('a@example.com', 'old-password-123');

        await authService.changePassword('user-1', 'old-password-123', 'new-password-456', current.refreshToken);

        await expect(authService.refresh(current.refreshToken)).rejects.toThrow(UnauthorizedException);
        await expect(authService.refresh(other.refreshToken)).rejects.toThrow(UnauthorizedException);
      });

      it('keeps "Stay signed in": a persistent refresh token yields a persistent new session', async () => {
        const { authService } = await seededUser();
        const current = await authService.login('a@example.com', 'old-password-123', true);

        const { persistent } = await authService.changePassword(
          'user-1', 'old-password-123', 'new-password-456', current.refreshToken,
        );
        expect(persistent).toBe(true);
      });

      it('a non-persistent current session stays non-persistent', async () => {
        const { authService } = await seededUser();
        const current = await authService.login('a@example.com', 'old-password-123', false);
        const { persistent } = await authService.changePassword(
          'user-1', 'old-password-123', 'new-password-456', current.refreshToken,
        );
        expect(persistent).toBe(false);
      });

      it.each([
        ['no refresh token was supplied', undefined],
        ['the refresh token is garbage', 'not-a-real-token'],
      ])('falls back to non-persistent when %s', async (_label, token) => {
        const { authService } = await seededUser();
        await authService.login('a@example.com', 'old-password-123', true);
        const { persistent, response } = await authService.changePassword(
          'user-1', 'old-password-123', 'new-password-456', token,
        );
        expect(persistent).toBe(false);
        expect(response.accessToken).toEqual(expect.any(String));
      });

      it("falls back to non-persistent when the refresh token belongs to a DIFFERENT user (and does not consume it)", async () => {
        const { authService, prisma, passwordService } = await seededUser();
        prisma.seed('b@example.com', {
          id: 'user-2', role: 'fan', passwordHash: await passwordService.hash('other-password-123'),
        });
        const theirs = await authService.login('b@example.com', 'other-password-123', true);

        const { persistent } = await authService.changePassword(
          'user-1', 'old-password-123', 'new-password-456', theirs.refreshToken,
        );
        expect(persistent).toBe(false);
        // The peek consumed nothing: the other user's refresh token is untouched and still rotates.
        await expect(authService.refresh(theirs.refreshToken)).resolves.toMatchObject({
          accessToken: expect.any(String),
        });
      });

      it('a wrong current password issues nothing and revokes nothing', async () => {
        const { authService } = await seededUser();
        const current = await authService.login('a@example.com', 'old-password-123');

        await expect(
          authService.changePassword('user-1', 'totally-wrong-password', 'new-password-456', current.refreshToken),
        ).rejects.toThrow('Current password is incorrect');

        await expect(authService.refresh(current.refreshToken)).resolves.toMatchObject({
          accessToken: expect.any(String),
        });
      });
    });
  });

  describe('deactivateAccount / login interaction', () => {
    it('deactivates on a correct password, and a subsequent login is rejected with a distinct message', async () => {
      const { authService, prisma, passwordService } = await buildHarness();
      const passwordHash = await passwordService.hash('the-real-password');
      prisma.seed('a@example.com', { id: 'user-1', role: 'fan', passwordHash });

      await authService.deactivateAccount('user-1', 'the-real-password');

      await expect(authService.login('a@example.com', 'the-real-password')).rejects.toThrow(
        UnauthorizedException,
      );
      await expect(authService.login('a@example.com', 'the-real-password')).rejects.toThrow(
        /deactivated/i,
      );
    });

    // apps/web's login() previously detected this case by regex-matching
    // the message body (/deactivat/i) — fragile against any future copy
    // change. This is the structured, machine-readable signal it now
    // checks instead, mirroring GuardianConsentGuard/Under16RestrictionGuard's
    // own { statusCode, error, code, message } convention.
    it('the 401 for a deactivated account carries the structured account_deactivated code', async () => {
      const { authService, prisma, passwordService } = await buildHarness();
      const passwordHash = await passwordService.hash('the-real-password');
      prisma.seed('a@example.com', { id: 'user-1', role: 'fan', passwordHash });
      await authService.deactivateAccount('user-1', 'the-real-password');

      let caught: UnauthorizedException | undefined;
      try {
        await authService.login('a@example.com', 'the-real-password');
      } catch (error) {
        caught = error as UnauthorizedException;
      }

      expect(caught).toBeInstanceOf(UnauthorizedException);
      expect(caught!.getResponse()).toMatchObject({
        statusCode: 401,
        code: ACCOUNT_DEACTIVATED_CODE,
      });
    });

    it('rejects a wrong password and does not deactivate the account', async () => {
      const { authService, prisma, passwordService } = await buildHarness();
      const passwordHash = await passwordService.hash('the-real-password');
      prisma.seed('a@example.com', { id: 'user-1', role: 'fan', passwordHash });

      // The code stops the web app from sending the same wrong password a second time (#1064).
      await expect(authService.deactivateAccount('user-1', 'wrong-password')).rejects.toMatchObject({
        status: 401,
        response: { code: 'wrong_password', message: 'Incorrect password' },
      });

      // Still active -- login still works normally.
      const result = await authService.login('a@example.com', 'the-real-password');
      expect(result.accessToken).toEqual(expect.any(String));
    });

    it('revokes every existing refresh-token session on deactivation', async () => {
      const { authService, prisma, passwordService } = await buildHarness();
      const passwordHash = await passwordService.hash('the-real-password');
      prisma.seed('a@example.com', { id: 'user-1', role: 'fan', passwordHash });
      const session = await authService.login('a@example.com', 'the-real-password');

      await authService.deactivateAccount('user-1', 'the-real-password');

      await expect(authService.refresh(session.refreshToken)).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('reactivateAccount', () => {
    it('flips a deactivated account back to active and returns a working token pair', async () => {
      const { authService, prisma, passwordService } = await buildHarness();
      const passwordHash = await passwordService.hash('the-real-password');
      prisma.seed('a@example.com', { id: 'user-1', role: 'fan', passwordHash });
      await authService.deactivateAccount('user-1', 'the-real-password');
      // Deactivated -- normal login is currently rejected.
      await expect(authService.login('a@example.com', 'the-real-password')).rejects.toThrow(
        UnauthorizedException,
      );

      const result = await authService.reactivateAccount('a@example.com', 'the-real-password');

      expect(result.accessToken).toEqual(expect.any(String));
      expect(result.user.id).toBe('user-1');

      // Reactivated -- a normal login now works again too.
      const loginResult = await authService.login('a@example.com', 'the-real-password');
      expect(loginResult.accessToken).toEqual(expect.any(String));
    });

    it('treats an already-active account with correct credentials as a plain login, not an error', async () => {
      const { authService, prisma, passwordService } = await buildHarness();
      const passwordHash = await passwordService.hash('the-real-password');
      prisma.seed('a@example.com', { id: 'user-1', role: 'fan', passwordHash });

      const result = await authService.reactivateAccount('a@example.com', 'the-real-password');

      expect(result.accessToken).toEqual(expect.any(String));
      expect(result.user.id).toBe('user-1');
    });

    it('rejects wrong credentials with the same generic message login() uses', async () => {
      const { authService, prisma, passwordService } = await buildHarness();
      const passwordHash = await passwordService.hash('the-real-password');
      prisma.seed('a@example.com', { id: 'user-1', role: 'fan', passwordHash });

      await expect(authService.reactivateAccount('a@example.com', 'wrong-password')).rejects.toThrow(
        'Invalid credentials',
      );
    });

    // The explicit exclusion this PR's brief calls out: a pending_deletion
    // account must NOT be reactivated by this endpoint, even with fully
    // correct credentials -- see auth.service.ts's own comment on why.
    it('does NOT reactivate a pending_deletion account, even with correct credentials', async () => {
      const { authService, prisma, passwordService } = await buildHarness();
      const passwordHash = await passwordService.hash('the-real-password');
      prisma.seed('a@example.com', { id: 'user-1', role: 'fan', passwordHash });
      await authService.deleteAccount('user-1', 'the-real-password');

      await expect(authService.reactivateAccount('a@example.com', 'the-real-password')).rejects.toThrow(
        'Invalid credentials',
      );
    });
  });

  describe('deleteAccount', () => {
    it('sets accountStatus to pending_deletion on a correct password, without deleting the User row', async () => {
      const { authService, prisma, passwordService } = await buildHarness();
      const passwordHash = await passwordService.hash('the-real-password');
      prisma.seed('a@example.com', { id: 'user-1', role: 'fan', passwordHash });

      await authService.deleteAccount('user-1', 'the-real-password');

      // The row still exists and is still findable by email -- a hard
      // requirement from this PR's brief (no hard delete in this PR).
      const stillExists = await prisma.user.findUnique({ where: { email: 'a@example.com' } });
      expect(stillExists).not.toBeNull();
      expect(stillExists!.accountStatus).toBe('pending_deletion');

      // Signing in with the right password inside the 30 days cancels the wait; that is covered, with the refused
      // cases, in auth.service.cancel-deletion.spec.ts. A WRONG password gets the same generic 401 as ever.
      await expect(authService.login('a@example.com', 'not-the-password')).rejects.toThrow(
        'Invalid credentials',
      );
      const stillWaiting = await prisma.user.findUnique({ where: { email: 'a@example.com' } });
      expect(stillWaiting!.accountStatus).toBe('pending_deletion');
    });

    // sprint-2/account-deletion-sweep -- Decision Log #42's 30-day grace
    // period is measured from this field. AccountDeletionSweepService
    // cannot find "past its 30-day mark" rows without it, so this is the
    // one behavior change deleteAccount itself needed for that sweep to
    // be possible at all.
    it('records pendingDeletionAt as the moment the request was made, starting Decision Log #42\'s 30-day clock', async () => {
      const { authService, prisma, passwordService } = await buildHarness();
      const passwordHash = await passwordService.hash('the-real-password');
      prisma.seed('a@example.com', { id: 'user-1', role: 'fan', passwordHash });
      const before = Date.now();

      await authService.deleteAccount('user-1', 'the-real-password');

      const after = Date.now();
      const stillExists = await prisma.user.findUnique({ where: { email: 'a@example.com' } });
      expect(stillExists!.pendingDeletionAt).not.toBeNull();
      const recordedAt = stillExists!.pendingDeletionAt!.getTime();
      expect(recordedAt).toBeGreaterThanOrEqual(before);
      expect(recordedAt).toBeLessThanOrEqual(after);
    });

    it('rejects a wrong password and does not touch accountStatus', async () => {
      const { authService, prisma, passwordService } = await buildHarness();
      const passwordHash = await passwordService.hash('the-real-password');
      prisma.seed('a@example.com', { id: 'user-1', role: 'fan', passwordHash });

      await expect(authService.deleteAccount('user-1', 'wrong-password')).rejects.toThrow(
        UnauthorizedException,
      );

      const stillActive = await prisma.user.findUnique({ where: { email: 'a@example.com' } });
      expect(stillActive).not.toBeNull();
      expect(stillActive!.accountStatus).toBe('active');
    });

    it('revokes every existing refresh-token session on a delete request', async () => {
      const { authService, prisma, passwordService } = await buildHarness();
      const passwordHash = await passwordService.hash('the-real-password');
      prisma.seed('a@example.com', { id: 'user-1', role: 'fan', passwordHash });
      const session = await authService.login('a@example.com', 'the-real-password');

      await authService.deleteAccount('user-1', 'the-real-password');

      await expect(authService.refresh(session.refreshToken)).rejects.toThrow(UnauthorizedException);
    });
  });

  // sprint-5/admin-users-dashboard-backend — a new, ADMIN-only
  // accountStatus value ('suspended', set via PATCH /admin/users/:id,
  // outside AuthService entirely). These tests seed a user directly with
  // accountStatus: 'suspended' (there is no AuthService method that
  // produces it — that's the whole point) and prove every self-service
  // path treats it as genuinely non-user-reversible, including the two
  // real gaps this PR found and closed (reactivateAccount and
  // deactivateAccount/deleteAccount previously had no 'suspended' guard
  // at all, since the value didn't exist before this PR).
  describe("'suspended' accounts (sprint-5/admin-users-dashboard-backend)", () => {
    it('login() rejects a suspended account with the same generic message pending_deletion gets', async () => {
      const { authService, prisma, passwordService } = await buildHarness();
      const passwordHash = await passwordService.hash('the-real-password');
      prisma.seed('a@example.com', { id: 'user-1', role: 'fan', passwordHash, accountStatus: 'suspended' });

      await expect(authService.login('a@example.com', 'the-real-password')).rejects.toThrow(
        'Invalid credentials',
      );
    });

    // The real bug this PR found and fixed: before this test existed (and
    // before reactivateAccount()'s own 'suspended' check was added), a
    // suspended user could call this endpoint and be issued a fresh,
    // working token pair — silently undoing an admin-imposed suspension.
    it('reactivateAccount() does NOT reactivate a suspended account, even with correct credentials', async () => {
      const { authService, prisma, passwordService } = await buildHarness();
      const passwordHash = await passwordService.hash('the-real-password');
      prisma.seed('a@example.com', { id: 'user-1', role: 'fan', passwordHash, accountStatus: 'suspended' });

      await expect(authService.reactivateAccount('a@example.com', 'the-real-password')).rejects.toThrow(
        'Invalid credentials',
      );

      const stillSuspended = await prisma.user.findUnique({ where: { email: 'a@example.com' } });
      expect(stillSuspended!.accountStatus).toBe('suspended');
    });

    // The second real bug this PR found and fixed: without this guard, a
    // suspended user holding a still-valid (not-yet-expired) access token
    // could self-deactivate, then later self-reactivate via
    // reactivateAccount() (which DOES allow reactivating a 'deactivated'
    // account) — a two-step escape from an admin-imposed suspension.
    it('deactivateAccount() rejects a suspended caller', async () => {
      const { authService, prisma, passwordService } = await buildHarness();
      const passwordHash = await passwordService.hash('the-real-password');
      prisma.seed('a@example.com', { id: 'user-1', role: 'fan', passwordHash, accountStatus: 'suspended' });

      await expect(authService.deactivateAccount('user-1', 'the-real-password')).rejects.toThrow(
        UnauthorizedException,
      );

      const stillSuspended = await prisma.user.findUnique({ where: { email: 'a@example.com' } });
      expect(stillSuspended!.accountStatus).toBe('suspended');
    });

    it('deleteAccount() rejects a suspended caller', async () => {
      const { authService, prisma, passwordService } = await buildHarness();
      const passwordHash = await passwordService.hash('the-real-password');
      prisma.seed('a@example.com', { id: 'user-1', role: 'fan', passwordHash, accountStatus: 'suspended' });

      await expect(authService.deleteAccount('user-1', 'the-real-password')).rejects.toThrow(
        UnauthorizedException,
      );

      const stillSuspended = await prisma.user.findUnique({ where: { email: 'a@example.com' } });
      expect(stillSuspended!.accountStatus).toBe('suspended');
    });
  });

  // sprint-2/account-deactivation-backend (Decision Log #221). The
  // unauthenticated Delete path from the "Inactive Account" screen —
  // { email, password }, no JWT, because a deactivated account has none.
  // Delegates to the SAME startPendingDeletion() deleteAccount() uses, so
  // the 30-day-grace deletion flow is byte-identical afterwards.
  describe('deleteInactiveAccount', () => {
    async function seedDeactivated() {
      const harness = await buildHarness();
      const passwordHash = await harness.passwordService.hash('the-real-password');
      harness.prisma.seed('a@example.com', {
        id: 'user-1',
        role: 'fan',
        passwordHash,
        accountStatus: 'deactivated',
      });
      return harness;
    }

    it('flips a deactivated account to pending_deletion and sets pendingDeletionAt, without deleting the row', async () => {
      const { authService, prisma } = await seedDeactivated();
      const before = Date.now();

      await authService.deleteInactiveAccount('a@example.com', 'the-real-password');

      const after = Date.now();
      const row = await prisma.user.findUnique({ where: { email: 'a@example.com' } });
      expect(row).not.toBeNull();
      expect(row!.accountStatus).toBe('pending_deletion');
      const recordedAt = row!.pendingDeletionAt!.getTime();
      expect(recordedAt).toBeGreaterThanOrEqual(before);
      expect(recordedAt).toBeLessThanOrEqual(after);
    });

    it('normalizes the email to lowercase before matching (Decision Log #16)', async () => {
      const { authService, prisma } = await seedDeactivated();

      await authService.deleteInactiveAccount('A@EXAMPLE.com', 'the-real-password');

      const row = await prisma.user.findUnique({ where: { email: 'a@example.com' } });
      expect(row!.accountStatus).toBe('pending_deletion');
    });

    it('rejects a wrong password with the generic message and does not touch accountStatus', async () => {
      const { authService, prisma } = await seedDeactivated();

      await expect(
        authService.deleteInactiveAccount('a@example.com', 'wrong-password'),
      ).rejects.toThrow('Invalid credentials');

      const row = await prisma.user.findUnique({ where: { email: 'a@example.com' } });
      expect(row!.accountStatus).toBe('deactivated');
    });

    it('rejects an unknown email with the generic message (and still does real argon2 work — no early return)', async () => {
      const { authService } = await seedDeactivated();

      await expect(
        authService.deleteInactiveAccount('nobody@example.com', 'the-real-password'),
      ).rejects.toThrow('Invalid credentials');
    });

    it('refuses to delete an ACTIVE account via this unauthenticated path (must use POST /auth/delete-account)', async () => {
      const { authService, prisma, passwordService } = await buildHarness();
      const passwordHash = await passwordService.hash('the-real-password');
      prisma.seed('a@example.com', { id: 'user-1', role: 'fan', passwordHash }); // accountStatus defaults to 'active'

      await expect(
        authService.deleteInactiveAccount('a@example.com', 'the-real-password'),
      ).rejects.toThrow('Invalid credentials');

      const row = await prisma.user.findUnique({ where: { email: 'a@example.com' } });
      expect(row!.accountStatus).toBe('active');
    });

    it('refuses to re-process a pending_deletion account (never re-starts the 30-day clock)', async () => {
      const { authService, prisma, passwordService } = await buildHarness();
      const passwordHash = await passwordService.hash('the-real-password');
      const originalPendingAt = new Date('2026-08-01T00:00:00.000Z');
      prisma.seed('a@example.com', {
        id: 'user-1',
        role: 'fan',
        passwordHash,
        accountStatus: 'pending_deletion',
        pendingDeletionAt: originalPendingAt,
      });

      await expect(
        authService.deleteInactiveAccount('a@example.com', 'the-real-password'),
      ).rejects.toThrow('Invalid credentials');

      const row = await prisma.user.findUnique({ where: { email: 'a@example.com' } });
      expect(row!.pendingDeletionAt!.getTime()).toBe(originalPendingAt.getTime());
    });

    it('revokes every existing session on success (via the shared startPendingDeletion path)', async () => {
      const { authService, prisma, tokenService } = await seedDeactivated();
      // A leftover session on a deactivated account (the tokenService
      // doesn't itself gate on accountStatus) — delete-from-inactive must
      // still revoke it, same as deleteAccount / deactivateAccount do.
      const leftover = await tokenService.issueTokenPair('user-1', 'fan');

      await authService.deleteInactiveAccount('a@example.com', 'the-real-password');

      await expect(authService.refresh(leftover.refreshToken.token)).rejects.toThrow(UnauthorizedException);
      const row = await prisma.user.findUnique({ where: { email: 'a@example.com' } });
      expect(row!.accountStatus).toBe('pending_deletion');
    });

    it('a pending_deletion account created via this path is NOT undone by reactivate-account', async () => {
      const { authService, prisma } = await seedDeactivated();

      await authService.deleteInactiveAccount('a@example.com', 'the-real-password');

      await expect(
        authService.reactivateAccount('a@example.com', 'the-real-password'),
      ).rejects.toThrow('Invalid credentials');
      const row = await prisma.user.findUnique({ where: { email: 'a@example.com' } });
      expect(row!.accountStatus).toBe('pending_deletion');
    });
  });
});
