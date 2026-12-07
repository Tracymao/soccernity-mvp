// B-303: the admin's copy of the audit-log action kinds must not fall behind the backend's list
// (services/api ADMIN_ACTION_LOG_ACTIONS). A key with no entry in ACTION_KINDS shows as its raw key on a row and
// cannot be picked in the Action filter. Reads the backend constants file by path, as contactCategories.test.ts does.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ACTION_KINDS, CHILD_SAFETY_ACTION_KINDS, actionLabel, targetTypeLabel } from "./adminActionLog";

const BACKEND_READ_CONSTANTS = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "services", "api", "src", "modules", "admin-action-log", "admin-action-log-read.constants.ts",
);

/** The action STRINGS (not constant names) the backend hides from an admin who is not child-safety vetted. */
function backendChildSafetyKeys(): string[] {
  const actions = fs.readFileSync(BACKEND_CONSTANTS, "utf8");
  const byName = new Map<string, string>();
  for (const m of actions.replace(/\/\/[^\n]*/g, "").matchAll(/^\s*([A-Z_]+):\s*'([a-z_.]+)'/gm)) byName.set(m[1], m[2]);
  const read = fs.readFileSync(BACKEND_READ_CONSTANTS, "utf8");
  const block = /ADMIN_ACTION_LOG_CHILD_SAFETY_ACTIONS: readonly string\[\] = \[([\s\S]*?)\n\];/.exec(read);
  if (!block) throw new Error("ADMIN_ACTION_LOG_CHILD_SAFETY_ACTIONS not found in the backend read constants file");
  return [...block[1].replace(/\/\/[^\n]*/g, "").matchAll(/ADMIN_ACTION_LOG_ACTIONS\.([A-Z_]+)/g)].map((m) => {
    const key = byName.get(m[1]);
    if (!key) throw new Error(`No action string for ${m[1]}`);
    return key;
  });
}

const here = path.dirname(fileURLToPath(import.meta.url));
const BACKEND_CONSTANTS = path.resolve(
  here, "..", "..", "..", "..", "services", "api", "src", "modules", "admin-action-log", "admin-action-log.constants.ts",
);

function backendKeys(): string[] {
  const source = fs.readFileSync(BACKEND_CONSTANTS, "utf8");
  const block = /export const ADMIN_ACTION_LOG_ACTIONS = \{([\s\S]*?)\n\} as const;/.exec(source);
  if (!block) throw new Error("ADMIN_ACTION_LOG_ACTIONS not found in the backend constants file");
  // Drop // comments first: they mention other action strings in quotes.
  const code = block[1].replace(/\/\/[^\n]*/g, "");
  return [...code.matchAll(/^\s*[A-Z_]+:\s*'([a-z_.]+)'/gm)].map((m) => m[1]);
}

describe("audit-log action kinds: the admin copy matches the backend", () => {
  it("reads a plausible number of keys from the backend file", () => {
    expect(backendKeys().length).toBeGreaterThanOrEqual(29);
  });

  it("has a label for every action key the backend can write", () => {
    const have = new Set(ACTION_KINDS.map((kind) => kind.value));
    const missing = backendKeys().filter((key) => !have.has(key));
    expect(
      missing,
      `Add these action keys to ACTION_KINDS in apps/admin/src/api/adminActionLog.ts: ${missing.join(", ")}`,
    ).toEqual([]);
  });

  it("keeps the same order as the backend list", () => {
    const backend = backendKeys();
    const admin = ACTION_KINDS.map((kind) => kind.value).filter((key) => backend.includes(key));
    expect(admin).toEqual(backend);
  });

  it("offers no action key the backend does not know", () => {
    const backend = new Set(backendKeys());
    const extra = ACTION_KINDS.map((kind) => kind.value).filter((key) => !backend.has(key));
    expect(extra).toEqual([]);
  });

  it("labels the two keys B-303 added, and passes an unknown key through", () => {
    expect(actionLabel("report.appeal_recorded")).toBe("Appeal recorded");
    expect(actionLabel("user.username_review_decided")).toBe("Username review decided");
    expect(actionLabel("something.new")).toBe("something.new");
  });
});

// TRN-3D3. Age-proof review is child-safety work (TRN-3D1), so its audit rows are hidden from an admin who is not vetted.
describe("audit-log child-safety kinds: the admin copy matches the backend", () => {
  it("lists every action the backend hides from an unvetted reader, so the dropdown never offers a kind with no rows", () => {
    const missing = backendChildSafetyKeys().filter((key) => !CHILD_SAFETY_ACTION_KINDS.includes(key));
    expect(missing, `Add these to CHILD_SAFETY_ACTION_KINDS in apps/admin/src/api/adminActionLog.ts: ${missing.join(", ")}`).toEqual([]);
  });

  it("offers nothing the backend does not hide", () => {
    const backend = new Set(backendChildSafetyKeys());
    expect(CHILD_SAFETY_ACTION_KINDS.filter((key) => !backend.has(key))).toEqual([]);
  });

  it("labels the five age-proof actions, and the tournament targets, in words", () => {
    expect(actionLabel("tournament.age_proof_viewed")).toBe("Tournament age proof opened");
    expect(actionLabel("tournament.age_proof_file_viewed")).toBe("Tournament age proof document viewed");
    expect(actionLabel("tournament.age_proof_approved")).toBe("Tournament age proof approved");
    expect(actionLabel("tournament.age_proof_rejected")).toBe("Tournament age proof rejected");
    expect(actionLabel("tournament.player_names_set")).toBe("Tournament player names switched");
    expect(actionLabel("media.suspected_illegal_set_aside")).toBe("File set aside as suspected illegal");
    expect(targetTypeLabel("tournament_player")).toBe("Tournament player");
    expect(targetTypeLabel("tournament")).toBe("Tournament");
    expect(targetTypeLabel("something_new")).toBe("something_new");
  });
});
