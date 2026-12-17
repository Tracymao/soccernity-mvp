import { BadRequestException, ConflictException, HttpException, NotFoundException } from '@nestjs/common';
import { CONSENT_SCREEN_VERSION } from './consent-screen-version.constants';
import { hashGuardianToken } from './consent-token.constants';
import { GuardianConsentService } from './guardian-consent.service';

// Fakes rather than @nestjs/testing's TestingModule — matches B1/B4's
// own spec style (see password-reset/password-reset.service.spec.ts) of
// constructing the service directly with a hand-built Prisma fake.
const ONE_HOUR_MS = 60 * 60 * 1000;

function buildFakeGuardian(
  overrides: Partial<{
    id: string;
    minorUserId: string;
    email: string;
    // Test-only: the raw token a guardian would hold. The row stores only its hash (W1-C).
    consentToken: string;
    consentStatus: string;
    consentTokenExpiresAt: Date;
    consentTimestamp: Date | null;
    consentDeclinedAt: Date | null;
    cardVerificationRequired: boolean;
    cardVerifiedAt: Date | null;
  }> = {},
) {
  const consentToken = overrides.consentToken ?? 'a-real-token';
  return {
    id: 'guardian-1',
    minorUserId: 'user-1',
    name: 'Guardian Name',
    email: 'guardian@example.com',
    relationship: 'Parent',
    consentToken,
    consentTokenHash: hashGuardianToken(consentToken),
    consentStatus: 'pending',
    // Not-yet-expired by default, so every pre-existing test (written
    // before DPIA finding R5's expiry was added) keeps passing unless a
    // test deliberately overrides this into the past.
    consentTokenExpiresAt: new Date(Date.now() + ONE_HOUR_MS),
    consentTimestamp: null as Date | null,
    consentDeclinedAt: null as Date | null,
    cardVerificationRequired: false,
    cardVerifiedAt: null as Date | null,
    ...overrides,
  };
}

function buildFakeUser(
  overrides: Partial<{ id: string; email: string; displayName: string; isMinor: boolean; accountStatus: string }> = {},
) {
  return {
    id: 'user-1',
    email: 'minor@example.com',
    displayName: 'Minor Name',
    isMinor: true,
    accountStatus: 'active',
    ...overrides,
  };
}

function buildService(options: {
  guardian?: ReturnType<typeof buildFakeGuardian> | null;
  user?: ReturnType<typeof buildFakeUser> | null;
} = {}) {
  const guardian = options.guardian === undefined ? buildFakeGuardian() : options.guardian;
  const user = options.user === undefined ? buildFakeUser() : options.user;

  const guardiansByHash = new Map<string, ReturnType<typeof buildFakeGuardian>>();
  const guardiansByMinorUserId = new Map<string, ReturnType<typeof buildFakeGuardian>>();
  if (guardian) {
    guardiansByHash.set(guardian.consentTokenHash, guardian);
    guardiansByMinorUserId.set(guardian.minorUserId, guardian);
  }
  const usersByEmail = new Map<string, ReturnType<typeof buildFakeUser>>();
  if (user) usersByEmail.set(user.email, user);

  const prisma = {
    user: {
      findUnique: jest.fn(async ({ where }: { where: { email?: string; id?: string } }) => {
        if (where.id !== undefined) return user && user.id === where.id ? user : null;
        return usersByEmail.get(where.email as string) ?? null;
      }),
    },
    guardian: {
      findUnique: jest.fn(
        async ({ where }: { where: { consentTokenHash?: string; minorUserId?: string } }) => {
          if (where.consentTokenHash !== undefined) return guardiansByHash.get(where.consentTokenHash) ?? null;
          if (where.minorUserId !== undefined) return guardiansByMinorUserId.get(where.minorUserId) ?? null;
          return null;
        },
      ),
      // Mirrors the real updateMany's atomic guard: only applies the
      // write when a row exists for the token AND its consentStatus
      // doesn't already match the `not` filter's excluded value.
      updateMany: jest.fn(
        async ({
          where,
          data,
        }: {
          where: { consentTokenHash: string; consentStatus: string };
          data: { consentStatus: string; consentTimestamp: Date; consentScreenVersion?: string; consentDeviceType?: string };
        }) => {
          const row = guardiansByHash.get(where.consentTokenHash);
          if (!row || row.consentStatus !== where.consentStatus) {
            return { count: 0 };
          }
          row.consentStatus = data.consentStatus;
          row.consentTimestamp = data.consentTimestamp;
          Object.assign(row, { consentScreenVersion: data.consentScreenVersion, consentDeviceType: data.consentDeviceType });
          return { count: 1 };
        },
      ),
      update: jest.fn(
        async ({
          where,
          data,
        }: {
          where: {
            id: string;
            consentStatus?: string;
            consentTokenExpiresAt?: { lte: Date };
            minorUser?: { isMinor: boolean; accountStatus: string };
          };
          data: { consentTokenHash: string; consentTokenExpiresAt: Date };
        }) => {
          const row = guardian && guardian.id === where.id ? guardian : undefined;
          // Mirrors the real update with an extended where: no match is Prisma's P2025.
          if (
            !row ||
            (where.consentStatus !== undefined && row.consentStatus !== where.consentStatus) ||
            (where.consentTokenExpiresAt && row.consentTokenExpiresAt.getTime() > where.consentTokenExpiresAt.lte.getTime()) ||
            (where.minorUser &&
              (!user || user.isMinor !== where.minorUser.isMinor || user.accountStatus !== where.minorUser.accountStatus))
          ) {
            throw Object.assign(new Error('Record not found'), { code: 'P2025' });
          }
          // The old token no longer resolves once its hash is overwritten — same as
          // the real @unique column holding only one current value.
          guardiansByHash.delete(row.consentTokenHash);
          row.consentTokenHash = data.consentTokenHash;
          row.consentTokenExpiresAt = data.consentTokenExpiresAt;
          guardiansByHash.set(row.consentTokenHash, row);
          return row;
        },
      ),
    },
  };

  const config = { get: () => undefined } as never;
  const emailService = { sendGuardianConsentEmail: jest.fn().mockResolvedValue(undefined) };

  // sprint-1/guardian-consent-decline-withdraw-expiry — GuardianConsentService
  // now also takes AuthService (for startPendingDeletion, on the
  // decline/withdrawal/expiry paths). None of the pre-existing tests in
  // THIS file exercise those paths, so a bare stub is enough here; the
  // refusal paths get their own full harness and assertions in
  // guardian-consent-refusal.service.spec.ts.
  const authService = { startPendingDeletion: jest.fn().mockResolvedValue(undefined) };

  // W1-C: the budget allows every email by default; a test makes it refuse where it matters.
  const linkBudget = { reserve: jest.fn().mockResolvedValue(true), release: jest.fn().mockResolvedValue(undefined) };

  const service = new GuardianConsentService(
    prisma as never,
    config,
    emailService as never,
    authService as never,
    undefined,
    undefined,
    linkBudget as never,
  );

  return { service, prisma, guardiansByHash, emailService, authService, linkBudget, guardian, user };
}

describe('GuardianConsentService', () => {
  describe('confirmConsent -- card verification gate (sprint-1/coppa-card-verification)', () => {
    it('REFUSES an email-link confirmation when card verification is required and not done, writes nothing', async () => {
      const g = buildFakeGuardian({ cardVerificationRequired: true, cardVerifiedAt: null });
      const { service, prisma, guardiansByHash } = buildService({ guardian: g });

      await expect(service.confirmConsent(g.consentToken, 'desktop')).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.guardian.updateMany).not.toHaveBeenCalled();
      expect(guardiansByHash.get(g.consentTokenHash)!.consentStatus).toBe('pending');
    });

    it('confirms once the card step is done, recording email_link_plus_card_charge at the same instant as consentTimestamp', async () => {
      const g = buildFakeGuardian({ cardVerificationRequired: true, cardVerifiedAt: new Date() });
      const { service, prisma } = buildService({ guardian: g });

      await service.confirmConsent(g.consentToken, 'desktop');

      const data = (prisma.guardian.updateMany as jest.Mock).mock.calls[0][0].data;
      expect(data.consentVerificationMethod).toBe('email_link_plus_card_charge');
      expect(data.consentVerificationAt).toBe(data.consentTimestamp);
    });

    it('leaves the existing path unchanged for everyone else: no card needed, method recorded as email_link', async () => {
      const g = buildFakeGuardian({ cardVerificationRequired: false });
      const { service, prisma } = buildService({ guardian: g });

      await service.confirmConsent(g.consentToken);

      const data = (prisma.guardian.updateMany as jest.Mock).mock.calls[0][0].data;
      expect(data.consentVerificationMethod).toBe('email_link');
      expect(data.consentStatus).toBe('confirmed');
    });
  });

  describe('confirmConsent', () => {
    it('stamps the screen version and device type in the same write as consentTimestamp', async () => {
      const { service, prisma, guardian } = buildService();

      await service.confirmConsent(guardian!.consentToken, 'mobile');

      expect(prisma.guardian.updateMany).toHaveBeenCalledTimes(1);
      expect(prisma.guardian.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            consentStatus: 'confirmed',
            consentScreenVersion: CONSENT_SCREEN_VERSION,
            consentDeviceType: 'mobile',
          }),
        }),
      );
    });

    it('defaults device type to unknown when the caller supplies none', async () => {
      const { service, prisma, guardian } = buildService();

      await service.confirmConsent(guardian!.consentToken);

      expect(prisma.guardian.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ consentDeviceType: 'unknown' }) }),
      );
    });

    it('confirms a valid, unused token and sets consentTimestamp', async () => {
      const { service, guardiansByHash, guardian } = buildService();

      await service.confirmConsent(guardian!.consentToken);

      const stored = guardiansByHash.get(guardian!.consentTokenHash)!;
      expect(stored.consentStatus).toBe('confirmed');
      expect(stored.consentTimestamp).toBeInstanceOf(Date);
    });

    it('is idempotent: submitting the same token again still succeeds without changing consentTimestamp', async () => {
      const { service, guardiansByHash, prisma, guardian } = buildService();

      await service.confirmConsent(guardian!.consentToken);
      const firstTimestamp = guardiansByHash.get(guardian!.consentTokenHash)!.consentTimestamp;

      await expect(service.confirmConsent(guardian!.consentToken)).resolves.toBeUndefined();
      const secondTimestamp = guardiansByHash.get(guardian!.consentTokenHash)!.consentTimestamp;

      expect(secondTimestamp).toBe(firstTimestamp);
      // The second call short-circuits on the already-confirmed check
      // and never reaches the write.
      expect(prisma.guardian.updateMany).toHaveBeenCalledTimes(1);
    });

    it('rejects an invalid/nonexistent token with a generic 400', async () => {
      const { service } = buildService({ guardian: null });

      await expect(service.confirmConsent('not-a-real-token')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('does not flip an already-confirmed guardian back or perform a duplicate write when re-submitted', async () => {
      const originalTimestamp = new Date('2026-01-01T00:00:00.000Z');
      const { service, guardiansByHash, prisma, guardian } = buildService({
        guardian: buildFakeGuardian({ consentStatus: 'confirmed', consentTimestamp: originalTimestamp }),
      });

      await service.confirmConsent(guardian!.consentToken);

      const stored = guardiansByHash.get(guardian!.consentTokenHash)!;
      expect(stored.consentStatus).toBe('confirmed');
      expect(stored.consentTimestamp).toBe(originalTimestamp);
      expect(prisma.guardian.updateMany).not.toHaveBeenCalled();
    });

    // DPIA finding R5.
    describe('token expiry', () => {
      it('rejects an expired-but-otherwise-valid token, leaving consentStatus/consentTimestamp unchanged', async () => {
        const { service, guardiansByHash, guardian } = buildService({
          guardian: buildFakeGuardian({ consentTokenExpiresAt: new Date(Date.now() - ONE_HOUR_MS) }),
        });

        await expect(service.confirmConsent(guardian!.consentToken)).rejects.toBeInstanceOf(
          BadRequestException,
        );

        const stored = guardiansByHash.get(guardian!.consentTokenHash)!;
        expect(stored.consentStatus).toBe('pending');
        expect(stored.consentTimestamp).toBeNull();
      });

      it('accepts a valid, unexpired token (regression)', async () => {
        const { service, guardiansByHash, guardian } = buildService({
          guardian: buildFakeGuardian({ consentTokenExpiresAt: new Date(Date.now() + ONE_HOUR_MS) }),
        });

        await expect(service.confirmConsent(guardian!.consentToken)).resolves.toBeUndefined();

        expect(guardiansByHash.get(guardian!.consentTokenHash)!.consentStatus).toBe('confirmed');
      });

      it('rejects an expired token even when consentStatus is already "confirmed" — expiry applies regardless of prior confirmation', async () => {
        const originalTimestamp = new Date('2026-01-01T00:00:00.000Z');
        const { service, guardian } = buildService({
          guardian: buildFakeGuardian({
            consentStatus: 'confirmed',
            consentTimestamp: originalTimestamp,
            consentTokenExpiresAt: new Date(Date.now() - ONE_HOUR_MS),
          }),
        });

        await expect(service.confirmConsent(guardian!.consentToken)).rejects.toBeInstanceOf(
          BadRequestException,
        );
      });
    });
  });

  // DPIA finding R5's re-send path, as tightened by W1-C: anonymous, so it never rotates a live link and never reopens.
  describe('resendConsent', () => {
    const expired = () => buildFakeGuardian({ consentTokenExpiresAt: new Date(Date.now() - ONE_HOUR_MS) });

    it('replaces an EXPIRED link: stores only the hash of a new 32-byte token and emails the raw token', async () => {
      const { service, guardiansByHash, emailService, linkBudget, guardian, user } = buildService({ guardian: expired() });
      const oldHash = guardian!.consentTokenHash;

      await service.resendConsent(user!.email);

      expect(guardiansByHash.has(oldHash)).toBe(false);
      const [to, rawToken, name] = emailService.sendGuardianConsentEmail.mock.calls[0];
      expect([to, name]).toEqual([guardian!.email, user!.displayName]);
      // 32 random bytes as base64url: 43 characters, no padding.
      expect(rawToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(guardian!.consentTokenHash).toBe(hashGuardianToken(rawToken));
      expect(guardiansByHash.get(hashGuardianToken(rawToken))).toBe(guardian);
      // Nothing in the stored row is the raw token.
      expect(JSON.stringify({ ...guardian, consentToken: undefined })).not.toContain(rawToken);
      expect(linkBudget.reserve).toHaveBeenCalledWith('consent', 'user-1', guardian!.email);
    });

    it('sets a fresh expiry window, not an extension of the old one', async () => {
      const { service, guardian, user } = buildService({ guardian: expired() });

      await service.resendConsent(user!.email);

      expect(guardian!.consentTokenExpiresAt.getTime()).toBeGreaterThan(Date.now());
    });

    it('does NOTHING while the link is live: no rotation, no new expiry, no email, no budget spent', async () => {
      const live = buildFakeGuardian({ consentTokenExpiresAt: new Date(Date.now() + ONE_HOUR_MS) });
      const { service, prisma, emailService, linkBudget, user } = buildService({ guardian: live });
      const hashBefore = live.consentTokenHash;
      const expiryBefore = live.consentTokenExpiresAt;

      await service.resendConsent(user!.email);

      expect(live.consentTokenHash).toBe(hashBefore);
      expect(live.consentTokenExpiresAt).toBe(expiryBefore);
      expect(prisma.guardian.update).not.toHaveBeenCalled();
      expect(emailService.sendGuardianConsentEmail).not.toHaveBeenCalled();
      expect(linkBudget.reserve).not.toHaveBeenCalled();
    });

    it('sends nothing and changes nothing when the email budget says no', async () => {
      const { service, prisma, emailService, linkBudget, guardian, user } = buildService({ guardian: expired() });
      linkBudget.reserve.mockResolvedValue(false);
      const hashBefore = guardian!.consentTokenHash;

      await expect(service.resendConsent(user!.email)).resolves.toBeUndefined();

      expect(guardian!.consentTokenHash).toBe(hashBefore);
      expect(prisma.guardian.update).not.toHaveBeenCalled();
      expect(emailService.sendGuardianConsentEmail).not.toHaveBeenCalled();
    });

    it('sends nothing at all when no budget is wired (fails closed)', async () => {
      const { prisma, emailService, guardian, user } = buildService({ guardian: expired() });
      const bare = new GuardianConsentService(prisma as never, { get: () => undefined } as never, emailService as never, {} as never);

      await bare.resendConsent(user!.email);

      expect(emailService.sendGuardianConsentEmail).not.toHaveBeenCalled();
      expect(guardian!.consentTokenExpiresAt.getTime()).toBeLessThan(Date.now());
    });

    it('gives the budget back when the write loses a race and nothing is sent', async () => {
      const { service, prisma, emailService, linkBudget, user } = buildService({ guardian: expired() });
      (prisma.guardian.update as jest.Mock).mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'P2025' }));

      await service.resendConsent(user!.email);

      expect(emailService.sendGuardianConsentEmail).not.toHaveBeenCalled();
      expect(linkBudget.release).toHaveBeenCalledWith('consent', 'user-1', 'guardian@example.com');
    });

    it('never reopens a DECLINED request: that needs the signed-in minor (reopenConsent)', async () => {
      const { service, prisma, emailService, user } = buildService({
        guardian: { ...expired(), consentStatus: 'declined' },
      });

      await service.resendConsent(user!.email);

      expect(prisma.guardian.update).not.toHaveBeenCalled();
      expect(prisma.guardian.updateMany).not.toHaveBeenCalled();
      expect(emailService.sendGuardianConsentEmail).not.toHaveBeenCalled();
    });

    it('is a silent no-op for an already-confirmed guardian: no new token, no email', async () => {
      const { service, emailService, guardian, user } = buildService({
        guardian: buildFakeGuardian({ consentStatus: 'confirmed', consentTokenExpiresAt: new Date(Date.now() - ONE_HOUR_MS) }),
      });
      const originalHash = guardian!.consentTokenHash;

      await expect(service.resendConsent(user!.email)).resolves.toBeUndefined();

      expect(guardian!.consentTokenHash).toBe(originalHash);
      expect(emailService.sendGuardianConsentEmail).not.toHaveBeenCalled();
    });

    it('is a silent no-op for an adult account, even with an old pending Guardian row', async () => {
      const { service, emailService, user } = buildService({
        guardian: expired(),
        user: buildFakeUser({ isMinor: false }),
      });

      await service.resendConsent(user!.email);

      expect(emailService.sendGuardianConsentEmail).not.toHaveBeenCalled();
    });

    it('is a silent no-op for an unknown email — same as a known-pending email\'s non-error response (non-enumeration)', async () => {
      const { service, emailService } = buildService({ user: null });

      await expect(service.resendConsent('nobody@example.com')).resolves.toBeUndefined();
      expect(emailService.sendGuardianConsentEmail).not.toHaveBeenCalled();
    });

    it('is a silent no-op for a minor with no Guardian row', async () => {
      const { service, emailService } = buildService({ guardian: null });

      await expect(service.resendConsent('minor@example.com')).resolves.toBeUndefined();
      expect(emailService.sendGuardianConsentEmail).not.toHaveBeenCalled();
    });
  });

  // CH-H58: the signed-in minor's own resend. Unlike resendConsent above it ALWAYS sends, even while the link is live.
  describe('resendConsentForMinor (signed-in minor)', () => {
    const expired = () => buildFakeGuardian({ consentTokenExpiresAt: new Date(Date.now() - ONE_HOUR_MS) });

    it('replaces a LIVE link: the old link stops resolving, a fresh one is emailed to the address on file, the budget is charged once', async () => {
      const { service, guardiansByHash, emailService, linkBudget, guardian } = buildService();
      const oldHash = guardian!.consentTokenHash;
      const oldExpiry = guardian!.consentTokenExpiresAt.getTime();
      expect(oldExpiry).toBeGreaterThan(Date.now());

      await expect(service.resendConsentForMinor('user-1')).resolves.toBeUndefined();

      expect(guardiansByHash.has(oldHash)).toBe(false);
      expect(emailService.sendGuardianConsentEmail).toHaveBeenCalledTimes(1);
      const [to, rawToken, name] = emailService.sendGuardianConsentEmail.mock.calls[0];
      expect([to, name]).toEqual([guardian!.email, 'Minor Name']);
      expect(rawToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(guardian!.consentTokenHash).toBe(hashGuardianToken(rawToken));
      expect(guardiansByHash.get(hashGuardianToken(rawToken))).toBe(guardian);
      // A fresh window, never the old expiry.
      expect(guardian!.consentTokenExpiresAt.getTime()).toBeGreaterThan(oldExpiry);
      expect(linkBudget.reserve).toHaveBeenCalledTimes(1);
      expect(linkBudget.reserve).toHaveBeenCalledWith('consent', 'user-1', guardian!.email);
      expect(linkBudget.release).not.toHaveBeenCalled();
    });

    it('also sends when the link has already expired', async () => {
      const { service, emailService, linkBudget } = buildService({ guardian: expired() });
      await service.resendConsentForMinor('user-1');
      expect(emailService.sendGuardianConsentEmail).toHaveBeenCalledTimes(1);
      expect(linkBudget.reserve).toHaveBeenCalledTimes(1);
    });

    it('does not spend the automatic-chase budget (consentAutoResentAt is never set)', async () => {
      const { service, prisma } = buildService();
      await service.resendConsentForMinor('user-1');
      const data = (prisma.guardian.update as jest.Mock).mock.calls[0][0].data;
      expect(data).not.toHaveProperty('consentAutoResentAt');
    });

    it('404 when the account has no guardian flow (no Guardian row)', async () => {
      const { service, emailService, linkBudget } = buildService({ guardian: null });
      await expect(service.resendConsentForMinor('user-1')).rejects.toBeInstanceOf(NotFoundException);
      expect(emailService.sendGuardianConsentEmail).not.toHaveBeenCalled();
      expect(linkBudget.reserve).not.toHaveBeenCalled();
    });

    it('404 when the account is not a minor, whatever an old Guardian row says', async () => {
      const { service, emailService, linkBudget } = buildService({ user: buildFakeUser({ isMinor: false }) });
      await expect(service.resendConsentForMinor('user-1')).rejects.toBeInstanceOf(NotFoundException);
      expect(emailService.sendGuardianConsentEmail).not.toHaveBeenCalled();
      expect(linkBudget.reserve).not.toHaveBeenCalled();
    });

    it.each(['confirmed', 'declined'])('409 when the request is %s (not pending): nothing sent, no budget spent', async (consentStatus) => {
      const { service, prisma, emailService, linkBudget } = buildService({ guardian: buildFakeGuardian({ consentStatus }) });
      await expect(service.resendConsentForMinor('user-1')).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.guardian.update).not.toHaveBeenCalled();
      expect(emailService.sendGuardianConsentEmail).not.toHaveBeenCalled();
      expect(linkBudget.reserve).not.toHaveBeenCalled();
    });

    it('409 when the minor account is not active', async () => {
      const { service, emailService } = buildService({ user: buildFakeUser({ accountStatus: 'pending_deletion' }) });
      await expect(service.resendConsentForMinor('user-1')).rejects.toBeInstanceOf(ConflictException);
      expect(emailService.sendGuardianConsentEmail).not.toHaveBeenCalled();
    });

    it('429 with the guardian-email text when over the per-address budget: link untouched, nothing sent', async () => {
      const { service, prisma, emailService, linkBudget, guardian } = buildService();
      linkBudget.reserve.mockResolvedValue(false);
      const hashBefore = guardian!.consentTokenHash;

      const attempt = service.resendConsentForMinor('user-1');
      await expect(attempt).rejects.toBeInstanceOf(HttpException);
      await expect(attempt).rejects.toMatchObject({
        status: 429,
        message: 'Too many emails have been sent to your guardian. Please try again later.',
      });
      expect(guardian!.consentTokenHash).toBe(hashBefore);
      expect(prisma.guardian.update).not.toHaveBeenCalled();
      expect(emailService.sendGuardianConsentEmail).not.toHaveBeenCalled();
    });

    it('fails closed with 429 when no budget is wired', async () => {
      const { prisma, emailService } = buildService();
      const bare = new GuardianConsentService(prisma as never, { get: () => undefined } as never, emailService as never, {} as never);
      await expect(bare.resendConsentForMinor('user-1')).rejects.toMatchObject({ status: 429 });
      expect(emailService.sendGuardianConsentEmail).not.toHaveBeenCalled();
    });

    it('gives the budget back and answers 409 when the write loses a race (nothing sent)', async () => {
      const { service, prisma, emailService, linkBudget } = buildService();
      (prisma.guardian.update as jest.Mock).mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'P2025' }));
      await expect(service.resendConsentForMinor('user-1')).rejects.toBeInstanceOf(ConflictException);
      expect(emailService.sendGuardianConsentEmail).not.toHaveBeenCalled();
      expect(linkBudget.release).toHaveBeenCalledWith('consent', 'user-1', 'guardian@example.com');
    });

    it('gives the budget back when the email itself cannot be sent, and lets the error surface', async () => {
      const { service, emailService, linkBudget } = buildService();
      emailService.sendGuardianConsentEmail.mockRejectedValueOnce(new Error('mail down'));
      await expect(service.resendConsentForMinor('user-1')).rejects.toThrow('mail down');
      expect(linkBudget.release).toHaveBeenCalledWith('consent', 'user-1', 'guardian@example.com');
    });

    it('leaves the anonymous resend exactly as it was: still silent and a no-op while the link is live', async () => {
      const { service, prisma, emailService } = buildService();
      await service.resendConsent('minor@example.com');
      expect(prisma.guardian.update).not.toHaveBeenCalled();
      expect(emailService.sendGuardianConsentEmail).not.toHaveBeenCalled();
    });
  });

  // GET /auth/guardian-consent/status (sprint-1/f5-f6-missing-endpoints).
  // See guardian-consent.service.ts's getConsentStatus() and
  // auth/README.md for the full guard/shape reasoning.
  describe('getConsentStatus', () => {
    it('returns real, current data for a pending minor: canResend true, consentTimestamp null', async () => {
      const { service, guardian } = buildService({
        guardian: buildFakeGuardian({ consentStatus: 'pending', consentTimestamp: null }),
      });

      const result = await service.getConsentStatus(guardian!.minorUserId);

      expect(result).toEqual({
        consentStatus: 'pending',
        guardianEmail: guardian!.email,
        canResend: true,
        consentTimestamp: null,
        guardianFirstName: 'Guardian',
        lastDecisionAt: null,
      });
    });

    it('returns real, current data for a confirmed minor: canResend false, real consentTimestamp', async () => {
      const confirmedAt = new Date('2026-01-05T12:00:00.000Z');
      const { service, guardian } = buildService({
        guardian: buildFakeGuardian({ consentStatus: 'confirmed', consentTimestamp: confirmedAt }),
      });

      const result = await service.getConsentStatus(guardian!.minorUserId);

      expect(result).toEqual({
        consentStatus: 'confirmed',
        guardianEmail: guardian!.email,
        canResend: false,
        consentTimestamp: confirmedAt,
        guardianFirstName: 'Guardian',
        lastDecisionAt: confirmedAt,
      });
    });

    // Covers both indistinguishable cases this codebase's own convention
    // treats identically -- not a minor at all, or a data-invariant
    // violation (a minor with no Guardian row) -- both are a real 404,
    // never a silent null 200.
    it('404s when the caller has no Guardian row at all', async () => {
      const { service } = buildService({ guardian: null });

      await expect(service.getConsentStatus('user-with-no-guardian-row')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    // Reads fresh from Postgres on every call -- not cached off any prior
    // result. Proven directly: mutate the underlying row between two
    // calls and confirm the second call reflects the change, not the
    // first call's snapshot.
    it('reads fresh from Postgres on every call, not a cached/stale snapshot', async () => {
      const guardian = buildFakeGuardian({ consentStatus: 'pending' });
      const { service, prisma } = buildService({ guardian });

      const first = await service.getConsentStatus(guardian.minorUserId);
      expect(first.consentStatus).toBe('pending');

      // Simulate the guardian confirming between the two calls, exactly
      // the way confirmConsent()'s real updateMany() would mutate the row.
      guardian.consentStatus = 'confirmed';
      guardian.consentTimestamp = new Date('2026-02-01T00:00:00.000Z');

      const second = await service.getConsentStatus(guardian.minorUserId);
      expect(second.consentStatus).toBe('confirmed');
      expect(second.canResend).toBe(false);
      expect(second.consentTimestamp).toEqual(guardian.consentTimestamp);
      expect(prisma.guardian.findUnique).toHaveBeenCalledTimes(2);
    });
  });

  // Decision Log #38 (sprint-2/verify-email-consent-status-field):
  // getConsentStatusForUser is the shared method both getConsentStatus()
  // above and POST /auth/verify-email (RegistrationService, a different
  // module entirely) call — unlike getConsentStatus(), it returns `null`
  // instead of throwing when there's no Guardian row.
  describe('getConsentStatusForUser', () => {
    it('returns the same shape getConsentStatus returns, for a guardian row that exists', async () => {
      const { service, guardian } = buildService({
        guardian: buildFakeGuardian({ consentStatus: 'pending', consentTimestamp: null }),
      });

      const result = await service.getConsentStatusForUser(guardian!.minorUserId);

      expect(result).toEqual({
        consentStatus: 'pending',
        guardianEmail: guardian!.email,
        canResend: true,
        consentTimestamp: null,
        guardianFirstName: 'Guardian',
        lastDecisionAt: null,
      });
    });

    it('returns null (not a 404) when there is no Guardian row for this user', async () => {
      const { service } = buildService({ guardian: null });

      await expect(service.getConsentStatusForUser('non-minor-user-id')).resolves.toBeNull();
    });
  });
});
