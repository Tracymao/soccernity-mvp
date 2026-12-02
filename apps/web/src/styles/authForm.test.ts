import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Auth round A (Decision Log #667): the form values are defined once, in authForm.css.
// jsdom does not lay anything out, so these read the stylesheet text.
const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file: string) => readFileSync(path.join(SRC, file), "utf8");
const strip = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

const shared = strip(read("styles/authForm.css"));
const systems = [
  "pages/LoginPage.css",
  "components/auth/Auth.css",
  "pages/signup/SignupSplitScreen.css",
  "pages/profile/CreateProfilePage.css",
  "pages/profile/UsernameReviewCard.css",
];

describe("auth form shared values", () => {
  it("defines the spec values", () => {
    expect(shared).toContain("--auth-input-height: 48px");
    expect(shared).toContain("--auth-button-height: 48px");
    expect(shared).toContain("--auth-panel-width: 440px");
    expect(shared).toContain("--auth-motion: 150ms");
    expect(shared).toContain("prefers-reduced-motion: reduce");
  });

  it.each(systems)("%s has no hex colour, rgba shadow or old 65px field", (file) => {
    expect(strip(read(file))).not.toMatch(/#[0-9a-f]{3,8}\b|rgba\(|65px/i);
  });

  it("the shared sheet has no hex colour or rgba", () => {
    expect(shared).not.toMatch(/#[0-9a-f]{3,8}\b|rgba\(/i);
  });
});
