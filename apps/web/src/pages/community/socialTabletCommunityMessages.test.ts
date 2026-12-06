import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postcss, { type AtRule, type Declaration, type Rule } from "postcss";
import { MOBILE_MAX_WIDTH } from "../../layout/useIsMobile";

// The tablet review of Community and Messages (Decision Log #772): 178 screenshots at 768, 820 and 1024 were
// each opened. The layout needed no change; the one defect found (a menu, a dialog and the chat window that lose
// their shadow, and so their edge, in forced colours) is fixed in the forced-colors block of two sheets. These
// tests keep what those screenshots showed from drifting:
// the breakpoint set (no new one), the column counts at each tablet width, the 640px Messages column, the
// composer row that only stacks at 600, the tray position, and the order the stylesheets load in. jsdom lays
// nothing out, so they read the CSS text, in the same way as communityPremium.test.ts and messagesPremium.test.ts.
const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (file: string) => readFileSync(path.join(SRC, file), "utf8");

const COMMUNITY = "pages/community/CommunityPage.css";
const MESSAGES = "pages/messages/MessagesPage.css";
const TRAY = "pages/community/messages/CommunityMessages.css";
const ACTIONS = "pages/messages/actions/messageActions.css";

// Every sheet the review covered (Community, the Post page, Messages and the chat tray).
const SHEETS = [
  COMMUNITY,
  "pages/PostPage.css",
  "pages/community/MediaUpload.css",
  "pages/community/SensitiveMedia.css",
  "pages/community/ReportAction.css",
  "pages/community/FinalWeekCarousel.css",
  "pages/community/PinnedEntry.css",
  MESSAGES,
  ACTIONS,
  TRAY,
];

// Width queries only. `prefers-*`, `hover` and `forced-colors` are not breakpoints.
function widthQueries(file: string): string[] {
  const found: string[] = [];
  postcss.parse(read(file)).walkAtRules("media", (rule: AtRule) => {
    if (/\b(max|min)-width\b/.test(rule.params)) found.push(rule.params.trim());
  });
  return found;
}

function rulesAt(file: string, media: string | null, selector: string): Rule[] {
  const found: Rule[] = [];
  postcss.parse(read(file)).walkRules((rule: Rule) => {
    if (!rule.selectors.includes(selector)) return;
    const parent = rule.parent;
    const inMedia = parent?.type === "atrule" && (parent as AtRule).name === "media" ? (parent as AtRule).params.trim() : null;
    if (inMedia === media) found.push(rule);
  });
  return found;
}

const decl = (rules: Rule[], prop: string): string | undefined => {
  let value: string | undefined;
  for (const rule of rules) {
    rule.walkDecls(prop, (d: Declaration) => {
      value = d.value;
    });
  }
  return value;
};

describe("breakpoints", () => {
  it("uses only the values main already had: 560, 600, 820 and 1080, all max-width", () => {
    const all = SHEETS.flatMap((file) => widthQueries(file));
    expect(all.length).toBeGreaterThan(0);
    for (const query of all) {
      expect(query, `unexpected breakpoint ${query}`).toMatch(/^\(max-width: (560|600|820|1080)px\)$/);
    }
    expect(new Set(all)).toEqual(
      new Set(["(max-width: 560px)", "(max-width: 600px)", "(max-width: 820px)", "(max-width: 1080px)"]),
    );
  });

  it("keeps each sheet on the values it had", () => {
    const set = (file: string) => [...new Set(widthQueries(file))].sort();
    expect(set(COMMUNITY)).toEqual(["(max-width: 1080px)", "(max-width: 560px)", "(max-width: 820px)"]);
    expect(set("pages/community/FinalWeekCarousel.css")).toEqual(["(max-width: 820px)"]);
    expect(set("pages/community/SensitiveMedia.css")).toEqual(["(max-width: 820px)"]);
    expect(set("pages/community/MediaUpload.css")).toEqual(["(max-width: 600px)"]);
    expect(set(MESSAGES)).toEqual(["(max-width: 600px)"]);
    expect(set(ACTIONS)).toEqual(["(max-width: 600px)"]);
    expect(set(TRAY)).toEqual([]);
  });

  it("matches the 820 point where the tray and the rails stop rendering", () => {
    // useIsMobile is the JS twin of the CSS query that hides the right rail; if one moves the other must.
    expect(MOBILE_MAX_WIDTH).toBe(820);
    expect(widthQueries(COMMUNITY)).toContain(`(max-width: ${MOBILE_MAX_WIDTH}px)`);
  });
});

describe("Community columns at the tablet widths", () => {
  it("has three columns above 1080, two (feed + 320px rail) from 821 to 1080, one at 820 and below", () => {
    expect(decl(rulesAt(COMMUNITY, null, ".community"), "grid-template-columns")).toBe(
      "minmax(0, 260px) minmax(0, 1fr) minmax(0, 320px)",
    );
    expect(decl(rulesAt(COMMUNITY, "(max-width: 1080px)", ".community"), "grid-template-columns")).toBe(
      "minmax(0, 1fr) minmax(0, 320px)",
    );
    expect(decl(rulesAt(COMMUNITY, "(max-width: 1080px)", ".community__left"), "display")).toBe("none");
    expect(decl(rulesAt(COMMUNITY, "(max-width: 820px)", ".community"), "grid-template-columns")).toBe("1fr");
    expect(decl(rulesAt(COMMUNITY, "(max-width: 820px)", ".community__right"), "display")).toBe("none");
  });

  it("lets the centre column shrink, so a long unbroken word cannot widen the page", () => {
    expect(decl(rulesAt(COMMUNITY, null, ".community__center"), "min-width")).toBe("0");
  });
});

describe("Messages at the tablet widths", () => {
  it("centres the inbox and the conversation in a 640px column", () => {
    const rules = rulesAt(MESSAGES, null, ".messages-page");
    expect(decl(rules, "max-width")).toBe("640px");
    expect(decl(rules, "margin")).toBe("0 auto");
    expect(rulesAt(MESSAGES, null, ".conversation-page")).toHaveLength(1);
  });

  it("wraps bubbles at 75% and breaks a long unbroken string instead of overflowing", () => {
    const bubble = rulesAt(MESSAGES, null, ".conversation-bubble");
    expect(decl(bubble, "max-width")).toBe("75%");
    expect(read(MESSAGES)).toMatch(/overflow-wrap: anywhere/);
  });

  it("keeps the composer on one row at tablet widths and stacks it only at 600 and below", () => {
    expect(decl(rulesAt(MESSAGES, null, ".conversation-composer"), "display")).toBe("flex");
    expect(decl(rulesAt(MESSAGES, null, ".conversation-composer"), "flex-direction")).toBeUndefined();
    expect(decl(rulesAt(MESSAGES, "(max-width: 600px)", ".conversation-composer"), "flex-direction")).toBe("column");
  });

  it("sets the composer field and the Send button to the 48px control height", () => {
    expect(decl(rulesAt(MESSAGES, null, ".conversation-composer__input"), "height")).toBe("var(--social-control-height)");
    expect(decl(rulesAt(MESSAGES, null, ".conversation-composer__submit"), "height")).toBe("var(--social-control-height)");
  });
});

describe("chat tray at the tablet widths", () => {
  it("floats at the bottom, in the gutter left of the 320px rail, 388px wide and never wider than the viewport", () => {
    const tray = rulesAt(TRAY, null, ".chat-tray");
    expect(decl(tray, "position")).toBe("fixed");
    expect(decl(tray, "bottom")).toBe("0");
    expect(decl(tray, "right")).toBe("calc(max(32px, (100vw - 1180px) / 2) + 336px)");
    expect(decl(tray, "width")).toBe("388px");
    expect(decl(tray, "max-width")).toBe("calc(100vw - 32px)");
  });

  it("caps a chat window to the viewport height", () => {
    expect(decl(rulesAt(TRAY, null, ".chat-window"), "height")).toBe("min(538px, calc(100vh - 140px))");
  });
});

describe("forced colours", () => {
  // These surfaces float over the page and are told from it by a shadow, which forced colours remove, so each
  // gets a real 1px CanvasText edge, and only inside the forced-colors media query (nothing else changes).
  const EDGES: Array<[string, string[]]> = [
    [ACTIONS, [".msg-menu", ".msg-modal"]],
    [TRAY, [".chat-window"]],
  ];

  it.each(EDGES)("%s draws a 1px CanvasText edge on its floating surfaces", (file, selectors) => {
    for (const selector of selectors) {
      const forced = rulesAt(file, "(forced-colors: active)", selector);
      expect(forced.length, `${file}: no forced-colors rule for ${selector}`).toBeGreaterThan(0);
      expect(decl(forced, "border"), `${file} ${selector}`).toBe("1px solid CanvasText");
      // Never at the top level: in normal colours the surface keeps its shadow and no border.
      for (const rule of rulesAt(file, null, selector)) {
        let border: string | undefined;
        rule.walkDecls("border", (d: Declaration) => {
          border = d.value;
        });
        expect(border, `${file}: ${selector} has a border outside forced colours`).toBeUndefined();
      }
    }
  });

  it("keeps the chat window's height when the edge is added", () => {
    expect(decl(rulesAt(TRAY, "(forced-colors: active)", ".chat-window"), "box-sizing")).toBe("border-box");
  });
});

describe("load order", () => {
  // The shared --social-* values come from socialControls.css, which every component that imports a sheet in
  // this area imports first; it is never @imported from a sheet.
  const COMPONENTS: Array<[string, string]> = [
    ["pages/MessagesPage.tsx", "MessagesPage.css"],
    ["pages/messages/ConversationPage.tsx", "MessagesPage.css"],
    ["pages/messages/NewConversationPage.tsx", "MessagesPage.css"],
    ["pages/community/messages/CommunityMessages.tsx", "CommunityMessages.css"],
  ];

  it.each(COMPONENTS)("%s imports socialControls.css before %s", (file, sheet) => {
    const text = read(file);
    const first = text.indexOf("socialControls.css");
    const page = text.indexOf(sheet);
    expect(first, `${file} does not import socialControls.css`).toBeGreaterThan(-1);
    expect(page, `${file} does not import ${sheet}`).toBeGreaterThan(-1);
    expect(first, `${file} loads ${sheet} before socialControls.css`).toBeLessThan(page);
  });

  it.each(SHEETS)("%s does not @import another sheet", (file) => {
    let imports = 0;
    postcss.parse(read(file)).walkAtRules("import", () => {
      imports += 1;
    });
    expect(imports).toBe(0);
  });
});
