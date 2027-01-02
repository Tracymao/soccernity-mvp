// CH-H43: where the shell's back-to-top arrow must NOT appear.
//
// The arrow is on by default for every page under AppShell and is governed by the length rule
// (it only shows after 1.5 viewports of scroll, so a short page can never show it). This list is
// the route opt-out for pages where an arrow would be wrong even when the page is long. Add a
// pattern here (React Router syntax, matched against the pathname) with a one-line reason.
import { matchPath, useLocation, useParams } from "react-router";

export interface BackToTopOptOut {
  pattern: string;
  reason: string;
}

export const BACK_TO_TOP_OPT_OUT_ROUTES: readonly BackToTopOptOut[] = [
  // Chat: threads open at the newest message at the bottom; chat keeps its own "jump to latest".
  { pattern: "/messages/*", reason: "chat threads scroll to the newest message; an arrow to the top fights that" },
  { pattern: "/banter/:roomId", reason: "a Banter room is a chat thread (the /banter room list stays on the length rule)" },

  // Safeguarding flows under AppShell: short and deliberate, nothing should compete with the main action.
  { pattern: "/guardian-consent/*", reason: "guardian consent, reinstatement and roster-approval pages" },
  { pattern: "/guardian-consent", reason: "the minor's own consent status page" },
  { pattern: "/verify-email", reason: "short single-purpose verification page" },
  { pattern: "/report", reason: "short report form" },

  // Nothing to scroll.
  { pattern: "/scouting", reason: "Coming soon page" },
  { pattern: "/academy", reason: "Coming soon page" },
  // Not Found is the "*" splat route; it cannot be a pattern here, see isNotFoundRoute().

  // Settings leaf pages: short. The hubs (/settings/menu, /account, /privacy, /security,
  // /notifications, /display) are deliberately NOT listed, so they follow the length rule.
  { pattern: "/settings/account/change-password", reason: "settings leaf" },
  { pattern: "/settings/account/information", reason: "settings leaf" },
  { pattern: "/settings/account/information/change-email", reason: "settings leaf" },
  { pattern: "/settings/account/deactivate", reason: "settings leaf" },
  { pattern: "/settings/account/delete", reason: "settings leaf" },
  { pattern: "/settings/account/club-representation", reason: "settings leaf" },
  { pattern: "/settings/privacy/blocked", reason: "settings leaf" },
  { pattern: "/settings/privacy/direct-messages", reason: "settings leaf" },
  { pattern: "/settings/privacy/your-posts", reason: "settings leaf" },
  { pattern: "/settings/privacy/download-data", reason: "settings leaf" },
  { pattern: "/settings/security/two-factor", reason: "settings leaf; two-factor page" },
  { pattern: "/settings/notifications/filters", reason: "settings leaf" },
  { pattern: "/settings/notifications/push", reason: "settings leaf" },
  { pattern: "/settings/notifications/email", reason: "settings leaf" },
  { pattern: "/settings/notifications/muted-accounts", reason: "settings leaf" },
  { pattern: "/settings/display/accessibility", reason: "settings leaf" },
  { pattern: "/settings/display/density", reason: "redirects to the display settings" },
  { pattern: "/settings/display/language", reason: "settings leaf" },
  { pattern: "/settings/display/data-usage", reason: "settings leaf" },

  // Routes under AuthChrome (logo-only top bar) never mount AppShell, so they never show the arrow
  // today. Listed so the rule still holds if one of them is ever moved under AppShell.
  { pattern: "/login", reason: "short single-purpose form" },
  { pattern: "/signup", reason: "short single-purpose form" },
  { pattern: "/signup/clubs", reason: "onboarding step" },
  { pattern: "/forgot-password", reason: "short single-purpose form" },
  { pattern: "/reset-password", reason: "short single-purpose form" },
  { pattern: "/verify-email/prompt", reason: "short single-purpose page" },
  { pattern: "/create-profile", reason: "onboarding step" },
  { pattern: "/continue", reason: "onboarding resolver" },
  { pattern: "/account/inactive", reason: "short single-purpose page" },
  { pattern: "/two-factor-recovery/*", reason: "two-factor recovery: safeguarding-adjacent, deliberate" },
  { pattern: "/email-change/confirm", reason: "short emailed-link confirmation" },
];

export function isBackToTopOptedOut(pathname: string): boolean {
  return BACK_TO_TOP_OPT_OUT_ROUTES.some(({ pattern }) => matchPath({ path: pattern, end: true }, pathname) !== null);
}

/**
 * True when the arrow must not render for the current route: an opt-out pattern above, or Not Found.
 * Not Found renders from the router's "*" splat route, which a pattern cannot express, so it is
 * recognised by the splat param (no other route under AppShell is a splat). useParams, not
 * useMatches: AppShell is also mounted in plain MemoryRouter tests, and useMatches needs a data router.
 */
export function useBackToTopSuppressed(): boolean {
  const { pathname } = useLocation();
  const isNotFound = useParams()["*"] !== undefined;
  return isNotFound || isBackToTopOptedOut(pathname);
}
