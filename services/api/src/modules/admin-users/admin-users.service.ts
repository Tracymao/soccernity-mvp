import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AccountDeletionSweepService, resolveHeldInvestigationAlertDays } from '../account-deletion/account-deletion-sweep.service';
import { resolveHoldRuleConfig } from '../account-hold/account-hold.config';
import { findActiveAccountHold, findInvolvedReports, isLiveMinorReport } from '../account-hold/account-hold.rules';
import { AdminActionLogService } from '../admin-action-log/admin-action-log.service';
import {
  ADMIN_ACTION_LOG_ACTIONS,
  ADMIN_ACTION_LOG_TARGET_TYPES,
} from '../admin-action-log/admin-action-log.constants';
import { TokenService } from '../auth/token/token.service';
import { assertAdminChildSafetyVetted } from '../moderation/child-safety-vetting.util';
import { GuardianSecurityNoticeService } from '../guardian-security-notice/guardian-security-notice.service';
import { AccountSuspensionService } from '../account-suspension/account-suspension.service';
import {
  ACCOUNT_HOLD_ACTIVE_CODE,
  ACCOUNT_SAFETY_BUSINESS_OPEN_CODE,
  ADMIN_USERS_DEFAULT_PAGE_SIZE,
  ADMIN_USERS_MAX_PAGE_SIZE,
  SUSPENSION_REASON_CATEGORY_NOT_APPLICABLE_CODE,
  SUSPENSION_REASON_CATEGORY_REQUIRED_CODE,
} from './admin-users.constants';
import { decodeAdminUsersCursor, encodeAdminUsersCursor } from './cursor.util';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';

// GET /admin/users response shape — lean, list-appropriate columns only
// (Section 5.5's low-bandwidth discipline, the same reasoning
// ARTICLE_LIST_SELECT/CLUB_SELECT/GROUP_SELECT already follow).
// Admins see BOTH the real displayName and the optional username (added by
// profile/username-column-and-display-convention) -- the admin console is not
// an "other user" surface, so no publicName resolution here.
const USER_LIST_SELECT = {
  id: true,
  displayName: true,
  username: true,
  email: true,
  accountStatus: true,
  createdAt: true,
} as const;

// B-029: how many open incorrect-details reports one read returns before
// reporting truncation. Open reports are rare; this is a safety cap.
const INCORRECT_DETAILS_LIST_CAP = 200;

export type UserListItem = Prisma.UserGetPayload<{ select: typeof USER_LIST_SELECT }>;

export interface UserListPage {
  items: UserListItem[];
  nextCursor: string | null;
}

export type UpdateUserStatusResult = { deleted: true; id: string } | { deleted: false; user: UserListItem };

// Build Plan Section 4.8 (Admin Service) — platform-user management. See
// README.md for the full endpoint table, the role-gating reasoning
// (mirrors ModerationModule's own moderator/superadmin split, not
// AdminContentModule's editor/superadmin one — this is moderation-
// adjacent, not an editor's job), and every Decision Log candidate this
// module surfaces (the GET/PATCH routes beyond Section 4.8's literal
// GET-only line is untrue — see below; the `suspended` schema addition;
// skipping the self-service 30-day delete grace period).
@Injectable()
export class AdminUsersService {
  private readonly logger = new Logger(AdminUsersService.name);

  constructor(
    private readonly prisma: PrismaService,
    // Session revocation on suspend/delete reuses the SAME mechanism
    // AuthService.deactivateAccount/deleteAccount already use for the
    // identical "state changed, kill existing sessions" reasoning — this
    // module never re-implements refresh-token revocation.
    private readonly tokenService: TokenService,
    // Reused directly, per this PR's brief — see updateUserStatus's own
    // comment on the `deleted` branch for the full reasoning on why this
    // is the right reuse (not a parallel deletion implementation).
    private readonly accountDeletionSweepService: AccountDeletionSweepService,
    // feat/admin-action-log — see AdminActionLogService's own header
    // comment. Called after each successful accountStatus write below.
    private readonly adminActionLogService: AdminActionLogService,
    // B-279 (Decision Log #456 A): the guardian of a MINOR is told when Soccernity suspends, reinstates or removes
    // the account. See modules/guardian-security-notice/README.md.
    private readonly guardianNotices: GuardianSecurityNoticeService,
    // B-291 (Decision Log #485): the ONE suspend / reinstate path, shared with ModerationService (a report's
    // user_suspended action and the overturn of its appeal) so the two routes cannot drift.
    private readonly accountSuspension: AccountSuspensionService,
  ) {}

  // GET /admin/users/held-investigations -- accounts whose deletion has
  // been held by an open moderation Report for more than `olderThanDays`
  // (default 90, tunable). Visibility only; no auto-action.
  async listStalledHolds(olderThanDays?: number) {
    const items = await this.accountDeletionSweepService.listStalledHolds(olderThanDays);
    return { thresholdDays: olderThanDays ?? resolveHeldInvestigationAlertDays(), items };
  }

  // -------------------------------------------------------------------
  // B-029 (Decision Log #372): the support side of a guardian's "report
  // incorrect details" flag. The flag itself is written by
  // GuardianConsentService.reportIncorrectDetails (token-credentialed); this
  // is how support SEES the open ones and CLEARS one.
  //
  // The list is deliberately small in what it returns: who, who to contact,
  // when. No date of birth (the guardian is saying it is WRONG, and B-109 is
  // the audited place support reads it), no consent token. Open reports are
  // rare by nature, so it is one capped read, not a paginated feed; the
  // `truncated` flag says so honestly if the cap is ever hit.
  // -------------------------------------------------------------------
  async listIncorrectDetailsReports(adminId: string) {
    // Every row is a child's guardian record (name, email, consent state): child-safety-vetted admins only, the one
    // coded 403 for anyone else.
    await assertAdminChildSafetyVetted(this.prisma, adminId);
    const rows = await this.prisma.guardian.findMany({
      where: { incorrectDetailsReportedAt: { not: null } },
      orderBy: [{ incorrectDetailsReportedAt: 'asc' }, { id: 'asc' }],
      take: INCORRECT_DETAILS_LIST_CAP + 1,
      select: {
        minorUserId: true,
        name: true,
        email: true,
        consentStatus: true,
        incorrectDetailsReportedAt: true,
        minorUser: { select: { displayName: true, accountStatus: true } },
      },
    });
    const truncated = rows.length > INCORRECT_DETAILS_LIST_CAP;
    const shown = truncated ? rows.slice(0, INCORRECT_DETAILS_LIST_CAP) : rows;
    // The list shows each guardian's name and email: one row per guardian shown (no content), written before it is returned.
    await this.adminActionLogService.recordReads(
      adminId,
      ADMIN_ACTION_LOG_ACTIONS.GUARDIAN_DETAILS_VIEWED,
      shown.map((r) => ({ targetType: ADMIN_ACTION_LOG_TARGET_TYPES.USER, targetId: r.minorUserId })),
    );
    const items = shown.map((r) => ({
      userId: r.minorUserId,
      minorDisplayName: r.minorUser.displayName,
      minorAccountStatus: r.minorUser.accountStatus,
      guardianName: r.name,
      guardianEmail: r.email,
      consentStatus: r.consentStatus,
      reportedAt: r.incorrectDetailsReportedAt as Date,
    }));
    return { items, truncated };
  }

  async resolveIncorrectDetailsReport(userId: string, adminId: string): Promise<{ resolved: true }> {
    // Acting on a guardian's report about a child: vetted admins only, checked before anything is read, so the answer
    // does not depend on whether the user or the report exists.
    await assertAdminChildSafetyVetted(this.prisma, adminId);
    // updateMany keyed on the flag being open, so a double-click or two
    // admins racing resolves it once and the loser gets the same 404 as
    // "nothing to resolve" -- and the audit log gets exactly one row.
    // The audit row is written in the same transaction, so the change and its record commit or roll back together.
    await this.prisma.$transaction(async (tx) => {
      const cleared = await tx.guardian.updateMany({
        where: { minorUserId: userId, incorrectDetailsReportedAt: { not: null } },
        data: { incorrectDetailsReportedAt: null },
      });
      if (cleared.count === 0) {
        throw new NotFoundException('No open incorrect-details report for this user');
      }
      await this.adminActionLogService.record(
        adminId,
        ADMIN_ACTION_LOG_ACTIONS.GUARDIAN_INCORRECT_DETAILS_RESOLVED,
        ADMIN_ACTION_LOG_TARGET_TYPES.USER,
        userId,
        undefined,
        tx,
      );
    });
    this.logger.log(`Admin ${adminId} resolved the incorrect-details report for user ${userId}.`);
    return { resolved: true };
  }

  private async assertUserExists(id: string): Promise<{ id: string; isMinor: boolean; accountStatus: string }> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, isMinor: true, accountStatus: true },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return user;
  }

  // -------------------------------------------------------------------
  // GET /admin/users (AdminRolesGuard('moderator', 'superadmin') — see
  // README.md's "who may view" reasoning for why this mirrors
  // ModerationModule's own role split rather than AdminContentModule's).
  // Keyset-paginated, newest-first, one optional exact-match `status`
  // filter (any of the four real accountStatus values).
  // -------------------------------------------------------------------
  async listUsers(query: ListUsersQueryDto): Promise<UserListPage> {
    const limit = Math.min(query.limit ?? ADMIN_USERS_DEFAULT_PAGE_SIZE, ADMIN_USERS_MAX_PAGE_SIZE);

    const conditions: Prisma.UserWhereInput[] = [];
    if (query.status) {
      conditions.push({ accountStatus: query.status });
    }
    if (query.cursor) {
      const cursor = decodeAdminUsersCursor(query.cursor);
      conditions.push({
        OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } }],
      });
    }

    const where: Prisma.UserWhereInput = conditions.length > 0 ? { AND: conditions } : {};

    const rows = await this.prisma.user.findMany({
      where,
      select: USER_LIST_SELECT,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const last = items[items.length - 1];
    const nextCursor = hasMore && last ? encodeAdminUsersCursor({ createdAt: last.createdAt, id: last.id }) : null;

    return { items, nextCursor };
  }

  // -------------------------------------------------------------------
  // PATCH /admin/users/:id (AdminRolesGuard('moderator', 'superadmin')).
  // Three possible actions — see UpdateUserStatusDto/admin-users.constants.ts.
  // No per-status-machine restriction beyond the two real write values,
  // with one exception: an admin may move a user into `active` or
  // `suspended` from whatever their current accountStatus is, EXCEPT that
  // `active` is refused (409, account_deletion_pending, nothing written)
  // for an account whose status is `pending_deletion`. That account is
  // waiting to be deleted: the person cancels the wait by signing in, and
  // a child whose guardian refused consent goes back through the
  // guardian's reinstatement link. Suspending a `pending_deletion` account
  // is allowed and leaves pendingDeletionAt as it is; setting a suspended
  // account that still carries pendingDeletionAt to `active` puts it back
  // to `pending_deletion` with the same date (the 30 days are not
  // restarted), and sends no reinstatement email or guardian notice
  // because the account is not live.
  // -------------------------------------------------------------------
  async updateUserStatus(userId: string, adminId: string, dto: UpdateUserStatusDto): Promise<UpdateUserStatusResult> {
    // B-291 (Decision Log #485): a suspension needs a reason category; any other status must not carry one. Checked
    // before any database work, so the answer never depends on whether the user exists.
    if (dto.status === 'suspended' && !dto.reasonCategory) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'Bad Request',
        code: SUSPENSION_REASON_CATEGORY_REQUIRED_CODE,
        message: 'A reason category is required to suspend an account.',
      });
    }
    if (dto.status !== 'suspended' && dto.reasonCategory !== undefined) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'Bad Request',
        code: SUSPENSION_REASON_CATEGORY_NOT_APPLICABLE_CODE,
        message: 'A reason category can only be sent when suspending an account.',
      });
    }

    const user = await this.assertUserExists(userId);

    // 'deleted' is terminal: the row has been anonymized (Decision Log
    // #341) and its password hash can never authenticate. Letting an
    // admin flip it to active/suspended would resurrect a blank shell.
    if (user.accountStatus === 'deleted') {
      throw new ConflictException('This user has already been deleted and anonymized.');
    }

    if (dto.status === 'deleted') {
      // B-044 (Decision Log #376; veto-able default): an ACTIVE legal hold or bad-faith hold protects the
      // account from this too -- lift the hold first. Report-based holds are still skipped by this route
      // (explicit admin choice, as before). Checked before anything is revoked or changed.
      const adminHold = await findActiveAccountHold(this.prisma, userId, new Date());
      if (adminHold) {
        throw new ConflictException({
          statusCode: 409,
          code: ACCOUNT_HOLD_ACTIVE_CODE,
          holdType: adminHold.type,
          message: `This account is under an active ${adminHold.type === 'legal_hold' ? 'legal hold' : 'bad-faith hold'} and cannot be deleted until the hold is lifted.`,
        });
      }

      // An account with live safety business is not deleted from here: a suspected-illegal item set aside for it, or an
      // open or escalated report about a child that involves it. Close those first. Checked before anything is
      // revoked or changed, like the hold above.
      const live = await this.findLiveSafetyBusiness(userId, new Date());
      if (live.length > 0) {
        throw new ConflictException({
          statusCode: 409,
          error: 'Conflict',
          code: ACCOUNT_SAFETY_BUSINESS_OPEN_CODE,
          reasons: live,
          message:
            'This account has a set-aside item or an open or escalated report about a child that is not yet closed. Resolve those first, then delete the account.',
        });
      }

      // Immediate, admin-triggered anonymization -- deliberately skipping
      // the self-service 30-day grace period (Decision Log #42) and a
      // report-based hold (the admin has explicitly chosen this): a
      // moderation action, not a self-service request. Since Decision
      // Log #341 this is an in-place anonymization, NOT a row DELETE --
      // reuses AccountDeletionSweepService.anonymizeUser, the same
      // primitive the scheduled sweep uses. Sessions are revoked first so
      // a still-live access token stops working immediately.
      await this.tokenService.revokeAllSessionsForUser(userId);
      // B-279: anonymisation deletes the Guardian row (after snapshotting it), so who to tell has to be read BEFORE
      // it runs. null = no notice (adult, no confirmed guardian, lookup failed); prepare() never throws.
      const guardianRecipient = await this.guardianNotices.prepare(userId);
      // The audit row is written inside the anonymisation's own transaction.
      await this.accountDeletionSweepService.anonymizeUser(userId, user.isMinor, undefined, undefined, (tx) =>
        this.adminActionLogService
          .record(
            adminId,
            ADMIN_ACTION_LOG_ACTIONS.USER_STATUS_UPDATED,
            ADMIN_ACTION_LOG_TARGET_TYPES.USER,
            userId,
            `status=${dto.status}`,
            tx,
          )
          .then(() => undefined),
      );
      this.logger.log(`Admin ${adminId} anonymized user ${userId} (immediate, grace period skipped).`);
      if (guardianRecipient) this.guardianNotices.notifyInBackground(userId, 'account_removed', guardianRecipient);
      return { deleted: true, id: userId };
    }

    // B-291: both moves go through AccountSuspensionService -- the same code a report's user_suspended action uses.
    //   suspended -> the status write, then sessions ended, baseline points revoked, the guardian of a minor told
    //                once, and the person emailed (a fixed plain-words reason from the category). An account that is
    //                already suspended is not suspended, emailed or reported to its guardian again, but the admin's
    //                action is still logged below.
    //   active    -> the status write (clearing the stored report link); a lifted SUSPENSION also tells the guardian
    //                once and emails the person. Moving a deactivated account to active is not a safety action and
    //                sends nothing. A pending_deletion account is refused (409). A suspended account that still
    //                carries pendingDeletionAt goes back to pending_deletion with the same date and sends nothing.
    // The rules for which accounts an admin may move into either state are in this method's header comment.
    // The status write and its audit row are one transaction; sessions, points, the guardian notice and the email
    // follow the commit (they cannot be part of a database transaction).
    const recordStatusChange = (tx: Prisma.TransactionClient, notes: string) =>
      this.adminActionLogService.record(
        adminId,
        ADMIN_ACTION_LOG_ACTIONS.USER_STATUS_UPDATED,
        ADMIN_ACTION_LOG_TARGET_TYPES.USER,
        userId,
        notes,
        tx,
      );
    if (dto.status === 'suspended') {
      const applied = await this.prisma.$transaction(async (tx) => {
        const result = await this.accountSuspension.applySuspensionInTx(tx, userId);
        await recordStatusChange(tx, `status=suspended; reasonCategory=${dto.reasonCategory}`);
        return result;
      });
      await this.accountSuspension.completeSuspension(applied, { reasonCategory: dto.reasonCategory });
    } else {
      const applied = await this.prisma.$transaction(async (tx) => {
        const result = await this.accountSuspension.applyReinstatementInTx(tx, userId);
        // The note records the status the account actually ended in when that is not 'active'.
        await recordStatusChange(
          tx,
          result.outcome === 'reinstated_pending_deletion' ? 'status=active; resultingStatus=pending_deletion' : 'status=active',
        );
        return result;
      });
      await this.accountSuspension.completeReinstatement(applied);
    }

    const updated = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: USER_LIST_SELECT });

    this.logger.log(`Admin ${adminId} set user ${userId}'s accountStatus to '${dto.status}'.`);

    return { deleted: false, user: updated };
  }

  // The live safety business that stops an immediate delete: a suspected-illegal item set aside for the person (the
  // uploader), and an open or escalated report that concerns a minor and involves the person (as the reported
  // person, the author of the reported content, or the reporter). Empty = nothing in the way.
  private async findLiveSafetyBusiness(userId: string, now: Date): Promise<Array<'suspected_illegal_item' | 'minor_report'>> {
    const found: Array<'suspected_illegal_item' | 'minor_report'> = [];
    const setAside = await this.prisma.suspectedIllegalMedia.findFirst({
      where: { uploaderId: userId, status: 'set_aside' },
      select: { id: true },
    });
    if (setAside) found.push('suspected_illegal_item');
    const cfg = resolveHoldRuleConfig();
    const reports = await findInvolvedReports(this.prisma, userId);
    if (reports.some((r) => isLiveMinorReport(r, now, cfg))) found.push('minor_report');
    return found;
  }
}
