// Add players on a phone: the guardian phone form sits full width under the player, its label may wrap, and the
// field and Add share the line below it. jsdom lays nothing out, so this reads the stylesheet text.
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

const PHONE = "(max-width: 560px)";

describe("add players row on a phone (360px and 390px)", () => {
  it("puts the form on its own full-width line under the player", () => {
    expect(declarations(".tp-add-row > .tp-add-form", PHONE)).toMatchObject({ flex: "1 1 100%" });
  });

  it("lets the label wrap, and keeps the field and Add on one 44px line", () => {
    expect(declarations(".tp-add-form .roster-field__label", PHONE)).toMatchObject({
      "line-height": "normal",
      "overflow-wrap": "anywhere",
    });
    expect(declarations(".tp-add-form__line")).toMatchObject({ display: "flex" });
    expect(declarations(".tp-add-form__line")["flex-wrap"]).toBeUndefined();
    expect(declarations(".tp-add-form__input")).toMatchObject({ "min-width": "0", "min-height": "44px" });
    expect(declarations(".tp-add-form .roster-button")).toMatchObject({ "min-height": "44px" });
    expect(declarations(".tp-add-form .roster-button", PHONE)).toMatchObject({ flex: "none" });
  });
});

describe("messages that name a player", () => {
  it("break a long username instead of running off the screen", () => {
    expect(declarations(".tn-note")).toMatchObject({ "overflow-wrap": "anywhere" });
    expect(declarations(".tn-error")).toMatchObject({ "overflow-wrap": "anywhere" });
  });
});
