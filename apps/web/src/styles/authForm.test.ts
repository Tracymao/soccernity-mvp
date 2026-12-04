import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postcss, { type Rule } from "postcss";

// Core auth stylesheets (Decision Log #676). A missing closing brace once put every
// later rule inside a media query; jsdom lays nothing out, so these read the text.
const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file: string) => readFileSync(path.join(SRC, file), "utf8");
const strip = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

const sheets = [
  "styles/authForm.css",
  "pages/LoginPage.css",
  "components/auth/Auth.css",
  "pages/signup/SignupSplitScreen.css",
  "pages/profile/CreateProfilePage.css",
  "pages/profile/UsernameReviewCard.css",
  "pages/account/accountActions.css",
  "pages/guardian-consent/guardianShared.css",
  "pages/guardian-consent/GuardianConsent.css",
  "pages/guardian-consent/GuardianWithdrawalPage.css",
  "pages/guardian-consent/ChangeGuardianEmailPage.css",
  "pages/twoFactor/twoFactor.css",
  "pages/twoFactor/recovery/recoveryPages.css",
];

// Guardian-consent stylesheets (Decision Log #689).
const guardianSheets = sheets.filter((file) => file.startsWith("pages/guardian-consent/"));

/** Every rule for exactly `selector`, with whether it sits inside an at-rule. */
function rulesFor(file: string, selector: string) {
  const found: { nested: boolean }[] = [];
  postcss.parse(read(file)).walkRules((rule: Rule) => {
    if (rule.selectors.includes(selector)) found.push({ nested: rule.parent?.type !== "root" });
  });
  return found;
}

describe("core auth stylesheets", () => {
  it.each(sheets)("%s has balanced braces", (file) => {
    let depth = 0;
    for (const char of strip(read(file))) {
      if (char === "{") depth += 1;
      if (char === "}") depth -= 1;
      expect(depth).toBeGreaterThanOrEqual(0);
    }
    expect(depth).toBe(0);
    expect(() => postcss.parse(read(file))).not.toThrow();
  });

  it.each([
    ["pages/signup/SignupSplitScreen.css", ".signup-split__right-copy"],
    ["pages/signup/SignupSplitScreen.css", ".signup-form"],
    ["components/auth/Auth.css", ".sn-auth"],
  ])("%s keeps %s outside every media query", (file, selector) => {
    const rules = rulesFor(file, selector);
    expect(rules.length).toBeGreaterThan(0);
    expect(rules.filter((rule) => rule.nested)).toEqual([]);
  });

  it.each([
    ["pages/guardian-consent/guardianShared.css", ".guardian :is(.consent-button, .gw__button, .cge__btn)"],
    ["pages/guardian-consent/GuardianConsent.css", ".consent-page__column"],
    ["pages/guardian-consent/GuardianWithdrawalPage.css", ".gw__column"],
    ["pages/guardian-consent/ChangeGuardianEmailPage.css", ".cge__column"],
  ])("%s keeps %s outside every media query", (file, selector) => {
    const nested: boolean[] = [];
    postcss.parse(read(file)).walkRules((rule: Rule) => {
      if (rule.selector === selector) nested.push(rule.parent?.type !== "root");
    });
    expect(nested.length).toBeGreaterThan(0);
    expect(nested.filter(Boolean)).toEqual([]);
  });

  // A block swallowed by a media query shows up as a long or nested at-rule.
  it.each(guardianSheets)("%s keeps its media queries short and flat", (file) => {
    postcss.parse(read(file)).walkAtRules("media", (media) => {
      expect(media.parent?.type).toBe("root");
      expect(media.params).toMatch(/^\((max-width: \d+px|prefers-reduced-motion: reduce)\)$/);
      expect(media.nodes?.length ?? 0).toBeLessThanOrEqual(6);
    });
  });

  it.each(guardianSheets)("%s takes its colours from tokens only", (file) => {
    expect(strip(read(file))).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|:\s*white\b/i);
  });

  // Two-factor pages (Decision Log #694): shared sizes by variable, tokens only, nothing under 12px.
  describe("two-factor stylesheet", () => {
    const file = "pages/twoFactor/twoFactor.css";
    const css = () => strip(read(file));

    it("takes its colours from tokens only and leaves the shared sheet to its components", () => {
      expect(css()).not.toContain("@import");
      expect(css()).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|:\s*white\b/i);
    });

    it("takes control size, radius and border from the shared variables", () => {
      expect(css()).toContain("height: var(--auth-control-height)");
      expect(css()).toContain("border-radius: var(--auth-radius)");
      expect(css()).toContain("border: 1px solid var(--auth-border)");
      expect(css()).toContain("var(--auth-border-hover)");
      expect(css()).not.toMatch(/height:\s*44px;\s*\n\s*padding:\s*10px/);
    });

    it("sets no font size under 12px and uses no Montserrat outside the heading fonts", () => {
      const sizes = [...css().matchAll(/font:\s*(?:\d+\s+)?(\d+)px/g)].map((m) => Number(m[1]));
      expect(sizes.length).toBeGreaterThan(0);
      // .tf-copy-tag (11px) is the legal-review chip; it is not rendered in the app.
      const rendered = css().replace(/\.tf-copy-tag\s*\{[^}]*\}/, "");
      for (const match of rendered.matchAll(/font:\s*(?:\d+\s+)?(\d+)px/g)) {
        expect(Number(match[1])).toBeGreaterThanOrEqual(12);
      }
      expect(rendered).not.toMatch(/"Montserrat"/);
    });

    it("keeps the base rules outside every media query and the media queries flat", () => {
      for (const selector of [".tf-btn", ".tf-input", ".tf-code__digit", ".tf-link", ".tf-prompt"]) {
        const rules = rulesFor(file, selector);
        expect(rules.some((rule) => !rule.nested)).toBe(true);
      }
      postcss.parse(read(file)).walkAtRules("media", (media) => {
        expect(media.parent?.type).toBe("root");
        expect(media.params).toMatch(/^\((max-width: \d+px|prefers-reduced-motion: reduce)\)$/);
      });
    });

    it("turns the entrance and the transitions off under reduced motion", () => {
      expect(css()).toMatch(/prefers-reduced-motion: reduce[\s\S]*animation: none !important[\s\S]*transition: none !important/);
    });
  });

  // .sn-login has one real override below 900px, so only the base rule is pinned.
  it("LoginPage.css keeps the .sn-login base rule at the top level", () => {
    expect(rulesFor("pages/LoginPage.css", ".sn-login").some((rule) => !rule.nested)).toBe(true);
  });

  it("the shared sheet holds the sizes and takes its colours from tokens only", () => {
    const shared = strip(read("styles/authForm.css"));
    expect(shared).toContain("--auth-control-height: 48px");
    expect(shared).toContain("--auth-panel-width: 440px");
    expect(shared).toContain("--auth-motion: 150ms");
    expect(shared).toContain("prefers-reduced-motion: reduce");
    expect(shared).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
  });

  it.each(sheets)("%s writes no literal white for text on navy", (file) => {
    // "white" stays only as the mixing partner inside color-mix().
    expect(strip(read(file))).not.toMatch(/#fff\b|#ffffff\b|:\s*white\b/i);
  });
});

// Load order of the shared sheet. A CSS @import of authForm.css inlines a second copy that loads
// after each page's own sheet and wins the equal-specificity tie against its 390px title rule (the
// titles measured 32px/40px, not 26px/32px). The sheet is imported by each component, before any
// other stylesheet, so it is emitted once and first.
describe("authForm.css load order", () => {
  const walk = (dir: string): string[] =>
    readdirSync(path.join(SRC, dir), { withFileTypes: true }).flatMap((entry) => {
      const rel = path.posix.join(dir, entry.name);
      return entry.isDirectory() ? walk(rel) : [rel];
    });
  const files = walk(".");

  it("is never pulled in with a CSS @import", () => {
    const offenders = files.filter(
      (file) => file.endsWith(".css") && /@import[^;]*authForm\.css/.test(strip(read(file))),
    );
    expect(offenders).toEqual([]);
  });

  it.each(["guardianShared.css", "twoFactor.css"])(
    "is imported before %s by every component that uses it",
    (sheet) => {
      const users = files.filter(
        (file) => /\.tsx$/.test(file) && !/\.test\.tsx$/.test(file) && read(file).includes(`/${sheet}"`),
      );
      expect(users.length).toBeGreaterThan(0);
      for (const file of users) {
        const imports = [...read(file).matchAll(/^import "([^"]+\.css)";$/gm)].map((m) => m[1]);
        expect(imports[0], file).toMatch(/styles\/authForm\.css$/);
      }
    },
  );
});
