// @vitest-environment node
/* global process */
import { describe, it, vi } from "vitest";
import { createRequire } from "node:module";

// DM-3: the admin screens in dark (and in light, to compare with main). The states and mocks are the sweep-3
// runner's (pagesSweepStates.test.ts), imported as they stand; its pictures are renamed and its INDEX files are not
// written. One state per admin route, then the main dialogs and sign-in steps. All names are made up.
//
// Run (from apps/web, admin dev server up: cd apps/admin && npx vite --port 5198 --strictPort):
//   SWEEP_STATES=1 SWEEP_OUT=<dir> npx vitest run src/pages/adminSweepStatesFullDarkMode.test.ts -t "^(?!a32-admin-narrow)" --maxWorkers=1
//   SWEEP_THEME=light takes the same states with a light device, to compare two checkouts pixel by pixel.
//   SWEEP_CONTRAST=<file> appends, per shot, the visible text under 4.5:1 (one JSON line each).

const ENABLED = process.env.SWEEP_STATES === "1";
const { appendFileSync } = createRequire(import.meta.url)("node:fs");

const STATES = [
  // one per route
  "admin-login-empty", "admin-reset-password-form", "admin-dashboard-populated", "admin-talents-weeks-populated",
  "admin-talent-week-full-draft", "admin-articles-populated", "admin-article-images-three-placed", "admin-users-populated",
  "admin-invite-one-ready", "admin-invitations-list", "admin-incorrect-details-populated", "admin-dob-requests-populated",
  "admin-user-detail-notices-on", "admin-dob-correction-form", "admin-moderation-open-populated", "admin-report-detail-open-post",
  "admin-appeal-review-pending", "admin-held-investigations-populated", "admin-contact-enquiries-populated",
  "admin-contact-enquiry-detail-new", "admin-media-review-queue-populated", "admin-media-review-item-picture",
  "admin-suspected-illegal-list-populated", "admin-suspected-illegal-detail-open", "admin-username-reviews-populated",
  "admin-username-review-detail-pending", "admin-categories-populated", "admin-category-add-filled", "admin-contest-running",
  "admin-contest-history-populated", "admin-contest-form-create-filled", "admin-contest-impressions-no-finalists",
  "admin-contest-cycle-detail-entries-open", "admin-contest-form-edit-open", "admin-competitions-populated",
  "admin-competition-create-empty", "admin-competition-manage-closed-voting-open", "admin-tournaments-populated",
  "admin-tournament-create-empty", "admin-age-proofs-queue-populated", "admin-age-proof-review-opened",
  "admin-tournament-detail-draft-ready", "admin-tournament-entries-populated", "admin-matches-populated-load-more",
  "admin-match-add-filled", "admin-result-enter-scorers", "admin-match-edit-populated", "admin-generate-preview-all-areas",
  "admin-schedule-preview", "admin-standings-populated", "admin-progression-preview", "admin-entry-players-populated",
  "admin-clubs-populated", "admin-media-populated", "admin-media-preview-image", "admin-media-upload-selected",
  "admin-settings-roles-populated", "admin-add-role-errors", "admin-edit-role-loaded", "admin-delete-role-confirm",
  "admin-points-caps-loaded", "admin-profile-view", "admin-search-results-all-groups", "admin-activity-audit-populated",
  "admin-not-found",
  // sign-in steps, forms, dialogs and busy or refused states
  "admin-login-wrong-password", "admin-login-code-wrong", "admin-login-enrol-qr", "admin-login-enrol-backup-codes",
  "admin-profile-password-form", "admin-profile-2fa-turn-off-dialog", "admin-user-detail-suspend-dialog",
  "admin-deactivate-blocked-own", "admin-points-caps-confirm", "admin-settings-roles-reset-dialog",
  "admin-talent-week-publish-dialog", "admin-generate-replace-dialog", "admin-standings-tie-dialog",
  "admin-article-create-cover-picker-images", "admin-stage-settings-editable",
  // defined below: not among the sweep-3 states at these widths
  "admin-not-found", "admin-dashboard-menu-open",
];

vi.mock("node:fs", async (importOriginal) => {
  const fs = await importOriginal<typeof import("node:fs")>();
  const ours = (p: unknown) => typeof p === "string" && p.includes("web-states-sweep-3");
  const writeFileSync = ((p: unknown, ...rest: unknown[]) => {
    if (ours(p)) return;
    (fs.writeFileSync as (...a: unknown[]) => void)(p, ...rest);
  }) as typeof fs.writeFileSync;
  return { ...fs, default: { ...fs, writeFileSync }, writeFileSync };
});

/* eslint-disable @typescript-eslint/no-explicit-any */
/** Gives every browser context the wanted device colour scheme and sends the pictures to SWEEP_OUT as JPEG. */
function redirect(theme: "light" | "dark", out: string, audit: () => unknown) {
  const { chromium } = createRequire(import.meta.url)("playwright");
  const launch = chromium.launch.bind(chromium);
  chromium.launch = async (...args: unknown[]) => {
    const browser = await launch(...args);
    const newContext = browser.newContext.bind(browser);
    browser.newContext = async (options: any) => {
      const context = await newContext({ ...options, colorScheme: theme });
      const newPage = context.newPage.bind(context);
      context.newPage = async () => {
        const page = await newPage();
        // A frozen clock, so two runs draw the same dates and countdowns.
        await page.clock.setFixedTime(new Date("2026-12-31T12:00:00.000Z"));
        const shoot = page.screenshot.bind(page);
        page.screenshot = async (o: any) => {
          const name = String(o.path).split("/").pop()!;
          if (name.includes("-fail-")) return shoot(o);
          if (o.fullPage) await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
          if (process.env.SWEEP_CONTRAST) {
            appendFileSync(process.env.SWEEP_CONTRAST, JSON.stringify({ shot: name, theme, items: await page.evaluate(audit) }) + "\n");
          }
          const file = name.replace("-after-", "-").replace(/\.png$/, process.env.SWEEP_PNG ? ".png" : ".jpg");
          return shoot({ ...o, path: `${out}/${file}`, ...(process.env.SWEEP_PNG ? {} : { type: "jpeg", quality: 55 }) });
        };
        return page;
      };
      return context;
    };
    return browser;
  };
}

if (ENABLED) {
  if (!process.env.SWEEP_OUT) throw new Error("SWEEP_OUT is needed");
  process.env.SWEEP_ONLY ||= STATES.join(",");
  const { contrastAudit } = await import("./pagesSweepStatesFullHarness");
  redirect(process.env.SWEEP_THEME === "light" ? "light" : "dark", process.env.SWEEP_OUT, contrastAudit);
  const { mkdirSync } = createRequire(import.meta.url)("node:fs");
  mkdirSync(process.env.SWEEP_OUT, { recursive: true });
  const S = (await import("./pagesSweepStates.test")) as any;
  const openMenu = async (pg: any) => {
    await pg.getByRole("button", { name: "Menu" }).click();
    await pg.locator("#admin-narrow-nav").waitFor({ state: "visible" });
  };
  describe("DM-3 extra admin states", () => {
    it("takes the page not found and the narrow menu", () =>
      S.runAll([
        S.A32({ state: "admin-not-found", route: "/no-such-page", fixture: "signed in", ready: "That Admin Console path doesn’t exist." }),
        S.A32({ state: "admin-dashboard-menu-open", route: "/settings", fixture: "640 wide, Menu pressed", ready: "Tola Bello", widths: [640], act: openMenu }),
      ]), 120000);
  });
} else {
  describe.skip("DM-3 admin dark states", () => {
    it("is skipped without SWEEP_STATES=1", () => {});
  });
}
