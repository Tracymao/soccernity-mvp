// @vitest-environment node
/* global process */
import { describe, it, vi } from "vitest";
import { createRequire } from "node:module";
import { redirectShots } from "./adminSweepStatesFullRedirect";

// FA-2: retakes admin states of the sweep-3 runner (pagesSweepStates.test.ts) against today's code, without
// copying its mocks. The old runner is imported as it stands and its writes are redirected: screenshots go to
// docs/screens/web-states-sweep-4/ as JPEG and its INDEX files are dropped. Admin states only, at 1280 only
// (other widths are walked through with a stub page, so nothing is rendered for them).
//
// Run (from apps/web, admin dev server up: cd apps/admin && npx vite --port 5198 --strictPort):
//   SWEEP_STATES=1 SWEEP_ONLY=<states> npx vitest run src/pages/adminSweepStatesFullRetake.test.ts -t "^(?!a32-admin-narrow)"
// Without SWEEP_ONLY the states in adminSweepStatesFullRetake.list are taken.
// SWEEP_VERIFY_DIR=<dir outside the repo> writes full PNGs of every admin state there instead, to compare
// with the sweep-3 files.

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

if (ENABLED) {
  process.env.SWEEP_MATCH = "^admin-";
  if (!process.env.SWEEP_VERIFY_DIR && !process.env.SWEEP_ONLY) {
    const { readFileSync } = createRequire(import.meta.url)("node:fs");
    const list = new URL("./adminSweepStatesFullRetake.list", import.meta.url);
    process.env.SWEEP_ONLY = String(readFileSync(list, "utf8")).trim().split(/\s+/).join(",");
  }
  redirectShots();
}

if (ENABLED) {
  await import("./pagesSweepStates.test");
} else {
  describe.skip("sweep-3 admin retakes", () => {
    it("is skipped without SWEEP_STATES=1", () => {});
  });
}
