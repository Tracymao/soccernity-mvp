// Decision Log #904: the Preferred Club field's stylesheet. Reads CSS only.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(HERE, "PreferredClubField.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

describe("PreferredClubField.css", () => {
  it("uses tokens only: no hex, rgb or hsl colours", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
  });

  it("takes radii only from the radius tokens", () => {
    const radii = [...css.matchAll(/border-radius:\s*([^;]+);/g)].map((m) => m[1].trim());
    expect(radii.length).toBeGreaterThan(0);
    for (const value of radii) expect(value).toMatch(/^var\(--sn-radius-(sm|md|lg|xl|full)\)$/);
  });

  it("has no font size under 12px (sizes come from the type tokens, none is a literal under 12)", () => {
    for (const m of css.matchAll(/font(?:-size)?:\s*[^;]*?(\d+(?:\.\d+)?)px/g)) {
      expect(Number(m[1])).toBeGreaterThanOrEqual(12);
    }
    for (const m of css.matchAll(/var\(--sn-text-([a-z-]+)-size\)/g)) {
      expect(["caption", "body-sm", "body", "nav", "body-lg", "lead", "title-sm", "title", "headline", "display", "hero"]).toContain(m[1]);
    }
  });

  it("has a prefers-reduced-motion block wherever there is a transition or animation", () => {
    if (/\btransition\s*:|\banimation\s*:/.test(css)) expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
  });

  it("has :focus-visible rules for every interactive class", () => {
    for (const cls of ["preferred-club__button", "preferred-club__link", "preferred-club__search"]) {
      expect(css).toMatch(new RegExp(`\\.${cls}:focus-visible`));
    }
  });
});
