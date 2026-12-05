import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postcss, { type AtRule, type Declaration, type Node, type Rule } from "postcss";
import { colors } from "@soccernity/shared";

// Settings premium pass, pair S3: Notification preferences and Display (Decision Log #729,
// register Section 302). jsdom lays nothing out, so this reads the two stylesheets and the
// components that load them: tokens only, the radius scale, nothing under 12px, a
// reduced-motion block for every transition and animation, a :focus-visible rule per
// interactive class, every :hover inside (hover: hover), no green or alert-red text, a
// forced-colours block, and the load order of the shared sheet. Measured sizes (48px retry,
// 56px rows) are in docs/web-settings-notifications-report.md; this guards the declarations
// that produce them.
const HERE = path.dirname(fileURLToPath(import.meta.url));
const read = (file: string) => readFileSync(file, "utf8");
const strip = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, "");

interface Area {
  name: string;
  sheet: string;
  components: string[];
  interactive: string[];
  rowRules: string[];
  displayTitles: string[];
}

const AREAS: Area[] = [
  {
    name: "Notifications",
    sheet: "SettingsNotificationsPage.css",
    components: [
      "NotificationPreferencesPage.tsx",
      "NotificationToggleRows.tsx",
      "EmailNotificationsPage.tsx",
      "PushNotificationsPage.tsx",
    ],
    interactive: [".notif-hub .settings-link", ".notif-state__retry"],
    rowRules: [".notif-setting", ".notif-hub .settings-link"],
    displayTitles: [".notif-setting__title", ".notif-hub .settings-link__label"],
  },
  {
    name: "Display",
    sheet: "SettingsDisplayPage.css",
    components: [
      "DisplaySettingsPage.tsx",
      "AccessibilityPage.tsx",
      "DisplayDensityPage.tsx",
      "LanguagePage.tsx",
      "DataUsagePage.tsx",
    ],
    interactive: [".display-hub .settings-link", ".display-radio", ".display-callout .display-callout__link"],
    rowRules: [".display-row", ".display-radio", ".display-hub .settings-link"],
    displayTitles: [".display-row__title", ".display-hub .settings-link__label"],
  },
];

const ALLOWED_RADIUS = new Set([
  "var(--sn-radius-sm)",
  "var(--sn-radius-md)",
  "var(--sn-radius-lg)",
  "var(--sn-radius-xl)",
  "var(--sn-radius-full)",
  "50%",
]);

describe.each(AREAS)("$name stylesheet", (area) => {
  const file = path.join(HERE, area.sheet);
  const css = read(file);
  const root = postcss.parse(css);

  const decls = (): Declaration[] => {
    const found: Declaration[] = [];
    root.walkDecls((decl) => {
      found.push(decl);
    });
    return found;
  };
  const rules = (): Rule[] => {
    const found: Rule[] = [];
    root.walkRules((rule) => {
      found.push(rule);
    });
    return found;
  };
  const ancestors = (node: Node): AtRule[] => {
    const found: AtRule[] = [];
    for (let p: Node | undefined = node.parent as Node | undefined; p; p = p.parent as Node | undefined) {
      if (p.type === "atrule") found.push(p as AtRule);
    }
    return found;
  };
  const inKeyframes = (node: Node): boolean => ancestors(node).some((a) => /keyframes/.test(a.name));
  const mediaChain = (node: Node): string[] => ancestors(node).filter((a) => a.name === "media").map((a) => a.params);
  const reducedBlocks = (): AtRule[] => {
    const found: AtRule[] = [];
    root.walkAtRules("media", (media) => {
      if (/prefers-reduced-motion:\s*reduce/.test(media.params)) found.push(media);
    });
    return found;
  };
  const ruleFor = (selector: string): Rule | undefined =>
    rules().find((r) => r.selector === selector && mediaChain(r).length === 0);
  const declOf = (selector: string, prop: string): string | undefined =>
    ruleFor(selector)?.nodes.find((n): n is Declaration => n.type === "decl" && n.prop === prop)?.value;

  it("is valid CSS with balanced braces", () => {
    expect(() => postcss.parse(css)).not.toThrow();
    let depth = 0;
    for (const char of strip(css)) {
      if (char === "{") depth += 1;
      if (char === "}") depth -= 1;
      expect(depth).toBeGreaterThanOrEqual(0);
    }
    expect(depth).toBe(0);
  });

  it("takes every colour from tokens or system colours: no hex, rgb(), hsl(), colour mixes or named white and black", () => {
    expect(strip(css)).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|color-mix\(|:\s*(white|black|#fff)\b/i);
  });

  it("keeps to the radius scale: tokens and 50% only", () => {
    const radii = decls().filter((d) => d.prop === "border-radius");
    expect(radii.length).toBeGreaterThan(4);
    for (const radius of radii) expect(ALLOWED_RADIUS.has(radius.value), radius.value).toBe(true);
  });

  it("uses the foundations type scale and font stacks, with nothing under 12px", () => {
    const stripped = strip(css);
    expect(stripped).not.toMatch(/"Inter"|"Montserrat"|sans-serif/);
    for (const decl of decls().filter((d) => d.prop === "font" || d.prop === "font-size")) {
      const size = decl.prop === "font" ? decl.value.split(/\s+/)[1] : decl.value;
      expect(size, `${decl.parent && (decl.parent as Rule).selector}: ${decl.value}`).toMatch(/^var\(--sn-text-/);
    }
  });

  it("sets row titles in Montserrat (display) and every other font in Inter (ui)", () => {
    const display: string[] = [];
    for (const rule of rules()) {
      if (mediaChain(rule).length > 0 || inKeyframes(rule)) continue;
      const font = rule.nodes.find((n): n is Declaration => n.type === "decl" && n.prop === "font");
      if (!font) continue;
      if (font.value.includes("var(--sn-font-display)")) {
        display.push(rule.selector);
        expect(font.value.startsWith("600")).toBe(true);
      } else {
        expect(font.value, rule.selector).toContain("var(--sn-font-ui)");
      }
    }
    expect(display.sort()).toEqual([...area.displayTitles].sort());
  });

  it("never sets a text colour of brand green or the alert red (they are marks: bars, borders, icons)", () => {
    for (const decl of decls().filter((d) => d.prop === "color")) {
      expect(decl.value, `${(decl.parent as Rule).selector}`).not.toMatch(/brand-green|semantic-alert|green-tint/);
    }
  });

  it("makes every row at least 56px tall and every row and card 12px", () => {
    for (const selector of area.rowRules) {
      expect(declOf(selector, "min-height"), selector).toBe("56px");
      expect(declOf(selector, "border-radius"), selector).toBe("var(--sn-radius-lg)");
      expect(declOf(selector, "border"), selector).toBe("1px solid var(--sn-icon-inactive)");
    }
  });

  it("puts every :hover inside @media (hover: hover)", () => {
    const hovered = rules().filter((r) => r.selectors.some((s) => s.includes(":hover")));
    expect(hovered.length).toBeGreaterThan(0);
    for (const rule of hovered) {
      expect(mediaChain(rule).some((m) => /\(hover:\s*hover\)/.test(m)), rule.selector).toBe(true);
    }
    for (const rule of rules().filter((r) => r.selectors.some((s) => /:(focus-visible|active)/.test(s)))) {
      expect(mediaChain(rule).some((m) => /\(hover:\s*hover\)/.test(m)), rule.selector).toBe(false);
    }
  });

  it.each(area.interactive)("%s has a :focus-visible rule with the navy 2px outline", (selector) => {
    const focusRules = rules().filter((r) => r.selectors.some((s) => s.includes(":focus-visible")));
    const match = focusRules.filter((r) => r.selector.includes(selector));
    expect(match.length).toBeGreaterThan(0);
    expect(
      match.some((r) =>
        r.nodes.some((n) => n.type === "decl" && n.prop === "outline" && n.value === "2px solid var(--sn-brand-navy)"),
      ),
    ).toBe(true);
  });

  it("never removes an outline and never clips one with overflow: hidden", () => {
    for (const decl of decls()) {
      if (decl.prop === "outline" || decl.prop === "outline-style") expect(decl.value).not.toMatch(/^(none|0)$/);
      if (decl.prop === "overflow") expect(decl.value).not.toBe("hidden");
    }
  });

  it("uses no opacity trick for a disabled control (opacity only inside keyframes, or reset to 1)", () => {
    for (const decl of decls().filter((d) => d.prop === "opacity")) {
      if (inKeyframes(decl)) continue;
      expect(decl.value).toBe("1");
    }
  });

  describe("motion", () => {
    it("has a prefers-reduced-motion block wherever there is a transition or animation", () => {
      const motion = decls().filter((d) => d.prop === "transition" || d.prop === "animation");
      expect(motion.length).toBeGreaterThan(0);
      const reduced = reducedBlocks()
        .map((b) => b.toString())
        .join("\n");
      expect(reduced).toMatch(/transition:\s*none/);
      if (decls().some((d) => d.prop === "animation")) expect(reduced).toMatch(/animation:\s*none/);
    });

    it("turns off every selector that is transitioned or animated, and every lift", () => {
      const reduced = reducedBlocks()
        .map((b) => b.toString())
        .join("\n");
      for (const rule of rules()) {
        if (mediaChain(rule).length > 0 || inKeyframes(rule)) continue;
        const moves = rule.nodes.some(
          (n) => n.type === "decl" && (n.prop === "transition" || n.prop === "animation") && n.value !== "none",
        );
        if (!moves) continue;
        for (const selector of rule.selectors) expect(reduced, selector).toContain(selector.trim());
      }
      expect(reduced).toMatch(/transform:\s*none/);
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

    it("animates only opacity in the keyframes (a fade, never a move)", () => {
      const props = new Set<string>();
      root.walkAtRules("keyframes", (rule) => {
        rule.walkDecls((d) => {
          props.add(d.prop);
        });
      });
      for (const prop of props) expect(prop).toBe("opacity");
    });
  });

  describe("forced colours", () => {
    it("has a forced-colors block with system colours, and gives every row a border", () => {
      const blocks: AtRule[] = [];
      root.walkAtRules("media", (m) => {
        if (/forced-colors:\s*active/.test(m.params)) blocks.push(m);
      });
      expect(blocks.length).toBe(1);
      const text = blocks[0].toString();
      expect(text).toMatch(/CanvasText/);
      expect(text).toMatch(/Highlight|GrayText/);
      for (const selector of area.rowRules) expect(text).toContain(selector);
    });
  });

  describe("load order", () => {
    const index = (source: string, spec: string) => source.indexOf(`import "${spec}";`);
    it.each(area.components)("%s imports socialControls.css before the page sheet", (component) => {
      const source = read(path.join(HERE, component));
      const shared = index(source, "../../styles/socialControls.css");
      const page = index(source, `./${area.sheet}`);
      expect(shared).toBeGreaterThan(-1);
      expect(page).toBeGreaterThan(shared);
    });

    it("never @imports the shared sheet from a stylesheet (that inlines a late second copy)", () => {
      expect(strip(css)).not.toContain("@import");
      expect(strip(css)).not.toContain("socialControls");
    });
  });
});

describe("Notifications sheet: states", () => {
  const css = read(path.join(HERE, "SettingsNotificationsPage.css"));
  const root = postcss.parse(css);
  const topRule = (selector: string): Rule | undefined => {
    let found: Rule | undefined;
    root.walkRules(selector, (r) => {
      if (r.parent?.type === "root" && r.selector === selector) found ??= r;
    });
    return found;
  };
  const value = (selector: string, prop: string) =>
    topRule(selector)?.nodes.find((n): n is Declaration => n.type === "decl" && n.prop === prop)?.value;

  it("makes the Try again and Check again button 48px with the control border and an 8px radius", () => {
    expect(value(".notif-state__retry", "height")).toBe("var(--social-control-height)");
    expect(value(".notif-state__retry", "border")).toBe("1px solid var(--social-border)");
    expect(value(".notif-state__retry", "border-radius")).toBe("var(--sn-radius-md)");
  });

  it("shows an error as navy text with a 3px alert-red bar, never red text", () => {
    expect(value(".notif-state__line--error", "color")).toBe("var(--sn-text-primary)");
    expect(value(".notif-state__line--error", "border-left")).toBe("3px solid var(--sn-semantic-alert)");
  });

  it("gives a load error (the line above Try again) the same navy text and 3px alert-red bar", () => {
    expect(value(".notif-state .notif-state__line", "color")).toBe("var(--sn-text-primary)");
    expect(value(".notif-state .notif-state__line", "border-left")).toBe("3px solid var(--sn-semantic-alert)");
  });

  it("fades a message in over the shared 150ms variable", () => {
    expect(value(".notif-state__line", "animation")).toContain("var(--social-fast)");
    expect(value(".sn-loading.notif-state__line", "animation")).toContain("var(--social-fast)");
  });

  it("gives the live switch a 44px hit area and no opacity when it is disabled", () => {
    expect(value(".notif-setting .setting-toggle::before", "inset")).toBe("-10px 0");
    expect(value(".notif-setting .setting-toggle:disabled", "cursor")).toBe("not-allowed");
  });

  it("does not use the Notification Centre's .notif-row family (a global sheet defines it)", () => {
    expect(strip(css)).not.toMatch(/\.notif-row(?!s\b)/);
    for (const component of [
      "NotificationToggleRows.tsx",
      "EmailNotificationsPage.tsx",
      "PushNotificationsPage.tsx",
    ]) {
      expect(read(path.join(HERE, component))).not.toMatch(/notif-row(?!s\b)/);
    }
  });

  it("renders the retry as a button named Try again on both load errors", () => {
    for (const component of ["NotificationToggleRows.tsx", "PushNotificationsPage.tsx"]) {
      expect(read(path.join(HERE, component))).toMatch(
        /<button type="button" className="notif-state__retry" onClick=\{[^}]+\}>\s*Try again\s*<\/button>/,
      );
    }
  });
});

describe("Display sheet: radio rows", () => {
  const css = read(path.join(HERE, "SettingsDisplayPage.css"));
  const root = postcss.parse(css);
  const value = (selector: string, prop: string) => {
    let found: string | undefined;
    root.walkRules(selector, (r) => {
      if (r.parent?.type === "root" && r.selector === selector) {
        found ??= r.nodes.find((n): n is Declaration => n.type === "decl" && n.prop === prop)?.value;
      }
    });
    return found;
  };

  it("draws the radio as a 20px ring with a dot, and marks the selected row with a 2px navy border", () => {
    expect(value(".display-radio__ring", "width")).toBe("20px");
    expect(value(".display-radio__ring", "height")).toBe("20px");
    expect(value(".display-radio__ring", "border")).toBe("2px solid var(--social-border-hover)");
    expect(value(".display-radio__dot", "background")).toBe("var(--sn-brand-green)");
    expect(value(".display-radio--selected", "border-color")).toBe("var(--sn-brand-navy)");
    expect(value(".display-radio--selected", "box-shadow")).toBe("inset 0 0 0 1px var(--sn-brand-navy)");
  });

  it("uses navy text on the inactive fill for a disabled row, with a not-allowed cursor", () => {
    for (const selector of [".display-radio:disabled", ".display-row--value"]) {
      expect(value(selector, "background")).toBe("var(--sn-icon-inactive)");
      expect(value(selector, "cursor")).toBe("not-allowed");
    }
    expect(value(".display-radio:disabled", "color")).toBe("var(--sn-text-primary)");
  });

  it("keeps the selected language visible in forced colours (Highlight border and dot)", () => {
    expect(css).toMatch(/forced-colors: active\)[\s\S]*\.display-radio--selected\s*\{[^}]*Highlight/);
    expect(css).toMatch(/forced-colors: active\)[\s\S]*\.display-radio__dot\s*\{[^}]*Highlight/);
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

describe("Notification and Display contrast (computed from the light tokens)", () => {
  const light = colors.light;
  const white = parse(light.backgroundSurface);
  const navy = parse(light.brandNavy);
  const alert = parse(light.semanticAlert);
  const tint = over(parse(light.greenTint12), white);
  const inactive = over(parse(light.iconInactive), white);
  const secondary = over(parse(light.textSecondary), white);
  // color-mix(in srgb, navy N%, white), as socialControls.css sets it.
  const mix = (share: number): Rgba => [0, 1, 2].map((i) => navy[i] * share + 255 * (1 - share)).concat(1) as Rgba;

  it("description and note text (secondary, 13/20) is at least 4.5:1 on a white row", () => {
    expect(contrast(secondary, white)).toBeGreaterThanOrEqual(4.5);
  });

  it("navy text is at least 4.5:1 on white, on the green tint and on the disabled inactive fill", () => {
    expect(contrast(navy, white)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(navy, tint)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(navy, inactive)).toBeGreaterThanOrEqual(4.5);
  });

  it("control borders (navy 60% on white) are at least 3:1 on white; the radio ring (navy 80%) is at least 3:1 on the disabled fill", () => {
    expect(contrast(mix(0.6), white)).toBeGreaterThanOrEqual(3);
    expect(contrast(mix(0.8), inactive)).toBeGreaterThanOrEqual(3);
  });

  it("the alert-red bar and icon are at least 3:1 on white and on the green tint", () => {
    expect(contrast(alert, white)).toBeGreaterThanOrEqual(3);
    expect(contrast(alert, tint)).toBeGreaterThanOrEqual(3);
  });
});
