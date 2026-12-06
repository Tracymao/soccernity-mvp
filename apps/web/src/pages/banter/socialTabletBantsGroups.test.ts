import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postcss, { type AtRule, type Declaration, type Rule } from "postcss";

// Tablet review of Bants and Groups (Decision Log #779). jsdom lays nothing out, so this reads the three
// stylesheets the pass touched and pins what it promises. The tokens, radius, type, reduced-motion and
// focus-ring rules for every Bants sheet and for the Groups sheet are already guarded by banterPremium.test.ts
// and groupsPremium.test.ts; the same checks run here on the touched sheets only, so a change to one of them
// that this pass did not make still fails in one place. The measured results (no horizontal overflow, nothing
// clipped at 768, 820, 1024, 1280 and 390) are in docs/web-social-tablet-bants-groups-report.md.
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, "..", "..");
const read = (file: string) => readFileSync(path.join(SRC, file), "utf8");

const PAGE = "pages/banter/BanterPage.css";
const CONTROLS = "pages/banter/BanterRoomControls.css";
const GROUPS = "pages/community-groups/CommunityGroupsPage.css";
const TOUCHED = [PAGE, CONTROLS, GROUPS];

/** Every width media query in each touched sheet on main, before this pass. A new value in a sheet is a new breakpoint. */
const BREAKPOINTS_ON_MAIN: Record<string, number[]> = {
  [PAGE]: [700, 900, 1100],
  [CONTROLS]: [820],
  [GROUPS]: [340, 360, 400, 560],
};

const RADIUS_TOKEN = /^var\(--sn-radius-(sm|md|lg|xl|full)\)$/;
const ALLOWED_RADIUS_LITERALS = new Set(["0", "2px", "4px", "50%", "inherit"]);

function parse(file: string) {
  return postcss.parse(read(file));
}

function inMedia(node: { parent?: unknown }, query: RegExp): boolean {
  let parent = node.parent as { type: string; name?: string; params?: string; parent?: unknown } | undefined;
  while (parent && parent.type !== "root") {
    if (parent.type === "atrule" && parent.name === "media" && query.test(parent.params ?? "")) return true;
    parent = parent.parent as typeof parent;
  }
  return false;
}

const inReducedMotion = (node: { parent?: unknown }) => inMedia(node, /prefers-reduced-motion/);

function decls(file: string): Declaration[] {
  const out: Declaration[] = [];
  parse(file).walkDecls((d) => {
    out.push(d);
  });
  return out;
}

/** The declarations of every rule whose selector list contains `selector`, inside an @media whose params match `media` (or at the top level). */
function ruleDecls(file: string, selector: string, media?: RegExp): Record<string, string> {
  const found: Record<string, string> = {};
  parse(file).walkRules((rule: Rule) => {
    if (!rule.selectors.map((s) => s.replace(/\s+/g, " ").trim()).includes(selector)) return;
    const parent = rule.parent as AtRule | undefined;
    const isMedia = parent?.type === "atrule" && parent.name === "media";
    if (media ? !(isMedia && media.test(parent!.params)) : isMedia) return;
    rule.walkDecls((d) => {
      found[d.prop] = d.value.replace(/\s+/g, " ").trim();
    });
  });
  return found;
}

describe.each(TOUCHED)("%s: the social premium values hold", (file) => {
  it("uses tokens for colour: no hex and no rgb() literal", () => {
    for (const d of decls(file)) {
      expect(d.value, `${d.prop}: ${d.value}`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(d.value, `${d.prop}: ${d.value}`).not.toMatch(/\brgba?\(/);
    }
  });

  it("uses only the radius scale", () => {
    for (const d of decls(file)) {
      if (d.prop !== "border-radius") continue;
      const parts = d.value.split(/\s+/);
      for (const part of parts) {
        expect(RADIUS_TOKEN.test(part) || ALLOWED_RADIUS_LITERALS.has(part), `${d.value}`).toBe(true);
      }
    }
  });

  it("sets no text under 12px", () => {
    for (const d of decls(file)) {
      if (d.prop !== "font-size" && d.prop !== "font") continue;
      for (const match of d.value.matchAll(/(\d+(?:\.\d+)?)px/g)) {
        // `font` shorthand also carries a line height after a slash; only the size before it is a type size.
        const before = d.value.slice(0, match.index ?? 0);
        if (d.prop === "font" && before.includes("/")) continue;
        expect(Number(match[1]), `${d.prop}: ${d.value}`).toBeGreaterThanOrEqual(12);
      }
    }
  });

  it("has a prefers-reduced-motion block wherever there is a transition or an animation", () => {
    const moving = decls(file).filter((d) => /^(transition|animation)(-|$)/.test(d.prop) && !inReducedMotion(d));
    const real = moving.filter((d) => !/^(none|0s?)$/.test(d.value.trim()));
    if (real.length > 0) {
      const blocks: AtRule[] = [];
      parse(file).walkAtRules("media", (a) => {
        if (/prefers-reduced-motion/.test(a.params)) blocks.push(a);
      });
      expect(blocks.length, `${file} moves things but has no reduced-motion block`).toBeGreaterThan(0);
    }
  });

  it("puts every :hover rule inside @media (hover: hover)", () => {
    parse(file).walkRules((rule) => {
      if (!/:hover/.test(rule.selector)) return;
      expect(inMedia(rule, /hover:\s*hover/), `${rule.selector} is a bare :hover rule`).toBe(true);
    });
  });
});

describe("focus rings are still declared for the interactive classes this pass touched", () => {
  it.each([
    [PAGE, ".banter-join__button"],
    [CONTROLS, ".banter-modal__input"],
    [CONTROLS, ".banter-room-topic-add"],
  ])("%s has a :focus-visible rule for %s", (file, cls) => {
    const text = read(file);
    expect(new RegExp(`${cls.replace(".", "\\.")}[^{}]*:focus-visible`).test(text), `${cls}:focus-visible`).toBe(true);
  });
});

describe("load order: the shared control sheet comes before the page sheet", () => {
  it.each([
    ["pages/BanterPage.tsx", "./banter/BanterPage.css"],
    ["pages/banter/BanterModal.tsx", "./BanterRoomControls.css"],
    ["pages/CommunityGroupsPage.tsx", "./community-groups/CommunityGroupsPage.css"],
    ["pages/CommunityGroupPage.tsx", "./community-groups/CommunityGroupsPage.css"],
    ["pages/CreateCommunityGroupPage.tsx", "./community-groups/CommunityGroupsPage.css"],
  ])("%s imports socialControls.css before %s", (file, sheet) => {
    const text = read(file);
    const shared = /import "(?:\.\.\/)+styles\/socialControls\.css";/.exec(text);
    expect(shared, `${file} imports socialControls.css`).not.toBeNull();
    const page = text.indexOf(`import "${sheet}";`);
    expect(page).toBeGreaterThan(-1);
    expect(shared!.index).toBeLessThan(page);
  });
});

describe("no new breakpoint: only the width media queries main already had", () => {
  it.each(TOUCHED)("%s", (file) => {
    const widths = new Set<number>();
    parse(file).walkAtRules("media", (a) => {
      for (const m of a.params.matchAll(/\(\s*(?:min|max)-width:\s*(\d+(?:\.\d+)?)px\s*\)/g)) widths.add(Number(m[1]));
      // An em or rem width query would be a breakpoint in another unit.
      expect(a.params, `${a.params}`).not.toMatch(/-width:\s*[\d.]+r?em/);
    });
    for (const w of widths) expect(BREAKPOINTS_ON_MAIN[file], `${file} has a new ${w}px breakpoint`).toContain(w);
  });
});

describe("Bants room rows on a tablet", () => {
  const stacked = (media: RegExp) => ruleDecls(PAGE, ".banter-room", media);

  it("a room name wraps instead of widening the row: min-width 0 and overflow-wrap anywhere", () => {
    const name = ruleDecls(PAGE, ".banter-room__name");
    expect(name["min-width"]).toBe("0");
    expect(name["overflow-wrap"]).toBe("anywhere");
  });

  it("up to 900px the row sits side by side again, with Join at its natural width", () => {
    expect(stacked(/max-width:\s*900px/)["flex-direction"]).toBe("row");
    expect(ruleDecls(PAGE, ".banter-room .banter-join", /max-width:\s*900px/)["align-items"]).toBe("flex-end");
    const button = ruleDecls(PAGE, ".banter-room .banter-join__button", /max-width:\s*900px/);
    expect(button.width).toBe("auto");
    expect(button["min-width"]).toBe("96px");
  });

  it("up to 700px (a phone) the row stacks again with a full-width button, so the phone layout is unchanged", () => {
    expect(stacked(/max-width:\s*700px/)["flex-direction"]).toBe("column");
    expect(ruleDecls(PAGE, ".banter-room .banter-join__button", /max-width:\s*700px/).width).toBe("100%");
  });

  it("the 900px row rule comes after the 1100px stack rule and before the 700px one, so each wins in its own range", () => {
    const css = read(PAGE);
    const at = (p: string) => css.indexOf(`@media (max-width: ${p}px)`);
    expect(at("1100")).toBeGreaterThan(-1);
    expect(at("1100")).toBeLessThan(css.indexOf("flex-direction: row;", at("1100")));
    const rowRule = css.indexOf("flex-direction: row;", at("1100"));
    expect(rowRule).toBeLessThan(at("700"));
  });

  it("keeps the phone order: the single column lists rooms, then the profile card, then the right column", () => {
    const grid = ruleDecls(PAGE, ".banter", /max-width:\s*900px/);
    expect(grid["grid-template-areas"].replace(/\s+/g, " ")).toBe('"center" "left" "right"');
  });
});

describe("44px hit areas on the Bants list (drawn nothing, so no pixel moves)", () => {
  it("a category tab's hit area is 2px past every side: 44 tall on a 40px tab, 44 or more wide on the 41 to 42px All tab", () => {
    expect(ruleDecls(PAGE, ".banter-category::after").inset).toBe("-2px");
    expect(ruleDecls(PAGE, ".banter-categories").gap).toBe("8px");
  });

  it("the room link is 40 tall and gets a 2px hit area above and below, inside the row's 14px padding", () => {
    expect(ruleDecls(PAGE, ".banter-room__link").position).toBe("relative");
    expect(ruleDecls(PAGE, ".banter-room__link::after").inset).toBe("-2px 0");
    expect(ruleDecls(PAGE, ".banter-room").padding).toBe("14px 18px");
  });
});

describe("Add topics popover", () => {
  it("is 400 wide so the 16px placeholder fits whole, and never wider than the screen less 32px", () => {
    const pop = ruleDecls(CONTROLS, ".banter-modal--popover");
    expect(pop.width).toBe("400px");
    expect(pop["max-width"]).toBe("calc(100vw - 32px)");
  });

  it("an input that is still too narrow cuts its placeholder with an ellipsis", () => {
    expect(ruleDecls(CONTROLS, ".banter-modal__input")["text-overflow"]).toBe("ellipsis");
  });
});

describe("Community Groups chips", () => {
  it.each([".groups-chip", ".groups-badge"])("%s wraps a long unbreakable word inside its card and keeps its one-line height", (selector) => {
    const chip = ruleDecls(GROUPS, selector);
    expect(chip["max-width"]).toBe("100%");
    expect(chip["overflow-wrap"]).toBe("anywhere");
    // 6 + the 20px body-sm line + 6 = the 32px minimum, so a one-line chip does not grow.
    expect(chip.padding).toBe("6px 14px");
    expect(chip["min-height"]).toBe("32px");
  });

  it("a card badge keeps its 24px height: 4 + the 16px caption line + 4", () => {
    const chip = ruleDecls(GROUPS, ".groups-card__badges .groups-chip");
    expect(chip.padding).toBe("4px 12px");
    expect(chip["min-height"]).toBe("24px");
  });
});
