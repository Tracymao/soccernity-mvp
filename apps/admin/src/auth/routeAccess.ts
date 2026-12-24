// Which screens each staff role may open (TRN-4D, and the founder default of 2026-12-23 that a role sees only what it can
// open). One table of paths and the gate the API names on the routes behind each screen. The sidebar (layout/adminNav.ts)
// uses the same gates, and routeAccess.test.tsx fails if the two disagree.
//
// Display rule only: the API refuses every route behind these screens whatever this file says. The rules are ordered: the
// first one that matches wins. Matching ignores letter case, as the router does.
import {
  CLUB_VIEWER_GATE,
  CONTENT_GATE,
  ESTABLISHED_ROLES,
  MATCH_STAFF_GATE,
  MODERATION_GATE,
  STAFF_GATE,
  TOURNAMENT_MANAGER_GATE,
  TOURNAMENT_VIEWER_GATE,
  isCoordinator,
  roleMeetsGate,
} from "./adminRoles";

/** Where a coordinator lands (frame 1a: the Tournaments list in the coordinator shell). */
export const COORDINATOR_LANDING = "/tournaments";

/** A gate that names no role: any signed-in admin. */
const ANY_ADMIN: readonly string[] = [];

type Rule = { test: RegExp; gate: readonly string[] };

const RULES: Rule[] = [
  // Tournaments: the narrower screens first, then the list, one tournament and its entries.
  { test: /^\/tournaments\/new\/?$/i, gate: TOURNAMENT_MANAGER_GATE },
  { test: /^\/tournaments\/age-proofs(\/|$)/i, gate: MODERATION_GATE },
  { test: /^\/tournaments\/[^/]+\/entries\/[^/]+\/players\/?$/i, gate: ESTABLISHED_ROLES },
  { test: /^\/tournaments\/[^/]+\/(matches|generate|schedule|standings|progression)(\/|$)/i, gate: MATCH_STAFF_GATE },
  { test: /^\/tournaments(\/|$)/i, gate: TOURNAMENT_VIEWER_GATE },
  // The Clubs list (R134). The exact path only.
  { test: /^\/clubs\/?$/i, gate: CLUB_VIEWER_GATE },
  // Own profile (which carries the password and two-factor sections).
  { test: /^\/profile\/?$/i, gate: ANY_ADMIN },
  { test: /^\/(dashboard(\/|$))?$/i, gate: ESTABLISHED_ROLES },
  { test: /^\/(talents|contest|search|activity)(\/|$)/i, gate: ESTABLISHED_ROLES },
  { test: /^\/(articles|categories|media)(\/|$)/i, gate: CONTENT_GATE },
  { test: /^\/(users|moderation|username-reviews)(\/|$)/i, gate: MODERATION_GATE },
  { test: /^\/competitions\/new\/?$/i, gate: CONTENT_GATE },
  { test: /^\/competitions(\/|$)/i, gate: ESTABLISHED_ROLES },
  { test: /^\/settings(\/|$)/i, gate: STAFF_GATE },
];

/** The gate of the screen at `pathname`, or undefined for a path that is no screen's. */
export const gateForPath = (pathname: string): readonly string[] | undefined => RULES.find((rule) => rule.test.test(pathname))?.gate;

/** Is `pathname` a screen this role may open? Before the role is known nothing is held back. */
export function mayOpenPath(role: string | undefined | null, pathname: string): boolean {
  if (!role) return true;
  const gate = gateForPath(pathname);
  // A path that is no screen's: the "Page not found" card, except for a coordinator, who only ever sees "no access".
  if (!gate) return !isCoordinator(role);
  return roleMeetsGate(role, gate);
}

/** The two paths that send a coordinator to the landing instead of showing "no access" (the Console's home). */
export const isHomePath = (pathname: string): boolean => /^\/(dashboard)?\/?$/i.test(pathname);
