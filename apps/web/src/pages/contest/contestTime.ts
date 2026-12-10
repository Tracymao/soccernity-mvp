// Contest times are always shown in Europe/London, whatever the viewer's own clock says (the
// calendar is fixed: docs/contest-spec.md section 5, "All boundaries are evaluated in Europe/London
// time, including across the BST/GMT change").
const TZ = "Europe/London";

function parts(iso: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormatPart[] | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, ...options }).formatToParts(date);
}

/** "20:00" (24-hour, London). */
export function londonClock(iso: string): string {
  const p = parts(iso, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  if (!p) return "";
  const get = (type: string) => p.find((x) => x.type === type)?.value ?? "";
  return `${get("hour")}:${get("minute")}`;
}

/** The day of the London calendar month the instant falls on (1-31). */
export function londonDayOfMonth(iso: string): number | null {
  const p = parts(iso, { day: "numeric" });
  const day = p?.find((x) => x.type === "day")?.value;
  return day ? Number(day) : null;
}

/** "Monday 8 June" (London). */
export function londonLongDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(date);
}

/** "2026-11" -> "November 2026". The key is already a Europe/London month, so no zone shift applies. */
export function monthLabel(monthKey: string): string {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(monthKey);
  if (!match) return monthKey;
  return new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "long", year: "numeric" }).format(
    new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1)),
  );
}

export function ordinalPlace(position: number): string {
  return position === 1 ? "1st" : position === 2 ? "2nd" : position === 3 ? "3rd" : `${position}th`;
}

export function pluralVotes(count: number): string {
  return count === 1 ? "1 Vote" : `${count} Votes`;
}

/**
 * CH-H54 (the late start): the one plain line that says which weeks did not run, or null when all ran.
 * "Week 1 did not run." / "Weeks 1 and 2 did not run." Never the word "forfeited".
 */
export function notRunLine(weeks: readonly number[] | undefined): string | null {
  if (!weeks || weeks.length === 0) return null;
  if (weeks.length === 1) return `Week ${weeks[0]} did not run.`;
  const head = weeks.slice(0, -1).join(", ");
  return `Weeks ${head} and ${weeks[weeks.length - 1]} did not run.`;
}
