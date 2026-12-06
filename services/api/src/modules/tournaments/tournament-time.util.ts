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
