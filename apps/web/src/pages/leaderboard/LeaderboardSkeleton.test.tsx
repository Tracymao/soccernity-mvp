// The loading state looks like the loaded page: same container, same table, same columns per row, nothing to shift.
import { describe, it, expect, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import LeaderboardPageSkeleton, { LeaderboardRowsSkeleton } from "./LeaderboardSkeleton";

afterEach(cleanup);

describe("LeaderboardPageSkeleton", () => {
  it("draws inside the loaded page's container, with title, tabs, filter labels and the board table", () => {
    const { container } = render(<LeaderboardPageSkeleton isMobile={false} />);
    const page = container.firstElementChild as HTMLElement;
    expect(page.classList.contains("lb-page")).toBe(true);
    expect(screen.getByRole("heading", { name: "Leaderboard" })).toBeTruthy();
    expect(page.querySelector(".lb-tabs")?.textContent).toBe("OverallContestCompetition");
    expect([...page.querySelectorAll(".lb-filter__label")].map((l) => l.textContent)).toEqual([
      "SCOPE",
      "CLUB",
      "TIME PERIOD",
    ]);
    expect(page.querySelectorAll(".lb-filter-bar .lb-skeleton-control")).toHaveLength(3);
    expect(page.querySelector("table.lb-table.lb-table--overall")).not.toBeNull();
    expect(screen.getByRole("status").textContent).toContain("Loading the leaderboard");
  });
});

describe("LeaderboardRowsSkeleton", () => {
  it("desktop: the real header and rows with rank, avatar + name, club, 7-day change and points cells", () => {
    const { container } = render(<LeaderboardRowsSkeleton isMobile={false} count={5} />);
    expect([...container.querySelectorAll("th")].map((th) => th.textContent)).toEqual([
      "Rank",
      "Player",
      "Club",
      "7-day change",
      "Points",
    ]);
    const rows = container.querySelectorAll("tbody tr.lb-row");
    expect(rows).toHaveLength(5);
    for (const row of rows) {
      expect(row.querySelectorAll("td")).toHaveLength(5);
      expect(row.querySelector(".lb-player .sn-skeleton--circle")).not.toBeNull();
      expect(row.querySelector("td.lb-points")).not.toBeNull();
    }
  });

  it("mobile: the compact table, three cells per row, club line under the name", () => {
    const { container } = render(<LeaderboardRowsSkeleton isMobile />);
    expect(container.querySelector("table")?.className).toBe("lb-table lb-table--overall lb-table--compact");
    expect([...container.querySelectorAll("th")].map((th) => th.textContent)).toEqual(["#", "Player", "Pts"]);
    const row = container.querySelector("tbody tr") as HTMLElement;
    expect(row.querySelectorAll("td")).toHaveLength(3);
    expect(row.querySelectorAll(".lb-player__text .sn-skeleton")).toHaveLength(2);
  });
});
