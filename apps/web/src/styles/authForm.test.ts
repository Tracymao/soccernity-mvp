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
const walkFiles = (dir: string): string[] =>
  readdirSync(path.join(SRC, dir), { withFileTypes: true }).flatMap((entry) => {
    const rel = path.posix.join(dir, entry.name);
    return entry.isDirectory() ? walkFiles(rel) : [rel];
  });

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
  "pages/verify-email/VerifyEmail.css",
  "pages/signup/ClubPickerStep.css",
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
      expect(media.params).toMatch(/^\((max-width: \d+px|prefers-reduced-motion: reduce|hover: hover)\)$/);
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
        expect(media.params).toMatch(/^\((max-width: \d+px|prefers-reduced-motion: reduce|hover: hover)\)$/);
      });
    });

    it("turns the entrance and the transitions off under reduced motion", () => {
      expect(css()).toMatch(/prefers-reduced-motion: reduce[\s\S]*animation: none !important[\s\S]*transition: none !important/);
    });
  });

  // Verify Email and Club Picker (Decision Log #697): shared sizes by variable, tokens only (the page's own
  // --verify-* / --picker-* theme variables count as tokens), nothing under 12px, reduced motion.
  describe.each([
    ["pages/verify-email/VerifyEmail.css", ["pages/VerifyEmailPage.tsx", "pages/VerifyEmailPromptPage.tsx"]],
    ["pages/signup/ClubPickerStep.css", ["pages/signup/ClubPickerStep.tsx"]],
  ])("round D stylesheet %s", (file, components) => {
    const css = () => strip(read(file));

    it("is fed by the shared sheet (imported by the component, not by an @import copy) and takes colours from tokens only", () => {
      expect(css()).not.toContain("@import");
      for (const component of components) expect(read(component)).toMatch(/import "(\.\.\/)+styles\/authForm\.css";/);
      expect(css()).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|:\s*white\b/i);
    });

    it("takes control height, radius, border and motion from the shared variables", () => {
      expect(css()).toContain("var(--auth-control-height)");
      expect(css()).toContain("var(--auth-radius)");
      expect(css()).toContain("border: 1px solid var(--auth-border)");
      expect(css()).toContain("var(--auth-border-hover)");
      expect(css()).toContain("var(--auth-motion)");
      expect(css()).toContain("var(--auth-enter-motion)");
      expect(css()).toContain("var(--auth-stagger)");
      expect(css()).toContain("var(--auth-stacked-height)");
      expect(css()).not.toMatch(/border-radius:\s*6px/);
    });

    it("sets no font size under 12px, takes both families from the tokens and uses Montserrat for titles only", () => {
      const sheet = css();
      const sizes = [...sheet.matchAll(/font:\s*(?:\d+\s+)?(\d+)px/g)].map((m) => Number(m[1]));
      expect(sizes.length).toBeGreaterThan(0);
      for (const size of sizes) expect(size).toBeGreaterThanOrEqual(12);
      for (const match of sheet.matchAll(/font-size:\s*(\d+)px/g)) expect(Number(match[1])).toBeGreaterThanOrEqual(12);
      expect(sheet).not.toMatch(/"Inter"|"Montserrat"/);
      for (const match of sheet.matchAll(/([^{}]+)\{([^{}]*var\(--sn-font-display\)[^{}]*)\}/g)) {
        expect(match[1]).toMatch(/heading/);
      }
    });

    it("turns every animation and transition off under reduced motion, and keeps the media queries flat", () => {
      expect(css()).toMatch(/prefers-reduced-motion: reduce[\s\S]*animation: none !important[\s\S]*transition: none !important/);
      postcss.parse(read(file)).walkAtRules("media", (media) => {
        expect(media.parent?.type).toBe("root");
        expect(media.params).toMatch(/^\((max-width: \d+px|prefers-reduced-motion: reduce|hover: hover)\)$/);
      });
    });
  });

  it("the verify page column is the auth panel width and its buttons stack at 52px on a phone", () => {
    const css = strip(read("pages/verify-email/VerifyEmail.css"));
    expect(css).toMatch(/\.verify-page__column \{[^}]*max-width: var\(--auth-panel-width\)/);
    expect(css).toMatch(/@media \(max-width: 520px\)[\s\S]*\.verify-button \{[^}]*min-height: var\(--auth-stacked-height\)/);
  });

  it("the club picker animates only its first eight cards", () => {
    const css = strip(read("pages/signup/ClubPickerStep.css"));
    expect(css).toContain(".club-picker__item:nth-child(-n + 8)");
    expect(css).not.toMatch(/\.club-picker__item:nth-child\((9|1[0-9])\)/);
  });

  it("the relationship select on change guardian email shares the signup select's chevron", () => {
    const shared = strip(read("styles/authForm.css"));
    expect(shared).toContain(".cge__select-wrap::after");
    expect(shared).toContain(".cge__select {");
    const page = read("pages/guardian-consent/ChangeGuardianEmailPage.tsx");
    expect(page).toContain('className="cge__select-wrap"');
    expect(page).toContain('className="cge__input cge__select"');
  });

  it("the signup mobile title rule has two classes, so a later copy of the shared sheet cannot win the tie", () => {
    const css = strip(read("pages/signup/SignupSplitScreen.css"));
    expect(css).toMatch(/@media \(max-width: 960px\)[\s\S]*\.signup-split \.signup-split__heading \{[^}]*var\(--auth-title-size-mobile\)/);
  });

  // Round D close-out (Decision Log #699).
  it("SignupSplitScreen.css writes no literal colour (the --signup-* variables fall back to a mix of the brand token)", () => {
    const css = strip(read("pages/signup/SignupSplitScreen.css"));
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|:\s*white\b/i);
    expect(css).toContain("color-mix(in srgb, var(--sn-brand-green) 8%, transparent)");
    expect(css).toContain("color-mix(in srgb, var(--sn-brand-green) 20%, transparent)");
  });

  it("the signup right-panel title is Montserrat 600 at 30/38, from the display token", () => {
    const css = strip(read("pages/signup/SignupSplitScreen.css"));
    expect(css).toMatch(/\.signup-split__right-copy h2 \{[^}]*font: 600 30px\/38px var\(--sn-font-display\)/);
  });

  it("the decorative rings are centred on the bottom-right corner and capped in size, so they cannot reach the copy", () => {
    const css = strip(read("pages/signup/SignupSplitScreen.css"));
    const rule = /\.signup-split__rings \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(rule).toContain("width: min(70%, 480px)");
    expect(rule).toMatch(/right: 0;/);
    expect(rule).toMatch(/bottom: 0;/);
    expect(rule).toContain("transform: translate(50%, 50%)");
    expect(rule).not.toMatch(/left:|top:/);
  });

  it("the guardian approval checkbox is the shared 24px checkbox, still a real input with the same id and label", () => {
    const shared = strip(read("styles/authForm.css"));
    expect(shared).toMatch(/\.auth-check input \{[^}]*appearance: none[^}]*width: 24px[^}]*height: 24px[^}]*border: 1px solid var\(--auth-border\)[^}]*border-radius: var\(--sn-radius-sm\)/);
    expect(shared).toMatch(/\.auth-check input:checked \{[^}]*background-color: var\(--sn-brand-green\)/);
    expect(shared).toContain(".auth-check input:focus-visible");
    const page = read("pages/GuardianConsentConfirmPage.tsx");
    expect(page).toMatch(/<span className="auth-check">\s*<input\s+type="checkbox"\s+id="consent-confirm-checkbox"/);
    expect(page).toContain('htmlFor="consent-confirm-checkbox"');
    // The page sheet sets only the box's place in the row, never its size (that is the shared sheet's job).
    expect(strip(read("pages/guardian-consent/GuardianConsent.css"))).not.toMatch(/\.consent-checkbox-row input/);
    expect(strip(read("pages/guardian-consent/GuardianConsent.css"))).toMatch(/\.consent-checkbox-row label \{[^}]*min-height: 44px/);
  });

  it("no guardian page other than the approval page draws a native checkbox", () => {
    for (const file of walkFiles("pages/guardian-consent").filter((f) => /\.tsx$/.test(f) && !/\.test\.tsx$/.test(f))) {
      expect(read(file), file).not.toContain('type="checkbox"');
    }
  });

  it("the club picker search input ends a long placeholder with an ellipsis and gives the text more room at 360px and below", () => {
    const css = strip(read("pages/signup/ClubPickerStep.css"));
    expect(css).toMatch(/\.club-picker__search \{[^}]*text-overflow: ellipsis/);
    expect(css).toMatch(/\.club-picker__search::placeholder \{[^}]*text-overflow: ellipsis/);
    expect(css).toMatch(/@media \(max-width: 360px\) \{\s*\.club-picker__search-bar \{[^}]*gap: 8px;[^}]*padding: 0 12px;/);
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
