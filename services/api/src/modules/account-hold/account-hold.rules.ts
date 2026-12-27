import { Prisma } from '@prisma/client';
import { addDays, addUtcMonths, HoldRuleConfig } from './account-hold.config';

// backend/w6-hold-rule-extension (B-044; Decision Log #376, extends #341 / #345).
//
// WHY AN ACCOUNT IS HELD, in one place. Erasure of a pending_deletion account is paused while:
//   open_report    a report involving it is open (or reopened by an overturned appeal);
//   appeal_window  the report was actioned and the appeal window is still running, or an appeal is pending;
//   post_closure   the report closed and the post-closure months have not yet passed;
//   legal_hold     an admin placed a legal hold (until lifted);
//   bad_faith      an admin found the account's report was made in bad faith (for BAD_FAITH_HOLD_MONTHS).
// legal_hold and bad_faith are AccountHold rows ("admin holds": the account is held IN FULL, nothing is
// cleared). The first three are DERIVED from Report ("report holds": the account gets minimised, see
// AccountDeletionSweepService.minimiseHeldUser).
//
// On the SUBJECT side, a report holds a MINOR's account only once a moderator has looked at it, or when it is a
// child-safety concern from a trusted reporter (reportCountsForSubject). Adults and the reporter side are unchanged.

// The report reason category that marks a child-safety concern (moderation.constants.ts REPORT_REASON_CATEGORIES).
const CHILD_SAFETY_REASON_CATEGORY = 'child_safety_concern';

export type ReportHoldType = 'open_report' | 'appeal_window' | 'post_closure';
export type AdminHoldType = 'legal_hold' | 'bad_faith';
export type HoldType = ReportHoldType | AdminHoldType;

export const ADMIN_HOLD_TYPES: readonly AdminHoldType[] = ['legal_hold', 'bad_faith'];
export function isAdminHoldType(t: string): t is AdminHoldType {
  return (ADMIN_HOLD_TYPES as readonly string[]).includes(t);
}

// Strongest first. Used to pick the ONE type reported for an account held by several things at once.
export const HOLD_TYPE_PRECEDENCE: readonly HoldType[] = [
  'legal_hold',
  'bad_faith',
  'open_report',
  'appeal_window',
  'post_closure',
];
export function strongestHoldType(types: readonly HoldType[]): HoldType | null {
  for (const t of HOLD_TYPE_PRECEDENCE) if (types.includes(t)) return t;
  return null;
}

export interface ReportClosureInput {
  status: string;
  appealStatus: string | null;
  reviewedAt: Date | null;
  appealReviewedAt: Date | null;
}

/**
 * THE closure moment of a report, or null while it is not closed. The one predicate the sweep, the
 * stalled-holds list and the appeal-window check all use.
 *   dismissed ('reviewed')                  -> reviewedAt
 *   actioned, no appeal                     -> reviewedAt + the appeal window
 *   actioned, appeal 'upheld'               -> appealReviewedAt
 *   open (incl. reopened by an overturned appeal), actioned with an appeal still pending -> null (not closed)
 * Anything unrecognised, or a closed state missing its timestamp, is null: FAIL SAFE (held).
 */
export function reportClosedAt(r: ReportClosureInput, appealWindowDays: number): Date | null {
  if (r.status === 'reviewed') return r.reviewedAt;
  if (r.status === 'actioned') {
    if (r.appealStatus === null) return r.reviewedAt ? addDays(r.reviewedAt, appealWindowDays) : null;
    if (r.appealStatus === 'upheld') return r.appealReviewedAt;
    return null; // 'pending' (and anything unexpected)
  }
  return null; // 'open' and anything unrecognised
}

/** True once the appeal window of an actioned, un-appealed report has lapsed (`now` is the first lapsed instant). */
export function appealWindowLapsed(reviewedAt: Date, appealWindowDays: number, now: Date): boolean {
  return now.getTime() >= addDays(reviewedAt, appealWindowDays).getTime();
}

export interface InvolvedReport extends ReportClosureInput {
  /** The account is the reporter. */
  isReporter: boolean;
  /** The account is the reported user, or the author of the reported post / comment. */
  isSubject: boolean;
  // The fields below only matter on the SUBJECT side, and only when the subject is a minor. Left out (as older
  // callers and fixtures do), they leave the rule exactly as it was before them.
  /** The account being checked is a minor. */
  subjectIsMinor?: boolean;
  /** A moderator first opened, escalated or actioned this report at this moment (Report.triagedAt). */
  triagedAt?: Date | null;
  /** When the report was made. */
  createdAt?: Date;
  /** The report is a child-safety concern (category child_safety_concern, or flagged as concerning a minor). */
  childSafetyConcern?: boolean;
  /** The report came from a signed-in account (false: a signed-out reporter). */
  reporterSignedIn?: boolean;
  /** The reporter account's email is verified. */
  reporterVerified?: boolean;
  /** When the reporter account was created. */
  reporterCreatedAt?: Date | null;
  /** The report is flagged as concerning a minor (Report.concernsMinor). */
  concernsMinor?: boolean;
  /** When the report was escalated, if it was. */
  escalatedAt?: Date | null;
}

/**
 * A report that concerns a minor and is still live: open (including reopened by an overturned appeal), or escalated and
 * not yet closed (an appeal window still running or an appeal pending counts as not yet closed). The immediate admin
 * delete refuses an account involved in one (either side), until it is closed.
 */
export function isLiveMinorReport(r: InvolvedReport, now: Date, cfg: HoldRuleConfig): boolean {
  // Concerning a minor: flagged so, or about a minor's own account.
  if (!r.concernsMinor && !(r.isSubject && r.subjectIsMinor)) return false;
  if (r.status === 'open') return true;
  if (!r.escalatedAt) return false;
  const closure = reportClosedAt(r, cfg.appealWindowDays);
  return closure === null || now.getTime() < closure.getTime();
}

/**
 * A moderator has looked at the report: it was opened, escalated or actioned (triagedAt), or it already left the
 * `open` state (a decision, or an appeal, can only follow a moderator's action). An overturned appeal puts a report
 * back to `open` but keeps its triagedAt, so it stays triaged.
 */
export function reportIsTriaged(r: InvolvedReport): boolean {
  return Boolean(r.triagedAt) || r.status !== 'open' || r.appealStatus !== null;
}

/**
 * Whether a report counts toward holding the SUBJECT's account. Adults: always (unchanged). A minor:
 *   - a report a moderator has opened or acted on: yes;
 *   - a child-safety concern from a signed-in, email-verified account that was at least `childSafetyMinAccountAgeDays`
 *     old when it made the report: yes, with no end date;
 *   - a child-safety concern from a signed-out reporter, or from an account that was new (or is unverified): yes, but only until
 *     `untriagedMaxDays` after it was made;
 *   - anything else nobody has looked at: no.
 */
export function reportCountsForSubject(r: InvolvedReport, now: Date, cfg: HoldRuleConfig): boolean {
  if (!r.subjectIsMinor) return true;
  if (reportIsTriaged(r)) return true;
  if (!r.childSafetyConcern) return false;
  // A report with no known date fails safe (it keeps counting).
  if (!r.createdAt) return true;
  // The reporter's age is judged when the report was made, not now.
  if (r.reporterSignedIn && r.reporterVerified && r.reporterCreatedAt) {
    const matured = addDays(r.reporterCreatedAt, cfg.childSafetyMinAccountAgeDays);
    if (r.createdAt.getTime() >= matured.getTime()) return true;
  }
  return now.getTime() < addDays(r.createdAt, cfg.untriagedMaxDays).getTime();
}

function stageOf(r: ReportClosureInput): 'open_report' | 'appeal_window' {
  return r.status === 'actioned' ? 'appeal_window' : 'open_report';
}

/**
 * The report-based hold one report places on an account, or null. A held account stays held while:
 *   REPORTED person / author of reported content: the report is not closed, or closed less than
 *     `postClosureMonths` ago. (Held while now < closure + months; the release instant itself is free.)
 *   REPORTER: only while the report is open or its appeal is pending, never afterwards (bad faith is an
 *     AccountHold, not this rule).
 */
export function reportHoldType(r: InvolvedReport, now: Date, cfg: HoldRuleConfig): ReportHoldType | null {
  const found: ReportHoldType[] = [];

  if (r.isSubject && reportCountsForSubject(r, now, cfg)) {
    const closure = reportClosedAt(r, cfg.appealWindowDays);
    if (closure === null) {
      found.push(stageOf(r));
    } else if (now.getTime() < closure.getTime()) {
      found.push('appeal_window'); // actioned, no appeal yet, window still running
    } else if (now.getTime() < addUtcMonths(closure, cfg.postClosureMonths).getTime()) {
      found.push('post_closure');
    }
  }

  if (r.isReporter) {
    const open = r.status === 'open';
    const inAppeal = r.status === 'actioned' && r.appealStatus === 'pending';
    if (open) found.push('open_report');
    else if (inAppeal) found.push('appeal_window');
  }

  return strongestHoldType(found) as ReportHoldType | null;
}

/** The strongest report-based hold across every report involving an account. */
export function strongestReportHold(reports: readonly InvolvedReport[], now: Date, cfg: HoldRuleConfig): ReportHoldType | null {
  const types: ReportHoldType[] = [];
  for (const r of reports) {
    const t = reportHoldType(r, now, cfg);
    if (t) types.push(t);
  }
  return strongestHoldType(types) as ReportHoldType | null;
}

// ---- reads ----

type Db = Pick<Prisma.TransactionClient, '$queryRaw' | 'accountHold'>;

interface InvolvedReportRow {
  status: string;
  appealStatus: string | null;
  reviewedAt: Date | null;
  appealReviewedAt: Date | null;
  isReporter: boolean;
  isSubject: boolean;
  subjectIsMinor?: boolean | null;
  triagedAt?: Date | null;
  createdAt?: Date | null;
  reasonCategory?: string | null;
  concernsMinor?: boolean | null;
  reporterId?: string | null;
  reporterVerificationStatus?: string | null;
  reporterCreatedAt?: Date | null;
  escalatedAt?: Date | null;
}

/**
 * Every report involving the account, with how it is involved. Raw SQL because Prisma's query builder
 * cannot express the per-targetType correlated EXISTS (Report.targetId is a bare string; the post and
 * comment cases join through Post / Comment.authorId, Decision Log #341; a message through Message.senderId,
 * backend/b067-message-report). "Involved" is unchanged from the
 * old hasOpenInvestigation: reporter; target is the user; target is a post, comment or message they authored.
 * This only GATHERS; whether a row is a hold is decided by reportHoldType, in one place.
 */
export async function findInvolvedReports(db: Pick<Prisma.TransactionClient, '$queryRaw'>, userId: string): Promise<InvolvedReport[]> {
  const rows = await db.$queryRaw<InvolvedReportRow[]>`
    SELECT r."status", r."appealStatus", r."reviewedAt", r."appealReviewedAt",
      r."triagedAt", r."createdAt", r."reasonCategory", r."concernsMinor", r."escalatedAt", r."reporterId",
      rep."verificationStatus" AS "reporterVerificationStatus", rep."createdAt" AS "reporterCreatedAt",
      COALESCE((SELECT u."isMinor" FROM "User" u WHERE u."id" = ${userId}), false) AS "subjectIsMinor",
      (r."reporterId" = ${userId}) AS "isReporter",
      (
        (r."targetType" = 'user' AND r."targetId" = ${userId})
        OR (r."targetType" = 'post' AND EXISTS (
              SELECT 1 FROM "Post" p WHERE p."id" = r."targetId" AND p."authorId" = ${userId}))
        OR (r."targetType" = 'comment' AND EXISTS (
              SELECT 1 FROM "Comment" c WHERE c."id" = r."targetId" AND c."authorId" = ${userId}))
        OR (r."targetType" = 'message' AND EXISTS (
              SELECT 1 FROM "Message" m WHERE m."id" = r."targetId" AND m."senderId" = ${userId}))
      ) AS "isSubject"
    FROM "Report" r
    LEFT JOIN "User" rep ON rep."id" = r."reporterId"
    WHERE r."reporterId" = ${userId}
      OR (r."targetType" = 'user' AND r."targetId" = ${userId})
      OR (r."targetType" = 'post' AND EXISTS (
            SELECT 1 FROM "Post" p WHERE p."id" = r."targetId" AND p."authorId" = ${userId}))
      OR (r."targetType" = 'comment' AND EXISTS (
            SELECT 1 FROM "Comment" c WHERE c."id" = r."targetId" AND c."authorId" = ${userId}))
      OR (r."targetType" = 'message' AND EXISTS (
            SELECT 1 FROM "Message" m WHERE m."id" = r."targetId" AND m."senderId" = ${userId}))
  `;
  return rows.map((r) => ({
    status: r.status,
    appealStatus: r.appealStatus,
    reviewedAt: r.reviewedAt,
    appealReviewedAt: r.appealReviewedAt,
    isReporter: Boolean(r.isReporter),
    isSubject: Boolean(r.isSubject),
    subjectIsMinor: Boolean(r.subjectIsMinor),
    triagedAt: r.triagedAt ?? null,
    createdAt: r.createdAt ?? undefined,
    childSafetyConcern: r.reasonCategory === CHILD_SAFETY_REASON_CATEGORY || Boolean(r.concernsMinor),
    reporterSignedIn: Boolean(r.reporterId),
    reporterVerified: r.reporterVerificationStatus === 'verified',
    reporterCreatedAt: r.reporterCreatedAt ?? null,
    concernsMinor: Boolean(r.concernsMinor),
    escalatedAt: r.escalatedAt ?? null,
  }));
}

export interface ActiveAccountHold {
  id: string;
  type: AdminHoldType;
  reportId: string | null;
  expiresAt: Date | null;
}

/** An admin hold in force right now (not lifted, not expired), the strongest first (legal before bad faith). */
export async function findActiveAccountHold(
  db: Pick<Db, 'accountHold'>,
  userId: string,
  now: Date,
): Promise<ActiveAccountHold | null> {
  const rows = await db.accountHold.findMany({
    where: { userId, liftedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
    select: { id: true, type: true, reportId: true, expiresAt: true },
  });
  const legal = rows.find((r) => r.type === 'legal_hold');
  const chosen = legal ?? rows.find((r) => r.type === 'bad_faith');
  if (!chosen || !isAdminHoldType(chosen.type)) return null;
  return { id: chosen.id, type: chosen.type, reportId: chosen.reportId, expiresAt: chosen.expiresAt };
}

export interface ResolvedHold {
  type: HoldType;
  /** 'admin' = an AccountHold row (held in full); 'report' = derived from Report (minimised). */
  kind: 'admin' | 'report';
  /** backend/b045-held-list-hold-ids: the AccountHold id when kind is 'admin' (the one `type` comes from), else null. */
  holdId: string | null;
  /** That AccountHold's reportId when kind is 'admin' (may itself be null), else null. */
  reportId: string | null;
}

/**
 * Whether, and why, an account is held right now. Admin holds win (they hold in full); otherwise the
 * strongest report-based hold. The ONE read the sweep, the stalled-holds list and the immediate-delete
 * check go through.
 */
export async function resolveAccountHold(db: Db, userId: string, now: Date, cfg: HoldRuleConfig): Promise<ResolvedHold | null> {
  const admin = await findActiveAccountHold(db, userId, now);
  if (admin) return { type: admin.type, kind: 'admin', holdId: admin.id, reportId: admin.reportId };
  const reports = await findInvolvedReports(db, userId);
  const type = strongestReportHold(reports, now, cfg);
  return type ? { type, kind: 'report', holdId: null, reportId: null } : null;
}
