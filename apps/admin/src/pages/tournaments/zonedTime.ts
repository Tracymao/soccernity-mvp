// A tournament's times are typed and shown in the TOURNAMENT'S own zone (its `timezone`, an IANA name), never the browser's
// (TRN-4D). The platform's date support is Intl.DateTimeFormat, which the Contest and Competitions pages use too
// (competitions/londonTime.ts is the Europe/London version of this file). A match time goes to the API as an instant (UTC); the
// scheduler takes a wall time with no offset and reads it in the tournament's zone itself.

const formatters = new Map<string, Intl.DateTimeFormat>();

function wallFormatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    formatters.set(timeZone, f);
  }
  return f;
}

/** Whether the browser knows this zone name. */
export function isKnownZone(timeZone: string): boolean {
  try {
    wallFormatter(timeZone);
    return true;
  } catch {
    return false;
  }
}

function wallParts(instant: number, timeZone: string): Record<string, string> {
  return Object.fromEntries(wallFormatter(timeZone).formatToParts(new Date(instant)).map((p) => [p.type, p.value]));
}

/** The wall clock of an instant in `timeZone`, in the `datetime-local` form "YYYY-MM-DDTHH:mm". Empty for a bad instant. */
export function toZonedInput(instant: string | number | Date | null | undefined, timeZone: string): string {
  if (instant === null || instant === undefined) return "";
  const date = new Date(instant);
  if (Number.isNaN(date.getTime())) return "";
  const p = wallParts(date.getTime(), timeZone);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** How far ahead of UTC the wall clock of `timeZone` is at `instant`, in ms. */
function offsetMs(timeZone: string, instant: number): number {
  const p = wallParts(instant, timeZone);
  const asUtc = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second));
  return asUtc - Math.floor(instant / 1000) * 1000;
}

/**
 * The instant a typed wall time means in `timeZone`, or null when it is not a real time (an incomplete value, or a day that does
 * not exist). The hour skipped when clocks go forward resolves to the instant the same reading has after the change, as the API
 * does (`localTimeToUtc`, the same two-step reading); a time that happens twice when clocks go back resolves the way the API
 * resolves it (the later one), so the two always agree.
 */
export function zonedInputToMs(value: string, timeZone: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  const check = new Date(wall);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d || check.getUTCHours() !== h) return null;
  const first = wall - offsetMs(timeZone, wall);
  return wall - offsetMs(timeZone, first);
}

/** A typed wall time as the UTC ISO string the API takes (`scheduledAt`), or null when it is not a real time. */
export function zonedInputToIso(value: string, timeZone: string): string | null {
  const ms = zonedInputToMs(value, timeZone);
  return ms === null ? null : new Date(ms).toISOString();
}

/** "14 Mar 2027, 10:00" in `timeZone`. "Not scheduled" for none. */
export function formatZoned(iso: string | null | undefined, timeZone: string): string {
  if (!iso) return "Not scheduled";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Not scheduled";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

/** The zone name as people say it ("Europe/London"). Shown beside a time so nobody has to guess the zone. */
export const zoneName = (timeZone: string): string => timeZone.replace(/_/g, " ");
