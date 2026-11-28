import { describe, expect, it } from "vitest";
import { averageGoals, newestFirst, resultFor } from "./h2h";

const played = (homeScore: number | null, awayScore: number | null) => ({
  status: "finished" as const,
  homeTeam: { id: "a", name: "A", logo: null },
  awayTeam: { id: "b", name: "B", logo: null },
  homeScore,
  awayScore,
});

describe("h2h", () => {
  it("gives the result from the named team's side", () => {
    expect(resultFor(played(2, 1), "a")).toBe("W");
    expect(resultFor(played(2, 1), "b")).toBe("L");
    expect(resultFor(played(0, 0), "b")).toBe("D");
    expect(resultFor(played(null, null), "a")).toBeNull();
    expect(resultFor(played(1, 0), "z")).toBeNull();
    expect(resultFor({ ...played(1, 0), status: "live" }, "a")).toBeNull();
  });

  it("orders newest first and averages goals to one place", () => {
    const rows = [{ kickoffTime: "2025-01-01T00:00:00Z" }, { kickoffTime: "2026-01-01T00:00:00Z" }];
    expect(newestFirst(rows)[0]).toBe(rows[1]);
    const aggregate = { played: 3, homeTeamWins: 1, awayTeamWins: 1, draws: 1, homeTeamGoals: 4, awayTeamGoals: 3 };
    expect(averageGoals(aggregate)).toBe("2.3");
  });
});
