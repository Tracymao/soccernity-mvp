// What a tournament coordinator may open (TRN-4D). The coordinator passes only the routes whose gate names it: the matches work,
// the three read-only tournament routes (list, one tournament, its entries), the Clubs list (read-only) and the self-service routes (own profile, password,
// two-factor). Everything else is a route the API answers with a 403, so the Console does not draw it.
//
// Display rule only; the API refuses every other route as well. The paths are ordered: the first rule that matches wins.
import { isCoordinator } from "./adminRoles";

/** Where a coordinator lands (frame 1a: the Tournaments list in the coordinator shell). */
export const COORDINATOR_LANDING = "/tournaments";

type Rule = { test: RegExp; allow: boolean };

const RULES: Rule[] = [
  // Not for a coordinator: creating a tournament, the age-proof review, and the players of an entry (a personal-data screen).
  { test: /^\/tournaments\/new\/?$/, allow: false },
  { test: /^\/tournaments\/age-proofs(\/|$)/, allow: false },
  { test: /^\/tournaments\/[^/]+\/entries\/[^/]+\/players\/?$/, allow: false },
  // The list, one tournament, its entries, its matches, fixtures, schedule, standings and progression.
  { test: /^\/tournaments(\/[^/]+(\/.*)?)?\/?$/, allow: true },
  // The Clubs list, read-only (R134): GET admin/clubs and GET admin/clubs/filters name the coordinator. The exact path only.
  { test: /^\/clubs\/?$/, allow: true },
  // Own profile (which carries the password and two-factor sections).
  { test: /^\/profile\/?$/, allow: true },
];

/** Is `pathname` a screen this role may open? Every role but the coordinator is limited by the screen's own gate, not here. */
export function mayOpenPath(role: string | undefined | null, pathname: string): boolean {
  if (!isCoordinator(role)) return true;
  for (const rule of RULES) if (rule.test.test(pathname)) return rule.allow;
  return false;
}

/** The two paths that send a coordinator to the landing instead of showing "no access" (the Console's home). */
export const isHomePath = (pathname: string): boolean => /^\/(dashboard)?\/?$/.test(pathname);
