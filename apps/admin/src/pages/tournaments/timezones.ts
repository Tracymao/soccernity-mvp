// The time zones the Create form offers: the browser's own IANA list (`Intl.supportedValuesOf`), with a short
// fallback where a runtime lacks it. The API checks the name again.
const FALLBACK = [
  "UTC",
  "Africa/Cairo",
  "Africa/Johannesburg",
  "Africa/Lagos",
  "Africa/Nairobi",
  "America/Chicago",
  "America/Los_Angeles",
  "America/New_York",
  "America/Sao_Paulo",
  "Asia/Dubai",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
  "Europe/Berlin",
  "Europe/London",
  "Europe/Paris",
  "Pacific/Auckland",
];

let cached: string[] | null = null;

export function timeZoneOptions(): string[] {
  if (cached) return cached;
  let zones: string[] = [];
  try {
    const supported = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf;
    zones = supported ? supported("timeZone") : [];
  } catch {
    zones = [];
  }
  cached = Array.from(new Set(["UTC", ...(zones.length > 0 ? zones : FALLBACK)]));
  return cached;
}
