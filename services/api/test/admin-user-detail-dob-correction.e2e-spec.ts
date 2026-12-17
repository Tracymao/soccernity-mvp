import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { AdminTokenService } from '../src/modules/admin/token/admin-token.service';
import { AgeReclassificationSweepService } from '../src/modules/age-reclassification/age-reclassification-sweep.service';
import { disconnectTestPrismaClient, getTestPrismaClient, resetDatabase } from './reset-database';
import { decryptDob, parseDobKey } from '../src/crypto/dob-crypto';
import { seedDob } from './dob-seed';
import { hashGuardianToken } from '../src/modules/auth/guardian-consent/consent-token.constants';

// B-109 (GET /admin/users/:id) and B-103 (POST /admin/users/:id/dob-correction),
// Decision Log #390, #395 B4, #398, #403 item 15, against real Postgres.
//
// What needs a real database rather than only the mocked specs:
//   - the DOB really is stored as ciphertext and the endpoint decrypts it
//     server-side; the audit row is a real AdminActionLog FK row;
//   - the correction runs in ONE transaction: a refused correction leaves the
//     user, the guardian and the audit log all untouched;
//   - the optimistic lock on the stored ciphertext;
//   - after a correction the age-reclassification sweep finds nothing to fix,
//     because the flags were re-derived in the same write.

const DAY = 24 * 60 * 60 * 1000;

function dobForAge(age: number): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear() - age, now.getUTCMonth() - 1, 1)).toISOString().slice(0, 10);
}

describe('Admin user detail + DOB correction e2e (real Postgres)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
  });
  beforeEach(async () => {
    await resetDatabase();
  });
  afterAll(async () => {
    await app.close();
    await disconnectTestPrismaClient();
  });

  const rand = () => Math.random().toString(36).slice(2);
  const server = () => app.getHttpServer();
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

  // Child-safety vetted by default: a minor's date of birth and a correction across an age line are for vetted staff.
  // Pass `vetted = false` for the admin who must be refused.
  async function createAdmin(label: string, role: string, vetted = true) {
    const prisma = getTestPrismaClient();
    const admin = await prisma.adminUser.create({
      data: {
        email: `e2e-dob-admin-${label}-${Date.now()}-${rand()}@example.com`,
        passwordHash: 'unused',
        fullName: `E2E DOB Admin ${label}`,
        role,
        childSafetyVetted: vetted,
        ...(vetted ? { vettedAt: new Date() } : {}),
      },
    });
    const { accessToken } = await app.get(AdminTokenService).issueTokenPair(admin.id, admin.role);
    return { adminId: admin.id, token: accessToken.token };
  }

  async function createUser(
    label: string,
    age: number,
    opts: {
      guardian?: Record<string, unknown> | null;
      accountStatus?: string;
      derivedCountry?: string | null;
    } = {},
  ) {
    const prisma = getTestPrismaClient();
    const suffix = `${Date.now()}-${rand()}`;
    const user = await prisma.user.create({
      data: {
        email: `e2e-dob-user-${label}-${suffix}@example.com`,
        passwordHash: 'unused-hash-value',
        displayName: `E2E DOB ${label}`,
        dateOfBirth: seedDob(dobForAge(age)),
        isMinor: age < 18,
        isUnder16: age < 16,
        accountStatus: opts.accountStatus ?? 'active',
        // User_country_derivation_coherent_check: the three derivation columns
        // move together (resolved = method + code + time; unresolved = method +
        // time, no code).
        ...(() => {
          const code = opts.derivedCountry === undefined ? 'GB' : opts.derivedCountry;
          return {
            derivedCountry: code,
            countryDerivationMethod: code ? 'geolite2_local' : 'unresolved',
            countryDerivedAt: new Date(),
          };
        })(),
      },
    });
    let guardianId: string | null = null;
    const consentToken = `dob-${label}-${suffix}`;
    if (opts.guardian !== null && age < 18) {
      const g = await prisma.guardian.create({
        data: {
          minorUserId: user.id,
          name: 'Pat Guardian',
          email: `guardian-${suffix}@example.com`,
          relationship: 'Parent',
          consentTokenHash: hashGuardianToken(consentToken),
          consentTokenExpiresAt: new Date(Date.now() + 2 * DAY),
          ...(opts.guardian ?? {}),
        },
      });
      guardianId = g.id;
    }
    return { userId: user.id, email: user.email, guardianId, consentToken };
  }

  // A correction that crosses an age line is asked for (200 approval_required, nothing changed) and then approved by a
  // different vetted superadmin. Returns the answer to the approval, which is the applied result, and who approved.
  async function correctAcrossLine(userId: string, asker: { token: string }, body: Record<string, unknown>) {
    const ask = await request(server()).post(`/admin/users/${userId}/dob-correction`).set(auth(asker.token)).send(body).expect(200);
    expect(ask.body.status).toBe('approval_required');
    const approver = await createAdmin(`approver-${rand()}`, 'superadmin');
    const res = await request(server())
      .post(`/admin/users/dob-correction-requests/${ask.body.requestId}/approve`)
      .set(auth(approver.token))
      .expect(200);
    return { ask, res, approver };
  }

  const guardianOf = (userId: string) => getTestPrismaClient().guardian.findUnique({ where: { minorUserId: userId } });
  const auditFor = (userId: string, action: string) =>
    getTestPrismaClient().adminActionLog.findMany({ where: { targetId: userId, action }, orderBy: { createdAt: 'asc' } });

  // B-129 (Decision Log #406 item 4): User Detail WITHOUT the date of birth.
  describe('GET /admin/users/:id/summary (B-129)', () => {
    it('rejects an editor', async () => {
      const editor = await createAdmin('summary-editor', 'editor');
      const u = await createUser('summary-editor-blocked', 12);
      await request(server()).get(`/admin/users/${u.userId}/summary`).set(auth(editor.token)).expect(403);
    });

    it('an admin who is not vetted gets no guardian record for a minor, and the flag says why; an adult is unchanged', async () => {
      const unvetted = await createAdmin('summary-unvetted', 'moderator', false);
      const child = await createUser('summary-unvetted-child', 12);
      const adult = await createUser('summary-unvetted-adult', 30, { guardian: null });
      const c = await request(server()).get(`/admin/users/${child.userId}/summary`).set(auth(unvetted.token)).expect(200);
      expect(c.body.guardian).toBeNull();
      expect(c.body.childDetailsRestricted).toBe(true);
      const a = await request(server()).get(`/admin/users/${adult.userId}/summary`).set(auth(unvetted.token)).expect(200);
      expect(a.body.childDetailsRestricted).toBe(false);
    });

    it('404s for an unknown user', async () => {
      const moderator = await createAdmin('summary-404', 'moderator');
      await request(server())
        .get('/admin/users/00000000-0000-4000-8000-000000000000/summary')
        .set(auth(moderator.token))
        .expect(404);
    });

    it('returns the user with no DOB, no age tier and no stored ciphertext, and writes NO dob_viewed row', async () => {
      const moderator = await createAdmin('summary-mod', 'moderator');
      const u = await createUser('summary', 12);

      const res = await request(server()).get(`/admin/users/${u.userId}/summary`).set(auth(moderator.token)).expect(200);

      expect(res.body).toMatchObject({ id: u.userId, isMinor: true, isUnder16: true, accountStatus: 'active' });
      expect(res.body.guardian.consentStatus).toBe('pending');
      expect(res.body).not.toHaveProperty('dateOfBirth');
      expect(res.body).not.toHaveProperty('ageTier');
      // Neither the plaintext date nor the stored ciphertext is anywhere in the body.
      const raw = JSON.stringify(res.body);
      expect(raw).not.toContain(dobForAge(12));
      expect(raw).not.toContain(String(new Date().getUTCFullYear() - 12));
      expect(raw).not.toMatch(/"v1:/);
      // And no token / counter leaked through the guardian block.
      expect(raw).not.toMatch(/"(consentToken|withdrawalToken|consentTokenHash|withdrawalTokenHash|stripePaymentIntentId|declineCount)"/);

      expect(await getTestPrismaClient().adminActionLog.count({ where: { action: 'user.dob_viewed' } })).toBe(0);
    });

    it('the full read still returns the DOB and still audits it, after any number of summary reads', async () => {
      const moderator = await createAdmin('summary-then-full', 'moderator');
      const u = await createUser('summary-then-full', 12);
      await request(server()).get(`/admin/users/${u.userId}/summary`).set(auth(moderator.token)).expect(200);
      await request(server()).get(`/admin/users/${u.userId}/summary`).set(auth(moderator.token)).expect(200);
      expect(await auditFor(u.userId, 'user.dob_viewed')).toHaveLength(0);

      const full = await request(server()).get(`/admin/users/${u.userId}`).set(auth(moderator.token)).expect(200);
      expect(full.body.dateOfBirth).toBe(dobForAge(12));
      expect(await auditFor(u.userId, 'user.dob_viewed')).toHaveLength(1);
    });
  });

  describe('a date in the correction reason is refused (B-129)', () => {
    it.each([['Passport shows 2012-03-04'], ['Born 4 March 2012 per the certificate'], ['Entered 04/03/2012 by mistake']])(
      '%j -> 400 reason_contains_date; the DOB, the guardian and the audit log are untouched',
      async (reason) => {
        const moderator = await createAdmin('reason-date', 'moderator');
        const u = await createUser('reason-date', 12);
        const before = await getTestPrismaClient().user.findUniqueOrThrow({ where: { id: u.userId } });

        const res = await request(server())
          .post(`/admin/users/${u.userId}/dob-correction`)
          .set(auth(moderator.token))
          .send({ dateOfBirth: dobForAge(15), reason })
          .expect(400);

        expect(res.body).toMatchObject({ code: 'reason_contains_date' });
        const after = await getTestPrismaClient().user.findUniqueOrThrow({ where: { id: u.userId } });
        expect(after.dateOfBirth).toBe(before.dateOfBirth);
        expect(after.isUnder16).toBe(before.isUnder16);
        expect(await auditFor(u.userId, 'user.dob_corrected')).toHaveLength(0);
      },
    );

    it('the same correction with an ordinary reason succeeds and its audit row carries that reason', async () => {
      const moderator = await createAdmin('reason-ok', 'moderator');
      const u = await createUser('reason-ok', 12);
      await correctAcrossLine(u.userId, moderator, {
        dateOfBirth: dobForAge(15),
        reason: 'Parent supplied a birth certificate showing a different year',
      });
      const rows = await auditFor(u.userId, 'user.dob_corrected');
      expect(rows).toHaveLength(1);
      expect(rows[0].notes).toContain('Parent supplied a birth certificate showing a different year');
      expect(JSON.stringify(rows[0])).not.toContain(dobForAge(15));
    });
  });

  describe('GET /admin/users/:id (B-109)', () => {
    it('rejects an editor and writes no audit row', async () => {
      const editor = await createAdmin('editor', 'editor');
      const u = await createUser('editor-blocked', 12);
      await request(server()).get(`/admin/users/${u.userId}`).set(auth(editor.token)).expect(403);
      expect(await auditFor(u.userId, 'user.dob_viewed')).toHaveLength(0);
    });

    it('an admin who is not vetted gets no date of birth, age band or guardian for a minor, and no dob_viewed row is written', async () => {
      const unvetted = await createAdmin('full-unvetted', 'moderator', false);
      const u = await createUser('full-unvetted', 12);
      const res = await request(server()).get(`/admin/users/${u.userId}`).set(auth(unvetted.token)).expect(200);
      expect(res.body).toMatchObject({ dateOfBirth: null, ageTier: null, guardian: null, childDetailsRestricted: true });
      expect(await auditFor(u.userId, 'user.dob_viewed')).toHaveLength(0);
    });

    it('returns the DECRYPTED DOB to a moderator and writes one audit row per response', async () => {
      const moderator = await createAdmin('mod', 'moderator');
      const u = await createUser('view', 12);

      const first = await request(server()).get(`/admin/users/${u.userId}`).set(auth(moderator.token)).expect(200);
      expect(first.body.dateOfBirth).toBe(dobForAge(12));
      expect(first.body.ageTier).toBe('under_13');
      expect(first.body.guardian.consentStatus).toBe('pending');

      let rows = await auditFor(u.userId, 'user.dob_viewed');
      expect(rows).toHaveLength(1);
      expect(rows[0].adminId).toBe(moderator.adminId);
      expect(rows[0].targetType).toBe('user');
      expect(rows[0].notes).toBeNull();

      // A repeat read by the same admin writes ANOTHER row.
      await request(server()).get(`/admin/users/${u.userId}`).set(auth(moderator.token)).expect(200);
      rows = await auditFor(u.userId, 'user.dob_viewed');
      expect(rows).toHaveLength(2);
    });

    it('the stored value is ciphertext, and the response carries no secrets, tokens or counter', async () => {
      const superadmin = await createAdmin('super', 'superadmin');
      const u = await createUser('secrets', 12, { guardian: { declineCount: 2, withdrawalTokenHash: hashGuardianToken('w-secret-token') } });

      const stored = await getTestPrismaClient().user.findUnique({ where: { id: u.userId } });
      expect(stored?.dateOfBirth).toMatch(/^v1:/);
      expect(decryptDob(stored!.dateOfBirth!, parseDobKey(process.env.DOB_ENCRYPTION_KEY)).toISOString().slice(0, 10)).toBe(
        dobForAge(12),
      );

      const res = await request(server()).get(`/admin/users/${u.userId}`).set(auth(superadmin.token)).expect(200);
      const text = JSON.stringify(res.body);
      expect(text).not.toContain(stored!.dateOfBirth as string);
      expect(text).not.toContain('w-secret-token');
      expect(text).not.toMatch(/passwordHash|declineCount|stripePaymentIntentId|"consentToken"|"withdrawalToken"|"consentTokenHash"|"withdrawalTokenHash"/);
      expect(text).not.toContain((await guardianOf(u.userId))!.consentTokenHash);
    });

    it('404s for an unknown id and writes no audit row', async () => {
      const moderator = await createAdmin('mod404', 'moderator');
      await request(server())
        .get('/admin/users/00000000-0000-4000-8000-000000000000')
        .set(auth(moderator.token))
        .expect(404);
      expect(await getTestPrismaClient().adminActionLog.count({ where: { action: 'user.dob_viewed' } })).toBe(0);
    });

    it('does not shadow the literal GET routes', async () => {
      const moderator = await createAdmin('mod-lit', 'moderator');
      await request(server()).get('/admin/users/incorrect-details-reports').set(auth(moderator.token)).expect(200);
      await request(server()).get('/admin/users/held-investigations').set(auth(moderator.token)).expect(200);
    });
  });

  describe('POST /admin/users/:id/dob-correction (B-103)', () => {
    const REASON = 'Birth certificate verified by support';

    it('rejects an editor and changes nothing', async () => {
      const editor = await createAdmin('editor-c', 'editor');
      const u = await createUser('c-editor', 12);
      await request(server())
        .post(`/admin/users/${u.userId}/dob-correction`)
        .set(auth(editor.token))
        .send({ dateOfBirth: dobForAge(15), reason: REASON })
        .expect(403);
      expect(await auditFor(u.userId, 'user.dob_corrected')).toHaveLength(0);
    });

    it('under 13 -> under 16: DOB and flags move at once, the request restarts, the counter resets, audit has no DOB', async () => {
      const moderator = await createAdmin('mod-c1', 'moderator');
      const u = await createUser('c1', 12, {
        guardian: { declineCount: 2, consentStatus: 'declined', consentDeclineSource: 'guardian_explicit', incorrectDetailsReportedAt: new Date() },
      });
      const oldToken = u.consentToken;

      const { res, approver } = await correctAcrossLine(u.userId, moderator, { dateOfBirth: dobForAge(15), reason: REASON });

      expect(res.body).toEqual({
        status: 'applied',
        childDetailsRestricted: false,
        userId: u.userId,
        ageTierBefore: 'under_13',
        ageTierAfter: 'under_16',
        guardianRequest: 'restarted',
        declineCounterReset: true,
        incorrectDetailsFlagCleared: true,
      });
      expect(JSON.stringify(res.body)).not.toMatch(/\d{4}-\d{2}-\d{2}/);

      const user = (await getTestPrismaClient().user.findUnique({ where: { id: u.userId } }))!;
      expect(decryptDob(user.dateOfBirth!, parseDobKey(process.env.DOB_ENCRYPTION_KEY)).toISOString().slice(0, 10)).toBe(
        dobForAge(15),
      );
      expect(user.isMinor).toBe(true);
      expect(user.isUnder16).toBe(true);

      const g = (await guardianOf(u.userId))!;
      expect(g.consentStatus).toBe('pending');
      expect(g.consentDeclineSource).toBeNull();
      expect(g.declineCount).toBe(0);
      expect(g.incorrectDetailsReportedAt).toBeNull();
      expect(g.consentTokenHash).not.toBe(hashGuardianToken(oldToken));
      expect(await getTestPrismaClient().guardian.findUnique({ where: { consentTokenHash: hashGuardianToken(oldToken) } })).toBeNull();

      const rows = await auditFor(u.userId, 'user.dob_corrected');
      expect(rows).toHaveLength(1);
      // The correction is applied by the second approver; the notes name who asked.
      expect(rows[0].adminId).toBe(approver.adminId);
      expect(rows[0].notes).toContain(`requested_by=${moderator.adminId}`);
      expect(rows[0].notes).toContain('under_13 -> under_16');
      expect(rows[0].notes).toContain(REASON);
      for (const forbidden of [dobForAge(12), dobForAge(15), dobForAge(12).slice(0, 7), dobForAge(15).slice(0, 7)]) {
        expect(rows[0].notes).not.toContain(forbidden);
      }
    });

    it('the age-reclassification sweep has nothing to fix afterwards (flags were re-derived in the same write)', async () => {
      const moderator = await createAdmin('mod-c2', 'moderator');
      const u = await createUser('c2', 12);
      await correctAcrossLine(u.userId, moderator, { dateOfBirth: dobForAge(17), reason: REASON });

      const result = await app.get(AgeReclassificationSweepService).sweepReclassifications();
      const touched = JSON.stringify(result);
      expect(touched).not.toContain(u.userId);
    });

    it('minor -> adult: the open request is cancelled (old link dead), isMinor false, history kept', async () => {
      const moderator = await createAdmin('mod-c3', 'moderator');
      const u = await createUser('c3', 15, { guardian: { declineCount: 1 } });
      const oldToken = u.consentToken;

      const { res } = await correctAcrossLine(u.userId, moderator, { dateOfBirth: dobForAge(30), reason: REASON });
      expect(res.body.guardianRequest).toBe('cancelled');

      const user = (await getTestPrismaClient().user.findUnique({ where: { id: u.userId } }))!;
      expect(user.isMinor).toBe(false);
      expect(user.isUnder16).toBe(false);
      const g = (await guardianOf(u.userId))!;
      expect(g.consentTokenHash).not.toBe(hashGuardianToken(oldToken));
      expect(g.consentTokenExpiresAt.getTime()).toBeLessThanOrEqual(Date.now());
      expect(g.declineCount).toBe(1);

      // The old consent link can no longer be used.
      await request(server()).post('/auth/guardian-consent').send({ consentToken: oldToken }).expect(400);
    });

    it('adult -> minor with no guardian on file: 400 and NOTHING changes; with details, a Guardian row is created', async () => {
      const moderator = await createAdmin('mod-c4', 'moderator');
      const u = await createUser('c4', 25, { guardian: null });
      const before = (await getTestPrismaClient().user.findUnique({ where: { id: u.userId } }))!;

      await request(server())
        .post(`/admin/users/${u.userId}/dob-correction`)
        .set(auth(moderator.token))
        .send({ dateOfBirth: dobForAge(14), reason: REASON })
        .expect(400);
      const unchanged = (await getTestPrismaClient().user.findUnique({ where: { id: u.userId } }))!;
      expect(unchanged.dateOfBirth).toBe(before.dateOfBirth);
      expect(unchanged.isMinor).toBe(false);
      expect(await auditFor(u.userId, 'user.dob_corrected')).toHaveLength(0);

      await correctAcrossLine(u.userId, moderator, {
        dateOfBirth: dobForAge(14),
        reason: REASON,
        guardian: { name: 'New Parent', email: 'new-parent@example.com', relationship: 'Parent' },
      });
      const after = (await getTestPrismaClient().user.findUnique({ where: { id: u.userId } }))!;
      expect(after.isMinor).toBe(true);
      const g = (await guardianOf(u.userId))!;
      expect(g.email).toBe('new-parent@example.com');
      expect(g.consentStatus).toBe('pending');
    });

    it('is atomic: a refused restart (card charge still settling) leaves user, guardian and audit log untouched', async () => {
      const moderator = await createAdmin('mod-c5', 'moderator');
      const u = await createUser('c5', 15, {
        derivedCountry: 'US',
        guardian: { cardVerifiedAt: new Date(), cardRefundedAt: null, stripePaymentIntentId: 'pi_x', cardVerificationRequired: false },
      });
      const userBefore = (await getTestPrismaClient().user.findUnique({ where: { id: u.userId } }))!;
      const guardianBefore = (await guardianOf(u.userId))!;

      await request(server())
        .post(`/admin/users/${u.userId}/dob-correction`)
        .set(auth(moderator.token))
        .send({ dateOfBirth: dobForAge(9), reason: REASON })
        .expect(409);

      const userAfter = (await getTestPrismaClient().user.findUnique({ where: { id: u.userId } }))!;
      expect(userAfter.dateOfBirth).toBe(userBefore.dateOfBirth);
      expect(userAfter.isUnder16).toBe(userBefore.isUnder16);
      expect(await guardianOf(u.userId)).toEqual(guardianBefore);
      expect(await auditFor(u.userId, 'user.dob_corrected')).toHaveLength(0);
    });

    it('re-runs the card-verification policy against the DERIVED country', async () => {
      const moderator = await createAdmin('mod-c6', 'moderator');
      const u = await createUser('c6', 15, { derivedCountry: 'US' });
      await correctAcrossLine(u.userId, moderator, { dateOfBirth: dobForAge(9), reason: REASON });
      expect((await guardianOf(u.userId))!.cardVerificationRequired).toBe(true);
    });

    it('rejects a future date and a missing reason with 400, before touching anything', async () => {
      const moderator = await createAdmin('mod-c7', 'moderator');
      const u = await createUser('c7', 12);
      const future = new Date(Date.now() + 30 * DAY).toISOString().slice(0, 10);
      await request(server())
        .post(`/admin/users/${u.userId}/dob-correction`)
        .set(auth(moderator.token))
        .send({ dateOfBirth: future, reason: REASON })
        .expect(400);
      await request(server())
        .post(`/admin/users/${u.userId}/dob-correction`)
        .set(auth(moderator.token))
        .send({ dateOfBirth: dobForAge(15) })
        .expect(400);
      expect(await auditFor(u.userId, 'user.dob_corrected')).toHaveLength(0);
    });

    it('a correction that stays in the same age group is applied at once, by one admin', async () => {
      const moderator = await createAdmin('mod-same', 'moderator');
      const u = await createUser('same', 12);
      const res = await request(server())
        .post(`/admin/users/${u.userId}/dob-correction`)
        .set(auth(moderator.token))
        .send({ dateOfBirth: dobForAge(11), reason: REASON })
        .expect(200);
      expect(res.body).toMatchObject({ status: 'applied', ageTierBefore: 'under_13', ageTierAfter: 'under_13' });
      expect(await auditFor(u.userId, 'user.dob_corrected')).toHaveLength(1);
    });

    describe('across an age line (needs a vetted admin and a second approver)', () => {
      it('is not applied when asked: 200 approval_required, the date and the guardian are unchanged', async () => {
        const moderator = await createAdmin('mod-ask', 'moderator');
        const u = await createUser('ask', 12);
        const before = await getTestPrismaClient().user.findUniqueOrThrow({ where: { id: u.userId } });
        const ask = await request(server())
          .post(`/admin/users/${u.userId}/dob-correction`)
          .set(auth(moderator.token))
          .send({ dateOfBirth: dobForAge(15), reason: REASON })
          .expect(200);
        expect(ask.body).toMatchObject({ status: 'approval_required', approverRole: 'superadmin' });
        const after = await getTestPrismaClient().user.findUniqueOrThrow({ where: { id: u.userId } });
        expect(after.dateOfBirth).toBe(before.dateOfBirth);
        expect(await auditFor(u.userId, 'user.dob_corrected')).toHaveLength(0);
        expect(await auditFor(u.userId, 'user.dob_correction_requested')).toHaveLength(1);
        // The stored request holds the proposed date only as ciphertext.
        const stored = await getTestPrismaClient().dobCorrectionRequest.findUniqueOrThrow({ where: { id: ask.body.requestId } });
        expect(stored.newDateOfBirth).not.toContain(dobForAge(15));
      });

      it('an admin who is not vetted is refused with the coded 403 and no request is created', async () => {
        const unvetted = await createAdmin('mod-unvetted-ask', 'moderator', false);
        const u = await createUser('unvetted-ask', 12);
        const res = await request(server())
          .post(`/admin/users/${u.userId}/dob-correction`)
          .set(auth(unvetted.token))
          .send({ dateOfBirth: dobForAge(15), reason: REASON })
          .expect(403);
        expect(res.body.code).toBe('child_safety_vetting_required');
        expect(await getTestPrismaClient().dobCorrectionRequest.count({ where: { userId: u.userId } })).toBe(0);
      });

      it('the admin who asked cannot approve their own request, even as a superadmin', async () => {
        const superadmin = await createAdmin('super-self', 'superadmin');
        const u = await createUser('self', 12);
        const ask = await request(server())
          .post(`/admin/users/${u.userId}/dob-correction`)
          .set(auth(superadmin.token))
          .send({ dateOfBirth: dobForAge(15), reason: REASON })
          .expect(200);
        const res = await request(server())
          .post(`/admin/users/dob-correction-requests/${ask.body.requestId}/approve`)
          .set(auth(superadmin.token))
          .expect(403);
        expect(res.body.code).toBe('dob_correction_second_approver_required');
        expect(await auditFor(u.userId, 'user.dob_corrected')).toHaveLength(0);
      });

      it('a second admin who is not vetted cannot approve', async () => {
        const moderator = await createAdmin('mod-ask2', 'moderator');
        const unvettedSuper = await createAdmin('super-unvetted', 'superadmin', false);
        const u = await createUser('unvetted-approve', 12);
        const ask = await request(server())
          .post(`/admin/users/${u.userId}/dob-correction`)
          .set(auth(moderator.token))
          .send({ dateOfBirth: dobForAge(15), reason: REASON })
          .expect(200);
        const res = await request(server())
          .post(`/admin/users/dob-correction-requests/${ask.body.requestId}/approve`)
          .set(auth(unvettedSuper.token))
          .expect(403);
        expect(res.body.code).toBe('child_safety_vetting_required');
      });

      it('the list shows the open request to a vetted admin and is refused to one who is not', async () => {
        const moderator = await createAdmin('mod-list', 'moderator');
        const unvetted = await createAdmin('mod-list-unvetted', 'moderator', false);
        const u = await createUser('list', 12);
        await request(server())
          .post(`/admin/users/${u.userId}/dob-correction`)
          .set(auth(moderator.token))
          .send({ dateOfBirth: dobForAge(15), reason: REASON })
          .expect(200);
        const ok = await request(server()).get('/admin/users/dob-correction-requests').set(auth(moderator.token)).expect(200);
        expect(ok.body.items).toHaveLength(1);
        expect(JSON.stringify(ok.body)).not.toMatch(/\d{4}-\d{2}-\d{2}T?.*dateOfBirth/);
        await request(server()).get('/admin/users/dob-correction-requests').set(auth(unvetted.token)).expect(403);
      });
    });

    it('409s for an anonymized account', async () => {
      const moderator = await createAdmin('mod-c8', 'moderator');
      const prisma = getTestPrismaClient();
      const u = await createUser('c8', 30, { guardian: null });
      await prisma.user.update({ where: { id: u.userId }, data: { accountStatus: 'deleted', dateOfBirth: null } });
      await request(server())
        .post(`/admin/users/${u.userId}/dob-correction`)
        .set(auth(moderator.token))
        .send({ dateOfBirth: dobForAge(20), reason: REASON })
        .expect(409);
    });
  });
});
