// The solid "Confirm deactivation" and "Confirm account deletion request" buttons carry both the save class and the
// --danger class. A --danger rule that reaches them sets navy text on their navy fill, so the label disappears.
// jsdom does not run the cascade, so this reads the stylesheet, the way the other *.styles.test.ts files do.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(HERE, "EditProfileModal.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

describe("Edit profile confirm buttons", () => {
  it("are not reached by any --danger rule, so their label keeps the on-navy colour", () => {
    const selectors = [...css.matchAll(/([^{}]*)\{[^{}]*\}/g)]
      .flatMap((m) => m[1].split(","))
      .map((selector) => selector.trim())
      .filter((selector) => selector.includes(".manage-account__button--danger"));

    expect(selectors.length).toBeGreaterThan(0);
    // Each must also require the outlined row button's own class, which the confirm buttons do not have.
    for (const selector of selectors) expect(selector).toMatch(/\.manage-account__button(?![-\w])/);
  });
});
