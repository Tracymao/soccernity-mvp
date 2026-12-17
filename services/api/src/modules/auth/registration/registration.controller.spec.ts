import { BadRequestException, INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AuthThrottlerGuard } from '../rate-limit/auth-throttler.guard';
import { AuthLimitsInterceptor } from '../rate-limit/auth-limits/auth-limits.interceptor';
import { REGISTER_ACCEPTED_MESSAGE, RegistrationController } from './registration.controller';
import { RESEND_VERIFICATION_GENERIC_MESSAGE, ResendVerificationService } from './email-verification/resend-verification.service';
import { RegistrationService } from './registration.service';

// Exercises real HTTP request/response handling (routing, DTO
// validation, status codes) with RegistrationService mocked out — the
// live-server curl/supertest pass in this PR's report covers the real
// Postgres/Redis-backed path end to end; this covers the HTTP layer in
// CI without needing live infra.
describe('RegistrationController (HTTP layer)', () => {
  let app: INestApplication;
  const registrationService = {
    register: jest.fn(),
    verifyEmail: jest.fn(),
    confirmSignup: jest.fn().mockResolvedValue(null),
  };
  const resendVerificationService = { resend: jest.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [RegistrationController],
      providers: [
        { provide: RegistrationService, useValue: registrationService },
        { provide: ResendVerificationService, useValue: resendVerificationService },
      ],
    })
      // AuthThrottlerGuard (behind @AuthRateLimit(), applied via
      // @UseGuards() directly on the /register handler) needs
      // AuthRateLimitModule's real DI graph (ThrottlerStorage, the
      // THROTTLER:MODULE_OPTIONS token, Reflector) to resolve, which this
      // narrow controller-only test module doesn't build. @UseGuards()
      // resolves guards by class reference, not through the global
      // APP_GUARD multi-provider token, so overrideGuard() — not an
      // APP_GUARD provider — is the correct way to bypass it here without
      // faking rate-limit behavior itself; that behavior is exercised
      // directly by rate-limit/auth-throttler.guard.spec.ts (PR B1) and by
      // this PR's live curl pass.
      .overrideInterceptor(AuthLimitsInterceptor)
      .useValue({ intercept: (_ctx: unknown, next: { handle(): unknown }) => next.handle() })
      .overrideGuard(AuthThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  afterEach(() => {
    jest.clearAllMocks();
    registrationService.confirmSignup.mockResolvedValue(null);
  });

  describe('POST /auth/register', () => {
    // W2-A: asking to sign up answers 202 with one message and nothing else: no user, no tokens, no guardian.
    it('returns 202 with one plain message and no account data', async () => {
      registrationService.register.mockResolvedValueOnce(undefined);

      const response = await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          countryCode: 'GB',
          email: 'adult@example.com',
          password: 'password123',
          displayName: 'Adult User',
          dateOfBirth: '1990-01-01',
        })
        .expect(202);

      expect(response.body).toEqual({ message: REGISTER_ACCEPTED_MESSAGE });
      expect(response.headers['set-cookie']).toBeUndefined();
    });

    it('returns the byte-identical answer however the service ran (new address, existing address, minor)', async () => {
      registrationService.register.mockResolvedValue(undefined);
      const body = { countryCode: 'GB', password: 'password123', displayName: 'Someone', dateOfBirth: '1990-01-01' };
      const a = await request(app.getHttpServer()).post('/auth/register').send({ ...body, email: 'new@example.com' });
      const b = await request(app.getHttpServer()).post('/auth/register').send({ ...body, email: 'taken@example.com' });
      expect(a.status).toBe(202);
      expect(b.status).toBe(a.status);
      expect(b.body).toEqual(a.body);
    });

    it('rejects a body missing required fields with 400', async () => {
      await request(app.getHttpServer())
        .post('/auth/register')
        .send({ countryCode: 'GB', email: 'not-enough@example.com' })
        .expect(400);

      expect(registrationService.register).not.toHaveBeenCalled();
    });

    // B-073 / FC1: countryCode is REQUIRED now that the web Age Gate always sends it.
    it('rejects a registration with no countryCode (400) before the service is reached', async () => {
      registrationService.register.mockClear();
      const res = await request(app.getHttpServer())
        .post('/auth/register')
        .send({ email: 'a@example.com', password: 'password123', displayName: 'A', dateOfBirth: '1990-01-01' })
        .expect(400);
      expect(JSON.stringify(res.body.message)).toContain('countryCode');
      expect(registrationService.register).not.toHaveBeenCalled();
    });

    it.each(['', 'U', 'USA', '12', 'U$'])('rejects a malformed countryCode %j with 400', async (countryCode) => {
      await request(app.getHttpServer())
        .post('/auth/register')
        .send({ countryCode, email: 'a@example.com', password: 'password123', displayName: 'A', dateOfBirth: '1990-01-01' })
        .expect(400);
    });

    it.each(['gb', 'US', 'ZZ'])('accepts the 2-letter countryCode %s (any case)', async (countryCode) => {
      registrationService.register.mockResolvedValueOnce(undefined);
      await request(app.getHttpServer())
        .post('/auth/register')
        .send({ countryCode, email: 'a@example.com', password: 'password123', displayName: 'A', dateOfBirth: '1990-01-01' })
        .expect(202);
    });

    it('rejects an invalid guardian relationship with 400', async () => {
      await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          countryCode: 'GB',
          email: 'minor@example.com',
          password: 'password123',
          displayName: 'Minor',
          dateOfBirth: '2015-01-01',
          guardian: { name: 'Someone', email: 'someone@example.com', relationship: 'Uncle' },
        })
        .expect(400);

      expect(registrationService.register).not.toHaveBeenCalled();
    });

    it('rejects unknown top-level fields (whitelist enforcement)', async () => {
      await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          countryCode: 'GB',
          email: 'adult@example.com',
          password: 'password123',
          displayName: 'Adult User',
          dateOfBirth: '1990-01-01',
          role: 'admin',
        })
        .expect(400);
    });

    it.each([
      ['a quoted local part', '"a b"@example.com'],
      ['an address with a space', 'a b@example.com'],
      ['two @ signs', 'a@b@example.com'],
      ['comment syntax', 'a(comment)@example.com'],
      ['an address over 254 characters', `${'a'.repeat(60)}@${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(63)}.${'e'.repeat(60)}.com`],
    ])('rejects %s as the sign-up email with 400, before the service is reached', async (_label, email) => {
      await request(app.getHttpServer())
        .post('/auth/register')
        .send({ countryCode: 'GB', email, password: 'password123', displayName: 'A', dateOfBirth: '1990-01-01' })
        .expect(400);
      expect(registrationService.register).not.toHaveBeenCalled();
    });

    it('a business error from the service (such as a guardian using the child\'s own mailbox) is a 400', async () => {
      registrationService.register.mockRejectedValueOnce(new BadRequestException("The guardian email can't be your own email address."));
      await request(app.getHttpServer())
        .post('/auth/register')
        .send({ countryCode: 'GB', email: 'kid@example.com', password: 'password123', displayName: 'Kid', dateOfBirth: '2015-01-01', guardian: { name: 'P', email: 'kid+p@example.com', relationship: 'Parent' } })
        .expect(400);
    });
  });

  describe('POST /auth/verify-email', () => {
    it('returns 200 and the verified flag on success (non-minor, "not_applicable")', async () => {
      registrationService.verifyEmail.mockResolvedValueOnce({
        userId: 'user-1',
        guardianConsentStatus: 'not_applicable',
      });

      const response = await request(app.getHttpServer())
        .post('/auth/verify-email')
        .send({ token: 'a-real-token' })
        .expect(200);

      expect(response.body).toEqual({
        verified: true,
        userId: 'user-1',
        guardianConsentStatus: 'not_applicable',
      });
    });

    // Decision Log #38: the two minor cases, at the HTTP layer.
    it('returns guardianConsentStatus "confirmed" for a minor whose guardian already confirmed', async () => {
      registrationService.verifyEmail.mockResolvedValueOnce({
        userId: 'minor-1',
        guardianConsentStatus: 'confirmed',
      });

      const response = await request(app.getHttpServer())
        .post('/auth/verify-email')
        .send({ token: 'a-real-token' })
        .expect(200);

      expect(response.body).toEqual({
        verified: true,
        userId: 'minor-1',
        guardianConsentStatus: 'confirmed',
      });
    });

    it('returns guardianConsentStatus "pending" for a minor whose guardian consent is still pending', async () => {
      registrationService.verifyEmail.mockResolvedValueOnce({
        userId: 'minor-2',
        guardianConsentStatus: 'pending',
      });

      const response = await request(app.getHttpServer())
        .post('/auth/verify-email')
        .send({ token: 'a-real-token' })
        .expect(200);

      expect(response.body).toEqual({
        verified: true,
        userId: 'minor-2',
        guardianConsentStatus: 'pending',
      });
    });

    it('maps an invalid-token BadRequestException to 400', async () => {
      registrationService.verifyEmail.mockRejectedValueOnce(
        new BadRequestException('Invalid or expired verification token'),
      );

      await request(app.getHttpServer()).post('/auth/verify-email').send({ token: 'bad' }).expect(400);
    });

    // W2-A: a link from a sign-up confirmation email creates the account; the person is NOT signed in.
    it('a sign-up confirmation link answers { verified, nextStep: "sign_in" } with no tokens and no user id', async () => {
      registrationService.confirmSignup.mockResolvedValueOnce({ clubUnavailable: false });

      const response = await request(app.getHttpServer())
        .post('/auth/verify-email')
        .send({ token: 'signup-link-token' })
        .expect(200);

      expect(response.body).toEqual({ verified: true, nextStep: 'sign_in', clubUnavailable: false });
      expect(registrationService.verifyEmail).not.toHaveBeenCalled();
      expect(response.headers['set-cookie']).toBeUndefined();
    });

    it('CH-H58: carries clubUnavailable: true when the picked club was disabled before the link was opened (a boolean, nothing else)', async () => {
      registrationService.confirmSignup.mockResolvedValueOnce({ clubUnavailable: true });
      const response = await request(app.getHttpServer()).post('/auth/verify-email').send({ token: 'signup-link-token' }).expect(200);
      expect(response.body).toEqual({ verified: true, nextStep: 'sign_in', clubUnavailable: true });
    });

    it('a used, expired or unknown sign-up link falls through to the same 400 as any invalid token', async () => {
      registrationService.confirmSignup.mockResolvedValueOnce(null);
      registrationService.verifyEmail.mockRejectedValueOnce(new BadRequestException('Invalid or expired verification token'));
      const res = await request(app.getHttpServer()).post('/auth/verify-email').send({ token: 'used' }).expect(400);
      expect(res.body.message).toBe('Invalid or expired verification token');
    });

    it('rejects a missing token with 400', async () => {
      await request(app.getHttpServer()).post('/auth/verify-email').send({}).expect(400);
    });
  });

  // B-128 (Decision Log #406 item 3): the route answers identically whatever
  // the service did, so it cannot reveal which addresses are registered.
  describe('POST /auth/resend-verification-email', () => {
    it('returns 200 and the one generic message', async () => {
      resendVerificationService.resend.mockResolvedValueOnce(undefined);

      const response = await request(app.getHttpServer())
        .post('/auth/resend-verification-email')
        .send({ email: 'someone@example.com' })
        .expect(200);

      expect(response.body).toEqual({ message: RESEND_VERIFICATION_GENERIC_MESSAGE });
      expect(resendVerificationService.resend).toHaveBeenCalledWith('someone@example.com');
    });

    it('returns the byte-identical response for every address (service is silent either way)', async () => {
      resendVerificationService.resend.mockResolvedValue(undefined);
      const a = await request(app.getHttpServer())
        .post('/auth/resend-verification-email')
        .send({ email: 'registered@example.com' });
      const b = await request(app.getHttpServer())
        .post('/auth/resend-verification-email')
        .send({ email: 'nobody@example.com' });
      expect(a.status).toBe(b.status);
      expect(a.body).toEqual(b.body);
    });

    it('rejects a malformed or missing email with 400, before the service is reached', async () => {
      await request(app.getHttpServer()).post('/auth/resend-verification-email').send({ email: 'nope' }).expect(400);
      await request(app.getHttpServer()).post('/auth/resend-verification-email').send({}).expect(400);
      expect(resendVerificationService.resend).not.toHaveBeenCalled();
    });

    it('rejects unknown fields (whitelist enforcement)', async () => {
      await request(app.getHttpServer())
        .post('/auth/resend-verification-email')
        .send({ email: 'a@example.com', userId: 'x' })
        .expect(400);
    });

    it('is protected by the auth rate limiter', () => {
      const guards = Reflect.getMetadata('__guards__', RegistrationController.prototype.resendVerificationEmail) as unknown[];
      expect(guards).toContain(AuthThrottlerGuard);
    });
  });
});
