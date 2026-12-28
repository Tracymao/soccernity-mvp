// @vitest-environment node
/* global process */
import { describe, it, vi } from "vitest";
import { createRequire } from "node:module";

// FA-1: retakes chosen states of the sweep-3 runner (pagesSweepStates.test.ts) against today's code, into
// docs/screens/web-states-sweep-4/, without copying its mocks. The old runner is imported as it stands; its
// writes are redirected here: screenshots go to sweep-4 as JPEG and its INDEX files are dropped. Which states
// are retaken is SWEEP_ONLY (a comma list; the default is the list in RETAKE below, the sweep-3 web shots that
// no longer matched the code). Web states only: the admin states are never in the list.
//
// Run (from apps/web, dev server up on 5199):
//   SWEEP_STATES=1 npx vitest run src/pages/pagesSweepStatesFullRetake.test.ts
// SWEEP_VERIFY_DIR=<dir outside the repo> writes full PNGs there instead, to compare with the sweep-3 files.

const ENABLED = process.env.SWEEP_STATES === "1";

vi.mock("node:fs", async (importOriginal) => {
  const fs = await importOriginal<typeof import("node:fs")>();
  const ours = (p: unknown) => typeof p === "string" && p.includes("web-states-sweep-3");
  const writeFileSync = ((p: unknown, ...rest: unknown[]) => {
    if (ours(p)) return; // the old INDEX.md and index.json are left as they are
    (fs.writeFileSync as (...a: unknown[]) => void)(p, ...rest);
  }) as typeof fs.writeFileSync;
  return { ...fs, default: { ...fs, writeFileSync }, writeFileSync };
});

// The sweep-3 web states that differed from their committed pictures on 2026-12-28 (header avatar, button
// wording and other changes since they were taken). The rest were pixel-identical and are reused as they are.
const RETAKE: string[] = [
  "article-hero-and-related-with-image",
  "article-not-found",
  "article-signed-in",
  "bants-list",
  "bants-no-results",
  "bants-post-page",
  "bants-room",
  "blog-empty-signed-in",
  "blog-error-signed-in",
  "blog-results-signed-in",
  "club-fan-page",
  "club-fan-page-error",
  "club-fan-page-feed-error",
  "club-fan-page-not-found",
  "clubs-empty",
  "clubs-error",
  "clubs-filter-empty",
  "clubs-list",
  "clubs-loading",
  "community-narrow-1200",
  "community-narrow-1200-messages-open",
  "community-narrow-820",
  "competition-detail-closed",
  "competition-detail-error",
  "competition-detail-loading",
  "competition-detail-not-eligible-age",
  "competition-detail-not-eligible-consent",
  "competition-detail-not-found",
  "competition-detail-not-open-yet",
  "competition-detail-open-can-enter",
  "competition-detail-open-entered",
  "competition-detail-prediction-fixtures",
  "competition-detail-prediction-not-entered",
  "competition-detail-published-results",
  "competition-detail-voting-open",
  "competition-enter",
  "competition-enter-closed",
  "competition-enter-confirm",
  "competition-enter-empty",
  "competition-enter-error",
  "competition-enter-limit",
  "competition-enter-loading",
  "competition-enter-not-eligible",
  "competition-enter-refused",
  "competition-enter-youre-in",
  "competition-predict",
  "competition-predict-error",
  "competition-predict-loading",
  "competition-predict-not-eligible",
  "competition-predict-rows",
  "competition-predict-rows-locked-voided",
  "competition-results-did-not-place",
  "competition-results-hand-scored",
  "competition-results-no-placings",
  "competition-results-not-entered",
  "competition-results-placed",
  "competition-results-prediction-accuracy",
  "competition-results-private-leaderboard",
  "competition-results-show-more",
  "competition-results-show-more-error",
  "competition-results-show-more-loading",
  "competition-vote-empty",
  "competition-vote-entries",
  "competition-vote-error",
  "competition-vote-loading",
  "competition-vote-move-offer",
  "competition-vote-sensitive",
  "competition-vote-still-checked",
  "competitions-list",
  "competitions-list-empty",
  "competitions-list-error",
  "competitions-list-loading",
  "contest-between-weeks-before-final",
  "contest-between-weeks-forfeited",
  "contest-between-weeks-no-winners",
  "contest-between-weeks-winners",
  "contest-completed",
  "contest-entries-so-far-empty",
  "contest-entries-so-far-error",
  "contest-entries-so-far-loading",
  "contest-entries-so-far-populated",
  "contest-error",
  "contest-final-live",
  "contest-final-upload",
  "contest-forfeit-popup",
  "contest-forfeit-popup-two-weeks",
  "contest-loading",
  "contest-no-final",
  "contest-upcoming",
  "contest-week-forfeited",
  "cover-crop-dialog",
  "cover-crop-image-too-small",
  "create-profile-flagged",
  "create-profile-illustration-pane",
  "create-profile-images-chosen",
  "edit-profile-deactivate-saving",
  "edit-profile-delete-saving",
  "final-entry-closed",
  "final-entry-finalist-upload",
  "final-entry-not-finalist",
  "final-entry-submitted",
  "final-week-carousel",
  "final-week-carousel-focus",
  "final-week-carousel-hover",
  "final-week-carousel-single-page",
  "mc-alert-header-busy",
  "mc-alert-header-error",
  "mc-alert-header-finished",
  "mc-alert-header-off",
  "mc-alert-header-on",
  "mc-alert-header-started-live",
  "mc-alert-header-unavailable-409",
  "mc-header-error",
  "mc-status-live",
  "mc-status-scheduled",
  "mc-summary-error",
  "muted-accounts-all-off",
  "muted-accounts-all-on",
  "muted-accounts-error",
  "muted-accounts-load-more",
  "muted-accounts-load-more-failed",
  "muted-accounts-load-more-loading",
  "muted-accounts-loading",
  "muted-accounts-some-on",
  "notifications-competition-rows",
  "notifications-contest-rows",
  "notifications-empty",
  "notifications-error",
  "notifications-feed",
  "notifications-guardian-and-tournament",
  "notifications-load-more",
  "notifications-loading",
  "notifications-media-decisions",
  "notifications-no-unread",
  "notifications-username-review-declined",
  "notifications-username-review-reinstated",
  "privacy-signed-in",
  "profile-other-block-dialog",
  "profile-other-blocked-by-you",
  "profile-other-media-empty",
  "profile-other-media-error",
  "profile-other-media-load-more",
  "profile-other-media-load-more-error",
  "profile-other-media-loading",
  "profile-other-media-populated",
  "profile-other-menu-open",
  "profile-other-minor-media-empty",
  "profile-other-minor-media-populated",
  "profile-other-minor-posts-empty",
  "profile-other-minor-posts-populated",
  "profile-other-not-found-blocked-by-owner",
  "profile-other-pinned-final-entry",
  "profile-other-pinned-final-entry-revealed",
  "profile-other-posts-empty",
  "profile-other-posts-error",
  "profile-other-posts-load-more-error",
  "profile-other-posts-loading",
  "profile-other-posts-populated",
  "profile-other-private-non-follower",
  "profile-own-link-focus",
  "profile-own-link-hover",
  "profile-own-media-empty",
  "profile-own-media-error",
  "profile-own-media-load-more",
  "profile-own-media-load-more-error",
  "profile-own-media-loading",
  "profile-own-media-populated",
  "profile-own-minor-media-empty",
  "profile-own-minor-media-populated",
  "profile-own-minor-posts-empty",
  "profile-own-minor-posts-populated",
  "profile-own-pinned-final-entry",
  "profile-own-pinned-final-entry-revealed",
  "profile-own-posts-empty",
  "profile-own-posts-error",
  "profile-own-posts-load-more-error",
  "profile-own-posts-loading",
  "profile-own-posts-populated",
  "profile-own-private-note",
  "profile-own-saved-empty",
  "profile-own-saved-populated",
  "removed-comment",
  "removed-post-notice",
  "search-trending",
  "settings-accessibility-both-off",
  "settings-accessibility-increase-contrast-on",
  "settings-accessibility-reduce-motion-on",
  "sh-alert-card-busy",
  "sh-alert-card-error",
  "sh-alert-card-off-and-on",
  "sh-alert-card-signed-out",
  "sh-alert-card-tooltip-off",
  "sh-alert-card-tooltip-on",
  "sh-alert-card-unavailable-started",
  "sh-list-empty",
  "sh-list-empty-date-picker",
  "sh-list-error",
  "sh-list-loading",
  "sh-list-populated",
  "sh-list-populated-with-stories",
  "terms-signed-in",
  "username-review-can-request",
  "username-review-declined",
  "username-review-error-could-not-send",
  "username-review-error-too-many",
  "username-review-form",
  "username-review-pending",
  "username-review-sent",
  "username-review-submitting",
  "username-review-window-passed",
  "which-club-load-failed",
];

// Calls the sweep-3 mocks never covered because the page did not make them when those pictures were taken. They
// are answered only where the old runner would have answered "not mocked"; a state's own mocks always win.
const SUPPLEMENT: Array<[RegExp, unknown]> = [[/^\/users\/[^/]+\/mutes$/, { items: [], nextCursor: null }]];

/* eslint-disable @typescript-eslint/no-explicit-any */
if (ENABLED) {
  const verifyDir = process.env.SWEEP_VERIFY_DIR;
  if (!verifyDir) process.env.SWEEP_ONLY ??= RETAKE.join(",");
  const { chromium } = createRequire(import.meta.url)("playwright");
  const launch = chromium.launch.bind(chromium);
  chromium.launch = async (...args: unknown[]) => {
    const browser = await launch(...args);
    const newContext = browser.newContext.bind(browser);
    browser.newContext = async (options: unknown) => {
      const context = await newContext(options);
      const newPage = context.newPage.bind(context);
      context.newPage = async () => {
        const page = await newPage();
        const missed = new Set<string>();
        const route = page.route.bind(page);
        page.route = (pattern: unknown, handler: (r: any) => unknown) =>
          route(pattern, (r: any) => {
            const fulfill = r.fulfill.bind(r);
            r.fulfill = (o: any) => {
              if (o?.status !== 404 || !String(o.body).includes("not mocked")) return fulfill(o);
              const pathname = new URL(r.request().url()).pathname;
              const hit = SUPPLEMENT.find(([re]) => re.test(pathname));
              if (hit) return fulfill({ ...o, status: 200, body: JSON.stringify(hit[1]) });
              missed.add(pathname);
              return fulfill(o);
            };
            return handler(r);
          });
        const shoot = page.screenshot.bind(page);
        page.screenshot = async (o: any) => {
          // A full-page picture of a scrolled page draws the off-screen skip link over the content.
          if (o.fullPage) await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
          const name = String(o.path).split("/").pop()!;
          if (missed.size) process.stdout.write(`NOT MOCKED ${name}: ${[...missed].join(" ")}\n`);
          if (verifyDir) return shoot({ ...o, path: `${verifyDir}/${name}` });
          const file = name.replace("-after-", "-").replace(/\.png$/, ".jpg");
          return shoot({ ...o, path: String(o.path).replace(/web-states-sweep-3\/.*$/, `web-states-sweep-4/${file}`), type: "jpeg", quality: 60 });
        };
        return page;
      };
      return context;
    };
    return browser;
  };
}

if (ENABLED) {
  await import("./pagesSweepStates.test");
} else {
  describe.skip("sweep-3 retakes", () => {
    it("is skipped without SWEEP_STATES=1", () => {});
  });
}
