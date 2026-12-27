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
// record() takes an OPTIONAL transaction client. Every admin change passes the client of the transaction that makes the
// change, so the change and its audit row commit or roll back TOGETHER: there is no state with a change and no row. The
// few call sites that omit it cannot share a transaction with the change (it is made by an outside service: an email, a
// storage object, a search of data that changes nothing) and say so where they call. Failures here are NOT swallowed the way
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

  // READ rows: one row per item a staff member was shown or issued a link to, written BEFORE the response goes out so a
  // read that cannot be recorded is not shown. No notes, ever: the row says THAT it was read, never what was read or why.
  async recordReads(
    adminId: string,
    action: string,
    targets: ReadonlyArray<{ targetType: string; targetId: string }>,
    tx?: Pick<PrismaService, 'adminActionLog'>,
  ): Promise<void> {
    if (targets.length === 0) return;
    await (tx ?? this.prisma).adminActionLog.createMany({
      data: targets.map((t) => ({ adminId, action, targetType: t.targetType, targetId: t.targetId, notes: null })),
    });
  }
}
