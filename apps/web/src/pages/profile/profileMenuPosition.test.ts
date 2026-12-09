// A-14B (Decision Log #847): the "More options" menu on another person's profile must stay inside the screen
// at phone widths. Stylesheet-level checks only (jsdom does no layout); the real measurement is in
// docs/web-profile-menu-position-report.md.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const css = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "OtherProfilePage.css"), "utf8");

function block(source: string, selector: string, from = 0): string {
  const start = source.indexOf(`${selector} {`, from);
  expect(start, `${selector} rule`).toBeGreaterThanOrEqual(0);
  return source.slice(start, source.indexOf("}", start));
}

describe("other-profile menu position", () => {
  const mediaStart = css.indexOf("@media (max-width: 820px)");
  const media = css.slice(mediaStart, css.indexOf("\n}\n", css.indexOf(".other-profile__menu {", mediaStart)) + 3);

  it("has a phone-width block matching the profile header breakpoint", () => {
    expect(mediaStart).toBeGreaterThanOrEqual(0);
  });

  it("caps the menu width to the viewport below the breakpoint", () => {
    expect(block(media, ".other-profile__menu")).toMatch(/max-width:\s*calc\(100vw - \d+px\)/);
  });

  it("is not anchored by right: 0 alone below the breakpoint", () => {
    const menu = block(media, ".other-profile__menu");
    expect(menu).toMatch(/left:\s*0/);
    expect(menu).toMatch(/right:\s*auto/);
  });

  it("anchors to the actions row, not the button wrapper", () => {
    expect(block(media, ".other-profile__actions")).toMatch(/position:\s*relative/);
    expect(block(media, ".other-profile__menu-wrap")).toMatch(/position:\s*static/);
  });

  it("keeps the base rule (desktop) and the elevation, radius and item padding", () => {
    const base = block(css, ".other-profile__menu");
    expect(base).toMatch(/right:\s*0/);
    expect(base).toContain("var(--sn-elevation-2)");
    expect(base).toContain("var(--sn-radius-md)");
    expect(block(css, ".other-profile__menu button")).toContain("padding: 10px 16px");
  });

  it("keeps a focus-visible rule and no font under 12px", () => {
    expect(css).toContain(".other-profile__menu button:focus-visible");
    for (const m of css.matchAll(/font:[^;]*?(\d+)px/g)) expect(Number(m[1])).toBeGreaterThanOrEqual(12);
  });
});
