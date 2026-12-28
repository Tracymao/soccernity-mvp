// The in-app `moderation_decision` notification: what its payloadRefId holds, what GET /notifications may say about
// it, and which rows its reader must never see. Kept here, beside the writers, so the two sides cannot drift.
//
// payloadRefId is:
//   "<reportId>"                      written when a report is actioned. The row says what is true of the report NOW,
//                                     so an old row never shows a decision that has since been appealed away.
//   "<reportId>:appeal_upheld"        written when an appeal is decided. That result stays true whatever happens to
//   "<reportId>:appeal_overturned"    the report later, so it is stored on the row.
//
// Nothing about a report is returned but the reader's side and the outcome: never the reason, the category, admin
// notes, either person's identity or what was reported.
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AppealDecision, REPORT_ACTIONS, ReportAction } from './moderation.constants';

export const MODERATION_DECISION_NOTIFICATION_TYPE = 'moderation_decision';

export type ModerationNoticeSide = 'reporter' | 'reported';
export type ModerationNoticeAppealOutcome = `appeal_${AppealDecision}`;
// under_review: an appeal reopened the report and no new decision has been made yet.
export type ModerationNoticeOutcome = ReportAction | ModerationNoticeAppealOutcome | 'under_review';

export interface ModerationNotice {
  side: ModerationNoticeSide;
  outcome: ModerationNoticeOutcome;
}

export interface ModerationNoticeReport {
  reporterId: string | null;
  status: string;
  actionTaken: string | null;
}

export function appealNoticeRef(reportId: string, decision: AppealDecision): string {
  return `${reportId}:appeal_${decision}`;
}

// Report ids are UUIDs (no colon), so the first colon is unambiguous.
export function parseModerationNoticeRef(ref: string): { reportId: string; appeal: ModerationNoticeAppealOutcome | null } {
  const i = ref.indexOf(':');
  if (i === -1) return { reportId: ref, appeal: null };
  const suffix = ref.slice(i + 1);
  const appeal = suffix === 'appeal_upheld' || suffix === 'appeal_overturned' ? suffix : null;
  return { reportId: ref.slice(0, i), appeal };
}

// `report` is undefined once the report has been removed (report retention): an action row then has nothing to say.
export function resolveModerationNotice(
  ref: string,
  readerId: string,
  report: ModerationNoticeReport | undefined,
): ModerationNotice | null {
  const { appeal } = parseModerationNoticeRef(ref);
  // Only the reported person can appeal, so only they are sent the result.
  if (appeal) return { side: 'reported', outcome: appeal };
  if (!report) return null;
  // Only the reporter and the reported person are ever sent one, so "not the reporter" is the reported person. That
  // needs no look at what was reported.
  const side: ModerationNoticeSide = report.reporterId === readerId ? 'reporter' : 'reported';
  if (report.status === 'open') return { side, outcome: 'under_review' };
  const action = REPORT_ACTIONS.find((a) => a === report.actionTaken);
  if (!action || (side === 'reported' && action === 'dismissed')) return null;
  return { side, outcome: action };
}

// The reported person is never told about a dismissed report. Nothing is written for them now; rows written before
// that rule are hidden from every read (list, unread count, mark read, read all). A dismissed report is final
// (status 'reviewed' can be neither actioned again nor appealed), so the report's status is enough to tell.
export async function dismissedReportNoticeFilter(
  prisma: PrismaService,
  userId: string,
): Promise<Prisma.NotificationWhereInput> {
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT DISTINCT r."id"
    FROM "Notification" n JOIN "Report" r ON r."id" = n."payloadRefId"
    WHERE n."userId" = ${userId} AND n."type" = ${MODERATION_DECISION_NOTIFICATION_TYPE}
      AND r."status" = 'reviewed' AND r."reporterId" IS DISTINCT FROM ${userId}`;
  if (rows.length === 0) return {};
  return { NOT: { type: MODERATION_DECISION_NOTIFICATION_TYPE, payloadRefId: { in: rows.map((r) => r.id) } } };
}
