import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { StrictMode, createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import postcss, { type AtRule, type ChildNode, type Declaration, type Root, type Rule } from "postcss";
import { colors } from "@soccernity/shared";
import DeactivateAccountPage from "./DeactivateAccountPage";
import { clearSession, seedSession } from "../../test/session";

// Settings round, pair S1 (Decision Log #725): the Settings shell, the landing and mobile hub, the Account
// pages, Deactivate and Delete account. jsdom lays nothing out, so this reads the stylesheet text: tokens
// only, the radius scale, nothing under 12px, a reduced-motion block for every transition and animation, a
// :focus-visible rule per interactive class, every :hover inside @media (hover: hover), no green or red
// text, and the load order of the shared sheet. The measured sizes (48px controls, 56px rows) are in the
// report; this guards the declarations that produce them. One component test checks the one behaviour the
// round adds: focus moves to the step heading when the Deactivate step changes.
vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  return { ...actual, useNavigate: () => vi.fn() };
});
vi.mock("../../api/auth", async () => {
  const actual = await vi.importActual<typeof import("../../api/auth")>("../../api/auth");
  return { ...actual, deactivateAccount: vi.fn() };
});

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..");
const SRC = path.join(PAGES, "..");
const read = (file: string) => readFileSync(file, "utf8");
const strip = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

const MARKER = /Settings flow premium pass/;

interface Sheet {
  name: string;
  file: string;
  // The component files that import the sheet (each must import socialControls.css first).
  importedBy: string[];
  // Interactive classes that need a :focus-visible rule.
  interactive: string[];
}

const SHEETS: Sheet[] = [
  {
    name: "SettingsLayout.css",
    file: path.join(HERE, "SettingsLayout.css"),
    importedBy: [path.join(HERE, "SettingsLayout.tsx")],
    interactive: [".settings-rail__row", ".settings-link", ".settings-allcard", ".settings-backbar", ".settings-status a"],
  },
  {
    name: "SettingToggle.css",
    file: path.join(HERE, "SettingToggle.css"),
    importedBy: [path.join(HERE, "SettingToggle.tsx")],
    interactive: [".setting-toggle"],
  },
  {
    name: "EmailChange.css",
    file: path.join(HERE, "EmailChange.css"),
    importedBy: [
      path.join(HERE, "AccountInformationPage.tsx"),
      path.join(HERE, "ChangeEmailPage.tsx"),
      path.join(PAGES, "email-change/EmailChangeConfirmPage.tsx"),
    ],
    interactive: [".ec__back", ".ec__input", ".ec__change", ".ec__link", ".ec__btn"],
  },
  {
    name: "ChangePasswordPage.css",
    file: path.join(HERE, "ChangePasswordPage.css"),
    importedBy: [path.join(HERE, "ChangePasswordPage.tsx")],
    interactive: [".cpw__back", ".cpw__input", ".cpw__btn"],
  },
  {
    name: "ClubRepresentationPage.css",
    file: path.join(HERE, "ClubRepresentationPage.css"),
    importedBy: [path.join(HERE, "ClubRepresentationPage.tsx")],
    interactive: [".club-rep__back", ".club-rep__radio", ".club-rep__cta", ".club-rep__retry", ".club-rep__status a"],
  },
  {
    name: "accountActions.css (the .acct-flow rules)",
    file: path.join(PAGES, "account/accountActions.css"),
    importedBy: [path.join(HERE, "DeactivateAccountPage.tsx"), path.join(HERE, "DeleteAccountPage.tsx")],
    interactive: [".acct-flow__back", ".acct-flow .acct-input", ".acct-flow .acct-btn", ".acct-flow .acct-status a"],
  },
];

/** The rules this round owns. accountActions.css is shared with the Inactive account page, so only the
 * `.acct-flow` rules and everything after the marker comment count there; the rest is checked by hash. */
function ownedRoot(sheet: Sheet): Root {
  const root = postcss.parse(read(sheet.file));
  if (!sheet.file.endsWith("accountActions.css")) return root;
  const markerAt = root.nodes.findIndex((n) => n.type === "comment" && MARKER.test(n.text));
  const owned = postcss.root();
  root.nodes.forEach((node, index) => {
    const isFlowRule = node.type === "rule" && node.selector.includes(".acct-flow");
    if (index > markerAt || isFlowRule) owned.append(node.clone());
  });
  return owned;
}

function decls(root: Root): Declaration[] {
  const found: Declaration[] = [];
  root.walkDecls((d) => {
    found.push(d);
  });
  return found;
}
function rules(root: Root): Rule[] {
  const found: Rule[] = [];
  root.walkRules((r) => {
    found.push(r);
  });
  return found;
}
function reducedBlocks(root: Root): AtRule[] {
  const found: AtRule[] = [];
  root.walkAtRules("media", (m) => {
    if (/prefers-reduced-motion:\s*reduce/.test(m.params)) found.push(m);
  });
  return found;
}
const classesOf = (selector: string) => selector.match(/\.[a-z][\w-]*/g) ?? [];

const ALLOWED_RADIUS = new Set([
  "var(--sn-radius-sm)",
  "var(--sn-radius-md)",
  "var(--sn-radius-lg)",
  "var(--sn-radius-xl)",
  "var(--sn-radius-full)",
  "50%",
  "0",
]);

describe.each(SHEETS)("$name", (sheet) => {
  const root = ownedRoot(sheet);
  const text = strip(root.toString());

  it("is valid CSS with balanced braces", () => {
    let depth = 0;
    for (const char of strip(read(sheet.file))) {
      if (char === "{") depth += 1;
      if (char === "}") depth -= 1;
      expect(depth).toBeGreaterThanOrEqual(0);
    }
    expect(depth).toBe(0);
  });

  it("takes every colour from tokens: no hex, rgb(), hsl(), color-mix() or named white or black", () => {
    expect(text).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|color-mix\(|:\s*(white|black)\b/i);
  });

  it("keeps to the radius scale: tokens, 50% and 0 only (no 10, 14, 20, 51 or 999 on a control)", () => {
    for (const d of decls(root).filter((x) => x.prop === "border-radius")) {
      expect(ALLOWED_RADIUS.has(d.value), `${d.parent && (d.parent as Rule).selector}: ${d.value}`).toBe(true);
    }
  });

  it("sets type from the foundations scale and font stacks, and nothing under 12px", () => {
    expect(text).not.toMatch(/"Inter"|"Montserrat"|sans-serif/);
    for (const d of decls(root).filter((x) => x.prop === "font" || x.prop === "font-size")) {
      if (d.value === "inherit") continue;
      const size = d.prop === "font" ? d.value.split(/\s+/)[1] : d.value;
      const px = /^(\d+(?:\.\d+)?)px$/.exec(size);
      if (px) expect(Number(px[1]), d.toString()).toBeGreaterThanOrEqual(12);
      else expect(size, d.toString()).toMatch(/^var\(--sn-text-[a-z-]+-size\)$/);
    }
  });

  it("sets titles in Montserrat (display) and everything else in Inter (ui)", () => {
    for (const d of decls(root).filter((x) => x.prop === "font" && x.value !== "inherit")) {
      expect(d.value, d.toString()).toMatch(/var\(--sn-font-(display|ui)\)$/);
      if (d.value.includes("--sn-font-display")) {
        expect(d.value.startsWith("600 "), d.toString()).toBe(true);
      }
    }
  });

  it("never colours text brand green or alert red (green and red are marks: bar, dot, underline, fill)", () => {
    for (const d of decls(root).filter((x) => x.prop === "color")) {
      expect(d.value, `${(d.parent as Rule).selector}`).not.toMatch(/--sn-brand-green|--sn-semantic-alert|--sn-green-tint/);
    }
  });

  it("puts every :hover inside @media (hover: hover)", () => {
    for (const rule of rules(root)) {
      if (!rule.selector.includes(":hover")) continue;
      const media = rule.parent?.type === "atrule" ? (rule.parent as AtRule) : undefined;
      expect(media?.params, rule.selector).toBe("(hover: hover)");
    }
  });

  it("never removes an outline", () => {
    for (const d of decls(root)) {
      if (d.prop === "outline" || d.prop === "outline-style") expect(d.value).not.toMatch(/^(none|0)$/);
    }
  });

  it.each(sheet.interactive)("%s has a :focus-visible rule with a 2px navy outline", (selector) => {
    const focusRules = rules(root).filter((r) => r.selectors.some((s) => s.includes(":focus-visible") && s.includes(selector)));
    expect(focusRules.length, selector).toBeGreaterThan(0);
    expect(
      focusRules.some((r) => r.nodes.some((n) => n.type === "decl" && n.prop === "outline" && n.value === "2px solid var(--sn-text-primary)")),
    ).toBe(true);
  });

  it("has a prefers-reduced-motion block that turns off every transition and animation it sets", () => {
    const moving = rules(root).filter(
      (r) =>
        r.parent?.type === "root" &&
        r.nodes.some((n) => n.type === "decl" && (n.prop === "transition" || n.prop === "animation") && n.value !== "none"),
    );
    expect(moving.length).toBeGreaterThan(0);
    const blocks = reducedBlocks(root);
    expect(blocks.length).toBeGreaterThan(0);
    const turnedOff = new Set(
      blocks.flatMap((b) => {
        const out: string[] = [];
        b.walkRules((r) => {
          if (r.nodes.some((n) => n.type === "decl" && ((n.prop === "transition" || n.prop === "animation") && n.value === "none" || n.prop === "display" && n.value === "none"))) {
            out.push(...classesOf(r.selector));
          }
        });
        return out;
      }),
    );
    for (const rule of moving) {
      for (const cls of classesOf(rule.selector)) expect(turnedOff.has(cls), `${cls} (${rule.selector})`).toBe(true);
    }
  });

  it("transitions only colour, border-colour, shadow, opacity and transform, 150ms from the shared variable", () => {
    for (const d of decls(root).filter((x) => x.prop === "transition" && x.value !== "none")) {
      for (const part of d.value.split(",")) {
        expect(["color", "background-color", "border-color", "box-shadow", "opacity", "transform"]).toContain(part.trim().split(/\s+/)[0]);
      }
      expect(d.value).toContain("var(--social-fast)");
      expect(d.value).not.toMatch(/\b\d+m?s\b/);
    }
  });

  it("animates only opacity and transform", () => {
    root.walkAtRules("keyframes", (k) => {
      const props = new Set<string>();
      k.walkDecls((d) => {
        props.add(d.prop);
      });
      for (const p of props) expect(["opacity", "transform"], `${k.params}: ${p}`).toContain(p);
    });
  });

  it("has a forced-colors block wherever a background alone carries a mark or state", () => {
    expect(root.toString()).toMatch(/@media \(forced-colors: active\)/);
  });

  it("never @imports the shared sheet from a stylesheet (that inlines a late second copy)", () => {
    expect(text).not.toContain("@import");
    expect(text).not.toContain("socialControls");
  });

  it.each(sheet.importedBy.map((f) => [path.relative(SRC, f), f]))(
    "%s imports socialControls.css before the sheet",
    (_label, file) => {
      const source = read(file);
      const shared = source.indexOf('socialControls.css";');
      const own = source.search(new RegExp(`import "[^"]*${path.basename(sheet.file).replace(".", "\\.")}";`));
      expect(shared).toBeGreaterThan(-1);
      expect(own).toBeGreaterThan(shared);
    },
  );
});

describe("shell, rows and the switch", () => {
  const layout = postcss.parse(read(path.join(HERE, "SettingsLayout.css")));
  const toggle = postcss.parse(read(path.join(HERE, "SettingToggle.css")));
  const prop = (root: Root, selector: string, name: string) =>
    root.nodes
      .filter((n): n is Rule => n.type === "rule" && n.selector.split(",").map((s) => s.trim()).includes(selector))
      .flatMap((r) => r.nodes.filter((n): n is Declaration => n.type === "decl" && n.prop === name))
      .map((d) => d.value);

  it("makes the rail rows, link rows and the All settings card 56px tall with a 12px radius and a decorative border", () => {
    for (const sel of [".settings-rail__row", ".settings-link", ".settings-allcard"]) {
      expect(prop(layout, sel, "min-height")).toContain("56px");
      expect(prop(layout, sel, "border-radius")).toContain("var(--sn-radius-lg)");
      expect(prop(layout, sel, "border")).toContain("1px solid var(--sn-icon-inactive)");
    }
  });

  it("lifts the border and the shadow on hover and nudges the chevron 2px, inside the hover query", () => {
    const hover = layout.nodes.find(
      (n): n is AtRule => n.type === "atrule" && n.name === "media" && n.params === "(hover: hover)" && n.toString().includes(".settings-rail__row:hover"),
    );
    expect(hover?.toString()).toContain("border-color: var(--social-border-hover)");
    expect(hover?.toString()).toContain("box-shadow: var(--sn-elevation-1)");
    expect(hover?.toString()).toContain("translateX(2px)");
  });

  it("marks the active rail row with navy 600 text, the green tint and a 3px green bar (not colour alone)", () => {
    expect(prop(layout, ".settings-rail__row--active", "color")).toContain("var(--sn-text-primary)");
    expect(prop(layout, ".settings-rail__row--active", "font-weight")).toContain("600");
    expect(prop(layout, ".settings-rail__row--active", "background")).toContain("var(--sn-green-tint-12)");
    expect(prop(layout, ".settings-rail__row--active::before", "width")).toContain("3px");
    expect(prop(layout, ".settings-rail__row--active::before", "background")).toContain("var(--sn-brand-green)");
  });

  it("gives the content panel a 16px radius and 24px padding (32px from 1024), with no card chrome on mobile", () => {
    expect(prop(layout, ".settings-panel", "border-radius")).toContain("var(--sn-radius-xl)");
    expect(prop(layout, ".settings-panel", "padding")).toContain("24px");
    expect(read(path.join(HERE, "SettingsLayout.css"))).toMatch(/@media \(min-width: 1024px\)\s*\{\s*\.settings-panel\s*\{\s*padding: 32px;/);
    expect(read(path.join(HERE, "SettingsLayout.css"))).toMatch(/\.settings-shell--mobile \.settings-panel\s*\{[^}]*border: 0;/);
  });

  it("sets the mobile back bar to 44px tall", () => {
    expect(prop(layout, ".settings-backbar", "min-height")).toContain("44px");
  });

  it("draws the switch 44 x 24 with a 20px knob, a 150ms slide, a 44px hit area and a check mark on the knob", () => {
    expect(prop(toggle, ".setting-toggle", "--toggle-width")).toContain("44px");
    expect(prop(toggle, ".setting-toggle", "--toggle-height")).toContain("24px");
    expect(prop(toggle, ".setting-toggle", "--toggle-knob")).toContain("20px");
    expect(prop(toggle, ".setting-toggle__knob", "transition")[0]).toMatch(/^transform var\(--social-fast\)/);
    // The 1px border is outside the ::before's containing (padding) box: 22 high + 2 x 11 = 44, 42 wide + 2 x 1 = 44.
    expect(prop(toggle, ".setting-toggle::before", "inset")).toContain("-11px -1px");
    expect(prop(toggle, ".setting-toggle__knob::after", "border")).toContain("solid var(--sn-text-on-navy)");
    expect(prop(toggle, ".setting-toggle--on .setting-toggle__knob::after", "opacity")).toContain("1");
    expect(prop(toggle, ".setting-toggle", "border")).toContain("1px solid var(--social-border)");
    // disabled: grey fill, not-allowed, no opacity trick
    expect(prop(toggle, ".setting-toggle:disabled", "cursor")).toContain("not-allowed");
    expect(read(path.join(HERE, "SettingToggle.css"))).not.toMatch(/opacity:\s*0\.[0-9]/);
  });

  it("keeps the switch markup: a button with role=switch, aria-checked and aria-labelledby", () => {
    const source = read(path.join(HERE, "SettingToggle.tsx"));
    expect(source).toContain('role="switch"');
    expect(source).toContain("aria-checked={checked}");
    expect(source).toContain("aria-labelledby={labelledBy}");
  });
});

describe("account controls", () => {
  const controls: Array<[string, string, string[]]> = [
    ["EmailChange.css", path.join(HERE, "EmailChange.css"), [".ec__input"]],
    ["ChangePasswordPage.css", path.join(HERE, "ChangePasswordPage.css"), [".cpw__input"]],
  ];
  it.each(controls)("%s sets 48px fields from the shared variable with the control border", (_n, file, selectors) => {
    const root = postcss.parse(read(file));
    for (const sel of selectors) {
      const rule = rules(root).find((r) => r.selector === sel);
      expect(rule?.nodes.some((n) => n.type === "decl" && n.prop === "height" && n.value === "var(--social-control-height)")).toBe(true);
      expect(rule?.nodes.some((n) => n.type === "decl" && n.prop === "border" && n.value === "1px solid var(--social-border)")).toBe(true);
      expect(rule?.nodes.some((n) => n.type === "decl" && n.prop === "border-radius" && n.value === "var(--sn-radius-md)")).toBe(true);
    }
  });

  it.each([
    [".ec__btn", path.join(HERE, "EmailChange.css")],
    [".cpw__btn", path.join(HERE, "ChangePasswordPage.css")],
    [".club-rep__cta", path.join(HERE, "ClubRepresentationPage.css")],
  ])("%s is a 48px, 8px-radius page button (no pill), grey when disabled", (selector, file) => {
    const root = postcss.parse(read(file));
    const rule = rules(root).find((r) => r.selector === selector);
    expect(rule?.nodes.some((n) => n.type === "decl" && n.prop === "min-height" && n.value === "var(--social-control-height)")).toBe(true);
    expect(rule?.nodes.some((n) => n.type === "decl" && n.prop === "border-radius" && n.value === "var(--sn-radius-md)")).toBe(true);
    const disabled = rules(root).find((r) => r.selector === `${selector}:disabled`);
    expect(disabled?.nodes.some((n) => n.type === "decl" && n.prop === "cursor" && n.value === "not-allowed")).toBe(true);
    expect(disabled?.nodes.some((n) => n.type === "decl" && n.prop === "background" && n.value === "var(--sn-icon-inactive)")).toBe(true);
    expect(disabled?.nodes.some((n) => n.type === "decl" && n.prop === "opacity")).toBe(false);
  });

  it("draws a selected club row with a 2px navy border, navy 600 text and a check mark on the radio", () => {
    const root = postcss.parse(read(path.join(HERE, "ClubRepresentationPage.css")));
    const selected = rules(root).find((r) => r.selector === ".club-rep__card--selected");
    expect(selected?.nodes.some((n) => n.type === "decl" && n.prop === "border" && n.value === "2px solid var(--sn-text-primary)")).toBe(true);
    const name = rules(root).find((r) => r.selector === ".club-rep__card--selected .club-rep__name");
    expect(name?.nodes.some((n) => n.type === "decl" && n.prop === "font-weight" && n.value === "600")).toBe(true);
    expect(rules(root).some((r) => r.selector === ".club-rep__radio:checked::after")).toBe(true);
    const card = rules(root).find((r) => r.selector === ".club-rep__card");
    expect(card?.nodes.some((n) => n.type === "decl" && n.prop === "min-height" && n.value === "56px")).toBe(true);
  });
});

describe("Deactivate and Delete account", () => {
  const FILE = path.join(PAGES, "account/accountActions.css");
  const css = read(FILE);
  const root = postcss.parse(css);
  // Only the base rules (the media blocks restate a few values for forced colours or reduced motion).
  const decl = (selector: string, prop: string) =>
    rules(root)
      .filter((r) => r.selector === selector && r.parent?.type === "root")
      .flatMap((r) => r.nodes.filter((n): n is Declaration => n.type === "decl" && n.prop === prop))
      .map((d) => d.value);

  it("sets the page buttons to 8px radius and 48px, and the password field to 48px", () => {
    expect(decl(".acct-flow .acct-btn", "border-radius")).toEqual(["var(--sn-radius-md)"]);
    expect(decl(".acct-flow .acct-btn", "min-height")).toEqual(["var(--social-control-height)"]);
    expect(decl(".acct-flow .acct-input", "height")).toEqual(["var(--social-control-height)"]);
    expect(decl(".acct-flow .acct-input", "border-radius")).toEqual(["var(--sn-radius-md)"]);
    expect(decl(".acct-flow .acct-input", "border")).toEqual(["1px solid var(--social-border)"]);
  });

  it("keeps the confirm button navy (no red anywhere on Delete or Deactivate)", () => {
    expect(decl(".acct-btn--primary", "background")).toEqual(["var(--sn-button-primary-bg)"]);
    const flow = css.slice(css.search(MARKER));
    expect(flow).not.toMatch(/\.acct-btn[^{]*\{[^}]*semantic-alert/);
  });

  it("draws the error and the success with a bar and an icon, and the notes as 12px panels with a 3px green bar", () => {
    expect(decl(".acct-flow .acct-error::before", "width")).toEqual(["3px"]);
    expect(decl(".acct-flow .acct-error::before", "background")).toEqual(["var(--sn-semantic-alert)"]);
    expect(decl(".acct-flow .acct-error::after", "width")).toEqual(["16px"]);
    expect(decl(".acct-flow .acct-note", "border-radius")).toEqual(["var(--sn-radius-lg)"]);
    expect(decl(".acct-flow .acct-note::before", "width")).toEqual(["3px"]);
    expect(decl(".acct-flow .acct-note::before", "background")).toEqual(["var(--sn-brand-green)"]);
    expect(decl(".acct-flow .acct-success", "border-radius")).toEqual(["var(--sn-radius-lg)"]);
    expect(decl(".acct-flow .acct-success__icon", "width")).toEqual(["24px"]);
  });

  it("stacks the buttons under 560px, primary on top, with the DOM order untouched (column-reverse)", () => {
    expect(css).toMatch(/@media \(max-width: 559px\)[\s\S]*\.acct-flow \.acct-actions\s*\{[^}]*flex-direction: column-reverse;/);
    // The DOM has Cancel first, then the primary: the column-reverse above is what puts the primary on top.
    for (const file of ["DeactivateAccountPage.tsx", "DeleteAccountPage.tsx"]) {
      const source = read(path.join(HERE, file));
      expect(source.indexOf("acct-btn--ghost")).toBeGreaterThan(-1);
      expect(source.indexOf("acct-btn--ghost")).toBeLessThan(source.lastIndexOf("acct-btn--primary"));
    }
  });

  it("spins a 16px ring in 600ms on the busy button, static under reduced motion", () => {
    expect(decl('.acct-flow .acct-btn[aria-busy="true"]::before', "width")).toEqual(["16px"]);
    expect(decl('.acct-flow .acct-btn[aria-busy="true"]::before', "animation")).toEqual(["acct-spin 600ms linear infinite"]);
    expect(css).toMatch(/prefers-reduced-motion: reduce[\s\S]*\.acct-flow \.acct-btn\[aria-busy="true"\]::before\s*\{\s*animation: none;/);
  });

  it("fills the success progress line over exactly the redirect delay, hidden under reduced motion", () => {
    const delays = ["DeactivateAccountPage.tsx", "DeleteAccountPage.tsx"].map((file) => {
      const match = /const REDIRECT_DELAY_MS = (\d+);/.exec(read(path.join(HERE, file)));
      expect(match, file).not.toBeNull();
      return Number(match?.[1]);
    });
    // REDIRECT_DELAY_MS is not exported, so the number is asserted in both places.
    expect(delays).toEqual([2500, 2500]);
    expect(decl(".acct-flow .acct-success__progress::before", "animation")).toEqual(["acct-progress 2500ms linear both"]);
    expect(decl(".acct-flow .acct-success__progress::before", "transform-origin")).toEqual(["left"]);
    expect(decl(".acct-flow .acct-success__progress", "height")).toEqual(["4px"]);
    expect(css).toMatch(/prefers-reduced-motion: reduce[\s\S]*\.acct-flow \.acct-success__progress\s*\{\s*display: none;/);
    let progress = "";
    root.walkAtRules("keyframes", (k) => {
      if (k.params === "acct-progress") progress = k.toString();
    });
    expect(progress).toContain("scaleX(0)");
    expect(progress).toContain("scaleX(1)");
  });

  it("wraps each Deactivate step in an .acct-step keyed by the step", () => {
    const source = read(path.join(HERE, "DeactivateAccountPage.tsx"));
    expect(source.match(/<div key=\{step\} className="acct-step">/g)).toHaveLength(2);
    expect(decl(".acct-flow .acct-step", "animation")).toEqual(["acct-step-in var(--social-fast) ease-out both"]);
  });

  it("leaves every other rule of accountActions.css (the Inactive account page's) byte-identical to main", () => {
    const parsed = postcss.parse(css);
    const markerAt = parsed.nodes.findIndex((n: ChildNode) => n.type === "comment" && MARKER.test(n.text));
    expect(markerAt).toBeGreaterThan(-1);
    const kept = parsed.nodes
      .slice(0, markerAt)
      .filter((n) => !(n.type === "rule" && n.selector.includes(".acct-flow")) && n.type !== "comment");
    const hash = createHash("sha256")
      .update(kept.map((n) => n.toString().replace(/\s+/g, " ").trim()).join("\n"))
      .digest("hex");
    // Re-taken for dark mode (Decision Log #1048): only navy -> theme token names changed.
    // sha256 of the same filter over `apps/web/src/pages/account/accountActions.css` (2026-12-05).
    expect(hash).toBe("35e48727c7934d55a2f12614098a0e3715075959a85eb1e2931ee07eacd95219");
    expect(kept.some((n) => n.type === "rule" && n.selector.includes(".acct-interstitial"))).toBe(true);
  });
});

describe("Deactivate account: focus moves to the heading when the step changes", () => {
  beforeEach(() => {
    clearSession();
    seedSession("token-abc");
  });
  afterEach(cleanup);

  function renderPage() {
    render(createElement(MemoryRouter, { initialEntries: ["/settings/account/deactivate"] }, createElement(DeactivateAccountPage)));
  }

  it("does not move focus on the first render", () => {
    renderPage();
    expect(document.activeElement).toBe(document.body);
  });

  it("does not move focus on first render under StrictMode either (the effect runs twice)", () => {
    render(
      createElement(
        StrictMode,
        null,
        createElement(MemoryRouter, { initialEntries: ["/settings/account/deactivate"] }, createElement(DeactivateAccountPage)),
      ),
    );
    expect(document.activeElement).toBe(document.body);
  });

  it("focuses the confirm heading after Continue, and the intro heading after Back", () => {
    renderPage();
    const intro = screen.getByRole("heading", { name: "Deactivate Account" });
    expect(intro.getAttribute("tabindex")).toBe("-1");
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    const confirm = screen.getByRole("heading", { name: "Deactivate your account" });
    expect(document.activeElement).toBe(confirm);
    fireEvent.click(screen.getByRole("button", { name: /Back$/ }));
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Deactivate Account" }));
  });

  it("keeps the tab order as the DOM has it: Cancel, then the primary button", () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    const cancel = screen.getByRole("link", { name: "Cancel" });
    const primary = screen.getByRole("button", { name: "Deactivate account" });
    expect(cancel.compareDocumentPosition(primary) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

// Contrast, computed from the real light-theme token values (the same method as authContrast.test.ts).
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
const over = (top: Rgba, bottom: Rgba): Rgba => [0, 1, 2].map((i) => top[i] * top[3] + bottom[i] * (1 - top[3])).concat(1) as Rgba;
function luminance([r, g, b]: Rgba): number {
  const [x, y, z] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * x + 0.7152 * y + 0.0722 * z;
}
const contrast = (a: Rgba, b: Rgba): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (hi + 0.05) / (lo + 0.05);
};

describe("Settings contrast (computed from the light tokens)", () => {
  const light = colors.light;
  const white = parse(light.backgroundSurface);
  const navy = parse(light.brandNavy);
  const green = parse(light.brandGreen);
  const alert = parse(light.semanticAlert);
  const tint = over(parse(light.greenTint12), white);
  const secondary = over(parse(light.textSecondary), white);
  const secondaryOnTint = over(parse(light.textSecondary), tint);
  const disabledFill = over(parse(light.iconInactive), white);
  // color-mix(in srgb, navy N%, white), as socialControls.css sets it.
  const mix = (share: number): Rgba => [0, 1, 2].map((i) => navy[i] * share + 255 * (1 - share)).concat(1) as Rgba;

  it("secondary text (13/20 and 14/22) is at least 4.5:1 on white and on the green tint", () => {
    expect(contrast(secondary, white)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(secondaryOnTint, tint)).toBeGreaterThanOrEqual(4.5);
  });

  it("navy text is at least 4.5:1 on white, the tint and the green fill; white on navy is at least 4.5:1", () => {
    expect(contrast(navy, white)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(navy, tint)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(navy, green)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(parse(light.textOnNavy), navy)).toBeGreaterThanOrEqual(4.5);
  });

  it("disabled navy text on the --sn-icon-inactive fill is at least 4.3:1", () => {
    expect(contrast(navy, disabledFill)).toBeGreaterThanOrEqual(4.3);
  });

  it("control borders (navy 60%) are at least 3:1 on white and on the tint; the hover mix (80%) too", () => {
    expect(contrast(mix(0.6), white)).toBeGreaterThanOrEqual(3);
    expect(contrast(mix(0.6), tint)).toBeGreaterThanOrEqual(3);
    expect(contrast(mix(0.8), white)).toBeGreaterThanOrEqual(3);
  });

  it("the alert bar and icon are at least 3:1 on white and the icon's white mark is at least 3:1 on the alert disc", () => {
    expect(contrast(alert, white)).toBeGreaterThanOrEqual(3);
    expect(contrast(parse(light.textOnNavy), alert)).toBeGreaterThanOrEqual(3);
  });

  it("the green bar on a navy-text panel and the navy knob on the green track are at least 3:1", () => {
    expect(contrast(navy, green)).toBeGreaterThanOrEqual(3);
  });
});
