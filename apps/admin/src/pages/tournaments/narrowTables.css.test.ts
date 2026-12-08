// TRN-4J2: the card layout for the Tournaments list, the Entries table and the detail areas table. jsdom does not lay
// out CSS, so this reads the stylesheet: the narrow block exists, every selector in it is scoped to one of the three
// tables (so no other .ct-table in Admin changes), the name column keeps a floor, and the touch targets are 44px.
// The real-viewport check (320, 360, 390, 820, 1280) is in the PR report.
/* global process */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const css = fs.readFileSync(path.resolve(process.cwd(), "src/pages/tournaments/tournaments.css"), "utf8");
const start = css.indexOf("@media (max-width: 1279px)");
const block = css.slice(start).replace(/\/\*[\s\S]*?\*\//g, "");

describe("narrow tournament tables", () => {
  it("has the card block", () => {
    expect(start).toBeGreaterThan(-1);
    expect(block).toMatch(/\.ct-table__row--head,?[\s\S]*display: none/);
  });

  it("scopes every selector in the block to one of the three tables", () => {
    const selectors = [...block.matchAll(/([^{}]+)\{/g)].map((m) => m[1]).filter((s) => !s.trim().startsWith("@"));
    expect(selectors.length).toBeGreaterThan(10);
    for (const group of selectors) {
      for (const sel of group.split(",").map((s) => s.trim()).filter(Boolean)) {
        expect(sel, sel).toMatch(/^\.tn-(list|entries|areas)\b/);
      }
    }
  });

  it("gives every action a 44px target", () => {
    expect(block).toMatch(/\.tn-list \.ct-table__row > :nth-child\(8\) \.ct-link[\s\S]*?min-height: 44px/);
    expect(block).toMatch(/\.tn-entries \.ct-form-actions \.ct-btn \{ min-height: 44px/);
    expect(block).toMatch(/\.tn-areas \.tn-row-controls \.tn-icon-btn \{ width: 44px; height: 44px/);
  });

  it("keeps the name column from collapsing on the wide tables", () => {
    const wide = css.slice(0, start);
    expect(wide).not.toMatch(/\.tn-(list|entries|areas)[^{]*\{[^}]*grid-template-columns: (28px )?minmax\(0, 1fr\)/);
  });
});
