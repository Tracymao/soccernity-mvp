import { BadRequestException } from '@nestjs/common';

// Time helpers for tournaments. A tournament carries its own IANA timezone (data an admin sets), and its start date
// is a calendar day with no time. "Today" for the "must be in the future" rule is today in THAT timezone.

const IANA_SHAPE = /^(UTC|[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)+)$/;

export function isValidTimezone(value: string): boolean {
  if (!IANA_SHAPE.test(value)) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export function assertValidTimezone(value: string): void {
  if (!isValidTimezone(value)) {
    throw new BadRequestException({
      statusCode: 400,
      error: 'Bad Request',
      code: 'tournament_timezone_invalid',
      message: 'The timezone must be an IANA name such as Europe/London.',
    });
  }
}

/** The calendar day (YYYY-MM-DD) it is in `timezone` at `now`. */
export function todayIn(timezone: string, now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** A YYYY-MM-DD string as the Date a @db.Date column stores (midnight UTC). */
export function dayToDate(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

export function dateToDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** True when `day` is strictly after today in `timezone`. */
export function isFutureDay(day: string, timezone: string, now: Date): boolean {
  return day > todayIn(timezone, now);
}

// ---------- TRN-4B: a local wall-clock time in the tournament's own timezone -> the UTC instant ----------

const LOCAL_TIME_SHAPE = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/;

/** The offset of `timezone` from UTC at `instant`, in milliseconds (positive east of UTC). */
function offsetMs(timezone: string, instant: number): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(instant));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return asUtc - Math.floor(instant / 1000) * 1000;
}

/**
 * "2027-03-14T10:00" in `timezone` -> the UTC instant. The text has NO offset on purpose: it is the clock on the wall at the
 * ground. Returns null when the text is not a real local time. (A wall time inside the hour skipped when clocks go forward has
 * no exact instant; it resolves to the instant the same wall reading has after the change.)
 */
export function localTimeToUtc(local: string, timezone: string): Date | null {
  const m = LOCAL_TIME_SHAPE.exec(local);
  if (!m) return null;
  const [y, mo, d, h, mi, s] = [m[1], m[2], m[3], m[4], m[5], m[6] ?? '0'].map(Number);
  const wall = Date.UTC(y, mo - 1, d, h, mi, s);
  const check = new Date(wall);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d || check.getUTCHours() !== h || check.getUTCMinutes() !== mi) return null;
  const first = wall - offsetMs(timezone, wall);
  return new Date(wall - offsetMs(timezone, first));
}
