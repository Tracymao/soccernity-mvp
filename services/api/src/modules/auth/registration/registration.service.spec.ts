import { buildTestDobEncryption } from '../../../crypto/test-dob-encryption';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { RegistrationService } from './registration.service';
import { hashGuardianToken } from '../guardian-consent/consent-token.constants';
import type { PendingSignupPayload } from './pending-signup/pending-signup.types';

// W2-A: POST /auth/register no longer creates an account. It validates, does the slow work and queues the request;
// the account is created by confirmSignup() when the emailed link is used.
describe('RegistrationService', () => {
  const asOfAdult = { dateOfBirth: '1990-01-01' };
  const asOfMinor = { dateOfBirth: '2015-01-01' };
  const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

  function buildService() {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      user: {
        create: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({ id: 'user-1', role: 'fan', createdAt: new Date('2026-08-16T00:00:00.000Z'), displayName: data.displayName, ...data }),
        ),
      },
      guardian: {
        create: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({ id: 'guardian-1', consentStatus: 'pending', consentTimestamp: null, ...data }),
        ),
      },
    };
    const prisma = {
      $transaction: jest.fn().mockImplementation((cb: (t: typeof tx) => unknown) => cb(tx)),
      user: { findUnique: jest.fn().mockResolvedValue(null), update: jest.fn().mockResolvedValue({}) },
      guardian: {},
      pendingSignup: { deleteMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };
    const passwordService = { hash: jest.fn().mockResolvedValue('hashed-password') };
    const emailVerificationTokenStore = {
      issue: jest.fn().mockResolvedValue('verify-token'),
      verifyAndConsume: jest.fn(),
    };
    const emailService = {
      sendVerificationEmail: jest.fn().mockResolvedValue(undefined),
      sendGuardianConsentEmail: jest.fn().mockResolvedValue(undefined),
    };
    // No GUARDIAN_CONSENT_TOKEN_TTL_HOURS override: exercises DEFAULT_CONSENT_TOKEN_TTL_HOURS (DPIA finding R5).
    const config = { get: () => undefined };
    const clubsService = {
      assertClubJoinable: jest.fn().mockResolvedValue(undefined),
      joinClub: jest.fn().mockResolvedValue({ clubId: 'club-1', joined: true, memberCount: 1 }),
    };
    const guardianConsentService = { getConsentStatusForUser: jest.fn().mockResolvedValue(null) };
    // B-024: the lookup is mocked at the GeoIpService boundary. Default is an unresolved lookup.
    const geoIp = {
      lookupCountry: jest.fn().mockResolvedValue({ resolved: false, method: 'unresolved', reason: 'database_unavailable' }),
    };
    const pendingSignups = { requestSignup: jest.fn().mockResolvedValue(undefined) };
    const accountEmails = { welcomeIfReadyInBackground: jest.fn() };
    const invitationAcceptance = { markAcceptedInBackground: jest.fn() };
    const dobEncryption = buildTestDobEncryption();

    const service = new RegistrationService(
      prisma as any,
      passwordService as any,
      emailVerificationTokenStore as any,
      emailService as any,
      config as any,
      clubsService as any,
      guardianConsentService as any,
      dobEncryption,
      geoIp as any,
      pendingSignups as any,
      accountEmails as any,
      invitationAcceptance as any,
    );

    return {
      service,
      prisma,
      tx,
      passwordService,
      emailVerificationTokenStore,
      emailService,
      config,
      clubsService,
      guardianConsentService,
      geoIp,
      pendingSignups,
      accountEmails,
      invitationAcceptance,
      dobEncryption,
    };
  }

  describe('register (asking to sign up)', () => {
    it('queues one request for the address and returns nothing: no account, no guardian row, no tokens, no email here', async () => {
      const { service, prisma, tx, emailService, pendingSignups } = buildService();

      const result = await service.register({
        email: 'Adult@Example.com ',
        password: 'password123',
        displayName: 'Adult User',
        ...asOfAdult,
      } as any);
      await flush();

      expect(result).toBeUndefined();
      expect(pendingSignups.requestSignup).toHaveBeenCalledTimes(1);
      expect(pendingSignups.requestSignup.mock.calls[0][0]).toBe('adult@example.com');
      expect(tx.user.create).not.toHaveBeenCalled();
      expect(tx.guardian.create).not.toHaveBeenCalled();
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
      expect(emailService.sendVerificationEmail).not.toHaveBeenCalled();
      expect(emailService.sendGuardianConsentEmail).not.toHaveBeenCalled();
    });

    it('does the same synchronous work whatever the address: hashes the password and derives the country before returning', async () => {
      const { service, passwordService, geoIp, prisma } = buildService();
      prisma.user.findUnique.mockResolvedValue({ id: 'someone' });

      await service.register({ email: 'known@example.com', password: 'password123', displayName: 'X', ...asOfAdult } as any, '203.0.113.9');

      expect(passwordService.hash).toHaveBeenCalledWith('password123');
      expect(geoIp.lookupCountry).toHaveBeenCalledWith('203.0.113.9');
      // The address is looked at only in the queued step, after the response.
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it('stores what the account needs in the request: hashed password, encrypted date of birth, never the plain values', async () => {
      const { service, pendingSignups, dobEncryption } = buildService();

      await service.register({
        email: 'a@example.com',
        password: 'password123',
        displayName: 'A',
        phone: '+441234',
        clubId: 'club-1',
        countryCode: 'gb',
        ...asOfAdult,
      } as any);
      await flush();

      const payload = pendingSignups.requestSignup.mock.calls[0][1] as PendingSignupPayload;
      expect(payload.passwordHash).toBe('hashed-password');
      expect(payload.dateOfBirthEncrypted).not.toContain('1990');
      expect(dobEncryption.decrypt(payload.dateOfBirthEncrypted).getUTCFullYear()).toBe(1990);
      expect(payload).toMatchObject({ displayName: 'A', phone: '+441234', clubId: 'club-1', declaredCountry: 'GB', guardian: null });
      expect(JSON.stringify(payload)).not.toContain('password123');
    });

    it('rejects a declared-minor request with no guardian details', async () => {
      const { service, pendingSignups } = buildService();
      await expect(
        service.register({ email: 'minor@example.com', password: 'password123', displayName: 'Minor', ...asOfMinor } as any),
      ).rejects.toBeInstanceOf(BadRequestException);
      await flush();
      expect(pendingSignups.requestSignup).not.toHaveBeenCalled();
    });

    it.each([
      ['the same address', 'minor@example.com'],
      ['upper case and spaces', '  Minor@Example.COM '],
      ['a +tag', 'minor+parent@example.com'],
    ])('rejects a minor listing their OWN mailbox as the guardian (%s), queuing nothing', async (_label, guardianEmail) => {
      const { service, pendingSignups } = buildService();
      await expect(
        service.register({
          email: 'minor@example.com',
          password: 'password123',
          displayName: 'Minor',
          ...asOfMinor,
          guardian: { name: 'Me', email: guardianEmail, relationship: 'Parent' },
        } as any),
      ).rejects.toThrow("The guardian email can't be your own email address.");
      await flush();
      expect(pendingSignups.requestSignup).not.toHaveBeenCalled();
    });

    it('rejects a dotted Gmail address as the same mailbox as the child\'s own', async () => {
      const { service } = buildService();
      await expect(
        service.register({
          email: 'kid.name@gmail.com',
          password: 'password123',
          displayName: 'Minor',
          ...asOfMinor,
          guardian: { name: 'Me', email: 'kidname+x@googlemail.com', relationship: 'Parent' },
        } as any),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects an implausible date of birth', async () => {
      const { service } = buildService();
      await expect(
        service.register({ email: 'x@example.com', password: 'password123', displayName: 'X', dateOfBirth: '2999-01-01' } as any),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    describe('age-5 floor (QA D-02)', () => {
      const guardianDetails = { name: 'Parent', email: 'p@example.com', relationship: 'Parent' };
      const NOW = new Date(2026, 5, 15, 12, 0, 0);
      const dob = (y: number, m: number, d: number) => new Date(y, m, d).toISOString();

      beforeEach(() => {
        jest.useFakeTimers({ doNotFake: ['setImmediate'] }).setSystemTime(NOW);
      });
      afterEach(() => {
        jest.useRealTimers();
      });

      const attempt = (dateOfBirth: string, withGuardian = true) => {
        const h = buildService();
        const promise = h.service.register({
          email: 'k@example.com',
          password: 'password123',
          displayName: 'K',
          dateOfBirth,
          ...(withGuardian ? { guardian: guardianDetails } : {}),
        } as any);
        return { ...h, promise };
      };

      it('refuses a 4-year-old with a valid guardian block: 400, below_minimum_age, nothing queued', async () => {
        const { promise, pendingSignups } = attempt(dob(2022, 5, 15));
        await expect(promise).rejects.toBeInstanceOf(BadRequestException);
        await expect(promise).rejects.toMatchObject({
          response: { code: 'below_minimum_age', message: 'Soccernity accounts start at age 5.' },
        });
        await flush();
        expect(pendingSignups.requestSignup).not.toHaveBeenCalled();
      });

      it('refuses the day before the 5th birthday', async () => {
        const { promise } = attempt(dob(2021, 5, 16));
        await expect(promise).rejects.toMatchObject({ response: { code: 'below_minimum_age' } });
      });

      it('accepts exactly the 5th birthday', async () => {
        const { promise, pendingSignups } = attempt(dob(2021, 5, 15));
        await expect(promise).resolves.toBeUndefined();
        await flush();
        expect(pendingSignups.requestSignup).toHaveBeenCalledTimes(1);
      });
    });

    describe('club', () => {
      it('checks a given club before queuing (a bad clubId is a 404 whoever the address belongs to) and does not join yet', async () => {
        const { service, clubsService, pendingSignups } = buildService();
        clubsService.assertClubJoinable.mockRejectedValueOnce(new NotFoundException('Club not found'));
        await expect(
          service.register({ email: 'c@example.com', password: 'password123', displayName: 'C', clubId: 'nope', ...asOfAdult } as any),
        ).rejects.toBeInstanceOf(NotFoundException);
        await flush();
        expect(pendingSignups.requestSignup).not.toHaveBeenCalled();
        expect(clubsService.joinClub).not.toHaveBeenCalled();
      });

      it('does not call ClubsService at all when clubId is omitted', async () => {
        const { service, clubsService } = buildService();
        await service.register({ email: 'c@example.com', password: 'password123', displayName: 'C', ...asOfAdult } as any);
        expect(clubsService.assertClubJoinable).not.toHaveBeenCalled();
      });
    });

    it('a failure in the queued step is logged, never thrown into the caller', async () => {
      const { service, pendingSignups } = buildService();
      pendingSignups.requestSignup.mockRejectedValueOnce(new Error('db down'));
      await expect(
        service.register({ email: 'f@example.com', password: 'password123', displayName: 'F', ...asOfAdult } as any),
      ).resolves.toBeUndefined();
      await flush();
      await flush();
    });
  });

  describe('confirmSignup (using the emailed link)', () => {
    const guardianDetails = { name: 'Parent Name', email: 'parent@example.com', relationship: 'Parent' };
    const dobYearsAgo = (years: number) => {
      const d = new Date();
      d.setFullYear(d.getFullYear() - years);
      d.setDate(d.getDate() - 30);
      return d.toISOString();
    };
    const resolved = (countryCode: string) => ({ resolved: true, countryCode, method: 'geolite2_local' });
    const unresolved = { resolved: false, method: 'unresolved', reason: 'not_found' };

    // Runs register() to build the real stored payload, then confirms it.
    async function signUpAndConfirm(
      body: Record<string, unknown>,
      derived: unknown = unresolved,
      clientIp = '203.0.113.9',
    ) {
      const h = buildService();
      h.geoIp.lookupCountry.mockResolvedValue(derived);
      await h.service.register({ password: 'password123', displayName: 'M', ...body } as any, clientIp);
      await flush();
      const payload = h.pendingSignups.requestSignup.mock.calls[0][1] as PendingSignupPayload;
      h.tx.$queryRaw.mockResolvedValueOnce([{ id: 'p1', email: String(body.email).toLowerCase(), payload }]);
      const confirmed = await h.service.confirmSignup('the-emailed-token');
      return { ...h, confirmed, payload };
    }

    it('creates an adult who is already verified, with no guardian row and no guardian email', async () => {
      const { confirmed, tx, emailService, accountEmails, invitationAcceptance } = await signUpAndConfirm({
        email: 'adult@example.com',
        ...asOfAdult,
      });
      expect(confirmed).toEqual({ clubUnavailable: false });
      const data = tx.user.create.mock.calls[0][0].data;
      expect(data).toMatchObject({
        email: 'adult@example.com',
        passwordHash: 'hashed-password',
        isMinor: false,
        isUnder16: false,
        verificationStatus: 'verified',
      });
      expect(tx.guardian.create).not.toHaveBeenCalled();
      expect(emailService.sendGuardianConsentEmail).not.toHaveBeenCalled();
      expect(accountEmails.welcomeIfReadyInBackground).toHaveBeenCalledWith('user-1');
      expect(invitationAcceptance.markAcceptedInBackground).toHaveBeenCalledWith('user-1');
    });

    it('deletes the pending row by the hash of the token, in the same transaction that creates the user', async () => {
      const { prisma, tx } = await signUpAndConfirm({ email: 'adult@example.com', ...asOfAdult });
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      const sql = String(tx.$queryRaw.mock.calls[0][0].join('?'));
      expect(sql).toContain('DELETE FROM "PendingSignup"');
      expect(sql).toContain('RETURNING');
      expect(tx.$queryRaw.mock.calls[0][1]).toBe(hashGuardianToken('the-emailed-token'));
    });

    it('creates a minor AND a linked guardian row with a hashed consent token, and emails the guardian only afterwards', async () => {
      const { confirmed, tx, emailService } = await signUpAndConfirm({
        email: 'minor@example.com',
        ...asOfMinor,
        guardian: guardianDetails,
      });
      expect(confirmed).toEqual({ clubUnavailable: false });
      expect(tx.user.create.mock.calls[0][0].data).toMatchObject({ isMinor: true, verificationStatus: 'verified' });
      const createCall = tx.guardian.create.mock.calls[0][0];
      expect(createCall.data).toMatchObject({
        minorUserId: 'user-1',
        name: 'Parent Name',
        email: 'parent@example.com',
        relationship: 'Parent',
      });
      expect(createCall.data.consentTokenHash).toMatch(/^[0-9a-f]{64}$/);
      expect(createCall.data).not.toHaveProperty('consentToken');
      const emailedToken: string = emailService.sendGuardianConsentEmail.mock.calls[0][1];
      expect(emailedToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(createCall.data.consentTokenHash).toBe(hashGuardianToken(emailedToken));
      const expiresInMs = createCall.data.consentTokenExpiresAt.getTime() - Date.now();
      const seventyTwoHoursMs = 72 * 60 * 60 * 1000;
      expect(expiresInMs).toBeGreaterThan(seventyTwoHoursMs - 60_000);
      expect(expiresInMs).toBeLessThanOrEqual(seventyTwoHoursMs);
      expect(emailService.sendGuardianConsentEmail).toHaveBeenCalledWith('parent@example.com', emailedToken, 'M');
    });

    it('sends no guardian email when the link is bad (nothing was created)', async () => {
      const { service, tx, emailService } = buildService();
      tx.$queryRaw.mockResolvedValueOnce([]);
      await expect(service.confirmSignup('stale')).resolves.toBeNull();
      expect(tx.user.create).not.toHaveBeenCalled();
      expect(emailService.sendGuardianConsentEmail).not.toHaveBeenCalled();
    });

    it('stores a minor-typed relationship as `Other: <text>`', async () => {
      const { tx } = await signUpAndConfirm({
        email: 'minor@example.com',
        ...asOfMinor,
        guardian: { ...guardianDetails, relationship: 'Other', relationshipOther: 'aunt' },
      });
      expect(tx.guardian.create.mock.calls[0][0].data.relationship).toBe('Other: aunt');
    });

    it('fails the same way when the address got an account in the meantime (unique violation), and removes the pending row', async () => {
      const h = buildService();
      await h.service.register({ email: 'x@example.com', password: 'password123', displayName: 'X', ...asOfAdult } as any);
      await flush();
      const payload = h.pendingSignups.requestSignup.mock.calls[0][1];
      h.tx.$queryRaw.mockResolvedValueOnce([{ id: 'p1', email: 'x@example.com', payload }]);
      h.tx.user.create.mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('Unique constraint failed', { code: 'P2002', clientVersion: 'x' }),
      );
      await expect(h.service.confirmSignup('tok')).resolves.toBeNull();
      expect(h.prisma.pendingSignup.deleteMany).toHaveBeenCalledWith({ where: { tokenHash: hashGuardianToken('tok') } });
      expect(h.emailService.sendGuardianConsentEmail).not.toHaveBeenCalled();
    });

    it('joins the club after the commit, and a failed join does not undo the account', async () => {
      const { confirmed, clubsService } = await signUpAndConfirm({ email: 'c@example.com', clubId: 'club-1', ...asOfAdult });
      expect(confirmed).toEqual({ clubUnavailable: false });
      expect(clubsService.joinClub).toHaveBeenCalledWith('user-1', 'club-1');

      const h = buildService();
      h.clubsService.joinClub.mockRejectedValueOnce(new Error('boom'));
      await h.service.register({ email: 'd@example.com', password: 'password123', displayName: 'D', clubId: 'club-1', ...asOfAdult } as any);
      await flush();
      h.tx.$queryRaw.mockResolvedValueOnce([{ id: 'p', email: 'd@example.com', payload: h.pendingSignups.requestSignup.mock.calls[0][1] }]);
      await expect(h.service.confirmSignup('t')).resolves.toEqual({ clubUnavailable: false });
    });

    // CH-H58 (founder decision 2026-12-17): the club picked at sign-up was disabled before the link was opened.
    it('flags clubUnavailable when the picked club is no longer joinable (404): the account is still made, without it', async () => {
      const h = buildService();
      h.clubsService.joinClub.mockRejectedValueOnce(new NotFoundException('Club not found'));
      await h.service.register({ email: 'e@example.com', password: 'password123', displayName: 'E', clubId: 'club-1', ...asOfAdult } as any);
      await flush();
      h.tx.$queryRaw.mockResolvedValueOnce([{ id: 'p', email: 'e@example.com', payload: h.pendingSignups.requestSignup.mock.calls[0][1] }]);
      const confirmed = await h.service.confirmSignup('t');
      expect(confirmed).toEqual({ clubUnavailable: true });
      expect(h.tx.user.create).toHaveBeenCalledTimes(1);
    });

    it('does not flag clubUnavailable when no club was picked, or when the join fails for another reason', async () => {
      const { confirmed, clubsService } = await signUpAndConfirm({ email: 'f@example.com', ...asOfAdult });
      expect(confirmed).toEqual({ clubUnavailable: false });
      expect(clubsService.joinClub).not.toHaveBeenCalled();
    });

    describe('consent path selection (sprint-1/coppa-card-verification, re-keyed by B-025)', () => {
      it.each([
        ['under 13, derived US', 10, resolved('US'), true],
        ['under 13, derived NG', 10, resolved('NG'), false],
        ['under 13, derived non-US', 10, resolved('GB'), false],
        ['under 13, lookup unresolved (stronger control)', 10, unresolved, true],
        ['13-17, derived US', 15, resolved('US'), false],
        ['13-17, lookup unresolved', 15, unresolved, false],
        ['12, derived US', 12, resolved('US'), true],
      ])('%s', async (_label, age, derived, expected) => {
        const { tx } = await signUpAndConfirm(
          { email: 'm@example.com', dateOfBirth: dobYearsAgo(age as number), guardian: { name: 'P', email: 'p@example.com', relationship: 'Parent' } },
          derived,
        );
        expect(tx.guardian.create.mock.calls[0][0].data.cardVerificationRequired).toBe(expected);
      });

      it('declaring another country does not avoid card verification (only the derived country counts)', async () => {
        const { tx } = await signUpAndConfirm(
          { email: 'm@example.com', countryCode: 'NG', dateOfBirth: dobYearsAgo(10), guardian: { name: 'P', email: 'p@example.com', relationship: 'Parent' } },
          resolved('US'),
        );
        expect(tx.guardian.create.mock.calls[0][0].data.cardVerificationRequired).toBe(true);
      });

      it('stores declared and derived country, method and timestamp on the User', async () => {
        const { tx } = await signUpAndConfirm({ email: 'm@example.com', countryCode: 'us', ...asOfAdult }, resolved('US'));
        const data = tx.user.create.mock.calls[0][0].data;
        expect(data.declaredCountry).toBe('US');
        expect(data.derivedCountry).toBe('US');
        expect(data.countryDerivationMethod).toBe('geolite2_local');
        expect(data.countryDerivedAt).toBeInstanceOf(Date);
      });

      it('records an unresolved lookup as method "unresolved" with no derived code', async () => {
        const { tx } = await signUpAndConfirm({ email: 'm@example.com', ...asOfAdult }, unresolved);
        const data = tx.user.create.mock.calls[0][0].data;
        expect(data.declaredCountry).toBeNull();
        expect(data.derivedCountry).toBeNull();
        expect(data.countryDerivationMethod).toBe('unresolved');
      });

      it('never writes the IP anywhere', async () => {
        const ip = '203.0.113.77';
        const { tx, pendingSignups, geoIp } = await signUpAndConfirm({ email: 'm@example.com', ...asOfAdult }, resolved('US'), ip);
        expect(geoIp.lookupCountry).toHaveBeenCalledWith(ip);
        expect(JSON.stringify([tx.user.create.mock.calls, tx.guardian.create.mock.calls, pendingSignups.requestSignup.mock.calls])).not.toContain(ip);
      });
    });
  });

  describe('verifyEmail', () => {
    it('marks the user verified when the token is valid', async () => {
      const { service, prisma, emailVerificationTokenStore } = buildService();
      emailVerificationTokenStore.verifyAndConsume.mockResolvedValueOnce('user-1');

      const result = await service.verifyEmail('a-real-token');

      expect(result.userId).toBe('user-1');
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { verificationStatus: 'verified' },
      });
    });

    it('rejects an invalid or already-consumed token', async () => {
      const { service, emailVerificationTokenStore } = buildService();
      emailVerificationTokenStore.verifyAndConsume.mockResolvedValueOnce(null);

      await expect(service.verifyEmail('bad-token')).rejects.toBeInstanceOf(BadRequestException);
    });

    // Decision Log #38 (sprint-2/verify-email-consent-status-field): the
    // three real response-shape cases apps/web's VerifyEmailPage.tsx needs
    // to branch on.
    describe('guardianConsentStatus (Decision Log #38)', () => {
      it('is "not_applicable" for a non-minor (no Guardian row at all)', async () => {
        const { service, emailVerificationTokenStore, guardianConsentService } = buildService();
        emailVerificationTokenStore.verifyAndConsume.mockResolvedValueOnce('adult-1');
        guardianConsentService.getConsentStatusForUser.mockResolvedValueOnce(null);

        const result = await service.verifyEmail('a-real-token');

        expect(guardianConsentService.getConsentStatusForUser).toHaveBeenCalledWith('adult-1');
        expect(result).toEqual({ userId: 'adult-1', guardianConsentStatus: 'not_applicable' });
      });

      it('is "confirmed" for a minor whose guardian has already confirmed consent', async () => {
        const { service, emailVerificationTokenStore, guardianConsentService } = buildService();
        emailVerificationTokenStore.verifyAndConsume.mockResolvedValueOnce('minor-confirmed-1');
        guardianConsentService.getConsentStatusForUser.mockResolvedValueOnce({
          consentStatus: 'confirmed',
          guardianEmail: 'guardian@example.com',
          canResend: false,
          consentTimestamp: new Date('2026-01-05T12:00:00.000Z'),
        });

        const result = await service.verifyEmail('a-real-token');

        expect(result).toEqual({ userId: 'minor-confirmed-1', guardianConsentStatus: 'confirmed' });
      });

      it('is "pending" for a minor whose guardian consent is still pending', async () => {
        const { service, emailVerificationTokenStore, guardianConsentService } = buildService();
        emailVerificationTokenStore.verifyAndConsume.mockResolvedValueOnce('minor-pending-1');
        guardianConsentService.getConsentStatusForUser.mockResolvedValueOnce({
          consentStatus: 'pending',
          guardianEmail: 'guardian@example.com',
          canResend: true,
          consentTimestamp: null,
        });

        const result = await service.verifyEmail('a-real-token');

        expect(result).toEqual({ userId: 'minor-pending-1', guardianConsentStatus: 'pending' });
      });

      it('reuses GuardianConsentService.getConsentStatusForUser rather than querying Guardian itself', async () => {
        const { service, prisma, emailVerificationTokenStore, guardianConsentService } = buildService();
        emailVerificationTokenStore.verifyAndConsume.mockResolvedValueOnce('user-1');

        await service.verifyEmail('a-real-token');

        expect(guardianConsentService.getConsentStatusForUser).toHaveBeenCalledWith('user-1');
        // RegistrationService's own mocked Prisma fake only wires up
        // guardian.create (needed by register()'s own tests) — no
        // guardian.findUnique at all. If verifyEmail ever queried Guardian
        // directly instead of going through GuardianConsentService, this
        // would throw a TypeError rather than silently pass.
        expect((prisma.guardian as { findUnique?: unknown }).findUnique).toBeUndefined();
      });
    });
  });
});
