// A name in the Followers and Following lists reads as a link without hovering. jsdom lays nothing out, so this reads the
// stylesheet, the way the other *.styles.test.ts files do.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(HERE, "ProfilePage.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

// Every rule block whose selector names the link, hover and focus rules included.
const rules = [...css.matchAll(/([^{}]*\.profile-follow-list__link[^{}]*)\{([^{}]*)\}/g)].map((m) => ({
  selector: m[1].trim(),
  body: m[2],
}));
const atRest = rules.find((rule) => rule.selector === ".profile-follow-list__link")?.body ?? "";

describe("Followers and Following list links", () => {
  it("are underlined at rest, and nothing takes the underline away", () => {
    expect(atRest).toMatch(/text-decoration:\s*underline;/);
    for (const rule of rules) expect(rule.body).not.toMatch(/text-decoration(-line)?:\s*none/);
  });

  it("are at least 44px to tap", () => {
    expect(atRest).toMatch(/min-height:\s*44px;/);
    expect(atRest).toMatch(/min-width:\s*44px;/);
  });

  it("add no colour of their own: the text colour and the navy focus ring token", () => {
    expect(atRest).toMatch(/color:\s*inherit;/);
    for (const rule of rules) expect(rule.body).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
  });
});
