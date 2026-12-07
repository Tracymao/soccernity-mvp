// Match times (TRN-4D). A time arrives as a UTC ISO string with the tournament's own IANA zone, and is shown in THAT
// zone, never the browser's. The platform's date library here is `Intl.DateTimeFormat` with an explicit `timeZone`, the
// same one the Contest and Competition pages use (contestTime.ts, competitionTime.tsx).

function parts(iso: string, timeZone: string, options: Intl.DateTimeFormatOptions): Record<string, string> | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  try {
    const out: Record<string, string> = {};
    for (const p of new Intl.DateTimeFormat("en-GB", { timeZone, hourCycle: "h23", ...options }).formatToParts(date)) out[p.type] = p.value;
    return out;
  } catch {
    // An unknown zone name: show nothing rather than quietly fall back to the browser's own zone.
    return null;
  }
}

/** "Sat 14 Mar · 11:30" in the tournament's zone. Empty for no time or an unreadable one. */
export function kickoffLabel(iso: string | null, timeZone: string): string {
  if (!iso) return "";
  const d = parts(iso, timeZone, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return d ? `${d.weekday} ${d.day} ${d.month} · ${d.hour}:${d.minute}` : "";
}

/** "Sat 14 Mar 2027, 10:00" for the match page and the manager's result page. */
export function kickoffLong(iso: string | null, timeZone: string): string {
  if (!iso) return "";
  const d = parts(iso, timeZone, { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  return d ? `${d.weekday} ${d.day} ${d.month} ${d.year}, ${d.hour}:${d.minute}` : "";
}

/** The calendar day in the tournament's zone, for grouping: "2027-03-14". */
export function dayKey(iso: string, timeZone: string): string {
  const d = parts(iso, timeZone, { year: "numeric", month: "2-digit", day: "2-digit" });
  return d ? `${d.year}-${d.month}-${d.day}` : "";
}

/** "Sat 14 Mar 2027", the heading over a day's matches. */
export function dayHeading(iso: string, timeZone: string): string {
  const d = parts(iso, timeZone, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  return d ? `${d.weekday} ${d.day} ${d.month} ${d.year}` : "";
}

/** "Europe/London time": the zone is the tournament's own, written as its IANA name. */
export const zoneLine = (timeZone: string) => `${timeZone} time`;
