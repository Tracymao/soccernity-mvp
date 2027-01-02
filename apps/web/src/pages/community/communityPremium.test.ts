import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postcss, { type AtRule, type Declaration, type Rule } from "postcss";
import { colors } from "@soccernity/shared";

// The Community and Post pages' premium pass (Decision Log #703): tokens only, the radius scale, nothing
// under 12px, a reduced-motion block wherever something moves, a focus ring on everything you can tab to,
// and the order the stylesheets load in. jsdom lays nothing out, so these read the CSS text.
const PAGES = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file: string) => readFileSync(path.join(PAGES, file), "utf8");

const SHEETS = [
  "community/CommunityPage.css",
  "PostPage.css",
  "community/MediaUpload.css",
  "community/SensitiveMedia.css",
  "community/ReportAction.css",
  "community/FinalWeekCarousel.css",
  "community/PinnedEntry.css",
];

// The Report dialog (.report-dialog*) is the Report form: a later round, deliberately not restyled here.
const inReportDialog = (decl: Declaration) =>
  (decl.parent as Rule | undefined)?.selector?.includes(".report-dialog") === true;

function declarations(file: string): Declaration[] {
  const found: Declaration[] = [];
  postcss.parse(read(file)).walkDecls((decl) => {
    if (!inReportDialog(decl)) found.push(decl);
  });
  return found;
}

const ALLOWED_RADIUS = /^(var\(--sn-radius-(sm|md|lg|xl|full)\)|50%|0)$/;

describe.each(SHEETS)("%s", (file) => {
  it("parses and has balanced braces", () => {
    expect(() => postcss.parse(read(file))).not.toThrow();
  });

  it("uses no hex or rgb colour literal outside the Report dialog", () => {
    for (const decl of declarations(file)) {
      expect(decl.value, `${file} ${decl.prop}: ${decl.value}`).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
    }
  });

  it("uses only the radius scale", () => {
    for (const decl of declarations(file)) {
      if (decl.prop !== "border-radius") continue;
      for (const part of decl.value.split(/\s+/)) {
        expect(part, `${file}: border-radius ${decl.value}`).toMatch(ALLOWED_RADIUS);
      }
    }
  });

  it("sets no font size under 12px and names no font family outside the tokens", () => {
    for (const decl of declarations(file)) {
      if (decl.prop === "font") {
        for (const m of decl.value.matchAll(/(?:^|\s)(\d+(?:\.\d+)?)px/g)) {
          expect(Number(m[1]), `${file}: font ${decl.value}`).toBeGreaterThanOrEqual(12);
        }
        expect(decl.value, `${file}: font ${decl.value}`).not.toMatch(/"Inter"|"Montserrat"/);
      }
      if (decl.prop === "font-size") {
        const px = decl.value.match(/^(\d+(?:\.\d+)?)px$/);
        if (px) expect(Number(px[1])).toBeGreaterThanOrEqual(12);
      }
    }
  });

  it("moves only transform and opacity in its keyframes", () => {
    postcss.parse(read(file)).walkAtRules("keyframes", (rule: AtRule) => {
      if (rule.params === "quiet-progress-slide") return; // the existing upload bar, unchanged
      rule.walkDecls((decl) => {
        expect(["opacity", "transform"], `${file} @keyframes ${rule.params}`).toContain(decl.prop);
      });
    });
  });

  it("transitions no layout property", () => {
    for (const decl of declarations(file)) {
      if (decl.prop !== "transition" && decl.prop !== "transition-property") continue;
      expect(decl.value, `${file}: ${decl.prop} ${decl.value}`).not.toMatch(
        /\b(all|width|height|top|left|right|bottom|margin|padding|min-height|max-height)\b/,
      );
    }
  });

  it("has a prefers-reduced-motion block wherever something transitions or animates", () => {
    const css = read(file);
    const moves = declarations(file).some((d) => /^(transition|animation)(-|$)/.test(d.prop));
    if (!moves) return;
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
    // Every selector that gains a transition or an animation is switched off in that block.
    const reduced: string[] = [];
    postcss.parse(css).walkAtRules("media", (media: AtRule) => {
      if (!media.params.includes("prefers-reduced-motion")) return;
      media.walkRules((rule) => {
        reduced.push(...rule.selectors);
      });
    });
    postcss.parse(css).walkRules((rule: Rule) => {
      if (rule.parent?.type === "atrule" && (rule.parent as AtRule).name === "keyframes") return;
      if (rule.parent?.type === "atrule" && (rule.parent as AtRule).params.includes("prefers-reduced-motion")) return;
      if (rule.selector.includes(".report-dialog")) return;
      const moving = rule.nodes?.some(
        (n) => n.type === "decl" && /^(transition|animation)$/.test(n.prop) && !/^none$/.test(n.value),
      );
      if (!moving) return;
      if (rule.selector === ".quiet-progress__fill") return; // keeps its own existing reduced-motion rule
      for (const selector of rule.selectors) {
        expect(reduced, `${file}: ${selector} moves but is not switched off under reduced motion`).toContain(selector);
      }
    });
  });
});

// The interactive classes of each sheet each have a :focus-visible rule with the 2px navy ring.
const FOCUS: Record<string, string[]> = {
  "community/CommunityPage.css": [
    ".post__follow",
    ".post__action",
    ".post__author--link",
    ".composer__tab",
    ".composer__textarea",
    ".composer__submit",
    ".comment-form__input",
    ".comment-form__submit",
    ".comments__more",
  ],
  "PostPage.css": [".post-page__back", ".post-page__removed-link"],
  "community/MediaUpload.css": [".media-attach__btn", ".media-item__action", ".media-report__trigger", ".media-report__reason"],
  "community/SensitiveMedia.css": [".sensitive__cover", ".sensitive__hide", ".sensitive__state--button"],
  "community/ReportAction.css": [
    ".report-action__trigger",
    ".report-action__menu-item",
    ".report-action__textarea",
    ".report-action__submit",
    ".report-action__cancel",
  ],
  "community/FinalWeekCarousel.css": [".fwc__arrow", ".fwc__dot", ".fwc__tile-link"],
};

describe("focus ring", () => {
  it.each(Object.entries(FOCUS))("%s", (file, classes) => {
    const rings = new Map<string, Declaration[]>();
    postcss.parse(read(file)).walkRules((rule: Rule) => {
      for (const selector of rule.selectors) {
        if (!selector.endsWith(":focus-visible")) continue;
        const base = selector.slice(0, -":focus-visible".length);
        rings.set(base, [...(rings.get(base) ?? []), ...(rule.nodes?.filter((n): n is Declaration => n.type === "decl") ?? [])]);
      }
    });
    for (const cls of classes) {
      const decls = rings.get(cls);
      expect(decls, `${file}: no :focus-visible rule for ${cls}`).toBeDefined();
      expect(decls?.find((d) => d.prop === "outline")?.value).toBe("2px solid var(--sn-text-primary)");
      expect(decls?.find((d) => d.prop === "outline-offset")?.value).toMatch(/^-?\d+px$/);
    }
  });

  it("never removes an outline without a replacement", () => {
    for (const file of SHEETS) {
      for (const decl of declarations(file)) {
        if (decl.prop !== "outline") continue;
        const selector = (decl.parent as Rule).selector;
        if (/:focus-visible/.test(selector)) continue;
        // `outline: none` is only allowed on the Report dialog itself (programmatic focus target), and that
        // block is skipped above; nothing else may drop its ring.
        expect(decl.value, `${file}: ${selector} { outline: ${decl.value} }`).not.toBe("none");
      }
    }
  });
});

describe("post header on a phone", () => {
  // In one row with Follow and Report the author's name got 2px at 320 and was cut at 390.
  const phone = new Map<string, string>();
  postcss.parse(read("community/CommunityPage.css")).walkAtRules("media", (media: AtRule) => {
    if (media.params !== "(max-width: 560px)") return;
    media.walkRules((rule: Rule) => {
      phone.set(rule.selector, (phone.get(rule.selector) ?? "") + rule.toString());
    });
  });

  it("puts Follow, or your own post's options, on a second row under the name", () => {
    expect(phone.get(".post__head")).toContain("display: grid");
    expect(phone.get(".post__follow")).toContain("grid-row: 2");
    expect(phone.get(".post__identity + .post__report")).toContain("grid-row: 2");
  });

  it("breaks a long username onto another line instead of cutting it", () => {
    expect(phone.get(".post__author")).toContain("white-space: normal");
    expect(phone.get(".post__author")).toContain("overflow-wrap: anywhere");
  });

  it("holds the trigger's room while its menu is open, so the header does not jump", () => {
    expect(phone.get(".post__report")).toContain("min-height: 32px");
    expect(phone.get(".post__follow + .post__report")).toContain("min-width: 57px");
  });
});

describe("control sizes", () => {
  const css = read("community/CommunityPage.css");
  const body = (selector: string) => {
    let text = "";
    postcss.parse(css).walkRules((rule: Rule) => {
      if (rule.selector === selector && rule.parent?.type === "root") text += rule.toString();
    });
    return text;
  };

  it("sets the 48 fields, the 40 inline buttons and the 32 follow pill", () => {
    expect(body(".comment-form__input")).toContain("height: var(--social-control-height)");
    expect(body(".comment-form__submit")).toContain("min-height: var(--social-control-compact)");
    expect(body(".composer__submit")).toContain("min-height: var(--social-control-compact)");
    expect(body(".comments__more")).toContain("min-height: var(--social-control-compact)");
    expect(body(".comments__more--posts")).toContain("min-height: var(--social-control-height)");
    expect(body(".post__action")).toContain("min-height: var(--social-control-compact)");
    expect(body(".post__follow")).toContain("min-height: 32px");
    expect(body(".composer__textarea")).toContain("min-height: 96px");
    expect(body(".composer__tab")).toContain("min-height: 40px");
  });

  it("takes control borders from --social-border and card borders from --sn-icon-inactive", () => {
    for (const selector of [".composer__textarea", ".comment-form__input", ".post__follow", ".comments__more"]) {
      expect(body(selector)).toContain("border: 1px solid var(--social-border)");
    }
    for (const selector of [".post", ".composer"]) {
      expect(body(selector)).toContain("border: 1px solid var(--sn-icon-inactive)");
    }
  });
});

describe("load order", () => {
  // A component that imports both the shared control variables and its sheet imports the variables first
  // (importing socialControls.css from inside a CSS file would inline a late second copy and override the page).
  const COMPONENTS: Record<string, string> = {
    "CommunityPage.tsx": "./community/CommunityPage.css",
    "PostPage.tsx": "./community/CommunityPage.css",
    "community/PinnedEntry.tsx": "./CommunityPage.css",
    "community/PostMedia.tsx": "./MediaUpload.css",
    "community/MediaAttach.tsx": "./MediaUpload.css",
    "community/MediaUploadTray.tsx": "./MediaUpload.css",
    "community/QuietProgress.tsx": "./MediaUpload.css",
    "community/SensitiveMedia.tsx": "./SensitiveMedia.css",
    "community/ReportAction.tsx": "./ReportAction.css",
    "community/OwnPostMenu.tsx": "./ReportAction.css",
    "community/FinalWeekCarousel.tsx": "./FinalWeekCarousel.css",
  };

  it.each(Object.entries(COMPONENTS))("%s imports socialControls.css before %s", (file, sheet) => {
    const source = read(file);
    const controls = source.search(/^import "(\.\.\/)+styles\/socialControls\.css";$/m);
    const own = source.indexOf(`import "${sheet}";`);
    expect(controls, `${file} does not import socialControls.css`).toBeGreaterThanOrEqual(0);
    expect(own).toBeGreaterThan(controls);
  });

  it("PostPage.tsx loads PostPage.css after the shared Community sheet", () => {
    const source = read("PostPage.tsx");
    expect(source.indexOf('import "./PostPage.css";')).toBeGreaterThan(source.indexOf('import "./community/CommunityPage.css";'));
  });

  it("no stylesheet @imports socialControls.css", () => {
    for (const file of SHEETS) expect(read(file)).not.toMatch(/@import[^;]*socialControls/);
  });

  it("the shared control sheet defines the variables this pass relies on", () => {
    const shared = readFileSync(path.join(PAGES, "../styles/socialControls.css"), "utf8");
    for (const name of [
      "--social-control-height: 48px",
      "--social-control-compact: 40px",
      "--social-hit: 44px",
      "--social-border:",
      "--social-border-hover:",
      "--social-fast: 150ms",
      "--social-enter: 240ms",
      "--social-stagger: 40ms",
    ]) {
      expect(shared).toContain(name);
    }
    expect(shared).toMatch(/prefers-reduced-motion: reduce[\s\S]*--social-fast: 0ms/);
  });
});

describe("entrance motion stays on the Community feed", () => {
  it("only CommunityPage.tsx sets PostCard's enter prop", () => {
    expect(read("CommunityPage.tsx")).toMatch(/enter=\{/);
    for (const file of [
      "PostPage.tsx",
      "BanterRoomPage.tsx",
      "ClubFanPage.tsx",
      "profile/ProfilePostsTab.tsx",
      "profile/SavedPostsTab.tsx",
      "community/PinnedEntry.tsx",
    ]) {
      expect(read(file), file).not.toMatch(/\benter=\{/);
    }
  });

  it("the first-load intro is limited to 6 posts and is claimed once per browser tab", () => {
    const source = read("CommunityPage.tsx");
    expect(source).toContain("const INTRO_COUNT = 6;");
    expect(source).toContain("sessionStorage");
    expect(source).toContain("page.items.slice(0, INTRO_COUNT)");
  });
});

describe("community/ReportAction.css checkbox", () => {
  it("tints the native checkbox with the brand green, not the browser's blue (Decision Log #704)", () => {
    let accent: string | undefined;
    postcss.parse(read("community/ReportAction.css")).walkRules((rule) => {
      if (rule.selector.trim() !== '.report-action input[type="checkbox"]') return;
      rule.walkDecls("accent-color", (decl) => {
        accent = decl.value;
      });
    });
    expect(accent).toBe("var(--sn-brand-green)");
  });
});

// ---------------------------------------------------------------------------------------------------------
// Social fixes round (Decision Log #721): green and red are never text, hover only on hover devices, disabled
// text 4.5:1, the retry buttons, the comments exit and the popover placement. Contrast is computed from the
// real token values, not measured on screen.
// ---------------------------------------------------------------------------------------------------------

type Rgba = [number, number, number, number];

function parseColour(value: string): Rgba {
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

const light = colors.light;
const WHITE = parseColour(light.backgroundSurface);
const NAVY = parseColour(light.textPrimary);
const TINT = over(parseColour(light.greenTint12), WHITE);
const INACTIVE = over(parseColour(light.iconInactive), WHITE);
const ALERT = parseColour(light.semanticAlert);
const GREEN = parseColour(light.brandGreen);

/** Every rule of a sheet outside the Report dialog, with whether an ancestor is `@media (hover: hover)`. */
function rulesOf(file: string): { rule: Rule; inHover: boolean }[] {
  const out: { rule: Rule; inHover: boolean }[] = [];
  postcss.parse(read(file)).walkRules((rule: Rule) => {
    if (rule.selector.includes(".report-dialog")) return;
    if (rule.parent?.type === "atrule" && (rule.parent as AtRule).name === "keyframes") return;
    type Walk = { type: string; name?: string; params?: string; parent?: unknown } | undefined;
    let inHover = false;
    for (let node = rule.parent as Walk; node; node = node.parent as Walk) {
      if (node.type === "atrule" && node.name === "media" && /\(hover:\s*hover\)/.test(node.params ?? "")) {
        inHover = true;
      }
    }
    out.push({ rule, inHover });
  });
  return out;
}

describe("green and red are never text (Decision Log #721)", () => {
  it.each(SHEETS)("%s sets no text colour from the green, the green tint or the alert red", (file) => {
    for (const { rule } of rulesOf(file)) {
      rule.walkDecls((decl) => {
        if (decl.prop === "color") {
          expect(decl.value, `${file}: ${rule.selector} { color: ${decl.value} }`).not.toMatch(
            /brand-green|green-tint|semantic-alert|#FA0606|#7BB929/i,
          );
        }
        // The one glyph that takes a green fill is the liked heart, drawn with a navy stroke.
        if (decl.prop === "-webkit-text-fill-color") {
          expect(rule.selector, file).toContain(".post__action-icon--like");
        }
      });
    }
  });

  it("the alert red is not used in the Community sheets at all", () => {
    for (const file of SHEETS) {
      for (const decl of declarations(file)) {
        expect(decl.value, `${file}: ${decl.prop}`).not.toMatch(/semantic-alert|#FA0606/i);
      }
    }
  });

  it("links and link-style controls keep the green as a 2px underline, not as text", () => {
    for (const selector of [".composer__contest-done a", ".post__media a"]) {
      const found: Record<string, string> = {};
      postcss.parse(read("community/CommunityPage.css")).walkRules((rule: Rule) => {
        if (rule.selector !== selector) return;
        rule.walkDecls((d) => {
          found[d.prop] = d.value;
        });
      });
      expect(found["color"], selector).toBe("var(--sn-text-primary)");
      expect(found["text-decoration-color"], selector).toBe("var(--sn-brand-green)");
      expect(found["text-decoration-thickness"], selector).toBe("2px");
      expect(found["text-underline-offset"], selector).toBe("4px");
    }
  });

  it("active like and save are navy 600; the liked heart is a green fill with a navy 1.5px stroke", () => {
    const css = read("community/CommunityPage.css");
    const active = /\.post__action--active \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(active).toContain("color: var(--sn-text-primary)");
    expect(active).toContain("font-weight: 600");
    const heart = /\.post__action\[aria-pressed="true"\] \.post__action-icon--like \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(heart).toContain("-webkit-text-fill-color: var(--sn-brand-green)");
    expect(heart).toContain("-webkit-text-stroke: 1.5px var(--sn-text-primary)");
  });

  it("computed contrast: navy text passes 4.5:1 everywhere the green text used to be, and the navy stroke passes 3:1", () => {
    expect(contrast(NAVY, WHITE)).toBeGreaterThanOrEqual(12.5);
    expect(contrast(NAVY, TINT)).toBeGreaterThanOrEqual(11.4);
    // The green it replaced as text, for the record: 2.38:1 on white and 2.16:1 on the tint.
    expect(contrast(GREEN, WHITE)).toBeLessThan(4.5);
    expect(contrast(GREEN, TINT)).toBeLessThan(4.5);
    // The alert red is only an icon accent (3:1 is enough for an icon): 4.12:1 on white.
    expect(contrast(ALERT, WHITE)).toBeGreaterThanOrEqual(3);
  });
});

describe("hover only on hover devices (Decision Log #721)", () => {
  it.each(SHEETS)("%s has no :hover rule outside @media (hover: hover)", (file) => {
    for (const { rule, inHover } of rulesOf(file)) {
      if (!rule.selector.includes(":hover")) continue;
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

describe("disabled text is 4.5:1 (Decision Log #721)", () => {
  it("navy text on the --sn-icon-inactive fill is far past 4.5:1 (computed 9.54:1; secondary text was 4.35:1)", () => {
    expect(contrast(NAVY, INACTIVE)).toBeGreaterThanOrEqual(9.5);
    expect(contrast(over(parseColour(light.textSecondary), INACTIVE), INACTIVE)).toBeLessThan(4.5);
  });

  it("no disabled rule puts secondary text on the --sn-icon-inactive fill (the Report forms are a later round)", () => {
    for (const file of SHEETS) {
      for (const { rule } of rulesOf(file)) {
        if (!/:disabled/.test(rule.selector)) continue;
        if (/\.report-action__submit/.test(rule.selector)) continue; // the Report form's own Send
        const props: Record<string, string> = {};
        rule.walkDecls((d) => {
          props[d.prop] = d.value;
        });
        const onGrey = props["background"] === "var(--sn-icon-inactive)";
        expect(onGrey && props["color"] === "var(--sn-text-secondary)", `${file}: ${rule.selector}`).toBe(false);
      }
    }
  });

  it("the composer and comment submit are navy on the grey fill with a not-allowed cursor and no opacity", () => {
    const css = read("community/CommunityPage.css");
    const rule = /\.composer__submit:disabled,\s*\.comment-form__submit:disabled \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(rule).toContain("background: var(--sn-icon-inactive)");
    expect(rule).toContain("color: var(--sn-text-primary)");
    expect(rule).toContain("cursor: not-allowed");
    expect(rule).not.toContain("opacity");
  });

  it("a like or save in flight changes nothing but the cursor (no opacity on the text or the glyph)", () => {
    const css = read("community/CommunityPage.css");
    const rule = /\.post__action:disabled \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(rule).not.toContain("opacity");
    expect(rule).toContain("cursor: progress");
    expect(css).not.toMatch(/\.post__action:disabled \.post__action-icon/);
  });

  it("no :disabled rule in the Community sheets sets opacity", () => {
    for (const file of SHEETS) {
      for (const { rule } of rulesOf(file)) {
        if (!/:disabled/.test(rule.selector) || /\.report-action__submit|\.report-dialog/.test(rule.selector)) continue;
        rule.walkDecls("opacity", () => {
          throw new Error(`${file}: ${rule.selector} sets opacity`);
        });
      }
    }
  });
});

describe("retry buttons (Decision Log #721)", () => {
  const css = read("community/CommunityPage.css");
  const body = (selector: string) => {
    let text = "";
    postcss.parse(css).walkRules((rule: Rule) => {
      if (rule.selector === selector && rule.parent?.type === "root") text += rule.toString();
    });
    return text;
  };

  it("the page button is 48 tall and the card button 40 with a 44px hit area", () => {
    expect(body(".community-retry")).toContain("min-height: var(--social-control-height)");
    expect(body(".community-retry")).toContain("border: 1px solid var(--social-border)");
    expect(body(".community-retry")).toContain("border-radius: var(--sn-radius-md)");
    expect(body(".community-retry")).toContain("color: var(--sn-text-primary)");
    expect(body(".community-retry--card")).toContain("min-height: var(--social-control-compact)");
    // 40 + 2 x 3 + the 1px border on each side = 48 ... the pseudo-element runs from the padding box: -3px each side.
    expect(body(".community-retry--card::before")).toContain("inset: -3px 0");
  });

  it("has a focus ring, a disabled state, a hover inside the hover block and a reduced-motion rule", () => {
    expect(css).toMatch(/\.community-retry:focus-visible/);
    // Disabled while it runs: the grey fill, navy text (9.54:1), not-allowed, no opacity.
    expect(body(".community-retry:disabled")).toContain("cursor: not-allowed");
    expect(body(".community-retry:disabled")).toContain("background: var(--sn-icon-inactive)");
    expect(body(".community-retry:disabled")).toContain("color: var(--sn-text-primary)");
    expect(body(".community-retry:disabled")).not.toContain("opacity");
    const reduced = /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*$/.exec(css)?.[0] ?? "";
    expect(reduced).toContain(".community-retry {");
    expect(reduced).toContain(".community-retry:active:not(:disabled)");
  });

  it("the page error states render the button inside the existing error text, in the existing wording", () => {
    expect(read("CommunityPage.tsx")).toMatch(/className="community-retry"[\s\S]*Try again/);
    expect(read("PostPage.tsx")).toMatch(/className="community-retry"[\s\S]*Try again/);
    expect(read("community/PostCard.tsx")).toMatch(/community-retry community-retry--card[\s\S]*Try again/);
  });
});

describe("comments exit (Decision Log #721)", () => {
  const css = read("community/CommunityPage.css");

  it("fades to 0 and drops 4px over --social-fast, cannot be clicked while it leaves, and is off under reduced motion", () => {
    expect(css).toMatch(/\.comments--exit \{[^}]*animation: community-exit var\(--social-fast\)/);
    expect(css).toMatch(/\.comments--exit \{[^}]*pointer-events: none/);
    const frames = /@keyframes community-exit \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? "";
    expect(frames).toMatch(/to \{[^}]*opacity: 0;[^}]*transform: translateY\(4px\)/);
    const reduced = /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*$/.exec(css)?.[0] ?? "";
    expect(reduced).toContain(".comments--exit,");
  });

  it("PostCard keeps the section mounted for the same 150ms and clears its timer before every change", () => {
    const source = read("community/PostCard.tsx");
    expect(source).toContain("const COMMENTS_EXIT_MS = 150;");
    expect(source).toContain("clearExitTimer();");
    expect(source).toContain("prefersReducedMotion()");
  });
});

describe("own-post and Report popover placement (Decision Log #721)", () => {
  const css = read("community/CommunityPage.css");
  const body = (selector: string) => {
    let text = "";
    postcss.parse(css).walkRules((rule: Rule) => {
      if (rule.selectors.includes(selector) && rule.parent?.type === "root") text += rule.toString();
    });
    return text;
  };

  it("hangs from the header's bottom edge, right-aligned, and never wider than the header", () => {
    expect(body(".post__head")).toContain("position: relative");
    expect(body(".post__report")).not.toContain("position: relative");
    const popover = body(".post__report .report-action");
    expect(popover).toContain("right: 0");
    expect(popover).toContain("top: calc(100% + 4px)");
    expect(popover).toContain("max-width: 100%");
  });

  it("flips upward from the header's top edge only through the .post__report--flip class", () => {
    const flip = body(".post__report--flip .report-action");
    expect(flip).toContain("top: auto");
    expect(flip).toContain("bottom: calc(100% + 4px)");
    expect(read("community/PostCard.tsx")).toContain("post__report post__report--flip");
    expect(read("community/usePopoverFlip.ts")).toContain("window.innerHeight");
  });
});

describe("forced colours (Decision Log #721)", () => {
  const css = read("community/CommunityPage.css");
  const block = /@media \(forced-colors: active\) \{([\s\S]*?)\n\}\n/.exec(css)?.[1] ?? "";

  it("draws the sliding tab bar, the liked and unliked heart and the filled buttons with system colours", () => {
    expect(block).toMatch(/\.composer__tabs::after \{[^}]*forced-color-adjust: none;[^}]*background: Highlight;/);
    expect(block).toMatch(/aria-pressed="false"\] \.post__action-icon--like \{[^}]*-webkit-text-fill-color: transparent;/);
    expect(block).toMatch(/aria-pressed="true"\] \.post__action-icon--like \{[^}]*-webkit-text-fill-color: Highlight;/);
    expect(block).toMatch(/\.composer__submit,\s*\.comment-form__submit \{[^}]*border: 1px solid ButtonText;/);
  });

  it("uses only system colour keywords inside the block (no hex, no token)", () => {
    expect(block).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(block).not.toContain("var(--sn-brand");
  });

  it("gives a progress fill a system colour too", () => {
    expect(read("community/MediaUpload.css")).toMatch(
      /@media \(forced-colors: active\) \{[^}]*\.media-item__bar > span,\s*\.quiet-progress__fill \{[^}]*background: Highlight;/,
    );
  });
});

describe("media report panel Cancel border (Decision Log #847)", () => {
  const rules = (selector: string) => {
    const found: Rule[] = [];
    postcss.parse(read("community/MediaUpload.css")).walkRules((rule: Rule) => {
      if (rule.selectors.includes(selector)) found.push(rule);
    });
    return found;
  };
  const border = (rule: Rule, prop: string) => rule.nodes?.find((n): n is Declaration => n.type === "decl" && n.prop === prop)?.value;

  it(".media-report__cancel draws the full navy border, like .report-dialog__cancel", () => {
    const [rule] = rules(".media-report__buttons .media-report__cancel");
    expect(border(rule, "border-color")).toBe("var(--sn-text-primary)");
    const dialog = postcss
      .parse(read("community/ReportAction.css"))
      .nodes.filter((n): n is Rule => n.type === "rule" && n.selector === ".report-dialog__cancel")
      .map((r) => border(r, "border"))
      .find(Boolean);
    expect(dialog).toBe("1px solid var(--sn-text-primary)");
  });

  it("the shared .media-item__action keeps its 60% border", () => {
    const [rule] = rules(".media-item__action");
    expect(border(rule, "border")).toBe("1px solid var(--social-border)");
  });
});
