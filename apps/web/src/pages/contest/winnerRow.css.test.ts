// A winner row on a phone: the name shares one line with its label ("1st · Monthly winner"), and a username has
// no spaces to break at. jsdom lays nothing out, so this reads the stylesheet text.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postcss from "postcss";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const css = postcss.parse(readFileSync(path.join(HERE, "ContestPage.css"), "utf8"));

function declarations(selector: string): Record<string, string> {
  const found: Record<string, string> = {};
  css.walkRules((rule) => {
    if (rule.selector !== selector) return;
    rule.walkDecls((decl) => {
      found[decl.prop] = decl.value;
    });
  });
  return found;
}

describe("contest winner row", () => {
  it("lets a long name shrink and break, so it cannot run into the label", () => {
    expect(declarations(".contest-winner__name")).toMatchObject({
      flex: "1",
      "min-width": "0",
      "overflow-wrap": "anywhere",
    });
  });
});
