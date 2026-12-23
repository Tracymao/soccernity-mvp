import { ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, Optional, UnauthorizedException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as Sentry from '@sentry/nestjs';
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
import { roleMeetsGate } from '../admin/guards/admin-role-access';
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

// What a role change or a deactivation answers: the updated row plus whether the target's sessions were ended. The change is
// committed before sessions are ended; if the session store (Redis) cannot be reached the change STANDS, `sessionsEnded` is
// false and `warning` says so. The target is still locked out at once, because every admin request re-reads the account's
// role and status from the database (AdminTokenService.verifyActiveAccessToken); only the early end of their refresh
// tokens is missing. `sessionsEnded` is absent when no session needed ending (a role set to the role it already had,
// a reactivation).
export const SESSIONS_NOT_ENDED_WARNING =
  'The change was saved, but the sessions of this account could not be ended just now. The account is still blocked from acting on its very next request.';
export type AdminStaffChangeResult = AdminStaffListItem & { sessionsEnded?: boolean; warning?: string };

// The three vetting columns, cleared together. Written in the SAME update as a deactivation or a role change, so there is
// never a moment with a deactivated or re-roled account that is still marked as child-safety vetted. Vetting is granted
// again by hand (PATCH /admin/users/:id/child-safety-vetting) after a reactivation; nothing restores it.
const VETTING_CLEARED = { childSafetyVetted: false, vettedAt: null, vettedByAdminId: null } as const;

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
    // A cheap early refusal with the role the guard just read; the authoritative check is the one inside the transaction.
    this.assertMayManage(callerRole, undefined, dto.role);
    const email = dto.email.trim().toLowerCase();

    const existing = await this.prisma.adminUser.findUnique({ where: { email }, select: { id: true } });
    if (existing) {
      throw new ConflictException('An admin account with this email already exists.');
    }

    const generated = dto.temporaryPassword === undefined;
    const password = dto.temporaryPassword ?? randomBytes(12).toString('base64url');
    // Hashed BEFORE the transaction: argon2 is slow and the transaction holds row locks.
    const passwordHash = await this.passwordService.hash(password);

    let created: AdminStaffListItem;
    try {
      created = await this.prisma.$transaction(async (tx) => {
        // The caller's CURRENT role and status, in the same transaction as the write (never the token's claim).
        const caller = await this.lockAndLoadCaller(tx, callerAdminId);
        this.assertMayManage(caller.role, undefined, dto.role);
        const row = toStaffItem(
          await tx.adminUser.create({
            data: { email, fullName: dto.fullName.trim(), role: dto.role, passwordHash },
            select: ADMIN_STAFF_SELECT,
          }),
        );
        await this.adminActionLogService.record(
          callerAdminId,
          ADMIN_ACTION_LOG_ACTIONS.ADMIN_USER_CREATED,
          ADMIN_ACTION_LOG_TARGET_TYPES.ADMIN_USER,
          row.id,
          `role=${dto.role}`,
          tx,
        );
        return row;
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('An admin account with this email already exists.');
      }
      throw err;
    }

    this.logger.log(`Admin ${callerAdminId} created admin ${created.id} with role '${dto.role}'.`);

    // B-069: tell the new admin their account exists. The email carries NO password (the creating superadmin gives
    // it to them separately: the generated one is returned once below, or they chose it). Never awaited; sent after
    // the commit, so a rolled-back creation never emails anyone.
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

  // GET /admin/staff/:id. The name alone (the email where no name is set), for one account of any status.
  async getStaffDisplayName(id: string): Promise<{ id: string; displayName: string }> {
    const row = await this.prisma.adminUser.findUnique({ where: { id }, select: { id: true, fullName: true, email: true } });
    if (!row) throw new NotFoundException('Staff account not found.');
    return { id: row.id, displayName: row.fullName.trim() || row.email };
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
  ): Promise<AdminStaffChangeResult> {
    // The caller's and the target's roles are read INSIDE the transaction that writes (never taken from the request or the
    // token), and the write only applies while the target's role is still the one just read, so a concurrent role change
    // cannot slip an admin or superadmin target past the rule. The audit row is written in the same transaction.
    const { updated, roleChanged } = await this.prisma.$transaction(async (tx) => {
      const caller = await this.lockAndLoadCaller(tx, callerAdminId);
      const target = await this.assertAdminExists(targetAdminId, tx);
      this.assertMayManage(caller.role, target.role, dto.role);

      if (target.role === 'superadmin' && dto.role !== 'superadmin') {
        await this.assertNotLastActiveSuperadmin(
          targetAdminId,
          'Cannot change this role: it belongs to the last active superadmin account.',
          tx,
        );
      }

      // A role that really changes clears child-safety vetting in the same write: vetting was granted for the old role and
      // is granted again by hand for the new one.
      const roleChanged = dto.role !== target.role;
      const updated = toStaffItem(
        await this.writeGuardedByRole(tx, targetAdminId, target.role, {
          role: dto.role,
          ...(roleChanged ? VETTING_CLEARED : {}),
        }),
      );
      await this.adminActionLogService.record(
        callerAdminId,
        ADMIN_ACTION_LOG_ACTIONS.ADMIN_ROLE_CHANGED,
        ADMIN_ACTION_LOG_TARGET_TYPES.ADMIN_USER,
        targetAdminId,
        `role=${dto.role}${roleChanged && target.childSafetyVetted ? ';vetting_cleared' : ''}`,
        tx,
      );
      return { updated, roleChanged };
    });

    this.logger.log(`Admin ${callerAdminId} set admin ${targetAdminId}'s role to '${dto.role}'.`);

    // Every session of the target ends once the new role is committed: their existing tokens and refresh tokens would
    // otherwise keep working until they expire. (Their next request is refused or re-roled at once anyway, because every
    // admin request reads the role from the database; ending the sessions also stops the refresh tokens.)
    return roleChanged ? { ...updated, ...(await this.endSessionsOf(targetAdminId)) } : updated;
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
  ): Promise<AdminStaffChangeResult> {
    // The same fresh, in-transaction reads, role-guarded write and in-transaction audit row as updateAdminRole. A
    // deactivation also clears child-safety vetting in the same update; a reactivation never restores it.
    const updated = await this.prisma.$transaction(async (tx) => {
      const caller = await this.lockAndLoadCaller(tx, callerAdminId);
      const target = await this.assertAdminExists(targetAdminId, tx);
      this.assertMayManage(caller.role, target.role);

      if (target.role === 'superadmin' && target.accountStatus === 'active' && dto.status !== 'active') {
        await this.assertNotLastActiveSuperadmin(
          targetAdminId,
          'Cannot deactivate this account: it belongs to the last active superadmin account.',
          tx,
        );
      }

      const deactivating = dto.status === 'deactivated';
      const row = toStaffItem(
        await this.writeGuardedByRole(tx, targetAdminId, target.role, {
          accountStatus: dto.status,
          ...(deactivating ? VETTING_CLEARED : {}),
        }),
      );
      await this.adminActionLogService.record(
        callerAdminId,
        ADMIN_ACTION_LOG_ACTIONS.ADMIN_ACCOUNT_STATUS_UPDATED,
        ADMIN_ACTION_LOG_TARGET_TYPES.ADMIN_USER,
        targetAdminId,
        `status=${dto.status}${deactivating && target.childSafetyVetted ? ';vetting_cleared' : ''}`,
        tx,
      );
      return row;
    });

    this.logger.log(`Admin ${callerAdminId} set admin ${targetAdminId}'s accountStatus to '${dto.status}'.`);

    if (dto.status === 'deactivated') {
      // Blocking future logins is meaningless if the target's current, still-valid tokens keep working — the exact
      // reasoning AuthService.deactivateAccount / AdminUsersService.updateUserStatus's own `suspended` branch already
      // document for their own resources. The deactivation is committed first and is never undone by a failure here.
      return { ...updated, ...(await this.endSessionsOf(targetAdminId)) };
    }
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
      // TRN-4A2: read the CALLER's and the target's roles again INSIDE the transaction that clears the two-factor; a
      // refusal here rolls the clearing back, so a role change between the read above and the write cannot get an admin
      // target through, and a caller who is no longer an active admin of the needed role cannot finish the reset. (No row
      // lock here: the clearing has already locked the target, and a second lock order could deadlock with a role change.)
      const caller = await this.loadCaller(tx, callerAdminId);
      const fresh = await this.assertAdminExists(targetAdminId, tx);
      this.assertMayManage(caller.role, fresh.role);
      await this.adminActionLogService.record(
        callerAdminId,
        ADMIN_ACTION_LOG_ACTIONS.ADMIN_TWO_FACTOR_RESET,
        ADMIN_ACTION_LOG_TARGET_TYPES.ADMIN_USER,
        targetAdminId,
        'sessions_ended',
        tx,
      );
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
  // `_callerRole` is the role the guard just read; it is not used: the authoritative caller read is the one inside the
  // transaction below.
  async sendPasswordResetLink(targetAdminId: string, callerAdminId: string, _callerRole: string): Promise<{ sent: true }> {
    if (targetAdminId === callerAdminId) {
      throw new ConflictException({
        statusCode: 409,
        error: 'Conflict',
        code: 'cannot_reset_own_password',
        message: 'You cannot send yourself a reset link. Use Change password in your own settings.',
      });
    }
    // The checks and the audit row are one transaction: the caller's and the target's CURRENT roles and status are read in
    // it, and the "requested" row commits with them. The token, the rate limits and the email come AFTER the commit
    // (Redis and the mail provider cannot join a database transaction): so a request that passed the checks is on the
    // audit trail even if the email then fails.
    const target = await this.prisma.$transaction(async (tx) => {
      const caller = await this.lockAndLoadCaller(tx, callerAdminId);
      const found = await tx.adminUser.findUnique({
        where: { id: targetAdminId },
        select: { id: true, role: true, accountStatus: true, email: true, fullName: true },
      });
      if (!found || found.accountStatus === 'removed') throw new NotFoundException('Admin account not found');
      this.assertMayManage(caller.role, found.role);
      if (found.accountStatus !== 'active') {
        throw new ConflictException({
          statusCode: 409,
          error: 'Conflict',
          code: 'staff_account_not_active',
          message: 'This account is deactivated. Reactivate it before sending a reset link.',
        });
      }
      await this.adminActionLogService.record(
        callerAdminId,
        ADMIN_ACTION_LOG_ACTIONS.ADMIN_STAFF_PASSWORD_RESET_REQUESTED,
        ADMIN_ACTION_LOG_TARGET_TYPES.ADMIN_USER,
        targetAdminId,
        undefined,
        tx,
      );
      return found;
    });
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
    // next to it), so the narrower rule is enforced here, before anything is read, with the role the guard just read; the
    // authoritative check is the caller's CURRENT role, read inside the transaction below.
    if (callerRole !== 'superadmin') throw this.removeNotAllowed();
    if (targetAdminId === callerAdminId) {
      throw new ConflictException('You cannot remove your own account. Ask another super admin to do it.');
    }

    await this.prisma.$transaction(async (tx) => {
      const caller = await this.lockAndLoadCaller(tx, callerAdminId, true);
      if (caller.role !== 'superadmin') throw this.removeNotAllowed();
      const target = await this.assertAdminExists(targetAdminId, tx, true);
      this.assertMayManage(caller.role, target.role);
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
      await this.adminActionLogService.record(
        callerAdminId,
        ADMIN_ACTION_LOG_ACTIONS.ADMIN_STAFF_REMOVED,
        ADMIN_ACTION_LOG_TARGET_TYPES.ADMIN_USER,
        targetAdminId,
        'staff_removed',
        tx,
      );
    });

    // Ends every access and refresh token of the removed account (after the commit, like the status endpoint).
    await this.adminTokenService.revokeAllSessionsForAdmin(targetAdminId);
    this.logger.log(`Admin ${callerAdminId} removed staff account ${targetAdminId}.`);
    return { id: targetAdminId, removed: true };
  }

  private removeNotAllowed(): ForbiddenException {
    return new ForbiddenException({
      statusCode: 403,
      error: 'Forbidden',
      code: 'superadmin_only',
      message: 'Only a super admin can remove a staff account.',
    });
  }

  // Ends every session of `adminId` AFTER the change that called for it has committed. Never throws: if the session store
  // (Redis) cannot be reached the committed change stands, the failure is logged and reported (not swallowed), and the
  // result says the sessions were not ended so the response can say so. The account is still blocked on its next request
  // by the per-request database read in AdminTokenService.verifyActiveAccessToken.
  private async endSessionsOf(adminId: string): Promise<{ sessionsEnded: boolean; warning?: string }> {
    try {
      await this.adminTokenService.revokeAllSessionsForAdmin(adminId);
      return { sessionsEnded: true };
    } catch (err) {
      this.logger.error(`Could not end the sessions of admin ${adminId} after a committed change: ${(err as Error)?.message ?? err}`);
      try {
        Sentry.captureException(err, { tags: { session_revocation: 'admin_end_failed' } });
      } catch {
        // Reporting must never break a request.
      }
      return { sessionsEnded: false, warning: SESSIONS_NOT_ENDED_WARNING };
    }
  }

  // Shared by updateAdminRole (demoting), updateAdminStatus (deactivating) and removeStaff —
  // all are, from this guard's point of view, the same question: "would this
  // leave zero active superadmins able to reach this very endpoint again?"
  // Deactivated superadmin accounts do not count toward "remaining"
  // (AdminAuthService.login() already refuses them), and the target itself is
  // always excluded so a genuinely sole superadmin cannot act on themselves
  // either.
  //
  // RACE-SAFE: callers run this INSIDE their transaction, after
  // lockAndLoadCaller has taken a row lock (SELECT ... FOR UPDATE) on every
  // active superadmin row. Two simultaneous changes that would each leave one
  // superadmin therefore queue on that lock; the second one counts after the
  // first has committed and is refused.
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
    data: Prisma.AdminUserUncheckedUpdateInput,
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
  ): Promise<{ id: string; role: string; accountStatus: string; childSafetyVetted: boolean }> {
    const admin = await db.adminUser.findUnique({
      where: { id },
      select: { id: true, role: true, accountStatus: true, childSafetyVetted: true },
    });
    if (!admin || (!allowRemoved && admin.accountStatus === 'removed')) {
      throw new NotFoundException('Admin account not found');
    }
    return admin;
  }

  // The CALLER, read from the database inside the transaction that makes the change; the role in the token or the request
  // is never used for the decision. An account that is missing, deactivated or removed gets the same 401 as an invalid
  // token; one whose current role no longer reaches these routes gets the existing coded 403 `superadmin_only`.
  // `requireSuperadmin` is for the routes that stay with the superadmin alone (removal): the `admin` role does not pass.
  private async loadCaller(
    db: Pick<TransactionClient, 'adminUser'>,
    callerAdminId: string,
    requireSuperadmin = false,
  ): Promise<{ id: string; role: string }> {
    const caller = await db.adminUser.findUnique({
      where: { id: callerAdminId },
      select: { id: true, role: true, accountStatus: true },
    });
    return this.assertCallerStillAuthorised(caller, requireSuperadmin);
  }

  // loadCaller, plus a row lock. ONE statement locks (SELECT ... FOR UPDATE, rows taken in id order, so two such
  // transactions can never wait on each other in a cycle) the caller's own row AND every active superadmin row, and returns
  // them. That gives, in one step:
  //  - the caller's current role and status, which cannot change underneath this transaction (a concurrent demotion or
  //    deactivation of the caller waits for it);
  //  - the lock the last-active-superadmin check needs before it counts (assertNotLastActiveSuperadmin).
  // The cost is that any other write to one of those few rows (a superadmin's own password change, for instance) waits for
  // this transaction, which is short; admin traffic is tiny. This is a row lock, not serializable isolation with a retry:
  // chosen because it is deterministic (no retry loop, no spurious failure to explain to a user).
  private async lockAndLoadCaller(
    tx: Pick<TransactionClient, '$queryRaw'>,
    callerAdminId: string,
    requireSuperadmin = false,
  ): Promise<{ id: string; role: string }> {
    const rows = await tx.$queryRaw<Array<{ id: string; role: string; accountStatus: string }>>`
      SELECT "id", "role", "accountStatus" FROM "AdminUser"
      WHERE "id" = ${callerAdminId} OR ("role" = 'superadmin' AND "accountStatus" = 'active')
      ORDER BY "id"
      FOR UPDATE`;
    const caller = rows.find((r) => r.id === callerAdminId) ?? null;
    return this.assertCallerStillAuthorised(caller, requireSuperadmin);
  }

  private assertCallerStillAuthorised(
    caller: { id: string; role: string; accountStatus: string } | null,
    requireSuperadmin: boolean,
  ): { id: string; role: string } {
    if (!caller || caller.accountStatus !== 'active') {
      throw new UnauthorizedException('Invalid or expired admin access token');
    }
    // The staff routes name `superadmin`, which the `admin` role inherits (roleMeetsGate); removal does not inherit it.
    if (!roleMeetsGate(caller.role, ['superadmin'], requireSuperadmin)) {
      throw requireSuperadmin
        ? this.removeNotAllowed()
        : new ForbiddenException({
            statusCode: 403,
            error: 'Forbidden',
            code: 'superadmin_only',
            message: 'Only a super admin can create, change, deactivate or reset an admin or super admin account.',
          });
    }
    return { id: caller.id, role: caller.role };
  }
}
