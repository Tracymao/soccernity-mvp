// CH-H27: "See more" on each team's last matches and on the meetings list.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getTeamRecentMatches, type HeadToHead, type MatchSummary } from "../../api/sports";
import HeadToHeadSections from "./HeadToHeadSections";

vi.mock("../../api/sports", async () => {
  const actual = await vi.importActual<typeof import("../../api/sports")>("../../api/sports");
  return { ...actual, getTeamRecentMatches: vi.fn() };
});

const HOME = { id: "1", name: "Home", logo: null };
const AWAY = { id: "2", name: "Away", logo: null };

// A higher number is a later match.
const match = (n: number): MatchSummary => ({
  id: String(n),
  competition: "League",
  league: { id: "l", name: "League", season: "2026", round: null },
  venue: null,
  kickoffTime: new Date(Date.UTC(2026, 0, n)).toISOString(),
  status: "finished",
  statusDetail: "Finished",
  homeTeam: HOME,
  awayTeam: AWAY,
  homeScore: 1,
  awayScore: 0,
  score: "1 - 0",
});
const matches = (from: number, to: number) => Array.from({ length: from - to + 1 }, (_, i) => match(from - i));

const DATA: HeadToHead = {
  meetings: matches(10, 1),
  aggregate: { played: 10, homeTeamWins: 10, awayTeamWins: 0, draws: 0, homeTeamGoals: 10, awayTeamGoals: 0 },
  recentForm: { home: matches(30, 26), away: matches(30, 26) },
  updatedAt: null,
};

const section = (name: string) => screen.getByRole("heading", { name }).closest("section")!;
const rows = (name: string) => within(section(name)).getAllByRole("link");
const seeMore = (name: string) => within(section(name)).queryByRole("button", { name: /see more/i });

beforeEach(() => {
  vi.mocked(getTeamRecentMatches).mockReset();
  render(
    <MemoryRouter>
      <HeadToHeadSections data={DATA} homeTeam={HOME} awayTeam={AWAY} />
    </MemoryRouter>,
  );
});
afterEach(cleanup);

describe("H2H See more", () => {
  it("shows five at first without asking for more", () => {
    expect(rows("Last matches: Home")).toHaveLength(5);
    expect(rows("Last matches: Away")).toHaveLength(5);
    expect(getTeamRecentMatches).not.toHaveBeenCalled();
  });

  it("adds five per click to that team only, without duplicates, and goes away at the end", async () => {
    vi.mocked(getTeamRecentMatches)
      // 26 is already on screen.
      .mockResolvedValueOnce({ items: matches(26, 21), nextOffset: 5 })
      .mockResolvedValueOnce({ items: matches(20, 19), nextOffset: null });

    fireEvent.click(seeMore("Last matches: Home")!);
    expect((seeMore("Last matches: Home") ?? within(section("Last matches: Home")).getByRole("button")).hasAttribute("disabled")).toBe(true);

    await within(section("Last matches: Home")).findByRole("button", { name: /^see more/i });
    expect(rows("Last matches: Home")).toHaveLength(10);
    expect(rows("Last matches: Away")).toHaveLength(5);
    expect(getTeamRecentMatches).toHaveBeenLastCalledWith("1", { offset: 0, exclude: ["30", "29", "28", "27", "26"] });

    fireEvent.click(seeMore("Last matches: Home")!);
    await vi.waitFor(() => expect(rows("Last matches: Home")).toHaveLength(12));
    expect(getTeamRecentMatches).toHaveBeenLastCalledWith("1", { offset: 5, exclude: ["30", "29", "28", "27", "26"] });
    expect(seeMore("Last matches: Home")).toBeNull();
    expect(seeMore("Last matches: Away")).not.toBeNull();
    // Newest first, with the W pill kept.
    expect(rows("Last matches: Home")[11].getAttribute("href")).toBe("/sports-hub/matches/19");
    expect(within(rows("Last matches: Home")[11]).getByText("Win")).not.toBeNull();
  });

  it("keeps the rows on an error and loads on retry", async () => {
    vi.mocked(getTeamRecentMatches)
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValueOnce({ items: matches(25, 21), nextOffset: null });

    fireEvent.click(seeMore("Last matches: Away")!);
    expect(await screen.findByRole("alert")).not.toBeNull();
    expect(rows("Last matches: Away")).toHaveLength(5);

    fireEvent.click(within(section("Last matches: Away")).getByRole("button", { name: "Try again" }));
    await vi.waitFor(() => expect(rows("Last matches: Away")).toHaveLength(10));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("grows the meetings list by five, with no result pills", () => {
    expect(rows("Head to head")).toHaveLength(5);
    fireEvent.click(seeMore("Head to head")!);
    expect(rows("Head to head")).toHaveLength(10);
    expect(seeMore("Head to head")).toBeNull();
    expect(within(section("Head to head")).queryByText("Win")).toBeNull();
    expect(getTeamRecentMatches).not.toHaveBeenCalled();
  });
});
