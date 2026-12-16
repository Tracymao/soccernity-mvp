import { Injectable } from '@nestjs/common';
import { AdminActionLog } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

// What record() needs from a transaction client (the callback argument of prisma.$transaction).
export type AdminActionLogDb = Pick<PrismaService, 'adminActionLog'>;

// AdminActionLog (see that model's own schema.prisma comment) — a
// general-purpose, append-only audit trail of admin/moderator actions,
// distinct from Report's own reviewedByAdminId/actionTaken/appeal fields,
// which record ONLY the moderation-decision lifecycle of one specific
// Report. This service is the ONE place in the codebase that writes to
// AdminActionLog — see README.md for the full list of call sites and
// the action/targetType values each one uses (moderation.constants.ts's
// ADMIN_ACTION_LOG_ACTIONS / ADMIN_ACTION_LOG_TARGET_TYPES equivalent,
// admin-action-log.constants.ts).
//
// record() takes an OPTIONAL transaction client. Staff-management actions (create, role change, status change, two-factor
// reset, password-reset request, removal, child-safety vetting) pass the client of the transaction that makes the change,
// so the change and its audit row commit or roll back TOGETHER: there is no state with a change and no row. Other call
// sites (the moderation actions) omit it and write after their own transaction has committed: for those, a crash in the
// narrow window between the two could in theory leave a real state change with no matching log row, but never the
// reverse (a log row for an action that never actually happened). Failures here are NOT swallowed the way
// RegistrationEmailService's own fire-and-forget sends are — an audit-log write failing is itself a
// safeguarding-relevant signal, so it propagates and fails the calling request loudly (and, given a transaction client,
// rolls the whole change back) rather than being logged-and-ignored.
@Injectable()
export class AdminActionLogService {
  constructor(private readonly prisma: PrismaService) {}

  async record(
    adminId: string,
    action: string,
    targetType: string,
    targetId: string,
    notes?: string,
    // The transaction client of the change this row audits. Omitted: written on its own connection.
    tx?: AdminActionLogDb,
  ): Promise<AdminActionLog> {
    return (tx ?? this.prisma).adminActionLog.create({
      data: { adminId, action, targetType, targetId, notes: notes ?? null },
    });
  }
}
