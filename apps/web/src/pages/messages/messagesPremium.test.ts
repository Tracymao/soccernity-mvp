import { describe, expect, it } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postcss, { type AtRule, type Declaration, type Rule } from "postcss";
import { colors } from "@soccernity/shared";
import type { ThreadMessage } from "../../api/messaging";
import { useMessageMotion } from "./actions/useMessageMotion";

// Messages and the Community chat tray, premium pass (Decision Log #711, register Section 284).
// jsdom lays nothing out, so this reads the stylesheet text: tokens only, the radius scale, the type
// scale, the control sizes, reduced motion for every transition and animation, focus rings, the load
// order of the shared sheet, and the contrast of the real token values (computed, not eyeballed).
const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (file: string) => readFileSync(path.join(SRC, file), "utf8");

const SHEETS = [
  "pages/messages/MessagesPage.css",
  "pages/messages/actions/messageActions.css",
  "pages/community/messages/CommunityMessages.css",
] as const;
type Sheet = (typeof SHEETS)[number];

/** Components and the page sheet each one imports: socialControls.css must come first. */
const IMPORTS: [component: string, pageSheet: string][] = [
  ["pages/MessagesPage.tsx", "./messages/MessagesPage.css"],
  ["pages/messages/NewConversationPage.tsx", "./MessagesPage.css"],
  ["pages/messages/ConversationPage.tsx", "./MessagesPage.css"],
  ["pages/messages/actions/ActionUi.tsx", "./messageActions.css"],
  ["pages/community/messages/CommunityMessages.tsx", "./CommunityMessages.css"],
];

const SOCIAL_CONTROLS = `/* Shared control values for the social pages (Bants, Messages, Community, Posts, Groups).
 * They mirror the values authForm.css sets for the auth pages (same 48 control, same navy-60% border mix),
 * so the signed-in pages feel like the sign-in pages. Colours come from tokens only. */
:root {
  --social-control-height: 48px;
  --social-control-compact: 40px;
  --social-hit: 44px;
  --social-border: color-mix(in srgb, var(--sn-brand-navy) 60%, white);
  --social-border-hover: color-mix(in srgb, var(--sn-brand-navy) 80%, white);
  --social-fast: 150ms;
  --social-enter: 240ms;
  --social-stagger: 40ms;
}
@media (prefers-reduced-motion: reduce) {
  :root {
    --social-fast: 0ms;
    --social-enter: 0ms;
    --social-stagger: 0ms;
  }
}
`;

const strip = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

/** The params of every @media a rule sits inside (innermost first). */
function mediaParamsOf(rule: Rule): string[] {
  type Walk = { type: string; name?: string; params?: string; parent?: unknown } | undefined;
  const out: string[] = [];
  for (let node = rule.parent as Walk; node; node = node.parent as Walk) {
    if (node.type === "atrule" && node.name === "media" && node.params !== undefined) out.push(node.params);
  }
  return out;
}

interface Flat {
  selectors: string[];
  decls: Declaration[];
  reduced: boolean;
  inMedia: boolean;
}

/** Every rule of a sheet, flattened, with whether it sits in a reduced-motion block. */
function flatten(file: string): Flat[] {
  const out: Flat[] = [];
  postcss.parse(read(file)).walkRules((rule: Rule) => {
    if (rule.parent?.type === "atrule" && (rule.parent as AtRule).name === "keyframes") return;
    // Walk every ancestor: a hover rule may sit in @media (hover: hover) inside a reduced-motion or width block.
    let reduced = false;
    let inMedia = false;
    for (const params of mediaParamsOf(rule)) {
      if (params.includes("prefers-reduced-motion")) reduced = true;
      else if (!/^\(hover:\s*hover\)$/.test(params)) inMedia = true;
    }
    const decls: Declaration[] = [];
    rule.each((node) => {
      if (node.type === "decl") decls.push(node);
    });
    out.push({
      selectors: rule.selectors.map((s) => s.replace(/\s+/g, " ").trim()),
      decls,
      reduced,
      inMedia,
    });
  });
  return out;
}

const decl = (flat: Flat[], selector: string, prop: string): string | undefined => {
  const found = flat.filter((r) => !r.reduced && r.selectors.includes(selector));
  for (const rule of found.reverse()) {
    const d = rule.decls.filter((x) => x.prop === prop).pop();
    if (d) return d.value.replace(/\s+/g, " ");
  }
  return undefined;
};

/** Splits a declaration value on whitespace outside parentheses. */
function tokens(value: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of value) {
    if (ch === "(") depth += 1;
    if (ch === ")") depth -= 1;
    if (/\s/.test(ch) && depth === 0) {
      if (cur) out.push(cur);
      cur = "";
    } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

const RADIUS_OK = new Set([
  "var(--sn-radius-sm)",
  "var(--sn-radius-md)",
  "var(--sn-radius-lg)",
  "var(--sn-radius-xl)",
  "var(--sn-radius-full)",
  "50%",
  "0",
  "inherit",
]);

const MOTION_PROPS = new Set(["transform", "opacity", "color", "background-color", "border-color"]);

// --- colour maths (same as authContrast.test.ts) ---------------------------------------------------
type Rgba = [number, number, number, number];
function parse(value: string): Rgba {
  const hex = /^#([0-9a-f]{6})$/i.exec(value);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const rgb = /^rgba?\(([^)]+)\)$/.exec(value);
  if (!rgb) throw new Error(`unreadable colour: ${value}`);
  const [r, g, b, a = 1] = rgb[1].split(",").map(Number);
  return [r, g, b, a];
}
const over = (top: Rgba, bottom: Rgba, alpha = top[3]): Rgba =>
  [0, 1, 2].map((i) => top[i] * alpha + bottom[i] * (1 - alpha)).concat(1) as Rgba;
function luminance([r, g, b]: Rgba): number {
  const [x, y, z] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * x + 0.7152 * y + 0.0722 * z;
}
function contrast(a: Rgba, b: Rgba): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (hi + 0.05) / (lo + 0.05);
}
const light = colors.light;
const white = parse(light.backgroundSurface);
const navy = parse(light.brandNavy);
const green = parse(light.brandGreen);
const tint = over(parse(light.greenTint12), white);
const secondary = parse(light.textSecondary);

describe("shared social controls sheet", () => {
  it("is the exact shared content, not changed or added to", () => {
    expect(read("styles/socialControls.css")).toBe(SOCIAL_CONTROLS);
  });

  it("is never @imported from a stylesheet (that inlines a late second copy)", () => {
    for (const file of SHEETS) expect(strip(read(file))).not.toMatch(/@import/);
  });
});

describe.each(IMPORTS)("%s", (component, pageSheet) => {
  it(`imports socialControls.css before ${pageSheet}`, () => {
    const source = read(component);
    const lines = source.split("\n");
    const shared = lines.findIndex((line) => /^import ".*styles\/socialControls\.css";$/.test(line));
    const page = lines.findIndex((line) => line === `import "${pageSheet}";`);
    expect(shared).toBeGreaterThanOrEqual(0);
    expect(page).toBeGreaterThanOrEqual(0);
    expect(shared).toBeLessThan(page);
  });
});

describe.each(SHEETS)("%s", (file) => {
  const css = read(file);
  const flat = flatten(file);

  it("parses and has balanced braces", () => {
    expect(() => postcss.parse(css)).not.toThrow();
    let depth = 0;
    for (const ch of strip(css)) {
      if (ch === "{") depth += 1;
      if (ch === "}") depth -= 1;
      expect(depth).toBeGreaterThanOrEqual(0);
    }
    expect(depth).toBe(0);
  });

  it("uses no hard-coded colour (hex, rgb, hsl)", () => {
    const body = strip(css);
    expect(body).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(body).not.toMatch(/\b(?:rgba?|hsla?)\(/);
  });

  it("references only --sn-*, --social-* and the sheet's own custom properties", () => {
    const own = new Set([...strip(css).matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
    for (const [, name] of strip(css).matchAll(/var\((--[a-z0-9-]+)/g)) {
      expect(name.startsWith("--sn-") || name.startsWith("--social-") || own.has(name), name).toBe(true);
    }
  });

  it("uses only the radius scale", () => {
    for (const rule of flat) {
      for (const d of rule.decls.filter((x) => x.prop === "border-radius")) {
        for (const token of tokens(d.value)) expect(RADIUS_OK.has(token), `${rule.selectors[0]}: ${d.value}`).toBe(true);
      }
    }
  });

  it("sets every font size from the type scale (no raw size, none under 12px)", () => {
    for (const rule of flat) {
      for (const d of rule.decls) {
        if (d.prop === "font") {
          const parts = tokens(d.value);
          if (parts[0] === "inherit") continue;
          expect(parts[1], `${rule.selectors[0]}: ${d.value}`).toMatch(/^var\(--sn-text-[a-z0-9-]+-size\)$/);
          expect(parts.join(" "), `${rule.selectors[0]}: ${d.value}`).toMatch(/var\(--sn-font-(ui|display)\)$/);
          if (parts.join(" ").includes("--sn-font-display")) expect(parts[0], rule.selectors[0]).toBe("600");
        }
        if (d.prop === "font-size") {
          expect(d.value, rule.selectors[0]).toMatch(/^var\(--sn-text-[a-z0-9-]+-size\)$/);
        }
        if (d.prop === "font-family") expect(d.value).toMatch(/^var\(--sn-font-(ui|display)\)$/);
      }
    }
    // The scale's smallest step is 12px.
    expect(read("../../../packages/shared/src/tokens/foundations.css")).toContain("--sn-text-caption-size: 12px;");
  });

  it("only transitions transform, opacity, colour and border-colour, on the shared durations", () => {
    for (const rule of flat.filter((r) => !r.reduced)) {
      for (const d of rule.decls.filter((x) => x.prop === "transition")) {
        for (const part of d.value.split(",")) {
          const [prop, duration] = tokens(part.trim());
          expect(MOTION_PROPS.has(prop), `${rule.selectors[0]}: ${prop}`).toBe(true);
          expect(duration, rule.selectors[0]).toMatch(/^var\(--social-(fast|enter)\)$/);
        }
      }
      for (const d of rule.decls.filter((x) => x.prop === "animation")) {
        expect(d.value, rule.selectors[0]).toMatch(/var\(--social-(fast|enter)\)/);
      }
    }
  });

  it("switches every transition and animation off under prefers-reduced-motion", () => {
    const reduced = flat.filter((r) => r.reduced);
    const covered = (prop: "transition" | "animation") =>
      new Set(
        reduced.filter((r) => r.decls.some((d) => d.prop === prop && d.value === "none")).flatMap((r) => r.selectors),
      );
    const noTransition = covered("transition");
    const noAnimation = covered("animation");
    const hasReducedBlock = reduced.length > 0;
    for (const rule of flat.filter((r) => !r.reduced)) {
      for (const d of rule.decls) {
        if (d.prop === "transition") {
          for (const s of rule.selectors) expect(noTransition.has(s), `${s} needs transition: none`).toBe(true);
        }
        if (d.prop === "animation") {
          for (const s of rule.selectors) expect(noAnimation.has(s), `${s} needs animation: none`).toBe(true);
        }
        // A hover or press that moves the element must stop moving it too.
        if (d.prop === "transform" && /:(hover|active)/.test(rule.selectors[0])) {
          const stops = reduced.some(
            (r) => r.selectors.includes(rule.selectors[0]) && r.decls.some((x) => x.prop === "transform" && x.value === "none"),
          );
          expect(stops, `${rule.selectors[0]} needs transform: none`).toBe(true);
        }
      }
    }
    if (flat.some((r) => r.decls.some((d) => d.prop === "transition" || d.prop === "animation"))) {
      expect(hasReducedBlock).toBe(true);
    }
  });

  it("keeps a visible replacement for every outline it removes", () => {
    for (const rule of flat) {
      for (const d of rule.decls.filter((x) => x.prop === "outline" && /^(none|0)$/.test(x.value))) {
        // Only the bare input inside the search field: the whole field takes the ring (:focus-within).
        expect(rule.selectors).toEqual([".messages-search__input"]);
        expect(d.value).toBe("none");
      }
    }
    if (file === "pages/messages/MessagesPage.css") {
      expect(decl(flat, ".messages-search:focus-within", "outline")).toBe("2px solid var(--sn-text-primary)");
    }
  });
});

/** Every interactive class gets the standard ring. */
const FOCUS_CLASSES: Record<Sheet, string[]> = {
  "pages/messages/MessagesPage.css": [
    ".messages-page__new",
    ".messages-empty__cta",
    ".messages-row",
    ".messages-load-more",
    ".messages-recipient__button",
    ".conversation-page__back",
    ".conversation-page__more",
    ".conversation-page__older",
    ".conversation-composer__input",
    ".conversation-composer__submit",
  ],
  "pages/messages/actions/messageActions.css": [
    ".msg-more",
    ".msg-menu__item",
    ".msg-choice",
    ".msg-btn",
    ".msg-edit__cancel",
    ".msg-edit__input",
  ],
  "pages/community/messages/CommunityMessages.css": [
    ".msg-panel__compose",
    ".msg-panel__search",
    ".msg-panel__empty-cta",
    ".msg-panel__link-button",
    ".msg-panel__more",
    ".msg-row",
    ".chat-window__control",
    ".chat-window__retry",
    ".chat-window__older",
    ".chat-window__input",
    ".chat-window__send",
    ".chat-minimised",
  ],
};

describe("focus rings", () => {
  for (const file of SHEETS) {
    const flat = flatten(file);
    it.each(FOCUS_CLASSES[file])(`${file} gives %s the standard :focus-visible ring`, (cls) => {
      const rules = flat.filter((r) => r.selectors.includes(`${cls}:focus-visible`));
      expect(rules.length).toBeGreaterThan(0);
      const rule = rules[rules.length - 1];
      const get = (prop: string) => rule.decls.find((d) => d.prop === prop)?.value;
      expect(get("outline")).toBe("2px solid var(--sn-text-primary)");
      expect(get("outline-offset")).toBe("2px");
    });
  }
});

/** Sizes, borders and radii, per the brief. Values are exactly what the stylesheet says. */
const GEOMETRY: [Sheet, string, Record<string, string>][] = [
  // Inbox
  ["pages/messages/MessagesPage.css", ".messages-page__new", { height: "var(--social-control-compact)", "border-radius": "var(--sn-radius-md)" }],
  ["pages/messages/MessagesPage.css", ".messages-empty", { "border-radius": "var(--sn-radius-xl)" }],
  ["pages/messages/MessagesPage.css", ".messages-empty__cta", { height: "var(--social-control-height)", "border-radius": "var(--sn-radius-md)" }],
  ["pages/messages/MessagesPage.css", ".messages-row", { "border-radius": "var(--sn-radius-lg)", border: "1px solid var(--sn-icon-inactive)" }],
  ["pages/messages/MessagesPage.css", ".messages-row__badge", { "min-width": "20px", "border-radius": "var(--sn-radius-full)" }],
  ["pages/messages/MessagesPage.css", ".messages-load-more", { height: "var(--social-control-height)", border: "1px solid var(--social-border)", "border-radius": "var(--sn-radius-md)" }],
  // New conversation
  ["pages/messages/MessagesPage.css", ".messages-search", { height: "var(--social-control-height)", border: "1px solid var(--social-border)", "border-radius": "var(--sn-radius-md)" }],
  ["pages/messages/MessagesPage.css", ".messages-recipient", { "border-radius": "var(--sn-radius-lg)" }],
  ["pages/messages/MessagesPage.css", ".messages-recipient__button", { height: "var(--social-control-compact)", border: "1px solid var(--social-border)", "border-radius": "var(--sn-radius-md)" }],
  // Conversation
  ["pages/messages/MessagesPage.css", ".conversation-page__avatar", { width: "48px", height: "48px" }],
  ["pages/messages/MessagesPage.css", ".conversation-page__more", { width: "var(--social-control-compact)", height: "var(--social-control-compact)", "border-radius": "50%" }],
  ["pages/messages/MessagesPage.css", ".conversation-page__thread", { gap: "10px" }],
  ["pages/messages/MessagesPage.css", ".conversation-bubble", { "border-radius": "var(--sn-radius-xl)", padding: "10px 14px", "max-width": "75%" }],
  ["pages/messages/MessagesPage.css", ".conversation-bubble--removed", { "max-width": "100%" }],
  ["pages/messages/MessagesPage.css", ".conversation-page__older", { height: "var(--social-control-compact)", border: "1px solid var(--social-border)", "border-radius": "var(--sn-radius-md)" }],
  ["pages/messages/MessagesPage.css", ".conversation-composer__input", { height: "var(--social-control-height)", border: "1px solid var(--social-border)", "border-radius": "var(--sn-radius-md)" }],
  ["pages/messages/MessagesPage.css", ".conversation-composer__submit", { height: "var(--social-control-height)", "border-radius": "var(--sn-radius-md)" }],
  // Message actions
  ["pages/messages/actions/messageActions.css", ".msg-more", { width: "var(--social-control-compact)", height: "var(--social-control-compact)" }],
  ["pages/messages/actions/messageActions.css", ".msg-menu", { "border-radius": "var(--sn-radius-lg)", "box-shadow": "var(--sn-elevation-2)" }],
  ["pages/messages/actions/messageActions.css", ".msg-menu__item", { "min-height": "var(--social-hit)" }],
  ["pages/messages/actions/messageActions.css", ".msg-modal", { "border-radius": "var(--sn-radius-xl)", "box-shadow": "var(--sn-elevation-2)" }],
  ["pages/messages/actions/messageActions.css", ".msg-btn", { height: "var(--social-control-height)", "border-radius": "var(--sn-radius-md)" }],
  ["pages/messages/actions/messageActions.css", ".msg-edit__input", { height: "var(--social-control-height)", border: "1px solid var(--social-border)", "border-radius": "var(--sn-radius-md)" }],
  ["pages/messages/actions/messageActions.css", ".msg-edit__save", { height: "var(--social-control-compact)" }],
  ["pages/messages/actions/messageActions.css", ".msg-edit__cancel", { height: "var(--social-control-compact)" }],
  // Community tray
  ["pages/community/messages/CommunityMessages.css", ".msg-panel", { "border-radius": "var(--sn-radius-xl)" }],
  ["pages/community/messages/CommunityMessages.css", ".msg-panel__search", { height: "var(--social-control-compact)", border: "1px solid var(--social-border)", "border-radius": "var(--sn-radius-md)" }],
  ["pages/community/messages/CommunityMessages.css", ".msg-panel__chip", { height: "32px", "border-radius": "var(--sn-radius-full)" }],
  ["pages/community/messages/CommunityMessages.css", ".msg-panel__compose", { width: "var(--social-control-compact)", height: "var(--social-control-compact)", "border-radius": "var(--sn-radius-md)" }],
  ["pages/community/messages/CommunityMessages.css", ".msg-row", { "border-radius": "var(--sn-radius-lg)" }],
  ["pages/community/messages/CommunityMessages.css", ".chat-window", { "border-radius": "var(--sn-radius-xl)", "box-shadow": "var(--sn-elevation-2)" }],
  ["pages/community/messages/CommunityMessages.css", ".chat-window__control", { width: "var(--social-control-compact)", height: "var(--social-control-compact)" }],
  ["pages/community/messages/CommunityMessages.css", ".chat-message__bubble", { "border-radius": "var(--sn-radius-xl)" }],
  ["pages/community/messages/CommunityMessages.css", ".chat-window__input", { height: "var(--social-control-compact)", border: "1px solid var(--social-border)", "border-radius": "var(--sn-radius-md)" }],
  ["pages/community/messages/CommunityMessages.css", ".chat-window__send", { height: "var(--social-control-compact)", "border-radius": "var(--sn-radius-md)" }],
  ["pages/community/messages/CommunityMessages.css", ".chat-minimised", { height: "64px" }],
  ["pages/community/messages/CommunityMessages.css", ".chat-window--minimised", { "border-radius": "var(--sn-radius-lg)" }],
];

describe("control sizes, borders and radii", () => {
  it.each(GEOMETRY)("%s %s", (file, selector, expected) => {
    const flat = flatten(file);
    for (const [prop, value] of Object.entries(expected)) {
      expect(decl(flat, selector, prop), `${selector} ${prop}`).toBe(value);
    }
  });

  it("gives the inline buttons a 44px hit area with a pseudo-element, not a taller button", () => {
    const hits: [Sheet, string][] = [
      ["pages/messages/MessagesPage.css", ".messages-page__new::after"],
      ["pages/messages/MessagesPage.css", ".messages-recipient__button::after"],
      ["pages/messages/MessagesPage.css", ".conversation-page__more::after"],
      ["pages/messages/MessagesPage.css", ".conversation-page__older::after"],
      ["pages/messages/MessagesPage.css", ".conversation-page__back::after"],
      ["pages/messages/actions/messageActions.css", ".msg-more::after"],
      ["pages/messages/actions/messageActions.css", ".msg-edit__cancel::after"],
      ["pages/community/messages/CommunityMessages.css", ".msg-panel__compose::after"],
      ["pages/community/messages/CommunityMessages.css", ".chat-window__control::after"],
      ["pages/community/messages/CommunityMessages.css", ".msg-panel__more::after"],
      ["pages/community/messages/CommunityMessages.css", ".chat-window__send::after"],
    ];
    for (const [file, selector] of hits) {
      const flat = flatten(file);
      const rule = flat.find((r) => r.selectors.includes(selector));
      expect(rule, selector).toBeDefined();
      expect(rule?.decls.find((d) => d.prop === "inset")?.value, selector).toMatch(/var\(--social-hit\)/);
    }
  });

  it("takes the 1px border off the hit-area inset of every bordered button (measured: 42 without it)", () => {
    const bordered: [Sheet, string][] = [
      ["pages/messages/MessagesPage.css", ".messages-recipient__button::after"],
      ["pages/messages/MessagesPage.css", ".conversation-page__older::after"],
      ["pages/messages/actions/messageActions.css", ".msg-more::after"],
      ["pages/community/messages/CommunityMessages.css", ".msg-panel__more::after"],
    ];
    for (const [file, selector] of bordered) {
      const rule = flatten(file).find((r) => r.selectors.includes(selector));
      expect(rule?.decls.find((d) => d.prop === "inset")?.value.replace(/\s+/g, " "), selector).toContain("- 1px)");
    }
  });

  it("keeps the 48px fields from collapsing when the phone layout stacks them in a column", () => {
    for (const [file, selector] of [
      ["pages/messages/MessagesPage.css", ".conversation-composer__input"],
      ["pages/messages/actions/messageActions.css", ".msg-edit__input"],
    ] as [Sheet, string][]) {
      const stacked = flatten(file).filter((r) => r.inMedia && !r.reduced && r.selectors.includes(selector));
      expect(stacked.some((r) => r.decls.some((d) => d.prop === "flex" && d.value === "none")), selector).toBe(true);
    }
  });

  it("stops the tray panel's fixed-height controls from shrinking inside its max-height", () => {
    const flat = flatten("pages/community/messages/CommunityMessages.css");
    expect(decl(flat, ".msg-panel > :not(.msg-panel__list)", "flex-shrink")).toBe("0");
  });

  it("stacks the dialog and edit buttons at 52 on a phone", () => {
    const css = strip(read("pages/messages/actions/messageActions.css"));
    expect(css).toContain("--msg-stacked-height: 52px;");
    expect(css).toMatch(/max-width: 600px\)[\s\S]*\.msg-modal \.msg-btn\s*\{\s*height: var\(--msg-stacked-height\)/);
    expect(css).toMatch(/max-width: 600px\)[\s\S]*\.msg-edit \.msg-edit__save\s*\{\s*height: var\(--msg-stacked-height\)/);
  });

  it("keeps the existing 600px breakpoint and adds no new one", () => {
    for (const file of SHEETS) {
      const widths = [...strip(read(file)).matchAll(/@media\s*\(\s*(?:max|min)-width:\s*(\d+)px/g)].map((m) => m[1]);
      for (const w of widths) expect(w).toBe("600");
    }
  });

  it("keeps the unread-row, own-bubble and tray fills it had (no new colour)", () => {
    const messages = flatten("pages/messages/MessagesPage.css");
    expect(decl(messages, ".messages-row--unread", "background")).toBe("var(--sn-green-tint-12)");
    expect(decl(messages, ".messages-row--unread", "border-color")).toBe("var(--sn-brand-green)");
    expect(decl(messages, ".conversation-bubble--mine", "background")).toBe("var(--sn-green-tint-12)");
    const tray = flatten("pages/community/messages/CommunityMessages.css");
    expect(decl(tray, ".chat-message--mine .chat-message__bubble", "background")).toBe("var(--sn-brand-green)");
    expect(decl(tray, ".chat-window__send", "background")).toBe("var(--sn-button-primary-bg)");
    expect(decl(tray, ".chat-window__input", "background")).toBe("var(--sn-green-tint-12)");
    expect(decl(tray, ".msg-panel__search", "background")).toBe("var(--sn-green-tint-12)");
  });
});

describe("contrast of the real token values (computed)", () => {
  const borderShare = (name: string) =>
    Number(new RegExp(`${name}:\\s*color-mix\\(in srgb, var\\(--sn-brand-navy\\) (\\d+)%, white\\)`).exec(read("styles/socialControls.css"))?.[1]) / 100;

  it("secondary text is 4.5:1 or better on white and on the green-tint unread row", () => {
    expect(contrast(secondary, white)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(over(secondary, white), tint)).toBeGreaterThanOrEqual(4.5);
  });

  it("primary text and navy on the green fill are 4.5:1 or better", () => {
    expect(contrast(navy, white)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(parse(light.textOnGreen), green)).toBeGreaterThanOrEqual(4.5);
  });

  it("white on navy is 4.5:1 or better", () => {
    expect(contrast(parse(light.textOnNavy), navy)).toBeGreaterThanOrEqual(4.5);
  });

  it("disabled text is navy on the --sn-icon-inactive fill: 9.54:1 computed (secondary text on it was 4.35:1)", () => {
    const grey = over(parse(light.iconInactive), white);
    expect(contrast(navy, grey)).toBeGreaterThanOrEqual(9.5);
    expect(contrast(over(secondary, grey), grey)).toBeLessThan(4.5);
  });

  it("control borders are 3:1 or better on white and on the green tint", () => {
    const share = borderShare("--social-border");
    expect(share).toBeGreaterThan(0);
    const border = over(navy, white, share);
    expect(contrast(border, white)).toBeGreaterThanOrEqual(3);
    expect(contrast(over(navy, tint, share), tint)).toBeGreaterThanOrEqual(3);
    expect(contrast(over(navy, white, borderShare("--social-border-hover")), white)).toBeGreaterThanOrEqual(3);
  });
});

describe("tray row stagger and chat window close", () => {
  const tray = flatten("pages/community/messages/CommunityMessages.css");
  const sheet = read("pages/community/messages/CommunityMessages.css");

  it("staggers the first 8 tray rows by 40ms steps, rising 8px over the entrance duration", () => {
    expect(decl(tray, ".msg-panel__list--enter > li:nth-child(-n + 8)", "animation")).toBe(
      "msg-row-enter var(--social-enter) ease-out backwards",
    );
    for (let n = 2; n <= 8; n += 1) {
      expect(decl(tray, `.msg-panel__list--enter > li:nth-child(${n})`, "animation-delay")).toBe(
        `calc(${n - 1} * var(--social-stagger))`,
      );
    }
    expect(decl(tray, ".msg-panel__list--enter > li:nth-child(9)", "animation-delay")).toBeUndefined();
    expect(sheet).toMatch(/@keyframes msg-row-enter\s*\{\s*from\s*\{\s*opacity:\s*0;\s*transform:\s*translateY\(8px\);/);
  });

  it("fades a closing window out with the 4px drop over the fast duration, and ignores presses on it", () => {
    expect(decl(tray, ".chat-window--closing", "animation")).toBe("chat-window-out var(--social-fast) ease-in forwards");
    expect(decl(tray, ".chat-window--closing", "pointer-events")).toBe("none");
    expect(sheet).toMatch(/@keyframes chat-window-out\s*\{\s*from\s*\{\s*opacity:\s*1;\s*transform:\s*none;\s*\}\s*to\s*\{\s*opacity:\s*0;\s*transform:\s*translateY\(4px\);/);
    // It must win over the open animation on the same element, so it comes after it.
    expect(sheet.indexOf(".chat-window--closing {")).toBeGreaterThan(sheet.indexOf(".chat-window {"));
  });

  it("keeps the window mounted for at least the fast duration (150ms) and not much longer", () => {
    const fast = Number(/--social-fast:\s*(\d+)ms/.exec(read("styles/socialControls.css"))?.[1]);
    const closeMs = Number(/const CLOSE_MS = (\d+);/.exec(read("pages/community/messages/CommunityMessages.tsx"))?.[1]);
    expect(fast).toBe(150);
    expect(closeMs).toBeGreaterThanOrEqual(fast);
    expect(closeMs).toBeLessThanOrEqual(fast + 50);
  });

  it("keeps the entrance class alive for the whole stagger (240ms plus 7 x 40ms)", () => {
    const ms = Number(/const ENTRANCE_MS = (\d+);/.exec(read("pages/community/messages/MessagesSidebar.tsx"))?.[1]);
    expect(ms).toBeGreaterThanOrEqual(240 + 7 * 40);
  });
});

describe("useMessageMotion", () => {
  const ME = "me";
  const text = (id: string, from: string, contentText = id, editedAt: string | null = null): ThreadMessage => ({
    id,
    conversationId: "c",
    senderId: from,
    contentText,
    sentAt: "2026-12-04T10:00:00.000Z",
    readAt: null,
    editedAt,
  });

  it("never animates what is already there when the thread opens", () => {
    const { result } = renderHook(({ m }) => useMessageMotion(m, ME, true), {
      initialProps: { m: [text("a", "them"), text("b", ME)] as ThreadMessage[] },
    });
    expect(result.current(text("a", "them"))).toEqual({ enter: null, swaps: 0 });
    expect(result.current(text("b", ME))).toEqual({ enter: null, swaps: 0 });
  });

  it("marks a message you just sent as entering (rise) and one from them as arriving (fade only)", () => {
    const first = [text("a", "them")];
    const { result, rerender } = renderHook(({ m }) => useMessageMotion(m, ME, true), { initialProps: { m: first as ThreadMessage[] } });
    const sent = text("b", ME);
    rerender({ m: [...first, sent] });
    expect(result.current(sent).enter).toBe("own");
    const arrived = text("c", "them");
    rerender({ m: [...first, sent, arrived] });
    expect(result.current(arrived).enter).toBe("live");
    expect(result.current(first[0]).enter).toBeNull();
  });

  it("does not animate older messages added at the top (Load earlier messages)", () => {
    const first = [text("b", "them")];
    const { result, rerender } = renderHook(({ m }) => useMessageMotion(m, ME, true), { initialProps: { m: first as ThreadMessage[] } });
    const older = text("a", "them");
    rerender({ m: [older, ...first] });
    expect(result.current(older).enter).toBeNull();
  });

  it("cross-fades an edited or deleted message to its new state", () => {
    const original = text("a", ME, "hello");
    const { result, rerender } = renderHook(({ m }) => useMessageMotion(m, ME, true), { initialProps: { m: [original] as ThreadMessage[] } });
    rerender({ m: [text("a", ME, "hello there", "2026-12-04T10:05:00.000Z")] });
    expect(result.current(original).swaps).toBe(1);
    rerender({
      m: [{ id: "a", conversationId: "c", senderId: ME, sentAt: original.sentAt, editedAt: null, deletedForEveryone: true, contentText: null }],
    });
    expect(result.current(original).swaps).toBe(2);
  });

  it("starts again after a reload (inactive), so the reloaded messages do not animate", () => {
    const first = [text("a", "them")];
    const { result, rerender } = renderHook(({ m, on }) => useMessageMotion(m, ME, on), {
      initialProps: { m: first as ThreadMessage[], on: true },
    });
    rerender({ m: first, on: false });
    const reloaded = [...first, text("b", "them")];
    act(() => rerender({ m: reloaded, on: true }));
    expect(result.current(reloaded[1]).enter).toBeNull();
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Decision Log #721 (register Section 294): green and red are never text, disabled is navy on grey, one retry
// button for every load error, every :hover inside @media (hover: hover), and a live arrival that only fades.
// ---------------------------------------------------------------------------------------------------------------

/** Every rule (with its ancestors) of a sheet, so a test can ask "is this inside @media (hover: hover)". */
function rulesOf(file: string): { rule: Rule; inHover: boolean }[] {
  const out: { rule: Rule; inHover: boolean }[] = [];
  postcss.parse(read(file)).walkRules((rule: Rule) => {
    if (rule.parent?.type === "atrule" && (rule.parent as AtRule).name === "keyframes") return;
    const inHover = mediaParamsOf(rule).some((params) => /\(hover:\s*hover\)/.test(params));
    out.push({ rule, inHover });
  });
  return out;
}

describe("green and red are never text (Decision Log #721)", () => {
  it.each(SHEETS)("%s never sets a text colour of the brand green", (file) => {
    for (const { rule } of rulesOf(file)) {
      rule.walkDecls((d) => {
        if (d.prop === "color" || d.prop === "-webkit-text-fill-color") {
          expect(d.value, `${file}: ${rule.selector}`).not.toMatch(/--sn-brand-green|--sn-text-link|#7BB929/i);
        }
      });
    }
  });

  it.each(SHEETS)("%s never sets a text colour of the alert red, except on an icon", (file) => {
    for (const { rule } of rulesOf(file)) {
      rule.walkDecls("color", (d) => {
        if (!/--sn-semantic-alert|#FA0606/i.test(d.value)) return;
        // The only red `color` is the Block User row's own icon (3:1 is enough for an icon; 4.12:1 on white).
        expect(rule.selector, `${file}: ${rule.selector}`).toMatch(/\.msg-icon\b/);
      });
    }
  });

  it.each(SHEETS)("%s has no hard-coded red or green hex", (file) => {
    expect(strip(read(file))).not.toMatch(/#FA0606|#7BB929/i);
  });

  it("Block User has a navy label and a red icon; the Block confirm stays navy", () => {
    const flat = flatten("pages/messages/actions/messageActions.css");
    expect(decl(flat, ".msg-menu__item--alert .msg-menu__label", "color")).toBe("var(--sn-text-primary)");
    expect(decl(flat, ".msg-menu__item--alert .msg-icon", "color")).toBe("var(--sn-semantic-alert)");
    expect(decl(flat, ".msg-menu__item--alert", "color")).not.toBe("var(--sn-semantic-alert)");
    // The confirm button's own text is navy on green, never red.
    const css = strip(read("pages/messages/actions/messageActions.css"));
    expect(css).not.toMatch(/\.msg-btn--[a-z]+\s*\{[^}]*color:\s*var\(--sn-semantic-alert\)/);
  });

  it("contrast of the red icon on white is 3:1 or better (4.12:1 computed) and red text would not be 4.5:1", () => {
    const alert = parse(light.semanticAlert);
    expect(contrast(alert, white)).toBeGreaterThanOrEqual(3);
    expect(contrast(alert, white)).toBeLessThan(4.5);
  });
});

describe("disabled controls: navy on the grey fill, not-allowed, no opacity (Decision Log #721)", () => {
  it.each(SHEETS)("%s: no :disabled rule sets opacity or puts secondary text on the grey fill", (file) => {
    for (const { rule } of rulesOf(file)) {
      if (!/:disabled/.test(rule.selector) || /:hover|:active/.test(rule.selector)) continue;
      const props: Record<string, string> = {};
      rule.walkDecls((d) => {
        props[d.prop] = d.value;
      });
      expect(props["opacity"], `${file}: ${rule.selector} sets opacity`).toBeUndefined();
      expect(props["color"], `${file}: ${rule.selector}`).not.toBe("var(--sn-text-secondary)");
    }
  });

  it("every disabled button is on the grey fill with navy text and a not-allowed cursor", () => {
    const expected = [
      [".conversation-composer__submit:disabled", "pages/messages/MessagesPage.css"],
      [".messages-retry:disabled", "pages/messages/MessagesPage.css"],
      [".messages-load-more:disabled", "pages/messages/MessagesPage.css"],
      [".messages-recipient__button:disabled", "pages/messages/MessagesPage.css"],
      [".conversation-page__older:disabled", "pages/messages/MessagesPage.css"],
      [".msg-btn:disabled", "pages/messages/actions/messageActions.css"],
      [".msg-menu__item:disabled", "pages/messages/actions/messageActions.css"],
      [".msg-edit__cancel:disabled", "pages/messages/actions/messageActions.css"],
      [".msg-panel__more:disabled", "pages/community/messages/CommunityMessages.css"],
      [".chat-window__older:disabled", "pages/community/messages/CommunityMessages.css"],
    ] as const;
    for (const [selector, file] of expected) {
      const flat = flatten(file);
      expect(decl(flat, selector, "background"), `${selector} background`).toBe("var(--sn-icon-inactive)");
      expect(decl(flat, selector, "color"), `${selector} color`).toBe("var(--sn-text-primary)");
      expect(decl(flat, selector, "cursor"), `${selector} cursor`).toBe("not-allowed");
    }
  });
});

describe("retry buttons on the Messages pages and in the tray (Decision Log #721)", () => {
  const flat = flatten("pages/messages/MessagesPage.css");
  const tray = flatten("pages/community/messages/CommunityMessages.css");

  it("the page button is 48 tall, radius 8, the control border, navy 600, with a focus ring", () => {
    expect(decl(flat, ".messages-retry", "min-height")).toBe("var(--social-control-height)");
    expect(decl(flat, ".messages-retry", "border")).toBe("1px solid var(--social-border)");
    expect(decl(flat, ".messages-retry", "border-radius")).toBe("var(--sn-radius-md)");
    expect(decl(flat, ".messages-retry", "color")).toBe("var(--sn-text-primary)");
    expect(decl(flat, ".messages-retry", "font")).toMatch(/^600 /);
    expect(read("pages/messages/MessagesPage.css")).toMatch(/\.messages-retry:focus-visible/);
  });

  it("the tray button is 40 tall with a 44px hit area from the padding box, radius 8, the control border, navy 600", () => {
    for (const selector of [".msg-panel__link-button", ".chat-window__status .chat-window__retry"]) {
      expect(decl(tray, selector, "height"), selector).toBe("var(--social-control-compact)");
      expect(decl(tray, selector, "border"), selector).toBe("1px solid var(--social-border)");
      expect(decl(tray, selector, "border-radius"), selector).toBe("var(--sn-radius-md)");
      expect(decl(tray, selector, "color"), selector).toBe("var(--sn-text-primary)");
      expect(decl(tray, selector, "font"), selector).toMatch(/^600 /);
    }
    expect(decl(tray, ".msg-panel__link-button::after", "inset")).toBe(
      "calc((var(--social-control-compact) - var(--social-hit)) / 2 - 1px) 0",
    );
  });

  it("the three Messages pages render the button inside the existing error text", () => {
    expect(read("pages/MessagesPage.tsx")).toMatch(/className="messages-retry"[\s\S]*Try again/);
    expect(read("pages/messages/ConversationPage.tsx")).toMatch(/className="messages-retry"[\s\S]*Try again/);
    expect(read("pages/messages/NewConversationPage.tsx")).toMatch(/className="messages-retry"[\s\S]*Try again/);
  });
});

describe("every :hover is inside @media (hover: hover) (Decision Log #721)", () => {
  it.each(SHEETS)("%s has no unwrapped :hover", (file) => {
    for (const { rule, inHover } of rulesOf(file)) {
      if (!/:hover/.test(rule.selector)) continue;
      expect(inHover, `${file}: ${rule.selector} is not inside @media (hover: hover)`).toBe(true);
    }
  });

  it.each(SHEETS)("%s keeps :focus-visible and :active outside the hover block", (file) => {
    for (const { rule, inHover } of rulesOf(file)) {
      if (!inHover) continue;
      expect(rule.selector, `${file}: ${rule.selector} sits in the hover block`).not.toMatch(/:focus-visible|:active/);
    }
  });
});

describe("a message arriving live only fades (Decision Log #721)", () => {
  it("the hook marks it live, and both surfaces give that class a fade-only keyframe with no transform", () => {
    const me = "me";
    const first: ThreadMessage[] = [
      { id: "a", conversationId: "c", senderId: "them", contentText: "a", sentAt: "2026-12-05T10:00:00.000Z", readAt: null, editedAt: null },
    ];
    const { result, rerender } = renderHook(({ m }) => useMessageMotion(m, me, true), { initialProps: { m: first } });
    const arrived: ThreadMessage = {
      id: "b",
      conversationId: "c",
      senderId: "them",
      contentText: "b",
      sentAt: "2026-12-05T10:00:01.000Z",
      readAt: null,
      editedAt: null,
    };
    rerender({ m: [...first, arrived] });
    expect(result.current(arrived).enter).toBe("live");

    for (const [file, cls, frames] of [
      ["pages/messages/MessagesPage.css", ".conversation-bubble--enter-live", "messages-bubble-fade"],
      ["pages/community/messages/CommunityMessages.css", ".chat-message__bubble--enter-live", "chat-bubble-fade"],
    ] as const) {
      const css = postcss.parse(read(file));
      let animation: string | undefined;
      css.walkRules((rule: Rule) => {
        // Only the top-level rule: the reduced-motion block below it turns the animation off.
        if (rule.parent?.type === "root" && rule.selectors.map((x) => x.trim()).includes(cls)) {
          rule.walkDecls("animation", (d) => {
            animation = d.value;
          });
        }
      });
      expect(animation, `${file} ${cls}`).toContain(frames);
      let seen = false;
      css.walkAtRules("keyframes", (at: AtRule) => {
        if (at.params !== frames) return;
        seen = true;
        at.walkDecls((d) => {
          expect(d.prop, `${file} @keyframes ${frames}`).not.toBe("transform");
        });
      });
      expect(seen, `${file} @keyframes ${frames}`).toBe(true);
    }
    // Nothing here is a poll or a socket: a live arrival cannot happen yet, so this is the only check there is.
  });
});

describe("forced colours on the Messages sheets (Decision Log #721)", () => {
  it.each(["pages/messages/MessagesPage.css", "pages/community/messages/CommunityMessages.css"])(
    "%s outlines its filled buttons in forced colours",
    (file) => {
      const css = read(file);
      expect(css).toMatch(/@media \(forced-colors: active\) \{[\s\S]*border: 1px solid ButtonText;/);
    },
  );

  it("the tray bubbles keep an outline in forced colours", () => {
    expect(read("pages/community/messages/CommunityMessages.css")).toMatch(
      /@media \(forced-colors: active\) \{[\s\S]*\.chat-message__bubble \{\s*border: 1px solid CanvasText;/,
    );
  });
});

describe("the tray's control icons are navy, not green (Decision Log #721)", () => {
  it.each(["chat-minimise.svg", "chat-close.svg", "chat-expand.svg"])(
    "%s is drawn in the brand navy (an icon on the green tint needs 3:1; green on it is 2.16:1)",
    (file) => {
      const svg = read(`assets/icons/${file}`);
      expect(svg).not.toMatch(/#7BB929/i);
      expect(svg).toMatch(/(?:stroke|fill)="#282E65"/i);
      expect(contrast(navy, tint)).toBeGreaterThanOrEqual(3);
      expect(contrast(green, tint)).toBeLessThan(3);
    },
  );
});
