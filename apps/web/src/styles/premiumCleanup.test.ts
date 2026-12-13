import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import postcss from "postcss";
import { describe, expect, it } from "vitest";

// A23-A premium clean-up: reads the touched stylesheets as text and checks the rules the sweep set.
const here = dirname(fileURLToPath(import.meta.url));
const web = (p: string) => readFileSync(resolve(here, "..", p), "utf8");
const admin = (p: string) => readFileSync(resolve(here, "../../../admin/src", p), "utf8");

const HOVER_FILES = [
  "pages/sports-hub/MatchCentrePage.css",
  "pages/sports-hub/MatchCentreTabs.css",
  "pages/sports-hub/SportsHubPage.css",
  "pages/sports-hub/KickoffAlertButton.css",
  "pages/twoFactor/twoFactor.css",
  "pages/guardian-consent/guardianShared.css",
  "pages/signup/ClubPickerStep.css",
  "pages/verify-email/VerifyEmail.css",
  "styles/authForm.css",
  "pages/competitions/Competitions.css",
  "pages/contest/ContestEntries.css",
  "pages/profile/PreferredClubField.css",
  "pages/LoginPage.css",
];

const RADIUS_FILES = [
  "pages/grassroots/GrassrootsPage.css",
  "pages/grassroots/tournaments/tournaments.css",
  "pages/grassroots/tournaments/matches.css",
  "pages/sports-hub/MatchCentrePage.css",
  "pages/sports-hub/KickoffAlertButton.css",
];
const ADMIN_RADIUS_FILES = ["pages/contest/contest.css", "pages/tournaments/tournaments.css"];

const FONT_FILES = [
  "layout/Header.css",
  "layout/NavDrawer.css",
  "layout/AccountDropdown.css",
  "layout/HeaderTip.css",
  "components/auth/Auth.css",
  "pages/LoginPage.css",
];

function unguardedHover(css: string): string[] {
  const out: string[] = [];
  postcss.parse(css).walkRules((rule) => {
    let p: postcss.Container | postcss.Document | undefined = rule.parent;
    while (p) {
      if (p.type === "atrule" && /keyframes/.test((p as postcss.AtRule).name)) return;
      if (p.type === "atrule" && (p as postcss.AtRule).name === "media" && /hover:\s*hover/.test((p as postcss.AtRule).params)) return;
      p = p.parent;
    }
    if (rule.selectors.some((s) => /:hover/.test(s))) out.push(rule.selector);
  });
  return out;
}

function ruleDecl(css: string, selector: string, prop: string): string[] {
  const vals: string[] = [];
  postcss.parse(css).walkRules((rule) => {
    if (rule.selectors.includes(selector)) rule.walkDecls(prop, (d) => void vals.push(d.value));
  });
  return vals;
}

describe("A23-A premium clean-up", () => {
  it.each(HOVER_FILES)("%s has no :hover outside @media (hover: hover)", (f) => {
    expect(unguardedHover(web(f))).toEqual([]);
  });

  it("Match Centre position labels are not under 12px", () => {
    const css = web("pages/sports-hub/MatchCentrePage.css");
    expect(ruleDecl(css, ".mc-lineup-list__position", "font-size")).toEqual(["var(--sn-text-caption-size)"]);
    expect(ruleDecl(css, ".mc-player-table__position", "font-size")).toEqual(["var(--sn-text-caption-size)"]);
  });

  it("admin Contest has no font size under 12px", () => {
    const sizes = [...admin("pages/contest/contest.css").matchAll(/font-size:\s*(\d+)px/g)].map((m) => Number(m[1]));
    expect(sizes.filter((n) => n < 12)).toEqual([]);
  });

  it.each(RADIUS_FILES)("%s has no 7px, 10px or 20px radius", (f) => {
    expect(web(f)).not.toMatch(/border-radius:\s*(7|10|20)px/);
  });
  it.each(ADMIN_RADIUS_FILES)("admin %s has no 10px radius", (f) => {
    expect(admin(f)).not.toMatch(/border-radius:\s*10px/);
  });

  it.each(FONT_FILES)("%s has no quoted Inter/Montserrat font-family", (f) => {
    expect(web(f)).not.toMatch(/font-family:\s*"(Inter|Montserrat)"/);
  });

  it("white on navy uses the on-navy token in the Kickoff alert and Match Centre chip", () => {
    expect(web("pages/sports-hub/KickoffAlertButton.css")).not.toMatch(/#fff\b/i);
    expect(ruleDecl(web("pages/sports-hub/MatchCentrePage.css"), ".mc-form-chip--d", "color")).toEqual(["var(--sn-text-on-navy)"]);
  });

  // A25-A: the four Footer font declarations name the display token, not the quoted families.
  it("Footer.css has no quoted Inter or Montserrat", () => {
    const css = web("layout/Footer.css");
    expect(css).not.toMatch(/"(Inter|Montserrat)"/);
    expect(css.match(/font:[^;]*var\(--sn-font-display\)/g)).toHaveLength(4);
  });
});
