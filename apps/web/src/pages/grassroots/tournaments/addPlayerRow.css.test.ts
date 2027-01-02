// Add players on a narrow screen: the phone number form sits full width under the player, its label stays in the
// flow and may wrap, and the field and Add share the line below it. jsdom lays nothing out, so this reads the stylesheet text.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postcss, { type Container } from "postcss";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const css = postcss.parse(readFileSync(path.join(HERE, "tournaments.css"), "utf8"));

function declarations(selector: string, media?: string): Record<string, string> {
  const found: Record<string, string> = {};
  css.walkRules((rule) => {
    const parent = rule.parent as Container & { name?: string; params?: string };
    const inside = parent.type === "atrule" && parent.name === "media" ? parent.params : undefined;
    if (rule.selector !== selector || inside !== media) return;
    rule.walkDecls((decl) => {
      found[decl.prop] = decl.value;
    });
  });
  return found;
}

const NARROW = "(max-width: 700px)";

describe("add players row on a narrow screen (up to 700px)", () => {
  it("puts the form on its own full-width line under the player", () => {
    expect(declarations(".tp-add-row > .tp-add-form", NARROW)).toMatchObject({ flex: "1 1 100%" });
  });

  it("holds the row to no fixed height and leaves the Added chip its own", () => {
    expect(declarations(".tp-add-row", NARROW)).toMatchObject({ "min-height": "0", "align-items": "stretch" });
    expect(declarations(".tp-add-row > .tp-chip", NARROW)).toMatchObject({ "align-self": "flex-start" });
  });

  it("keeps the label in the flow", () => {
    expect(declarations(".tp-add-form .roster-field", NARROW)).toMatchObject({ "min-width": "0" });
    expect(declarations(".tp-add-form .roster-field__label", NARROW)).toMatchObject({
      display: "block",
      position: "static",
      "min-width": "0",
      margin: "0",
    });
  });

  it("lets the label wrap, and keeps the field and Add on one 44px line", () => {
    expect(declarations(".tp-add-form .roster-field__label", NARROW)).toMatchObject({
      "line-height": "normal",
      "overflow-wrap": "anywhere",
    });
    expect(declarations(".tp-add-form__line")).toMatchObject({ display: "flex" });
    expect(declarations(".tp-add-form__line")["flex-wrap"]).toBeUndefined();
    expect(declarations(".tp-add-form__input")).toMatchObject({ "min-width": "0", "min-height": "44px" });
    expect(declarations(".tp-add-form .roster-button")).toMatchObject({ "min-height": "44px" });
    expect(declarations(".tp-add-form .roster-button", NARROW)).toMatchObject({ flex: "none" });
  });
});

describe("messages that name a player", () => {
  it("break a long username instead of running off the screen", () => {
    expect(declarations(".tn-note")).toMatchObject({ "overflow-wrap": "anywhere" });
    expect(declarations(".tn-error")).toMatchObject({ "overflow-wrap": "anywhere" });
  });
});
