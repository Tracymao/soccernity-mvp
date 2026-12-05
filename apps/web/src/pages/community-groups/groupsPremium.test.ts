import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postcss, { type AtRule, type Declaration, type Rule } from "postcss";
import { colors } from "@soccernity/shared";

// Community Groups premium pass (Decision Log #709). jsdom lays nothing out, so this reads the
// stylesheet text: tokens only, the radius scale, nothing under 12px, a reduced-motion block for
// every transition and animation, a :focus-visible rule per interactive class, and the load order
// of the shared sheet. Measured sizes (48px controls, 40px roster buttons) are in the report;
// this guards the declarations that produce them.
const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..");
const SRC = path.join(PAGES, "..");
const read = (file: string) => readFileSync(file, "utf8");

const SHEET = path.join(HERE, "CommunityGroupsPage.css");
const SHARED = path.join(SRC, "styles/socialControls.css");
const css = read(SHEET);
const root = postcss.parse(css);

function decls(): Declaration[] {
  const found: Declaration[] = [];
  root.walkDecls((decl) => {
    found.push(decl);
  });
  return found;
}

function rules(): Rule[] {
  const found: Rule[] = [];
  root.walkRules((rule) => {
    found.push(rule);
  });
  return found;
}

const reducedBlocks = (): AtRule[] => {
  const found: AtRule[] = [];
  root.walkAtRules("media", (media) => {
    if (/prefers-reduced-motion:\s*reduce/.test(media.params)) found.push(media);
  });
  return found;
};

const ALLOWED_RADIUS = new Set([
  "var(--sn-radius-sm)",
  "var(--sn-radius-md)",
  "var(--sn-radius-lg)",
  "var(--sn-radius-xl)",
  "var(--sn-radius-full)",
  "50%",
]);

const INTERACTIVE = [
  ".groups-btn--create",
  ".groups-btn",
  ".groups-empty__action",
  ".groups-card",
  ".groups-load-more",
  ".groups-join__button",
  ".groups-roster__follow",
  ".groups-segmented__option",
  ".groups-back",
  ".groups-filterbar__reset",
  ".groups-status a",
  ".groups-filterbar__search-input",
  ".groups-filterbar__input",
  ".groups-field__input",
];

describe("Community Groups stylesheet", () => {
  it("is valid CSS with balanced braces", () => {
    expect(() => postcss.parse(css)).not.toThrow();
    let depth = 0;
    for (const char of css.replace(/\/\*[\s\S]*?\*\//g, "")) {
      if (char === "{") depth += 1;
      if (char === "}") depth -= 1;
      expect(depth).toBeGreaterThanOrEqual(0);
    }
    expect(depth).toBe(0);
  });

  it("takes every colour from tokens: no hex, rgb(), hsl(), named white or black", () => {
    const stripped = css.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(stripped).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|color-mix\(|:\s*(white|black|#fff)\b/i);
  });

  it("keeps to the radius scale: tokens and 50% only", () => {
    const radii = decls().filter((d) => d.prop === "border-radius");
    expect(radii.length).toBeGreaterThan(10);
    for (const radius of radii) expect(ALLOWED_RADIUS.has(radius.value)).toBe(true);
  });

  it("uses the foundations type scale and font stacks, and no font under 12px", () => {
    const stripped = css.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(stripped).not.toMatch(/"Inter"|"Montserrat"|sans-serif/);
    const literal: number[] = [];
    for (const decl of decls().filter((d) => d.prop === "font" || d.prop === "font-size")) {
      // font: <weight> <size> / <line> <family> -- the size is the second token of the shorthand.
      const size = decl.prop === "font" ? decl.value.split(/\s+/)[1] : decl.value;
      if (!size.startsWith("var(--sn-text-")) {
        // The only sizes set as a number: the 26px mobile form title (kept from before, the scale has
        // no mobile sizes) and the 1 line-height-only monogram shorthands, which carry a var size.
        const px = /^(\d+(?:\.\d+)?)px$/.exec(size);
        if (px) literal.push(Number(px[1]));
        else expect(size).toMatch(/^var\(--sn-text-/);
      }
    }
    for (const px of literal) expect(px).toBeGreaterThanOrEqual(12);
    expect(literal.filter((px) => px !== 26)).toEqual([]);
  });

  it("sets headings in Montserrat and everything else in Inter", () => {
    const families = new Map<string, string>();
    for (const rule of rules()) {
      for (const decl of rule.nodes.filter((n): n is Declaration => n.type === "decl" && n.prop === "font")) {
        families.set(rule.selector, decl.value);
      }
    }
    const display = [...families].filter(([, v]) => v.includes("var(--sn-font-display)")).map(([s]) => s);
    expect(display.sort()).toEqual(
      [
        ".groups-page__title,\n.groups-form__title",
        ".groups-empty__title",
        ".groups-detail__name",
        ".groups-section__title",
      ].sort(),
    );
    for (const [selector, value] of families) {
      if (!display.includes(selector)) expect(`${selector}: ${value}`).toContain("var(--sn-font-ui)");
      expect(value.startsWith("600") || value.startsWith("400")).toBe(true);
    }
  });

  it("sets 48px controls and 40px roster buttons from the shared variables", () => {
    for (const selector of [
      ".groups-filterbar__search-input",
      ".groups-filterbar__input",
      ".groups-field__input",
      ".groups-join__button",
      ".groups-empty__action",
      ".groups-load-more",
    ]) {
      const rule = rules().find((r) => r.selector === selector);
      expect(rule, selector).toBeDefined();
      expect(rule?.nodes.some((n) => n.type === "decl" && n.prop === "height" && n.value === "var(--social-control-height)")).toBe(true);
    }
    const follow = rules().find((r) => r.selector === ".groups-roster__follow");
    expect(follow?.nodes.some((n) => n.type === "decl" && n.prop === "height" && n.value === "var(--social-control-compact)")).toBe(true);
    // The 44px hit area of the 40px button comes from ::after, not a taller button.
    expect(rules().some((r) => r.selector === ".groups-roster__follow::after")).toBe(true);
    // Control borders use the shared mix; card and row borders stay on the decoration token.
    for (const selector of [".groups-filterbar__input", ".groups-field__input", ".groups-roster__follow"]) {
      const border = rules().find((r) => r.selector === selector)?.nodes.find((n): n is Declaration => n.type === "decl" && n.prop === "border");
      expect(border?.value).toBe("1px solid var(--social-border)");
    }
    for (const selector of [".groups-card", ".groups-empty", ".groups-form__card", ".groups-filterbar"]) {
      const border = rules().find((r) => r.selector === selector)?.nodes.find((n): n is Declaration => n.type === "decl" && n.prop === "border");
      expect(border?.value).toBe("1px solid var(--sn-icon-inactive)");
    }
  });

  it.each(INTERACTIVE)("%s has a :focus-visible rule", (selector) => {
    const focusRules = rules().filter((r) => r.selectors.some((s) => s.includes(":focus-visible")));
    const flat = focusRules.map((r) => r.selector).join("\n");
    expect(flat).toContain(selector);
    const withOutline = focusRules.filter((r) => r.selector.includes(selector));
    expect(
      withOutline.some((r) =>
        r.nodes.some((n) => n.type === "decl" && n.prop === "outline" && n.value === "2px solid var(--sn-brand-navy)"),
      ),
    ).toBe(true);
  });

  it("never removes an outline", () => {
    for (const decl of decls()) {
      if (decl.prop === "outline" || decl.prop === "outline-style") expect(decl.value).not.toMatch(/^(none|0)$/);
    }
  });

  describe("motion", () => {
    it("has a prefers-reduced-motion block wherever there is a transition or animation", () => {
      const motion = decls().filter((d) => d.prop === "transition" || d.prop === "animation");
      expect(motion.length).toBeGreaterThan(0);
      expect(reducedBlocks().length).toBeGreaterThan(0);
      const reduced = reducedBlocks().map((b) => b.toString()).join("\n");
      expect(reduced).toMatch(/transition:\s*none/);
      expect(reduced).toMatch(/animation:\s*none/);
    });

    it("turns off every selector that is transitioned or animated", () => {
      const transitioned = rules().find(
        (r) => r.parent?.type === "root" && r.nodes.some((n) => n.type === "decl" && n.prop === "transition"),
      );
      const transitionedClasses = new Set(transitioned?.selector.match(/\.groups-[\w-]+/g));
      expect(transitionedClasses.size).toBeGreaterThan(8);
      const reducedTransition = reducedBlocks()
        .flatMap((b) => b.nodes ?? [])
        .filter((n): n is Rule => n.type === "rule" && n.nodes.some((d) => d.type === "decl" && d.prop === "transition"));
      const turnedOff = new Set(reducedTransition.flatMap((r) => r.selector.match(/\.groups-[\w-]+/g) ?? []));
      for (const cls of transitionedClasses) expect(turnedOff.has(cls), cls).toBe(true);
      const animated = rules().filter((r) => r.parent?.type === "root" && r.nodes.some((n) => n.type === "decl" && n.prop === "animation"));
      const reducedAnimation = reducedBlocks().map((b) => b.toString()).join("\n");
      for (const rule of animated) {
        for (const cls of rule.selector.match(/\.groups-[\w-]+/g) ?? []) expect(reducedAnimation).toContain(cls);
      }
    });

    it("transitions only transform, opacity, colour, border-colour and the lift's shadow, 150ms from the shared variable", () => {
      const live = decls().filter((d) => d.prop === "transition" && d.value !== "none");
      expect(live.length).toBeGreaterThan(0);
      for (const decl of live) {
        const properties = decl.value.split(",").map((part) => part.trim().split(/\s+/)[0]);
        for (const property of properties) {
          expect(["color", "background-color", "border-color", "box-shadow", "opacity", "transform"]).toContain(property);
        }
        expect(decl.value).not.toMatch(/\b\d+m?s\b/);
        expect(decl.value).toContain("var(--social-fast)");
      }
    });

    it("animates the entrance with opacity and transform only, on the first 8 cards and rows", () => {
      let keyframes: AtRule | undefined;
      root.walkAtRules("keyframes", (rule) => {
        if (rule.params === "groups-enter") keyframes = rule;
      });
      expect(keyframes).toBeDefined();
      const props = new Set<string>();
      keyframes?.walkDecls((d) => {
        props.add(d.prop);
      });
      expect([...props].sort()).toEqual(["opacity", "transform"]);
      expect(css).toContain(".groups-grid--intro > .groups-card:nth-child(-n + 8)");
      expect(css).toContain(".groups-roster--intro > .groups-roster__row:nth-child(-n + 8)");
      expect(css).toMatch(/animation:\s*groups-enter var\(--social-enter\)/);
      expect(css).toContain("calc(7 * var(--social-stagger))");
    });
  });

  describe("load order", () => {
    const importIndex = (source: string, file: string) => source.indexOf(`import "${file}";`);
    it.each(["CommunityGroupsPage.tsx", "CommunityGroupPage.tsx", "CreateCommunityGroupPage.tsx"])(
      "%s imports socialControls.css before the page sheet",
      (file) => {
        const source = read(path.join(PAGES, file));
        const shared = importIndex(source, "../styles/socialControls.css");
        const page = importIndex(source, "./community-groups/CommunityGroupsPage.css");
        expect(shared).toBeGreaterThan(-1);
        expect(page).toBeGreaterThan(shared);
      },
    );

    it("never @imports the shared sheet from a stylesheet (that inlines a late second copy)", () => {
      const stripped = css.replace(/\/\*[\s\S]*?\*\//g, "");
      expect(stripped).not.toContain("@import");
      expect(stripped).not.toContain("socialControls");
    });

    it("leaves the shared sheet exactly as the other social pages create it", () => {
      const shared = read(SHARED);
      expect(shared).toContain("--social-control-height: 48px;");
      expect(shared).toContain("--social-control-compact: 40px;");
      expect(shared).toContain("--social-border: color-mix(in srgb, var(--sn-brand-navy) 60%, white);");
      expect(shared).toContain("--social-border-hover: color-mix(in srgb, var(--sn-brand-navy) 80%, white);");
      expect(shared).toContain("--social-fast: 150ms;");
      expect(shared).toContain("--social-enter: 240ms;");
      expect(shared).toContain("--social-stagger: 40ms;");
    });
  });

  describe("small screens", () => {
    it("stacks the form actions at 52px and sets full-width Load more under 560px", () => {
      expect(css).toMatch(/@media \(max-width: 560px\)[\s\S]*\.groups-form__actions \.groups-btn\s*\{\s*height: 52px;/);
      expect(css).toMatch(/@media \(max-width: 560px\)[\s\S]*\.groups-load-more\s*\{\s*align-self: stretch;/);
    });
  });
});

// Contrast, computed from the real light-theme token values (the same method as authContrast.test.ts).
type Rgba = [number, number, number, number];

function parse(value: string): Rgba {
  const hex = /^#([0-9a-f]{6})$/i.exec(value);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const rgb = /^rgba?\(([^)]+)\)$/.exec(value);
  if (!rgb) throw new Error(`unreadable colour: ${value}`);
  const [r, g, b, a = 1] = rgb[1].split(",").map(Number);
  return [r, g, b, a];
}

const over = (top: Rgba, bottom: Rgba): Rgba =>
  [0, 1, 2].map((i) => top[i] * top[3] + bottom[i] * (1 - top[3])).concat(1) as Rgba;

function luminance([r, g, b]: Rgba): number {
  const [x, y, z] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * x + 0.7152 * y + 0.0722 * z;
}

const contrast = (a: Rgba, b: Rgba): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (hi + 0.05) / (lo + 0.05);
};

describe("Community Groups contrast (computed from the light tokens)", () => {
  const light = colors.light;
  const white = parse(light.backgroundSurface);
  const navy = parse(light.brandNavy);
  const green = parse(light.brandGreen);
  const tint = over(parse(light.greenTint12), white);
  const secondary = over(parse(light.textSecondary), white);
  const secondaryOnTint = over(parse(light.textSecondary), tint);
  // color-mix(in srgb, navy N%, white), as socialControls.css sets it.
  const mix = (share: number): Rgba => [0, 1, 2].map((i) => navy[i] * share + 255 * (1 - share)).concat(1) as Rgba;

  it("member count and secondary text (13/20 and 14/22) are at least 4.5:1 on white", () => {
    expect(contrast(secondary, white)).toBeGreaterThanOrEqual(4.5);
  });

  it("secondary text and placeholders are at least 4.5:1 on the green-tint fill", () => {
    expect(contrast(secondaryOnTint, tint)).toBeGreaterThanOrEqual(4.5);
  });

  it("navy text is at least 4.5:1 on white, the tint, and the green button", () => {
    expect(contrast(navy, white)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(navy, tint)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(parse(light.textOnGreen), green)).toBeGreaterThanOrEqual(4.5);
  });

  it("the selected segmented option's text is at least 4.5:1 on navy", () => {
    expect(contrast(parse(light.textOnNavy), navy)).toBeGreaterThanOrEqual(4.5);
  });

  it("control borders (navy 60%) are at least 3:1 on white and on the green tint", () => {
    expect(contrast(mix(0.6), white)).toBeGreaterThanOrEqual(3);
    expect(contrast(mix(0.6), tint)).toBeGreaterThanOrEqual(3);
    expect(contrast(mix(0.8), white)).toBeGreaterThanOrEqual(3);
  });

  it("the 2px green indicator on the selected option is at least 3:1 against navy", () => {
    expect(contrast(green, navy)).toBeGreaterThanOrEqual(3);
  });
});
