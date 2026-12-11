import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postcss, { type AtRule, type Declaration } from "postcss";

// Muted accounts list (sprint-6/muted-accounts-list). jsdom lays nothing out, so this reads the stylesheet text:
// the new sheet uses tokens only, nothing under 12px, only the token radii; and the Blocked users sheet whose
// classes the list reuses still has a reduced-motion block for its transitions and animations and a
// :focus-visible rule for each interactive class the list uses.
const HERE = path.dirname(fileURLToPath(import.meta.url));
const read = (name: string) => readFileSync(path.join(HERE, name), "utf8");
const own = postcss.parse(read("MutedAccountsList.css"));
const shared = postcss.parse(read("BlockedUsersPage.css"));

function decls(root: postcss.Root): Declaration[] {
  const out: Declaration[] = [];
  root.walkDecls((d) => {
    out.push(d);
  });
  return out;
}

describe("MutedAccountsList.css", () => {
  it("uses tokens for every colour, never a literal (system colours only inside forced-colors)", () => {
    for (const d of decls(own)) {
      if (/^(color|background|background-color|border|border-left|border-color|border-left-color)$/.test(d.prop)) {
        expect(d.value, `${d.prop}: ${d.value}`).toMatch(/var\(--sn-|CanvasText/);
      }
      expect(d.value, d.prop).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i);
    }
  });

  it("sets no font size under 12px", () => {
    for (const d of decls(own)) {
      if (d.prop === "font" || d.prop === "font-size") {
        const px = d.value.match(/(\d+(?:\.\d+)?)px/);
        if (px) expect(Number(px[1]), d.value).toBeGreaterThanOrEqual(12);
      }
    }
  });

  it("sets no radius of its own (rows and buttons take the shared token radii)", () => {
    for (const d of decls(own).filter((x) => x.prop.includes("radius"))) {
      expect(d.value).toMatch(/^var\(--sn-radius-(sm|md|lg|xl|full)\)$/);
    }
  });

  it("has no transition or animation of its own, so needs no reduced-motion block", () => {
    expect(decls(own).filter((d) => /^(transition|animation)/.test(d.prop))).toEqual([]);
  });
});

describe("the Blocked users sheet the list reuses", () => {
  it("every transition and animation class is switched off under prefers-reduced-motion", () => {
    const moving = new Set<string>();
    shared.walkRules((rule) => {
      if (rule.parent?.type === "atrule") return;
      if (rule.some((n) => n.type === "decl" && /^(transition|animation)/.test((n as Declaration).prop))) {
        rule.selectors.forEach((s) => moving.add(s.split(/[ :]/)[0]));
      }
    });
    let reduced = "";
    shared.walkAtRules("media", (at: AtRule) => {
      if (/prefers-reduced-motion/.test(at.params)) reduced += at.toString();
    });
    expect(reduced).not.toBe("");
    for (const cls of ["blocked-users__list", "blocked-users__error", "blocked-users__unblock", "blocked-users__more", "blocked-users__retry"]) {
      expect(moving.has(`.${cls}`), cls).toBe(true);
      expect(reduced, cls).toContain(`.${cls}`);
    }
  });

  it("has a :focus-visible rule for each interactive class the list uses", () => {
    const css = read("BlockedUsersPage.css");
    for (const cls of ["blocked-users__unblock", "blocked-users__more", "blocked-users__retry"]) {
      expect(css, cls).toContain(`.${cls}:focus-visible`);
    }
  });
});
