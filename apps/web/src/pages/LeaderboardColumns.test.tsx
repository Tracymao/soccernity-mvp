// Fixed column widths and no shift when the data arrives (Decision Log #869): the skeleton and the loaded tables
// share one column definition, long names are cut on one line, and the stylesheet carries the fixed layout.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import LeaderboardPage from "./LeaderboardPage";
import { LeaderboardRowsSkeleton } from "./leaderboard/LeaderboardSkeleton";
import CompetitionResultsTable from "./leaderboard/CompetitionResultsTable";

vi.mock("../api/clubs", async () => ({
  ...(await vi.importActual<typeof import("../api/clubs")>("../api/clubs")),
  listClubs: vi.fn(async () => ({ items: [], nextCursor: null })),
}));
vi.mock("../api/leaderboard", async () => ({
  ...(await vi.importActual<typeof import("../api/leaderboard")>("../api/leaderboard")),
  getLeaderboard: vi.fn(),
}));
vi.mock("../api/competitions", async () => ({
  ...(await vi.importActual<typeof import("../api/competitions")>("../api/competitions")),
  listLeaderboardCompetitions: vi.fn(async () => ({ items: [], nextCursor: null })),
}));
vi.mock("../api/users", async () => ({
  ...(await vi.importActual<typeof import("../api/users")>("../api/users")),
  getUser: vi.fn(async () => ({ id: "user-1", representedClub: null })),
}));
vi.mock("../api/contest", async () => ({
  ...(await vi.importActual<typeof import("../api/contest")>("../api/contest")),
  getCurrentContest: vi.fn(async () => ({})),
}));

import { getLeaderboard } from "../api/leaderboard";
import { seedSession, clearSession } from "../test/session";

const b64 = (value: object) => btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fakeAccessToken = () => `${b64({ alg: "none" })}.${b64({ sub: "user-1", role: "fan" })}.sig`;

afterEach(cleanup);
beforeEach(() => {
  clearSession();
  vi.mocked(getLeaderboard).mockReset();
});

function renderPage() {
  render(
    <MemoryRouter initialEntries={["/leaderboard"]}>
      <LeaderboardPage />
    </MemoryRouter>,
  );
}

const LONG_NAME = "Oluwafemi Adebayo-Ogunleye the Third of Lagos Island and Mainland Sunday League";
const LONG_CLUB = "Association Sportive Universitaire de la Ville de Port Harcourt et des Environs United";

const here = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(here, "leaderboard/LeaderboardPage.css"), "utf8");
const rule = (selector: string): string => {
  const match = css.match(new RegExp(`(?:^|\\n)${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\{([^}]*)\\}`));
  return match ? match[1] : "";
};
const widthsOf = (table: Element) => [...table.querySelectorAll("colgroup col")].map((c) => (c as HTMLElement).style.width);

describe("Leaderboard fixed columns", () => {
  it("skeleton and loaded Overall tables share one column definition, desktop and compact", async () => {
    seedSession(fakeAccessToken());
    for (const [width, columns] of [
      [1440, 5],
      [500, 3],
    ] as const) {
      window.innerWidth = width;
      const skeleton = render(<LeaderboardRowsSkeleton isMobile={width <= 820} />);
      const skeletonTable = skeleton.container.querySelector("table") as HTMLTableElement;
      const skeletonWidths = widthsOf(skeletonTable);
      expect(skeletonWidths).toHaveLength(columns);
      expect(skeletonTable.querySelectorAll("th")).toHaveLength(columns);
      skeleton.unmount();

      vi.mocked(getLeaderboard).mockResolvedValue({
        items: [{ userId: "u1", publicName: LONG_NAME, points: 3318, rank: 1, club: { id: "c", name: LONG_CLUB } }],
        nextCursor: null,
      } as never);
      renderPage();
      await screen.findByTitle(LONG_NAME);
      const loadedTable = screen.getAllByRole("table")[0];
      expect(widthsOf(loadedTable)).toEqual(skeletonWidths);
      expect(loadedTable.querySelectorAll("th")).toHaveLength(columns);
      expect(loadedTable.querySelectorAll("tbody tr td")).toHaveLength(columns);
      cleanup();
    }
    window.innerWidth = 1024;
  });

  it("a very long player and club name stay in one cell each, with the ellipsis class and the full text in title", async () => {
    seedSession(fakeAccessToken());
    window.innerWidth = 1440;
    vi.mocked(getLeaderboard).mockResolvedValue({
      items: [{ userId: "u1", publicName: LONG_NAME, points: 10, rank: 1, club: { id: "c", name: LONG_CLUB } }],
      nextCursor: null,
    } as never);
    renderPage();
    const name = await screen.findByTitle(LONG_NAME);
    expect(name.className).toBe("lb-player__name-text");
    expect(name.textContent).toBe(LONG_NAME);
    expect(name.closest("td")?.querySelectorAll(".lb-player__name-text")).toHaveLength(1);
    const clubCell = screen.getByTitle(LONG_CLUB);
    expect(clubCell.tagName).toBe("TD");
    expect(clubCell.className).toBe("lb-club");
    expect(clubCell.closest("tr")?.querySelectorAll("td")).toHaveLength(5);
    window.innerWidth = 1024;
  });

  it("the CSS fixes the table layout and gives name, club and handle one-line ellipsis; the page has a min-height", () => {
    expect(rule(".lb-table--overall,\n.lb-table--results")).toMatch(/table-layout:\s*fixed/);
    expect(rule(".lb-table--overall td.lb-club,\n.lb-table--results td.lb-club")).toMatch(/text-overflow:\s*ellipsis/);
    expect(rule(".lb-table--overall td.lb-club,\n.lb-table--results td.lb-club")).toMatch(/white-space:\s*nowrap/);
    const nameRule = rule(".lb-table .lb-player__name-text,\n.lb-table .lb-player__handle");
    expect(nameRule).toMatch(/text-overflow:\s*ellipsis/);
    expect(nameRule).toMatch(/white-space:\s*nowrap/);
    expect(nameRule).toMatch(/overflow:\s*hidden/);
    expect(rule(".lb-page")).toMatch(/min-height:\s*calc\(100vh - var\(--sn-chrome-height/);
  });
});

describe("Competition results table columns", () => {
  it("uses the shared fixed column definition, one col per header, with and without a metric", () => {
    const row = { entryId: "e1", userId: "u1", rank: 1, publicName: LONG_NAME, club: { id: "c", name: LONG_CLUB }, score: 5 };
    for (const [metric, columns] of [
      ["votes", 5],
      [null, 4],
    ] as const) {
      window.innerWidth = 1440;
      const { container, unmount } = render(
        <CompetitionResultsTable rows={[{ ...row, votes: 2, accuracy: null } as never]} metric={metric as never} myUserId={null} label="Results" />,
      );
      const table = container.querySelector("table") as HTMLTableElement;
      expect(table.querySelectorAll("colgroup col")).toHaveLength(columns);
      expect(table.querySelectorAll("th")).toHaveLength(columns);
      expect(table.querySelectorAll("td")).toHaveLength(columns);
      expect(table.querySelectorAll(".lb-player__name-text")).toHaveLength(1);
      unmount();
    }
    window.innerWidth = 1024;
  });
});
