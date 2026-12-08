// TRN-2D3 (Decision Log #745): the Tournaments row once shared the trophy file with Contest, so two nav entries
// showed the same glyph. This reads every nav-*.svg and fails if any two files hold identical bytes, so a copy of
// one icon under another name cannot come back.
/* global process */
import { describe, it, expect } from "vitest";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const ICONS = path.resolve(process.cwd(), "src/assets/icons");
const files = fs
  .readdirSync(ICONS)
  .filter((name) => /^nav-.*\.svg$/.test(name))
  .sort();

describe("nav icons", () => {
  it("finds the nav icons", () => {
    expect(files.length).toBeGreaterThan(1);
    expect(files).toContain("nav-tournaments.svg");
    expect(files).toContain("nav-contest.svg");
    expect(files).toContain("nav-clubs.svg");
  });

  it("has no two files with identical bytes", () => {
    const byHash = new Map<string, string[]>();
    for (const name of files) {
      const hash = crypto.createHash("sha256").update(fs.readFileSync(path.join(ICONS, name))).digest("hex");
      byHash.set(hash, [...(byHash.get(hash) ?? []), name]);
    }
    const duplicates = [...byHash.values()].filter((names) => names.length > 1).map((names) => names.join(" = "));
    expect(duplicates).toEqual([]);
  });

  it("draws the Clubs badge from the 32px Carbon glyph, drawn at 24px", () => {
    const svg = fs.readFileSync(path.join(ICONS, "nav-clubs.svg"), "utf8");
    expect(svg).toContain('viewBox="0 0 32 32"');
    expect(svg).toContain('width="24"');
    expect(svg).toContain("M23 2 24.593 5 28 5.414");
  });

  it("keeps every nav icon on currentColor, so the active and inactive colours stay pure CSS", () => {
    for (const name of files) {
      const svg = fs.readFileSync(path.join(ICONS, name), "utf8");
      expect(svg, name).toContain("currentColor");
    }
  });
});
