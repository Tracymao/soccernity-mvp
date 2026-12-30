// The one role helper (TRN-4D): its truth table against the API's rule (services/api admin-role-access.ts roleMeetsGate), and what each
// role may do on the screens (`can`). Five roles x every gate the screens name.
import { describe, expect, it } from "vitest";
import {
  ADMIN_ROLE,
  CLUB_MANAGER_GATE,
  CLUB_VIEWER_GATE,
  COORDINATOR_ROLE,
  EDITOR_ROLE,
  ESTABLISHED_ROLES,
  MATCH_STAFF_GATE,
  MODERATOR_ROLE,
  SUPERADMIN_GATE,
  SUPERADMIN_ONLY_MESSAGE,
  SUPERADMIN_ROLE,
  TOURNAMENT_MANAGER_GATE,
  TOURNAMENT_VIEWER_GATE,
  can,
  hasSuperadminRank,
  mayActOnStaffRole,
  mayAssignStaffRole,
  roleMeetsGate,
} from "./adminRoles";

const ROLES = [EDITOR_ROLE, MODERATOR_ROLE, SUPERADMIN_ROLE, COORDINATOR_ROLE, ADMIN_ROLE] as const;

describe("roleMeetsGate (the API's rule)", () => {
  it("a role passes a gate that names it", () => {
    expect(roleMeetsGate("editor", ["editor", "superadmin"])).toBe(true);
    expect(roleMeetsGate("tournament_coordinator", ["tournament_coordinator", "admin", "superadmin"])).toBe(true);
  });

  it("the admin passes every gate that names superadmin, unless the route is superadmin-only", () => {
    expect(roleMeetsGate("admin", ["superadmin"])).toBe(true);
    expect(roleMeetsGate("admin", ["editor", "superadmin"])).toBe(true);
    expect(roleMeetsGate("admin", ["superadmin"], true)).toBe(false);
    expect(roleMeetsGate("superadmin", ["superadmin"], true)).toBe(true);
  });

  it("the coordinator passes only a gate that names it, and the admin does not pass a gate that does not name superadmin", () => {
    expect(roleMeetsGate("tournament_coordinator", ["superadmin"])).toBe(false);
    expect(roleMeetsGate("tournament_coordinator", ["editor", "moderator", "superadmin"])).toBe(false);
    expect(roleMeetsGate("admin", ["editor", "moderator"])).toBe(false);
  });

  it("no named roles means any admin; an unknown or missing role passes a named gate never", () => {
    expect(roleMeetsGate("tournament_coordinator", [])).toBe(true);
    expect(roleMeetsGate(undefined, undefined)).toBe(true);
    expect(roleMeetsGate(undefined, ["superadmin"])).toBe(false);
    expect(roleMeetsGate("guest", ["superadmin"])).toBe(false);
  });

  it("the superadmin passes every gate here", () => {
    for (const gate of [TOURNAMENT_MANAGER_GATE, TOURNAMENT_VIEWER_GATE, MATCH_STAFF_GATE, SUPERADMIN_GATE, ESTABLISHED_ROLES]) {
      expect(roleMeetsGate("superadmin", gate)).toBe(true);
    }
  });

  it("only the superadmin has the superadmin-only rank, and the admin shares the superadmin rank", () => {
    expect(ROLES.filter((r) => hasSuperadminRank(r))).toEqual(["superadmin", "admin"]);
  });
});

describe("what each role may do (can)", () => {
  const who = (check: (role: string) => boolean) => ROLES.filter((r) => check(r));

  it("view the Clubs list and its filters: all five roles; add and edit a club: editor, admin, superadmin (R131 gates)", () => {
    expect(who(can.viewClubs)).toEqual([...ROLES]);
    expect(who(can.manageClubs)).toEqual(["editor", "superadmin", "admin"]);
  });
  it("the club gates are the API's: READ_ROLES (plus the admin) and editor + superadmin", () => {
    expect([...CLUB_VIEWER_GATE].sort()).toEqual([...ROLES].sort());
    expect([...CLUB_MANAGER_GATE]).toEqual(["editor", "superadmin"]);
  });
  it("view the tournaments list, one tournament and its entries: all five roles", () => {
    expect(who(can.viewTournaments)).toEqual([...ROLES]);
  });
  it("create and edit tournaments, and Start: editor, admin, superadmin (never the coordinator or a moderator)", () => {
    expect(who(can.manageTournaments)).toEqual(["editor", "superadmin", "admin"]);
    expect(who(can.startTournament)).toEqual(["editor", "superadmin", "admin"]);
  });
  it("the three tournament settings, the stage settings, the player-names switch and Reopen: admin and superadmin only", () => {
    for (const check of [can.setTournamentSettings, can.setPlayerNames, can.reopenMatch]) expect(who(check)).toEqual(["superadmin", "admin"]);
  });
  it("work the matches and reveal an emergency contact: coordinator, admin, superadmin", () => {
    expect(who(can.workMatches)).toEqual(["superadmin", "tournament_coordinator", "admin"]);
    expect(who(can.revealEmergencyContact)).toEqual(["superadmin", "tournament_coordinator", "admin"]);
  });
  it("the organiser, creator and decision note: everyone with the full shape, never the coordinator", () => {
    expect(who(can.seeFullTournamentShape)).toEqual(["editor", "moderator", "superadmin", "admin"]);
  });
  it("age proofs: moderator, superadmin and admin (an editor and a coordinator never)", () => {
    expect(who(can.reviewAgeProofs)).toEqual(["moderator", "superadmin", "admin"]);
  });
  it("the staff pages: superadmin and admin; recording vetting: the superadmin alone", () => {
    expect(who(can.manageStaff)).toEqual(["superadmin", "admin"]);
    expect(who(can.recordVetting)).toEqual(["superadmin"]);
    expect(who(can.approveDobCorrection)).toEqual(["superadmin", "admin"]);
  });
  it("finishing a tournament: superadmin and admin only (TRN-4F1 names exactly those two); never an editor, moderator or coordinator", () => {
    expect(who(can.finishTournament)).toEqual(["superadmin", "admin"]);
  });
  it("the whole action log: superadmin and admin; the rest see their own", () => {
    expect(who(can.readWholeActionLog)).toEqual(["superadmin", "admin"]);
  });
  it("nothing is allowed before the role is known", () => {
    for (const check of Object.values(can)) expect(check(undefined)).toBe(false);
  });
});

describe("staff accounts (only a superadmin acts on an admin or superadmin account)", () => {
  it.each([
    ["superadmin", "admin", true],
    ["superadmin", "superadmin", true],
    ["superadmin", "editor", true],
    ["admin", "editor", true],
    ["admin", "moderator", true],
    ["admin", "tournament_coordinator", true],
    ["admin", "admin", false],
    ["admin", "superadmin", false],
  ])("%s acting on a %s account: %s", (caller, target, allowed) => {
    expect(mayActOnStaffRole(caller, target)).toBe(allowed);
    expect(mayAssignStaffRole(caller, target)).toBe(allowed);
  });

  it("says the 403 in the founder's words", () => {
    expect(SUPERADMIN_ONLY_MESSAGE).toBe("Only a super admin can create, change or deactivate an admin or super admin account.");
  });
});
