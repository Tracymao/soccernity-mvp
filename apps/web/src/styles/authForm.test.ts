import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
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
];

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
