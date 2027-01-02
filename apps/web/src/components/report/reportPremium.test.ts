import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postcss, { type AtRule, type Declaration, type Root, type Rule } from "postcss";
import { colors } from "@soccernity/shared";

// Report premium pass (Decision Log #822, the Report dialog, the shared report fields, the message context step
// and the public Report page). jsdom lays nothing out, so this reads the stylesheet text: tokens only, the radius
// scale, nothing under 12px, a reduced-motion block for every transition and animation, a :focus-visible rule per
// interactive class, every :hover inside (hover: hover), and the load order of the shared control sheet. Measured
// sizes are in docs/web-report-premium-report.md; this guards the declarations that produce them.
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, "..", "..");
const read = (file: string) => readFileSync(file, "utf8");
const strip = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

interface Sheet {
  name: string;
  file: string;
  root: Root;
  css: string;
}

const FILES: Array<[string, string]> = [
  ["ReportAction.css", path.join(SRC, "pages", "community", "ReportAction.css")],
  ["ReportFields.css", path.join(HERE, "ReportFields.css")],
  ["ReportContextStep.css", path.join(HERE, "ReportContextStep.css")],
  ["ReportPage.css", path.join(SRC, "pages", "ReportPage.css")],
];

// ReportAction.css also holds the trigger and the target menu, which the social fixes round restyled and this pass
// does not touch: only its dialog section (from the "Report dialog" comment to the end) is read here.
const DIALOG_MARK = "/* --- Report dialog (B-284";
const SHEETS: Sheet[] = FILES.map(([name, file]) => {
  let css = read(file);
  if (name === "ReportAction.css") css = css.slice(css.indexOf(DIALOG_MARK));
  return { name, file, css, root: postcss.parse(css) };
});
const sheet = (name: string) => SHEETS.find((s) => s.name === name) as Sheet;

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

const isInside = (node: { parent?: unknown }, test: (media: AtRule) => boolean): boolean => {
  let parent = node.parent as AtRule | undefined;
  while (parent) {
    if (parent.type === "atrule" && parent.name === "media" && test(parent)) return true;
    parent = parent.parent as AtRule | undefined;
  }
  return false;
};
const inReduced = (n: { parent?: unknown }) => isInside(n, (m) => /prefers-reduced-motion:\s*reduce/.test(m.params));
const inHover = (n: { parent?: unknown }) => isInside(n, (m) => /hover:\s*hover/.test(m.params));
const inForced = (n: { parent?: unknown }) => isInside(n, (m) => /forced-colors:\s*active/.test(m.params));
const inMedia = (n: { parent?: unknown }) => isInside(n, () => true);
const selectorsOf = (rule: Rule) => rule.selector.split(",").map((s) => s.trim());
// The last declaration wins, as in the cascade.
const declValue = (rule: Rule | undefined, prop: string) =>
  [...(rule?.nodes ?? [])].reverse().find((n): n is Declaration => n.type === "decl" && n.prop === prop)?.value;
// Every base rule (not in any media query) whose selector list names the selector, merged in source order: a
// class set by a grouped rule and again by its own rule reads as one. `selector` is the first match's own list.
const ruleFor = (name: string, selector: string) => {
  const found = rules(sheet(name).root).filter((r) => selectorsOf(r).includes(selector) && !inMedia(r));
  if (found.length === 0) return undefined;
  return { selector: found[0].selector, nodes: found.flatMap((r) => r.nodes) } as unknown as Rule;
};
const mediaRuleFor = (name: string, selector: string, test: (media: AtRule) => boolean) =>
  rules(sheet(name).root).find((r) => selectorsOf(r).includes(selector) && isInside(r, test));

const ALLOWED_RADIUS = new Set([
  "var(--sn-radius-sm)",
  "var(--sn-radius-md)",
  "var(--sn-radius-lg)",
  "var(--sn-radius-xl)",
  "var(--sn-radius-full)",
  "50%",
]);

// System colour keywords are allowed only inside @media (forced-colors: active).
const SYSTEM_COLOURS = /\b(Highlight|HighlightText|CanvasText|ButtonText|ButtonFace|GrayText)\b/;

describe.each(SHEETS)("$name", ({ name, css, root }) => {
  it("is valid CSS with balanced braces and never @imports the shared sheet", () => {
    expect(() => postcss.parse(css)).not.toThrow();
    let depth = 0;
    for (const char of strip(css)) {
      if (char === "{") depth += 1;
      if (char === "}") depth -= 1;
      expect(depth).toBeGreaterThanOrEqual(0);
    }
    expect(depth).toBe(0);
    expect(strip(css)).not.toContain("@import");
  });

  it("takes every colour from tokens: no hex, rgb(), hsl(), color-mix(), white or black", () => {
    expect(strip(css)).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|color-mix\(|:\s*(white|black|#fff)\b/i);
    for (const decl of decls(root)) {
      if (!SYSTEM_COLOURS.test(decl.value)) continue;
      expect(inForced(decl), `${name}: ${decl}`).toBe(true);
    }
  });

  it("keeps to the radius scale: tokens and 50% only", () => {
    const radii = decls(root).filter((d) => d.prop === "border-radius");
    expect(radii.length).toBeGreaterThan(0);
    for (const radius of radii) expect(ALLOWED_RADIUS.has(radius.value), `${name}: ${radius}`).toBe(true);
  });

  it("uses the foundations type scale and font stacks, and no font under 12px", () => {
    expect(strip(css)).not.toMatch(/"Inter"|"Montserrat"|sans-serif/);
    for (const decl of decls(root).filter((d) => d.prop === "font" || d.prop === "font-size")) {
      const size = decl.prop === "font" ? decl.value.split(/\s+/)[1] : decl.value;
      // Every size is a scale token (the scale's smallest is the 12px caption); a literal size is a failure.
      expect(size, `${name}: ${decl}`).toMatch(/^var\(--sn-text-(caption|body-sm|body|body-lg|title-sm|title)-size\)$/);
    }
    for (const decl of decls(root).filter((d) => d.prop === "font" || d.prop === "font-family")) {
      expect(decl.value, `${name}: ${decl}`).toMatch(/var\(--sn-font-(ui|display)\)|^inherit$/);
    }
  });

  it("sets no text colour of brand green or alert red (green and red are marks, never words)", () => {
    for (const decl of decls(root)) {
      if (decl.prop !== "color") continue;
      expect(decl.value, `${name}: ${decl}`).not.toMatch(/--sn-brand-green|--sn-semantic-alert/);
    }
  });

  it("puts every :hover rule inside @media (hover: hover)", () => {
    for (const rule of rules(root)) {
      if (!rule.selector.includes(":hover")) continue;
      expect(inHover(rule), `${name}: ${rule.selector}`).toBe(true);
    }
  });

  it("never removes an outline without giving the same class a :focus-visible ring", () => {
    for (const decl of decls(root)) {
      if (decl.prop !== "outline" && decl.prop !== "outline-style") continue;
      if (!/^(none|0)$/.test(decl.value)) continue;
      const base = /\.[a-z0-9_-]+/i.exec((decl.parent as Rule).selector)?.[0] ?? "";
      const ring = rules(root).some(
        (r) =>
          r.selector.includes(":focus-visible") &&
          r.selector.includes(base) &&
          declValue(r, "outline")?.startsWith("2px solid var(--sn-text-primary)"),
      );
      expect(ring, `${name}: ${(decl.parent as Rule).selector}`).toBe(true);
    }
  });

  it("has a prefers-reduced-motion block that turns off every transition and animation", () => {
    const live = (d: Declaration) => (d.prop === "transition" || d.prop === "animation") && d.value !== "none";
    const motion = decls(root).filter((d) => live(d) && !inReduced(d));
    // ReportPage, ReportFields, ReportContextStep and the dialog all move something.
    expect(motion.length).toBeGreaterThan(0);
    const off = new Map<string, Set<string>>();
    for (const rule of rules(root).filter(inReduced)) {
      for (const d of rule.nodes.filter((n): n is Declaration => n.type === "decl")) {
        if ((d.prop === "transition" || d.prop === "animation") && d.value === "none") {
          const set = off.get(d.prop) ?? new Set<string>();
          selectorsOf(rule).forEach((s) => set.add(s));
          off.set(d.prop, set);
        }
      }
    }
    for (const d of motion) {
      const rule = d.parent as Rule;
      for (const selector of selectorsOf(rule)) {
        expect(off.get(d.prop)?.has(selector), `${name}: ${selector} (${d.prop})`).toBe(true);
      }
    }
  });

  it("transitions only colour, border-colour, shadow, opacity and transform, 150ms from the shared variable", () => {
    for (const decl of decls(root).filter((d) => d.prop === "transition" && d.value !== "none")) {
      const properties = decl.value.split(",").map((part) => part.trim().split(/\s+/)[0]);
      for (const property of properties) {
        expect(["color", "background-color", "border-color", "box-shadow", "opacity", "transform"]).toContain(property);
      }
      expect(decl.value).not.toMatch(/\b\d+m?s\b/);
      expect(decl.value).toContain("var(--social-fast)");
    }
  });

  it("animates only opacity and transform in its keyframes", () => {
    root.walkAtRules("keyframes", (rule) => {
      const props = new Set<string>();
      rule.walkDecls((d) => {
        props.add(d.prop);
      });
      for (const prop of props) expect(["opacity", "transform"], `${name}: ${rule.params}`).toContain(prop);
    });
  });

  it("sets no opacity on anything: a disabled control is the grey fill, not a fade", () => {
    for (const decl of decls(root).filter((d) => d.prop === "opacity" && !inReduced(d))) {
      // Only a keyframe may set opacity.
      expect((decl.parent as { type: string; name?: string }).type === "atrule" || /keyframes/.test(String((decl.parent?.parent as AtRule | undefined)?.name))).toBe(true);
    }
  });
});

const FOCUS: Record<string, string[]> = {
  "ReportAction.css": [".report-dialog__submit", ".report-dialog__cancel"],
  "ReportFields.css": [".report-fields__radio", ".report-fields__textarea"],
  "ReportContextStep.css": [".report-context__check", ".report-context__clear"],
  "ReportPage.css": [".report-page__input", ".report-page__textarea", ".report-page__btn"],
};

describe("focus rings", () => {
  for (const [name, classes] of Object.entries(FOCUS)) {
    it.each(classes)(`${name}: %s has a :focus-visible rule with the navy 2px ring`, (cls) => {
      const focusRules = rules(sheet(name).root).filter(
        (r) => r.selector.replace(/:not\(:focus-visible\)/g, "").includes(":focus-visible") && r.selector.includes(cls),
      );
      expect(focusRules.length, cls).toBeGreaterThan(0);
      expect(focusRules.some((r) => declValue(r, "outline")?.startsWith("2px solid var(--sn-text-primary)")), cls).toBe(true);
      // :focus-visible and :active never sit inside the hover media query.
      for (const r of focusRules) expect(inHover(r)).toBe(false);
    });
  }

  it("the dialog itself (it takes focus on the context step) gets the navy ring for keyboard focus", () => {
    const ring = ruleFor("ReportAction.css", ".report-dialog:focus-visible");
    expect(declValue(ring, "outline")).toBe("2px solid var(--sn-text-primary)");
    expect(declValue(ring, "outline-offset")).toBe("2px");
  });
});

describe("the dialog follows the Blocked users Unblock dialog", () => {
  it("the scrim fades in over --social-fast and keeps its stacking and its clearance from the screen edge", () => {
    const overlay = ruleFor("ReportAction.css", ".report-dialog-overlay");
    expect(declValue(overlay, "animation")).toBe("report-fade-in var(--social-fast) ease both");
    expect(declValue(overlay, "background-color")).toBe("var(--sn-overlay-scrim)");
    expect(declValue(overlay, "z-index")).toBe("100");
    expect(declValue(overlay, "padding")).toBe("24px 16px");
    expect(declValue(overlay, "overflow-y")).toBe("auto");
  });

  it("the card is 440 wide max, radius 16, elevation 2, padding 24, and scrolls inside its own max height", () => {
    const dialog = ruleFor("ReportAction.css", ".report-dialog");
    expect(declValue(dialog, "max-width")).toBe("440px");
    expect(declValue(dialog, "max-height")).toBe("calc(100vh - 48px)");
    expect(declValue(dialog, "overflow-y")).toBe("auto");
    expect(declValue(dialog, "padding")).toBe("24px");
    expect(declValue(dialog, "border-radius")).toBe("var(--sn-radius-xl)");
    expect(declValue(dialog, "box-shadow")).toBe("var(--sn-elevation-2)");
    expect(declValue(dialog, "animation")).toBe("report-dialog-in var(--social-enter) ease both");
  });

  it("enters with a fade and a 4px rise, with its own keyframes (not imported from Settings)", () => {
    const { css } = sheet("ReportAction.css");
    expect(css).toMatch(/@keyframes report-fade-in\s*\{\s*from\s*\{\s*opacity: 0;\s*\}\s*to\s*\{\s*opacity: 1;/);
    expect(css).toMatch(/@keyframes report-dialog-in\s*\{\s*from\s*\{\s*opacity: 0;\s*transform: translateY\(4px\);/);
    expect(css).not.toMatch(/blocked-(fade|dialog)-in/);
  });

  it("the title is Montserrat 600 at 20/28 and the line under it is Inter 400 at 14/22 in the secondary colour", () => {
    const title = ruleFor("ReportAction.css", ".report-dialog__title");
    expect(declValue(title, "font")).toBe("600 var(--sn-text-title-sm-size) / var(--sn-text-title-sm-line) var(--sn-font-display)");
    const subtitle = ruleFor("ReportAction.css", ".report-dialog__subtitle");
    expect(declValue(subtitle, "font")).toBe("400 var(--sn-text-body-size) / var(--sn-text-body-line) var(--sn-font-ui)");
    expect(declValue(subtitle, "color")).toBe("var(--sn-text-secondary)");
  });

  it("an error is Inter 500 body-sm in navy, never red", () => {
    const error = ruleFor("ReportAction.css", ".report-dialog__error");
    expect(declValue(error, "font")).toBe("500 var(--sn-text-body-sm-size) / var(--sn-text-body-sm-line) var(--sn-font-ui)");
    expect(declValue(error, "color")).toBe("var(--sn-text-primary)");
  });

  it("Submit and Cancel are 48 tall on radius 8, side by side with a 12px gap", () => {
    const both = ruleFor("ReportAction.css", ".report-dialog__submit");
    expect(selectorsOf(both as Rule)).toContain(".report-dialog__cancel");
    expect(declValue(both, "height")).toBe("var(--social-control-height)");
    expect(declValue(both, "border-radius")).toBe("var(--sn-radius-md)");
    expect(declValue(both, "font")).toBe("600 var(--sn-text-body-size) / var(--sn-text-body-line) var(--sn-font-ui)");
    expect(declValue(both, "flex")).toMatch(/^1 1 /);
    const row = ruleFor("ReportAction.css", ".report-dialog__buttons");
    expect(declValue(row, "display")).toBe("flex");
    expect(declValue(row, "gap")).toBe("12px");
  });

  it("the button row sticks to the bottom of the card, reaching into its padding, so Submit stays reachable on a short screen", () => {
    const row = ruleFor("ReportAction.css", ".report-dialog__buttons");
    expect(declValue(row, "position")).toBe("sticky");
    expect(declValue(row, "bottom")).toBe("-24px");
    expect(declValue(row, "margin")).toBe("0 -24px -24px");
    expect(declValue(row, "background-color")).toBe("var(--sn-background-surface)");
    expect(declValue(ruleFor("ReportAction.css", ".report-dialog"), "scroll-padding-bottom")).toBe("96px");
    // The error line sticks just above the row (the row is 80 tall, 24 of it inside the card padding), so a failed
    // send is not left below the fold on a phone.
    const error = ruleFor("ReportAction.css", ".report-dialog__error");
    expect(declValue(error, "position")).toBe("sticky");
    expect(declValue(error, "bottom")).toBe("56px");
    expect(declValue(error, "background-color")).toBe("var(--sn-background-surface)");
  });

  it("Submit is the navy fill with --sn-text-on-navy; Cancel is the outline on the navy border", () => {
    const submit = ruleFor("ReportAction.css", ".report-dialog__submit");
    expect(declValue(submit, "background-color")).toBe("var(--sn-button-primary-bg)");
    expect(declValue(submit, "color")).toBe("var(--sn-button-primary-text)");
    const cancel = ruleFor("ReportAction.css", ".report-dialog__cancel");
    expect(declValue(cancel, "border")).toBe("1px solid var(--sn-text-primary)");
    expect(declValue(cancel, "color")).toBe("var(--sn-text-primary)");
    expect(sheet("ReportAction.css").css).not.toMatch(/#fff|no --sn-text-on-navy token/i);
  });

  it("a disabled button is navy text on the inactive fill, not-allowed, with no opacity", () => {
    const disabled = ruleFor("ReportAction.css", ".report-dialog__submit:disabled");
    expect(selectorsOf(disabled as Rule)).toContain(".report-dialog__cancel:disabled");
    expect(declValue(disabled, "background-color")).toBe("var(--sn-icon-inactive)");
    expect(declValue(disabled, "color")).toBe("var(--sn-text-primary)");
    expect(declValue(disabled, "cursor")).toBe("not-allowed");
    expect(declValue(disabled, "opacity")).toBeUndefined();
  });

  it("hover lifts the primary button, press pushes it down 1px, and a forced-colours edge keeps the card drawn", () => {
    const hover = mediaRuleFor("ReportAction.css", ".report-dialog__submit:hover:not(:disabled)", (m) => /hover:\s*hover/.test(m.params));
    expect(declValue(hover, "transform")).toBe("translateY(-1px)");
    expect(declValue(hover, "box-shadow")).toBe("var(--sn-elevation-2)");
    expect(declValue(ruleFor("ReportAction.css", ".report-dialog__submit:active:not(:disabled)"), "transform")).toBe("translateY(1px)");
    const forced = mediaRuleFor("ReportAction.css", ".report-dialog", (m) => /forced-colors:\s*active/.test(m.params));
    expect(declValue(forced, "border")).toBe("1px solid CanvasText");
  });

  it("reduced motion switches the enter animations and the hover lift off", () => {
    const reduced = mediaRuleFor("ReportAction.css", ".report-dialog", (m) => /prefers-reduced-motion:\s*reduce/.test(m.params));
    expect(declValue(reduced, "animation")).toBe("none");
    expect(selectorsOf(reduced as Rule)).toContain(".report-dialog-overlay");
    const lift = mediaRuleFor("ReportAction.css", ".report-dialog__submit:hover:not(:disabled)", (m) =>
      /hover:\s*hover\)\s*and\s*\(prefers-reduced-motion:\s*reduce/.test(m.params),
    );
    expect(declValue(lift, "transform")).toBe("none");
  });

  it("leaves the trigger and the target menu above the dialog section exactly as the social fixes round left them", () => {
    const whole = read(FILES[0][1]);
    expect(whole).toContain("/* A text button, 32px visible, 44px hit area. Used by Report, Post options, Hide and Unhide. */");
    expect(whole).toContain(".report-action__trigger {");
    expect(whole.indexOf(DIALOG_MARK)).toBeGreaterThan(whole.indexOf(".report-action__trigger {"));
    expect(whole).toMatch(/Report dialog block at the end had its own premium pass \(Decision Log #822/);
  });
});

describe("the shared report fields", () => {
  it("a category row is 48 tall on radius 12 and the card border; the chosen row is the green tint on the control border", () => {
    const row = ruleFor("ReportFields.css", ".report-fields__option");
    expect(declValue(row, "min-height")).toBe("48px");
    expect(declValue(row, "border-radius")).toBe("var(--sn-radius-lg)");
    expect(declValue(row, "border")).toBe("1px solid var(--sn-icon-inactive)");
    const chosen = ruleFor("ReportFields.css", ".report-fields__option--selected");
    expect(declValue(chosen, "background-color")).toBe("var(--sn-green-tint-12)");
    expect(declValue(chosen, "border-color")).toBe("var(--social-border)");
    expect(declValue(ruleFor("ReportFields.css", ".report-fields__option-label"), "color")).toBe("var(--sn-text-primary)");
  });

  it("the radio is a 20px circle with a 2px navy ring and a navy dot, and keeps the focus ring", () => {
    const radio = ruleFor("ReportFields.css", ".report-fields__radio");
    expect(declValue(radio, "width")).toBe("20px");
    expect(declValue(radio, "height")).toBe("20px");
    expect(declValue(radio, "border")).toBe("2px solid var(--sn-text-primary)");
    expect(declValue(ruleFor("ReportFields.css", ".report-fields__radio::before"), "background")).toBe("var(--sn-text-primary)");
  });

  it("legend and labels are Inter 600 body-sm; the textarea is 96 min, radius 8, on the control border, Inter 400 body", () => {
    expect(declValue(ruleFor("ReportFields.css", ".report-fields__legend"), "font")).toBe("600 var(--sn-text-body-sm-size) / var(--sn-text-body-sm-line) var(--sn-font-ui)");
    expect(declValue(ruleFor("ReportFields.css", ".report-fields__label"), "font")).toBe("600 var(--sn-text-body-sm-size) / var(--sn-text-body-sm-line) var(--sn-font-ui)");
    const area = ruleFor("ReportFields.css", ".report-fields__textarea");
    expect(declValue(area, "min-height")).toBe("96px");
    expect(declValue(area, "border-radius")).toBe("var(--sn-radius-md)");
    expect(declValue(area, "border")).toBe("1px solid var(--social-border)");
    expect(declValue(area, "font")).toBe("400 var(--sn-text-body-size) / var(--sn-text-body-line) var(--sn-font-ui)");
    // The focus ring is the one the form always had.
    const focus = ruleFor("ReportFields.css", ".report-fields__textarea:focus-visible");
    expect(declValue(focus, "outline")).toBe("2px solid var(--sn-text-primary)");
    expect(declValue(focus, "outline-offset")).toBe("1px");
  });

  it("the hint and the counter are never under 12px", () => {
    expect(declValue(ruleFor("ReportFields.css", ".report-fields__hint"), "font")).toMatch(/var\(--sn-text-body-sm-size\)/);
    expect(declValue(ruleFor("ReportFields.css", ".report-fields__counter"), "font")).toMatch(/var\(--sn-text-caption-size\)/);
  });

  it("a sending form keeps its look: no opacity on the rows, the textarea takes the grey fill", () => {
    for (const rule of rules(sheet("ReportFields.css").root)) {
      if (rule.selector.includes(":disabled")) expect(declValue(rule, "opacity"), rule.selector).toBeUndefined();
    }
    const area = ruleFor("ReportFields.css", ".report-fields__textarea:disabled");
    expect(declValue(area, "background-color")).toBe("var(--sn-icon-inactive)");
    expect(declValue(area, "color")).toBe("var(--sn-text-primary)");
  });
});

describe("the message context step", () => {
  it("a message row is a 48 tall tap row on radius 12 that does not shrink inside the scrolling list", () => {
    const row = ruleFor("ReportContextStep.css", ".report-context__row");
    expect(declValue(row, "min-height")).toBe("48px");
    expect(declValue(row, "flex-shrink")).toBe("0");
    expect(declValue(row, "border-radius")).toBe("var(--sn-radius-lg)");
    expect(declValue(row, "border")).toBe("1px solid var(--sn-icon-inactive)");
    const chosen = ruleFor("ReportContextStep.css", ".report-context__row--selected");
    expect(declValue(chosen, "background-color")).toBe("var(--sn-green-tint-12)");
    expect(declValue(chosen, "border-color")).toBe("var(--social-border)");
  });

  it("the reported message keeps its navy edge and its pill, on --sn-text-on-navy (no raw white)", () => {
    expect(declValue(ruleFor("ReportContextStep.css", ".report-context__row--reported"), "border")).toBe("2px solid var(--sn-text-primary)");
    const pill = ruleFor("ReportContextStep.css", ".report-context__pill--reported");
    expect(declValue(pill, "background-color")).toBe("var(--sn-brand-navy)");
    expect(declValue(pill, "color")).toBe("var(--sn-text-on-navy)");
  });

  it("the checkbox is 20px, the pills and times are 12px caption, the counter and limit line 13px body-sm", () => {
    expect(declValue(ruleFor("ReportContextStep.css", ".report-context__check"), "width")).toBe("20px");
    expect(declValue(ruleFor("ReportContextStep.css", ".report-context__pill"), "font")).toMatch(/var\(--sn-text-caption-size\)/);
    expect(declValue(ruleFor("ReportContextStep.css", ".report-context__time"), "font")).toMatch(/var\(--sn-text-caption-size\)/);
    expect(declValue(ruleFor("ReportContextStep.css", ".report-context__count"), "font")).toMatch(/var\(--sn-text-body-sm-size\)/);
    expect(declValue(ruleFor("ReportContextStep.css", ".report-context__limit"), "font")).toMatch(/var\(--sn-text-body-sm-size\)/);
  });

  it("'Include the messages shown' is the dialog's outline button, 40 tall, and takes its own row on a phone", () => {
    const include = ruleFor("ReportContextStep.css", ".report-dialog__cancel.report-context__include");
    expect(declValue(include, "height")).toBe("var(--social-control-compact)");
    expect(declValue(include, "flex")).toBe("none");
    const phone = mediaRuleFor("ReportContextStep.css", ".report-dialog__cancel.report-context__include", (m) => /max-width:\s*480px/.test(m.params));
    expect(declValue(phone, "flex")).toBe("1 1 100%");
  });
});

describe("the public Report page", () => {
  it("the card is radius 16 on the 1px card border, padding 28 and 24 on a phone", () => {
    const card = ruleFor("ReportPage.css", ".report-page__card");
    expect(declValue(card, "border-radius")).toBe("var(--sn-radius-xl)");
    expect(declValue(card, "border")).toBe("1px solid var(--sn-icon-inactive)");
    expect(declValue(card, "padding")).toBe("28px");
    expect(declValue(mediaRuleFor("ReportPage.css", ".report-page__card", (m) => /max-width:\s*560px/.test(m.params)), "padding")).toBe("24px");
  });

  it("keeps the 640 max width; the title is Montserrat 600 at the scale's title size and the lede is body-lg", () => {
    expect(declValue(ruleFor("ReportPage.css", ".report-page"), "max-width")).toBe("640px");
    expect(declValue(ruleFor("ReportPage.css", ".report-page__title"), "font")).toBe("600 var(--sn-text-title-size) / var(--sn-text-title-line) var(--sn-font-display)");
    expect(declValue(ruleFor("ReportPage.css", ".report-page__lede"), "font")).toBe("400 var(--sn-text-body-lg-size) / var(--sn-text-body-lg-line) var(--sn-font-ui)");
  });

  it("fields are 48 tall on radius 8 and the control border (the select too: it carries the input class)", () => {
    const input = ruleFor("ReportPage.css", ".report-page__input");
    expect(declValue(input, "height")).toBe("var(--social-control-height)");
    const shared = rules(sheet("ReportPage.css").root).find((r) => selectorsOf(r).includes(".report-page__input") && declValue(r, "border"));
    expect(declValue(shared, "border")).toBe("1px solid var(--social-border)");
    expect(declValue(shared, "border-radius")).toBe("var(--sn-radius-md)");
    expect(declValue(ruleFor("ReportPage.css", ".report-page__textarea"), "min-height")).toBe("96px");
    expect(declValue(ruleFor("ReportPage.css", ".report-page__label"), "font")).toBe("600 var(--sn-text-body-sm-size) / var(--sn-text-body-sm-line) var(--sn-font-ui)");
  });

  it("the 'involves a child' row is radius 12 with a 20px checkbox", () => {
    expect(declValue(ruleFor("ReportPage.css", ".report-page__checkbox"), "border-radius")).toBe("var(--sn-radius-lg)");
    expect(declValue(ruleFor("ReportPage.css", '.report-page__checkbox input[type="checkbox"]'), "width")).toBe("20px");
  });

  it("the primary button is 48 tall on radius 8, navy on --sn-text-on-navy, and grey-filled when disabled", () => {
    const button = ruleFor("ReportPage.css", ".report-page__btn");
    expect(declValue(button, "height")).toBe("var(--social-control-height)");
    expect(declValue(button, "border-radius")).toBe("var(--sn-radius-md)");
    expect(declValue(ruleFor("ReportPage.css", ".report-page__btn--primary"), "color")).toBe("var(--sn-button-primary-text)");
    const disabled = ruleFor("ReportPage.css", ".report-page__btn:disabled");
    expect(declValue(disabled, "background-color")).toBe("var(--sn-icon-inactive)");
    expect(declValue(disabled, "color")).toBe("var(--sn-text-primary)");
    expect(declValue(disabled, "opacity")).toBeUndefined();
  });

  it("the sent disc is a green fill (never green text) in the same radius system", () => {
    const disc = ruleFor("ReportPage.css", ".report-page__success-disc");
    expect(declValue(disc, "background-color")).toBe("var(--sn-brand-green)");
    expect(declValue(disc, "border-radius")).toBe("var(--sn-radius-full)");
    expect(declValue(disc, "color")).toBe("var(--sn-text-on-green)");
  });
});

describe("load order", () => {
  const importIndex = (source: string, file: string) => source.indexOf(`import "${file}";`);
  const CASES: Array<[string, string, string]> = [
    [path.join(SRC, "pages", "community", "ReportAction.tsx"), "../../styles/socialControls.css", "./ReportAction.css"],
    [path.join(SRC, "pages", "ReportPage.tsx"), "../styles/socialControls.css", "./ReportPage.css"],
  ];
  it.each(CASES)("%s imports socialControls.css before its page sheet", (file, shared, page) => {
    const source = read(file);
    expect(importIndex(source, shared)).toBeGreaterThan(-1);
    expect(importIndex(source, page)).toBeGreaterThan(importIndex(source, shared));
  });

  it("the shared fields and the context step import only their own sheet: the control variables come from their host", () => {
    expect(read(path.join(HERE, "ReportFields.tsx"))).toContain('import "./ReportFields.css";');
    expect(read(path.join(HERE, "ReportContextStep.tsx"))).toContain('import "./ReportContextStep.css";');
  });

  it("leaves the shared sheet exactly as the social round created it", () => {
    const shared = read(path.join(SRC, "styles/socialControls.css"));
    expect(shared).toContain("--social-control-height: 48px;");
    expect(shared).toContain("--social-control-compact: 40px;");
    expect(shared).toContain("--social-border: color-mix(in srgb, var(--sn-brand-navy) 60%, white);");
    expect(shared).toContain("--social-fast: 150ms;");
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

const over = (top: Rgba, bottom: Rgba): Rgba =>
  [0, 1, 2].map((i) => top[i] * top[3] + bottom[i] * (1 - top[3])).concat(1) as Rgba;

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

describe("contrast of the pairs the pass sets (computed from the light tokens)", () => {
  const light = colors.light;
  const white = parse(light.backgroundSurface);
  const navy = parse(light.brandNavy);
  const secondary = over(parse(light.textSecondary), white);
  const inactive = over(parse(light.iconInactive), white);
  const tint = over(parse(light.greenTint12), white);
  // --social-border is color-mix(in srgb, navy 60%, white).
  const fieldBorder = over([navy[0], navy[1], navy[2], 0.6], white);

  it("the disabled button's navy text on the inactive fill is at least 7:1", () => {
    expect(contrast(navy, inactive)).toBeGreaterThanOrEqual(7);
  });

  it("the chosen row's navy text on the green tint is at least 7:1", () => {
    expect(contrast(navy, tint)).toBeGreaterThanOrEqual(7);
  });

  it("the radio's navy ring on white and on the green tint is at least 3:1", () => {
    expect(contrast(navy, white)).toBeGreaterThanOrEqual(3);
    expect(contrast(navy, tint)).toBeGreaterThanOrEqual(3);
  });

  it("the field border on white is at least 3:1 (WCAG 1.4.11)", () => {
    expect(contrast(fieldBorder, white)).toBeGreaterThanOrEqual(3);
  });

  it("the secondary text (the line under the title, the counter) on white is at least 4.5:1", () => {
    expect(contrast(secondary, white)).toBeGreaterThanOrEqual(4.5);
  });

  it("the on-navy text on the navy fill (Submit, the reported pill) is at least 7:1", () => {
    expect(contrast(parse(light.textOnNavy), navy)).toBeGreaterThanOrEqual(7);
  });
});
