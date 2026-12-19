import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { disconnectTestPrismaClient, getTestPrismaClient, resetDatabase } from './reset-database';
import { registerVerified, requestSignup } from './support/register-verified';
import { settle, waitFor } from './support/wait-for';
import { RegistrationEmailService } from '../src/modules/auth/registration/email/registration-email.service';

// ---------------------------------------------------------------------
// GAP FOUND WHILE BUILDING THIS SPEC (flagged, not silently worked
// around): this file's brief asked for a register -> login -> GET
// /auth/me round trip. GET /auth/me (Build Plan Section 4.1) does not
// exist anywhere in this codebase — confirmed by grep across
// services/api/src; every mention of it (auth/README.md, users/README.md,
// users.controller.ts's own header comment) is a note that it's "a
// separate B2-B4 endpoint... not covered here," and it was never actually
// built by any of those PRs either. Building it here would be scope creep
// for an e2e-infrastructure PR (Section 4.1 endpoint work belongs to
// backend-api, not this one), so this spec substitutes the third leg with
// GET /users/:id (self-scoped, Section 4.2, genuinely built) — it exercises
// the exact same real chain GET /auth/me would (bearer token ->
// JwtAuthGuard -> TokenService.verifyAccessToken -> a fresh Prisma read of
// the authenticated user), just via a different, already-real route. This
// is a Decision Log / backlog candidate: build GET /auth/me for real, and
// either point this spec at it or add a sibling test alongside this one.
// ---------------------------------------------------------------------

describe('Auth e2e: sign up (confirm the address first) -> login -> GET /users/:id (real Postgres, no mocked PrismaService)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    // Same global pipe main.ts applies in the real bootstrap — see
    // src/main.ts. Not overriding PrismaService, any guard, or any
    // provider anywhere in this TestingModule: this is the real DI graph.
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();
  });

  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await app.close();
    await disconnectTestPrismaClient();
  });

  function uniqueEmail(): string {
    return `e2e-auth-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
  }

  const adult = (email: string, over: Record<string, unknown> = {}) => ({
    email,
    password: 'a-real-password-123',
    displayName: 'E2E Test Player',
    // 25+ years old: avoids the guardian-consent branch so this spec stays on the plain sign-up round trip.
    dateOfBirth: '2000-01-01',
    ...over,
  });

  it('asking to sign up creates no account and no session; the link creates it, already verified; then the person signs in', async () => {
    const email = uniqueEmail();
    const prisma = getTestPrismaClient();

    const asked = await requestSignup(app, adult(email));
    // W2-A: 202, one message, no user, no tokens.
    expect(asked.status).toBe(202);
    expect(asked.body).toEqual({ message: expect.any(String) });
    expect(asked.token).toEqual(expect.any(String));
    expect(await prisma.user.findUnique({ where: { email: email.toLowerCase() } })).toBeNull();
    const pending = await prisma.pendingSignup.findUnique({ where: { email: email.toLowerCase() } });
    expect(pending).not.toBeNull();
    // Only the hash of the link token is stored, and the password only as an argon2id hash.
    expect(pending!.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(pending)).not.toContain(asked.token as string);
    expect(JSON.stringify(pending)).not.toContain('a-real-password-123');
    expect((pending!.payload as { passwordHash: string }).passwordHash.startsWith('$argon2id$')).toBe(true);

    // No account yet, so no sign-in.
    await request(app.getHttpServer()).post('/auth/login').send({ email, password: 'a-real-password-123' }).expect(401);

    // The link creates the account, verified, and answers with no tokens.
    const verified = await request(app.getHttpServer()).post('/auth/verify-email').send({ token: asked.token }).expect(200);
    expect(verified.body).toEqual({ verified: true, nextStep: 'sign_in', clubUnavailable: false });
    const user = await prisma.user.findUniqueOrThrow({ where: { email: email.toLowerCase() } });
    expect(user.verificationStatus).toBe('verified');
    expect(user.passwordHash.startsWith('$argon2id$')).toBe(true);
    expect(await prisma.pendingSignup.findUnique({ where: { email: email.toLowerCase() } })).toBeNull();

    // The same link a second time is the same 400 as any invalid token.
    await request(app.getHttpServer()).post('/auth/verify-email').send({ token: asked.token }).expect(400);

    const loginResponse = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password: 'a-real-password-123' })
      .expect(200);
    expect(loginResponse.body.user.id).toBe(user.id);
    expect(loginResponse.body.user.isMinor).toBe(false);
    expect(loginResponse.body.user).not.toHaveProperty('passwordHash');
    const accessToken = loginResponse.body.accessToken as string;

    const profileResponse = await request(app.getHttpServer())
      .get(`/users/${user.id}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(profileResponse.body.id).toBe(user.id);
    expect(profileResponse.body.email).toBe(email.toLowerCase());
    expect(profileResponse.body).not.toHaveProperty('passwordHash');

    await request(app.getHttpServer()).get(`/users/${user.id}`).expect(401);
  });

  it('asking to sign up with an address that already has an account answers exactly like a new address and creates nothing', async () => {
    const known = uniqueEmail();
    await registerVerified(app, adult(known));
    const prisma = getTestPrismaClient();
    const usersBefore = await prisma.user.count();

    const again = await request(app.getHttpServer()).post('/auth/register').send({ countryCode: 'GB', ...adult(known) });
    const fresh = await request(app.getHttpServer()).post('/auth/register').send({ countryCode: 'GB', ...adult(uniqueEmail()) });

    expect(again.status).toBe(202);
    expect(again.status).toBe(fresh.status);
    expect(again.body).toEqual(fresh.body);
    await settle();
    expect(await prisma.user.count()).toBe(usersBefore);
    expect(await prisma.pendingSignup.findUnique({ where: { email: known.toLowerCase() } })).toBeNull();
  });

  it('an under-18 sign-up: no guardian row and no guardian email until the child confirms their own address', async () => {
    const email = uniqueEmail();
    const guardianEmail = `guardian-${uniqueEmail()}`;
    const prisma = getTestPrismaClient();
    const consentEmails = jest.spyOn(RegistrationEmailService.prototype, 'sendGuardianConsentEmail');
    try {
      const asked = await requestSignup(
        app,
        adult(email, { dateOfBirth: '2012-06-15', guardian: { name: 'Pat Guardian', email: guardianEmail, relationship: 'Parent' } }),
      );
      expect(asked.status).toBe(202);
      await settle();
      expect(await prisma.guardian.count()).toBe(0);
      expect(consentEmails).not.toHaveBeenCalled();

      await request(app.getHttpServer()).post('/auth/verify-email').send({ token: asked.token }).expect(200);

      const user = await prisma.user.findUniqueOrThrow({ where: { email: email.toLowerCase() } });
      expect(user.isMinor).toBe(true);
      expect(user.verificationStatus).toBe('verified');
      const guardian = await prisma.guardian.findUniqueOrThrow({ where: { minorUserId: user.id } });
      expect(guardian.consentStatus).toBe('pending');
      expect(guardian.consentTokenHash).toMatch(/^[0-9a-f]{64}$/);
      await waitFor(() => consentEmails.mock.calls.length, (n) => n === 1);
      expect(consentEmails.mock.calls[0][0]).toBe(guardianEmail);
    } finally {
      consentEmails.mockRestore();
    }
  });

  it('an unknown link is a 400 and creates nothing', async () => {
    await request(app.getHttpServer()).post('/auth/verify-email').send({ token: 'not-a-real-token' }).expect(400);
    expect(await getTestPrismaClient().user.count()).toBe(0);
  });

  it('an adult who asked to be deleted cancels the wait by signing in with the right password (a wrong one is still the generic 401)', async () => {
    const email = uniqueEmail();
    const password = 'the-real-password-123';
    const registered = await registerVerified(app, adult(email, { password, displayName: 'Cancel By Sign In' }));
    const prisma = getTestPrismaClient();

    await request(app.getHttpServer())
      .post('/auth/delete-account')
      .set('Authorization', `Bearer ${registered.accessToken}`)
      .send({ password })
      .expect(200);
    const waiting = await prisma.user.findUniqueOrThrow({ where: { email: email.toLowerCase() } });
    expect(waiting.accountStatus).toBe('pending_deletion');
    expect(waiting.pendingDeletionAt).toBeInstanceOf(Date);

    // The wrong password gets the same generic 401 as ever and changes nothing.
    const wrong = await request(app.getHttpServer()).post('/auth/login').send({ email, password: 'totally-the-wrong-password' }).expect(401);
    expect(wrong.body.message).toBe('Invalid credentials');
    const stillWaiting = await prisma.user.findUniqueOrThrow({ where: { id: waiting.id } });
    expect(stillWaiting.accountStatus).toBe('pending_deletion');
    expect(stillWaiting.pendingDeletionAt!.getTime()).toBe(waiting.pendingDeletionAt!.getTime());

    // The right password cancels the wait and signs the person in.
    const signedIn = await request(app.getHttpServer()).post('/auth/login').send({ email, password }).expect(200);
    expect(signedIn.body.user.id).toBe(waiting.id);
    const cancelled = await prisma.user.findUniqueOrThrow({ where: { id: waiting.id } });
    expect(cancelled.accountStatus).toBe('active');
    expect(cancelled.pendingDeletionAt).toBeNull();

    // The new session works straight away, and the old one stays revoked.
    await request(app.getHttpServer()).get(`/users/${waiting.id}`).set('Authorization', `Bearer ${signedIn.body.accessToken as string}`).expect(200);
    await request(app.getHttpServer()).post('/auth/refresh').send({ refreshToken: registered.refreshToken }).expect(401);
  });

  it('rejects login with a wrong password against a real stored hash, with a generic 401', async () => {
    const email = uniqueEmail();
    await registerVerified(app, adult(email, { password: 'the-real-password-123', displayName: 'Wrong Password Test' }));

    const response = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password: 'totally-the-wrong-password' })
      .expect(401);

    // Generic message, per auth.service.ts's non-negotiable: never reveal whether the email or the password was wrong.
    expect(response.body.message).toBe('Invalid credentials');
  });
});
