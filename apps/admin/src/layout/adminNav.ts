// The Admin Console sidebar nav — the 14-item list from the shared
// "Admin Shell" Figma component (node 6014:12948): 13 stacked items (Activity added by Decision Log #464, Username reviews by #467,
// Tournaments by TRN-2B/TRN-2C, Clubs by R132/R134), then Settings pinned to the bottom. Icons are the Carbon glyphs the shell
// was standardised on (Decision Log #49/#147/#179), exported from Figma
// and committed under src/assets/icons (normalised to `currentColor` so
// the active/inactive treatment is pure CSS).
//
// Every `path` here has a route in src/app/routes.tsx. Profile + Change
// Password are fully wired; the rest are disclosed stubs (their endpoints
// don't exist yet). A stub's PR swaps it for real data when its endpoints
// land; the nav does not change.
import navDashboard from "../assets/icons/nav-dashboard.svg";
import navArticles from "../assets/icons/nav-articles.svg";
import navUsers from "../assets/icons/nav-users.svg";
import navModeration from "../assets/icons/nav-moderation.svg";
import navUsernameReviews from "../assets/icons/nav-username-reviews.svg";
import navCategories from "../assets/icons/nav-categories.svg";
import navContest from "../assets/icons/nav-contest.svg";
import navCompetitions from "../assets/icons/nav-contest.svg";
import navTournaments from "../assets/icons/nav-tournaments.svg";
import navClubs from "../assets/icons/nav-clubs.svg";
import navMedia from "../assets/icons/nav-media.svg";
import navTalents from "../assets/icons/nav-talents.svg";
import navActivity from "../assets/icons/nav-activity.svg";
import navSettings from "../assets/icons/nav-settings.svg";
import {
  CLUB_VIEWER_GATE,
  ESTABLISHED_ROLES,
  MODERATOR_ROLE,
  SUPERADMIN_ROLE,
  TOURNAMENT_VIEWER_GATE,
  roleMeetsGate,
} from "../auth/adminRoles";

export interface AdminNavItem {
  key: string;
  label: string;
  path: string;
  icon: string;
  /**
   * The role list the API names on the routes behind this row. The row is shown to a role that passes this gate by the ONE
   * rule in auth/adminRoles.ts (`roleMeetsGate`: the admin passes a gate that names `superadmin`, the coordinator passes only
   * a gate that names it). A display rule only: the server enforces the role on every route behind the row, and
   * adminNav.test.ts fails if a row is shown to a role the API would refuse.
   */
  gate: readonly string[];
  /** The API routes the row's own screen calls first, for the spec that checks the coordinator cannot reach a refused one. */
  apiRoutes: readonly string[];
}

// carbon:chart-column (Competitions) is drawn as three CSS bars in the
// Figma shell rather than an exported glyph — see AdminShell.css
// `.admin-nav__bars`. `navCompetitions` reuses the contest icon here only
// as a non-rendered fallback; AdminShell renders the bars for this key.
export const COMPETITIONS_KEY = "competitions";

export const ADMIN_NAV_PRIMARY: AdminNavItem[] = [
  { key: "dashboard", label: "Dashboard", path: "/dashboard", icon: navDashboard, gate: ESTABLISHED_ROLES, apiRoutes: ["GET admin/dashboard/stats"] },
  { key: "articles", label: "Articles", path: "/articles", icon: navArticles, gate: ESTABLISHED_ROLES, apiRoutes: ["GET admin/articles"] },
  { key: "users", label: "Users", path: "/users", icon: navUsers, gate: ESTABLISHED_ROLES, apiRoutes: ["GET admin/users"] },
  { key: "moderation", label: "Moderation", path: "/moderation", icon: navModeration, gate: ESTABLISHED_ROLES, apiRoutes: ["GET admin/moderation/reports"] },
  // Username reviews (B-139 part (c), Decision Log #467): the review route for a removed username. Moderator and
  // superadmin only, like the routes behind it (GET and POST /admin/username-reviews* answer an editor with a 403).
  {
    key: "username-reviews",
    label: "Username reviews",
    path: "/username-reviews",
    icon: navUsernameReviews,
    gate: [MODERATOR_ROLE, SUPERADMIN_ROLE],
    apiRoutes: ["GET admin/username-reviews"],
  },
  { key: "categories", label: "Categories", path: "/categories", icon: navCategories, gate: ESTABLISHED_ROLES, apiRoutes: ["GET admin/categories"] },
  { key: "contest", label: "Contest", path: "/contest", icon: navContest, gate: ESTABLISHED_ROLES, apiRoutes: ["GET admin/contest/cycles"] },
  // Talents weekly slate (Decision Log #649).
  { key: "talents", label: "Talents", path: "/talents", icon: navTalents, gate: ESTABLISHED_ROLES, apiRoutes: ["GET admin/talents/weeks"] },
  { key: COMPETITIONS_KEY, label: "Competitions", path: "/competitions", icon: navCompetitions, gate: ESTABLISHED_ROLES, apiRoutes: ["GET admin/competitions"] },
  // Tournaments (TRN-2C, Figma shell row after Competitions, 6014:12948 / TRN-2B): its own carbon:decision-tree glyph
  // (TRN-2D2, Decision Log #745), no longer the trophy Contest uses. nav-icons.test.ts fails if any two nav icon files
  // are byte-identical. In the nav for every role (TRN-4D: the coordinator's only row); a moderator only views, a coordinator works the matches.
  {
    key: "tournaments",
    label: "Tournaments",
    path: "/tournaments",
    icon: navTournaments,
    gate: TOURNAMENT_VIEWER_GATE,
    apiRoutes: ["GET admin/tournaments"],
  },
  // Clubs (R132 Figma, R134): after Tournaments, before Media. Its own carbon:badge glyph. Every role sees it (the coordinator
  // reads only); the Add and Edit buttons are the page's, gated by can.manageClubs.
  { key: "clubs", label: "Clubs", path: "/clubs", icon: navClubs, gate: CLUB_VIEWER_GATE, apiRoutes: ["GET admin/clubs"] },
  { key: "media", label: "Media", path: "/media", icon: navMedia, gate: ESTABLISHED_ROLES, apiRoutes: ["GET admin/media"] },
  // Audit log / My activity (Decision Log #464): in the nav for EVERY role. One label because the shell has no role
  // variants; the page title differs by role.
  { key: "activity", label: "Activity", path: "/activity", icon: navActivity, gate: ESTABLISHED_ROLES, apiRoutes: ["GET admin/action-log"] },
];

export const ADMIN_NAV_SETTINGS: AdminNavItem = {
  key: "settings",
  label: "Settings",
  path: "/settings",
  icon: navSettings,
  // The pinned Settings row is the one every established role has always seen (its Roles page tells an editor or a moderator
  // plainly that it is not for them), so its gate stays the three established roles plus the admin, who passes `superadmin`.
  // The routes behind it (GET admin/staff) name `superadmin`, which a tournament coordinator does not pass, so the coordinator
  // is the one role the row is hidden from (TRN-4C frame 1a draws no Settings row).
  gate: ESTABLISHED_ROLES,
  apiRoutes: ["GET admin/staff"],
};

export const ADMIN_NAV_ALL: AdminNavItem[] = [...ADMIN_NAV_PRIMARY, ADMIN_NAV_SETTINGS];

/** The rows of the sidebar a role sees (the same rule everywhere: roleMeetsGate). An unknown or missing role sees none. */
export function navItemsFor(role: string | undefined | null): { primary: AdminNavItem[]; settings: AdminNavItem | null } {
  return {
    primary: ADMIN_NAV_PRIMARY.filter((item) => roleMeetsGate(role, item.gate)),
    settings: roleMeetsGate(role, ADMIN_NAV_SETTINGS.gate) ? ADMIN_NAV_SETTINGS : null,
  };
}
