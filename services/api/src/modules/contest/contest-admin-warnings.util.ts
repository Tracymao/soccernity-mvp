import { londonParts } from '../contest-notifications/contest-calendar.util';
import {
  buildContestScheduleForKey,
  firstRunningWeekAt,
  formatMonthKey,
  lateStartCutoffAt,
  monthKeyOf,
} from './contest-schedule.util';

// CH-H51 task 8 (founder-approved 2026-12-09): the two admin-console warnings, computed here so the console only
// renders them. Admin-only: GET /admin/contest/current carries them, nothing public does. No push, email or in-app
// notification is sent.
//
//  (a) NEXT MONTH'S CONTEST IS NOT CREATED. From day 20 of a London month, if no contest exists for the NEXT month;
//      and on day 1 before 08:00 London (week 1 is about to open), if the CURRENT month has none. It clears the moment
//      the contest exists.
//  (c) THE CURRENT MONTH HAS NO CONTEST (CH-H54, founder 2026-12-10, the late start). From 08:00 on day 1, if the
//      current month has no contest: until the cutoff (08:00 on day 15) it can still be started and would begin with the
//      next weekly opening (week N, from the real clock); after the cutoff the month cannot be started any more. Before
//      08:00 on day 1 the day-1 reminder of (a) covers it.
//  (b) THE SWEEP HAS NOT RUN. The lifecycle sweep ticks every minute and records its last successful tick (a Redis
//      key with a long TTL, no schema change). While the current London month has a contest, no recorded tick for
//      more than 10 minutes (or none recorded at all) is a warning that names the time of the last one.

export const CONTEST_SWEEP_STALE_MS = 10 * 60 * 1000;
export const CONTEST_MONTH_REMINDER_FROM_DAY = 20;
export const CONTEST_SWEEP_KEY = 'contest:lifecycle:last-sweep-at';
/** Thirty days: long enough that a sweep dead for weeks still reads "last ran at X" rather than "never". */
export const CONTEST_SWEEP_KEY_TTL_SECONDS = 30 * 24 * 60 * 60;

export interface AdminContestWarnings {
  /** The month (YYYY-MM) whose contest has not been created, or null when there is nothing to warn about. */
  nextMonthMissing: { monthKey: string } | null;
  /**
   * CH-H54: the CURRENT month has no contest and week 1 has opened. `cutoffPassed: false` = it can still be started and
   * `firstWeek` is the week it would begin with; `cutoffPassed: true` = it can no longer be started. null when the
   * month has a contest, or before 08:00 on day 1.
   */
  currentMonthMissing:
    | { monthKey: string; cutoffPassed: false; firstWeek: 2 | 3; cutoffAt: string }
    | { monthKey: string; cutoffPassed: true; cutoffAt: string }
    | null;
  /** Set when the sweep is overdue: the time of the last successful sweep (ISO), or null if none was ever recorded. */
  sweepStale: { lastSweepAt: string | null } | null;
}

/** The month key a "create the contest" reminder is for at `now`, or null when no reminder is due. */
export function reminderTargetMonth(now: Date): string | null {
  const p = londonParts(now);
  if (p.day >= CONTEST_MONTH_REMINDER_FROM_DAY) {
    const next = p.month === 12 ? { year: p.year + 1, month: 1 } : { year: p.year, month: p.month + 1 };
    return formatMonthKey(next.year, next.month);
  }
  if (p.day === 1 && p.hour < 8) return monthKeyOf(now);
  return null;
}

/** The two month keys the warnings need to look up (the current month and the one a reminder may name). */
export function monthKeysToCheck(now: Date): { current: string; reminder: string | null } {
  return { current: monthKeyOf(now), reminder: reminderTargetMonth(now) };
}

export function computeAdminContestWarnings(input: {
  now: Date;
  /** The month keys that have a contest (any of the keys from monthKeysToCheck is enough). */
  existingMonthKeys: ReadonlySet<string>;
  /** The last successful sweep, or null if none was recorded. undefined = the status could not be read (no sweep warning). */
  lastSweepAt: Date | null | undefined;
}): AdminContestWarnings {
  const { now, existingMonthKeys, lastSweepAt } = input;
  const target = reminderTargetMonth(now);
  const nextMonthMissing = target && !existingMonthKeys.has(target) ? { monthKey: target } : null;

  const currentKey = monthKeyOf(now);
  const hasContestNow = existingMonthKeys.has(currentKey);
  const currentMonthMissing = hasContestNow ? null : currentMonthMissingWarning(currentKey, now);
  let sweepStale: AdminContestWarnings['sweepStale'] = null;
  if (hasContestNow && lastSweepAt !== undefined) {
    const overdue = lastSweepAt === null || now.getTime() - lastSweepAt.getTime() > CONTEST_SWEEP_STALE_MS;
    if (overdue) sweepStale = { lastSweepAt: lastSweepAt ? lastSweepAt.toISOString() : null };
  }
  return { nextMonthMissing, currentMonthMissing, sweepStale };
}

/** (c) above. Pure: the clock and the month key only. */
export function currentMonthMissingWarning(monthKey: string, now: Date): AdminContestWarnings['currentMonthMissing'] {
  const schedule = buildContestScheduleForKey(monthKey);
  if (!schedule || now.getTime() < schedule.weeks[0].opensAt.getTime()) return null; // before 08:00 on day 1: warning (a)
  const cutoffAt = lateStartCutoffAt(schedule).toISOString();
  const first = firstRunningWeekAt(schedule, now);
  if (first === null) return { monthKey, cutoffPassed: true, cutoffAt };
  // Week 1 has opened (checked above), so the first week that could still run is 2 or 3.
  return { monthKey, cutoffPassed: false, firstWeek: first as 2 | 3, cutoffAt };
}

type RedisLike = {
  set(key: string, value: string, mode: 'EX', seconds: number): Promise<unknown>;
  get(key: string): Promise<string | null>;
};

/** Records a successful sweep at `now`. Best effort: a Redis failure must never break the sweep. */
export async function recordSweepSucceeded(redis: RedisLike | undefined, now: Date): Promise<void> {
  if (!redis) return;
  try {
    await redis.set(CONTEST_SWEEP_KEY, now.toISOString(), 'EX', CONTEST_SWEEP_KEY_TTL_SECONDS);
  } catch {
    // The admin warning will simply read "no recent sweep"; the sweep itself is unaffected.
  }
}

/** The recorded last sweep: a Date, null if none, undefined if it could not be read (so the console does not guess). */
export async function readLastSweep(redis: RedisLike | undefined): Promise<Date | null | undefined> {
  if (!redis) return undefined;
  try {
    const raw = await redis.get(CONTEST_SWEEP_KEY);
    if (!raw) return null;
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d;
  } catch {
    return undefined;
  }
}
