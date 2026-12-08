// Small helpers for the Clubs screen (R134).
import type { ClubFilters } from "../../api/adminClubs";

/** 4812 -> "4,812". A fixed locale, so the separator does not depend on the browser. */
export const formatMembers = (count: number): string => count.toLocaleString("en-GB");

const same = (a: string | null | undefined, b: string) => (a ?? "").toLowerCase() === b.toLowerCase();

/** The League options for the chosen country: that country's leagues, or every league when no country is chosen. */
export function leagueOptions(filters: ClubFilters, country: string): string[] {
  const pool = country ? filters.leagues.filter((l) => same(l.country, country)) : filters.leagues;
  return [...new Set(pool.map((l) => l.name))];
}
