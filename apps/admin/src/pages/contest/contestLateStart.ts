// CH-H54 (founder decisions 2026-12-10; docs/contest-spec.md section 5): the LATE START, on the admin side.
//
// This is the SAME rule the API applies in contest-schedule.util.ts (firstRunningWeekAt / lateStartCutoffAt), kept
// as a small pure copy because the Create form picks its month on the client. The server stays the authority: it
// recomputes the first running week from its own clock and refuses a wrong set of weeks.
//
//   created before 08:00 on day 1             weeks 1, 2, 3 run
//   from 08:00 on day 1 to before 08:00 day 8  weeks 2, 3 run   (week 1 did not run)
//   from 08:00 on day 8 to before 08:00 day 15 week 3 runs      (weeks 1 and 2 did not run)
//   from 08:00 on day 15                      the month can no longer be created
//
// Every instant is a Europe/London wall time, so BST and GMT are right (londonInputToMs).
import { londonInputToMs, toLondonInput } from "../competitions/londonTime";

/** The weekly openings (08:00 London) of weeks 1-3, as day-of-month. Week 3 (day 15) is also the cutoff. */
export const WEEK_OPENING_DAYS = [1, 8, 15] as const;
/** The last day a contest can be started on: 08:00 on this day is the cutoff. */
export const CONTEST_LATE_START_CUTOFF_DAY = WEEK_OPENING_DAYS[2];

const pad = (n: number) => String(n).padStart(2, "0");

/** 08:00 London on the opening day of week `week` (1-3) of a "YYYY-MM" month, as a UTC millisecond instant. */
export function weekOpensAtMs(monthKey: string, week: 1 | 2 | 3): number | null {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return null;
  return londonInputToMs(`${monthKey}-${pad(WEEK_OPENING_DAYS[week - 1])}T08:00`);
}

export interface LateStart {
  /** The first week that runs: 1 for an ordinary contest, 2 or 3 for a late start. */
  firstWeek: 1 | 2 | 3;
  /** The weeks that will not run, ascending (empty for an ordinary contest). */
  notRun: number[];
  /** When the first running week opens (08:00 London), as a UTC millisecond instant. */
  firstOpensAtMs: number;
}

/** What creating `monthKey` at `nowMs` would give, or null when the cutoff has passed (it can no longer be created). */
export function lateStartFor(monthKey: string, nowMs: number): LateStart | null {
  for (const week of [1, 2, 3] as const) {
    const opensAt = weekOpensAtMs(monthKey, week);
    if (opensAt !== null && nowMs < opensAt) {
      return { firstWeek: week, notRun: Array.from({ length: week - 1 }, (_, i) => i + 1), firstOpensAtMs: opensAt };
    }
  }
  return null;
}

/** The London calendar month of an instant, "YYYY-MM". */
export function londonMonthKey(nowMs: number): string {
  return toLondonInput(nowMs).slice(0, 7);
}

/**
 * The months the Create form offers: the CURRENT London month while its cutoff has not passed, then the next 12.
 * Months in `taken` (a contest already exists) are never offered; the server still refuses a duplicate.
 */
export function creatableMonths(nowMs: number, taken: readonly string[] = []): string[] {
  const current = londonMonthKey(nowMs);
  const [y, m] = current.split("-").map(Number);
  const out: string[] = [];
  if (lateStartFor(current, nowMs)) out.push(current);
  for (let i = 1; i <= 12; i += 1) {
    const d = new Date(Date.UTC(y, m - 1 + i, 1));
    out.push(`${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`);
  }
  return out.filter((month) => !taken.includes(month));
}

/**
 * CH-H55: the month the Create form selects first. The current London month when it can still be created (its
 * cutoff has not passed) and has no contest yet; otherwise the first offered month that has no contest.
 */
export function defaultCreateMonth(nowMs: number, taken: readonly string[] = []): string {
  const offered = creatableMonths(nowMs, taken);
  const current = londonMonthKey(nowMs);
  return offered.includes(current) ? current : (offered[0] ?? "");
}

/**
 * CH-H55: how far the admin's own clock is from the server's (serverNow minus local now), in ms. Add it to
 * `Date.now()` to get the server's time. Null when the server's time is missing or unreadable: the caller then
 * uses the local clock, silently (offset 0).
 */
export function clockOffsetMs(serverNowIso: string | null | undefined, localNowMs: number): number | null {
  if (!serverNowIso) return null;
  const server = Date.parse(serverNowIso);
  return Number.isFinite(server) ? server - localNowMs : null;
}

/** "Weeks 1 to 2" / "Week 1", for the weeks that will not run. */
export function notRunRangeLabel(notRun: readonly number[]): string {
  if (notRun.length === 0) return "";
  return notRun.length === 1 ? `Week ${notRun[0]}` : `Weeks ${notRun[0]} to ${notRun[notRun.length - 1]}`;
}
