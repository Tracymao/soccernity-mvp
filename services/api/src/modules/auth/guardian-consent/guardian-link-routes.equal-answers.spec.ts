import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { AuthThrottlerGuard } from '../rate-limit/auth-throttler.guard';
import { GuardianCardVerificationService } from './guardian-card-verification.service';
import { GuardianConsentController } from './guardian-consent.controller';
import { GuardianConsentService } from './guardian-consent.service';
import { GuardianEmailChangeLimiter } from './guardian-email-change.limiter';
import { GuardianReinstatementController } from './guardian-reinstatement.controller';
import { GuardianReinstatementService } from './guardian-reinstatement.service';
import { GuardianWithdrawalThrottlerGuard } from './guardian-withdrawal-throttle';

// W1-C. The three anonymous guardian-link routes take only the minor's email. Whatever that email belongs to, the
// caller must see the same status and the same body; the work (lookups, writes, sends) happens after the answer.
// These tests use the REAL services over an in-memory database, so a difference in behaviour would show as a
// difference in the HTTP answer or as a send that should not have happened.

const DAY = 24 * 60 * 60 * 1000;
type Row = Record<string, any>;

const CASES = [
  { label: 'an unknown email', email: 'nobody@example.com' },
  { label: 'an adult', email: 'adult@example.com' },
  { label: 'a minor with a pending request', email: 'pending@example.com' },
  { label: 'a minor with a confirmed request', email: 'confirmed@example.com' },
  { label: 'a minor with a declined request', email: 'declined@example.com' },
] as const;

function world() {
  const users: Row[] = [
    { id: 'u-adult', email: 'adult@example.com', displayName: 'Adult', isMinor: false, accountStatus: 'active' },
    { id: 'u-pending', email: 'pending@example.com', displayName: 'Pending Kid', isMinor: true, accountStatus: 'active' },
    { id: 'u-confirmed', email: 'confirmed@example.com', displayName: 'Confirmed Kid', isMinor: true, accountStatus: 'active' },
    { id: 'u-declined', email: 'declined@example.com', displayName: 'Declined Kid', isMinor: true, accountStatus: 'active' },
  ];
  const guardians: Row[] = users.map((u) => ({
    id: `g-${u.id}`,
    minorUserId: u.id,
    email: `guardian-of-${u.id}@example.com`,
    consentStatus: u.id === 'u-confirmed' ? 'confirmed' : u.id === 'u-declined' ? 'declined' : 'pending',
    // Every row is in the state where a link COULD be (re)issued, so any difference in behaviour would send an email.
    consentTokenHash: 'h',
    consentTokenExpiresAt: new Date(Date.now() - DAY),
    withdrawalTokenHash: null,
    withdrawalTokenExpiresAt: null,
    reinstatementTokenHash: null,
    reinstatementTokenExpiresAt: null,
    declineCount: 1,
    consentDeclineSource: u.id === 'u-declined' ? 'guardian_explicit' : null,
    refusalDeletionAt: null,
    cardVerifiedAt: null,
    cardRefundedAt: null,
    consentAutoResentAt: null,
  }));
  const prisma: any = {
    user: {
      findUnique: jest.fn(async ({ where }: { where: Row }) => users.find((u) => u.email === where.email || u.id === where.id) ?? null),
    },
    guardian: {
      findUnique: jest.fn(async ({ where }: { where: Row }) => guardians.find((g) => g.minorUserId === where.minorUserId) ?? null),
      update: jest.fn(async ({ where, data }: { where: Row; data: Row }) => ({ ...guardians.find((g) => g.id === where.id), ...data })),
      updateMany: jest.fn(async () => ({ count: 1 })),
    },
    guardianNoticeWithhold: { findUnique: jest.fn(async () => null) },
  };
  const email = {
    sendGuardianConsentEmail: jest.fn(),
    sendGuardianWithdrawalRequestEmail: jest.fn(),
    sendGuardianReinstatementLinkEmail: jest.fn(),
  };
  const linkBudget = { reserve: jest.fn(async () => true), release: jest.fn(async () => undefined) };
  const config = { get: () => undefined };
  const consent = new GuardianConsentService(prisma, config as any, email as any, {} as any, undefined, undefined, linkBudget as any);
  const reinstatement = new GuardianReinstatementService(prisma, config as any, email as any, { decrypt: (v: string) => new Date(v) } as any, linkBudget as any);
  return { prisma, email, linkBudget, consent, reinstatement };
}

describe('anonymous guardian-link routes: equal answers (W1-C)', () => {
  let app: INestApplication;
  let w: ReturnType<typeof world>;

  beforeEach(async () => {
    w = world();
    const moduleRef = await Test.createTestingModule({
      controllers: [GuardianConsentController, GuardianReinstatementController],
      providers: [
        { provide: GuardianConsentService, useValue: w.consent },
        { provide: GuardianReinstatementService, useValue: w.reinstatement },
        { provide: GuardianCardVerificationService, useValue: {} },
        { provide: GuardianEmailChangeLimiter, useValue: {} },
      ],
    })
      .overrideGuard(AuthThrottlerGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(GuardianWithdrawalThrottlerGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });
  afterEach(async () => {
    await app.close();
    jest.clearAllMocks();
  });
  const settle = () => new Promise((resolve) => setTimeout(resolve, 30));

  const ROUTES = [
    { name: 'resend', path: '/auth/guardian-consent/resend' },
    { name: 'withdrawal request', path: '/auth/guardian-consent/withdraw/request' },
    { name: 'reinstatement request', path: '/auth/guardian-consent/reinstate/request' },
  ];

  describe.each(ROUTES)('POST $path ($name)', ({ path }) => {
    it('gives the same status, body and cache headers for an unknown email, an adult, and a minor with a pending, confirmed or declined request', async () => {
      const answers = [];
      for (const c of CASES) {
        const res = await request(app.getHttpServer()).post(path).send({ email: c.email });
        answers.push({
          label: c.label,
          status: res.status,
          body: res.body,
          cacheControl: res.headers['cache-control'],
          contentType: res.headers['content-type'],
        });
      }
      expect(answers[0].status).toBe(200);
      expect(answers[0].body).toEqual({ message: expect.any(String) });
      expect(answers[0].cacheControl).toContain('no-store');
      for (const a of answers) {
        expect({ ...a, label: '' }).toEqual({ ...answers[0], label: '' });
      }
      await settle();
    });

    it('answers before any lookup, write or send has happened (the work follows the response)', async () => {
      // Hold the very first database read open forever: if the route waited for the work, this would hang.
      w.prisma.user.findUnique.mockImplementation(() => new Promise(() => undefined));
      const res = await request(app.getHttpServer()).post(path).send({ email: 'pending@example.com' }).timeout(2000);
      expect(res.status).toBe(200);
      await settle();
      expect(w.email.sendGuardianConsentEmail).not.toHaveBeenCalled();
      expect(w.prisma.guardian.updateMany).not.toHaveBeenCalled();
    });

    it('does not turn a failure in the background work into an error answer or an unhandled rejection', async () => {
      const unhandled = jest.fn();
      process.on('unhandledRejection', unhandled);
      try {
        w.prisma.user.findUnique.mockRejectedValue(new Error('database is down'));
        const res = await request(app.getHttpServer()).post(path).send({ email: 'pending@example.com' });
        expect(res.status).toBe(200);
        await settle();
        expect(unhandled).not.toHaveBeenCalled();
      } finally {
        process.off('unhandledRejection', unhandled);
      }
    });
  });

  describe('what is actually sent behind the identical answers', () => {
    it('resend: only the minor whose pending request has EXPIRED gets an email', async () => {
      for (const c of CASES) await request(app.getHttpServer()).post('/auth/guardian-consent/resend').send({ email: c.email });
      await settle();
      expect(w.email.sendGuardianConsentEmail).toHaveBeenCalledTimes(1);
      expect(w.email.sendGuardianConsentEmail.mock.calls[0][0]).toBe('guardian-of-u-pending@example.com');
    });

    it('withdrawal request: only the minor with a confirmed request gets an email', async () => {
      for (const c of CASES) await request(app.getHttpServer()).post('/auth/guardian-consent/withdraw/request').send({ email: c.email });
      await settle();
      expect(w.email.sendGuardianWithdrawalRequestEmail).toHaveBeenCalledTimes(1);
      expect(w.email.sendGuardianWithdrawalRequestEmail.mock.calls[0][0]).toBe('guardian-of-u-confirmed@example.com');
    });

    it('is not a way to reopen a declined request: the declined minor is never emailed or changed by the anonymous resend', async () => {
      await request(app.getHttpServer()).post('/auth/guardian-consent/resend').send({ email: 'declined@example.com' });
      await settle();
      expect(w.email.sendGuardianConsentEmail).not.toHaveBeenCalled();
      expect(w.prisma.guardian.updateMany).not.toHaveBeenCalled();
      expect(w.prisma.guardian.update).not.toHaveBeenCalled();
    });

    it('over the email budget the answer is the same and nothing is sent', async () => {
      w.linkBudget.reserve.mockResolvedValue(false);
      const over = await request(app.getHttpServer()).post('/auth/guardian-consent/resend').send({ email: 'pending@example.com' });
      const unknown = await request(app.getHttpServer()).post('/auth/guardian-consent/resend').send({ email: 'nobody@example.com' });
      await settle();
      expect({ status: over.status, body: over.body }).toEqual({ status: unknown.status, body: unknown.body });
      expect(w.email.sendGuardianConsentEmail).not.toHaveBeenCalled();
    });
  });
});
