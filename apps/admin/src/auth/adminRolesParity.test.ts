// The Console's copy of the role list, the role words and the coordinator's reachable routes must not drift from the API (TRN-4D).
// Reads the API's source files by path, as contactCategories.test.ts and actionLogKinds.test.ts do.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ADMIN_ROLE_DETAILS, ADMIN_STAFF_ROLES, ADMIN_STAFF_ROLE_PICKER_ORDER, roleLabel } from "../api/adminStaff";
import { COORDINATOR_ROLE, ESTABLISHED_ROLES, FINISH_TOURNAMENT_GATE, roleMeetsGate } from "./adminRoles";
import { ADMIN_NAV_PRIMARY, ADMIN_NAV_SETTINGS, navItemsFor } from "../layout/adminNav";

const API = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "services", "api", "src", "modules");
const constants = fs.readFileSync(path.join(API, "admin-staff-roles", "admin-staff-roles.constants.ts"), "utf8");
const matrix = fs.readFileSync(path.join(API, "admin-staff-roles", "admin-role-matrix.spec.ts"), "utf8");

describe("the role list and the role words match the API", () => {
  it("ADMIN_STAFF_ROLES is the API's ADMIN_USER_ROLES, in the same order", () => {
    const block = /export const ADMIN_USER_ROLES = \[([^\]]*)\]/.exec(constants);
    expect(block).not.toBeNull();
    const api = [...block![1].matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
    expect([...ADMIN_STAFF_ROLES]).toEqual(api);
  });

  it("the role picker lists every role exactly once", () => {
    expect([...ADMIN_STAFF_ROLE_PICKER_ORDER].sort()).toEqual([...ADMIN_STAFF_ROLES].sort());
  });

  it("each role's label and sentence are the API's ADMIN_ROLE_EMAIL_DETAILS wording", () => {
    const block = /ADMIN_ROLE_EMAIL_DETAILS[^=]*= \{([\s\S]*?)\n\};/.exec(constants);
    expect(block).not.toBeNull();
    const code = block![1].replace(/^\s*\/\/[^\n]*/gm, "");
    for (const role of ADMIN_STAFF_ROLES) {
      const entry = new RegExp(`(?<![a-z_])${role}: \\{\\s*label: '([^']*)',\\s*(?://[^\\n]*\\s*)?sentence:\\s*(?://[^\\n]*\\s*)?'((?:[^'\\\\]|\\\\.)*)'`).exec(code);
      expect(entry, `API entry for ${role}`).not.toBeNull();
      // The Console capitalises the label ("Super admin"); the words are the API's.
      expect(ADMIN_ROLE_DETAILS[role].label.toLowerCase()).toBe(entry![1].toLowerCase());
      expect(ADMIN_ROLE_DETAILS[role].sentence).toBe(entry![2].replace(/\\'/g, "'"));
    }
  });

  it("an unknown role is shown as it came", () => {
    expect(roleLabel("tournament_coordinator")).toBe("Tournament coordinator");
    expect(roleLabel("something_new")).toBe("something_new");
  });
});

/** The routes the API's matrix spec lists for the coordinator (self-service, the three reads, matches and fixtures). */
function coordinatorRoutes(): Set<string> {
  const out = new Set<string>();
  for (const name of ["SELF_SERVICE", "TOURNAMENT_READS", "CLUB_READS", "MATCH_ROUTES", "FIXTURE_ROUTES"]) {
    const block = new RegExp(`const ${name} = \\[([\\s\\S]*?)\\];`).exec(matrix);
    if (!block) throw new Error(`${name} not found in the API's role matrix spec`);
    for (const m of block[1].replace(/\/\/[^\n]*/g, "").matchAll(/'((?:GET|POST|PUT|PATCH|DELETE) [^']+)'/g)) out.add(m[1]);
  }
  return out;
}

/** "GET admin/tournaments?x=1" style route strings in the nav use the API's own path form. */
const normalise = (route: string) => route.replace(/\?.*$/, "");

describe("the nav never shows a coordinator a row whose screen the API would refuse", () => {
  const reachable = coordinatorRoutes();

  it("finds a believable list of coordinator routes in the API spec (so a broken reader cannot pass by finding none)", () => {
    expect(reachable.size).toBeGreaterThanOrEqual(30);
    expect(reachable.has("GET admin/tournaments")).toBe(true);
    expect(reachable.has("POST admin/tournaments/:id/matches/:matchId/reopen")).toBe(false);
  });

  it("every row shown to a coordinator calls only routes the coordinator may reach", () => {
    const shown = navItemsFor(COORDINATOR_ROLE);
    const rows = [...shown.primary, ...(shown.settings ? [shown.settings] : [])];
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) for (const route of row.apiRoutes) expect(reachable.has(normalise(route)), `${row.label}: ${route}`).toBe(true);
  });

  it("a coordinator sees the Tournaments and Clubs rows only", () => {
    const shown = navItemsFor(COORDINATOR_ROLE);
    expect(shown.primary.map((i) => i.key)).toEqual(["tournaments", "clubs"]);
    expect(shown.settings).toBeNull();
  });

  it("the spec would catch a row added with a gate that names the coordinator by accident", () => {
    const all = [...ADMIN_NAV_PRIMARY, ADMIN_NAV_SETTINGS];
    const leaked = all.filter((row) => roleMeetsGate(COORDINATOR_ROLE, row.gate)).filter((row) => row.apiRoutes.some((r) => !reachable.has(normalise(r))));
    expect(leaked.map((r) => r.key)).toEqual([]);
  });

  it("every other row's gate is a gate the coordinator cannot pass (the established roles, moderator and superadmin)", () => {
    for (const row of [...ADMIN_NAV_PRIMARY, ADMIN_NAV_SETTINGS]) {
      if (row.key === "tournaments" || row.key === "clubs") continue;
      expect(roleMeetsGate(COORDINATOR_ROLE, row.gate), row.key).toBe(false);
    }
    expect(ESTABLISHED_ROLES).not.toContain(COORDINATOR_ROLE);
  });
});

describe("the finish gate matches the API's FINISHERS (TRN-4F1)", () => {
  it("names exactly the roles admin-tournaments.controller.ts gives finish-check and finish", () => {
    const controller = fs.readFileSync(path.join(API, "admin-tournaments", "admin-tournaments.controller.ts"), "utf8");
    const block = /const FINISHERS = \[([^\]]*)\]/.exec(controller);
    expect(block).not.toBeNull();
    const api = block![1].split(",").map((w) => w.trim().replace(/^ADMIN_ROLE$/, "'admin'").replace(/'/g, "")).filter(Boolean);
    expect([...FINISH_TOURNAMENT_GATE].sort()).toEqual(api.sort());
    expect(/@Post\(':id\/finish'\)[\s\S]{0,80}@AdminRoles\(\.\.\.FINISHERS\)/.test(controller)).toBe(true);
    expect(/@Get\(':id\/finish-check'\)[\s\S]{0,60}@AdminRoles\(\.\.\.FINISHERS\)/.test(controller)).toBe(true);
  });
});
