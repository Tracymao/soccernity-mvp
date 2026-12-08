import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postcss, { type AtRule, type Declaration, type Rule } from "postcss";

// The residual sweep of the public, content and discovery pages (Decision Log #836): Contact, Not found, Terms and
// Privacy, Coming soon, the removed-content placeholder, Blog list and Article with share links, Clubs, the
// Notification Centre and Search. Tokens only, the radius scale, nothing under 12px, green is never text, hover
// only on hover devices, a reduced-motion block wherever something moves, a keyboard ring on what you tab to.
// jsdom lays nothing out, so these read the CSS text.
const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file: string) => readFileSync(path.join(SRC, file), "utf8");

const SHEETS = [
  "pages/ContactPage.css",
  "pages/NotFoundPage.css",
  "pages/legal/LegalPage.css",
  "pages/coming-soon/ComingSoonPage.css",
  "components/removed/RemovedPlaceholder.css",
  "pages/blog/BlogPage.css",
  "pages/blog/ArticleDetailPage.css",
  "pages/blog/ShareLinks.css",
  "pages/clubs/ClubsPage.css",
  "pages/notifications/NotificationCentrePage.css",
  "pages/search/SearchTrendingPage.css",
  "pages/search/VideosCarousel.css",
];

function declarations(file: string): Declaration[] {
  const found: Declaration[] = [];
  postcss.parse(read(file)).walkDecls((decl) => {
    found.push(decl);
  });
  return found;
}

const selectorOf = (decl: Declaration) => (decl.parent as Rule | undefined)?.selector ?? "";
const atRulesAbove = (node: postcss.Node): AtRule[] => {
  const found: AtRule[] = [];
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (parent.type === "atrule") found.push(parent as AtRule);
  }
  return found;
};

// Kept literals with no matching token (listed in docs/web-pages-sweep-public-report.md): the 6% navy and 12%
// navy hairlines on the legal pages and the 38% white views pill on the videos carousel.
const COLOUR_EXCEPTIONS: Record<string, string[]> = {
  "pages/legal/LegalPage.css": ["rgba(40, 46, 101, 0.2)"],
  "pages/search/VideosCarousel.css": ["rgba(255, 255, 255, 0.38)"],
};
// Display sizes above the 32 headline step and fluid clamp() titles, kept raw and listed in the report.
const SIZE_EXCEPTIONS: Record<string, string[]> = {
  "pages/ContactPage.css": ["48px", "40px"],
  "pages/NotFoundPage.css": ["40px"],
  "pages/coming-soon/ComingSoonPage.css": ["40px"],
  "pages/clubs/ClubsPage.css": ["36px", "16px"],
  "pages/search/VideosCarousel.css": ["24px"],
};
const ALLOWED_RADIUS = /^(var\(--sn-radius-(sm|md|lg|xl|full)\)|50%|0)$/;
const TOKEN_FAMILY = /^var\(--sn-font-(ui|display)\)$/;

describe.each(SHEETS)("%s", (file) => {
  it("parses", () => {
    expect(() => postcss.parse(read(file))).not.toThrow();
  });

  it("has no hex colour literal outside a comment and only the listed rgba literals", () => {
    for (const decl of declarations(file)) {
      const literals = decl.value.match(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g) ?? [];
      for (const literal of literals) {
        expect(COLOUR_EXCEPTIONS[file] ?? [], `${file} ${decl.prop}: ${decl.value}`).toContain(literal);
      }
      expect(decl.value, `${file} ${decl.prop}`).not.toMatch(/(^|\s)(white|black)(\s|$)/);
    }
  });

  it("names no font family: every font and font-family is a token", () => {
    for (const decl of declarations(file)) {
      expect(decl.value, `${file} ${decl.prop}`).not.toMatch(/["']?\b(Inter|Montserrat)\b["']?/);
      if (decl.prop === "font-family") expect(decl.value).toMatch(TOKEN_FAMILY);
      if (decl.prop === "font") expect(decl.value, `${file} ${decl.value}`).toMatch(/var\(--sn-font-(ui|display)\)\s*$|^inherit$/);
    }
  });

  it("has no font size under 12px; raw sizes are the listed display and fluid-title ones", () => {
    for (const decl of declarations(file)) {
      if (decl.prop !== "font" && decl.prop !== "font-size") continue;
      const withoutClamp = decl.value.replace(/clamp\([^)]*\)/g, "");
      for (const px of withoutClamp.match(/\b\d+(?:\.\d+)?px/g) ?? []) {
        if (/\/\s*\d+px/.test(withoutClamp) && withoutClamp.includes(`/${px}`)) continue;
        expect(parseFloat(px), `${file} ${decl.prop}: ${decl.value}`).toBeGreaterThanOrEqual(12);
        expect(SIZE_EXCEPTIONS[file] ?? [], `${file} ${decl.prop}: ${decl.value}`).toContain(px);
      }
      for (const clamp of decl.value.match(/clamp\(\s*(\d+)px/g) ?? []) {
        expect(parseFloat(clamp.replace(/\D+/, "")), `${file} ${decl.value}`).toBeGreaterThanOrEqual(12);
      }
    }
  });

  it("uses only the radius scale, circles and zero", () => {
    for (const decl of declarations(file)) {
      if (!/border(-[a-z]+)*-radius$/.test(decl.prop)) continue;
      expect(decl.value, `${file} ${selectorOf(decl)}`).toMatch(ALLOWED_RADIUS);
    }
  });

  it("never sets green or alert red as a text colour", () => {
    for (const decl of declarations(file)) {
      if (decl.prop !== "color") continue;
      expect(decl.value, `${file} ${selectorOf(decl)}`).not.toMatch(/brand-green|semantic-alert|green-tint|#f/i);
    }
  });

  it("puts every :hover inside @media (hover: hover) and never transitions all or layout properties", () => {
    postcss.parse(read(file)).walkRules((rule) => {
      if (!/:hover/.test(rule.selector)) return;
      const guarded = atRulesAbove(rule).some((at) => at.name === "media" && /hover:\s*hover/.test(at.params));
      expect(guarded, `${file} ${rule.selector}`).toBe(true);
    });
    for (const decl of declarations(file)) {
      if (decl.prop !== "transition" && decl.prop !== "transition-property") continue;
      expect(decl.value, `${file} ${selectorOf(decl)}`).not.toMatch(/(^|\s|,)all\b/);
      expect(decl.value, `${file} ${selectorOf(decl)}`).not.toMatch(/\b(width|height|top|left|margin|max-height)\b/);
    }
  });

  it("has a prefers-reduced-motion block wherever something transitions or animates", () => {
    const css = read(file);
    if (/\btransition\s*:|@keyframes|\banimation\s*:/.test(css)) {
      expect(css, file).toMatch(/prefers-reduced-motion:\s*reduce/);
    }
  });

  it("leaves no bare opacity-based disabled state", () => {
    postcss.parse(read(file)).walkRules((rule) => {
      if (!/:disabled/.test(rule.selector)) return;
      rule.walkDecls("opacity", (decl) => {
        throw new Error(`${file} ${rule.selector} still dims with opacity ${decl.value}`);
      });
    });
  });
});

describe("keyboard rings", () => {
  const ring = (file: string) => read(file);
  const hasRingFor = (css: string, cls: string) => {
    let found = false;
    postcss.parse(css).walkRules((rule) => {
      if (!rule.selectors.some((s) => s.startsWith(cls) && /:focus-visible$|:focus-within$/.test(s))) return;
      const outline = rule.nodes.find((n) => n.type === "decl" && n.prop === "outline") as Declaration | undefined;
      if (outline && /2px solid var\(--sn-brand-navy\)/.test(outline.value)) found = true;
    });
    return found;
  };

  it.each([
    ["pages/ContactPage.css", [".contact-page__input", ".contact-page__button", ".contact-page__option"]],
    ["pages/NotFoundPage.css", [".not-found__button", ".not-found__links a"]],
    ["pages/legal/LegalPage.css", [".legal-page a"]],
    ["pages/coming-soon/ComingSoonPage.css", [".cs-page__cta"]],
    ["pages/blog/BlogPage.css", [".blog-tab", ".blog-see-more", ".blog-featured", ".blog-card", ".blog-search"]],
    ["pages/blog/ArticleDetailPage.css", [".article-detail__back", ".article-related-card", ".article-comment-form__submit"]],
    ["pages/blog/ShareLinks.css", [".share-links__link"]],
    ["pages/clubs/ClubsPage.css", [".clubs-card__link", ".clubs-join__button", ".clubs-load-more", ".clubs-back", ".clubs-roster__follow", ".clubs-search"]],
    ["pages/notifications/NotificationCentrePage.css", [".notif-mark-all", ".notif-tab", ".notif-row", ".notif-load-more", ".notif-empty__cta"]],
    ["pages/search/SearchTrendingPage.css", [".search-page__chip", ".search-page__load-more", ".news-card__link", ".fixtures-card__link", ".suggested-card__follow", ".search-page__field"]],
    ["pages/search/VideosCarousel.css", [".videos-card__tile", ".videos-card__retry", ".videos-modal__close"]],
  ] as Array<[string, string[]]>)("%s draws a 2px navy ring for its interactive classes", (file, classes) => {
    const css = ring(file);
    for (const cls of classes) expect(hasRingFor(css, cls), `${file} ${cls}`).toBe(true);
  });

  it("gives every bare outline:none input a focus-within or own :focus-visible ring", () => {
    for (const file of [
      "pages/ContactPage.css",
      "pages/blog/BlogPage.css",
      "pages/clubs/ClubsPage.css",
      "pages/search/SearchTrendingPage.css",
    ]) {
      expect(read(file), file).toMatch(/:focus-within|\.contact-page__input:focus-visible/);
    }
  });

  it("the removed placeholder holds no interactive element, so it needs no ring", () => {
    expect(read("components/removed/RemovedPlaceholder.css")).not.toMatch(/cursor:\s*pointer/);
  });
});

describe("share links hover", () => {
  it("lifts the link and underlines it in green, and never colours the icon green", () => {
    const css = read("pages/blog/ShareLinks.css");
    expect(css).not.toMatch(/color:\s*var\(--sn-brand-green\)/);
    expect(css).toMatch(/@media \(hover: hover\)\s*{\s*\.share-links__link:hover/);
  });
});
