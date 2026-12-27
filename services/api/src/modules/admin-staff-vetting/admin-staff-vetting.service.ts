import { ConflictException, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AdminActionLogService } from '../admin-action-log/admin-action-log.service';
import {
  ADMIN_ACTION_LOG_ACTIONS,
  ADMIN_ACTION_LOG_TARGET_TYPES,
} from '../admin-action-log/admin-action-log.constants';
import { TransactionClient } from '../two-factor/two-factor.repository';
import { SetChildSafetyVettingDto } from './dto/set-child-safety-vetting.dto';

// The audit note of the one-time first grant: a superadmin vetting themselves because no active superadmin is vetted yet.
export const FIRST_GRANT_AUDIT_NOTE = 'first_grant';

// GET-free, PATCH-only response shape for this route — an explicit
// allowlist, never a spread of the raw Prisma AdminUser row (never leak
// passwordHash), same discipline admin-response.mapper.ts's toAdminSummary
// and admin-users.service.ts's USER_LIST_SELECT already apply for their
// own resources. Includes the three vetting fields this endpoint exists
// to write — deliberately NOT folded into admin-response.mapper.ts's
// shared AdminSummary shape, which backs GET/PATCH /admin/profile (a
// different resource — "my own profile" vs. "another admin's vetting
// record") and has no reason to grow vetting-specific fields for every
// caller of it.
const ADMIN_STAFF_VETTING_SELECT = {
  id: true,
  email: true,
  fullName: true,
  role: true,
  childSafetyVetted: true,
  vettedAt: true,
  vettedByAdminId: true,
} as const;

export interface AdminStaffVettingSummary {
  id: string;
  email: string;
  fullName: string;
  role: string;
  childSafetyVetted: boolean;
  vettedAt: Date | null;
  vettedByAdminId: string | null;
}

// PATCH /admin/users/:id/child-safety-vetting — the application half of
// AdminUser.childSafetyVetted (see that field's own schema comment: "a
// real safeguarding gap this schema previously had no way to represent
// at all... no application code reads or writes any of these three
// fields yet"). This is that application code.
//
// Deliberately its own top-level module, not folded into AdminModule
// (which stays scoped to Admin Console account/auth/profile — a
// self-service concern, per Decision Log #54/admin/README.md) or into
// AdminUsersModule (which manages platform User accounts, a completely
// different resource that happens to share the `/admin/users` URL
// prefix — see this module's own README for the disclosed naming
// overlap). This service only ever reads/writes AdminUser.
@Injectable()
export class AdminStaffVettingService {
  constructor(
    private readonly prisma: PrismaService,
    // feat/admin-action-log — see AdminActionLogService's own header
    // comment. Called INSIDE the transaction that writes the vetting record, with the CALLING superadmin as adminId and
    // the TARGET admin as targetId (the same caller-vs-target distinction setChildSafetyVetting's own
    // vettedAt/vettedByAdminId already draw).
    private readonly adminActionLogService: AdminActionLogService,
  ) {}

  // -------------------------------------------------------------------
  // Sets or unsets childSafetyVetted on the TARGET admin (:id — the
  // subject of the vetting decision, NOT the caller, who is a superadmin
  // acting on someone else's record, with the one first-grant exception below).
  //
  // vettedAt/vettedByAdminId are written together with childSafetyVetted,
  // not independently settable:
  //   - dto.childSafetyVetted === true  -> vettedAt = now(),
  //     vettedByAdminId = the CALLING superadmin's id (a fresh record of
  //     who most recently confirmed this and when).
  //   - dto.childSafetyVetted === false -> vettedAt = null,
  //     vettedByAdminId = null (a disclosed judgment call: unsetting
  //     clears the record rather than preserving who last vetted the
  //     admin before it was revoked — this schema has no separate
  //     "un-vetted by / un-vetted at" pair to record that action
  //     against, and Report's own reviewedByAdminId/appealReviewedByAdminId
  //     fields establish the precedent that this model only tracks the
  //     MOST RECENT state of an admin-recorded decision, not a full
  //     history of it).
  //
  // THE RULES (all checked inside one transaction, with the caller's and the target's CURRENT rows read in it):
  //  - The caller must be an ACTIVE superadmin right now (read from the database, never the token): otherwise 401 (not an
  //    active admin) or 403 `superadmin_only`.
  //  - A superadmin cannot GRANT vetting to themselves: a grant needs a DIFFERENT active superadmin. The one exception is
  //    the first grant: when no active superadmin is vetted at all, a superadmin may vet themselves once, and the audit row
  //    says `first_grant`. (Once they are vetted the condition is false, so it cannot repeat.) Withdrawing one's own
  //    vetting is allowed.
  //  - A grant for an account that is not active is refused (409): vetting is cleared when an account is deactivated or
  //    changes role and must be granted again after a reactivation, so it may not be granted while deactivated.
  //  - The update and its audit row commit together.
  // The superadmin rows are locked (SELECT ... FOR UPDATE) first, so two simultaneous first grants queue: the second sees
  // the first and is refused.
  // -------------------------------------------------------------------
  async setChildSafetyVetting(
    targetAdminId: string,
    callerAdminId: string,
    dto: SetChildSafetyVettingDto,
  ): Promise<AdminStaffVettingSummary> {
    return this.prisma.$transaction(async (tx) => {
      const caller = await this.lockAndLoadSuperadminCaller(tx, callerAdminId);

      const target = await tx.adminUser.findUnique({
        where: { id: targetAdminId },
        select: { id: true, accountStatus: true },
      });
      // A removed account is gone for every route (Decision Log #864), this one included.
      if (!target || target.accountStatus === 'removed') {
        throw new NotFoundException('Admin account not found');
      }

      let notes = `childSafetyVetted=${dto.childSafetyVetted}`;
      if (dto.childSafetyVetted) {
        if (target.accountStatus !== 'active') {
          throw new ConflictException({
            statusCode: 409,
            error: 'Conflict',
            code: 'staff_account_not_active',
            message: 'This account is deactivated. Reactivate it before recording child-safety vetting.',
          });
        }
        if (targetAdminId === caller.id) {
          const vettedSuperadmins = await tx.adminUser.count({
            where: { role: 'superadmin', accountStatus: 'active', childSafetyVetted: true },
          });
          if (vettedSuperadmins > 0) {
            throw new ForbiddenException({
              statusCode: 403,
              error: 'Forbidden',
              code: 'cannot_vet_self',
              message: 'You cannot record your own child-safety vetting. Another super admin must do it.',
            });
          }
          notes = FIRST_GRANT_AUDIT_NOTE;
        }
      }

      const updated = await tx.adminUser.update({
        where: { id: targetAdminId },
        data: {
          childSafetyVetted: dto.childSafetyVetted,
          vettedAt: dto.childSafetyVetted ? new Date() : null,
          vettedByAdminId: dto.childSafetyVetted ? callerAdminId : null,
        },
        select: ADMIN_STAFF_VETTING_SELECT,
      });

      await this.adminActionLogService.record(
        callerAdminId,
        ADMIN_ACTION_LOG_ACTIONS.ADMIN_CHILD_SAFETY_VETTING_UPDATED,
        ADMIN_ACTION_LOG_TARGET_TYPES.ADMIN_USER,
        targetAdminId,
        notes,
        tx,
      );

      return updated;
    });
  }

  // Locks (FOR UPDATE, in id order) the caller's own row and every active superadmin row, and returns the caller only if
  // they are an active superadmin RIGHT NOW. The route is @SuperadminOnly(), which the `admin` role does not pass either.
  private async lockAndLoadSuperadminCaller(
    tx: Pick<TransactionClient, '$queryRaw'>,
    callerAdminId: string,
  ): Promise<{ id: string; role: string }> {
    const rows = await tx.$queryRaw<Array<{ id: string; role: string; accountStatus: string }>>`
      SELECT "id", "role", "accountStatus" FROM "AdminUser"
      WHERE "id" = ${callerAdminId} OR ("role" = 'superadmin' AND "accountStatus" = 'active')
      ORDER BY "id"
      FOR UPDATE`;
    const caller = rows.find((r) => r.id === callerAdminId);
    if (!caller || caller.accountStatus !== 'active') {
      throw new UnauthorizedException('Invalid or expired admin access token');
    }
    if (caller.role !== 'superadmin') {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'Forbidden',
        code: 'superadmin_only',
        message: 'Only a super admin can record child-safety vetting.',
      });
    }
    return { id: caller.id, role: caller.role };
  }
}
