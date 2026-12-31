import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postcss, { type AtRule, type Declaration, type Root, type Rule } from "postcss";

// The AppShell follow-ups (Decision Log #795): the navy active bar, the header at wide widths, the back-to-top
// button's ring and the footer's clearance for it, the Inter search field, one shared focus trap and the two
// switch leftovers. The generic rules for these sheets (tokens only, the radius scale, nothing under 12px, a
// reduced-motion block wherever something moves, :focus-visible rings, load order) already run on Header.css,
// Footer.css and BackToTop.css in layout/appShellPremium.test.ts and are not copied here; this file asserts what
// this pass changed. jsdom lays nothing out, so these read the CSS and source text. Measured values (widths,
// overlaps, contrast on screen) are in docs/web-appshell-followups-report.md.
const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file: string) => readFileSync(path.join(SRC, file), "utf8");
const parse = (file: string): Root => postcss.parse(read(file));

function rulesOf(file: string): Rule[] {
  const found: Rule[] = [];
  parse(file).walkRules((rule) => {
    found.push(rule);
  });
  return found;
}
const mediaOf = (rule: Rule): string | null => {
  let parent = rule.parent as postcss.Node | undefined;
  while (parent) {
    if (parent.type === "atrule" && (parent as AtRule).name === "media") return (parent as AtRule).params;
    parent = parent.parent as postcss.Node | undefined;
  }
  return null;
};
// The rules with this exact selector, split by the @media they sit in (null: top level).
const rulesFor = (file: string, selector: string) =>
  rulesOf(file)
    .filter((rule) => rule.selectors.includes(selector))
    .map((rule) => ({ media: mediaOf(rule), rule }));
const decl = (rule: Rule, prop: string): string | undefined => {
  let value: string | undefined;
  rule.each((node) => {
    if (node.type === "decl" && (node as Declaration).prop === prop) value = (node as Declaration).value;
  });
  return value;
};
const topLevel = (file: string, selector: string): Rule => {
  const found = rulesFor(file, selector).find((entry) => entry.media === null);
  expect(found, `${file} ${selector}`).toBeDefined();
  return (found as { rule: Rule }).rule;
};
const inMedia = (file: string, selector: string, media: string): Rule | undefined =>
  rulesFor(file, selector).find((entry) => entry.media === media)?.rule;

// Relative luminance and contrast (WCAG 2.x). The two brand colours are the palette in CLAUDE.md.
const NAVY = "#282E65";
const GREEN = "#7BB929";
const WHITE = "#FFFFFF";
function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("active-page bar is navy", () => {
  it("has no green in the rule, keeps 3px x 16px, 2px radius, the position, and the forced-colours Highlight rule", () => {
    const bar = topLevel("layout/Header.css", ".sn-header__nav-link--active::after");
    expect(decl(bar, "background-color")).toBe("var(--sn-text-primary)");
    expect(bar.toString()).not.toMatch(/green/i);
    expect(decl(bar, "height")).toBe("3px");
    expect(decl(bar, "width")).toBe("16px");
    expect(decl(bar, "border-radius")).toBe("2px");
    expect(decl(bar, "bottom")).toBe("2px");
    const forced = inMedia("layout/Header.css", ".sn-header__nav-link--active::after", "(forced-colors: active)");
    expect(forced && decl(forced, "background-color")).toBe("Highlight");
  });

  it("is a mark that carries meaning, so it needs 3:1 on white: navy is 12.58:1, the old green 2.38:1", () => {
    expect(contrast(NAVY, WHITE)).toBeGreaterThan(12.5);
    expect(contrast(NAVY, WHITE)).toBeLessThan(12.7);
    expect(contrast(GREEN, WHITE)).toBeLessThan(3);
  });

  it("no comment in Header.css still calls it a green bar", () => {
    expect(read("layout/Header.css")).not.toMatch(/green bar/i);
  });
});

describe("header at wide widths follows the Figma header 4 master (2838:3502)", () => {
  const FILE = "layout/Header.css";
  const WIDE = "(min-width: 1360px)";

  it("keeps the compact values at the base: search 0 1 240px, icon gap 4px", () => {
    expect(decl(topLevel(FILE, ".sn-header__search"), "flex")).toBe("0 1 240px");
    expect(decl(topLevel(FILE, ".sn-header__nav-list"), "gap")).toBe("4px");
  });

  it("from 1360px the search field is 342px wide and the icon row gap is 23px", () => {
    const search = inMedia(FILE, ".sn-header__search", WIDE);
    const list = inMedia(FILE, ".sn-header__nav-list", WIDE);
    expect(search && decl(search, "flex")).toBe("0 1 342px");
    expect(list && decl(list, "gap")).toBe("23px");
  });

  it("changes nothing below 1360px: no other min-width rule touches the search or the icon row gap", () => {
    for (const selector of [".sn-header__search", ".sn-header__nav-list"]) {
      for (const { media, rule } of rulesFor(FILE, selector)) {
        if (media === WIDE) continue;
        if (decl(rule, "flex") !== undefined) expect(decl(rule, "flex"), `${media} ${selector}`).toBe("0 1 240px");
        if (selector === ".sn-header__nav-list" && decl(rule, "gap") !== undefined) {
          expect(["4px", "0"], `${media} ${selector}`).toContain(decl(rule, "gap"));
        }
      }
    }
  });

  it("still swaps the search box for the icon at 1100px and below", () => {
    const hide = inMedia(FILE, ".sn-header__search", "(max-width: 1100px)");
    expect(hide && decl(hide, "display")).toBe("none");
    const icon = inMedia(FILE, ".sn-header__search-link", "(max-width: 1100px)");
    expect(icon && decl(icon, "display")).toBe("flex");
  });

  it("sets the search text and placeholder in Inter (the font token), size and colour unchanged", () => {
    const input = topLevel(FILE, ".sn-header__search-input");
    expect(decl(input, "font-family")).toBe("var(--sn-font-ui)");
    expect(decl(input, "font-size")).toBe("14px");
    expect(decl(input, "color")).toBe("var(--sn-text-primary)");
  });
});

describe("back-to-top button over the navy footer", () => {
  const FILE = "components/BackToTop/BackToTop.css";
  const RING = "0 0 0 2px var(--sn-background-surface)";

  it("rests with a permanent 2px surface ring, then the elevation", () => {
    const shadow = decl(topLevel(FILE, ".sn-back-to-top"), "box-shadow") ?? "";
    expect(shadow.replace(/\s+/g, " ")).toBe(`${RING}, var(--sn-elevation-2)`);
  });

  it("focus is two-tone on any ground: a 6px surface spread under the navy outline, so over navy it is two white bands round a navy one, not the resting ring", () => {
    const focus = topLevel(FILE, ".sn-back-to-top:focus-visible");
    expect(decl(focus, "outline")).toBe("2px solid var(--sn-text-primary)");
    expect(decl(focus, "outline-offset")).toBe("2px");
    const shadow = (decl(focus, "box-shadow") ?? "").replace(/\s+/g, " ");
    expect(shadow).toContain("0 0 0 6px var(--sn-background-surface)");
    expect(shadow).not.toBe(`${RING}, var(--sn-elevation-2)`);
  });

  it("the ring reads against the navy footer: white on navy is 12.58:1", () => {
    expect(contrast(WHITE, NAVY)).toBeGreaterThan(3);
  });
});

describe("footer keeps its last line clear of the back-to-top button", () => {
  const FOOTER = "layout/Footer.css";
  const BUTTON = "components/BackToTop/BackToTop.css";
  const px = (value: string | undefined, label: string): number => {
    const match = (value ?? "").match(/(-?\d+(?:\.\d+)?)px/);
    expect(match, label).not.toBeNull();
    return Number((match as RegExpMatchArray)[1]);
  };
  // `calc(16px + var(--sn-shell-bottom-offset, 0px) + env(...))` -> 16; the first px figure is the fixed part.
  const buttonBottom = (value: string | undefined, label: string) => px(value, label);

  const button = topLevel(BUTTON, ".sn-back-to-top");
  const buttonHeight = px(decl(button, "height"), "button height");
  const phoneGap = buttonBottom(decl(button, "bottom"), "phone bottom");
  const wideButton = inMedia(BUTTON, ".sn-back-to-top", "(min-width: 821px)");
  const wideGap = buttonBottom(wideButton && decl(wideButton, "bottom"), "wide bottom");

  // The last value of `padding: top sides bottom`, a calc() so split on top-level spaces only.
  function bottomPadding(rule: Rule | undefined): string | undefined {
    if (!rule) return undefined;
    const direct = decl(rule, "padding-bottom");
    if (direct) return direct;
    const shorthand = decl(rule, "padding");
    if (!shorthand) return undefined;
    const parts: string[] = [];
    let depth = 0;
    let current = "";
    for (const ch of shorthand) {
      if (ch === "(") depth += 1;
      if (ch === ")") depth -= 1;
      if (ch === " " && depth === 0) {
        parts.push(current);
        current = "";
      } else current += ch;
    }
    parts.push(current);
    return parts[2];
  }

  it("the button is 44 tall, 16px up on phones and 24px up from 821px", () => {
    expect(buttonHeight).toBe(44);
    expect(phoneGap).toBe(16);
    expect(wideGap).toBe(24);
  });

  it("phones: bottom padding is at least 16 + 44 + 16 = 76px, with the safe-area inset the button adds", () => {
    const value = bottomPadding(topLevel(FOOTER, ".sn-footer"));
    expect(px(value, "phone padding-bottom")).toBeGreaterThanOrEqual(phoneGap + buttonHeight + phoneGap);
    expect(value).toContain("env(safe-area-inset-bottom, 0px)");
    expect(value).toContain("var(--sn-shell-bottom-offset, 0px)");
  });

  it("from 821px: bottom padding is at least 24 + 44 + 24 = 92px, with the safe-area inset", () => {
    const value = bottomPadding(inMedia(FOOTER, ".sn-footer", "(min-width: 821px)"));
    expect(px(value, "wide padding-bottom")).toBeGreaterThanOrEqual(wideGap + buttonHeight + wideGap);
    expect(value).toContain("env(safe-area-inset-bottom, 0px)");
  });

  it("leaves the top and side margins and the negative-margin join with Home exactly as they were", () => {
    expect(decl(topLevel(FOOTER, ".sn-footer"), "margin")).toBe("24px -32px -32px");
    const padding = decl(topLevel(FOOTER, ".sn-footer"), "padding") ?? "";
    expect(padding.startsWith("48px clamp(20px, 7vw, 100px) ")).toBe(true);
  });

  it("the new footer rules use tokens and env() only: no colour literal", () => {
    const css = read(FOOTER).replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
  });
});

describe("one shared focus trap", () => {
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) return name === "node_modules" ? [] : walk(full);
      return /\.(ts|tsx)$/.test(name) ? [full] : [];
    });

  it("lives in lib/, and the two old copies are gone", () => {
    expect(existsSync(path.join(SRC, "lib/useFocusTrap.ts"))).toBe(true);
    expect(existsSync(path.join(SRC, "layout/useFocusTrap.ts"))).toBe(false);
    expect(existsSync(path.join(SRC, "pages/settings/useFocusTrap.ts"))).toBe(false);
  });

  it("NavDrawer and BlockedUsersPage import the hook from lib/ and from nowhere else", () => {
    for (const [file, from] of [
      ["layout/NavDrawer.tsx", "../lib/useFocusTrap"],
      ["pages/settings/BlockedUsersPage.tsx", "../../lib/useFocusTrap"],
    ] as const) {
      const source = read(file);
      expect(source, file).toContain(`import { useFocusTrap } from "${from}";`);
      const imports = [...source.matchAll(/import\s[^;]*?from\s+"([^"]+)"/g)].map((m) => m[1]);
      expect(imports.filter((target) => /focus-?trap/i.test(target)), file).toEqual([from]);
      expect(source, file).not.toMatch(/function (useFocusTrap|focusableIn)/);
    }
  });

  it("no source file in apps/web imports a useFocusTrap that is not lib/useFocusTrap", () => {
    for (const file of walk(SRC)) {
      const source = readFileSync(file, "utf8");
      for (const match of source.matchAll(/from\s+"([^"]*useFocusTrap)"/g)) {
        expect(path.resolve(path.dirname(file), match[1]), file).toBe(path.join(SRC, "lib/useFocusTrap"));
      }
    }
  });
});

describe("the two switch leftovers", () => {
  it("PushNotificationsPage passes busy to the switch and does not fold it into disabled", () => {
    const source = read("pages/settings/PushNotificationsPage.tsx");
    expect(source).not.toMatch(/disabled=\{[^}]*busy[^}]*\}/);
    expect(source).toMatch(/<SettingToggle[^>]*disabled=\{blocked\}[^>]*busy=\{busy\}/s);
  });

  it("the Marketing emails row is the shared switch, disabled, and no .privacy-toggle is left", () => {
    const page = read("pages/PrivacySettingsPage.tsx");
    const sheet = read("pages/settings/PrivacySettingsPage.css");
    expect(page).not.toContain("privacy-toggle");
    expect(page).not.toContain("VisualToggle");
    expect(sheet).not.toContain("privacy-toggle");
    expect(page).toMatch(/<SettingToggle[^>]*labelledBy="marketing-emails-label"[^>]*disabled\b/s);
  });

  it("loads socialControls.css before the page sheet in the Privacy page", () => {
    const page = read("pages/PrivacySettingsPage.tsx");
    expect(page.indexOf('import "../styles/socialControls.css"')).toBeGreaterThan(-1);
    expect(page.indexOf('import "../styles/socialControls.css"')).toBeLessThan(page.indexOf('import "./settings/PrivacySettingsPage.css"'));
  });
});
