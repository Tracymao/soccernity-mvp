// THE ONE PLACE the Admin Console decides what a staff role may reach (TRN-4D, Decision Log #807). It mirrors the API's
// rule, services/api src/modules/admin/guards/admin-role-access.ts (`roleMeetsGate`, `hasSuperadminRank`, the
// `@SuperadminOnly()` marker) and admin-staff-roles.rules.ts (`mayActOnStaffRole`, `mayAssignStaffRole`), so a screen asks
// "does this role pass the gate the route behind me names?" and never compares a role to the word "superadmin" itself.
//
// Display rule only. The API answers every route with its own 403, and where the API and this file differ the API wins:
// change this file, not the other way round.
//
// The five staff roles:
//   editor, moderator             the established roles (nothing changed for them).
//   superadmin                    passes every gate.
//   admin                         passes every gate that names `superadmin`, EXCEPT a route marked @SuperadminOnly() (today only
//                                 recording child-safety vetting). It cannot create, change, deactivate or reset the two-factor
//                                 of an admin or superadmin account (403 `superadmin_only`).
//   tournament_coordinator        passes only a gate that names it: the matches routes, three read-only tournament routes and
//                                 the self-service routes (own profile, password, two-factor).
import { useAdminAuth, useOptionalAdminAuth } from "./AdminAuthContext";

export const SUPERADMIN_ROLE = "superadmin";
export const ADMIN_ROLE = "admin";
export const COORDINATOR_ROLE = "tournament_coordinator";
export const EDITOR_ROLE = "editor";
export const MODERATOR_ROLE = "moderator";

/** The roles that existed before TRN-4A. A route the API gives to these three is open to the admin too (admin passes `superadmin`). */
export const ESTABLISHED_ROLES = [EDITOR_ROLE, MODERATOR_ROLE, SUPERADMIN_ROLE] as const;
/** The content routes (admin/articles, admin/categories, admin/media) and creating a competition: `editor` and `superadmin`. */
export const CONTENT_GATE = [EDITOR_ROLE, SUPERADMIN_ROLE] as const;
/** The people and safeguarding routes (admin/users, admin/moderation and its queues, username reviews, age proofs): `moderator` and `superadmin`. */
export const MODERATION_GATE = [MODERATOR_ROLE, SUPERADMIN_ROLE] as const;

// ---- The gates, copied from the API controllers. Each says which role list the route behind a screen names. ----

/** admin-tournaments.controller.ts MANAGERS: create a tournament, edit areas and stages, open, start, close, cancel, approve, reject. */
export const TOURNAMENT_MANAGER_GATE = [EDITOR_ROLE, SUPERADMIN_ROLE] as const;
/** admin-tournaments.controller.ts VIEWERS plus the coordinator: the list, one tournament, its entries. */
export const TOURNAMENT_VIEWER_GATE = [EDITOR_ROLE, MODERATOR_ROLE, SUPERADMIN_ROLE, COORDINATOR_ROLE, ADMIN_ROLE] as const;
/** admin-clubs.controller.ts READ_ROLES plus the admin (who passes `superadmin`): GET admin/clubs and GET admin/clubs/filters. All five roles; the coordinator reads only. */
export const CLUB_VIEWER_GATE = [EDITOR_ROLE, MODERATOR_ROLE, SUPERADMIN_ROLE, COORDINATOR_ROLE, ADMIN_ROLE] as const;
/** admin-clubs.controller.ts POST admin/clubs and PATCH admin/clubs/:id: the API names `editor` and `superadmin` (the admin passes it). */
export const CLUB_MANAGER_GATE = [EDITOR_ROLE, SUPERADMIN_ROLE] as const;
/** MATCH_STAFF_ROLES (admin-staff-roles.constants.ts): every matches, fixtures, standings and progression route, and the contact reveal. */
export const MATCH_STAFF_GATE = [COORDINATOR_ROLE, ADMIN_ROLE, SUPERADMIN_ROLE] as const;
/** The three tournament settings, stage settings, reopen a match: the API names `superadmin` (the admin passes it). */
export const SUPERADMIN_GATE = [SUPERADMIN_ROLE] as const;
/** admin-tournaments.controller.ts finish-check and finish (TRN-4F1): the API names `admin` and `superadmin` exactly, nothing else. */
export const FINISH_TOURNAMENT_GATE = [ADMIN_ROLE, SUPERADMIN_ROLE] as const;
/** The staff routes (GET and POST admin/staff, role, status, two-factor reset): `superadmin` (admin passes; the staff service refuses admin and superadmin rows). */
export const STAFF_GATE = SUPERADMIN_GATE;

/** Does `role` pass a gate that names `required`? The same rule as the API's roleMeetsGate. No named roles means any admin. */
export function roleMeetsGate(role: string | undefined | null, required: readonly string[] | undefined, superadminOnly = false): boolean {
  if (!required || required.length === 0) return true;
  if (!role) return false;
  if (required.includes(role)) return true;
  return role === ADMIN_ROLE && !superadminOnly && required.includes(SUPERADMIN_ROLE);
}

/** True for the two roles whose rank is "superadmin or above the rest" (the API's hasSuperadminRank). */
export const hasSuperadminRank = (role: string | undefined | null): boolean => role === SUPERADMIN_ROLE || role === ADMIN_ROLE;

/** True for the superadmin alone. Only for a route the API marks @SuperadminOnly() or a rule about admin and superadmin accounts. */
export const isSuperadminRole = (role: string | undefined | null): boolean => role === SUPERADMIN_ROLE;

export const isCoordinator = (role: string | undefined | null): boolean => role === COORDINATOR_ROLE;

// ---- What each screen may offer, in one list. Every line names the API gate it follows. ----

export const can = {
  /** Open the Tournaments list, one tournament and its entries (all five roles). */
  viewTournaments: (role: string | undefined | null) => roleMeetsGate(role, TOURNAMENT_VIEWER_GATE),
  /** Open the Clubs list and its two filters (GET admin/clubs, GET admin/clubs/filters): all five roles, the coordinator read-only. */
  viewClubs: (role: string | undefined | null) => roleMeetsGate(role, CLUB_VIEWER_GATE),
  /** Add a club and edit one (POST admin/clubs, PATCH admin/clubs/:id): editor, admin, superadmin. Never a moderator or a coordinator. */
  manageClubs: (role: string | undefined | null) => roleMeetsGate(role, CLUB_MANAGER_GATE),
  /** Create, edit areas and stages, open, start, close registration, cancel, approve and reject entries: editor, admin, superadmin. */
  manageTournaments: (role: string | undefined | null) => roleMeetsGate(role, TOURNAMENT_MANAGER_GATE),
  /** Start an open tournament (POST admin/tournaments/:id/start): the same gate as manageTournaments. */
  startTournament: (role: string | undefined | null) => roleMeetsGate(role, TOURNAMENT_MANAGER_GATE),
  /** The three tournament settings, the stage settings and the player-names switch: a gate that names `superadmin`, so the admin too. */
  setTournamentSettings: (role: string | undefined | null) => roleMeetsGate(role, SUPERADMIN_GATE),
  setPlayerNames: (role: string | undefined | null) => roleMeetsGate(role, SUPERADMIN_GATE),
  /** The Matches work: fixtures, schedule, results, standings, progression, the team sheet and the contact reveal. */
  workMatches: (role: string | undefined | null) => roleMeetsGate(role, MATCH_STAFF_GATE),
  revealEmergencyContact: (role: string | undefined | null) => roleMeetsGate(role, MATCH_STAFF_GATE),
  /** Reopen a confirmed or cancelled match: `@AdminRoles('superadmin')`, so the admin passes and the coordinator does not. */
  reopenMatch: (role: string | undefined | null) => roleMeetsGate(role, SUPERADMIN_GATE),
  /** Finish a running tournament (GET finish-check, POST finish): `admin` and `superadmin` named exactly. Never an editor, moderator or coordinator. */
  finishTournament: (role: string | undefined | null) => roleMeetsGate(role, FINISH_TOURNAMENT_GATE),
  /** Cancel a tournament (POST cancel): the same two roles as finishing (the API's FINISHERS). Never an editor. */
  cancelTournament: (role: string | undefined | null) => roleMeetsGate(role, FINISH_TOURNAMENT_GATE),
  /** The full tournament shape (organiser, creator, decision note): everyone but the coordinator. */
  seeFullTournamentShape: (role: string | undefined | null) => !!role && !isCoordinator(role),
  /** Approve, or decline someone else's, date-of-birth correction (DOB_CORRECTION_APPROVER_ROLES names `superadmin`, so the admin too). The vetting and second-person checks are the server's. */
  approveDobCorrection: (role: string | undefined | null) => roleMeetsGate(role, SUPERADMIN_GATE),
  /** Age proofs: moderator and superadmin gates (TRN-3A routes), the admin passes. A vetted check is per person, the server's. */
  reviewAgeProofs: (role: string | undefined | null) => roleMeetsGate(role, MODERATION_GATE),
  /** Players list of an entry: editor, moderator, superadmin (the admin passes). */
  seeEntryPlayers: (role: string | undefined | null) => roleMeetsGate(role, ESTABLISHED_ROLES),
  /** The staff pages (Settings, Roles): the `superadmin` gate, so the admin too. What a row allows is the API's actionsAllowed hint. */
  manageStaff: (role: string | undefined | null) => roleMeetsGate(role, STAFF_GATE),
  /** Mark someone child-safety vetted: @SuperadminOnly(). The admin does NOT pass. */
  recordVetting: (role: string | undefined | null) => roleMeetsGate(role, SUPERADMIN_GATE, true),
  /** The whole action log (every admin's entries): hasSuperadminRank. Everyone else sees their own entries only. */
  readWholeActionLog: (role: string | undefined | null) => hasSuperadminRank(role),
};

// ---- Staff accounts: the API's admin-staff-roles.rules.ts ----

/** The roles only a superadmin may create, promote to, change, deactivate, reactivate or reset the two-factor of. */
export const SUPERADMIN_MANAGED_ROLES: readonly string[] = [ADMIN_ROLE, SUPERADMIN_ROLE];

export const mayActOnStaffRole = (callerRole: string | undefined | null, targetRole: string): boolean =>
  callerRole === SUPERADMIN_ROLE || !SUPERADMIN_MANAGED_ROLES.includes(targetRole);

export const mayAssignStaffRole = mayActOnStaffRole;

/** The plain message for a 403 with the code `superadmin_only`. */
export const SUPERADMIN_ONLY_MESSAGE = "Only a super admin can create, change or deactivate an admin or super admin account.";

// ---- Hooks ----

/** The signed-in admin's role, or undefined before the profile has loaded (or outside a provider). */
export function useAdminRole(): string | undefined {
  return useOptionalAdminAuth()?.admin?.role;
}

/** Same as useAdminRole for a screen that always sits inside the provider. */
export function useRequiredAdminRole(): string | undefined {
  return useAdminAuth().admin?.role;
}

/** `useCan(can.workMatches)`: whether the signed-in role passes a check. False before the profile has loaded. For a screen inside the provider. */
export function useCan(check: (role: string | undefined | null) => boolean): boolean {
  return check(useRequiredAdminRole());
}
