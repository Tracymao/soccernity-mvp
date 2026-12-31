import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postcss, { type AtRule, type Declaration, type Rule } from "postcss";

// The AppShell chrome's premium pass (Decision Log #772): the header, account menu, navigation drawer, footer,
// back-to-top arrow and auth top bar. Tokens only, the radius scale, nothing under 12px, hover only on hover
// devices, a reduced-motion block wherever something moves, a keyboard ring on everything you can tab to, one
// wordmark style, and the order the stylesheets load in. jsdom lays nothing out, so these read the CSS text.
const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file: string) => readFileSync(path.join(SRC, file), "utf8");

const SHEETS = [
  "layout/Header.css",
  "layout/HeaderTip.css",
  "layout/AccountDropdown.css",
  "layout/NavDrawer.css",
  "layout/Footer.css",
  "layout/AppShell.css",
  "layout/AuthChrome.css",
  "layout/AuthTopBar.css",
  "layout/wordmark.css",
  "components/BackToTop/BackToTop.css",
];

function declarations(file: string): Declaration[] {
  const found: Declaration[] = [];
  postcss.parse(read(file)).walkDecls((decl) => {
    found.push(decl);
  });
  return found;
}

const selectorOf = (decl: Declaration) => (decl.parent as Rule | undefined)?.selector ?? "";
const atRulesAbove = (node: postcss.Node): AtRule[] => {
  const found: AtRule[] = [];
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (parent.type === "atrule") found.push(parent as AtRule);
  }
  return found;
};

// The only radii outside the scale: the 2px active-nav accent bar (the scale keeps 2 for accent bars) and the 3px
// tile behind the Sports Hub and Clubs glyphs, which the Figma header draws that way and this pass does not redraw.
const RADIUS_EXCEPTIONS: Record<string, string> = {
  ".sn-header__nav-link--active::after": "2px",
  ".sn-header__nav-icon--tinted": "3px",
};
const ALLOWED_RADIUS = /^(var\(--sn-radius-(sm|md|lg|xl|full)\)|50%|0)$/;

describe.each(SHEETS)("%s", (file) => {
  it("parses and has balanced braces", () => {
    expect(() => postcss.parse(read(file))).not.toThrow();
  });

  it("uses no hex or rgb colour literal except the one named header shadow", () => {
    for (const decl of declarations(file)) {
      if (file === "layout/Header.css" && decl.prop === "--sn-header-shadow") continue;
      expect(decl.value, `${file} ${decl.prop}: ${decl.value}`).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
      expect(decl.value, `${file} ${decl.prop}: ${decl.value}`).not.toMatch(/\bwhite\b|\bblack\b/);
    }
  });

  it("uses only the radius scale", () => {
    for (const decl of declarations(file)) {
      if (decl.prop !== "border-radius") continue;
      const exception = RADIUS_EXCEPTIONS[selectorOf(decl)];
      if (exception) {
        expect(decl.value).toBe(exception);
        continue;
      }
      for (const part of decl.value.split(/\s+/)) {
        expect(part, `${file}: ${selectorOf(decl)} border-radius ${decl.value}`).toMatch(ALLOWED_RADIUS);
      }
    }
  });

  it("sets no font size under 12px", () => {
    for (const decl of declarations(file)) {
      if (decl.prop === "font") {
        for (const m of decl.value.matchAll(/(?:^|\s)(\d+(?:\.\d+)?)px/g)) {
          expect(Number(m[1]), `${file}: font ${decl.value}`).toBeGreaterThanOrEqual(12);
        }
      }
      if (decl.prop === "font-size") {
        const px = decl.value.match(/^(?:clamp\()?(\d+(?:\.\d+)?)px/);
        if (px) expect(Number(px[1]), `${file}: font-size ${decl.value}`).toBeGreaterThanOrEqual(12);
      }
    }
  });

  it("moves only transform and opacity in its keyframes", () => {
    postcss.parse(read(file)).walkAtRules("keyframes", (rule: AtRule) => {
      rule.walkDecls((decl) => {
        expect(["opacity", "transform"], `${file} @keyframes ${rule.params}`).toContain(decl.prop);
      });
    });
  });

  it("transitions no layout property", () => {
    for (const decl of declarations(file)) {
      if (decl.prop !== "transition" && decl.prop !== "transition-property") continue;
      // Custom property names such as --back-to-top-fade contain "top"; only the property list itself is checked.
      const withoutVars = decl.value.replace(/var\([^)]*\)/g, "");
      expect(withoutVars, `${file}: ${decl.prop} ${decl.value}`).not.toMatch(
        /\b(all|width|height|top|left|right|bottom|margin|padding|min-height|max-height)\b/,
      );
    }
  });

  it("applies :hover only inside @media (hover: hover)", () => {
    postcss.parse(read(file)).walkRules((rule: Rule) => {
      if (!rule.selector.includes(":hover")) return;
      const inHoverMedia = atRulesAbove(rule).some((at) => at.name === "media" && at.params.includes("(hover: hover)"));
      expect(inHoverMedia, `${file}: ${rule.selector} is not inside @media (hover: hover)`).toBe(true);
    });
  });

  it("has a prefers-reduced-motion block wherever something transitions or animates", () => {
    const css = read(file);
    const moves = declarations(file).some(
      (d) => /^(transition|animation)(-|$)/.test(d.prop) && !/^none$/.test(d.value),
    );
    if (!moves) return;
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
    const reduced: string[] = [];
    postcss.parse(css).walkAtRules("media", (media: AtRule) => {
      if (!media.params.includes("prefers-reduced-motion: reduce")) return;
      media.walkRules((rule) => {
        reduced.push(...rule.selectors);
      });
    });
    postcss.parse(css).walkRules((rule: Rule) => {
      if (atRulesAbove(rule).some((at) => at.name === "keyframes" || at.params.includes("prefers-reduced-motion"))) return;
      const moving = rule.nodes?.some(
        (n) => n.type === "decl" && /^(transition|animation)$/.test(n.prop) && !/^none$/.test(n.value),
      );
      if (!moving) return;
      for (const selector of rule.selectors) {
        expect(reduced, `${file}: ${selector} moves but is not switched off under reduced motion`).toContain(selector);
      }
    });
  });

  it("never removes an outline without a replacement", () => {
    // The search input has no ring of its own because its wrapper (.sn-header__search:focus-within) shows one;
    // the <main> is a programmatic focus target only (tabIndex -1); the Messages link and the avatar button draw
    // their ring on the glyph or circle inside them (the FOCUS table below asserts those), so the host's own
    // browser ring is switched off to leave one ring, not two.
    const allowed = [
      ".sn-header__search-input",
      ".sn-app-shell__content:focus",
      ".sn-auth-chrome__content:focus",
      ".sn-header__messages:focus-visible",
      ".sn-header__avatar:focus-visible",
    ];
    for (const decl of declarations(file)) {
      if (decl.prop !== "outline" || decl.value !== "none") continue;
      const selector = selectorOf(decl).replace(/\s+/g, " ").split(",").map((s) => s.trim());
      expect(
        selector.every((s) => allowed.includes(s)),
        `${file}: ${selectorOf(decl)} { outline: none }`,
      ).toBe(true);
    }
  });
});

// A keyboard ring on everything you can tab to. Navy 2px on every light ground; green 2px on the navy footer.
const NAVY_RING = "2px solid var(--sn-text-primary)";
const GREEN_RING = "2px solid var(--sn-brand-green)";
const FOCUS: Record<string, { ring: string; selectors: string[] }> = {
  "layout/Header.css": {
    ring: NAVY_RING,
    selectors: [
      ".sn-header__logo-link:focus-visible",
      ".sn-header__nav-link:focus-visible",
      ".sn-header__login-button:focus-visible",
      ".sn-header__messages:focus-visible img",
      ".sn-header__avatar:focus-visible .sn-header__avatar-circle",
      ".sn-header__search-link:focus-visible",
      ".sn-header__menu-button:focus-visible",
      ".sn-header__search:focus-within",
    ],
  },
  "layout/AccountDropdown.css": { ring: NAVY_RING, selectors: [".sn-account-dropdown__item:focus-visible"] },
  "layout/NavDrawer.css": {
    ring: NAVY_RING,
    selectors: [
      ".sn-drawer__scrim:focus-visible",
      ".sn-drawer__identity:focus-visible",
      ".sn-drawer__link:focus-visible",
      ".sn-drawer__logout:focus-visible",
      ".sn-drawer__auth-button:focus-visible",
    ],
  },
  "layout/AuthTopBar.css": { ring: NAVY_RING, selectors: [".sn-auth-topbar__logo:focus-visible"] },
  "layout/AppShell.css": { ring: NAVY_RING, selectors: [".sn-skip-link:focus-visible"] },
  "components/BackToTop/BackToTop.css": { ring: NAVY_RING, selectors: [".sn-back-to-top:focus-visible"] },
  "layout/Footer.css": {
    ring: GREEN_RING,
    selectors: [
      ".sn-footer__social-link:focus-visible",
      ".sn-footer__link:focus-visible",
      ".sn-footer__report a:focus-visible",
    ],
  },
};

function ringsOf(file: string): Map<string, Declaration[]> {
  const rings = new Map<string, Declaration[]>();
  postcss.parse(read(file)).walkRules((rule: Rule) => {
    for (const selector of rule.selectors.map((s) => s.replace(/\s+/g, " ").trim())) {
      if (!/:focus-(visible|within)/.test(selector)) continue;
      rings.set(selector, [
        ...(rings.get(selector) ?? []),
        ...(rule.nodes?.filter((n): n is Declaration => n.type === "decl") ?? []),
      ]);
    }
  });
  return rings;
}

describe("keyboard ring", () => {
  it.each(Object.entries(FOCUS))("%s", (file, { ring, selectors }) => {
    const rings = ringsOf(file);
    for (const selector of selectors) {
      const decls = rings.get(selector);
      expect(decls, `${file}: no rule for ${selector}`).toBeDefined();
      expect(decls?.find((d) => d.prop === "outline")?.value, `${file}: ${selector}`).toBe(ring);
      expect(decls?.find((d) => d.prop === "outline-offset")?.value, `${file}: ${selector}`).toMatch(/^-?\d+px$/);
    }
  });

  it("uses a green outline only on the navy footer", () => {
    for (const file of SHEETS) {
      for (const decl of declarations(file)) {
        if (decl.prop !== "outline") continue;
        if (file === "layout/Footer.css") continue;
        expect(decl.value, `${file}: ${selectorOf(decl)}`).not.toMatch(/brand-green/);
      }
    }
  });

  it("insets the ring on rows that sit inside a clipping panel", () => {
    expect(ringsOf("layout/AccountDropdown.css").get(".sn-account-dropdown__item:focus-visible")?.find((d) => d.prop === "outline-offset")?.value).toBe("-2px");
    expect(ringsOf("layout/NavDrawer.css").get(".sn-drawer__link:focus-visible")?.find((d) => d.prop === "outline-offset")?.value).toBe("-2px");
  });

  it("gives the back-to-top arrow a two-tone ring that reads on any ground: a 6px surface spread (offset gap + 2px beyond) under the navy outline", () => {
    const decls = ringsOf("components/BackToTop/BackToTop.css").get(".sn-back-to-top:focus-visible") ?? [];
    expect(decls.find((d) => d.prop === "outline-offset")?.value).toBe("2px");
    expect(decls.find((d) => d.prop === "box-shadow")?.value).toMatch(/0 0 0 6px var\(--sn-background-surface\)/);
  });

  it("gives the skip link a white inner ring and a navy outer ring so it reads on the white header", () => {
    const decls = ringsOf("layout/AppShell.css").get(".sn-skip-link:focus-visible") ?? [];
    expect(decls.find((d) => d.prop === "box-shadow")?.value).toBe("0 0 0 2px var(--sn-background-surface)");
  });
});

describe("control sizes", () => {
  const bodies = (file: string, selector: string) => {
    let text = "";
    postcss.parse(read(file)).walkRules((rule: Rule) => {
      if (rule.selectors.map((s) => s.trim()).includes(selector) && rule.parent?.type === "root") text += rule.toString();
    });
    return text;
  };

  it("sets the header's 40px search, 44px nav links, messages, avatar and phone controls", () => {
    expect(bodies("layout/Header.css", ".sn-header__search")).toContain("height: var(--social-control-compact)");
    expect(bodies("layout/Header.css", ".sn-header__search")).toContain("border: 1px solid var(--social-border)");
    expect(bodies("layout/Header.css", ".sn-header__search")).toContain("border-radius: var(--sn-radius-md)");
    expect(bodies("layout/Header.css", ".sn-header__search")).toContain("flex: 0 1 240px");
    expect(bodies("layout/Header.css", ".sn-header__search")).toContain("min-width: 160px");
    for (const selector of [".sn-header__nav-link", ".sn-header__messages", ".sn-header__avatar"]) {
      expect(bodies("layout/Header.css", selector), selector).toContain("var(--social-hit)");
    }
    expect(bodies("layout/Header.css", ".sn-header__search-link")).toContain("width: var(--social-hit)");
    expect(bodies("layout/Header.css", ".sn-header__login-button")).toContain("height: var(--social-control-compact)");
    expect(bodies("layout/Header.css", ".sn-header__login-button::before")).toContain("inset: -2px 0");
  });

  it("keeps the drawn sizes the Figma header draws", () => {
    expect(bodies("layout/Header.css", ".sn-header__avatar-circle")).toContain("width: 31px");
    expect(bodies("layout/Header.css", ".sn-header__nav-icon--tinted")).toContain("width: 31px");
    expect(bodies("layout/Header.css", ".sn-header__nav-icon img")).toContain("height: 32px");
  });

  it("sets 44px account-menu rows, 48px drawer rows and 44px footer links", () => {
    expect(bodies("layout/AccountDropdown.css", ".sn-account-dropdown__item")).toContain("min-height: var(--social-hit)");
    expect(bodies("layout/AccountDropdown.css", ".sn-account-dropdown")).toContain("border-radius: var(--sn-radius-lg)");
    expect(bodies("layout/NavDrawer.css", ".sn-drawer__link")).toContain("min-height: 48px");
    expect(bodies("layout/NavDrawer.css", ".sn-drawer__logout")).toContain("min-height: 48px");
    expect(bodies("layout/NavDrawer.css", ".sn-drawer__auth-button")).toContain("height: 48px");
    expect(bodies("layout/Footer.css", ".sn-footer__link")).toContain("min-height: var(--social-hit)");
    expect(bodies("layout/Footer.css", ".sn-footer__social-link")).toContain("min-height: var(--social-hit)");
    expect(bodies("layout/Footer.css", ".sn-footer__report a")).toContain("min-height: var(--social-hit)");
    expect(bodies("layout/AppShell.css", ".sn-skip-link")).toContain("height: 44px");
    expect(bodies("layout/AuthTopBar.css", ".sn-auth-topbar__logo")).toContain("min-height: var(--social-hit)");
  });

  it("keeps the auth bar 90px tall at every width", () => {
    const css = read("layout/AuthTopBar.css");
    expect(bodies("layout/AuthTopBar.css", ".sn-auth-topbar")).toContain("height: 90px");
    postcss.parse(css).walkDecls("height", (decl) => {
      if (selectorOf(decl) === ".sn-auth-topbar") expect(decl.value).toBe("90px");
    });
  });
});

describe("states", () => {
  it("marks the active icon with a 3px navy bar (green was 2.38:1 on white) and not by opacity alone, with a forced-colours rule", () => {
    const css = read("layout/Header.css");
    const bar = (css.match(/\.sn-header__nav-link--active::after \{[^}]*\}/) ?? [""])[0];
    expect(bar).toContain("height: 3px");
    expect(bar).toContain("width: 16px");
    expect(bar).toContain("background-color: var(--sn-text-primary)");
    expect(bar).not.toContain("green");
    expect(css).toMatch(/@media \(forced-colors: active\) \{\s*\.sn-header__nav-link--active::after \{[^}]*Highlight/);
  });

  it("draws the unread dot in the alert colour, with a surface ring", () => {
    const dot = (read("layout/Header.css").match(/\.sn-header__avatar-dot \{[^}]*\}/) ?? [""])[0];
    expect(dot).toContain("background-color: var(--sn-semantic-alert)");
    expect(dot).toContain("border: 1.5px solid var(--sn-background-surface)");
    expect(dot).not.toContain("brand-green");
  });

  it("sets the search placeholder in secondary text", () => {
    const css = read("layout/Header.css");
    expect(css).toMatch(/\.sn-header__search-input::placeholder \{\s*color: var\(--sn-text-secondary\);\s*opacity: 1;/);
    expect(css).not.toMatch(/rgba\(0, 0, 0/);
  });

  it("hides every skip-link pixel until it takes focus, without display:none", () => {
    const css = read("layout/AppShell.css");
    const base = (css.match(/\.sn-skip-link \{[^}]*\}/) ?? [""])[0];
    expect(base).toContain("transform: translateY(-200%)");
    expect(base).not.toMatch(/display:\s*none/);
    expect(base).toContain("background-color: var(--sn-brand-navy)");
    expect(base).toContain("color: var(--sn-text-on-navy)");
    expect(base).toContain("z-index: 1000");
  });

  it("locks scrolling with a class, never an inline style", () => {
    expect(read("layout/AppShell.css")).toMatch(/\.sn-scroll-locked \{\s*overflow: hidden;/);
    expect(read("layout/NavDrawer.tsx")).not.toMatch(/\.style\.|style=\{/);
  });

  it("slides the drawer in over 240ms and out over 150ms with transform only, and fades the scrim", () => {
    const css = read("layout/NavDrawer.css");
    expect(css).toMatch(/\.sn-drawer__panel \{[^}]*animation: sn-drawer-panel-in var\(--social-enter\) var\(--sn-ease-out\)/);
    expect(css).toMatch(/\.sn-drawer--closing \.sn-drawer__panel \{\s*animation: sn-drawer-panel-out var\(--social-fast\)/);
    expect(css).toMatch(/@keyframes sn-drawer-panel-in \{\s*from \{\s*transform: translateX\(-100%\)/);
    expect(css).toMatch(/@keyframes sn-drawer-scrim-in/);
  });

  it("opens the account menu with a 150ms fade and a 4px rise from the top right", () => {
    const css = read("layout/AccountDropdown.css");
    expect(css).toContain("transform-origin: top right");
    expect(css).toMatch(/animation: sn-account-menu-in var\(--social-fast\)/);
    expect(css).toMatch(/@keyframes sn-account-menu-in \{\s*from \{\s*opacity: 0;\s*transform: translateY\(4px\)/);
  });

  it("raises the back-to-top arrow 8px as it fades in and presses it to 96%", () => {
    const css = read("components/BackToTop/BackToTop.css");
    expect(css).toContain("transform: translateY(8px)");
    expect(css).toMatch(/\.sn-back-to-top--visible:active \{\s*transform: scale\(0\.96\)/);
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{[^@]*\.sn-back-to-top--visible:active[^@]*transform: none/);
  });

  it("keeps the footer text at 12px or more and its two mixed whites on the token", () => {
    const css = read("layout/Footer.css");
    expect(css).toMatch(/\.sn-footer__social span \{\s*font: 600 12px/);
    expect(css).toMatch(/\.sn-footer__legal \{[^}]*font: 400 12px\/1\.6/);
    expect(css).toContain("color-mix(in srgb, var(--sn-text-on-navy) 72%, transparent)");
  });
});

describe("one wordmark", () => {
  const COMPONENTS = ["layout/Header.tsx", "layout/Footer.tsx", "layout/NavDrawer.tsx", "layout/AuthTopBar.tsx"];

  it.each(COMPONENTS)("%s sets Soccernity in the shared .sn-wordmark class and imports its sheet", (file) => {
    const source = read(file);
    expect(source).toMatch(/className="[^"]*sn-wordmark[^"]*">Soccernity</);
    expect(source).toContain('import "./wordmark.css";');
  });

  it("defines it once: Inter Bold 24px, as the Figma header component draws it", () => {
    const css = read("layout/wordmark.css");
    expect(css).toMatch(/\.sn-wordmark \{[^}]*font-family: var\(--sn-font-ui\);\s*font-weight: 700;\s*font-size: 24px;/);
    expect(css).toContain("letter-spacing: 0");
    expect(css).toContain("color: var(--sn-text-primary)");
  });

  it("leaves no second wordmark font in the four sheets (only a size that shrinks on a narrow phone and a colour on navy)", () => {
    for (const file of ["layout/Header.css", "layout/Footer.css", "layout/NavDrawer.css", "layout/AuthTopBar.css"]) {
      postcss.parse(read(file)).walkRules((rule: Rule) => {
        if (!/wordmark/.test(rule.selector)) return;
        rule.walkDecls((decl) => {
          // .sn-footer__wordmark is the flex row that holds the mark and the word; only font settings matter here.
          if (!/^font/.test(decl.prop)) return;
          expect(decl.prop, `${file}: ${rule.selector} { ${decl.prop} }`).toBe("font-size");
          expect(rule.selector).toContain(".sn-header--mobile .sn-header__wordmark");
        });
      });
    }
  });
});

describe("load order", () => {
  // A component that imports both the shared control variables and its sheet imports the variables first
  // (importing socialControls.css from inside a CSS file would inline a late second copy and override the page).
  const COMPONENTS: Record<string, string> = {
    "layout/Header.tsx": "./Header.css",
    "layout/AccountDropdown.tsx": "./AccountDropdown.css",
    "layout/NavDrawer.tsx": "./NavDrawer.css",
    "layout/Footer.tsx": "./Footer.css",
    "layout/AuthTopBar.tsx": "./AuthTopBar.css",
    "components/BackToTop/BackToTop.tsx": "./BackToTop.css",
  };

  it.each(Object.entries(COMPONENTS))("%s imports socialControls.css before %s", (file, sheet) => {
    const source = read(file);
    const controls = source.search(/^import "(\.\.\/)+styles\/socialControls\.css";$/m);
    const own = source.indexOf(`import "${sheet}";`);
    expect(controls, `${file} does not import socialControls.css`).toBeGreaterThanOrEqual(0);
    expect(own).toBeGreaterThan(controls);
  });

  it("AuthChrome.tsx loads AppShell.css (the skip link's rules) before AuthChrome.css", () => {
    const source = read("layout/AuthChrome.tsx");
    expect(source.indexOf('import "./AppShell.css";')).toBeGreaterThan(-1);
    expect(source.indexOf('import "./AuthChrome.css";')).toBeGreaterThan(source.indexOf('import "./AppShell.css";'));
  });

  it("no stylesheet @imports socialControls.css", () => {
    for (const file of SHEETS) expect(read(file)).not.toMatch(/@import[^;]*socialControls/);
  });
});

describe("skip link markup", () => {
  it.each([
    ["layout/AppShell.tsx", "<Header />", 'id="main" tabIndex={-1}'],
    ["layout/AuthChrome.tsx", "<AuthTopBar />", 'id="main" tabIndex={-1}'],
  ])("%s renders it first, ahead of %s, and its <main> is the focus target", (file, next, target) => {
    const source = read(file);
    const skip = source.indexOf("<SkipLink />");
    expect(skip).toBeGreaterThan(-1);
    expect(skip).toBeLessThan(source.indexOf(next));
    expect(source).toContain(target);
  });
});
