import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postcss, { type AtRule, type Declaration, type Rule } from "postcss";
import { colors } from "@soccernity/shared";

// Bants premium pass (Decision Log #705). jsdom lays nothing out, so this reads the stylesheets as text and
// pins what the pass promises: tokens only, the radius scale, the type scale, a reduced-motion block for
// every transition and animation, a focus ring on every interactive class, and the load order of the
// shared control sheet. The real sizes were measured in a browser (docs/web-social-bants-report.md).
const PAGES = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(PAGES, "..");
const read = (file: string) => readFileSync(path.join(SRC, file), "utf8");
const FOUNDATIONS = readFileSync(path.join(SRC, "..", "..", "..", "packages/shared/src/tokens/foundations.css"), "utf8");

const SHEETS = [
  "pages/banter/BanterPage.css",
  "pages/banter/BanterRoomPage.css",
  "pages/banter/BanterRoomControls.css",
  "pages/banter/BanterFilterForm.css",
  "pages/banter/CreateTopicDialog.css",
  "pages/banter/EmojiPicker.css",
];

/** Each component that loads a Bants sheet, with the sheet it loads. */
const IMPORTERS: [string, string][] = [
  ["pages/BanterPage.tsx", "./banter/BanterPage.css"],
  ["pages/BanterRoomPage.tsx", "./banter/BanterPage.css"],
  ["pages/banter/BanterFilterForm.tsx", "./BanterFilterForm.css"],
  ["pages/banter/BanterModal.tsx", "./BanterRoomControls.css"],
  ["pages/banter/CreateTopicDialog.tsx", "./CreateTopicDialog.css"],
  ["pages/banter/EmojiPicker.tsx", "./EmojiPicker.css"],
];

const ALLOWED_RADIUS_LITERALS = new Set(["0", "2px", "4px", "50%", "inherit"]);
const RADIUS_TOKEN = /^var\(--sn-radius-(sm|md|lg|xl|full)\)$/;
const SIZE_TOKEN = /^var\(--sn-text-(caption|body-sm|body|nav|body-lg|lead|title-sm|title|headline|display|hero)-size\)$/;

function declarations(file: string): { decl: Declaration; reduced: boolean }[] {
  const out: { decl: Declaration; reduced: boolean }[] = [];
  postcss.parse(read(file)).walkDecls((decl) => {
    let parent = decl.parent;
    let reduced = false;
    while (parent && parent.type !== "root") {
      if (parent.type === "atrule" && (parent as AtRule).name === "media" && /prefers-reduced-motion/.test((parent as AtRule).params)) {
        reduced = true;
      }
      parent = parent.parent;
    }
    out.push({ decl, reduced });
  });
  return out;
}

/** A selector without its :nth-child() part, so the reduced-motion block can name a row once for all its steps. */
const plain = (selector: string) => selector.replace(/\s+/g, " ").replace(/:nth-child\([^)]*\)/g, "").trim();

function selectorsOf(file: string, inReducedMotion: boolean): string[] {
  const out: string[] = [];
  postcss.parse(read(file)).walkRules((rule: Rule) => {
    if (rule.parent?.type === "atrule" && (rule.parent as AtRule).name === "keyframes") return;
    let parent = rule.parent;
    let reduced = false;
    while (parent && parent.type !== "root") {
      if (parent.type === "atrule" && (parent as AtRule).name === "media" && /prefers-reduced-motion/.test((parent as AtRule).params)) {
        reduced = true;
      }
      parent = parent.parent;
    }
    if (reduced === inReducedMotion) out.push(...rule.selectors.map(plain));
  });
  return out;
}

function tokenPx(name: string): number {
  const match = new RegExp(`--${name}:\\s*(\\d+)px`).exec(FOUNDATIONS);
  if (!match) throw new Error(`no token ${name}`);
  return Number(match[1]);
}

describe.each(SHEETS)("%s", (file) => {
  it("parses and never imports the shared control sheet itself", () => {
    expect(() => postcss.parse(read(file))).not.toThrow();
    const imports: string[] = [];
    postcss.parse(read(file)).walkAtRules("import", (rule) => {
      imports.push(rule.params);
    });
    expect(imports).toEqual([]);
  });

  it("uses tokens for colour: no hex and no rgb() literal", () => {
    for (const { decl } of declarations(file)) {
      expect(decl.value, `${decl.prop} in ${file}`).not.toMatch(/#[0-9a-f]{3,8}\b/i);
      expect(decl.value, `${decl.prop} in ${file}`).not.toMatch(/\brgba?\(|\bhsla?\(/i);
    }
  });

  it("uses only the radius scale (and 0, 2px grab handle, 4px bar corners, 50%)", () => {
    for (const { decl } of declarations(file)) {
      if (decl.prop !== "border-radius") continue;
      const parts = decl.value.split(/\s+(?![^(]*\))/);
      for (const part of parts) {
        expect(RADIUS_TOKEN.test(part) || ALLOWED_RADIUS_LITERALS.has(part), `${part} in ${file}`).toBe(true);
      }
    }
  });

  it("sets text from the type scale: tokens only, none under 12px, Inter or Montserrat tokens only", () => {
    for (const { decl } of declarations(file)) {
      if (decl.prop === "font") {
        // font: <weight> <size>/<line> <family>
        const match = /^(\d{3})\s+(var\(--sn-text-[a-z-]+-size\)|[\d.]+px)\s*\/\s*([^\s]+(?:\s*\([^)]*\))?)\s+(var\(--sn-font-(ui|display)\))$/.exec(
          decl.value.replace(/\s+/g, " "),
        );
        expect(match, `font: ${decl.value} in ${file}`).not.toBeNull();
        expect(SIZE_TOKEN.test(match![2]), `size ${match![2]} in ${file}`).toBe(true);
      }
      if (decl.prop === "font-size") expect(SIZE_TOKEN.test(decl.value), `font-size ${decl.value} in ${file}`).toBe(true);
      if (decl.prop === "font-family") expect(decl.value).toMatch(/^var\(--sn-font-(ui|display)\)$/);
    }
  });

  it("has a prefers-reduced-motion block that names every rule with a transition or animation", () => {
    const motion = declarations(file).filter(
      ({ decl, reduced }) => !reduced && (decl.prop === "transition" || decl.prop === "animation"),
    );
    if (motion.length === 0) return;
    const covered = new Set(selectorsOf(file, true));
    expect(covered.size, `${file} needs a prefers-reduced-motion block`).toBeGreaterThan(0);
    for (const { decl } of motion) {
      const rule = decl.parent as Rule;
      for (const selector of rule.selectors.map(plain)) {
        expect(covered.has(selector), `${selector} (${decl.prop}) in ${file}`).toBe(true);
      }
    }
  });

  it("only transitions transform, opacity, colour and border-colour", () => {
    for (const { decl } of declarations(file)) {
      if (decl.prop !== "transition") continue;
      for (const part of decl.value.split(",")) {
        const property = part.trim().split(/\s+/)[0];
        expect(["transform", "opacity", "color", "background-color", "border-color", "none"], `${property} in ${file}`).toContain(property);
      }
    }
  });
});

describe("no type below 12px in the type scale the sheets use", () => {
  it.each(["caption", "body-sm", "body", "nav", "body-lg", "lead", "title-sm", "title", "headline"])("%s", (name) => {
    expect(tokenPx(`sn-text-${name}-size`)).toBeGreaterThanOrEqual(12);
  });
});

describe("focus ring", () => {
  const FOCUS_TARGETS: [string, string[]][] = [
    [
      "pages/banter/BanterPage.css",
      [
        ".banter-profile__link",
        ".banter-hero__cta",
        ".banter-search__filters",
        ".banter-category",
        ".banter-room__link",
        ".banter-join__button",
        ".banter-load-more",
        ".banter-chip button",
        ".banter-chips__clear",
      ],
    ],
    [
      "pages/banter/BanterFilterForm.css",
      [
        ".banter-filter input",
        ".banter-filter select",
        ".banter-filter__chip",
        ".banter-filter__link",
        ".banter-filter__apply",
        ".banter-filter__clear",
        ".banter-filter-panel__back",
      ],
    ],
    [
      "pages/banter/BanterRoomControls.css",
      [
        ".banter-modal__primary",
        ".banter-modal__secondary",
        ".banter-modal__link",
        ".banter-modal__input",
        ".banter-room-menu__kebab",
        ".banter-room-menu__item",
        ".banter-room-alert__retry",
        ".banter-room-topic-add",
        ".banter-room-page__topic-remove",
        ".banter-topics-pick__chip",
      ],
    ],
    ["pages/banter/CreateTopicDialog.css", [".create-topic__close", ".create-topic__emoji"]],
    ["pages/banter/EmojiPicker.css", [".emoji-picker__cell"]],
    [
      "pages/banter/BanterRoomPage.css",
      [".banter-room-page__back", ".banter-room-composer__input", ".banter-room-composer__submit"],
    ],
  ];

  it.each(FOCUS_TARGETS.flatMap(([file, classes]) => classes.map((cls) => [file, cls] as const)))(
    "%s: %s has a :focus-visible ring",
    (file, cls) => {
      const found: Rule[] = [];
      postcss.parse(read(file)).walkRules((rule) => {
        if (rule.selectors.some((s) => s === `${cls}:focus-visible`)) found.push(rule);
      });
      expect(found.length, `${cls}:focus-visible in ${file}`).toBeGreaterThan(0);
      const ring = found.some((rule) => {
        let outline = "";
        rule.walkDecls("outline", (d) => {
          outline = d.value;
        });
        return /^2px solid var\(--sn-(brand-navy|text-on-navy)\)$/.test(outline);
      });
      expect(ring).toBe(true);
    },
  );

  it("the search bar carries the ring for its input", () => {
    const css = read("pages/banter/BanterPage.css");
    expect(css).toMatch(/\.banter-search:focus-within\s*\{[^}]*outline:\s*2px solid var\(--sn-brand-navy\)/);
  });

  it("nothing removes an outline without a replacement", () => {
    for (const file of SHEETS) {
      postcss.parse(read(file)).walkDecls("outline", (d) => {
        if (d.value !== "none") return;
        // Only the search input, whose bar (:focus-within) carries the ring.
        expect((d.parent as Rule).selector, file).toBe(".banter-search__input");
      });
    }
  });
});

describe("load order: the shared control sheet comes before the page sheet", () => {
  it.each(IMPORTERS)("%s", (file, pageSheet) => {
    const text = read(file);
    const shared = /import "(?:\.\.\/)+styles\/socialControls\.css";/.exec(text);
    expect(shared, `${file} imports socialControls.css`).not.toBeNull();
    const page = text.indexOf(`import "${pageSheet}";`);
    expect(page).toBeGreaterThan(-1);
    expect(shared!.index).toBeLessThan(page);
  });

  it("the shared sheet defines the control values the Bants sheets read", () => {
    const css = read("styles/socialControls.css");
    for (const name of ["control-height: 48px", "control-compact: 40px", "hit: 44px", "fast: 150ms", "enter: 240ms", "stagger: 40ms"]) {
      expect(css).toContain(`--social-${name}`);
    }
    const used = new Set(SHEETS.flatMap((file) => [...read(file).matchAll(/var\((--social-[a-z-]+)\)/g)].map((m) => m[1])));
    for (const name of used) expect(css, name).toContain(`${name}:`);
  });
});

// Contrast, computed from the real token values (Decision Log #705 report).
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
const mix = (a: Rgba, share: number, b: Rgba): Rgba => [0, 1, 2].map((i) => a[i] * share + b[i] * (1 - share)).concat(1) as Rgba;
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

describe("contrast (computed from the light tokens)", () => {
  const light = colors.light;
  const navy = parse(light.brandNavy);
  const white = parse(light.backgroundSurface);
  const tint = over(parse(light.greenTint12), white);
  const inactive = over(parse(light.iconInactive), white);
  const borderShare = Number(/--social-border:\s*color-mix\(in srgb, var\(--sn-brand-navy\) (\d+)%, white\)/.exec(read("styles/socialControls.css"))?.[1]);
  const border = mix(navy, borderShare / 100, white);
  const borderHover = mix(navy, 0.8, white);

  it.each([
    ["navy on white", navy, white],
    ["navy on the green tint", navy, tint],
    ["secondary text on white", over(parse(light.textSecondary), white), white],
    ["secondary text on the green tint", over(parse(light.textSecondary), tint), tint],
    ["primary text on the inactive pill", navy, inactive],
    ["on-navy text on navy", parse(light.textOnNavy), navy],
    ["on-green text on green", parse(light.textOnGreen), parse(light.brandGreen)],
  ] as [string, Rgba, Rgba][])("text: %s is at least 4.5:1", (_name, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ["control border on white", border, white],
    ["control border on the green tint", border, tint],
    ["control border hover on white", borderHover, white],
    ["navy ring on white", navy, white],
    ["on-navy ring on navy", parse(light.textOnNavy), navy],
  ] as [string, Rgba, Rgba][])("non-text: %s is at least 3:1", (_name, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(3);
  });
});
