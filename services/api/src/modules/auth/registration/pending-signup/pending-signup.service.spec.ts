import { hashGuardianToken } from '../../guardian-consent/consent-token.constants';
import { PendingSignupService } from './pending-signup.service';
import { PendingSignupSweepService } from './pending-signup-sweep.service';
import { PENDING_SIGNUP_TTL_MS, PendingSignupPayload } from './pending-signup.types';

const payload: PendingSignupPayload = {
  displayName: 'A',
  phone: null,
  passwordHash: 'hash',
  dateOfBirthEncrypted: 'enc',
  declaredCountry: 'GB',
  derivedCountry: 'GB',
  countryDerivationMethod: 'geolite2_local',
  countryDerivedAt: '2026-12-17T00:00:00.000Z',
  clubId: null,
  guardian: null,
};

function build(opts: { existingUser?: boolean; allowed?: boolean; pending?: { expiresAt: Date } | null } = {}) {
  const prisma = {
    user: { findUnique: jest.fn().mockResolvedValue(opts.existingUser ? { id: 'u1' } : null) },
    pendingSignup: {
      upsert: jest.fn().mockResolvedValue({}),
      update: jest.fn().mockResolvedValue({}),
      findUnique: jest.fn().mockResolvedValue(opts.pending ? { id: 'p1', ...opts.pending } : null),
      deleteMany: jest.fn().mockResolvedValue({ count: 3 }),
    },
  };
  const limiter = { reserve: jest.fn().mockResolvedValue(opts.allowed ?? true) };
  const emails = {
    sendSignupConfirmationEmail: jest.fn().mockResolvedValue(undefined),
    sendSignupExistingAccountEmail: jest.fn().mockResolvedValue(undefined),
  };
  const service = new PendingSignupService(prisma as never, limiter as never, emails as never);
  return { service, prisma, limiter, emails };
}

describe('PendingSignupService.requestSignup', () => {
  it('an address with no account: stores a pending row keyed by the address and emails the confirmation link', async () => {
    const { service, prisma, emails, limiter } = build();
    const before = Date.now();
    await service.requestSignup('new@example.com', payload);

    expect(limiter.reserve).toHaveBeenCalledWith('new@example.com');
    const call = prisma.pendingSignup.upsert.mock.calls[0][0];
    expect(call.where).toEqual({ email: 'new@example.com' });
    expect(call.create.email).toBe('new@example.com');
    expect(call.create.payload).toEqual(payload);
    expect(call.create.expiresAt.getTime() - before).toBeGreaterThanOrEqual(PENDING_SIGNUP_TTL_MS - 1000);
    expect(call.create.expiresAt.getTime() - before).toBeLessThanOrEqual(PENDING_SIGNUP_TTL_MS + 1000);

    expect(emails.sendSignupExistingAccountEmail).not.toHaveBeenCalled();
    const [to, token] = emails.sendSignupConfirmationEmail.mock.calls[0];
    expect(to).toBe('new@example.com');
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    // Only the hash is stored, never the token.
    expect(call.create.tokenHash).toBe(hashGuardianToken(token));
    expect(JSON.stringify(call)).not.toContain(token);
    // A newer request replaces the older row (new token, old link dead).
    expect(call.update.tokenHash).toBe(call.create.tokenHash);
  });

  it('an address that already has an account: creates nothing and emails the owner a notice with no sign-up link', async () => {
    const { service, prisma, emails } = build({ existingUser: true });
    await service.requestSignup('known@example.com', payload);

    expect(prisma.pendingSignup.upsert).not.toHaveBeenCalled();
    expect(emails.sendSignupConfirmationEmail).not.toHaveBeenCalled();
    expect(emails.sendSignupExistingAccountEmail).toHaveBeenCalledWith('known@example.com');
  });

  it('over the limits: does nothing, for a new address and for an existing one alike', async () => {
    for (const existingUser of [false, true]) {
      const { service, prisma, emails } = build({ existingUser, allowed: false });
      await service.requestSignup('x@example.com', payload);
      expect(prisma.pendingSignup.upsert).not.toHaveBeenCalled();
      expect(emails.sendSignupConfirmationEmail).not.toHaveBeenCalled();
      expect(emails.sendSignupExistingAccountEmail).not.toHaveBeenCalled();
    }
  });

  it('asks the limiter the same question for an existing and a new address (the limit cannot tell them apart)', async () => {
    const a = build({ existingUser: true });
    const b = build({ existingUser: false });
    await a.service.requestSignup('x@example.com', payload);
    await b.service.requestSignup('x@example.com', payload);
    expect(a.limiter.reserve.mock.calls).toEqual(b.limiter.reserve.mock.calls);
  });
});

describe('PendingSignupService.resendFor', () => {
  const live = { expiresAt: new Date(Date.now() + 60 * 60 * 1000) };

  it('sends a fresh link for a live pending sign-up, replacing the old token and extending the expiry', async () => {
    const { service, prisma, emails } = build({ pending: live });
    await expect(service.resendFor('new@example.com')).resolves.toBe(true);
    const update = prisma.pendingSignup.update.mock.calls[0][0];
    expect(update.where).toEqual({ email: 'new@example.com' });
    const [, token] = emails.sendSignupConfirmationEmail.mock.calls[0];
    expect(update.data.tokenHash).toBe(hashGuardianToken(token));
    expect(update.data.expiresAt.getTime()).toBeGreaterThan(live.expiresAt.getTime());
  });

  it('over the limits: sends nothing, changes nothing, and still reports the sign-up as pending', async () => {
    const { service, prisma, emails } = build({ pending: live, allowed: false });
    await expect(service.resendFor('new@example.com')).resolves.toBe(true);
    expect(prisma.pendingSignup.update).not.toHaveBeenCalled();
    expect(emails.sendSignupConfirmationEmail).not.toHaveBeenCalled();
  });

  it('no pending sign-up, or an expired one: false, and nothing is sent or counted', async () => {
    for (const pending of [null, { expiresAt: new Date(Date.now() - 1000) }]) {
      const { service, limiter, emails } = build({ pending });
      await expect(service.resendFor('x@example.com')).resolves.toBe(false);
      expect(limiter.reserve).not.toHaveBeenCalled();
      expect(emails.sendSignupConfirmationEmail).not.toHaveBeenCalled();
    }
  });
});

describe('PendingSignupSweepService', () => {
  it('deletes every pending sign-up whose expiry has passed, at the given time', async () => {
    const { service, prisma } = build();
    const sweep = new PendingSignupSweepService(service);
    const now = new Date('2026-12-17T12:00:00.000Z');
    await expect(sweep.sweep(now)).resolves.toBe(3);
    expect(prisma.pendingSignup.deleteMany).toHaveBeenCalledWith({ where: { expiresAt: { lte: now } } });
  });

  it('is scheduled hourly', () => {
    const cron = Reflect.getMetadata('SCHEDULE_CRON_OPTIONS', PendingSignupSweepService.prototype.runHourlySweep);
    expect(cron?.cronTime).toBe('0 0-23/1 * * *');
  });
});
