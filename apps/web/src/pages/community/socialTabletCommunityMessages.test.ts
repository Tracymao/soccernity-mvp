import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postcss, { type AtRule, type Declaration, type Rule } from "postcss";
import { MOBILE_MAX_WIDTH } from "../../layout/useIsMobile";

// The tablet review of Community and Messages (Decision Log #778): 178 screenshots at 768, 820 and 1024 were
// each opened. The one defect found (a menu, a dialog and the chat window that lose their shadow, and so their
// edge, in forced colours) is fixed in the forced-colors block of two sheets. Decision Log #886 then changed the
// Community layout (reverses #378): left 270 / centre / right 270 (Fixtures, Suggested), gap 14, max-width 1364,
// and Messages floating and collapsed by default instead of docked as the right rail; the breakpoints became
// 1279, 1079 and 820. These tests keep that from drifting:
// the breakpoint set (no new one), the column counts at each width, the 640px Messages column, the
// composer row that only stacks at 600, the floating window, the bar, the tray position, and the order the
// stylesheets load in. jsdom lays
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
  it("uses only 560, 600, 820, 1079 and 1279 (#886 moved 1080 to 1079 and added 1279), all max-width", () => {
    const all = SHEETS.flatMap((file) => widthQueries(file));
    expect(all.length).toBeGreaterThan(0);
    for (const query of all) {
      expect(query, `unexpected breakpoint ${query}`).toMatch(/^\(max-width: (560|600|820|1079|1279)px\)$/);
    }
    expect(new Set(all)).toEqual(
      new Set([
        "(max-width: 560px)",
        "(max-width: 600px)",
        "(max-width: 820px)",
        "(max-width: 1079px)",
        "(max-width: 1279px)",
      ]),
    );
  });

  it("keeps each sheet on the values it had", () => {
    const set = (file: string) => [...new Set(widthQueries(file))].sort();
    expect(set(COMMUNITY)).toEqual([
      "(max-width: 1079px)",
      "(max-width: 1279px)",
      "(max-width: 560px)",
      "(max-width: 820px)",
    ]);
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

describe("Community columns (Decision Log #886)", () => {
  it("has three columns 270 / fluid / 270 from 1280, centre + right 270 from 1080 to 1279, centre only from 821 to 1079, one at 820 and below", () => {
    const grid = rulesAt(COMMUNITY, null, ".community");
    expect(decl(grid, "grid-template-columns")).toBe("minmax(0, 270px) minmax(0, 1fr) minmax(0, 270px)");
    expect(decl(grid, "gap")).toBe("14px");
    expect(decl(grid, "max-width")).toBe("1364px");
    expect(decl(grid, "margin")).toBe("0 auto");
    expect(decl(rulesAt(COMMUNITY, "(max-width: 1279px)", ".community"), "grid-template-columns")).toBe(
      "minmax(0, 1fr) minmax(0, 270px)",
    );
    expect(decl(rulesAt(COMMUNITY, "(max-width: 1279px)", ".community__left"), "display")).toBe("none");
    expect(decl(rulesAt(COMMUNITY, "(max-width: 1079px)", ".community"), "grid-template-columns")).toBe("minmax(0, 1fr)");
    expect(decl(rulesAt(COMMUNITY, "(max-width: 1079px)", ".community__right"), "display")).toBe("none");
    expect(decl(rulesAt(COMMUNITY, "(max-width: 820px)", ".community"), "grid-template-columns")).toBe("1fr");
    expect(decl(rulesAt(COMMUNITY, "(max-width: 820px)", ".community__right"), "display")).toBe("none");
  });

  it("stacks the right rail Fixtures then Suggested, 12px apart", () => {
    const right = rulesAt(COMMUNITY, null, ".community__right");
    expect(decl(right, "display")).toBe("flex");
    expect(decl(right, "flex-direction")).toBe("column");
    expect(decl(right, "gap")).toBe("12px");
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

describe("floating Messages window, bar and chat tray (Decision Log #886)", () => {
  it("floats the window: fixed, 270 wide, right 38 (both from the shared properties), top 96, height min(1059px, viewport - 96 - 16)", () => {
    const win = rulesAt(TRAY, null, ".msg-window");
    expect(decl(win, "position")).toBe("fixed");
    expect(decl(win, "width")).toBe("var(--msg-window-width)");
    expect(decl(win, "right")).toBe("var(--msg-window-right)");
    expect(decl(win, "top")).toBe("96px");
    expect(decl(win, "height")).toBe("min(1059px, calc(100vh - 96px - 16px))");
    // The panel inside fills it and the list scrolls; it no longer sticks in a grid column.
    expect(decl(rulesAt(TRAY, null, ".msg-panel"), "position")).toBeUndefined();
    expect(decl(rulesAt(TRAY, null, ".msg-panel__list"), "overflow-y")).toBe("auto");
  });

  it("draws the collapsed bar 270 x 56, right 38 (shared properties), flush with the bottom, on the minimised chat bar's surface", () => {
    const bar = rulesAt(TRAY, null, ".msg-bar");
    expect(decl(bar, "position")).toBe("fixed");
    expect(decl(bar, "width")).toBe("var(--msg-window-width)");
    expect(decl(bar, "height")).toBe("56px");
    expect(decl(bar, "right")).toBe("var(--msg-window-right)");
    expect(decl(bar, "bottom")).toBe("0");
    expect(decl(bar, "background")).toBe(decl(rulesAt(TRAY, null, ".chat-window"), "background"));
    expect(decl(bar, "border-radius")).toBe(decl(rulesAt(TRAY, null, ".chat-window--minimised"), "border-radius"));
    expect(decl(bar, "box-shadow")).toBe(decl(rulesAt(TRAY, null, ".chat-window"), "box-shadow"));
  });

  it("floats the tray at the bottom, left of the window (right + width + 20), 388px wide and never wider than the viewport", () => {
    const tray = rulesAt(TRAY, null, ".chat-tray");
    expect(decl(tray, "position")).toBe("fixed");
    expect(decl(tray, "bottom")).toBe("0");
    expect(decl(tray, "right")).toBe("calc(var(--msg-window-right) + var(--msg-window-width) + 20px)");
    expect(decl(tray, "width")).toBe("388px");
    expect(decl(tray, "max-width")).toBe("calc(100vw - 32px)");
  });

  it("defines the window width (270) and right offset (38) once, on :root, and nothing else hard-codes them", () => {
    const root = rulesAt(TRAY, null, ":root");
    expect(decl(root, "--msg-window-width")).toBe("270px");
    expect(decl(root, "--msg-window-right")).toBe("38px");
    // The window, the bar and the chat tray are the only users; a literal 360px or 40px width would drift from them.
    const text = read(TRAY);
    expect(text).not.toMatch(/width:\s*360px/);
    expect(text).not.toMatch(/right:\s*40px/);
    expect(text.match(/var\(--msg-window-width\)/g)!.length).toBeGreaterThanOrEqual(3);
    expect(text.match(/var\(--msg-window-right\)/g)!.length).toBeGreaterThanOrEqual(3);
  });

  it("lays the 246px content out on single lines: rows truncate, chips scroll sideways, search is full width", () => {
    expect(decl(rulesAt(TRAY, null, ".msg-row__preview"), "white-space")).toBe("nowrap");
    expect(decl(rulesAt(TRAY, null, ".msg-row__preview"), "text-overflow")).toBe("ellipsis");
    expect(decl(rulesAt(TRAY, null, ".msg-row__name"), "white-space")).toBe("nowrap");
    expect(decl(rulesAt(TRAY, null, ".msg-panel__chips"), "overflow-x")).toBe("auto");
    expect(decl(rulesAt(TRAY, null, ".msg-panel__chips"), "flex-wrap")).toBe("nowrap");
    expect(decl(rulesAt(TRAY, null, ".msg-panel__search"), "width")).toBe("100%");
  });

  it("stops the window's rise and the bar's hover fade under reduced motion", () => {
    const text = read(TRAY);
    const reduced = text.slice(text.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(reduced).toContain(".msg-window");
    expect(reduced).toContain(".msg-bar");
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
    [TRAY, [".chat-window", ".msg-bar"]],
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
