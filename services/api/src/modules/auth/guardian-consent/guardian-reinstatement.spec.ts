import { ValidationPipe } from '@nestjs/common';
import { AccountDeletionSweepService } from '../../account-deletion/account-deletion-sweep.service';
import { hashGuardianToken } from './consent-token.constants';
import { CONSENT_SCREEN_VERSION } from './consent-screen-version.constants';
import { RequestReinstatementDto } from './dto/request-reinstatement.dto';
import { GuardianConsentSummaryService } from './guardian-consent-summary.service';
import { GuardianConsentService } from './guardian-consent.service';
import { GuardianCardVerificationService } from './guardian-card-verification.service';
import { GuardianReinstatementController, REINSTATEMENT_REQUEST_MESSAGE } from './guardian-reinstatement.controller';
import { GuardianReinstatementService } from './guardian-reinstatement.service';

// CH-H34. One fake Guardian row and one fake User row, with `where` clauses actually evaluated, so the guarded
// writes are tested rather than assumed.

type Row = Record<string, any>;
const DAY = 24 * 60 * 60 * 1000;

function matches(row: Row, where: Row = {}): boolean {
  return Object.entries(where).every(([key, cond]) => {
    if (key === 'AND') return (cond as Row[]).every((w) => matches(row, w));
    if (key === 'minorUser') return true;
    const value = row[key];
    if (cond instanceof Date) return value instanceof Date && value.getTime() === cond.getTime();
    if (cond && typeof cond === 'object') {
      if ('not' in cond) return value !== cond.not;
      if ('gt' in cond) return value != null && value > cond.gt;
      if ('lte' in cond) return value != null && value <= cond.lte;
    }
    return value === cond;
  });
}

function build(overrides: { guardian?: Row; user?: Row; withheld?: boolean } = {}) {
  const guardian: Row = {
    id: 'g-1',
    minorUserId: 'm-1',
    name: 'Pat Example',
    email: 'guardian@example.com',
    relationship: 'parent',
    consentStatus: 'pending',
    consentTokenHash: hashGuardianToken('consent-token'),
    consentTokenExpiresAt: new Date(Date.now() + DAY),
    consentTimestamp: null,
    consentDeclineSource: null,
    consentDeclinedAt: null,
    declineCount: 2,
    withdrawalTokenHash: null,
    withdrawalTokenExpiresAt: null,
    incorrectDetailsReportedAt: null,
    cardVerificationRequired: false,
    cardVerifiedAt: null,
    cardRefundedAt: null,
    stripePaymentIntentId: null,
    refusalDeletionAt: null,
    reinstatementTokenHash: null,
    reinstatementTokenExpiresAt: null,
    reinstatedAt: null,
    ...overrides.guardian,
  };
  const user: Row = {
    id: 'm-1',
    email: 'minor@example.com',
    displayName: 'Sam Example',
    accountStatus: 'active',
    pendingDeletionAt: null,
    isMinor: true,
    dateOfBirth: new Date(Date.now() - 14 * 365 * DAY).toISOString(),
    createdAt: new Date(),
    ...overrides.user,
  };

  const apply = (row: Row, data: Row) => {
    for (const [k, v] of Object.entries(data)) {
      row[k] = v && typeof v === 'object' && 'increment' in v ? row[k] + v.increment : v;
    }
  };
  const model = (row: Row) => ({
    findUnique: jest.fn(async ({ where }: { where: Row }) => {
      if (!matches(row, where)) return null;
      return row === guardian ? { ...row, minorUser: { ...user } } : { ...row };
    }),
    update: jest.fn(async ({ data }: { data: Row }) => {
      apply(row, data);
      return { ...row };
    }),
    updateMany: jest.fn(async ({ where, data }: { where: Row; data: Row }) => {
      if (!matches(row, where)) return { count: 0 };
      apply(row, data);
      return { count: 1 };
    }),
  });
  const prisma: any = {
    guardian: model(guardian),
    user: model(user),
    guardianNoticeWithhold: { findUnique: jest.fn(async () => (overrides.withheld ? { id: 'w' } : null)) },
  };
  prisma.$transaction = jest.fn(async (fn: (tx: unknown) => unknown) => {
    const before = [{ ...guardian }, { ...user }];
    try {
      return await fn(prisma);
    } catch (err) {
      Object.assign(guardian, before[0]);
      Object.assign(user, before[1]);
      throw err;
    }
  });

  const email = {
    sendConsentDeclinedEmail: jest.fn(),
    sendConsentWithdrawnEmail: jest.fn(),
    sendConsentExpiredEmail: jest.fn(),
    sendGuardianReinstatementLinkEmail: jest.fn(),
    sendGuardianReinstatementConfirmedEmail: jest.fn(),
    sendAccountReinstatedByGuardianMinorEmail: jest.fn(),
  };
  const auth = {
    startPendingDeletion: jest.fn(async () => {
      const at = new Date();
      apply(user, { accountStatus: 'pending_deletion', pendingDeletionAt: at });
      return at;
    }),
    endSessions: jest.fn(async () => undefined),
  };
  const config = { get: () => undefined };
  const dob = { decrypt: (v: string) => new Date(v) };
  // W1-C: the email budget allows everything here; its limits are covered in guardian-link-budget.service.spec.ts.
  const linkBudget = { reserve: jest.fn(async () => true), release: jest.fn(async () => undefined) };
  const consent = new GuardianConsentService(
    prisma,
    config as any,
    email as any,
    auth as any,
    undefined,
    dob as any,
    linkBudget as any,
  );
  const reinstatement = new GuardianReinstatementService(prisma, config as any, email as any, dob as any, linkBudget as any);
  const summary = new GuardianConsentSummaryService(prisma, dob as any);

  const refuse = (reason: 'declined' | 'withdrawn' | 'expired' = 'declined') =>
    consent.refuseConsentAndScheduleDeletion({ guardianId: 'g-1', minorUserId: 'm-1', reason });
  const request = async () => {
    await reinstatement.requestLink('Minor@Example.com');
    // Only the hash is stored; the raw token exists in the email alone.
    return email.sendGuardianReinstatementLinkEmail.mock.calls.at(-1)?.[1] as string;
  };
  return { guardian, user, prisma, email, auth, linkBudget, consent, reinstatement, summary, refuse, request };
}

describe('guardian reinstatement (CH-H34)', () => {
  it.each(['declined', 'withdrawn', 'expired'] as const)('is allowed after a %s refusal', async (reason) => {
    const t = build();
    await t.refuse(reason);
    const token = await t.request();
    expect(t.email.sendGuardianReinstatementLinkEmail).toHaveBeenCalledWith(
      'guardian@example.com',
      token,
      'Sam Example',
    );
    await expect(t.reinstatement.checkLink(token)).resolves.toEqual({ state: 'ready' });
    await expect(t.summary.getSummary(token)).resolves.toMatchObject({ minorName: 'Sam Example' });

    const declinedAt = t.guardian.consentDeclinedAt;
    const count = t.guardian.declineCount;
    await t.consent.confirmConsent(token, 'mobile');

    expect(t.user).toMatchObject({ accountStatus: 'active', pendingDeletionAt: null });
    expect(t.guardian).toMatchObject({
      consentStatus: 'confirmed',
      consentScreenVersion: CONSENT_SCREEN_VERSION,
      consentDeviceType: 'mobile',
      consentVerificationMethod: 'email_link',
      consentDeclineSource: null,
      consentDeclinedAt: declinedAt,
      declineCount: count,
      reinstatementTokenHash: null,
    });
    expect(t.guardian.consentTimestamp).toBeInstanceOf(Date);
    expect(t.guardian.reinstatedAt).toBeInstanceOf(Date);
    expect(t.email.sendGuardianReinstatementConfirmedEmail).toHaveBeenCalled();
    expect(t.email.sendAccountReinstatedByGuardianMinorEmail).toHaveBeenCalledWith('minor@example.com', 'Sam Example');
  });

  // W1-C
  it('stores only the hash of the link; the raw token exists in the email alone', async () => {
    const t = build();
    await t.refuse();
    const token = await t.request();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(t.guardian.reinstatementTokenHash).toBe(hashGuardianToken(token));
    expect(JSON.stringify(t.guardian)).not.toContain(token);
  });

  it('does not replace, extend or re-send a LIVE link when asked again, and spends no email budget', async () => {
    const t = build();
    await t.refuse();
    const token = await t.request();
    const { reinstatementTokenHash, reinstatementTokenExpiresAt } = t.guardian;
    t.linkBudget.reserve.mockClear();

    await t.request();

    expect(t.email.sendGuardianReinstatementLinkEmail).toHaveBeenCalledTimes(1);
    expect(t.linkBudget.reserve).not.toHaveBeenCalled();
    expect(t.guardian.reinstatementTokenHash).toBe(reinstatementTokenHash);
    expect(t.guardian.reinstatementTokenExpiresAt).toBe(reinstatementTokenExpiresAt);
    await expect(t.reinstatement.checkLink(token)).resolves.toEqual({ state: 'ready' });
  });

  it('makes a new link once the last one has expired, and the old one stops working', async () => {
    const t = build();
    await t.refuse();
    const first = await t.request();
    t.guardian.reinstatementTokenExpiresAt = new Date(Date.now() - 1000);

    const second = await t.request();

    expect(t.email.sendGuardianReinstatementLinkEmail).toHaveBeenCalledTimes(2);
    expect(second).not.toBe(first);
    await expect(t.reinstatement.checkLink(first)).resolves.toEqual({ state: 'expired' });
    await expect(t.reinstatement.checkLink(second)).resolves.toEqual({ state: 'ready' });
  });

  it('sends nothing when the email budget says no', async () => {
    const t = build();
    await t.refuse();
    t.linkBudget.reserve.mockResolvedValue(false);
    await t.request();
    expect(t.email.sendGuardianReinstatementLinkEmail).not.toHaveBeenCalled();
    expect(t.guardian.reinstatementTokenHash).toBeNull();
  });

  it('tells the minor about reinstatement only when the refusal started the deletion', async () => {
    const t = build();
    await t.refuse('declined');
    expect(t.email.sendConsentDeclinedEmail).toHaveBeenCalledWith('minor@example.com', 'Sam Example', 30, true);
  });

  it('refuses an account whose deletion the minor requested before the refusal', async () => {
    const t = build({ user: { accountStatus: 'pending_deletion', pendingDeletionAt: new Date(Date.now() - DAY) } });
    await t.refuse();
    expect(t.guardian.refusalDeletionAt).toBeNull();
    await t.request();
    expect(t.email.sendGuardianReinstatementLinkEmail).not.toHaveBeenCalled();
  });

  it('refuses once a later self-requested deletion has restarted the clock', async () => {
    const t = build();
    await t.refuse();
    const token = await t.request();
    t.user.pendingDeletionAt = new Date(Date.now() + 1000);
    await expect(t.consent.confirmConsent(token)).rejects.toThrow('can no longer be reinstated');
    expect(t.user.accountStatus).toBe('pending_deletion');
  });

  it.each(['deactivated', 'suspended'])('never turns a previously %s account into an active one', async (status) => {
    const t = build({ user: { accountStatus: status } });
    await t.refuse();
    await t.request();
    expect(t.email.sendGuardianReinstatementLinkEmail).not.toHaveBeenCalled();
  });

  it('refuses after 30 days', async () => {
    const t = build();
    await t.refuse();
    const token = await t.request();
    const old = new Date(Date.now() - 31 * DAY);
    t.user.pendingDeletionAt = old;
    t.guardian.refusalDeletionAt = old;
    await expect(t.reinstatement.checkLink(token)).resolves.toEqual({ state: 'window_closed' });
    await expect(t.consent.confirmConsent(token)).rejects.toThrow('can no longer be reinstated');
    t.guardian.reinstatementTokenHash = null;
    await t.request();
    expect(t.email.sendGuardianReinstatementLinkEmail).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['the isMinor flag is off', { isMinor: false }],
    ['the date of birth says 18, before the flag has caught up', { dateOfBirth: '2000-01-01' }],
    ['there is no date of birth', { dateOfBirth: null }],
  ])('refuses when %s', async (_label, change) => {
    const t = build();
    await t.refuse();
    const token = await t.request();
    Object.assign(t.user, change);
    await expect(t.consent.confirmConsent(token)).rejects.toThrow('can no longer be reinstated');
    expect(t.user.accountStatus).toBe('pending_deletion');
  });

  it('refuses a guardian whose notices an admin has withheld', async () => {
    const t = build({ withheld: true });
    await t.refuse();
    await t.request();
    expect(t.email.sendGuardianReinstatementLinkEmail).not.toHaveBeenCalled();
  });

  it('runs the same checks as the first consent: incorrect details', async () => {
    const t = build();
    await t.refuse();
    const token = await t.request();
    await t.consent.reportIncorrectDetails(token);
    expect(t.guardian.incorrectDetailsReportedAt).toBeInstanceOf(Date);
    await expect(t.consent.confirmConsent(token)).rejects.toThrow();
    expect(t.user.accountStatus).toBe('pending_deletion');
  });

  it('asks for the card check again, as a new Stripe intent', async () => {
    const t = build({
      guardian: { cardVerificationRequired: true, cardVerifiedAt: new Date(), cardRefundedAt: new Date() },
    });
    await t.refuse('withdrawn');
    const token = await t.request();
    await expect(t.consent.confirmConsent(token)).rejects.toThrow('Card verification must be completed');

    const gateway = {
      createVerificationIntent: jest.fn(async (_input: { idempotencyKey: string }) => ({
        id: 'pi_new',
        clientSecret: 's',
      })),
      publishableKey: () => 'pk',
    };
    const card = new GuardianCardVerificationService(t.prisma, { get: () => undefined } as any, gateway as any);
    await expect(card.getRequirements(token)).resolves.toEqual({ cardRequired: true, cardVerified: false });
    await card.createIntent(token);
    expect(gateway.createVerificationIntent.mock.calls[0][0].idempotencyKey).toBe(
      `guardian-verification:g-1:reinstate:${hashGuardianToken(token)}`,
    );

    t.guardian.cardVerifiedAt = new Date();
    await t.consent.confirmConsent(token);
    expect(t.guardian.consentVerificationMethod).toBe('email_link_plus_card_charge');
  });

  it('waits for an unsettled card refund before issuing a link', async () => {
    const t = build({ guardian: { cardVerificationRequired: true, cardVerifiedAt: new Date() } });
    await t.refuse('withdrawn');
    await t.request();
    expect(t.email.sendGuardianReinstatementLinkEmail).not.toHaveBeenCalled();
  });

  it('touches no points on reinstatement, so the revoked ones stay revoked', async () => {
    const t = build();
    await t.refuse();
    const token = await t.request();
    // Every delegate the reinstatement may use is in the fake; any points write would be a new property access.
    const touched = new Set<string>();
    const spy = new Proxy(t.prisma, {
      get: (target, key: string) => {
        touched.add(key);
        return target[key];
      },
    });
    (t.consent as any).prisma = spy;
    await t.consent.confirmConsent(token);
    expect([...touched].sort()).toEqual(['$transaction', 'guardian', 'guardianNoticeWithhold', 'user']);
  });

  it('fails closed, changing nothing, when the deletion sweep got there first', async () => {
    const t = build();
    await t.refuse();
    const token = await t.request();
    t.prisma.$transaction.mockImplementationOnce(async (fn: (tx: unknown) => unknown) => {
      Object.assign(t.user, { accountStatus: 'deleted', pendingDeletionAt: null });
      return fn(t.prisma);
    });
    await expect(t.consent.confirmConsent(token)).rejects.toThrow('can no longer be reinstated');
    expect(t.user.accountStatus).toBe('deleted');
    expect(t.guardian.consentStatus).toBe('declined');
    expect(t.email.sendGuardianReinstatementConfirmedEmail).not.toHaveBeenCalled();
  });

  it('the sweep leaves alone an account that is no longer due', async () => {
    const t = build();
    await t.refuse();
    await t.consent.confirmConsent(await t.request());
    const sweep = new AccountDeletionSweepService(t.prisma);
    await expect(sweep.anonymizeUser('m-1', true, new Date(), new Date())).resolves.toBe(false);
    await expect(sweep.minimiseHeldUser('m-1', new Date())).resolves.toBe(false);
    expect(t.user).toMatchObject({ accountStatus: 'active', email: 'minor@example.com' });
  });

  it('does not fail when the minor cannot be mailed', async () => {
    const t = build();
    await t.refuse();
    const token = await t.request();
    t.email.sendAccountReinstatedByGuardianMinorEmail.mockRejectedValue(new Error('bounce'));
    await expect(t.consent.confirmConsent(token)).resolves.toBeUndefined();
    expect(t.user.accountStatus).toBe('active');
  });

  it('answers the same whether or not anything matched', async () => {
    const t = build();
    const controller = new GuardianReinstatementController(t.reinstatement);
    const unknown = await controller.request({ email: 'nobody@example.com' });
    const notRefused = await controller.request({ email: 'minor@example.com' });
    await t.refuse();
    const sent = await controller.request({ email: 'minor@example.com' });
    expect([unknown, notRefused, sent]).toEqual(Array(3).fill({ message: REINSTATEMENT_REQUEST_MESSAGE }));
    // W1-C: the work happens after the response is returned.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(t.email.sendGuardianReinstatementLinkEmail).toHaveBeenCalledTimes(1);
    await expect(
      new ValidationPipe({ whitelist: true }).transform(
        { email: 'not-an-email' },
        { type: 'body', metatype: RequestReinstatementDto },
      ),
    ).rejects.toThrow();
  });

  it('gives one live link at a time, single use, expiring no later than the deletion date', async () => {
    const t = build();
    await t.refuse();
    const first = await t.request();
    // W1-C: an anonymous request never replaces a live link, so the first one must have run out.
    t.guardian.reinstatementTokenExpiresAt = new Date(Date.now() - 1000);
    const second = await t.request();
    expect(second).not.toBe(first);
    await expect(t.consent.confirmConsent(first)).rejects.toThrow('Invalid or expired consent token');

    const ttl = t.guardian.reinstatementTokenExpiresAt.getTime() - Date.now();
    expect(ttl).toBeGreaterThan(71 * 60 * 60 * 1000);
    expect(ttl).toBeLessThanOrEqual(72 * 60 * 60 * 1000);

    await t.consent.confirmConsent(second);
    await expect(t.consent.confirmConsent(second)).rejects.toThrow('Invalid or expired consent token');

    const late = build();
    await late.refuse();
    late.user.pendingDeletionAt = late.guardian.refusalDeletionAt = new Date(Date.now() - 29 * DAY);
    await late.request();
    expect(late.guardian.reinstatementTokenExpiresAt.getTime()).toBe(
      late.user.pendingDeletionAt.getTime() + 30 * DAY,
    );
  });

  it('rejects an expired link', async () => {
    const t = build();
    await t.refuse();
    const token = await t.request();
    t.guardian.reinstatementTokenExpiresAt = new Date(Date.now() - 1000);
    await expect(t.reinstatement.checkLink(token)).resolves.toEqual({ state: 'expired' });
    await expect(t.consent.confirmConsent(token)).rejects.toThrow('Invalid or expired consent token');
    await expect(t.summary.getSummary(token)).rejects.toThrow('Invalid or expired consent token');
  });

  it('"I do not consent" on a reinstatement link only spends the link', async () => {
    const t = build();
    await t.refuse();
    const token = await t.request();
    const { pendingDeletionAt } = t.user;
    const { declineCount } = t.guardian;
    await t.consent.declineConsent(token);
    expect(t.guardian).toMatchObject({ reinstatementTokenHash: null, consentStatus: 'declined', declineCount });
    expect(t.user.pendingDeletionAt).toBe(pendingDeletionAt);
  });

  it('points a declined guardian at reinstatement only while it applies', async () => {
    const t = build();
    await t.refuse();
    await expect(t.consent.confirmConsent('consent-token')).rejects.toThrow('/guardian-consent/reinstate');
    t.user.isMinor = false;
    await expect(t.consent.confirmConsent('consent-token')).rejects.toThrow('contact support');
  });
});
