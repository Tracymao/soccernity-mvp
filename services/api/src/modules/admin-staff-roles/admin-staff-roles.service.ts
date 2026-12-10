import { ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import { PasswordService } from '../auth/password/password.service';
import { RegistrationEmailService } from '../auth/registration/email/registration-email.service';
import { buildWebAppLink } from '../auth/registration/email/web-app-link.util';
import { firstNameOf } from '../account-emails/account-email.service';
import { AdminActionLogService } from '../admin-action-log/admin-action-log.service';
import { AdminPasswordResetService } from './admin-password-reset.service';
import {
  ADMIN_ACTION_LOG_ACTIONS,
  ADMIN_ACTION_LOG_TARGET_TYPES,
} from '../admin-action-log/admin-action-log.constants';
import { AdminTokenService } from '../admin/token/admin-token.service';
import { TWO_FACTOR_NOT_ENABLED_CODE } from '../two-factor/two-factor.constants';
import { TwoFactorService } from '../two-factor/two-factor.service';
import { TransactionClient } from '../two-factor/two-factor.repository';
import {
  ADMIN_ROLE_EMAIL_DETAILS,
  FORMER_STAFF_NAME,
  ADMIN_STAFF_ROLES_DEFAULT_PAGE_SIZE,
  ADMIN_STAFF_ROLES_MAX_PAGE_SIZE,
} from './admin-staff-roles.constants';
import { mayActOnStaffRole, mayAssignStaffRole, StaffActionsAllowed, staffActionsAllowed } from './admin-staff-roles.rules';
import { decodeAdminStaffRolesCursor, encodeAdminStaffRolesCursor } from './cursor.util';
import { CreateAdminStaffDto } from './dto/create-admin-staff.dto';
import { ListStaffQueryDto } from './dto/list-staff-query.dto';
import { UpdateAdminRoleDto } from './dto/update-admin-role.dto';
import { UpdateAdminStatusDto } from './dto/update-admin-status.dto';

// GET /admin/staff and PATCH /admin/staff/:id/role response shape — an
// explicit allowlist, never a spread of the raw Prisma AdminUser row:
// never leak passwordHash. Same discipline admin-response.mapper.ts's
// toAdminSummary, admin-users.service.ts's USER_LIST_SELECT, and
// admin-staff-vetting.service.ts's ADMIN_STAFF_VETTING_SELECT already
// apply for their own resources. accountStatus/createdAt included for
// the roster view even though this module never writes either —
// SettingsRolesPage.tsx's own sample table shows Name + Role, and a
// future real conversion of that screen will want to know whether a
// listed admin is still an active account.
//
// `childSafetyVetted`/`vettedAt`/`vettedByAdminId` were added here as a
// small, deliberate extension of this SAME select (no new route, no
// schema change — the three columns already existed) when
// SettingsRolesPage.tsx/RoleFormPages.tsx's EditRolePage were converted
// to real data: the vetting record has no GET of its own anywhere
// (AdminStaffVettingModule is PATCH-only, by design — see that module's
// README), so without also surfacing it here the Edit view would have no
// way to render a real "vetted / not vetted" toggle for another admin —
// only a write-and-hope one. This does NOT touch
// `PATCH /admin/users/:id/child-safety-vetting` (PR 3) at all; that
// endpoint's own response already carries all three fields, and writing
// through it here keeps the roster in sync for free (`updateAdminRole`'s
// own Prisma `update` reads back the same, now-wider, select).
const ADMIN_STAFF_SELECT = {
  id: true,
  email: true,
  fullName: true,
  role: true,
  accountStatus: true,
  createdAt: true,
  childSafetyVetted: true,
  vettedAt: true,
  vettedByAdminId: true,
  // backend/two-factor-api-codes: read only to derive `twoFactorEnabled`; never returned. The secret and backup-code
  // columns are not selected at all, so nothing is decrypted and there is no per-row query.
  totpEnabledAt: true,
} as const;

type AdminStaffRow = Prisma.AdminUserGetPayload<{ select: typeof ADMIN_STAFF_SELECT }>;

// Every response of this controller is for the superadmin and the admin only (class-level AdminRolesGuard), so
// `twoFactorEnabled` is returned to those two roles only by construction.
export type AdminStaffListItem = Omit<AdminStaffRow, 'totpEnabledAt'> & { twoFactorEnabled: boolean };

// TRN-4A2 (Decision Log #803): a list row also says which management actions the CALLER may take on it, so the Console
// does not have to guess. A hint only: the server enforces every rule again on each request.
// `removeBlockedReason` (Decision Log #864): why DELETE /admin/staff/:id would be refused for this row on a state basis, so the
// Console can hide the button and say why. 'self' = the caller's own row; 'last_superadmin' = no other active superadmin.
export type StaffRemoveBlockedReason = 'self' | 'last_superadmin' | null;
export type AdminStaffListRow = AdminStaffListItem & {
  actionsAllowed: StaffActionsAllowed;
  removeBlockedReason: StaffRemoveBlockedReason;
};

function toStaffItem(row: AdminStaffRow): AdminStaffListItem {
  const { totpEnabledAt, ...rest } = row;
  return { ...rest, twoFactorEnabled: Boolean(totpEnabledAt) };
}

export interface AdminStaffListPage {
  items: AdminStaffListRow[];
  nextCursor: string | null;
}

// Build Plan Section 4.8 (Admin Service) — the AdminUser role-management
// slice apps/admin's Settings/Roles screens were built as a disclosed
// stub for (Decision Log #191/#250/#302: "there is no admin
// role-management endpoint"). This module is that endpoint.
//
// GET /admin/staff and PATCH /admin/staff/:id/role are both
// AdminRolesGuard('superadmin') ONLY — a deliberate divergence from
// every other Section 4.8 module's own moderator+superadmin GET split
// (ModerationModule/AdminUsersModule/AdminContentModule all admit a
// second role for reads). Deciding who else is trusted to see the full
// admin/moderator/superadmin roster and its exact role assignments is,
// like child-safety vetting (AdminStaffVettingModule's own reasoning),
// a step above ordinary moderation access — an editor or moderator has
// no task anywhere in this codebase that depends on seeing this list,
// unlike GET /admin/users (platform Users), which a moderator genuinely
// needs to do their own job. See README.md for the full reasoning.
@Injectable()
export class AdminStaffRolesService {
  private readonly logger = new Logger(AdminStaffRolesService.name);

  constructor(
    private readonly prisma: PrismaService,
    // feat/admin-action-log — see AdminActionLogService's own header
    // comment. Called after each successful role write, with the CALLING
    // superadmin as adminId and the TARGET admin as targetId — the same
    // caller-vs-target distinction AdminStaffVettingService's own
    // vettedAt/vettedByAdminId already draw.
    private readonly adminActionLogService: AdminActionLogService,
    // Same argon2id wrapper AdminAuthService uses for login and
    // change-password (exported by AdminAuthFoundationModule).
    private readonly passwordService: PasswordService,
    // feat/admin-staff-status — updateAdminStatus revokes every existing
    // admin session on a deactivation, the same "blocking future logins
    // is meaningless if current tokens keep working" reasoning
    // AuthService.deactivateAccount / AdminUsersService.updateUserStatus's
    // own `suspended` branch already apply for their resources. Already
    // exported by AdminAuthFoundationModule (this module's own import),
    // so no new module wiring is needed for this.
    private readonly adminTokenService: AdminTokenService,
    // backend/b086-two-factor (B-270): resetAdmin() clears the target's secret fields and backup codes.
    private readonly twoFactor: TwoFactorService,
    // backend/b069-transactional-emails (B-069): the "account created" email. @Optional(): absent = nothing is
    // sent. Fire-and-log; it never fails or delays the creation.
    @Optional() private readonly emailService?: RegistrationEmailService,
    @Optional() private readonly config?: ConfigService,
    // TRN-4O1: the staff password-reset link. Always wired by AdminStaffRolesModule; optional in the signature only so the
    // older specs, which build this service by hand with five arguments, keep compiling unchanged.
    @Optional() private readonly passwordReset?: AdminPasswordResetService,
  ) {}

  // -------------------------------------------------------------------
  // POST /admin/staff (Decision Log #191). Provisions a new AdminUser.
  //
  // PASSWORD CONVENTION: none existed for admin-created accounts �
  // PasswordResetService is User-only (User table, User token store), and
  // nothing else in the codebase creates an AdminUser. So this follows
  // the simplest safe shape: a temporary password (admin-supplied, or
  // generated and returned ONCE here) that the new admin is expected to
  // replace via the existing POST /admin/auth/change-password. There is
  // no "must change on first login" flag � AdminUser has no such column
  // and adding one is a schema change beyond this task; flagged in the
  // README. The generated password is never logged or written to the
  // action log.
  //
  // Email is trimmed + lower-cased, matching AdminAuthService.login(),
  // which lower-cases the lookup. A duplicate is a clean 409 (pre-check
  // plus a P2002 backstop for the race).
  // -------------------------------------------------------------------
  async createStaff(
    callerAdminId: string,
    callerRole: string,
    dto: CreateAdminStaffDto,
  ): Promise<AdminStaffListItem & { temporaryPassword?: string }> {
    this.assertMayManage(callerRole, undefined, dto.role);
    const email = dto.email.trim().toLowerCase();

    const existing = await this.prisma.adminUser.findUnique({ where: { email }, select: { id: true } });
    if (existing) {
      throw new ConflictException('An admin account with this email already exists.');
    }

    const generated = dto.temporaryPassword === undefined;
    const password = dto.temporaryPassword ?? randomBytes(12).toString('base64url');
    const passwordHash = await this.passwordService.hash(password);

    let created: AdminStaffListItem;
    try {
      created = toStaffItem(await this.prisma.adminUser.create({
        data: { email, fullName: dto.fullName.trim(), role: dto.role, passwordHash },
        select: ADMIN_STAFF_SELECT,
      }));
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('An admin account with this email already exists.');
      }
      throw err;
    }

    this.logger.log(`Admin ${callerAdminId} created admin ${created.id} with role '${dto.role}'.`);
    await this.adminActionLogService.record(
      callerAdminId,
      ADMIN_ACTION_LOG_ACTIONS.ADMIN_USER_CREATED,
      ADMIN_ACTION_LOG_TARGET_TYPES.ADMIN_USER,
      created.id,
      `role=${dto.role}`,
    );

    // B-069: tell the new admin their account exists. The email carries NO password (the creating superadmin gives
    // it to them separately: the generated one is returned once below, or they chose it). Never awaited.
    this.sendAccountCreatedEmail(created);

    return generated ? { ...created, temporaryPassword: password } : created;
  }

  // B-069. Fire-and-log: a missing provider, an unusable ADMIN_APP_BASE_URL (the email is then sent without the
  // sign-in link) or a send failure never touches the creation that already committed. `twoFactorRequired` is
  // read from the same switch the admin sign-in uses, so the email never promises a set-up step that is off.
  private sendAccountCreatedEmail(created: AdminStaffListItem): void {
    if (!this.emailService) return;
    try {
      const details = ADMIN_ROLE_EMAIL_DETAILS[created.role as keyof typeof ADMIN_ROLE_EMAIL_DETAILS];
      if (!details) return;
      const link = buildWebAppLink(this.config?.get<string>('ADMIN_APP_BASE_URL'), '/login', {});
      void this.emailService
        .sendStaffAccountCreatedEmail(
          created.email,
          firstNameOf(created.fullName),
          details.label,
          details.sentence,
          link,
          this.twoFactor.isAdminEnforced(),
        )
        .catch((err: Error) =>
          this.logger.warn(`Could not send the account-created email for admin ${created.id}: ${err.message}`),
        );
    } catch (err) {
      this.logger.warn(`Could not send the account-created email for admin ${created.id}: ${(err as Error).message}`);
    }
  }

  // -------------------------------------------------------------------
  // GET /admin/staff. Keyset-paginated, newest-first, one optional
  // exact-match `role` filter (Section 5.5 discipline — same shape as
  // AdminUsersService.listUsers' own `status` filter).
  // -------------------------------------------------------------------
  async listStaff(query: ListStaffQueryDto, caller: { id: string; role: string }): Promise<AdminStaffListPage> {
    const limit = Math.min(query.limit ?? ADMIN_STAFF_ROLES_DEFAULT_PAGE_SIZE, ADMIN_STAFF_ROLES_MAX_PAGE_SIZE);

    // A removed account (Decision Log #864) is never listed.
    const conditions: Prisma.AdminUserWhereInput[] = [{ accountStatus: { not: 'removed' } }];
    if (query.role) {
      conditions.push({ role: query.role });
    }
    if (query.cursor) {
      const cursor = decodeAdminStaffRolesCursor(query.cursor);
      conditions.push({
        OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } }],
      });
    }

    const where: Prisma.AdminUserWhereInput = conditions.length > 0 ? { AND: conditions } : {};

    const rows = await this.prisma.adminUser.findMany({
      where,
      select: ADMIN_STAFF_SELECT,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    // One extra COUNT, only when the page holds an active superadmin (a row the last-superadmin guard could apply to).
    const hasActiveSuperadmin = page.some((r) => r.role === 'superadmin' && r.accountStatus === 'active');
    const activeSuperadmins = hasActiveSuperadmin
      ? await this.prisma.adminUser.count({ where: { role: 'superadmin', accountStatus: 'active' } })
      : null;
    const items = page.map((row): AdminStaffListRow => {
      const item = toStaffItem(row);
      const removeBlockedReason: StaffRemoveBlockedReason =
        item.id === caller.id
          ? 'self'
          : item.role === 'superadmin' && item.accountStatus === 'active' && activeSuperadmins === 1
            ? 'last_superadmin'
            : null;
      return { ...item, actionsAllowed: staffActionsAllowed(caller, { id: item.id, role: item.role, accountStatus: item.accountStatus }), removeBlockedReason };
    });
    const last = items[items.length - 1];
    const nextCursor = hasMore && last ? encodeAdminStaffRolesCursor({ createdAt: last.createdAt, id: last.id }) : null;

    return { items, nextCursor };
  }

  // -------------------------------------------------------------------
  // PATCH /admin/staff/:id/role. Writes ONLY AdminUser.role — see
  // UpdateAdminRoleDto's own comment for why every other AdminUser field
  // is out of scope here. No self-role-change restriction is imposed
  // (mirrors AdminStaffVettingService.setChildSafetyVetting's own
  // "nothing in the task brief asked for this to be blocked" precedent):
  // a superadmin may change their own role, including demoting
  // themselves — with one guard below.
  //
  // THE ONE SAFETY GUARD THIS ENDPOINT ADDS BEYOND THE LITERAL TASK ASK,
  // disclosed rather than silently built in: demoting the LAST remaining
  // active superadmin is rejected with a 409. There is no self-service
  // admin/moderator registration endpoint (Decision Log #191) and no
  // "promote to superadmin" recovery path other than this same PATCH —
  // so if every active superadmin ever demoted themselves (or each
  // other), no one could ever call this endpoint again, and recovering
  // would require the same direct-DB-insert Decision Log #191 already
  // requires for account creation. A single COUNT query, checked only
  // when the TARGET's *current* role is superadmin and the *new* role
  // is not, prevents that one irreversible mistake. Deactivated
  // superadmin accounts do not count toward "remaining" (they cannot
  // log in, so cannot exercise this endpoint anyway).
  // -------------------------------------------------------------------
  async updateAdminRole(
    targetAdminId: string,
    callerAdminId: string,
    callerRole: string,
    dto: UpdateAdminRoleDto,
  ): Promise<AdminStaffListItem> {
    // TRN-4A2: the target's role is read INSIDE the transaction that writes, and the write only applies while that role is
    // still the one just read, so a concurrent role change cannot slip an admin or superadmin target past the rule.
    const updated = await this.prisma.$transaction(async (tx) => {
      const target = await this.assertAdminExists(targetAdminId, tx);
      this.assertMayManage(callerRole, target.role, dto.role);

      if (target.role === 'superadmin' && dto.role !== 'superadmin') {
        await this.assertNotLastActiveSuperadmin(
          targetAdminId,
          'Cannot change this role: it belongs to the last active superadmin account.',
          tx,
        );
      }

      return toStaffItem(
        await this.writeGuardedByRole(tx, targetAdminId, target.role, { role: dto.role }),
      );
    });

    this.logger.log(`Admin ${callerAdminId} set admin ${targetAdminId}'s role to '${dto.role}'.`);
    await this.adminActionLogService.record(
      callerAdminId,
      ADMIN_ACTION_LOG_ACTIONS.ADMIN_ROLE_CHANGED,
      ADMIN_ACTION_LOG_TARGET_TYPES.ADMIN_USER,
      targetAdminId,
      `role=${dto.role}`,
    );

    return updated;
  }

  // -------------------------------------------------------------------
  // PATCH /admin/staff/:id/status (feat/admin-staff-status, Decision Log
  // #193). Writes ONLY AdminUser.accountStatus — the same narrow-scope
  // precedent updateAdminRole already sets for `role`. `AdminUser.
  // accountStatus` existed from `sprint-2/admin-console-account-entity`
  // onward with no endpoint that ever wrote it (Decision Log #193's own
  // text: "it exists so a future superadmin-facing 'suspend this
  // admin/moderator' action can instantly block login... but nothing here
  // builds that action") — this is that action.
  //
  // No restriction on moving ANY admin into `active` or `deactivated`
  // from whatever their current status is — mirrors
  // AdminUsersService.updateUserStatus's own "this is a moderation
  // action, not constrained by a self-service state machine" reasoning
  // (there IS no self-service accountStatus write for AdminUser at all,
  // unlike User's deactivate/reactivate pair, so there is no self-service
  // state machine to even collide with here).
  //
  // THE ONE SAFETY GUARD THIS ENDPOINT ADDS, disclosed rather than
  // silently built in, mirroring updateAdminRole's own last-active-
  // superadmin guard exactly: deactivating the LAST remaining active
  // superadmin is rejected with a 409, for the identical reason a
  // demotion is — a deactivated admin cannot authenticate
  // (AdminAuthService.login() already checks accountStatus), so
  // deactivating the sole active superadmin would make PATCH
  // /admin/staff/:id/status itself permanently unreachable, the same
  // irrecoverable lockout updateAdminRole's guard already prevents on
  // the role-change side.
  //
  // A deactivation additionally revokes every existing session for the
  // TARGET admin — see adminTokenService's own constructor comment above
  // for why. Reactivating does NOT re-issue anything; the admin simply
  // logs in again.
  // -------------------------------------------------------------------
  async updateAdminStatus(
    targetAdminId: string,
    callerAdminId: string,
    callerRole: string,
    dto: UpdateAdminStatusDto,
  ): Promise<AdminStaffListItem> {
    // TRN-4A2: the same fresh, in-transaction read and role-guarded write as updateAdminRole.
    const updated = await this.prisma.$transaction(async (tx) => {
      const target = await this.assertAdminExists(targetAdminId, tx);
      this.assertMayManage(callerRole, target.role);

      if (target.role === 'superadmin' && target.accountStatus === 'active' && dto.status !== 'active') {
        await this.assertNotLastActiveSuperadmin(
          targetAdminId,
          'Cannot deactivate this account: it belongs to the last active superadmin account.',
          tx,
        );
      }

      return toStaffItem(
        await this.writeGuardedByRole(tx, targetAdminId, target.role, { accountStatus: dto.status }),
      );
    });

    if (dto.status === 'deactivated') {
      // Blocking future logins is meaningless if the target's current,
      // still-valid tokens keep working — the exact reasoning
      // AuthService.deactivateAccount / AdminUsersService.updateUserStatus's
      // own `suspended` branch already document for their own resources.
      await this.adminTokenService.revokeAllSessionsForAdmin(targetAdminId);
    }

    this.logger.log(`Admin ${callerAdminId} set admin ${targetAdminId}'s accountStatus to '${dto.status}'.`);
    await this.adminActionLogService.record(
      callerAdminId,
      ADMIN_ACTION_LOG_ACTIONS.ADMIN_ACCOUNT_STATUS_UPDATED,
      ADMIN_ACTION_LOG_TARGET_TYPES.ADMIN_USER,
      targetAdminId,
      `status=${dto.status}`,
    );

    return updated;
  }

  // -------------------------------------------------------------------
  // POST /admin/staff/:id/two-factor/reset (backend/b086-two-factor, B-270; Decision Log #446). Another superadmin
  // clears the TARGET admin's authenticator-app two-factor: the encrypted secret, the enrolment time, the replay
  // step and every backup code, in ONE transaction together with the audit-log row; then every session of the
  // target is ended. With ADMIN_2FA_ENFORCED = "true" the target must enrol again at their next sign-in.
  //
  // Nobody can reset their OWN: refused with 403 BEFORE anything is read. (A signed-in admin who has lost their
  // device uses a backup code, or asks a peer; the last remaining superadmin uses the documented database step,
  // docs/admin-two-factor-recovery.md.) Resetting an admin who has no two-factor is a 409, not a silent success: it
  // would write an audit row for an action that changed nothing. No email is sent (adopted default, veto-able).
  // -------------------------------------------------------------------
  async resetTwoFactor(
    targetAdminId: string,
    callerAdminId: string,
    callerRole: string,
  ): Promise<{ id: string; twoFactorEnabled: false }> {
    if (targetAdminId === callerAdminId) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'Forbidden',
        code: 'cannot_reset_own_two_factor',
        message: 'You cannot reset your own two-factor authentication. Another superadmin must do it.',
      });
    }
    // Refused BEFORE the "not enabled" 409, whatever the target's two-factor state, so the route order never leaks it.
    const resetTarget = await this.assertAdminExists(targetAdminId);
    this.assertMayManage(callerRole, resetTarget.role);

    const wasReset = await this.twoFactor.resetAdmin(targetAdminId, async (tx) => {
      // TRN-4A2: read the target's role again INSIDE the transaction that clears the two-factor; a refusal here rolls the
      // clearing back, so a role change between the read above and the write cannot get an admin target through.
      const fresh = await this.assertAdminExists(targetAdminId, tx);
      this.assertMayManage(callerRole, fresh.role);
      await tx.adminActionLog.create({
        data: {
          adminId: callerAdminId,
          action: ADMIN_ACTION_LOG_ACTIONS.ADMIN_TWO_FACTOR_RESET,
          targetType: ADMIN_ACTION_LOG_TARGET_TYPES.ADMIN_USER,
          targetId: targetAdminId,
          notes: 'sessions_ended',
        },
      });
    });
    if (!wasReset) {
      throw new ConflictException({
        statusCode: 409,
        error: 'Conflict',
        code: TWO_FACTOR_NOT_ENABLED_CODE,
        message: 'This admin does not have two-factor authentication turned on.',
      });
    }

    // Ends every session of the target: a reset that left a signed-in session alive would not be a reset.
    await this.adminTokenService.revokeAllSessionsForAdmin(targetAdminId);
    this.logger.log(`Admin ${callerAdminId} reset admin ${targetAdminId}'s two-factor authentication.`);
    return { id: targetAdminId, twoFactorEnabled: false };
  }

  // -------------------------------------------------------------------
  // POST /admin/staff/:id/password-reset (TRN-4O1; founder-approved 2026-12-10). A superadmin sends a staff member a one-time
  // "set a new password" link, to that member's OWN email address. Nobody but the recipient ever sees the link or a password:
  // the response is `{ sent: true }` and nothing else, and neither the log nor the action log holds the token.
  //
  // Authority is the same rule as creating and managing staff (assertMayManage, Decision Log #803): a superadmin may do it for
  // any role; an admin only for editor, moderator and tournament coordinator accounts; anyone else is refused 403
  // `superadmin_only`. Refused with no side effect: yourself (409, use Change password), an unknown or removed account (404),
  // a deactivated account (409). Rate limits are charged only after those checks pass (see AuthLimitsService).
  // -------------------------------------------------------------------
  async sendPasswordResetLink(targetAdminId: string, callerAdminId: string, callerRole: string): Promise<{ sent: true }> {
    if (targetAdminId === callerAdminId) {
      throw new ConflictException({
        statusCode: 409,
        error: 'Conflict',
        code: 'cannot_reset_own_password',
        message: 'You cannot send yourself a reset link. Use Change password in your own settings.',
      });
    }
    const target = await this.prisma.adminUser.findUnique({
      where: { id: targetAdminId },
      select: { id: true, role: true, accountStatus: true, email: true, fullName: true },
    });
    if (!target || target.accountStatus === 'removed') throw new NotFoundException('Admin account not found');
    this.assertMayManage(callerRole, target.role);
    if (target.accountStatus !== 'active') {
      throw new ConflictException({
        statusCode: 409,
        error: 'Conflict',
        code: 'staff_account_not_active',
        message: 'This account is deactivated. Reactivate it before sending a reset link.',
      });
    }
    if (!this.passwordReset) throw new Error('AdminPasswordResetService is not wired');
    await this.passwordReset.sendLink(callerAdminId, target);
    return { sent: true };
  }

  // -------------------------------------------------------------------
  // DELETE /admin/staff/:id (sprint-6/admin-remove-staff-account, Decision Log #864; founder 2026-12-09). Removes a staff
  // account and KEEPS the history. The row is not deleted: every AdminUser reference (articles, reports, holds, enquiries,
  // tournaments, guardian notices, audit log) is RESTRICT. In ONE transaction the row is anonymised (name becomes
  // FORMER_STAFF_NAME, a unique non-deliverable placeholder email so the real address can be a new staff account later, no
  // phone, an unusable password hash, no two-factor secret or backup codes), marked accountStatus 'removed' with removedAt
  // and removedByAdminId, and one audit row is written. Every session is then ended. The vetting fact and date stay (a
  // safeguarding record; AdminUser holds no vetting notes). The schema holds no moderation claim, review assignment or
  // coordinator assignment keyed to an admin, so nothing needs releasing. No email is sent; there is no way back.
  // Refused with no side effect: yourself (409), an account already removed (409), the last active superadmin (409), an
  // unknown id (404).
  // -------------------------------------------------------------------
  async removeStaff(targetAdminId: string, callerAdminId: string, callerRole: string): Promise<{ id: string; removed: true }> {
    // Founder 2026-12-09: removal is for a superadmin ONLY. AdminRolesGuard('superadmin') also admits the `admin` role (ranked
    // next to it), so the narrower rule is enforced here, before anything is read.
    if (callerRole !== 'superadmin') {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'Forbidden',
        code: 'superadmin_only',
        message: 'Only a super admin can remove a staff account.',
      });
    }
    if (targetAdminId === callerAdminId) {
      throw new ConflictException('You cannot remove your own account. Ask another super admin to do it.');
    }

    await this.prisma.$transaction(async (tx) => {
      const target = await this.assertAdminExists(targetAdminId, tx, true);
      this.assertMayManage(callerRole, target.role);
      if (target.accountStatus === 'removed') {
        throw new ConflictException('This account has already been removed.');
      }
      if (target.role === 'superadmin' && target.accountStatus === 'active') {
        await this.assertNotLastActiveSuperadmin(
          targetAdminId,
          'Cannot remove this account: it belongs to the last active super admin.',
          tx,
        );
      }

      try {
        await tx.adminUser.update({
          // Compare-and-swap on role and "not removed": a concurrent change or removal gives P2025 below.
          where: { id: targetAdminId, role: target.role, accountStatus: { not: 'removed' } },
          data: {
            accountStatus: 'removed',
            removedAt: new Date(),
            removedByAdminId: callerAdminId,
            fullName: FORMER_STAFF_NAME,
            email: `removed-${targetAdminId}@removed.invalid`,
            phone: null,
            // Not a valid argon2 string: PasswordService.verify() returns false for it, so no password ever matches.
            passwordHash: '!removed',
            totpSecretEncrypted: null,
            totpEnabledAt: null,
            totpLastUsedStep: null,
          },
        });
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
          throw new ConflictException('This account was changed by someone else just now. Reload the list and try again.');
        }
        throw err;
      }
      await tx.adminBackupCode.deleteMany({ where: { adminId: targetAdminId } });
      await tx.adminActionLog.create({
        data: {
          adminId: callerAdminId,
          action: ADMIN_ACTION_LOG_ACTIONS.ADMIN_STAFF_REMOVED,
          targetType: ADMIN_ACTION_LOG_TARGET_TYPES.ADMIN_USER,
          targetId: targetAdminId,
          notes: 'staff_removed',
        },
      });
    });

    // Ends every access and refresh token of the removed account (after the commit, like the status endpoint).
    await this.adminTokenService.revokeAllSessionsForAdmin(targetAdminId);
    this.logger.log(`Admin ${callerAdminId} removed staff account ${targetAdminId}.`);
    return { id: targetAdminId, removed: true };
  }

  // Shared by updateAdminRole (demoting) and updateAdminStatus
  // (deactivating) — both are, from this guard's point of view, the same
  // question: "would this leave zero active superadmins able to reach
  // this very endpoint again?" The COUNT query's shape is unchanged from
  // updateAdminRole's original inline version — deactivated superadmin
  // accounts do not count toward "remaining" (AdminAuthService.login()
  // already refuses them), and the target itself is always excluded so a
  // genuinely sole superadmin cannot act on themselves either.
  private async assertNotLastActiveSuperadmin(
    targetAdminId: string,
    message: string,
    db: Pick<TransactionClient, 'adminUser'> = this.prisma,
  ): Promise<void> {
    const remainingActiveSuperadmins = await db.adminUser.count({
      where: { role: 'superadmin', accountStatus: 'active', id: { not: targetAdminId } },
    });
    if (remainingActiveSuperadmins === 0) {
      throw new ConflictException(message);
    }
  }

  /**
   * TRN-4A2 (Decision Log #803, founder-decided): only a superadmin may create, promote to, change, deactivate, reactivate or
   * reset the two-factor of an `admin` or `superadmin` account. The `admin` role is an equal of the superadmin, so it manages
   * `editor`, `moderator` and `tournament_coordinator` accounts only. `targetRole` is the account's CURRENT role (read fresh from
   * the database by the caller of this method, never from the request or the token); `newRole` is the role being created or
   * assigned. One coded 403, `superadmin_only`, for every refusal. The rule itself lives in admin-staff-roles.rules.ts, where the
   * list route's `actionsAllowed` hint reads it too.
   */
  private assertMayManage(callerRole: string, targetRole?: string, newRole?: string): void {
    const allowed =
      (targetRole === undefined || mayActOnStaffRole(callerRole, targetRole)) &&
      (newRole === undefined || mayAssignStaffRole(callerRole, newRole));
    if (!allowed) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'Forbidden',
        code: 'superadmin_only',
        message: 'Only a super admin can create, change, deactivate or reset an admin or super admin account.',
      });
    }
  }

  // The write of a role or a status change, applied only while the target still has the role the rule was checked against
  // (a compare-and-swap on `role`). If the role moved in between, nothing is written and the caller is told to retry.
  private async writeGuardedByRole(
    tx: Pick<TransactionClient, 'adminUser'>,
    targetAdminId: string,
    checkedRole: string,
    data: Prisma.AdminUserUpdateInput,
  ): Promise<AdminStaffRow> {
    try {
      return await tx.adminUser.update({
        where: { id: targetAdminId, role: checkedRole },
        data,
        select: ADMIN_STAFF_SELECT,
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
        throw new ConflictException('This account was changed by someone else just now. Reload the list and try again.');
      }
      throw err;
    }
  }

  private async assertAdminExists(
    id: string,
    db: Pick<TransactionClient, 'adminUser'> = this.prisma,
    // A removed account (Decision Log #864) is gone for every route except the removal itself, which says so plainly.
    allowRemoved = false,
  ): Promise<{ id: string; role: string; accountStatus: string }> {
    const admin = await db.adminUser.findUnique({
      where: { id },
      select: { id: true, role: true, accountStatus: true },
    });
    if (!admin || (!allowRemoved && admin.accountStatus === 'removed')) {
      throw new NotFoundException('Admin account not found');
    }
    return admin;
  }
}
