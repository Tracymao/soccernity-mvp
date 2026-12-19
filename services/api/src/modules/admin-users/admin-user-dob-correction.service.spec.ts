import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { buildTestDobEncryption } from '../../crypto/test-dob-encryption';
import { ADMIN_ACTION_LOG_ACTIONS, ADMIN_ACTION_LOG_TARGET_TYPES } from '../admin-action-log/admin-action-log.constants';
import { calculateAge } from '../auth/registration/age.util';
import { hashGuardianToken } from '../auth/guardian-consent/consent-token.constants';
import { AdminUserDobCorrectionService } from './admin-user-dob-correction.service';

// B-103 (Decision Log #390, #395 B4, #398, #403 item 15): the audited support
// DOB correction. The rules under test:
//   - the corrected date goes through the registration validation;
//   - isMinor / isUnder16 and the card-verification policy are re-derived;
//   - an age-tier change cancels (-> adult) or restarts (-> minor) the guardian
//     request; a restart resets the decline counter; the incorrect-details flag
//     is always cleared;
//   - the audit row (written in the SAME transaction) holds admin, target,
//     reason, old tier, new tier -- never a DOB value;
//   - a correction that moves the account across an age line is NOT applied by the first admin: a vetted admin asks,
//     a different vetted admin (default superadmin) approves, and only then does anything change.
//
// `call` below does that two-step flow for a crossing correction (ask as admin-1, approve as admin-2) and returns the
// applied result, so the apply rules in the sections below are exercised through the approval path. The tests of the
// approval itself are in the last describe blocks.

const dobEncryption = buildTestDobEncryption();

// W1-C: the row holds only the hash of the emailed token.
const OLD_HASH = hashGuardianToken('old-token');

// A birth date that makes someone exactly `age` years old today, away from the
// birthday edge (first day of the previous month).
function dobForAge(age: number): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear() - age, now.getUTCMonth() - 1, 1));
}
function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

interface UserRow {
  id: string;
  email: string;
  displayName: string;
  dateOfBirth: string | null;
  isMinor: boolean;
  isUnder16: boolean;
  accountStatus: string;
  derivedCountry: string | null;
}
interface GuardianRow {
  id: string;
  minorUserId: string;
  name: string;
  email: string;
  relationship: string;
  consentStatus: string;
  consentTokenHash: string;
  consentTokenExpiresAt: Date;
  consentTimestamp: Date | null;
  consentAutoResentAt: Date | null;
  consentDeclineSource: string | null;
  declineCount: number;
  incorrectDetailsReportedAt: Date | null;
  withdrawalTokenHash: string | null;
  withdrawalTokenExpiresAt: Date | null;
  cardVerificationRequired: boolean;
  cardVerifiedAt: Date | null;
  cardRefundedAt: Date | null;
  stripePaymentIntentId: string | null;
  consentScreenVersion: string | null;
  consentDeviceType: string | null;
  consentVerificationMethod: string | null;
  consentVerificationAt: Date | null;
}

// Prisma writes Prisma.DbNull as a database NULL, which reads back as null.
function nullJson(data: { guardianDetails?: unknown }): { guardianDetails?: null } {
  return data.guardianDetails === Prisma.DbNull ? { guardianDetails: null } : {};
}

interface AdminRow {
  role: string;
  childSafetyVetted: boolean;
}
interface RequestRow {
  id: string;
  userId: string;
  requestedByAdminId: string;
  newDateOfBirth: string;
  reason: string;
  guardianDetails: unknown;
  ageTierBefore: string;
  ageTierAfter: string;
  status: string;
  expiresAt: Date;
  decidedByAdminId: string | null;
  decidedAt: Date | null;
  createdAt: Date;
}

function build(opts: {
  age: number;
  user?: Partial<UserRow>;
  guardian?: Partial<GuardianRow> | null;
  admins?: Record<string, AdminRow>;
  recipient?: { to: string; displayName: string } | null;
}) {
  const admins: Record<string, AdminRow> = {
    'admin-1': { role: 'moderator', childSafetyVetted: true },
    'admin-2': { role: 'superadmin', childSafetyVetted: true },
    ...opts.admins,
  };
  const requests: RequestRow[] = [];
  const oldDob = dobForAge(opts.age);
  const user: UserRow = {
    id: 'user-1',
    email: 'minor@example.com',
    displayName: 'Minor Person',
    dateOfBirth: dobEncryption.encrypt(oldDob),
    isMinor: opts.age < 18,
    isUnder16: opts.age < 16,
    accountStatus: 'active',
    derivedCountry: 'GB',
    ...opts.user,
  };
  const guardian: GuardianRow | null =
    opts.guardian === null
      ? null
      : {
          id: 'guardian-1',
          minorUserId: 'user-1',
          name: 'Pat Guardian',
          email: 'guardian@example.com',
          relationship: 'Parent',
          consentStatus: 'pending',
          consentTokenHash: OLD_HASH,
          consentTokenExpiresAt: new Date(Date.now() + 24 * 3600 * 1000),
          consentTimestamp: null,
          consentAutoResentAt: null,
          consentDeclineSource: null,
          declineCount: 0,
          incorrectDetailsReportedAt: null,
          withdrawalTokenHash: null,
          withdrawalTokenExpiresAt: null,
          cardVerificationRequired: false,
          cardVerifiedAt: null,
          cardRefundedAt: null,
          stripePaymentIntentId: null,
          consentScreenVersion: null,
          consentDeviceType: null,
          consentVerificationMethod: null,
          consentVerificationAt: null,
          ...opts.guardian,
        };
  let guardianRow = guardian;
  const auditRows: Array<{ data: Record<string, unknown> }> = [];

  const tx = {
    user: {
      findUnique: jest.fn(async () => ({ ...user, guardian: guardianRow ? { ...guardianRow } : null })),
      updateMany: jest.fn(async ({ where, data }: { where: { dateOfBirth: string }; data: Partial<UserRow> }) => {
        if (where.dateOfBirth !== user.dateOfBirth) return { count: 0 };
        Object.assign(user, data);
        return { count: 1 };
      }),
    },
    guardian: {
      update: jest.fn(async ({ data }: { data: Partial<GuardianRow> }) => {
        Object.assign(guardianRow as GuardianRow, data);
        return { ...(guardianRow as GuardianRow) };
      }),
      create: jest.fn(async ({ data }: { data: Partial<GuardianRow> }) => {
        guardianRow = {
          id: 'guardian-new',
          consentStatus: 'pending',
          consentDeclineSource: null,
          declineCount: 0,
          incorrectDetailsReportedAt: null,
          ...data,
        } as GuardianRow;
        return { ...guardianRow };
      }),
    },
    adminActionLog: {
      create: jest.fn(async (arg: { data: Record<string, unknown> }) => {
        auditRows.push(arg);
        return arg.data;
      }),
    },
    adminUser: {
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => admins[where.id] ?? null),
    },
    $executeRaw: jest.fn(async () => 1),
    dobCorrectionRequest: {
      updateMany: jest.fn(
        async ({ where, data }: { where: Record<string, unknown>; data: Partial<RequestRow> }) => {
          const hits = requests.filter((r) => {
            if (where.id && r.id !== where.id) return false;
            if (where.userId && r.userId !== where.userId) return false;
            if (where.status && r.status !== where.status) return false;
            const exp = where.expiresAt as { gt?: Date; lte?: Date } | undefined;
            if (exp?.gt && !(r.expiresAt.getTime() > exp.gt.getTime())) return false;
            if (exp?.lte && !(r.expiresAt.getTime() <= exp.lte.getTime())) return false;
            return true;
          });
          for (const r of hits) Object.assign(r, data, nullJson(data));
          return { count: hits.length };
        },
      ),
      findFirst: jest.fn(async ({ where }: { where: { userId: string; status: string } }) => {
        const r = requests.find((x) => x.userId === where.userId && x.status === where.status);
        return r ? { id: r.id } : null;
      }),
      create: jest.fn(async ({ data }: { data: Partial<RequestRow> }) => {
        const row = {
          id: `req-${requests.length + 1}`,
          status: 'pending',
          decidedByAdminId: null,
          decidedAt: null,
          createdAt: new Date(),
          ...data,
          ...nullJson(data),
        } as RequestRow;
        requests.push(row);
        return { id: row.id };
      }),
    },
  };
  const prisma = {
    $transaction: jest.fn(async (cb: (t: typeof tx) => unknown) => cb(tx)),
    adminUser: tx.adminUser,
    dobCorrectionRequest: {
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => requests.find((r) => r.id === where.id) ?? null),
      updateMany: tx.dobCorrectionRequest.updateMany,
      findMany: jest.fn(async () => []),
    },
  };
  const emailService = { sendGuardianConsentEmail: jest.fn().mockResolvedValue(undefined) };
  const guardianNotices = {
    prepare: jest.fn(async () => (opts.recipient === undefined ? { to: 'guardian@example.com', displayName: 'Minor Person' } : opts.recipient)),
    notifyInBackground: jest.fn(),
  };
  const config = { get: () => undefined } as never;

  const service = new AdminUserDobCorrectionService(
    prisma as never,
    dobEncryption,
    config,
    emailService as never,
    guardianNotices as never,
  );
  const storedDob = () => (user.dateOfBirth ? dobEncryption.decrypt(user.dateOfBirth) : null);
  return {
    service,
    user,
    tx,
    prisma,
    emailService,
    guardianNotices,
    requests,
    admins,
    auditRows,
    getGuardian: () => guardianRow,
    storedDob,
    oldDob,
  };
}

const REASON = 'Birth certificate seen by support';
const ask = (h: ReturnType<typeof build>, newAge: number, extra: Record<string, unknown> = {}, adminId = 'admin-1') =>
  h.service.correctDateOfBirth('user-1', adminId, {
    dateOfBirth: isoDay(dobForAge(newAge)),
    reason: REASON,
    ...extra,
  } as never);

// A correction as the admin experiences it: one that stays on one side of every line is applied at once; one that
// crosses a line is asked for by admin-1 and approved by admin-2, and the APPLIED result is returned.
const call = async (h: ReturnType<typeof build>, newAge: number, extra: Record<string, unknown> = {}) => {
  const first = await ask(h, newAge, extra);
  if (first.status === 'applied') return first;
  return h.service.approveRequest(first.requestId, 'admin-2');
};

describe('validation and refusals', () => {
  it('refuses a correction below the age-5 signup floor (Decision Log #19, QA D-02) before any read, accepts exactly 5', async () => {
    const h = build({ age: 10 });
    await expect(call(h, 4)).rejects.toMatchObject({ response: { code: 'below_minimum_age' } });
    expect(h.prisma.$transaction).not.toHaveBeenCalled();
    await expect(call(h, 5)).resolves.toBeDefined();
  });

  it('rejects an implausible or future date with the registration message, before any read', async () => {
    const h = build({ age: 10 });
    const future = new Date(Date.now() + 86400000 * 30).toISOString().slice(0, 10);
    await expect(
      h.service.correctDateOfBirth('user-1', 'admin-1', { dateOfBirth: future, reason: REASON } as never),
    ).rejects.toThrow('dateOfBirth must be a real, non-future date');
    await expect(
      h.service.correctDateOfBirth('user-1', 'admin-1', { dateOfBirth: '1800-01-01', reason: REASON } as never),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(h.prisma.$transaction).not.toHaveBeenCalled();
  });

  it('requires a real reason', async () => {
    const h = build({ age: 10 });
    await expect(
      h.service.correctDateOfBirth('user-1', 'admin-1', {
        dateOfBirth: isoDay(dobForAge(11)),
        reason: '          ',
      } as never),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(h.prisma.$transaction).not.toHaveBeenCalled();
  });

  // B-129 (Decision Log #406 item 4): the audit row never holds a date of birth,
  // so the SERVER refuses a reason that is date-shaped, before any database work.
  describe('a reason containing a date is refused (B-129)', () => {
    it.each([
      ['Birth certificate shows 2012-03-04'],
      ['Seen passport, born 4 March 2012'],
      ['User typed 04/03/2012 by mistake'],
      ['Corrected from March 2013 to the right month'],
    ])('%j -> 400 reason_contains_date, nothing read or written', async (reason) => {
      const h = build({ age: 10 });
      const err = await h.service
        .correctDateOfBirth('user-1', 'admin-1', { dateOfBirth: isoDay(dobForAge(11)), reason } as never)
        .catch((e: unknown) => e);
      expect(err).toBeInstanceOf(BadRequestException);
      expect((err as BadRequestException).getResponse()).toEqual(
        expect.objectContaining({ code: 'reason_contains_date' }),
      );
      expect(h.prisma.$transaction).not.toHaveBeenCalled();
      expect(h.auditRows).toHaveLength(0);
    });

    it('an ordinary reason still passes the check', async () => {
      const h = build({ age: 10 });
      await expect(call(h, 11)).resolves.toBeDefined();
    });
  });

  it('404s for an unknown user', async () => {
    const h = build({ age: 10 });
    h.tx.user.findUnique.mockResolvedValueOnce(null as never);
    await expect(call(h, 11)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('409s for an anonymized account', async () => {
    const h = build({ age: 10, user: { dateOfBirth: null, accountStatus: 'deleted' }, guardian: null });
    await expect(call(h, 11)).rejects.toBeInstanceOf(ConflictException);
  });

  it('400s when the date is already the one on file', async () => {
    const h = build({ age: 10 });
    await expect(call(h, 10)).rejects.toThrow('already the date of birth on file');
  });

  it('409s if the stored value changed since it was read (optimistic lock) and writes no audit row', async () => {
    const h = build({ age: 10 });
    h.tx.user.updateMany.mockResolvedValueOnce({ count: 0 } as never);
    await expect(call(h, 11)).rejects.toBeInstanceOf(ConflictException);
    expect(h.auditRows).toHaveLength(0);
  });
});

describe('same age tier', () => {
  it('updates the DOB and flags, clears the incorrect-details flag, leaves the request and counter alone', async () => {
    const h = build({
      age: 9,
      guardian: { declineCount: 2, consentStatus: 'declined', consentDeclineSource: 'guardian_explicit', incorrectDetailsReportedAt: new Date() },
    });

    const result = await call(h, 11); // both under_13

    expect(result).toEqual({
      status: 'applied',
      userId: 'user-1',
      ageTierBefore: 'under_13',
      ageTierAfter: 'under_13',
      guardianRequest: 'unchanged',
      declineCounterReset: false,
      incorrectDetailsFlagCleared: true,
      childDetailsRestricted: false,
    });
    expect(h.requests).toHaveLength(0); // no request, no second approver: the current rule
    expect(calculateAge(h.storedDob() as Date)).toBe(11);
    const g = h.getGuardian() as GuardianRow;
    expect(g.incorrectDetailsReportedAt).toBeNull();
    expect(g.declineCount).toBe(2); // not a restart: counter untouched
    expect(g.consentTokenHash).toBe(OLD_HASH);
    expect(h.emailService.sendGuardianConsentEmail).not.toHaveBeenCalled();
  });
});

describe('tier change to a minor tier: the in-flight request is cancelled and restarted', () => {
  it('restarts a pending request: fresh token, expiry, counter reset, flag cleared, email sent', async () => {
    const h = build({
      age: 17,
      guardian: { declineCount: 2, incorrectDetailsReportedAt: new Date(), consentAutoResentAt: new Date() },
    });

    const result = await call(h, 12); // under_18 -> under_13

    expect(result.guardianRequest).toBe('restarted');
    expect(result.declineCounterReset).toBe(true);
    expect(result.incorrectDetailsFlagCleared).toBe(true);
    const g = h.getGuardian() as GuardianRow;
    expect(g.consentStatus).toBe('pending');
    expect(g.consentTokenHash).not.toBe(OLD_HASH);
    expect(g.declineCount).toBe(0);
    expect(g.incorrectDetailsReportedAt).toBeNull();
    expect(g.consentAutoResentAt).toBeNull();
    expect(g.consentTokenExpiresAt.getTime()).toBeGreaterThan(Date.now());
    expect(h.emailService.sendGuardianConsentEmail).toHaveBeenCalledWith(
      'guardian@example.com',
      expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
      'Minor Person',
    );
    expect(hashGuardianToken(h.emailService.sendGuardianConsentEmail.mock.calls[0][1])).toBe(g.consentTokenHash);
  });

  it('restarts a reopenable decline (counter 2): pending again, decline cause cleared, counter reset', async () => {
    const h = build({
      age: 17,
      guardian: { consentStatus: 'declined', consentDeclineSource: 'guardian_explicit', declineCount: 2 },
    });
    const result = await call(h, 14);
    expect(result.guardianRequest).toBe('restarted');
    const g = h.getGuardian() as GuardianRow;
    expect(g.consentStatus).toBe('pending');
    expect(g.consentDeclineSource).toBeNull();
    expect(g.declineCount).toBe(0);
  });

  it('reports no counter reset when the counter was already zero', async () => {
    const h = build({ age: 17 });
    const result = await call(h, 14);
    expect(result.guardianRequest).toBe('restarted');
    expect(result.declineCounterReset).toBe(false);
  });

  it('re-runs the card-verification policy: under 13 with an unresolved/US country now needs the card step', async () => {
    const h = build({ age: 15, user: { derivedCountry: 'US' } });
    await call(h, 9);
    expect((h.getGuardian() as GuardianRow).cardVerificationRequired).toBe(true);
  });

  it('and drops it when the corrected age no longer needs it', async () => {
    const h = build({ age: 9, user: { derivedCountry: 'US' }, guardian: { cardVerificationRequired: true } });
    await call(h, 15);
    expect((h.getGuardian() as GuardianRow).cardVerificationRequired).toBe(false);
  });

  it('re-derives isMinor and isUnder16 immediately', async () => {
    const h = build({ age: 17 });
    await call(h, 12);
    expect(h.user.isMinor).toBe(true);
    expect(h.user.isUnder16).toBe(true);
  });

  it('can replace the guardian details in the same step', async () => {
    const h = build({ age: 17 });
    await call(h, 12, { guardian: { name: 'New G', email: 'New-G@Example.com', relationship: 'Legal Guardian' } });
    const g = h.getGuardian() as GuardianRow;
    expect(g.email).toBe('new-g@example.com');
    expect(h.emailService.sendGuardianConsentEmail).toHaveBeenCalledWith(
      'new-g@example.com',
      expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
      'Minor Person',
    );
    expect(hashGuardianToken(h.emailService.sendGuardianConsentEmail.mock.calls[0][1])).toBe(g.consentTokenHash);
  });

  it('refuses to restart while an unrefunded card charge is settling, and writes nothing', async () => {
    const h = build({ age: 15, guardian: { cardVerifiedAt: new Date(), cardRefundedAt: null } });
    await expect(call(h, 9)).rejects.toBeInstanceOf(ConflictException);
    expect(h.tx.user.updateMany).not.toHaveBeenCalled();
    expect(h.auditRows).toHaveLength(0);
  });
});

describe('confirmed consent', () => {
  const confirmed = { consentStatus: 'confirmed', consentTimestamp: new Date(), consentTokenHash: OLD_HASH };

  it('is KEPT on a minor-to-minor correction that needs nothing new', async () => {
    const h = build({ age: 17, guardian: confirmed }); // GB
    const result = await call(h, 14);
    expect(result.guardianRequest).toBe('kept_confirmed');
    const g = h.getGuardian() as GuardianRow;
    expect(g.consentStatus).toBe('confirmed');
    expect(g.consentTokenHash).toBe(OLD_HASH);
    expect(h.emailService.sendGuardianConsentEmail).not.toHaveBeenCalled();
  });

  it('is restarted when the corrected age newly needs the card step the guardian never did', async () => {
    const h = build({ age: 15, user: { derivedCountry: 'US' }, guardian: confirmed });
    const result = await call(h, 9);
    expect(result.guardianRequest).toBe('restarted');
    const g = h.getGuardian() as GuardianRow;
    expect(g.consentStatus).toBe('pending');
    expect(g.consentTimestamp).toBeNull();
    expect(g.cardVerificationRequired).toBe(true);
  });

  it('is restarted when an ADULT account is corrected to a minor (consent was about other age facts)', async () => {
    const h = build({ age: 20, guardian: confirmed });
    const result = await call(h, 15);
    expect(result.guardianRequest).toBe('restarted');
    expect((h.getGuardian() as GuardianRow).consentStatus).toBe('pending');
  });
});

describe('tier change to adult', () => {
  it('cancels an open request: the old link is dead, the row and history are kept, no email', async () => {
    const h = build({ age: 15, guardian: { declineCount: 1, incorrectDetailsReportedAt: new Date() } });
    const result = await call(h, 20);
    expect(result.guardianRequest).toBe('cancelled');
    expect(h.user.isMinor).toBe(false);
    expect(h.user.isUnder16).toBe(false);
    const g = h.getGuardian() as GuardianRow;
    expect(g.consentTokenHash).not.toBe(OLD_HASH);
    expect(g.consentTokenExpiresAt.getTime()).toBeLessThanOrEqual(Date.now());
    expect(g.incorrectDetailsReportedAt).toBeNull();
    expect(g.declineCount).toBe(1); // history kept; only a restart resets it
    expect(h.emailService.sendGuardianConsentEmail).not.toHaveBeenCalled();
  });

  it('leaves a confirmed record untouched', async () => {
    const h = build({ age: 15, guardian: { consentStatus: 'confirmed', consentTokenHash: OLD_HASH } });
    const result = await call(h, 20);
    expect(result.guardianRequest).toBe('unchanged');
    expect((h.getGuardian() as GuardianRow).consentTokenHash).toBe(OLD_HASH);
  });
});

describe('an adult account corrected to a minor (#390)', () => {
  it('requires guardian details when none are on file', async () => {
    const h = build({ age: 20, guardian: null });
    await expect(call(h, 15)).rejects.toThrow(/no guardian is on file/);
    expect(h.tx.user.updateMany).not.toHaveBeenCalled();
  });

  it('creates a Guardian row and sends the consent request', async () => {
    const h = build({ age: 20, guardian: null });
    const result = await call(h, 15, {
      guardian: { name: 'Pat', email: 'pat@example.com', relationship: 'Parent' },
    });
    expect(result.guardianRequest).toBe('created');
    const g = h.getGuardian() as GuardianRow;
    expect(g.email).toBe('pat@example.com');
    expect(g.consentStatus).toBe('pending');
    expect(h.user.isMinor).toBe(true);
    expect(h.emailService.sendGuardianConsentEmail).toHaveBeenCalledWith(
      'pat@example.com',
      expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
      'Minor Person',
    );
    expect(hashGuardianToken(h.emailService.sendGuardianConsentEmail.mock.calls[0][1])).toBe(g.consentTokenHash);
  });

  // CH-H41: the guardian DTO is shared with registration, so the admin path stores `Other: <text>` too.
  it('stores a typed "Other" relationship as `Other: <text>`', async () => {
    const h = build({ age: 20, guardian: null });
    await call(h, 15, {
      guardian: { name: 'Pat', email: 'pat@example.com', relationship: 'Other', relationshipOther: 'aunt' },
    });
    expect((h.getGuardian() as GuardianRow).relationship).toBe('Other: aunt');
  });

  it("refuses the user's own email as the guardian", async () => {
    const h = build({ age: 20, guardian: null });
    await expect(
      call(h, 15, { guardian: { name: 'Me', email: 'Minor@example.com', relationship: 'Parent' } }),
    ).rejects.toThrow(/own email/);
  });
});

describe('an account on the deletion path', () => {
  it('has its DOB corrected but its guardian request left alone', async () => {
    const h = build({
      age: 15,
      user: { accountStatus: 'pending_deletion' },
      guardian: { consentStatus: 'declined', consentDeclineSource: 'expiry_timeout' },
    });
    const result = await call(h, 9);
    expect(result.guardianRequest).toBe('skipped_pending_deletion');
    expect((h.getGuardian() as GuardianRow).consentStatus).toBe('declined');
    expect(h.emailService.sendGuardianConsentEmail).not.toHaveBeenCalled();
  });
});

describe('the audit entry', () => {
  it('is written in the SAME transaction, with admin, target, reason, old and new tier, and no DOB', async () => {
    const h = build({ age: 17, guardian: { declineCount: 1 } });
    const newAge = 12;
    const oldIso = isoDay(h.oldDob);
    const newIso = isoDay(dobForAge(newAge));

    await call(h, newAge);

    // The request (admin-1) and the correction (the approver, admin-2) each write one row, in their own transaction.
    const corrections = h.auditRows.filter((r) => r.data.action === ADMIN_ACTION_LOG_ACTIONS.USER_DOB_CORRECTED);
    expect(corrections).toHaveLength(1);
    const { data } = corrections[0];
    expect(data).toEqual(
      expect.objectContaining({
        adminId: 'admin-2',
        action: ADMIN_ACTION_LOG_ACTIONS.USER_DOB_CORRECTED,
        targetType: ADMIN_ACTION_LOG_TARGET_TYPES.USER,
        targetId: 'user-1',
      }),
    );
    const notes = data.notes as string;
    expect(notes).toContain('under_18 -> under_13');
    expect(notes).toContain(REASON);
    expect(notes).toContain('decline_counter_reset=true');
    expect(notes).toContain('requested_by=admin-1');
    expect(notes).toContain('approved_by=admin-2');
    // Never a DOB value: not the old date, the new date, or either year-month, in any row.
    for (const row of h.auditRows) {
      for (const forbidden of [oldIso, newIso, oldIso.slice(0, 7), newIso.slice(0, 7)]) {
        expect(row.data.notes as string).not.toContain(forbidden);
      }
    }
  });

  it('is written even when nothing about the guardian changes', async () => {
    const h = build({ age: 9 });
    await call(h, 10);
    expect(h.auditRows).toHaveLength(1);
    expect((h.auditRows[0].data.notes as string)).toContain('under_13 -> under_13');
  });

  it('the response does not echo either date of birth', async () => {
    const h = build({ age: 17 });
    const result = await call(h, 12);
    expect(JSON.stringify(result)).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });
});

describe('email', () => {
  it('a failing consent email does not undo the correction', async () => {
    const h = build({ age: 17 });
    h.emailService.sendGuardianConsentEmail.mockRejectedValueOnce(new Error('postmark down'));
    await expect(call(h, 12)).resolves.toEqual(expect.objectContaining({ guardianRequest: 'restarted' }));
    expect(h.user.isMinor).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// A correction that crosses an age line (13, 16 or 18) needs a vetted admin AND a second approver.
// ---------------------------------------------------------------------------------------------------------------
const VETTING = { response: { code: 'child_safety_vetting_required' } };
const UNVETTED = { 'admin-1': { role: 'moderator', childSafetyVetted: false } };

describe('a correction across an age line', () => {
  // [age now, age after, which line]
  it.each([
    [12, 14, '13'],
    [14, 12, '13 (down)'],
    [15, 17, '16'],
    [17, 15, '16 (down)'],
    [16, 19, '18 (a child becomes an adult)'],
    [20, 15, '18 (an adult becomes a child)'],
  ])('age %i to %i (%s): a vetted admin only ASKS; nothing about the account changes', async (from, to) => {
    const h = build({ age: from, guardian: from >= 18 ? null : undefined });
    const extra = from >= 18 ? { guardian: { name: 'Pat', email: 'pat@example.com', relationship: 'Parent' } } : {};

    const out = await ask(h, to, extra);

    expect(out).toEqual(
      expect.objectContaining({ status: 'approval_required', requestId: 'req-1', userId: 'user-1', approverRole: 'superadmin' }),
    );
    // No change to the account, the guardian or the consent flow, and nobody is told.
    expect(h.tx.user.updateMany).not.toHaveBeenCalled();
    expect(h.tx.guardian.update).not.toHaveBeenCalled();
    expect(h.tx.guardian.create).not.toHaveBeenCalled();
    expect(h.emailService.sendGuardianConsentEmail).not.toHaveBeenCalled();
    expect(h.guardianNotices.notifyInBackground).not.toHaveBeenCalled();
    expect(calculateAge(h.storedDob() as Date)).toBe(from);
    // One request is stored, with the date ENCRYPTED, and one audit row that carries no date.
    expect(h.requests).toHaveLength(1);
    const stored = h.requests[0];
    expect(stored.status).toBe('pending');
    expect(stored.newDateOfBirth).not.toContain(isoDay(dobForAge(to)));
    expect(dobEncryption.decrypt(stored.newDateOfBirth).getTime()).toBe(dobForAge(to).getTime());
    expect(h.auditRows).toHaveLength(1);
    expect(h.auditRows[0].data).toEqual(
      expect.objectContaining({ adminId: 'admin-1', action: ADMIN_ACTION_LOG_ACTIONS.USER_DOB_CORRECTION_REQUESTED }),
    );
    expect(JSON.stringify(h.auditRows[0].data)).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    // Neither the date asked for nor the one on file is echoed.
    expect(JSON.stringify(out)).not.toContain(isoDay(dobForAge(to)));
    expect(JSON.stringify(out)).not.toContain(isoDay(h.oldDob));
  });

  it.each([
    [12, 14],
    [15, 17],
    [16, 19],
    [20, 15],
  ])('age %i to %i by an admin who is NOT vetted: the coded 403, nothing stored', async (from, to) => {
    const h = build({ age: from, admins: UNVETTED, guardian: from >= 18 ? null : undefined });
    const extra = from >= 18 ? { guardian: { name: 'Pat', email: 'pat@example.com', relationship: 'Parent' } } : {};
    await expect(ask(h, to, extra)).rejects.toMatchObject(VETTING);
    await expect(ask(h, to, extra)).rejects.toBeInstanceOf(ForbiddenException);
    expect(h.requests).toHaveLength(0);
    expect(h.auditRows).toHaveLength(0);
    expect(h.tx.user.updateMany).not.toHaveBeenCalled();
  });

  it('an unvetted SUPERADMIN is refused the same way (vetting is not a role)', async () => {
    const h = build({ age: 12, admins: { 'admin-1': { role: 'superadmin', childSafetyVetted: false } } });
    await expect(ask(h, 14)).rejects.toMatchObject(VETTING);
  });

  it('a second request for the same account while one waits is a 409', async () => {
    const h = build({ age: 12 });
    await ask(h, 14);
    await expect(ask(h, 15)).rejects.toMatchObject({ response: { code: 'dob_correction_request_pending' } });
    expect(h.requests).toHaveLength(1);
  });

  it('an earlier request that ran out of time is closed (its encrypted date cleared) and a new one is accepted', async () => {
    const h = build({ age: 12 });
    await ask(h, 14);
    h.requests[0].expiresAt = new Date(Date.now() - 1000);
    await expect(ask(h, 15)).resolves.toEqual(expect.objectContaining({ status: 'approval_required' }));
    expect(h.requests[0]).toEqual(expect.objectContaining({ status: 'expired', newDateOfBirth: '' }));
  });

  it('tells the asker at once that an adult-to-child correction needs guardian details (nothing stored)', async () => {
    const h = build({ age: 20, guardian: null });
    await expect(ask(h, 15)).rejects.toThrow(/no guardian is on file/);
    expect(h.requests).toHaveLength(0);
  });
});

describe('a correction that stays on one side of every line keeps its current rule', () => {
  it.each([
    [9, 11, 'under 13'],
    [13, 15, 'under 16'],
    [16, 17, 'under 18'],
    [20, 30, 'adult'],
  ])('age %i to %i (%s): applied at once by a vetted admin, no second approver', async (from, to) => {
    const h = build({ age: from });
    const out = await ask(h, to);
    expect(out).toEqual(expect.objectContaining({ status: 'applied', childDetailsRestricted: false }));
    expect(h.requests).toHaveLength(0);
    expect(h.guardianNotices.notifyInBackground).not.toHaveBeenCalled(); // the notice is for a line crossed only
  });

  it('a vetted moderator applies a same-side correction on a minor at once', async () => {
    const h = build({ age: 9, admins: { 'admin-1': { role: 'moderator', childSafetyVetted: true } } });
    const out = await ask(h, 11);
    expect(out).toEqual(
      expect.objectContaining({ status: 'applied', ageTierBefore: 'under_13', ageTierAfter: 'under_13', childDetailsRestricted: false }),
    );
    expect(calculateAge(h.storedDob() as Date)).toBe(11);
    expect(h.auditRows).toHaveLength(1);
  });

  it('an unvetted moderator still corrects an ADULT account on the same side, applied at once', async () => {
    const h = build({ age: 20, admins: { 'admin-1': { role: 'moderator', childSafetyVetted: false } } });
    const out = await ask(h, 30);
    expect(out).toEqual(expect.objectContaining({ status: 'applied', ageTierBefore: 'adult', ageTierAfter: 'adult' }));
    expect(calculateAge(h.storedDob() as Date)).toBe(30);
  });

  it('an admin who is NOT vetted, same tier, minor: the coded 403, nothing changed, no audit row, no email', async () => {
    const h = build({ age: 9, admins: UNVETTED, guardian: { incorrectDetailsReportedAt: new Date() } });
    const before = h.storedDob();
    await expect(ask(h, 11)).rejects.toMatchObject(VETTING);
    await expect(ask(h, 11)).rejects.toBeInstanceOf(ForbiddenException);
    expect(h.storedDob()).toEqual(before);
    expect(h.tx.user.updateMany).not.toHaveBeenCalled();
    expect(h.requests).toHaveLength(0);
    expect(h.auditRows).toHaveLength(0);
    expect(h.emailService.sendGuardianConsentEmail).not.toHaveBeenCalled();
    expect(h.guardianNotices.notifyInBackground).not.toHaveBeenCalled();
  });

  it('an unvetted SUPERADMIN is refused the same way on a minor, same tier (vetting is not a role)', async () => {
    const h = build({ age: 9, admins: { 'admin-1': { role: 'superadmin', childSafetyVetted: false } } });
    await expect(ask(h, 11)).rejects.toMatchObject(VETTING);
    expect(h.tx.user.updateMany).not.toHaveBeenCalled();
    expect(h.auditRows).toHaveLength(0);
  });
});

describe('approving a correction', () => {
  it('a different, vetted superadmin applies it, in one transaction, and the guardian is told', async () => {
    const h = build({ age: 17, guardian: { consentStatus: 'confirmed', consentTokenHash: OLD_HASH } });
    const asked = await ask(h, 12);
    if (asked.status !== 'approval_required') throw new Error('expected a request');

    const result = await h.service.approveRequest(asked.requestId, 'admin-2');

    expect(result).toEqual(expect.objectContaining({ status: 'applied', ageTierBefore: 'under_18', ageTierAfter: 'under_13' }));
    expect(calculateAge(h.storedDob() as Date)).toBe(12);
    expect(h.requests[0]).toEqual(
      expect.objectContaining({ status: 'applied', decidedByAdminId: 'admin-2', newDateOfBirth: '', guardianDetails: null }),
    );
    // The guardian is told through the existing notice, with the recipient read BEFORE the account changed.
    expect(h.guardianNotices.notifyInBackground).toHaveBeenCalledWith('user-1', 'date_of_birth_corrected', {
      to: 'guardian@example.com',
      displayName: 'Minor Person',
    });
    expect(h.guardianNotices.prepare.mock.invocationCallOrder[0]).toBeLessThan(
      h.tx.user.updateMany.mock.invocationCallOrder[0],
    );
  });

  it('a child who becomes an adult: the guardian is still told (the recipient was read while the account was a minor)', async () => {
    const h = build({ age: 15, guardian: { consentStatus: 'confirmed', consentTokenHash: OLD_HASH } });
    const asked = await ask(h, 20);
    if (asked.status !== 'approval_required') throw new Error('expected a request');
    await h.service.approveRequest(asked.requestId, 'admin-2');
    expect(h.user.isMinor).toBe(false);
    expect(h.guardianNotices.notifyInBackground).toHaveBeenCalledTimes(1);
  });

  it('no guardian notice goes out when there is no recipient (an adult account made a child has none yet)', async () => {
    const h = build({ age: 20, guardian: null, recipient: null });
    const asked = await ask(h, 15, { guardian: { name: 'Pat', email: 'pat@example.com', relationship: 'Parent' } });
    if (asked.status !== 'approval_required') throw new Error('expected a request');
    await h.service.approveRequest(asked.requestId, 'admin-2');
    expect(h.guardianNotices.notifyInBackground).not.toHaveBeenCalled();
    expect((h.getGuardian() as GuardianRow).email).toBe('pat@example.com'); // the guardian details from the request were used
    expect(h.emailService.sendGuardianConsentEmail).toHaveBeenCalledTimes(1);
  });

  it('the admin who asked cannot approve their own request (coded 403), even as a vetted superadmin', async () => {
    const h = build({ age: 12, admins: { 'admin-1': { role: 'superadmin', childSafetyVetted: true } } });
    const asked = await ask(h, 14);
    if (asked.status !== 'approval_required') throw new Error('expected a request');
    await expect(h.service.approveRequest(asked.requestId, 'admin-1')).rejects.toMatchObject({
      response: { code: 'dob_correction_second_approver_required' },
    });
    expect(calculateAge(h.storedDob() as Date)).toBe(12);
    expect(h.requests[0].status).toBe('pending');
  });

  it('an approver who is not child-safety vetted gets the shared coded 403 (a superadmin included)', async () => {
    const h = build({ age: 12, admins: { 'admin-2': { role: 'superadmin', childSafetyVetted: false } } });
    const asked = await ask(h, 14);
    if (asked.status !== 'approval_required') throw new Error('expected a request');
    await expect(h.service.approveRequest(asked.requestId, 'admin-2')).rejects.toMatchObject(VETTING);
    // The same answer for a request that does not exist: the admin check comes first.
    await expect(h.service.approveRequest('no-such-request', 'admin-2')).rejects.toMatchObject(VETTING);
    expect(h.requests[0].status).toBe('pending');
  });

  it('a vetted admin whose role does not pass the approver gate (a moderator) gets a coded 403', async () => {
    const h = build({ age: 12, admins: { 'admin-3': { role: 'moderator', childSafetyVetted: true } } });
    const asked = await ask(h, 14);
    if (asked.status !== 'approval_required') throw new Error('expected a request');
    await expect(h.service.approveRequest(asked.requestId, 'admin-3')).rejects.toMatchObject({
      response: { code: 'dob_correction_approver_required' },
    });
  });

  it('the `admin` role passes a gate that names superadmin (the project-wide rule)', async () => {
    const h = build({ age: 12, admins: { 'admin-3': { role: 'admin', childSafetyVetted: true } } });
    const asked = await ask(h, 14);
    if (asked.status !== 'approval_required') throw new Error('expected a request');
    await expect(h.service.approveRequest(asked.requestId, 'admin-3')).resolves.toEqual(
      expect.objectContaining({ status: 'applied' }),
    );
  });

  it('404 for an unknown request, 409 for one already closed (a second approval applies nothing)', async () => {
    const h = build({ age: 12 });
    await expect(h.service.approveRequest('no-such-request', 'admin-2')).rejects.toBeInstanceOf(NotFoundException);
    const asked = await ask(h, 14);
    if (asked.status !== 'approval_required') throw new Error('expected a request');
    await h.service.approveRequest(asked.requestId, 'admin-2');
    await expect(h.service.approveRequest(asked.requestId, 'admin-2')).rejects.toMatchObject({
      response: { code: 'dob_correction_request_closed' },
    });
    expect(h.tx.user.updateMany).toHaveBeenCalledTimes(1);
    expect(h.guardianNotices.notifyInBackground).toHaveBeenCalledTimes(1);
  });

  it('a request past its time is expired (and its date cleared), never applied', async () => {
    const h = build({ age: 12 });
    const asked = await ask(h, 14);
    if (asked.status !== 'approval_required') throw new Error('expected a request');
    h.requests[0].expiresAt = new Date(Date.now() - 1000);
    await expect(h.service.approveRequest(asked.requestId, 'admin-2')).rejects.toMatchObject({
      response: { code: 'dob_correction_request_expired' },
    });
    expect(h.requests[0]).toEqual(expect.objectContaining({ status: 'expired', newDateOfBirth: '' }));
    expect(calculateAge(h.storedDob() as Date)).toBe(12);
  });
});

describe('declining a correction', () => {
  it('the admin who asked may withdraw it, even if their own vetting has since been withdrawn; nothing is applied', async () => {
    const h = build({ age: 12 });
    const asked = await ask(h, 14);
    if (asked.status !== 'approval_required') throw new Error('expected a request');
    h.admins['admin-1'].childSafetyVetted = false;
    await expect(h.service.declineRequest(asked.requestId, 'admin-1')).resolves.toEqual({
      requestId: asked.requestId,
      status: 'declined',
    });
    expect(h.requests[0]).toEqual(expect.objectContaining({ status: 'declined', decidedByAdminId: 'admin-1', newDateOfBirth: '' }));
    expect(calculateAge(h.storedDob() as Date)).toBe(12);
    expect(h.guardianNotices.notifyInBackground).not.toHaveBeenCalled();
    const row = h.auditRows.find((r) => r.data.action === ADMIN_ACTION_LOG_ACTIONS.USER_DOB_CORRECTION_DECLINED);
    expect(row?.data.notes).toContain('withdrawn');
  });

  it('another admin must pass the approver checks: unvetted gets the shared coded 403, an approver may decline', async () => {
    const h = build({ age: 12, admins: { 'admin-3': { role: 'superadmin', childSafetyVetted: false } } });
    const asked = await ask(h, 14);
    if (asked.status !== 'approval_required') throw new Error('expected a request');
    await expect(h.service.declineRequest(asked.requestId, 'admin-3')).rejects.toMatchObject(VETTING);
    await expect(h.service.declineRequest('no-such-request', 'admin-3')).rejects.toMatchObject(VETTING);
    expect(h.requests[0].status).toBe('pending');
    await expect(h.service.declineRequest(asked.requestId, 'admin-2')).resolves.toEqual(
      expect.objectContaining({ status: 'declined' }),
    );
  });

  it('a closed request cannot be declined again (409), an unknown one is a 404', async () => {
    const h = build({ age: 12 });
    const asked = await ask(h, 14);
    if (asked.status !== 'approval_required') throw new Error('expected a request');
    await h.service.declineRequest(asked.requestId, 'admin-1');
    await expect(h.service.declineRequest(asked.requestId, 'admin-1')).rejects.toMatchObject({
      response: { code: 'dob_correction_request_closed' },
    });
    await expect(h.service.declineRequest('nope', 'admin-2')).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('listing the requests waiting for approval', () => {
  it('is for vetted admins only: anyone else gets the shared coded 403 and nothing is read', async () => {
    const h = build({ age: 12, admins: UNVETTED });
    await expect(h.service.listRequests({}, 'admin-1')).rejects.toMatchObject(VETTING);
    expect(h.prisma.dobCorrectionRequest.findMany).not.toHaveBeenCalled();
  });

  it('is paginated: default 20, never more than 50, one extra row read to know there is a next page', async () => {
    const h = build({ age: 12 });
    await h.service.listRequests({}, 'admin-2');
    expect(h.prisma.dobCorrectionRequest.findMany).toHaveBeenLastCalledWith(expect.objectContaining({ take: 21 }));
    await h.service.listRequests({ limit: 500 }, 'admin-2');
    expect(h.prisma.dobCorrectionRequest.findMany).toHaveBeenLastCalledWith(expect.objectContaining({ take: 51 }));
  });
});
