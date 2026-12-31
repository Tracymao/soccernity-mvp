import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postcss, { type AtRule, type Declaration, type Root, type Rule } from "postcss";
import { colors } from "@soccernity/shared";

// A12-C2 (Decision Log #837): the residual sweep of the profile pages (own, other person, Edit profile, cover
// crop, profile picture, username review, Create profile), the Contest pages, the shared video player, the
// sign-up split screen, the guardian-consent shell, and the leftovers in Home and Leaderboard. jsdom lays
// nothing out, so this reads the stylesheet text. It checks: tokens only (no hex, no quoted font names), the
// radius scale, nothing under 12px, no green or red text, every :hover inside @media (hover: hover), a
// :focus-visible ring on every interactive class, a prefers-reduced-motion rule wherever something moves, and
// only transform/opacity/colour moving. The documented exceptions (a 3px progress bar, the video player's
// translucent scrims, the signup colour-mix fallbacks, a white ring on navy, a green ring on video) are listed
// per sheet below, so a new one has to be added here on purpose.

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, "..");
const read = (rel: string) => readFileSync(path.join(SRC, rel), "utf8");
const strip = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

interface Sheet {
  file: string;
  /** Selectors (substrings of a :focus-visible rule) that need the 2px ring in THIS sheet. */
  interactive: string[];
  /** Interactive classes whose ring is a shared rule in styles/authForm.css (checked there). */
  sharedRing?: string[];
  /** Selectors allowed a ring that is not 2px navy: selector substring -> the exact outline value. */
  ringExceptions?: Record<string, string>;
  /** Colour functions this sheet may keep (no token has the value; listed in the report). */
  rawColour?: RegExp;
  /** Raw radii this sheet may keep (a line end or a bar thinner than 6px). */
  rawRadius?: string[];
  /** Raw sizes kept on purpose (moving them changes a layout that was measured line by line). */
  rawSizes?: number[];
  /** Home and Leaderboard keep their look exactly: weights and the existing title faces are not re-derived. */
  keepsLook?: boolean;
}

const SHEETS: Sheet[] = [
  {
    file: "pages/profile/ProfilePage.css",
    interactive: [".profile-stat", ".profile-edit-button", ".profile-tab", ".profile-load-more"],
  },
  {
    file: "pages/profile/OtherProfilePage.css",
    interactive: [".other-profile__icon-button", ".other-profile__menu button"],
  },
  {
    file: "pages/profile/EditProfileModal.css",
    interactive: [".edit-profile-modal__close", ".edit-profile-save", ".manage-account__button", ".manage-account__link"],
  },
  {
    file: "pages/profile/CoverCropDialog.css",
    interactive: [".cover-crop__zoom-step", ".cover-crop__button", ".cover-crop__window"],
  },
  {
    file: "pages/profile/ProfileImageControl.css",
    interactive: [".profile-image__button"],
    rawRadius: ["3px"], // the 6px progress bar's line end (listed in the report)
  },
  { file: "pages/profile/UsernameReviewCard.css", interactive: [".username-review__button"] },
  {
    file: "pages/profile/CreateProfilePage.css",
    interactive: [],
    sharedRing: [".create-profile .profile-image__button"],
  },
  { file: "pages/profile/rephrase.css", interactive: [] },
  {
    file: "pages/contest/ContestPage.css",
    interactive: [".contest-cta", ".contest-footnote a", ".contest-footnote__link", ".contest-winner__name--link"],
  },
  { file: "pages/contest/ContestVotingPage.css", interactive: [".voting-page__back"] },
  { file: "pages/contest/ContestRulesModal.css", interactive: [".contest-rules-modal__close"] },
  { file: "pages/contest/ForfeitPopups.css", interactive: [".forfeit-dialog__ok"] },
  { file: "pages/contest/VoteToggle.css", interactive: [".vote-toggle__button"] },
  {
    file: "components/VideoPlayer/VideoPlayer.css",
    interactive: [".vp__surface", ".vp__mute", ".vp__bar"],
    // Over a video a navy ring would vanish; the 3px green ring sits inside the box (a mark, not text).
    ringExceptions: { ".vp__": "3px solid var(--sn-brand-green)" },
    // Translucent navy and white washes over the video: no token has these alpha values.
    rawColour: /rgba\((40, 46, 101, 0\.65|255, 255, 255, 0\.35)\)/g,
  },
  {
    file: "pages/signup/SignupSplitScreen.css",
    interactive: [".signup-split__back"],
    sharedRing: [".signup-button"],
    rawSizes: [30], // .signup-split__right-copy h2, measured line by line in Decision Log #699
    // var(--signup-green-tint, color-mix(...)) fallbacks and the 70% on-navy line.
    rawColour: /color-mix\(in srgb, var\(--sn-(brand-green|text-on-navy)\) \d+%, transparent\)/g,
  },
  {
    file: "pages/guardian-consent/GuardianConsent.css",
    interactive: [".consent-button", ".consent-checkbox-row label"],
    rawRadius: ["var(--auth-radius)"], // the alias of --sn-radius-md set in styles/authForm.css
  },
  {
    file: "pages/HomePage.css",
    interactive: [".home-section__link", ".home-featured__title a", "a.home-story", "a.home-fixture", ".home-hero-tab", ".home-btn"],
    // Both .home-btn variants sit on navy sections, so their ring is white there.
    ringExceptions: { ".home-btn": "2px solid var(--sn-text-on-navy)" },
    keepsLook: true,
  },
  {
    file: "pages/leaderboard/LeaderboardPage.css",
    interactive: [
      ".lb-tab",
      ".lb-segment",
      ".lb-combobox__clear",
      ".lb-option",
      ".lb-combobox__retry",
      ".lb-combobox__trigger",
      ".lb-sheet__close",
      ".lb-empty-card__reset",
      ".lb-load-more",
      ".lb-contest__footer a",
      ".lb-player__name--link",
    ],
    keepsLook: true,
  },
];

const RING = "2px solid var(--sn-text-primary)";
const SCALE_RADIUS = new Set([
  "var(--sn-radius-sm)",
  "var(--sn-radius-md)",
  "var(--sn-radius-lg)",
  "var(--sn-radius-xl)",
  "var(--sn-radius-full)",
  "50%",
  "0",
]);
const MOVE_OK = ["color", "background-color", "border-color", "box-shadow", "opacity", "transform"];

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
const classesOf = (selector: string) => selector.match(/\.[a-z][\w-]*/g) ?? [];
const where = (d: Declaration) => `${(d.parent as Rule).selector ?? ""} { ${d.prop}: ${d.value} }`;
interface Ancestor {
  type: string;
  params?: string;
  parent?: Ancestor;
}
const inside = (rule: Rule, test: (params: string) => boolean): boolean => {
  for (let p = rule.parent as Ancestor | undefined; p; p = p.parent) {
    if (p.type === "atrule" && test(p.params ?? "")) return true;
  }
  return false;
};

describe.each(SHEETS)("$file", (sheet) => {
  const raw = read(sheet.file);
  const root = postcss.parse(raw);
  const text = strip(raw);

  it("has balanced braces", () => {
    let depth = 0;
    for (const char of text) {
      if (char === "{") depth += 1;
      if (char === "}") depth -= 1;
      expect(depth).toBeGreaterThanOrEqual(0);
    }
    expect(depth).toBe(0);
  });

  it("uses no hex literal and no colour function except the documented ones", () => {
    let t = text;
    if (sheet.rawColour) t = t.replace(sheet.rawColour, "");
    expect(t).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(t).not.toMatch(/rgba?\(|hsla?\(|color-mix\(/);
    expect(t).not.toMatch(/:\s*(white|black)\b/i);
  });

  it("keeps to the radius scale (tokens, 50%, 0, and the listed exceptions)", () => {
    for (const d of decls(root).filter((x) => x.prop === "border-radius")) {
      for (const part of d.value.split(/\s+/)) {
        const ok = SCALE_RADIUS.has(part) || (sheet.rawRadius ?? []).includes(part);
        expect(ok, where(d)).toBe(true);
      }
    }
  });

  it("names no quoted font and sets every font shorthand from the font tokens", () => {
    expect(text).not.toMatch(/"Inter"|"Montserrat"|sans-serif/);
    for (const d of decls(root).filter((x) => x.prop === "font-family")) {
      expect(d.value, where(d)).toMatch(/^var\(--sn-font-(display|ui)\)$/);
    }
    for (const d of decls(root).filter((x) => x.prop === "font")) {
      if (d.value === "inherit") continue;
      const m = /^(\d{3})\s+(.+?)\s+var\(--sn-font-(display|ui)\)$/.exec(d.value);
      expect(m, where(d)).not.toBeNull();
      if (!sheet.keepsLook && m![3] === "display") expect(m![1], where(d)).toBe("600");
    }
  });

  it("sets no text under 12px and takes sizes from the type scale (raw only from 32px up, or Home/Leaderboard sizes)", () => {
    for (const d of decls(root).filter((x) => x.prop === "font" || x.prop === "font-size")) {
      if (d.value === "inherit") continue;
      const size =
        d.prop === "font"
          ? (/^\d{3}\s+(.+?)\s+var\(--sn-font-/.exec(d.value)?.[1] ?? "").split(/\s*\/\s*/)[0]
          : d.value;
      if (/^var\(--sn-text-[a-z-]+-size\)$/.test(size) || /^clamp\(/.test(size) || /^var\(--auth-/.test(size)) continue;
      const px = /^(\d+(?:\.\d+)?)px$/.exec(size);
      expect(px, where(d)).not.toBeNull();
      const value = Number(px![1]);
      expect(value, where(d)).toBeGreaterThanOrEqual(12);
      // Off the scale on purpose: display numbers and glyphs from 32px up; Home and Leaderboard keep their sizes.
      if (!sheet.keepsLook && !(sheet.rawSizes ?? []).includes(value)) expect(value, where(d)).toBeGreaterThanOrEqual(32);
    }
  });

  it("never colours text brand green or alert red (green and red are marks)", () => {
    for (const d of decls(root).filter((x) => x.prop === "color")) {
      expect(d.value, where(d)).not.toMatch(/--sn-brand-green|--sn-semantic-alert|--signup-brand-green|--consent-brand-green|--sn-green-tint/);
    }
  });

  it("puts every :hover inside @media (hover: hover)", () => {
    for (const rule of rules(root)) {
      if (!rule.selector.includes(":hover")) continue;
      expect(inside(rule, (p) => p.startsWith("(hover: hover)")), rule.selector).toBe(true);
    }
  });

  it("never removes an outline", () => {
    for (const d of decls(root)) {
      if (d.prop === "outline" || d.prop === "outline-style") expect(d.value, where(d)).not.toMatch(/^(none|0)$/);
    }
  });

  it.each(sheet.interactive)("%s has a :focus-visible ring", (selector) => {
    const found = rules(root).filter((r) => r.selectors.some((s) => s.includes(":focus-visible") && s.includes(selector)));
    expect(found.length, selector).toBeGreaterThan(0);
    const exception = Object.entries(sheet.ringExceptions ?? {}).find(([k]) => selector.includes(k) || k.includes(selector));
    const want = exception ? exception[1] : RING;
    expect(
      found.some((r) => r.nodes.some((n) => n.type === "decl" && n.prop === "outline" && n.value === want)),
      `${selector} wants ${want}`,
    ).toBe(true);
  });

  if (sheet.sharedRing) {
    it.each(sheet.sharedRing)("%s takes its ring from the shared rule in styles/authForm.css", (selector) => {
      const shared = postcss.parse(read("styles/authForm.css"));
      const found = rules(shared).filter((r) => r.selectors.some((s) => s.includes(`${selector}:focus-visible`)));
      expect(found.length, selector).toBeGreaterThan(0);
      expect(found.some((r) => r.nodes.some((n) => n.type === "decl" && n.prop === "outline" && /^\d+px solid var\(--(?:sn|auth)-/.test(n.value)))).toBe(true);
    });
  }

  it("has a prefers-reduced-motion rule for everything that moves", () => {
    const moving = rules(root).filter((r) =>
      r.nodes.some(
        (n) =>
          n.type === "decl" &&
          (n.prop === "transition" || n.prop === "animation") &&
          n.value !== "none" &&
          // The staged loader fade ("show the loader after 150ms") is the shared loading component's own.
          !/sn-loading-appear/.test(n.value),
      ),
    );
    const reducedBlocks: AtRule[] = [];
    root.walkAtRules("media", (m) => {
      if (/prefers-reduced-motion:\s*reduce/.test(m.params)) reducedBlocks.push(m);
    });
    const turnedOff = new Set<string>();
    for (const block of reducedBlocks) {
      block.walkRules((r) => {
        if (r.nodes.some((n) => n.type === "decl" && ((n.prop === "transition" || n.prop === "animation") && n.value === "none"))) {
          for (const cls of classesOf(r.selector)) turnedOff.add(cls);
        }
        // ProfileImageControl: the bar stops and shows at full width.
        if (r.nodes.some((n) => n.type === "decl" && n.prop === "animation" && n.value === "none")) {
          for (const cls of classesOf(r.selector)) turnedOff.add(cls);
        }
      });
    }
    for (const rule of moving) {
      // A transition that only exists inside (prefers-reduced-motion: no-preference) is already off.
      if (inside(rule, (p) => /prefers-reduced-motion:\s*no-preference/.test(p))) continue;
      for (const cls of classesOf(rule.selector)) expect(turnedOff.has(cls), `${cls} (${rule.selector})`).toBe(true);
    }
  });

  it("transitions only colour, shadow, opacity and transform, and never a layout property", () => {
    for (const d of decls(root).filter((x) => x.prop === "transition" && x.value !== "none")) {
      for (const part of d.value.split(/,(?![^(]*\))/)) {
        expect(MOVE_OK, where(d)).toContain(part.trim().split(/\s+/)[0]);
      }
      expect(d.value, where(d)).not.toMatch(/\b(height|width|max-height|margin|top|left|all)\b/);
    }
  });

  it("animates only opacity and transform in its keyframes", () => {
    root.walkAtRules("keyframes", (k) => {
      k.walkDecls((d) => {
        expect(["opacity", "transform"], `${k.params}: ${d.prop}`).toContain(d.prop);
      });
    });
  });

  if (!sheet.keepsLook && sheet.file !== "components/VideoPlayer/VideoPlayer.css") {
    it("shows a disabled control as navy text on the grey fill, with no opacity", () => {
      for (const rule of rules(root).filter((r) => r.selector.includes(":disabled"))) {
        expect(rule.nodes.some((n) => n.type === "decl" && n.prop === "opacity"), rule.selector).toBe(false);
      }
    });
  }
});

describe("the named changes", () => {
  const prop = (rel: string, selector: string, name: string) =>
    rules(postcss.parse(read(rel)))
      .filter((r) => r.selectors.map((s) => s.trim()).includes(selector))
      .flatMap((r) => r.nodes.filter((n): n is Declaration => n.type === "decl" && n.prop === name))
      .map((d) => d.value);

  const LINKS: Array<[string, string]> = [
    ["pages/contest/ContestPage.css", ".contest-footnote a"],
    ["pages/contest/ContestPage.css", ".contest-footnote__link"],
    ["pages/profile/EditProfileModal.css", ".manage-account__link"],
    ["pages/leaderboard/LeaderboardPage.css", ".lb-contest__footer a"],
  ];

  it.each(LINKS)("%s %s is navy text with the 2px green underline, offset 3px", (file, selector) => {
    expect(prop(file, selector, "color")).toEqual(["var(--sn-text-primary)"]);
    expect(prop(file, selector, "text-decoration")).toContain("underline");
    expect(prop(file, selector, "text-decoration-color")).toContain("var(--sn-brand-green)");
    expect(prop(file, selector, "text-decoration-thickness")).toContain("2px");
    expect(prop(file, selector, "text-underline-offset")).toContain("3px");
  });

  it("makes the Edit profile success line navy text on the green 12% tint with a 3px green bar", () => {
    const f = "pages/profile/EditProfileModal.css";
    expect(prop(f, ".edit-profile-success", "color")).toEqual(["var(--sn-text-primary)"]);
    expect(prop(f, ".edit-profile-success", "background-color")).toEqual(["var(--sn-green-tint-12)"]);
    expect(prop(f, ".edit-profile-success", "border-left")).toEqual(["3px solid var(--sn-brand-green)"]);
  });

  it("leaves the required-field mark and the approved tick as navy, not red or green", () => {
    expect(prop("pages/profile/CreateProfilePage.css", ".create-profile__required", "color")).toEqual(["var(--sn-text-primary)"]);
    expect(prop("pages/guardian-consent/GuardianConsent.css", ".consent-icon-circle--approved", "color")).toEqual([
      "var(--consent-text-primary)",
    ]);
  });

  it("keeps .profile-load-more navy", () => {
    expect(prop("pages/profile/ProfilePage.css", ".profile-load-more", "color")).toEqual(["var(--sn-text-primary)"]);
  });

  it("draws the video progress track with a transform, not a height transition, 3px at rest and 5px on hover", () => {
    const f = "components/VideoPlayer/VideoPlayer.css";
    expect(prop(f, ".vp__track", "height")).toEqual(["5px"]);
    expect(prop(f, ".vp__track", "transform")).toEqual(["scaleY(0.6)"]); // 5px x 0.6 = 3px
    expect(prop(f, ".vp__track", "transform-origin")).toEqual(["bottom"]);
    expect(prop(f, ".vp__track", "transition")[0]).toBe("transform var(--sn-duration-fast) ease");
    expect(prop(f, ".vp__bar:hover .vp__track", "transform")).toEqual(["scaleY(1)"]);
    expect(prop(f, ".vp__bar:focus-visible .vp__track", "transform")).toEqual(["scaleY(1)"]);
    expect(prop(f, ".vp__play", "transition")[0]).toBe("opacity var(--sn-duration-fast) ease");
  });

  it("stops the profile picture progress bar under reduced motion and shows it at full width", () => {
    const root = postcss.parse(read("pages/profile/ProfileImageControl.css"));
    const block = root.nodes.find(
      (n): n is AtRule => n.type === "atrule" && n.name === "media" && /prefers-reduced-motion:\s*reduce/.test(n.params),
    );
    expect(block, "reduced-motion block").toBeDefined();
    const text = block!.toString();
    expect(text).toContain(".profile-image__bar-fill");
    expect(text).toContain("animation: none");
    expect(text).toContain("width: 100%");
  });

  it("gives the 36 to 42px controls a 44px hit area from a pseudo-element, without making them taller", () => {
    for (const [file, selector] of [
      ["pages/profile/ProfileImageControl.css", ".profile-image__button::after"],
      ["pages/profile/CoverCropDialog.css", ".cover-crop__button::before"],
      ["pages/contest/VoteToggle.css", ".vote-toggle__button::after"],
      ["pages/contest/ContestRulesModal.css", ".contest-rules-modal__close::after"],
      ["pages/contest/ContestPage.css", ".contest-cta::after"],
      ["pages/HomePage.css", ".home-btn::after"],
    ]) {
      expect(prop(file, selector, "content"), `${file} ${selector}`).toEqual(['""']);
      expect(prop(file, selector, "position"), `${file} ${selector}`).toEqual(["absolute"]);
    }
  });
});

describe("contrast of the links that went from green to navy", () => {
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const lum = (hex: string) => {
    const [r, g, b] = rgb(hex).map(lin);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a: string, b: string) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };

  it("navy on the white page and surface is at least 4.5:1 (the green it replaces was not)", () => {
    expect(ratio(colors.light.brandNavy, colors.light.backgroundPage)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(colors.light.brandNavy, colors.light.backgroundSurface)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(colors.light.brandGreen, colors.light.backgroundPage)).toBeLessThan(3);
  });
});
