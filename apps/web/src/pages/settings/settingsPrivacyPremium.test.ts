import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postcss, { type AtRule, type Declaration, type Root, type Rule } from "postcss";
import { colors } from "@soccernity/shared";

// Settings > Security and Privacy premium pass (Decision Log #727). jsdom lays nothing out, so this
// reads the stylesheet text: tokens only, the radius scale, nothing under 12px, a reduced-motion block
// for every transition and animation, a :focus-visible rule per interactive class, no brand-green or
// alert-red text, every :hover inside (hover: hover), and the load order of the shared sheet. Measured
// sizes (56px rows, 40px Unblock, 48px buttons ..) are in the report; this guards the declarations
// that produce them.
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, "..", "..");
const read = (file: string) => readFileSync(file, "utf8");
const strip = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

interface Sheet {
  name: string;
  root: Root;
  css: string;
}

const SHEETS: Sheet[] = [
  "SettingsSecurityPage.css",
  "PrivacySettingsPage.css",
  "PrivacyLeaves.css",
  "BlockedUsersPage.css",
  "DataExportPage.css",
].map((name) => {
  const css = read(path.join(HERE, name));
  return { name, css, root: postcss.parse(css) };
});

const sheet = (name: string) => SHEETS.find((s) => s.name === name) as Sheet;

function decls(root: Root): Declaration[] {
  const found: Declaration[] = [];
  root.walkDecls((d) => {
    found.push(d);
  });
  return found;
}

function rules(root: Root): Rule[] {
  const found: Rule[] = [];
  root.walkRules((r) => {
    found.push(r);
  });
  return found;
}

const isInside = (node: { parent?: unknown }, test: (media: AtRule) => boolean): boolean => {
  let parent = node.parent as AtRule | undefined;
  while (parent) {
    if (parent.type === "atrule" && parent.name === "media" && test(parent)) return true;
    parent = parent.parent as AtRule | undefined;
  }
  return false;
};
const inReduced = (n: { parent?: unknown }) => isInside(n, (m) => /prefers-reduced-motion:\s*reduce/.test(m.params));
const inHover = (n: { parent?: unknown }) => isInside(n, (m) => /hover:\s*hover/.test(m.params));
const selectorsOf = (rule: Rule) => rule.selector.split(",").map((s) => s.trim());
const declValue = (rule: Rule | undefined, prop: string) =>
  rule?.nodes.find((n): n is Declaration => n.type === "decl" && n.prop === prop)?.value;
const ruleFor = (name: string, selector: string) =>
  rules(sheet(name).root).find((r) => selectorsOf(r).includes(selector) && r.selectors.length >= 1 && !inReduced(r) && !isInside(r, (m) => /forced-colors/.test(m.params)) && !inHover(r));

const ALLOWED_RADIUS = new Set([
  "var(--sn-radius-sm)",
  "var(--sn-radius-md)",
  "var(--sn-radius-lg)",
  "var(--sn-radius-xl)",
  "var(--sn-radius-full)",
  "50%",
]);

// System colour keywords are allowed only inside @media (forced-colors: active).
const SYSTEM_COLOURS = /\b(Highlight|HighlightText|CanvasText|ButtonText|ButtonFace|GrayText)\b/;

describe.each(SHEETS)("$name", ({ name, css, root }) => {
  it("is valid CSS with balanced braces and never @imports the shared sheet", () => {
    expect(() => postcss.parse(css)).not.toThrow();
    let depth = 0;
    for (const char of strip(css)) {
      if (char === "{") depth += 1;
      if (char === "}") depth -= 1;
      expect(depth).toBeGreaterThanOrEqual(0);
    }
    expect(depth).toBe(0);
    expect(strip(css)).not.toContain("@import");
    expect(strip(css)).not.toContain("socialControls");
  });

  it("takes every colour from tokens: no hex, rgb(), hsl(), color-mix(), white or black", () => {
    expect(strip(css)).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|color-mix\(|:\s*(white|black|#fff)\b/i);
    for (const decl of decls(root)) {
      if (!SYSTEM_COLOURS.test(decl.value)) continue;
      expect(isInside(decl, (m) => /forced-colors:\s*active/.test(m.params)), `${name}: ${decl}`).toBe(true);
    }
  });

  it("keeps to the radius scale: tokens and 50% only", () => {
    const radii = decls(root).filter((d) => d.prop === "border-radius");
    for (const radius of radii) expect(ALLOWED_RADIUS.has(radius.value), `${name}: ${radius}`).toBe(true);
  });

  it("uses the foundations type scale and font stacks, and no font under 12px", () => {
    expect(strip(css)).not.toMatch(/"Inter"|"Montserrat"|sans-serif/);
    const literal: number[] = [];
    for (const decl of decls(root).filter((d) => d.prop === "font" || d.prop === "font-size")) {
      const size = decl.prop === "font" ? decl.value.split(/\s+/)[1] : decl.value;
      if (size.startsWith("var(--sn-text-")) continue;
      const px = /^(\d+(?:\.\d+)?)px$/.exec(size);
      expect(px, `${name}: ${decl}`).not.toBeNull();
      literal.push(Number(px?.[1]));
    }
    for (const px of literal) expect(px).toBeGreaterThanOrEqual(12);
    // The only sizes set as a number: the 22px desktop back arrow and the 40px empty-state glyph.
    expect(literal.filter((px) => px !== 22 && px !== 40)).toEqual([]);
  });

  it("never removes an outline", () => {
    for (const decl of decls(root)) {
      if (decl.prop === "outline" || decl.prop === "outline-style") expect(decl.value).not.toMatch(/^(none|0)$/);
    }
  });

  it("sets no text colour of brand green or alert red (green and red are marks, never words)", () => {
    for (const decl of decls(root)) {
      if (decl.prop !== "color") continue;
      expect(decl.value, `${name}: ${decl}`).not.toMatch(/--sn-brand-green|--sn-semantic-alert/);
    }
  });

  it("puts every :hover rule inside @media (hover: hover)", () => {
    for (const rule of rules(root)) {
      if (!rule.selector.includes(":hover")) continue;
      expect(inHover(rule), `${name}: ${rule.selector}`).toBe(true);
    }
  });

  it("has a prefers-reduced-motion block that turns off every transition and animation", () => {
    const live = (d: Declaration) => (d.prop === "transition" || d.prop === "animation") && d.value !== "none";
    const motion = decls(root).filter((d) => live(d) && !inReduced(d));
    expect(motion.length).toBeGreaterThan(0);
    const off = new Map<string, Set<string>>();
    for (const rule of rules(root).filter(inReduced)) {
      for (const d of rule.nodes.filter((n): n is Declaration => n.type === "decl")) {
        if ((d.prop === "transition" || d.prop === "animation") && d.value === "none") {
          const set = off.get(d.prop) ?? new Set<string>();
          selectorsOf(rule).forEach((s) => set.add(s));
          off.set(d.prop, set);
        }
      }
    }
    for (const d of motion) {
      const rule = d.parent as Rule;
      for (const selector of selectorsOf(rule)) {
        expect(off.get(d.prop)?.has(selector), `${name}: ${selector} (${d.prop})`).toBe(true);
      }
    }
  });

  it("transitions only transform, opacity, colour, border-colour and shadow, 150ms from the shared variable", () => {
    for (const decl of decls(root).filter((d) => d.prop === "transition" && d.value !== "none")) {
      const properties = decl.value.split(",").map((part) => part.trim().split(/\s+/)[0]);
      for (const property of properties) {
        expect(["color", "background-color", "border-color", "box-shadow", "opacity", "transform"]).toContain(property);
      }
      expect(decl.value).not.toMatch(/\b\d+m?s\b/);
      expect(decl.value).toContain("var(--social-fast)");
    }
  });

  it("animates only opacity and transform in its keyframes", () => {
    root.walkAtRules("keyframes", (rule) => {
      const props = new Set<string>();
      rule.walkDecls((d) => {
        props.add(d.prop);
      });
      for (const prop of props) expect(["opacity", "transform"], `${name}: ${rule.params}`).toContain(prop);
    });
  });
});

const FOCUS: Record<string, string[]> = {
  "SettingsSecurityPage.css": [".security-overview .settings-link"],
  "PrivacySettingsPage.css": [".privacy-row--link", ".privacy-row__link", ".privacy-row__retry"],
  "PrivacyLeaves.css": [".pvl-switch", ".pvl-option__input", ".pvl__back", ".pvl__retry"],
  "BlockedUsersPage.css": [".blocked-users__back", ".blocked-users__unblock", ".blocked-users__more", ".blocked-users__retry"],
  "DataExportPage.css": [".cpw__back", ".cpw__input", ".cpw__btn", ".dex__btn-secondary"],
};

describe("focus rings", () => {
  for (const [name, classes] of Object.entries(FOCUS)) {
    it.each(classes)(`${name}: %s has a :focus-visible rule with the navy 2px ring`, (cls) => {
      const focusRules = rules(sheet(name).root).filter((r) => r.selector.includes(":focus-visible") && r.selector.includes(cls));
      expect(focusRules.length, cls).toBeGreaterThan(0);
      expect(
        focusRules.some(
          (r) =>
            declValue(r, "outline") === "2px solid var(--sn-brand-navy)" && declValue(r, "outline-offset") === "2px",
        ),
        cls,
      ).toBe(true);
      // :focus-visible and :active never sit inside the hover media query.
      for (const r of focusRules) expect(inHover(r)).toBe(false);
    });
  }
});

describe("geometry the pass sets", () => {
  it("rows and options are 56 tall on the row radius and the decoration border", () => {
    for (const [name, selector] of [
      ["PrivacySettingsPage.css", ".privacy-row"],
      ["PrivacyLeaves.css", ".pvl__row"],
      ["PrivacyLeaves.css", ".pvl-option"],
      ["BlockedUsersPage.css", ".blocked-users__row"],
      ["SettingsSecurityPage.css", ".security-overview .settings-link"],
    ]) {
      const rule = ruleFor(name, selector);
      expect(declValue(rule, "min-height"), `${name} ${selector}`).toBe("56px");
      expect(declValue(rule, "border-radius")).toBe("var(--sn-radius-lg)");
      expect(declValue(rule, "border")).toBe("1px solid var(--sn-icon-inactive)");
    }
  });

  it("inline Unblock is 40 tall with a 44px hit area from ::before inset by the border", () => {
    const button = ruleFor("BlockedUsersPage.css", ".blocked-users__row .blocked-users__unblock");
    expect(declValue(button, "height")).toBe("var(--social-control-compact)");
    expect(declValue(ruleFor("BlockedUsersPage.css", ".blocked-users__row .blocked-users__unblock::before"), "inset")).toBe("-3px");
    const base = ruleFor("BlockedUsersPage.css", ".blocked-users__unblock");
    expect(declValue(base, "border")).toBe("1px solid var(--social-border)");
    expect(declValue(ruleFor("BlockedUsersPage.css", ".blocked-users__avatar"), "width")).toBe("40px");
  });

  it("page buttons and the password field are 48 tall; the switch has a 44px hit area", () => {
    for (const [name, selector] of [
      ["PrivacyLeaves.css", ".pvl__retry"],
      ["BlockedUsersPage.css", ".blocked-users__retry"],
      ["BlockedUsersPage.css", ".blocked-users__more"],
      ["DataExportPage.css", ".data-export .cpw__input"],
    ]) {
      const rule = rules(sheet(name).root).find((r) => selectorsOf(r).includes(selector) && declValue(r, "height"));
      expect(declValue(rule, "height"), `${name} ${selector}`).toBe("var(--social-control-height)");
    }
    const exportButtons = rules(sheet("DataExportPage.css").root).find((r) => selectorsOf(r).includes(".data-export .cpw__btn") && declValue(r, "height"));
    expect(declValue(exportButtons, "height")).toBe("var(--social-control-height)");
    expect(selectorsOf(exportButtons as Rule)).toContain(".data-export .dex__btn-secondary");
    expect(declValue(ruleFor("PrivacyLeaves.css", ".pvl-switch::before"), "inset")).toBe("-10px 0");
  });

  it("the radio is 20px with a 2px navy ring and a navy dot when selected", () => {
    const radio = ruleFor("PrivacyLeaves.css", ".pvl-option__radio");
    expect(declValue(radio, "width")).toBe("20px");
    expect(declValue(radio, "border")).toBe("2px solid var(--sn-brand-navy)");
    const dot = ruleFor("PrivacyLeaves.css", ".pvl-option--selected .pvl-option__radio::after");
    expect(declValue(dot, "background")).toBe("var(--sn-brand-navy)");
    expect(declValue(ruleFor("PrivacyLeaves.css", ".pvl-option--selected"), "border-color")).toBe("var(--sn-brand-navy)");
  });

  it("the pending spinner is 16px, and still (animation none) under reduced motion", () => {
    const spinner = ruleFor("DataExportPage.css", ".data-export .dex__spinner");
    expect(declValue(spinner, "width")).toBe("16px");
    expect(declValue(spinner, "height")).toBe("16px");
    const reduced = rules(sheet("DataExportPage.css").root).filter(inReduced).flatMap(selectorsOf);
    expect(reduced).toContain(".data-export .dex__spinner");
  });

  it("the knob slides with transform, and the empty-state icon is 48px", () => {
    expect(declValue(ruleFor("PrivacyLeaves.css", ".pvl-switch[aria-checked=\"true\"] .pvl-switch__knob"), "transform")).toBe("translateX(20px)");
    expect(declValue(ruleFor("BlockedUsersPage.css", ".blocked-users__empty-icon"), "width")).toBe("48px");
    expect(declValue(ruleFor("BlockedUsersPage.css", ".blocked-users__empty"), "border-radius")).toBe("var(--sn-radius-lg)");
  });

  it("a disabled control is navy on the inactive fill, not-allowed, with no opacity trick", () => {
    for (const [name, selectors] of [
      ["BlockedUsersPage.css", [".blocked-users__unblock:disabled"]],
      ["DataExportPage.css", [".data-export .cpw__btn:disabled", ".data-export .cpw__input:disabled"]],
    ] as const) {
      for (const selector of selectors) {
        const rule = ruleFor(name, selector);
        expect(declValue(rule, "background-color") ?? declValue(rule, "background"), selector).toBe("var(--sn-icon-inactive)");
        expect(declValue(rule, "color")).toBe("var(--sn-text-primary)");
        expect(declValue(rule, "cursor")).toBe("not-allowed");
        expect(["1", undefined]).toContain(declValue(rule, "opacity"));
      }
    }
    for (const rule of rules(sheet("PrivacyLeaves.css").root)) {
      if (rule.selector.includes(":disabled")) expect(declValue(rule, "opacity")).toBeUndefined();
    }
    expect(declValue(ruleFor("PrivacyLeaves.css", ".pvl-switch:disabled"), "cursor")).toBe("not-allowed");
    expect(declValue(ruleFor("PrivacySettingsPage.css", ".privacy-toggle"), "opacity")).toBeUndefined();
  });

  it("the Blocked users dialog enters with a fade and a 4px rise on elevation 2", () => {
    const dialog = ruleFor("BlockedUsersPage.css", ".blocked-users__dialog");
    expect(declValue(dialog, "box-shadow")).toBe("var(--sn-elevation-2)");
    expect(declValue(dialog, "animation")).toContain("blocked-dialog-in var(--social-enter)");
    expect(sheet("BlockedUsersPage.css").css).toMatch(/@keyframes blocked-dialog-in\s*\{\s*from\s*\{\s*opacity: 0;\s*transform: translateY\(4px\);/);
  });

  it("the row hover takes the hover border and elevation 1, and the chevron moves 2px", () => {
    for (const [name, hover, chevron] of [
      ["PrivacySettingsPage.css", ".privacy-row--link:hover", ".privacy-row--link:hover .privacy-row__chevron"],
      ["SettingsSecurityPage.css", ".security-overview .settings-link:hover", ".security-overview .settings-link:hover .settings-link__chev"],
    ]) {
      const rule = rules(sheet(name).root).find((r) => selectorsOf(r).includes(hover));
      expect(declValue(rule, "border-color")).toBe("var(--social-border-hover)");
      expect(declValue(rule, "box-shadow")).toBe("var(--sn-elevation-1)");
      const move = rules(sheet(name).root).find((r) => selectorsOf(r).includes(chevron));
      expect(declValue(move, "transform")).toBe("translateX(2px)");
    }
  });

  it("a 320px phone drops Unblock under the Blocked users name instead of squeezing the name", () => {
    expect(sheet("BlockedUsersPage.css").css).toMatch(
      /@media \(max-width: 380px\)[\s\S]*\.blocked-users__row\s*\{\s*flex-wrap: wrap;[\s\S]*margin: 0 0 4px 52px;/,
    );
  });

  it("every forced-colours block gives the background-only marks a system colour", () => {
    for (const { name, css } of SHEETS) {
      if (name === "SettingsSecurityPage.css") continue;
      expect(css, name).toMatch(/@media \(forced-colors: active\)/);
    }
    expect(sheet("PrivacyLeaves.css").css).toMatch(/forced-colors[\s\S]*\.pvl-switch\[aria-checked="true"\]\s*\{\s*background: Highlight;/);
  });
});

describe("DataExportPage keeps its own copy of the shared sheet's rules", () => {
  it("scopes every copied rule under .data-export (higher specificity than the shared .cpw rules)", () => {
    const copied = rules(sheet("DataExportPage.css").root).filter((r) => /\.cpw[_-]/.test(r.selector));
    expect(copied.length).toBeGreaterThan(15);
    for (const rule of copied) for (const selector of selectorsOf(rule)) expect(selector === ".data-export" || selector.startsWith(".data-export "), selector).toBe(true);
  });

  it("the component marks every state root with data-export and no longer imports the Account builder's sheet", () => {
    const source = read(path.join(HERE, "DataExportPage.tsx"));
    expect(source.match(/className="cpw data-export"/g)?.length).toBe(7);
    expect(source).not.toContain("ChangePasswordPage.css");
  });
});

describe("load order", () => {
  const importIndex = (source: string, file: string) => source.indexOf(`import "${file}";`);
  const CASES: Array<[string, string, string]> = [
    [path.join(HERE, "SecurityOverviewPage.tsx"), "../../styles/socialControls.css", "./SettingsSecurityPage.css"],
    [path.join(HERE, "..", "PrivacySettingsPage.tsx"), "../styles/socialControls.css", "./settings/PrivacySettingsPage.css"],
    [path.join(HERE, "PublicProfileRow.tsx"), "../../styles/socialControls.css", "./PrivacyLeaves.css"],
    [path.join(HERE, "DirectMessagesSettingsPage.tsx"), "../../styles/socialControls.css", "./PrivacyLeaves.css"],
    [path.join(HERE, "YourPostsSettingsPage.tsx"), "../../styles/socialControls.css", "./PrivacyLeaves.css"],
    [path.join(HERE, "BlockedUsersPage.tsx"), "../../styles/socialControls.css", "./BlockedUsersPage.css"],
    [path.join(HERE, "DataExportPage.tsx"), "../../styles/socialControls.css", "./DataExportPage.css"],
  ];
  it.each(CASES)("%s imports socialControls.css before its page sheet", (file, shared, page) => {
    const source = read(file);
    expect(importIndex(source, shared)).toBeGreaterThan(-1);
    expect(importIndex(source, page)).toBeGreaterThan(importIndex(source, shared));
  });

  it("leaves the shared sheet exactly as the social round created it", () => {
    const shared = read(path.join(SRC, "styles/socialControls.css"));
    expect(shared).toContain("--social-control-height: 48px;");
    expect(shared).toContain("--social-control-compact: 40px;");
    expect(shared).toContain("--social-hit: 44px;");
    expect(shared).toContain("--social-border: color-mix(in srgb, var(--sn-brand-navy) 60%, white);");
    expect(shared).toContain("--social-border-hover: color-mix(in srgb, var(--sn-brand-navy) 80%, white);");
    expect(shared).toContain("--social-fast: 150ms;");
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

describe("Settings Security and Privacy contrast (computed from the light tokens)", () => {
  const light = colors.light;
  const white = parse(light.backgroundSurface);
  const navy = parse(light.brandNavy);
  const green = parse(light.brandGreen);
  const inactive = over(parse(light.iconInactive), white);
  const tint = over(parse(light.greenTint12), white);
  const secondary = over(parse(light.textSecondary), white);
  const mix = (share: number): Rgba => [0, 1, 2].map((i) => navy[i] * share + 255 * (1 - share)).concat(1) as Rgba;

  it("secondary helper text (13/20) is at least 4.5:1 on white and on the green tint", () => {
    expect(contrast(secondary, white)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(over(parse(light.textSecondary), tint), tint)).toBeGreaterThanOrEqual(4.5);
  });

  it("navy text is at least 4.5:1 on white, on the inactive fill (disabled controls) and on the green pill", () => {
    expect(contrast(navy, white)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(navy, inactive)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(parse(light.textOnGreen), green)).toBeGreaterThanOrEqual(4.5);
  });

  it("secondary text on the inactive fill is under 4.5:1, which is why disabled controls use navy", () => {
    expect(contrast(over(parse(light.textSecondary), inactive), inactive)).toBeLessThan(4.5);
  });

  it("white text on the navy button is at least 4.5:1", () => {
    expect(contrast(parse(light.textOnNavy), navy)).toBeGreaterThanOrEqual(4.5);
  });

  it("control borders (navy 60% and 80%) are at least 3:1 on white; the radio ring and dot (navy) too", () => {
    expect(contrast(mix(0.6), white)).toBeGreaterThanOrEqual(3);
    expect(contrast(mix(0.8), white)).toBeGreaterThanOrEqual(3);
    expect(contrast(navy, white)).toBeGreaterThanOrEqual(3);
  });

  it("the navy knob is at least 3:1 on the inactive rail and on the green rail", () => {
    expect(contrast(navy, inactive)).toBeGreaterThanOrEqual(3);
    expect(contrast(navy, green)).toBeGreaterThanOrEqual(3);
  });
});
