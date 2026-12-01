// Competition dates are shown and typed as Europe/London wall-clock time, whatever the admin's own
// machine says. The API takes an instant with an offset, so a typed value is sent as
// "YYYY-MM-DDTHH:mm:00+01:00" (BST) or "+00:00" (GMT).
const parts = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** The London wall clock of an instant, in the `datetime-local` form "YYYY-MM-DDTHH:mm". */
export function toLondonInput(instant: string | number | Date): string {
  const date = new Date(instant);
  if (Number.isNaN(date.getTime())) return "";
  const get = Object.fromEntries(parts.formatToParts(date).map((p) => [p.type, p.value]));
  return `${get.year}-${get.month}-${get.day}T${get.hour}:${get.minute}`;
}

/**
 * The instant a typed London time means, or null when it is not a real time (the hour skipped when the
 * clocks go forward, or an incomplete value). A time that happens twice (clocks going back) is read as
 * the first one.
 */
export function londonInputToMs(value: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!m) return null;
  const wall = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  for (const offsetHours of [1, 0]) {
    const instant = wall - offsetHours * 3_600_000;
    if (toLondonInput(instant) === value) return instant;
  }
  return null;
}

/** An instant written as London time with its offset, as the API wants it. */
export function toLondonIso(instant: number): string {
  const wall = toLondonInput(instant);
  const offsetHours = Math.round((Date.parse(`${wall}:00Z`) - Math.floor(instant / 60_000) * 60_000) / 3_600_000);
  const seconds = String(new Date(instant).getUTCSeconds()).padStart(2, "0");
  return `${wall}:${seconds}+0${offsetHours}:00`;
}

/** "5 Oct 2026, 20:00" in London time. */
export function formatLondon(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}
