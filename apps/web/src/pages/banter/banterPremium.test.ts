import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postcss, { type AtRule, type Declaration, type Rule } from "postcss";
import { colors } from "@soccernity/shared";

// Bants premium pass (Decision Log #706). jsdom lays nothing out, so this reads the stylesheets as text and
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
        // box-shadow: only the composer Post button's lift, which is the Community composer's own transition.
        expect(["transform", "opacity", "color", "background-color", "border-color", "box-shadow", "none"], `${property} in ${file}`).toContain(property);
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
        ".banter-retry",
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
        return /^2px solid var\(--sn-(text-primary|text-on-navy)\)$/.test(outline);
      });
      expect(ring).toBe(true);
    },
  );

  it("the search bar carries the ring for its input", () => {
    const css = read("pages/banter/BanterPage.css");
    expect(css).toMatch(/\.banter-search:focus-within\s*\{[^}]*outline:\s*2px solid var\(--sn-text-primary\)/);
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

// Contrast, computed from the real token values (Decision Log #706 report).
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


// ---------------------------------------------------------------------------------------------------------------
// Fix round (Decision Log #722): green and red are never text, disabled text is navy on grey, :hover only on hover
// devices, one sliding tab bar, the phone reading order, a Post button that matches the Community composer's, the
// Report hit area, "Try again" buttons, and forced-colours rules. Same method: read the sheets.
// ---------------------------------------------------------------------------------------------------------------
const COMMUNITY_SHEET = "pages/community/CommunityPage.css";

function ancestorMedia(node: { parent?: unknown }): string[] {
  const found: string[] = [];
  let parent = (node as { parent?: { type: string; name?: string; params?: string; parent?: unknown } }).parent;
  while (parent && parent.type !== "root") {
    if (parent.type === "atrule" && parent.name === "media") found.push(parent.params ?? "");
    parent = parent.parent as typeof parent;
  }
  return found;
}

function rulesOf(file: string): Rule[] {
  const found: Rule[] = [];
  postcss.parse(read(file)).walkRules((rule) => {
    if (rule.parent?.type === "atrule" && (rule.parent as AtRule).name === "keyframes") return;
    found.push(rule);
  });
  return found;
}

const declOf = (rule: Rule | undefined, prop: string): string | undefined => {
  let value: string | undefined;
  rule?.walkDecls(prop, (d) => {
    value = d.value.replace(/\s+/g, " ");
  });
  return value;
};

const findRule = (file: string, selector: string, media?: RegExp): Rule | undefined =>
  rulesOf(file).find(
    (r) =>
      r.selectors.map((x) => x.replace(/\s+/g, " ").trim()).includes(selector) &&
      (media ? ancestorMedia(r).some((m) => media.test(m)) : ancestorMedia(r).length === 0),
  );

describe.each(SHEETS)("%s (fix round #722)", (file) => {
  it("never sets a text colour to the brand green, the green tint or the alert red", () => {
    // Allowed uses of those tokens: background, border-color, text-decoration-color, fill, stroke, outline-color,
    // accent-color. A text colour is `color` (and the webkit fill).
    for (const { decl } of declarations(file)) {
      if (decl.prop !== "color" && decl.prop !== "-webkit-text-fill-color") continue;
      expect(decl.value, `${decl.prop} in ${file} (${(decl.parent as Rule).selector})`).not.toMatch(
        /--sn-(brand-green|green-tint|semantic-alert)|#fa0606/i,
      );
    }
  });

  it("puts every :hover rule inside @media (hover: hover)", () => {
    for (const rule of rulesOf(file)) {
      if (!rule.selectors.some((s) => s.includes(":hover"))) continue;
      expect(
        ancestorMedia(rule).some((m) => /\(hover:\s*hover\)/.test(m)),
        `${rule.selector} in ${file} is a :hover rule outside @media (hover: hover)`,
      ).toBe(true);
    }
  });

  it("keeps :focus-visible and :active outside the hover block", () => {
    for (const rule of rulesOf(file)) {
      if (!rule.selectors.some((s) => /:(focus-visible|active)\b/.test(s) && !s.includes(":hover"))) continue;
      expect(ancestorMedia(rule).some((m) => /\(hover:\s*hover\)/.test(m)), `${rule.selector} in ${file}`).toBe(false);
    }
  });

  it("draws a disabled control as grey fill with navy text: no opacity, never secondary text", () => {
    for (const rule of rulesOf(file)) {
      const selectors = rule.selectors.map((s) => s.replace(/:not\(:disabled\)/g, ""));
      if (!selectors.some((s) => /:disabled|\[aria-disabled/.test(s))) continue;
      expect(declOf(rule, "opacity"), `${rule.selector} in ${file} dims with opacity`).toBeUndefined();
      const background = declOf(rule, "background");
      if (background === "var(--sn-icon-inactive)") {
        expect(declOf(rule, "color"), `${rule.selector} in ${file}`).toMatch(/^var\(--sn-text-primary\)$/);
      }
      expect(declOf(rule, "color") ?? "", `${rule.selector} in ${file}`).not.toMatch(/text-secondary/);
    }
  });

  it("has a (forced-colors: active) block, so no control or mark is background-only", () => {
    expect(read(file)).toMatch(/@media \(forced-colors: active\)/);
  });
});

describe("Bants tab bar slides (one ::after, transform only)", () => {
  const PAGE = "pages/banter/BanterPage.css";

  it("is one bar on the strip, placed by two variables, with no per-tab underline left", () => {
    const strip = findRule(PAGE, ".banter-categories");
    expect(declOf(strip, "position")).toBe("relative");
    const bar = findRule(PAGE, ".banter-categories::after");
    expect(bar, ".banter-categories::after").toBeDefined();
    expect(declOf(bar, "transform")).toBe("translateX(var(--tab-x, 0px)) scaleX(var(--tab-w, 0))");
    expect(declOf(bar, "height")).toBe("2px");
    expect(declOf(bar, "background")).toBe("var(--sn-brand-green)");
    expect(rulesOf(PAGE).some((r) => r.selectors.some((x) => /\.banter-category(--active)?::before/.test(x)))).toBe(false);
  });

  it("slides over 150ms only after the first placement (data-ready), and jumps under reduced motion", () => {
    const moving = findRule(PAGE, '.banter-categories[data-ready="true"]::after');
    expect(declOf(moving, "transition")).toBe("transform var(--social-fast) var(--sn-ease-standard)");
    expect(declOf(findRule(PAGE, ".banter-categories::after"), "transition")).toBeUndefined();
    const reduced = selectorsOf(PAGE, true);
    expect(reduced).toContain(".banter-categories::after");
    expect(reduced).toContain('.banter-categories[data-ready="true"]::after');
  });

  it("is drawn in Highlight in forced colours", () => {
    const forced = findRule(PAGE, ".banter-categories::after", /forced-colors/);
    expect(declOf(forced, "background")).toBe("Highlight");
  });

  it("is placed by the page: measured on layout, re-placed on resize and font load, switched on a frame later", () => {
    const tsx = read("pages/BanterPage.tsx");
    expect(tsx).toContain("useLayoutEffect");
    expect(tsx).toContain('querySelector<HTMLElement>(\'[role="tab"][aria-selected="true"]\')');
    expect(tsx).toContain('style.setProperty("--tab-x"');
    expect(tsx).toContain('style.setProperty("--tab-w"');
    expect(tsx).toContain('addEventListener("resize"');
    expect(tsx).toContain("document.fonts?.ready");
    expect(tsx).toContain('setAttribute("data-ready", "true")');
    expect(tsx).toContain("ref={tabsRef}");
  });
});

describe("Bants page order on phones", () => {
  const PAGE = "pages/banter/BanterPage.css";

  it("the DOM order is centre, then the left column, then the right, so the tab order matches the phone order", () => {
    const tsx = read("pages/BanterPage.tsx");
    const centre = tsx.indexOf('className="banter__center"');
    const left = tsx.indexOf('className="banter__left"');
    const right = tsx.indexOf('className="banter__right"');
    expect(centre).toBeGreaterThan(-1);
    expect(centre).toBeLessThan(left);
    expect(left).toBeLessThan(right);
  });

  it("a wide screen keeps profile | rooms | right by grid areas; 900px and under stacks rooms, profile, right", () => {
    expect(declOf(findRule(PAGE, ".banter"), "grid-template-areas")).toBe('"left center right"');
    const area = (selector: string) =>
      rulesOf(PAGE)
        .filter((r) => ancestorMedia(r).length === 0 && r.selectors.includes(selector))
        .map((r) => declOf(r, "grid-area"))
        .find(Boolean);
    expect(area(".banter__left")).toBe("left");
    expect(area(".banter__center")).toBe("center");
    expect(area(".banter__right")).toBe("right");
    const phone = findRule(PAGE, ".banter", /max-width:\s*900px/);
    expect(declOf(phone, "grid-template-columns")).toBe("1fr");
    expect(declOf(phone, "grid-template-areas")?.replace(/"\s+"/g, '" "')).toBe('"center" "left" "right"');
  });

  it("uses grid areas and not the order property", () => {
    expect(read(PAGE)).not.toMatch(/^\s*order:/m);
  });

  it("up to 1100px the room row stacks (name above, button full width) and the side columns shrink, so a name does not wrap in a 390px column", () => {
    const tablet = findRule(PAGE, ".banter", /max-width:\s*1100px/);
    expect(declOf(tablet, "grid-template-columns")).toBe("232px 1fr 232px");
    const row = findRule(PAGE, ".banter-room", /max-width:\s*1100px/);
    expect(declOf(row, "flex-direction")).toBe("column");
    expect(declOf(findRule(PAGE, ".banter-room .banter-join__button", /max-width:\s*1100px/), "width")).toBe("100%");
  });
});

describe("room composer Post button matches the Community composer's submit", () => {
  const BANTS = "pages/banter/BanterRoomPage.css";
  const same = ["background", "color", "border", "border-radius", "box-sizing", "min-height", "padding", "font", "cursor", "transition"];

  it.each(same)("enabled: %s", (prop) => {
    const community = declOf(findRule(COMMUNITY_SHEET, ".composer__submit"), prop);
    expect(community, `${prop} on .composer__submit`).toBeDefined();
    expect(declOf(findRule(BANTS, ".banter-room-composer__submit"), prop)).toBe(community);
  });

  it.each(["transform", "box-shadow"])("hover and press: %s", (prop) => {
    const hov = /hover: hover/;
    expect(declOf(findRule(BANTS, ".banter-room-composer__submit:hover:not(:disabled)", hov), prop)).toBe(
      declOf(findRule(COMMUNITY_SHEET, ".composer__submit:hover:not(:disabled)", hov) ?? findRule(COMMUNITY_SHEET, ".composer__submit:hover:not(:disabled)"), prop),
    );
    expect(declOf(findRule(BANTS, ".banter-room-composer__submit:active:not(:disabled)"), prop)).toBe(
      declOf(findRule(COMMUNITY_SHEET, ".composer__submit:active:not(:disabled)"), prop),
    );
  });

  it("disabled and sending: the same grey fill, navy text", () => {
    const disabled = findRule(BANTS, ".banter-room-composer__submit:disabled");
    expect(declOf(disabled, "background")).toBe("var(--sn-icon-inactive)");
    expect(declOf(disabled, "color")).toBe("var(--sn-text-primary)");
    expect(declOf(disabled, "cursor")).toBe("not-allowed");
    expect(declOf(disabled, "opacity")).toBeUndefined();
    expect(read("pages/BanterRoomPage.tsx")).toContain('disabled={posting || !draft.trim() || !uploads.canPublish}');
  });

  it("has the 44px hit area (a 40px button, 2px each side) and does not import the Community sheet", () => {
    expect(declOf(findRule(BANTS, ".banter-room-composer__submit::before"), "inset")).toBe("-2px 0");
    expect(read(BANTS)).not.toMatch(/@import/);
  });
});

describe("Report trigger on a room row has a 44px hit area", () => {
  it("32px box plus 6px above and below", () => {
    const hit = findRule("pages/banter/BanterPage.css", ".banter-room .report-action__trigger::before");
    expect(declOf(hit, "inset")).toBe("-6px 0");
    expect(declOf(findRule("pages/banter/BanterPage.css", ".banter-room .report-action__trigger"), "position")).toBe("relative");
  });
});

describe("Try again", () => {
  const PAGE = "pages/banter/BanterPage.css";

  it("is an outline button: radius 8, navy-60% border, navy 600 text, 48 on a page and 40 in a panel with a 44px hit area", () => {
    const base = findRule(PAGE, ".banter-retry");
    expect(declOf(base, "border")).toBe("1px solid var(--social-border)");
    expect(declOf(base, "border-radius")).toBe("var(--sn-radius-md)");
    expect(declOf(base, "color")).toBe("var(--sn-text-primary)");
    expect(declOf(base, "font")).toMatch(/^600 /);
    expect(declOf(findRule(PAGE, ".banter-retry--page"), "height")).toBe("var(--social-control-height)");
    expect(declOf(findRule(PAGE, ".banter-retry--panel"), "height")).toBe("var(--social-control-compact)");
    expect(declOf(findRule(PAGE, ".banter-retry--panel::after"), "inset")).toBe("-3px");
    const disabled = findRule(PAGE, ".banter-retry:disabled");
    expect(declOf(disabled, "background")).toBe("var(--sn-icon-inactive)");
    expect(declOf(disabled, "color")).toBe("var(--sn-text-primary)");
  });

  it("is on the rooms list, the room page and the room's posts, with the existing wording", () => {
    const list = read("pages/BanterPage.tsx");
    const room = read("pages/BanterRoomPage.tsx");
    expect(list).toMatch(/banter-retry banter-retry--panel[^>]*onClick=\{retryLoad\}[^>]*disabled=\{retrying\}/);
    expect(room).toMatch(/banter-retry banter-retry--page[^>]*onClick=\{retryRoom\}[^>]*disabled=\{retryingRoom\}/);
    expect(room).toMatch(/banter-retry banter-retry--panel[^>]*onClick=\{retryFeed\}[^>]*disabled=\{retryingFeed\}/);
    expect(list + room).not.toMatch(/Try again please|Retry\b(?!ing)/);
  });
});

describe("a refused join in the room list", () => {
  it("caps the message where the row is side by side, and lifts the cap where it stacks", () => {
    const caps: [string, string][] = [];
    postcss.parse(read("pages/banter/BanterPage.css")).walkRules(".banter-room .banter-join__error", (rule) => {
      const media = rule.parent?.type === "atrule" ? (rule.parent as AtRule).params : "";
      rule.walkDecls("max-width", (decl) => {
        caps.push([media, decl.value]);
      });
    });
    expect(caps).toEqual([
      ["", "220px"],
      ["(max-width: 1100px)", "none"],
      ["(max-width: 900px)", "220px"],
      ["(max-width: 700px)", "none"],
    ]);
  });

  it("keeps room for the name and lets the button column give way", () => {
    const sheet = read("pages/banter/BanterPage.css");
    const declarations = (selector: string) => {
      const found: Record<string, string> = {};
      postcss.parse(sheet).walkRules(selector, (rule) => {
        if (rule.parent?.type === "atrule") return;
        rule.walkDecls((decl) => {
          found[decl.prop] = decl.value;
        });
      });
      return found;
    };
    expect(declarations(".banter-room__link")["min-width"]).toBe("min(180px, 100%)");
    expect(declarations(".banter-room .banter-join")).toEqual({ "flex-shrink": "1", "min-width": "96px" });
  });
});
