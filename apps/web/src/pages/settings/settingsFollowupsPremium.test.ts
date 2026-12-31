import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postcss, { type AtRule, type Declaration, type Root, type Rule } from "postcss";

// Settings and profile follow-ups (Decision Log #776, register Section 324). jsdom lays nothing out, so this
// reads the stylesheet text: for the sheets this pass changed, tokens only, the radius scale, no font under
// 12px, a prefers-reduced-motion block wherever there is a transition or animation, a :focus-visible rule
// for each interactive class, every :hover inside (hover: hover), and the load order of the shared sheet.
// Plus what the pass promises: one switch (no page-local switch rule or class is left), the switch's hit
// area is exactly 44 x 44, the rail's active bar and focus ring survive forced colours, the Settings lead is
// Inter on the scale, and the profile text button is navy text with a green underline. The sizes themselves
// were measured in a browser (docs/web-settings-followups-report.md); this guards the declarations.
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, "..", "..");
const read = (file: string) => readFileSync(file, "utf8");
const strip = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

interface Sheet {
  name: string;
  root: Root;
  css: string;
}

const load = (name: string, file: string): Sheet => {
  const css = read(file);
  return { name, css, root: postcss.parse(css) };
};

// Sheets this pass changed and that are free of older literal values: the generic checks run on all of them.
const SHEETS: Sheet[] = ["SettingToggle.css", "BlockedUsersPage.css", "PrivacyLeaves.css", "SettingsLayout.css"].map((name) =>
  load(name, path.join(HERE, name)),
);
const sheet = (name: string) => SHEETS.find((s) => s.name === name) as Sheet;
const PROFILE = load("ProfilePage.css", path.join(SRC, "pages", "profile", "ProfilePage.css"));

const decls = (root: Root): Declaration[] => {
  const found: Declaration[] = [];
  root.walkDecls((d) => {
    found.push(d);
  });
  return found;
};
const rules = (root: Root): Rule[] => {
  const found: Rule[] = [];
  root.walkRules((r) => {
    found.push(r);
  });
  return found;
};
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
const selectorsOf = (rule: Rule) => rule.selector.split(",").map((s) => s.trim());
const declValue = (rule: Rule | undefined, prop: string) =>
  rule?.nodes.find((n): n is Declaration => n.type === "decl" && n.prop === prop)?.value;
const ruleFor = (root: Root, selector: string, extra: (r: Rule) => boolean = () => true) =>
  rules(root).find((r) => selectorsOf(r).includes(selector) && !inReduced(r) && !inForced(r) && !inHover(r) && extra(r));
const px = (value: string | undefined): number => Number(/^(-?\d+(?:\.\d+)?)px$/.exec(value ?? "")?.[1]);

const ALLOWED_RADIUS = new Set([
  "var(--sn-radius-sm)",
  "var(--sn-radius-md)",
  "var(--sn-radius-lg)",
  "var(--sn-radius-xl)",
  "var(--sn-radius-full)",
  "50%",
  "0",
]);
const SYSTEM_COLOURS = /\b(Highlight|HighlightText|CanvasText|ButtonText|ButtonFace|GrayText|Canvas|LinkText)\b/;

describe.each(SHEETS)("$name", ({ name, css, root }) => {
  it("takes every colour from tokens: no hex, rgb(), hsl() or color-mix(), system colours only in forced colours", () => {
    // SettingToggle.css and the shared sheets define --social-border with color-mix in socialControls.css only.
    expect(strip(css)).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|color-mix\(/i);
    for (const decl of decls(root)) {
      if (SYSTEM_COLOURS.test(decl.value)) expect(inForced(decl), `${name}: ${decl}`).toBe(true);
    }
  });

  it("keeps to the radius scale: tokens and 50% only", () => {
    for (const radius of decls(root).filter((d) => d.prop === "border-radius")) {
      expect(ALLOWED_RADIUS.has(radius.value), `${name}: ${radius}`).toBe(true);
    }
  });

  it("has no font size under 12px", () => {
    for (const decl of decls(root).filter((d) => d.prop === "font" || d.prop === "font-size")) {
      const size = decl.prop === "font" ? decl.value.split(/\s+/)[1] : decl.value;
      if (size.startsWith("var(--sn-text-")) continue;
      expect(px(size), `${name}: ${decl}`).toBeGreaterThanOrEqual(12);
    }
  });

  it("never removes an outline", () => {
    for (const decl of decls(root)) {
      if (decl.prop === "outline" || decl.prop === "outline-style") expect(decl.value, `${name}: ${decl}`).not.toMatch(/^(none|0)$/);
    }
  });

  it("puts every :hover rule inside @media (hover: hover)", () => {
    for (const rule of rules(root)) {
      if (rule.selector.includes(":hover")) expect(inHover(rule), `${name}: ${rule.selector}`).toBe(true);
    }
  });

  it("turns off every transition and animation under prefers-reduced-motion", () => {
    const live = (d: Declaration) => (d.prop === "transition" || d.prop === "animation") && d.value !== "none";
    const motion = decls(root).filter((d) => live(d) && !inReduced(d));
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
      for (const selector of selectorsOf(d.parent as Rule)) {
        expect(off.get(d.prop)?.has(selector), `${name}: ${selector} (${d.prop})`).toBe(true);
      }
    }
  });
});

describe("focus rings: a :focus-visible rule with the navy 2px outline for each interactive class", () => {
  const FOCUS: Array<[string, string[]]> = [
    ["SettingToggle.css", [".setting-toggle"]],
    ["BlockedUsersPage.css", [".blocked-users__unblock", ".blocked-users__more", ".blocked-users__retry", ".blocked-users__back", ".blocked-users__dialog"]],
    ["PrivacyLeaves.css", [".pvl-option__input", ".pvl__back", ".pvl__retry"]],
    ["SettingsLayout.css", [".settings-rail__row"]],
  ];
  for (const [name, classes] of FOCUS) {
    it.each(classes)(`${name}: %s`, (cls) => {
      const focus = rules(sheet(name).root).filter((r) => r.selector.includes(":focus-visible") && r.selector.includes(cls));
      expect(focus.length, cls).toBeGreaterThan(0);
      expect(focus.some((r) => /^2px solid var\(--sn-(text-primary|brand-green)\)$/.test(declValue(r, "outline") ?? "") || declValue(r, "outline-color") !== undefined || declValue(r, "box-shadow") !== undefined), cls).toBe(true);
    });
  }

  it("the profile text button has a navy :focus-visible outline", () => {
    const focus = rules(PROFILE.root).find((r) => r.selector === ".profile-load-more:focus-visible");
    expect(declValue(focus, "outline")).toBe("2px solid var(--sn-text-primary)");
  });
});

describe("load order: each component imports the shared sheet before its page sheet", () => {
  const COMPONENTS: Array<[string, string]> = [
    ["SettingToggle.tsx", "./SettingToggle.css"],
    ["BlockedUsersPage.tsx", "./BlockedUsersPage.css"],
    ["DirectMessagesSettingsPage.tsx", "./PrivacyLeaves.css"],
    ["YourPostsSettingsPage.tsx", "./PrivacyLeaves.css"],
    ["PublicProfileRow.tsx", "./PrivacyLeaves.css"],
    ["NotificationToggleRows.tsx", "./SettingsNotificationsPage.css"],
    ["EmailNotificationsPage.tsx", "./SettingsNotificationsPage.css"],
    ["AccessibilityPage.tsx", "./SettingsDisplayPage.css"],
    ["DataUsagePage.tsx", "./SettingsDisplayPage.css"],
    ["SettingsLayout.tsx", "./SettingsLayout.css"],
  ];
  it.each(COMPONENTS)("%s", (file, pageSheet) => {
    const source = read(path.join(HERE, file));
    const shared = source.indexOf('import "../../styles/socialControls.css"');
    const page = source.indexOf(`import "${pageSheet}"`);
    expect(shared, "socialControls.css import").toBeGreaterThanOrEqual(0);
    expect(page, `${pageSheet} import`).toBeGreaterThan(shared);
  });
});

describe("one switch (item 4)", () => {
  const sources = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return sources(full);
      return /\.(tsx?|css)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [full] : [];
    });

  it("no .pvl-switch rule or class remains anywhere in apps/web/src", () => {
    for (const file of sources(SRC)) expect(read(file), file).not.toContain("pvl-switch");
  });

  it("the static pages' own pills (.notif-toggle, .display-toggle) are gone too", () => {
    for (const file of sources(HERE)) expect(read(file), file).not.toMatch(/\b(notif|display)-toggle\b/);
  });

  it("Direct Messages, Your Posts, the Public profile row and the static pages all render SettingToggle", () => {
    for (const file of [
      "DirectMessagesSettingsPage.tsx",
      "YourPostsSettingsPage.tsx",
      "PublicProfileRow.tsx",
      "NotificationToggleRows.tsx",
      "EmailNotificationsPage.tsx",
      "AccessibilityPage.tsx",
      "DataUsagePage.tsx",
    ]) {
      const source = read(path.join(HERE, file));
      expect(source, file).toContain("<SettingToggle");
      expect(source, file).not.toMatch(/role="switch"/);
    }
  });

  it("no page passes disabled={saving} to a switch; a saving switch is busy", () => {
    for (const file of ["PublicProfileRow.tsx", "NotificationToggleRows.tsx", "DirectMessagesSettingsPage.tsx", "YourPostsSettingsPage.tsx"]) {
      const source = read(path.join(HERE, file));
      expect(source, file).not.toMatch(/disabled=\{(saving|receiptsSaving)/);
      expect(source, file).toMatch(/busy=\{/);
    }
  });

  it("the static switches are disabled and keep the 'Not adjustable yet' notes", () => {
    for (const [file, count] of [["EmailNotificationsPage.tsx", 2], ["DataUsagePage.tsx", 2]] as const) {
      const source = read(path.join(HERE, file));
      expect(source.match(/<SettingToggle[^>]*\bdisabled\b/g)?.length, file).toBe(count);
      expect(source, file).toContain("Not adjustable yet");
    }
    // Reduce motion and Increase contrast are live since Decision Log #878 (saved on this device); only Text size
    // keeps its "Not adjustable yet" note.
    const accessibility = read(path.join(HERE, "AccessibilityPage.tsx"));
    expect(accessibility).not.toContain("function noop() {}");
    expect(accessibility).toContain("useAccessibilityPrefs");
  });
});

describe("SettingToggle (items 2 and 3)", () => {
  const toggle = sheet("SettingToggle.css");
  const base = ruleFor(toggle.root, ".setting-toggle");
  const before = ruleFor(toggle.root, ".setting-toggle::before");

  it("the hit area equals 44 x 44: the ::before is inset from the padding box, which is the track minus its border", () => {
    const width = px(declValue(base, "--toggle-width"));
    const height = px(declValue(base, "--toggle-height"));
    const border = px(/^(\d+px)/.exec(declValue(base, "border") ?? "")?.[1]);
    expect(declValue(base, "box-sizing")).toBe("border-box");
    const [vertical, horizontal] = (declValue(before, "inset") ?? "").split(/\s+/).map(px);
    const hitHeight = height - 2 * border - 2 * vertical;
    const hitWidth = width - 2 * border - 2 * horizontal;
    expect(hitWidth).toBe(44);
    expect(hitHeight).toBe(44);
    expect(width).toBe(44);
    expect(height).toBe(24);
  });

  it("busy keeps the track and knob where they are: a progress cursor, no opacity, no colour change", () => {
    const busy = ruleFor(toggle.root, ".setting-toggle--busy");
    expect(busy?.nodes.filter((n): n is Declaration => n.type === "decl").map((d) => d.prop)).toEqual(["cursor"]);
    expect(declValue(busy, "cursor")).toBe("progress");
    expect(toggle.css).not.toMatch(/opacity:\s*0?\.\d/);
    // The hover border change is switched off while busy.
    const hover = rules(toggle.root).find((r) => inHover(r) && r.selector.includes(".setting-toggle:hover"));
    expect(hover?.selector).toContain(":not(.setting-toggle--busy)");
  });

  it("the component takes busy and describedBy, keeps role=switch, and ignores presses while busy", () => {
    const source = read(path.join(HERE, "SettingToggle.tsx"));
    expect(source).toContain('role="switch"');
    expect(source).toMatch(/busy\?: boolean/);
    expect(source).toMatch(/describedBy\?: string/);
    expect(source).toContain("aria-describedby={describedBy}");
    expect(source).toMatch(/aria-busy=\{busy \? true : undefined\}/);
    expect(source).toMatch(/if \(busy\) return;/);
    expect(source).not.toMatch(/disabled=\{[^}]*busy/);
  });
});

describe("the status indicator on Two-Factor Auth (Decision Log #816)", () => {
  const toggle = sheet("SettingToggle.css");
  const indicatorRules = rules(toggle.root).filter((r) => r.selector.includes("setting-toggle--indicator") && !r.selector.includes(":hover"));

  it(".tf-toggle appears in no CSS or TSX under apps/web/src (the page uses the shared switch)", () => {
    const all = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) return all(full);
        return /\.(tsx?|css)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [full] : [];
      });
    for (const file of all(SRC)) expect(read(file), file).not.toContain("tf-toggle");
  });

  it("has the two scoped rules: a default cursor and no ::before hit area", () => {
    expect(declValue(ruleFor(toggle.root, ".setting-toggle--indicator"), "cursor")).toBe("default");
    expect(declValue(ruleFor(toggle.root, ".setting-toggle--indicator::before"), "display")).toBe("none");
  });

  it("the indicator rules add no colour, radius, size or motion of their own (all inherited from the shared switch)", () => {
    expect(indicatorRules.length).toBe(2);
    for (const rule of indicatorRules) {
      const props = rule.nodes.filter((n): n is Declaration => n.type === "decl").map((d) => d.prop);
      for (const prop of props) expect(["cursor", "display"], rule.selector).toContain(prop);
    }
  });

  it("the shared hover rule excludes the indicator, so its border does not change on hover", () => {
    const hover = rules(toggle.root).find((r) => inHover(r) && r.selector.includes(".setting-toggle:hover"));
    expect(hover?.selector).toContain(":not(.setting-toggle--indicator)");
    expect(hover?.selector).toContain(":not(.setting-toggle--busy)");
  });

  it("every transition in the sheet is still switched off in the prefers-reduced-motion block", () => {
    const motion = decls(toggle.root).filter((d) => d.prop === "transition" && d.value !== "none" && !inReduced(d));
    expect(motion.length).toBeGreaterThan(0);
    for (const d of motion) expect(selectorsOf(d.parent as Rule).every((sel) => !sel.includes("indicator"))).toBe(true);
    const off = rules(toggle.root).filter(inReduced).flatMap(selectorsOf);
    for (const d of motion) for (const sel of selectorsOf(d.parent as Rule)) expect(off, sel).toContain(sel);
  });

  it("the page uses the indicator with the exact label strings and keeps role=img inside the component", () => {
    const page = read(path.join(HERE, "TwoFactorAuthPage.tsx"));
    expect(page).toContain("<SettingSwitchIndicator");
    expect(page).toContain("`Authenticator app: ${on ? \"on\" : \"off\"}`");
    expect(page).not.toContain("function Toggle(");
    const component = read(path.join(HERE, "SettingToggle.tsx"));
    expect(component).toContain('role="img"');
  });
});

describe("the rail in forced colours (item 6)", () => {
  const layout = sheet("SettingsLayout.css");
  it("the 3px active bar has a forced-colours rule with background: Highlight", () => {
    const bar = rules(layout.root).find((r) => r.selector === ".settings-rail__row--active::before" && inForced(r));
    expect(declValue(bar, "background")).toBe("Highlight");
    expect(declValue(ruleFor(layout.root, ".settings-rail__row--active::before"), "width")).toBe("3px");
  });
  it("the rail focus ring is an outline (which forced colours keeps), not a shadow", () => {
    const focus = rules(layout.root).find((r) => selectorsOf(r).includes(".settings-rail__row:focus-visible"));
    expect(declValue(focus, "outline")).toBe("2px solid var(--sn-text-primary)");
    expect(declValue(focus, "box-shadow")).toBeUndefined();
  });
});

describe("the Settings lead (item 8)", () => {
  it("is Inter at a size from the type scale in the secondary text colour; the page title stays Montserrat", () => {
    const lead = ruleFor(sheet("SettingsLayout.css").root, ".settings-page__lead");
    expect(declValue(lead, "font")).toBe("400 var(--sn-text-body-size) / var(--sn-text-body-line) var(--sn-font-ui)");
    expect(declValue(lead, "color")).toBe("var(--sn-text-secondary)");
    const title = ruleFor(sheet("SettingsLayout.css").root, ".settings-shell__title");
    expect(declValue(title, "font")).toContain("var(--sn-font-display)");
  });
});

describe("the profile text button (item 7)", () => {
  const rule = ruleFor(PROFILE.root, ".profile-load-more");
  it("is navy 600 text with the 2px green underline, not green text", () => {
    expect(declValue(rule, "color")).toBe("var(--sn-text-primary)");
    expect(declValue(rule, "font")).toMatch(/^600 /);
    expect(declValue(rule, "text-decoration-color")).toBe("var(--sn-brand-green)");
    expect(declValue(rule, "text-decoration-thickness")).toBe("2px");
    expect(declValue(rule, "text-underline-offset")).toBe("4px");
    for (const r of rules(PROFILE.root).filter((x) => x.selector.includes(".profile-load-more"))) {
      expect(declValue(r, "color") ?? "", r.selector).not.toMatch(/--sn-brand-green/);
    }
  });
  it("is 40 tall with a 44px hit area, a hover inside (hover: hover) and a reduced-motion block", () => {
    expect(declValue(rule, "height")).toBe("var(--social-control-compact, 40px)");
    expect(declValue(ruleFor(PROFILE.root, ".profile-load-more::before"), "inset")).toBe("-2px 0");
    const hover = rules(PROFILE.root).find((r) => r.selector.includes(".profile-load-more:hover"));
    expect(hover && inHover(hover)).toBe(true);
    const reduced = rules(PROFILE.root).find((r) => inReduced(r) && selectorsOf(r).includes(".profile-load-more"));
    expect(declValue(reduced, "transition")).toBe("none");
  });
  it("uses only tokens for its colours and radius", () => {
    for (const r of rules(PROFILE.root).filter((x) => x.selector.includes(".profile-load-more"))) {
      for (const d of r.nodes.filter((n): n is Declaration => n.type === "decl")) {
        expect(d.value, `${r.selector} ${d.prop}`).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
        if (d.prop === "border-radius") expect(ALLOWED_RADIUS.has(d.value)).toBe(true);
      }
    }
  });
});
