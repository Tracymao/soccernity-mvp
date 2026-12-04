import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postcss, { type AtRule, type Declaration, type Rule } from "postcss";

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
      expect(decls?.find((d) => d.prop === "outline")?.value).toBe("2px solid var(--sn-brand-navy)");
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
    for (const selector of [".post", ".composer", ".community-aside"]) {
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
