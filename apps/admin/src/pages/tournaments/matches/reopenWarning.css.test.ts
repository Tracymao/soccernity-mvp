// A29-A: the Reopen dialog's warning. jsdom does not lay out CSS, so this reads the stylesheets the dialog uses: the one rule this
// change adds is tokens only, draws the disabled button navy on grey (not white on a lighter navy), adds no transition and no text
// under 12px; the callout the warning reuses and the focus rule for the dialog's buttons are still there.
/* global process */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const read = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const matches = read("src/pages/tournaments/matches/matches.css");
const contest = read("src/pages/contest/contest.css");
const twoFactor = read("src/pages/two-factor/twoFactor.css");

const rule = matches.match(/\.tf-dialog \.tf-btn\.tm-reopen-blocked:disabled\s*\{([^}]*)\}/);

describe("the Reopen warning styles", () => {
  it("has the one disabled-button rule, scoped to the dialog and to the blocked Reopen button", () => {
    expect(rule).not.toBeNull();
  });

  it("uses tokens only: no hex, rgb or hsl colour", () => {
    expect(rule![1]).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
    expect(rule![1]).toMatch(/background-color: var\(--sn-icon-inactive\)/);
    expect(rule![1]).toMatch(/color: var\(--sn-text-primary\)/);
  });

  it("draws no text under 12px, and no transition or animation (so nothing needs a reduced-motion block)", () => {
    expect(rule![1]).not.toMatch(/font-size:\s*(\d|1[01])px/);
    expect(rule![1]).not.toMatch(/transition|animation/);
  });

  it("reuses the callout the page already has (note with a bar), with 12px or more text and no new radius", () => {
    const callout = contest.match(/\.ct-callout\s*\{([^}]*)\}/)![1];
    expect(callout).toMatch(/font-size: 1[2-9]px/);
    expect(callout).toMatch(/border-radius: var\(--sn-radius-sm\)/);
    expect(contest).toMatch(/\.ct-callout__bar\s*\{/);
  });

  it("keeps the focus ring on the dialog's buttons", () => {
    expect(twoFactor).toMatch(/\.tf-btn:focus-visible/);
  });
});
