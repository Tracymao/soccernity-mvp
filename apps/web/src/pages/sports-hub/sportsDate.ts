// Date handling for the Sports Hub date picker. A date here is a plain YYYY-MM-DD
// calendar day: it is split into parts and stepped with UTC maths, never parsed with
// new Date("YYYY-MM-DD") and read back through local getters.

// How far the picker reaches either side of today. The provider is metered and every
// new date is its own cached call.
export const DATE_RANGE_DAYS = 14;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function toUtcMs(iso: string): number | null {
  const match = ISO_DATE.exec(iso);
  if (!match) return null;
  const ms = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  // Rejects roll-overs such as 2026-02-30.
  return new Date(ms).toISOString().slice(0, 10) === iso ? ms : null;
}

export function addDays(iso: string, days: number): string {
  const ms = toUtcMs(iso);
  if (ms === null) return iso;
  return new Date(ms + days * 86_400_000).toISOString().slice(0, 10);
}

export function dateBounds(today: string): { min: string; max: string } {
  return { min: addDays(today, -DATE_RANGE_DAYS), max: addDays(today, DATE_RANGE_DAYS) };
}

// A real calendar day inside the picker's range. YYYY-MM-DD strings sort by date.
export function isSelectableDate(value: string, today: string): boolean {
  if (toUtcMs(value) === null) return false;
  const { min, max } = dateBounds(today);
  return value >= min && value <= max;
}

// Local noon, so formatDate() shows this calendar day in every timezone.
export function noonOf(iso: string): string {
  return `${iso}T12:00:00`;
}
