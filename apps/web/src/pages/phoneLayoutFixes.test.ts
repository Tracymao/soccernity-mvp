// Layout rules that only show in a real browser (jsdom lays nothing out), so this reads the stylesheet text:
// the video's lower edge stays clickable, two phone tap targets are 44px, and the phone homepage does not
// scroll sideways. The Playwright specs measure the real thing.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postcss, { type AtRule, type Root } from "postcss";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const sheet = (rel: string): Root => postcss.parse(readFileSync(path.join(HERE, rel), "utf8"));

/** The declarations of `selector`, outside any @media (media = null) or inside the @media with that params text. */
function declarations(root: Root, selector: string, media: string | null = null): Record<string, string> {
  const found: Record<string, string> = {};
  root.walkRules((rule) => {
    const parent = rule.parent as AtRule | Root;
    const ruleMedia = parent.type === "atrule" ? (parent as AtRule).params : null;
    if (ruleMedia !== media || !rule.selectors.includes(selector)) return;
    rule.walkDecls((decl) => {
      found[decl.prop] = decl.value;
    });
  });
  return found;
}

describe("video: the report row under a player", () => {
  it("its hit area does not reach above the 4px margin over it, and stays 44px", () => {
    const css = sheet("community/MediaUpload.css");
    expect(declarations(css, ".media-report")["margin-top"]).toBe("4px");
    expect(declarations(css, ".media-report__trigger")["min-height"]).toBe("32px");
    // 4px up (the margin, no further) + 32px + 8px down = 44px.
    expect(declarations(css, ".media-report__trigger::before").inset).toBe("-4px 0 -8px");
  });
});

describe("phone tap targets", () => {
  it("the Vote button is 44px on a phone and unchanged (40px) on desktop", () => {
    const css = sheet("contest/VoteToggle.css");
    expect(declarations(css, ".vote-toggle__button").height).toBe("40px");
    expect(declarations(css, ".vote-toggle__button", "(max-width: 820px)").height).toBe("44px");
  });

  it('"See the month" on Past contests has a 44px hit area', () => {
    const css = sheet("contest/PastContests.css");
    expect(declarations(css, ".past-contests .contest-footnote a::after").height).toBe("44px");
  });
});

describe("homepage on a phone", () => {
  const css = sheet("HomePage.css");
  const phone = "(max-width: 900px)";

  it("the story column cannot grow to fit a long word, and long words break", () => {
    expect(declarations(css, ".home-editorial", phone)["grid-template-columns"]).toBe("minmax(0, 1fr)");
    expect(declarations(css, ".home-featured__body")["overflow-wrap"]).toBe("anywhere");
    expect(declarations(css, ".home-story__text")["overflow-wrap"]).toBe("anywhere");
    expect(declarations(css, ".home-story__text")["min-width"]).toBe("0");
  });

  it('the live card cannot grow past the screen; its tabs scroll in their row with "More" kept visible', () => {
    expect(declarations(css, ".home-hero-card.home-hero__card", phone)["min-width"]).toBe("0");
    expect(declarations(css, ".home-hero-tabs")["overflow-x"]).toBe("auto");
    expect(declarations(css, ".home-hero-tab--more", phone)).toMatchObject({ position: "sticky", right: "0" });
  });
});
