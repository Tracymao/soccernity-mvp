// Short numeric date used for article dates (DD/MM/YYYY, en-GB). Shared by
// BlogPage.tsx and HomePage.tsx so the two always format a date the same way.
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" });
}

// A33-A: a long date such as "19 January 2027" (en-GB), for dates the server has already worked out (the account deletion date).
// Returns null for anything that is not a date, so a caller can leave the sentence out rather than print "Invalid Date".
export function formatLongDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}
