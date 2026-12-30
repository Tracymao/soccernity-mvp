// Fixture rows on a phone: a team name wraps instead of being cut to "v…", and Accept and Decline take their own
// line under it. jsdom lays nothing out, so this reads the stylesheet text.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postcss, { type Container } from "postcss";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const css = postcss.parse(readFileSync(path.join(HERE, "GrassrootsPage.css"), "utf8"));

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

describe("team page fixture rows", () => {
  it("never cuts a team name short", () => {
    const name = declarations(".grassroots-fixture__name");
    expect(name).toMatchObject({ "overflow-wrap": "break-word" });
    expect(name["white-space"]).toBeUndefined();
    expect(name["text-overflow"]).toBeUndefined();
    expect(name.overflow).toBeUndefined();
  });

  it("puts Accept and Decline on their own full-width line on a phone, at 44px", () => {
    expect(declarations(".grassroots-fixture__actions", PHONE)).toMatchObject({ flex: "1 1 100%" });
    expect(declarations(".grassroots-fixture__actions > .grassroots-btn", PHONE)).toMatchObject({ flex: "1" });
    expect(declarations(".grassroots-btn--inline", PHONE)).toMatchObject({ "min-height": "44px" });
  });
});
