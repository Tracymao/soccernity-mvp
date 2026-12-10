// The Leaderboard reserves the page scrollbar's space (scrollbar-gutter: stable on <html>) ONLY while it is
// mounted, and the header note is left-aligned wherever it is stacked under the title. CSS is read as text.
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { MemoryRouter } from "react-router";
import LeaderboardPage from "./LeaderboardPage";

vi.mock("../api/leaderboard", async () => {
  const actual = await vi.importActual<typeof import("../api/leaderboard")>("../api/leaderboard");
  return { ...actual, getLeaderboard: vi.fn(() => new Promise(() => {})) };
});
vi.mock("../api/clubs", async () => {
  const actual = await vi.importActual<typeof import("../api/clubs")>("../api/clubs");
  return { ...actual, listClubs: vi.fn(() => new Promise(() => {})) };
});

afterEach(cleanup);

describe("Leaderboard scrollbar gutter", () => {
  it("adds the class to <html> while mounted and removes it on unmount", () => {
    expect(document.documentElement.classList.contains("lb-scrollbar-gutter")).toBe(false);
    const { unmount } = render(
      <MemoryRouter>
        <LeaderboardPage />
      </MemoryRouter>,
    );
    expect(document.documentElement.classList.contains("lb-scrollbar-gutter")).toBe(true);
    unmount();
    expect(document.documentElement.classList.contains("lb-scrollbar-gutter")).toBe(false);
  });

  it("the CSS scopes scrollbar-gutter to that class, and stacks + left-aligns the note at 800px and below", () => {
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "leaderboard/LeaderboardPage.css"), "utf8");
    expect(css).toMatch(/html\.lb-scrollbar-gutter\s*\{\s*scrollbar-gutter:\s*stable;\s*\}/);
    expect(css.match(/scrollbar-gutter/g)?.length).toBe(2); // the comment and the one rule
    expect(css).toMatch(/@media \(max-width: 800px\)\s*\{\s*\.lb-header\s*\{\s*flex-direction: column;\s*\}\s*\.lb-meta\s*\{\s*text-align: left;/);
  });
});
