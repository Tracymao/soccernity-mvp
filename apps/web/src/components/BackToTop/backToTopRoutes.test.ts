// CH-H43: the opt-out list must stay in step with the router, so a renamed route does not silently
// start showing the arrow.
import { describe, it, expect } from "vitest";
import routerSource from "../../app/router.tsx?raw";
import { BACK_TO_TOP_OPT_OUT_ROUTES, isBackToTopOptedOut } from "./backToTopRoutes";

const routerPaths = new Set([...routerSource.matchAll(/path:\s*"([^"]+)"/g)].map((match) => match[1]));

describe("back-to-top opt-out list", () => {
  it("gives every pattern a reason", () => {
    for (const entry of BACK_TO_TOP_OPT_OUT_ROUTES) expect(entry.reason.length).toBeGreaterThan(5);
  });

  it.each(BACK_TO_TOP_OPT_OUT_ROUTES.map((entry) => entry.pattern))("%s exists in the router", (pattern) => {
    const relative = pattern.replace(/^\//, "");
    const base = relative.replace(/\/\*$/, "");
    const inRouter = (candidate: string) => routerPaths.has(candidate) || routerPaths.has(candidate.replace(/^settings\//, ""));
    const hasChild = [...routerPaths].some((path) => path.startsWith(`${base}/`));
    expect(inRouter(relative) || (relative.endsWith("/*") && (inRouter(base) || hasChild))).toBe(true);
  });

  it("matches the listed families and leaves content pages alone", () => {
    expect(isBackToTopOptedOut("/messages")).toBe(true);
    expect(isBackToTopOptedOut("/messages/new")).toBe(true);
    expect(isBackToTopOptedOut("/guardian-consent")).toBe(true);
    expect(isBackToTopOptedOut("/guardian-consent/confirm")).toBe(true);
    expect(isBackToTopOptedOut("/two-factor-recovery/confirm")).toBe(true);
    for (const shown of ["/", "/blog", "/blog/a1", "/sports-hub/matches/m1", "/leaderboard", "/contest/voting", "/terms", "/privacy", "/profile", "/settings/privacy", "/banter"]) {
      expect(isBackToTopOptedOut(shown)).toBe(false);
    }
  });
});
