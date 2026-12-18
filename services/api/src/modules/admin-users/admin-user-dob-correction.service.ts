import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { DobEncryptionService } from '../../crypto/dob-encryption.service';
import { PrismaService } from '../../prisma/prisma.service';
import { roleMeetsGate } from '../admin/guards/admin-role-access';
import {
  ADMIN_ACTION_LOG_ACTIONS,
  ADMIN_ACTION_LOG_TARGET_TYPES,
} from '../admin-action-log/admin-action-log.constants';
import { requiresCardVerification } from '../auth/guardian-consent/card-verification-policy.util';
import { computeConsentTokenExpiresAt, newGuardianToken } from '../auth/guardian-consent/consent-token.constants';
import {
  BELOW_MINIMUM_AGE_CODE,
  BELOW_MINIMUM_AGE_MESSAGE,
  computeIsMinor,
  computeIsUnder16,
  isPlausibleDateOfBirth,
  meetsMinimumSignupAge,
} from '../auth/registration/age.util';
import { AgeTier, ageTierFor } from '../auth/registration/age-tier.util';
import { buildStoredGuardianRelationship } from '../auth/registration/constants/guardian-relationship.util';
import { RegistrationEmailService } from '../auth/registration/email/registration-email.service';
import { GuardianSecurityNoticeService } from '../guardian-security-notice/guardian-security-notice.service';
import { assertAdminChildSafetyVetted, isAdminChildSafetyVetted } from '../moderation/child-safety-vetting.util';
import { CHILD_SAFETY_VETTING_REQUIRED_CODE } from '../moderation/moderation.constants';
import {
  ADMIN_USERS_DEFAULT_PAGE_SIZE,
  ADMIN_USERS_MAX_PAGE_SIZE,
  DOB_CORRECTION_APPROVER_REQUIRED_CODE,
  DOB_CORRECTION_APPROVER_ROLES,
  DOB_CORRECTION_REQUEST_CLOSED_CODE,
  DOB_CORRECTION_REQUEST_EXPIRED_CODE,
  DOB_CORRECTION_REQUEST_NOT_FOUND_CODE,
  DOB_CORRECTION_REQUEST_PENDING_CODE,
  DOB_CORRECTION_REQUEST_TTL_DAYS,
  DOB_CORRECTION_SECOND_APPROVER_REQUIRED_CODE,
} from './admin-users.constants';
import { decodeAdminUsersCursor, encodeAdminUsersCursor } from './cursor.util';
import { CorrectDobDto } from './dto/correct-dob.dto';
import { ListDobCorrectionRequestsQueryDto } from './dto/list-dob-correction-requests-query.dto';
import {
  REASON_CONTAINS_DATE_CODE,
  REASON_CONTAINS_DATE_MESSAGE,
  containsDateShapedString,
} from './reason-date-check.util';

// What the correction did to the guardian request. Reported to the admin and
// recorded in the audit entry.
export type DobCorrectionGuardianOutcome =
  | 'unchanged' // age tier did not change, or nothing about it needed to move
  | 'cancelled' // the account became an adult: the open request's link was killed
  | 'restarted' // existing Guardian row reset to a fresh pending request
  | 'created' // an adult account became a minor: a Guardian row was created
  | 'kept_confirmed' // tier changed but the confirmed consent was left standing
  | 'skipped_pending_deletion'; // account is on the deletion path: not touched

// The correction was applied. When the account is a child's and the admin is not child-safety vetted, the age bands and
// the guardian outcomes are NOT given (null, `childDetailsRestricted: true`): they would tell the admin a child's age
// band or the state of the guardian's record.
export interface DobCorrectionResult {
  status: 'applied';
  userId: string;
  ageTierBefore: AgeTier | null;
  ageTierAfter: AgeTier | null;
  guardianRequest: DobCorrectionGuardianOutcome | null;
  declineCounterReset: boolean | null;
  incorrectDetailsFlagCleared: boolean | null;
  childDetailsRestricted: boolean;
}

// The correction crosses an age line, so nothing was changed: a request now waits for a second approver.
export interface DobCorrectionApprovalRequired {
  status: 'approval_required';
  requestId: string;
  userId: string;
  ageTierBefore: AgeTier;
  ageTierAfter: AgeTier;
  expiresAt: Date;
  approverRole: (typeof DOB_CORRECTION_APPROVER_ROLES)[number];
}

export type DobCorrectionOutcome = DobCorrectionResult | DobCorrectionApprovalRequired;

export interface DobCorrectionRequestItem {
  id: string;
  userId: string;
  userDisplayName: string;
  requestedBy: { id: string; fullName: string };
  requestedByYou: boolean;
  ageTierBefore: string;
  ageTierAfter: string;
  reason: string;
  createdAt: Date;
  expiresAt: Date;
}

export interface DobCorrectionRequestPage {
  items: DobCorrectionRequestItem[];
  nextCursor: string | null;
}

type GuardianInput = NonNullable<CorrectDobDto['guardian']>;

type GuardianPlan =
  | { kind: 'none'; outcome: DobCorrectionGuardianOutcome }
  | { kind: 'cancel'; outcome: 'cancelled' }
  | { kind: 'restart'; outcome: 'restarted'; cardNowRequired: boolean; newGuardian: GuardianInput | undefined }
  | { kind: 'create'; outcome: 'created'; cardNowRequired: boolean; guardian: GuardianInput };

type Tx = Prisma.TransactionClient;

// What a correction is applied to: the account, its current (decrypted, in memory only) date and the two age bands.
interface CorrectionSubject {
  user: {
    id: string;
    email: string;
    displayName: string;
    dateOfBirth: string | null;
    accountStatus: string;
    derivedCountry: string | null;
    guardian: Prisma.GuardianGetPayload<object> | null;
  };
  oldDob: Date;
  tierBefore: AgeTier;
  tierAfter: AgeTier;
}

interface AppliedCorrection {
  result: DobCorrectionResult;
  emails: Array<() => Promise<void>>;
}

// B-103 (Decision Log #390, #395 B4, #398, #403 item 15): the audited support
// action that corrects a user's date of birth. DOB is read-only for users
// after the Age Gate (#367); this is the only way it changes.
//
// WHAT IT DOES, in one transaction:
//   1. Validates the corrected date with the SAME check registration uses
//      (isPlausibleDateOfBirth) and re-derives isMinor / isUnder16 with the same
//      functions registration uses (computeIsMinor / computeIsUnder16), so the
//      flags every guard reads move immediately rather than waiting for the
//      daily age-reclassification sweep.
//   2. Re-runs the card-verification policy (requiresCardVerification) against
//      the corrected date and the user's DERIVED safeguarding country.
//   3. If the age TIER (under 13 / under 16 / under 18 / adult) changed, cancels
//      the in-flight guardian request and, when the account is a minor, restarts
//      it -- see decideGuardianPlan().
//   4. Clears Guardian.incorrectDetailsReportedAt: the correction is the remedy
//      for "the guardian says the details are wrong" (B-029).
//   5. Resets the decline counter when a restart happened (#403 item 15).
//   6. Writes the audit row IN THE SAME TRANSACTION as the change, so a
//      correction can never exist without its audit entry (unlike
//      AdminActionLogService.record, which runs after commit).
//
// A CORRECTION THAT CROSSES AN AGE LINE (the tier changes: 13, 16 or 18) is not applied by the first admin. It needs a
// child-safety-vetted admin to ask, and a DIFFERENT admin (default superadmin, also vetted) to approve:
//   * correctDateOfBirth() stores a DobCorrectionRequest (the proposed date encrypted, never plain) and applies nothing;
//   * approveRequest() applies it, in the same transaction, and tells the guardian through the existing guardian notice
//     (`date_of_birth_corrected`, which respects the withhold flag and only goes to a confirmed guardian);
//   * declineRequest() closes it (the approver, or the admin who asked).
// A correction that stays on the same side of every line keeps its original rule (moderator or superadmin, applied at once).
//
// THE AUDIT ROW NEVER HOLDS A DATE OF BIRTH: admin, target, reason, old tier,
// new tier, timestamp -- plus what happened to the guardian request, as
// categories. The response does not echo the dates either.
@Injectable()
export class AdminUserDobCorrectionService {
  private readonly logger = new Logger(AdminUserDobCorrectionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly dobEncryption: DobEncryptionService,
    private readonly config: ConfigService,
    private readonly emailService: RegistrationEmailService,
    private readonly guardianNotices: GuardianSecurityNoticeService,
  ) {}

  async correctDateOfBirth(userId: string, adminId: string, dto: CorrectDobDto): Promise<DobCorrectionOutcome> {
    const newDob = new Date(dto.dateOfBirth);
    this.assertValidCorrection(newDob);
    const reason = this.checkedReason(dto.reason);

    const now = new Date();

    const outcome = await this.prisma.$transaction(async (tx) => {
      const subject = await this.loadSubject(tx, userId, newDob, now);

      // Crosses a line: ask for a second approver instead of changing anything. Only a vetted admin may ask.
      if (subject.tierBefore !== subject.tierAfter) {
        await assertAdminChildSafetyVetted(tx, adminId);
        return { kind: 'requested' as const, response: await this.createRequest(tx, subject, adminId, dto, reason, newDob, now) };
      }

      const applied = await this.applyCorrection(tx, subject, {
        adminId,
        newDob,
        reason,
        guardianDetails: dto.guardian,
        now,
        auditPrefix: '',
      });
      // The admin is told the age band and the guardian outcomes only if they may see a child's details.
      if (subject.tierBefore !== 'adult' && !(await isAdminChildSafetyVetted(tx, adminId))) {
        applied.result = {
          ...applied.result,
          ageTierBefore: null,
          ageTierAfter: null,
          guardianRequest: null,
          declineCounterReset: null,
          incorrectDetailsFlagCleared: null,
          childDetailsRestricted: true,
        };
      }
      return { kind: 'applied' as const, applied };
    });

    if (outcome.kind === 'requested') {
      this.logger.log(`Admin ${adminId} asked for approval of a date of birth correction for user ${userId}.`);
      return outcome.response;
    }
    await this.sendEmails(userId, outcome.applied.emails);
    this.logger.log(`Admin ${adminId} corrected the date of birth of user ${userId}.`);
    return outcome.applied.result;
  }

  // -------------------------------------------------------------------
  // GET /admin/users/dob-correction-requests -- the corrections waiting for an approver, newest first. Child-safety-
  // vetted admins only (a request names a child's account and the age bands): anyone else gets the shared coded 403.
  // Carries no date of birth. Keyset-paginated (default 20 / max 50).
  // -------------------------------------------------------------------
  async listRequests(query: ListDobCorrectionRequestsQueryDto, adminId: string): Promise<DobCorrectionRequestPage> {
    await assertAdminChildSafetyVetted(this.prisma, adminId);
    const limit = Math.min(query.limit ?? ADMIN_USERS_DEFAULT_PAGE_SIZE, ADMIN_USERS_MAX_PAGE_SIZE);
    const conditions: Prisma.DobCorrectionRequestWhereInput[] = [{ status: 'pending', expiresAt: { gt: new Date() } }];
    if (query.cursor) {
      const cursor = decodeAdminUsersCursor(query.cursor);
      conditions.push({
        OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } }],
      });
    }
    const rows = await this.prisma.dobCorrectionRequest.findMany({
      where: { AND: conditions },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: {
        id: true,
        userId: true,
        ageTierBefore: true,
        ageTierAfter: true,
        reason: true,
        createdAt: true,
        expiresAt: true,
        requestedByAdminId: true,
        requestedByAdmin: { select: { id: true, fullName: true } },
        user: { select: { displayName: true } },
      },
    });
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const last = page[page.length - 1];
    return {
      items: page.map((r) => ({
        id: r.id,
        userId: r.userId,
        userDisplayName: r.user.displayName,
        requestedBy: { id: r.requestedByAdmin.id, fullName: r.requestedByAdmin.fullName },
        requestedByYou: r.requestedByAdminId === adminId,
        ageTierBefore: r.ageTierBefore,
        ageTierAfter: r.ageTierAfter,
        reason: r.reason,
        createdAt: r.createdAt,
        expiresAt: r.expiresAt,
      })),
      nextCursor: hasMore && last ? encodeAdminUsersCursor({ createdAt: last.createdAt, id: last.id }) : null,
    };
  }

  // -------------------------------------------------------------------
  // POST /admin/users/dob-correction-requests/:requestId/approve -- the second approver applies the correction.
  // Refusals, in order, all coded 403 where the admin is the problem: not vetted (the shared vetting code), the role does
  // not pass the approver gate, or the approver IS the admin who asked. 404 unknown request; 409 closed or expired.
  // The request is re-checked against the account at this moment (the date on file may have changed meanwhile), and
  // applied exactly as a direct correction is (one transaction, audit row inside it).
  // -------------------------------------------------------------------
  async approveRequest(requestId: string, approverId: string): Promise<DobCorrectionResult> {
    // The admin checks come BEFORE the 404 / 409, so an admin who may not decide gets the one coded 403 whether or not
    // the request exists.
    const request = await this.loadOpenRequest(requestId, async () => this.assertMayDecide(approverId));
    if (request.requestedByAdminId === approverId) {
      throw this.forbidden(DOB_CORRECTION_SECOND_APPROVER_REQUIRED_CODE, 'A different admin must approve this correction.');
    }

    // The guardian is read BEFORE the change (a correction to an adult makes the account stop being a minor).
    const recipient = await this.guardianNotices.prepare(request.userId);
    const now = new Date();
    const newDob = this.dobEncryption.decrypt(request.newDateOfBirth);
    const guardianDetails = (request.guardianDetails ?? undefined) as GuardianInput | undefined;

    const applied = await this.prisma.$transaction(async (tx) => {
      await this.lockUser(tx, request.userId);
      // The status test is in the WHERE: two approvers at once, or an approve against a decline, apply it once.
      const closed = await tx.dobCorrectionRequest.updateMany({
        where: { id: requestId, status: 'pending', expiresAt: { gt: now } },
        data: {
          status: 'applied',
          decidedByAdminId: approverId,
          decidedAt: now,
          newDateOfBirth: '',
          guardianDetails: Prisma.DbNull,
        },
      });
      if (closed.count === 0) throw this.requestClosed();
      const subject = await this.loadSubject(tx, request.userId, newDob, now);
      return this.applyCorrection(tx, subject, {
        adminId: approverId,
        newDob,
        reason: request.reason,
        guardianDetails,
        now,
        auditPrefix: `request=${requestId}; requested_by=${request.requestedByAdminId}; approved_by=${approverId}; `,
      });
    });

    await this.sendEmails(request.userId, applied.emails);
    if (recipient && applied.result.ageTierBefore !== applied.result.ageTierAfter) {
      this.guardianNotices.notifyInBackground(request.userId, 'date_of_birth_corrected', recipient);
    }
    this.logger.log(`Admin ${approverId} approved date of birth correction ${requestId} for user ${request.userId}.`);
    return applied.result;
  }

  // -------------------------------------------------------------------
  // POST /admin/users/dob-correction-requests/:requestId/decline -- closes a request without applying it. The admin who
  // asked may withdraw it; anyone else must pass the same approver checks as an approval (vetted, approver role).
  // -------------------------------------------------------------------
  async declineRequest(requestId: string, adminId: string): Promise<{ requestId: string; status: 'declined' }> {
    const request = await this.loadOpenRequest(requestId, async (found) => {
      if (!found || found.requestedByAdminId !== adminId) await this.assertMayDecide(adminId);
    });

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const closed = await tx.dobCorrectionRequest.updateMany({
        where: { id: requestId, status: 'pending', expiresAt: { gt: now } },
        data: {
          status: 'declined',
          decidedByAdminId: adminId,
          decidedAt: now,
          newDateOfBirth: '',
          guardianDetails: Prisma.DbNull,
        },
      });
      if (closed.count === 0) throw this.requestClosed();
      await tx.adminActionLog.create({
        data: {
          adminId,
          action: ADMIN_ACTION_LOG_ACTIONS.USER_DOB_CORRECTION_DECLINED,
          targetType: ADMIN_ACTION_LOG_TARGET_TYPES.USER,
          targetId: request.userId,
          notes: `request=${requestId}; requested_by=${request.requestedByAdminId}; ${
            request.requestedByAdminId === adminId ? 'withdrawn' : 'declined'
          }`,
        },
      });
    });
    this.logger.log(`Admin ${adminId} closed date of birth correction ${requestId} without applying it.`);
    return { requestId, status: 'declined' };
  }

  // ---- shared pieces ---------------------------------------------------------------------------------

  private assertValidCorrection(newDob: Date): void {
    // Same validation registration applies (RegistrationService.register).
    if (!isPlausibleDateOfBirth(newDob)) {
      throw new BadRequestException('dateOfBirth must be a real, non-future date');
    }
    // Decision Log #19 / #407 item 2: a correction cannot move an account below
    // the signup floor either (it would otherwise be a back door round the
    // registration check). Same rule, same error code.
    if (!meetsMinimumSignupAge(newDob)) {
      throw new BadRequestException({ code: BELOW_MINIMUM_AGE_CODE, message: BELOW_MINIMUM_AGE_MESSAGE });
    }
  }

  private checkedReason(raw: string): string {
    const reason = raw.trim();
    if (reason.length < 10) {
      throw new BadRequestException('A reason of at least 10 characters is required.');
    }
    // B-129 (Decision Log #406 item 4): the audit row never holds a date of
    // birth. Checked before any database work, so a refused call changes and
    // reads nothing. See reason-date-check.util.ts for what it can and cannot
    // catch.
    if (containsDateShapedString(reason)) {
      throw new BadRequestException({ code: REASON_CONTAINS_DATE_CODE, message: REASON_CONTAINS_DATE_MESSAGE });
    }
    return reason;
  }

  private forbidden(code: string, message: string): ForbiddenException {
    return new ForbiddenException({ statusCode: 403, error: 'Forbidden', code, message });
  }

  private requestClosed(): ConflictException {
    return new ConflictException({
      statusCode: 409,
      code: DOB_CORRECTION_REQUEST_CLOSED_CODE,
      message: 'This correction request is no longer open.',
    });
  }

  private lockUser(tx: Tx, userId: string): Promise<unknown> {
    return tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`dob-correction:${userId}`}))`;
  }

  // The request must exist (404) and be open (409). A request past its time is closed here (and says so).
  // `gate` runs after the lookup and before any 404 / 409 (it receives the row, or null when there is none).
  private async loadOpenRequest(
    requestId: string,
    gate: (found: { requestedByAdminId: string } | null) => Promise<void>,
  ) {
    const request = await this.prisma.dobCorrectionRequest.findUnique({
      where: { id: requestId },
      select: {
        id: true,
        userId: true,
        requestedByAdminId: true,
        newDateOfBirth: true,
        reason: true,
        guardianDetails: true,
        status: true,
        expiresAt: true,
      },
    });
    await gate(request);
    if (!request) {
      throw new NotFoundException({
        statusCode: 404,
        code: DOB_CORRECTION_REQUEST_NOT_FOUND_CODE,
        message: 'Correction request not found',
      });
    }
    if (request.status !== 'pending') throw this.requestClosed();
    if (request.expiresAt.getTime() <= Date.now()) {
      await this.prisma.dobCorrectionRequest.updateMany({
        where: { id: requestId, status: 'pending' },
        data: { status: 'expired', newDateOfBirth: '', guardianDetails: Prisma.DbNull },
      });
      throw new ConflictException({
        statusCode: 409,
        code: DOB_CORRECTION_REQUEST_EXPIRED_CODE,
        message: 'This correction request has expired. Ask for the correction again.',
      });
    }
    return request;
  }

  // Who may approve (or decline someone else's request): child-safety vetted (read fresh, the shared coded 403), and a
  // role that passes DOB_CORRECTION_APPROVER_ROLES. Vetting is checked first so an unvetted admin always gets the one
  // vetting answer, whatever their role.
  private async assertMayDecide(adminId: string): Promise<void> {
    const admin = await this.prisma.adminUser.findUnique({
      where: { id: adminId },
      select: { role: true, childSafetyVetted: true },
    });
    if (!admin?.childSafetyVetted) {
      throw this.forbidden(CHILD_SAFETY_VETTING_REQUIRED_CODE, 'This action requires a child-safety-vetted admin.');
    }
    if (!roleMeetsGate(admin.role, DOB_CORRECTION_APPROVER_ROLES)) {
      throw this.forbidden(DOB_CORRECTION_APPROVER_REQUIRED_CODE, 'Only a superadmin can approve this correction.');
    }
  }

  private async loadSubject(tx: Tx, userId: string, newDob: Date, now: Date): Promise<CorrectionSubject> {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        displayName: true,
        dateOfBirth: true,
        accountStatus: true,
        derivedCountry: true,
        guardian: true,
      },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    // Anonymized (Decision Log #341): no DOB to correct and nobody to restart.
    if (user.accountStatus === 'deleted' || user.dateOfBirth === null) {
      throw new ConflictException('This user has been deleted and anonymized; there is no date of birth to correct.');
    }

    const oldDob = this.dobEncryption.decrypt(user.dateOfBirth);
    if (oldDob.getTime() === newDob.getTime()) {
      throw new BadRequestException('That is already the date of birth on file.');
    }
    return { user, oldDob, tierBefore: ageTierFor(oldDob, now), tierAfter: ageTierFor(newDob, now) };
  }

  // Stores the request. One open request per account (under a per-account lock); an earlier one that ran out of time is
  // closed first. The guardian rules are dry-run here so the asker learns now, not at approval, that guardian details
  // are missing. Nothing about the account changes.
  private async createRequest(
    tx: Tx,
    subject: CorrectionSubject,
    adminId: string,
    dto: CorrectDobDto,
    reason: string,
    newDob: Date,
    now: Date,
  ): Promise<DobCorrectionApprovalRequired> {
    const { user, tierBefore, tierAfter } = subject;
    this.decideGuardianPlan({
      tierBefore,
      tierAfter,
      accountStatus: user.accountStatus,
      guardian: user.guardian,
      cardNowRequired: requiresCardVerification(newDob, user.derivedCountry, now),
      guardianDetails: dto.guardian,
      userEmail: user.email,
    });

    await this.lockUser(tx, user.id);
    await tx.dobCorrectionRequest.updateMany({
      where: { userId: user.id, status: 'pending', expiresAt: { lte: now } },
      data: { status: 'expired', newDateOfBirth: '', guardianDetails: Prisma.DbNull },
    });
    const open = await tx.dobCorrectionRequest.findFirst({
      where: { userId: user.id, status: 'pending' },
      select: { id: true },
    });
    if (open) {
      throw new ConflictException({
        statusCode: 409,
        code: DOB_CORRECTION_REQUEST_PENDING_CODE,
        message: 'A correction for this account is already waiting for approval.',
      });
    }

    const expiresAt = new Date(now.getTime() + DOB_CORRECTION_REQUEST_TTL_DAYS * 24 * 3600 * 1000);
    const created = await tx.dobCorrectionRequest.create({
      data: {
        userId: user.id,
        requestedByAdminId: adminId,
        newDateOfBirth: this.dobEncryption.encrypt(newDob),
        reason,
        guardianDetails: dto.guardian ? (JSON.parse(JSON.stringify(dto.guardian)) as Prisma.InputJsonValue) : Prisma.DbNull,
        ageTierBefore: tierBefore,
        ageTierAfter: tierAfter,
        expiresAt,
      },
      select: { id: true },
    });
    await tx.adminActionLog.create({
      data: {
        adminId,
        action: ADMIN_ACTION_LOG_ACTIONS.USER_DOB_CORRECTION_REQUESTED,
        targetType: ADMIN_ACTION_LOG_TARGET_TYPES.USER,
        targetId: user.id,
        notes: `request=${created.id}; age_tier ${tierBefore} -> ${tierAfter}; reason=${reason}`,
      },
    });
    return {
      status: 'approval_required',
      requestId: created.id,
      userId: user.id,
      ageTierBefore: tierBefore,
      ageTierAfter: tierAfter,
      expiresAt,
      approverRole: DOB_CORRECTION_APPROVER_ROLES[0],
    };
  }

  // After commit, best effort: a mail failure must never undo a correction.
  private async sendEmails(userId: string, emails: Array<() => Promise<void>>): Promise<void> {
    for (const send of emails) {
      try {
        await send();
      } catch (err) {
        this.logger.warn(
          `Guardian consent email after DOB correction for user ${userId} failed: ${(err as Error).message}`,
        );
      }
    }
  }

  // The change itself, inside the caller's transaction (the audit row is written in it too).
  private async applyCorrection(
    tx: Tx,
    subject: CorrectionSubject,
    input: {
      adminId: string;
      newDob: Date;
      reason: string;
      guardianDetails: CorrectDobDto['guardian'];
      now: Date;
      auditPrefix: string;
    },
  ): Promise<AppliedCorrection> {
    const { user, tierBefore, tierAfter } = subject;
    const { adminId, newDob, reason, now, auditPrefix } = input;
    const userId = user.id;
    const emailsToSend: Array<() => Promise<void>> = [];

    const isMinor = computeIsMinor(newDob, now);
    const isUnder16 = computeIsUnder16(newDob, now);

    const guardian = user.guardian;
    const plan = this.decideGuardianPlan({
      tierBefore,
      tierAfter,
      accountStatus: user.accountStatus,
      guardian,
      cardNowRequired: requiresCardVerification(newDob, user.derivedCountry, now),
      guardianDetails: input.guardianDetails,
      userEmail: user.email,
    });

    // Optimistic lock on the stored ciphertext: if another correction landed
    // since the read above the value no longer matches and nothing is written.
    const updated = await tx.user.updateMany({
      where: { id: userId, dateOfBirth: user.dateOfBirth },
      data: { dateOfBirth: this.dobEncryption.encrypt(newDob), isMinor, isUnder16 },
    });
    if (updated.count === 0) {
      throw new ConflictException(
        'The date of birth changed while this was being processed. Please refresh and try again.',
      );
    }

    let declineCounterReset = false;
    const incorrectDetailsFlagCleared = guardian?.incorrectDetailsReportedAt != null;

    if (plan.kind === 'restart' && guardian) {
      const { token, tokenHash } = newGuardianToken();
      await tx.guardian.update({
        where: { id: guardian.id },
        data: {
          ...(plan.newGuardian
            ? {
                name: plan.newGuardian.name.trim(),
                email: plan.newGuardian.email.trim().toLowerCase(),
                relationship: buildStoredGuardianRelationship(
                  plan.newGuardian.relationship,
                  plan.newGuardian.relationshipOther,
                ),
              }
            : {}),
          consentStatus: 'pending',
          consentTokenHash: tokenHash,
          consentTokenExpiresAt: computeConsentTokenExpiresAt(this.config),
          consentAutoResentAt: null,
          consentDeclineSource: null,
          // B-126/B-131: the request this described no longer exists.
          consentDeclinedAt: null,
          declineCount: 0,
          incorrectDetailsReportedAt: null,
          withdrawalTokenHash: null,
          withdrawalTokenExpiresAt: null,
          // The earlier consent (if any) was given on the wrong age facts and
          // is superseded; the new approval will stamp these afresh.
          consentTimestamp: null,
          consentScreenVersion: null,
          consentDeviceType: null,
          consentVerificationMethod: null,
          consentVerificationAt: null,
          // A different age may mean a different consent path: re-decided here
          // and frozen again, exactly as registration does it.
          cardVerificationRequired: plan.cardNowRequired,
          stripePaymentIntentId: null,
          cardVerifiedAt: null,
          cardRefundedAt: null,
        },
      });
      declineCounterReset = guardian.declineCount > 0;
      const to = plan.newGuardian?.email.trim().toLowerCase() ?? guardian.email;
      emailsToSend.push(() => this.emailService.sendGuardianConsentEmail(to, token, user.displayName));
    } else if (plan.kind === 'create') {
      const { token, tokenHash } = newGuardianToken();
      await tx.guardian.create({
        data: {
          minorUserId: userId,
          name: plan.guardian.name.trim(),
          email: plan.guardian.email.trim().toLowerCase(),
          relationship: buildStoredGuardianRelationship(plan.guardian.relationship, plan.guardian.relationshipOther),
          cardVerificationRequired: plan.cardNowRequired,
          consentTokenHash: tokenHash,
          consentTokenExpiresAt: computeConsentTokenExpiresAt(this.config),
        },
      });
      const to = plan.guardian.email.trim().toLowerCase();
      emailsToSend.push(() => this.emailService.sendGuardianConsentEmail(to, token, user.displayName));
    } else if (plan.kind === 'cancel' && guardian) {
      // The account is now an adult: the open request's link must stop working.
      // The row and its history are KEPT (Decision Log #349); status stays
      // 'pending', which is inert for a non-minor because every sweep and
      // refusal path skips non-minors (#349). Token replaced and expired.
      await tx.guardian.update({
        where: { id: guardian.id },
        data: {
          // A hash nobody holds the token for: the link stops working at once.
          consentTokenHash: newGuardianToken().tokenHash,
          consentTokenExpiresAt: now,
          incorrectDetailsReportedAt: null,
        },
      });
    } else if (guardian && incorrectDetailsFlagCleared) {
      await tx.guardian.update({ where: { id: guardian.id }, data: { incorrectDetailsReportedAt: null } });
    }

    // Audit entry: admin, target, reason, old tier, new tier, timestamp
    // (createdAt). Never a DOB value.
    await tx.adminActionLog.create({
      data: {
        adminId,
        action: ADMIN_ACTION_LOG_ACTIONS.USER_DOB_CORRECTED,
        targetType: ADMIN_ACTION_LOG_TARGET_TYPES.USER,
        targetId: userId,
        notes:
          `${auditPrefix}age_tier ${tierBefore} -> ${tierAfter}; guardian_request=${plan.outcome}; ` +
          `decline_counter_reset=${declineCounterReset}; incorrect_details_flag_cleared=${incorrectDetailsFlagCleared}; ` +
          `reason=${reason}`,
      },
    });

    return {
      result: {
        status: 'applied',
        userId,
        ageTierBefore: tierBefore,
        ageTierAfter: tierAfter,
        guardianRequest: plan.outcome,
        declineCounterReset,
        incorrectDetailsFlagCleared,
        childDetailsRestricted: false,
      },
      emails: emailsToSend,
    };
  }

  // The tier-change rules (Decision Log #395 B4; #390). Pure.
  //
  //   tier unchanged ................. nothing to cancel or restart.
  //   tier changed, now an ADULT ..... an open (pending) request is CANCELLED.
  //   tier changed, still/now a MINOR:
  //     account on the deletion path . left alone (skipped_pending_deletion).
  //     no Guardian row ............... a new one is CREATED -- guardian details
  //                                     are required (nobody to ask otherwise).
  //     request pending or declined ... RESTARTED (in flight, or reopenable).
  //     consent CONFIRMED ............. restarted only if that consent can no
  //                                     longer stand: the account was an adult
  //                                     (consent was given about different age
  //                                     facts) or the corrected age now needs the
  //                                     card step the guardian never completed.
  //                                     Otherwise KEPT: the guardian approved the
  //                                     child and a minor-to-minor correction
  //                                     does not undo that. (An adopted default,
  //                                     veto-able: #395 B4 speaks only of an
  //                                     "in-flight" request.)
  private decideGuardianPlan(input: {
    tierBefore: AgeTier;
    tierAfter: AgeTier;
    accountStatus: string;
    guardian: {
      consentStatus: string;
      cardVerifiedAt: Date | null;
      cardRefundedAt: Date | null;
    } | null;
    cardNowRequired: boolean;
    guardianDetails: CorrectDobDto['guardian'];
    userEmail: string;
  }): GuardianPlan {
    const { tierBefore, tierAfter, accountStatus, guardian, cardNowRequired, guardianDetails, userEmail } = input;

    if (tierBefore === tierAfter) return { kind: 'none', outcome: 'unchanged' };

    if (tierAfter === 'adult') {
      return guardian && guardian.consentStatus === 'pending'
        ? { kind: 'cancel', outcome: 'cancelled' }
        : { kind: 'none', outcome: 'unchanged' };
    }

    // From here the corrected age is a minor tier.
    if (accountStatus === 'pending_deletion') return { kind: 'none', outcome: 'skipped_pending_deletion' };

    const checkNewGuardian = (g: GuardianInput): void => {
      if (g.email.trim().toLowerCase() === userEmail.trim().toLowerCase()) {
        throw new BadRequestException("The guardian email can't be the user's own email address.");
      }
    };

    if (!guardian) {
      if (!guardianDetails) {
        throw new BadRequestException(
          'This correction makes the account a minor and no guardian is on file. Provide guardian name, email and relationship.',
        );
      }
      checkNewGuardian(guardianDetails);
      return { kind: 'create', outcome: 'created', cardNowRequired, guardian: guardianDetails };
    }

    if (guardian.consentStatus === 'confirmed') {
      const consentCannotStand = tierBefore === 'adult' || (cardNowRequired && !guardian.cardVerifiedAt);
      if (!consentCannotStand) return { kind: 'none', outcome: 'kept_confirmed' };
    }

    // A completed-but-unrefunded charge cannot be cleared without orphaning it
    // (CardRefundRetrySweepService finds it by these fields) -- same refusal
    // changeGuardianEmail makes.
    if (guardian.cardVerifiedAt && !guardian.cardRefundedAt) {
      throw new ConflictException(
        'A card verification for the current guardian is still being settled. Try the correction again in a little while.',
      );
    }

    if (guardianDetails) checkNewGuardian(guardianDetails);
    return { kind: 'restart', outcome: 'restarted', cardNowRequired, newGuardian: guardianDetails };
  }
}
