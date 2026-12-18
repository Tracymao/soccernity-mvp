// backend/w6-hold-rule-extension (B-044; Decision Log #376, extends #341 / #345).
//
// THE NUMBERS BELOW ARE NOT COUNSEL-SOURCED. They are configuration, read at call time (not import time),
// and each falls back to its default when the value is missing or is not a positive whole number -- the
// same behaviour as resolveHeldInvestigationAlertDays.
//   REPORT_APPEAL_WINDOW_DAYS        PLACEHOLDER (founder-veto-able). 30 matches the 30-day account-deletion
//                                    grace period; there is no other basis for it.
//   ACCOUNT_HOLD_POST_CLOSURE_MONTHS PLACEHOLDER from Decision Log #376 ("6 months after closure").
//   BAD_FAITH_HOLD_MONTHS            PLACEHOLDER from Decision Log #376 ("held IN FULL for 6 months").
//   REPORT_HOLD_CHILD_SAFETY_MIN_ACCOUNT_AGE_DAYS
//                                    PLACEHOLDER (founder decision, adjustable). A not-yet-looked-at child-safety concern
//                                    report holds a MINOR's account for good only when its reporter is a signed-in account
//                                    with a verified email at least this many days old (default 7).
//   REPORT_HOLD_UNTRIAGED_MAX_DAYS   PLACEHOLDER (founder decision, adjustable). A child-safety concern report from a
//                                    signed-out reporter or a new / unverified account, that no moderator has opened or acted
//                                    on, stops holding a minor's account this many days after it was made (default 30).
// None of these numbers may appear in user-facing text (a stated duration is a legal promise).

export const DEFAULT_REPORT_APPEAL_WINDOW_DAYS = 30;
export const DEFAULT_ACCOUNT_HOLD_POST_CLOSURE_MONTHS = 6;
export const DEFAULT_BAD_FAITH_HOLD_MONTHS = 6;
export const DEFAULT_REPORT_HOLD_CHILD_SAFETY_MIN_ACCOUNT_AGE_DAYS = 7;
export const DEFAULT_REPORT_HOLD_UNTRIAGED_MAX_DAYS = 30;

function positiveInt(raw: string | undefined, fallback: number): number {
  const v = raw?.trim();
  if (!v || !/^\d+$/.test(v)) return fallback;
  const n = Number(v);
  return n >= 1 ? n : fallback;
}

export function resolveReportAppealWindowDays(raw: string | undefined = process.env.REPORT_APPEAL_WINDOW_DAYS): number {
  return positiveInt(raw, DEFAULT_REPORT_APPEAL_WINDOW_DAYS);
}

export function resolveAccountHoldPostClosureMonths(
  raw: string | undefined = process.env.ACCOUNT_HOLD_POST_CLOSURE_MONTHS,
): number {
  return positiveInt(raw, DEFAULT_ACCOUNT_HOLD_POST_CLOSURE_MONTHS);
}

export function resolveBadFaithHoldMonths(raw: string | undefined = process.env.BAD_FAITH_HOLD_MONTHS): number {
  return positiveInt(raw, DEFAULT_BAD_FAITH_HOLD_MONTHS);
}

export function resolveReportHoldChildSafetyMinAccountAgeDays(
  raw: string | undefined = process.env.REPORT_HOLD_CHILD_SAFETY_MIN_ACCOUNT_AGE_DAYS,
): number {
  return positiveInt(raw, DEFAULT_REPORT_HOLD_CHILD_SAFETY_MIN_ACCOUNT_AGE_DAYS);
}

export function resolveReportHoldUntriagedMaxDays(
  raw: string | undefined = process.env.REPORT_HOLD_UNTRIAGED_MAX_DAYS,
): number {
  return positiveInt(raw, DEFAULT_REPORT_HOLD_UNTRIAGED_MAX_DAYS);
}

export interface HoldRuleConfig {
  appealWindowDays: number;
  postClosureMonths: number;
  /** Minimum age of a reporter's account (with a verified email) for an un-triaged child-safety report to hold a minor for good. */
  childSafetyMinAccountAgeDays: number;
  /** Days after which an un-triaged report from a signed-out reporter or a new account stops holding a minor. */
  untriagedMaxDays: number;
}

export function resolveHoldRuleConfig(): HoldRuleConfig {
  return {
    appealWindowDays: resolveReportAppealWindowDays(),
    postClosureMonths: resolveAccountHoldPostClosureMonths(),
    childSafetyMinAccountAgeDays: resolveReportHoldChildSafetyMinAccountAgeDays(),
    untriagedMaxDays: resolveReportHoldUntriagedMaxDays(),
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

// Calendar months via setUTCMonth (NOT setMonth), the same choice the consent-record purge makes: setMonth
// reads local-time fields and shifts the result by an hour across a DST boundary.
export function addUtcMonths(date: Date, months: number): Date {
  const d = new Date(date);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d;
}
