import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import CompetitionDetailPage from "./CompetitionDetailPage";
import type { CompetitionDetail, CompetitionResultRow, CompetitionResults } from "../../api/competitions";

vi.mock("../../api/competitions", async () => {
  const actual = await vi.importActual<typeof import("../../api/competitions")>("../../api/competitions");
  return { ...actual, getCompetition: vi.fn(), getLeaderboardCompetitionResults: vi.fn() };
});

import { getCompetition, getLeaderboardCompetitionResults } from "../../api/competitions";
import { seedSession, clearSession } from "../../test/session";
import { detail, ownEntry } from "./testData";
import { ordinal } from "./resultsFormat";

const token = `${btoa("{}")}.${btoa(JSON.stringify({ sub: "me", role: "fan" }))}.sig`;
const desktop = 1280;

const row = (rank: number, over: Partial<CompetitionResultRow> = {}): CompetitionResultRow => ({
  entryId: `e${rank}`,
  userId: `u${rank}`,
  publicName: `Player ${rank}`,
  club: { id: "k", name: `Club ${rank}` },
  rank,
  score: 20 - rank,
  accuracy: 90 - rank,
  votes: null,
  ...over,
});

const results = (over: Partial<CompetitionResults> = {}): CompetitionResults => ({
  metric: "accuracy",
  items: [row(1), row(2, { userId: "me" }), row(3), row(4, { club: null })],
  hasMore: false,
  mine: { entryId: "e2", rank: 2, score: 18, accuracy: 88, votes: null },
  ...over,
});

async function showing(over: Partial<CompetitionDetail> = {}) {
  vi.mocked(getCompetition).mockResolvedValue(
    detail({ status: "published", canEnter: false, myEntries: [ownEntry()], results: results(), ...over }),
  );
  render(
    <MemoryRouter initialEntries={["/competitions/c1"]}>
      <Routes>
        <Route path="/competitions/:id" element={<CompetitionDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByRole("heading", { level: 1 });
}

const cells = (tableRow: HTMLElement) => within(tableRow).getAllByRole("cell").map((c) => c.textContent);
const bodyRows = () => within(screen.getByRole("table", { name: "Results" })).getAllByRole("row").slice(1);
const headers = () => screen.getAllByRole("columnheader").map((h) => h.textContent);

beforeEach(() => {
  window.innerWidth = desktop;
  clearSession();
  seedSession(token);
  vi.mocked(getCompetition).mockReset();
  vi.mocked(getLeaderboardCompetitionResults).mockReset();
});
afterEach(cleanup);

describe("Competition results on the detail page", () => {
  it("shows nothing of it before publication", async () => {
    await showing({ status: "judged", results: null });
    expect(screen.queryByRole("heading", { name: "Results" })).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("draws the podium for places 1 to 3 with the fixed points", async () => {
    await showing();
    const places = within(screen.getByRole("list", { name: "Top three" })).getAllByRole("listitem");
    expect(places.map((p) => p.textContent)).toEqual([
      "11Player 1+500 points",
      "22Player 2+300 points",
      "33Player 3+150 points",
    ]);
  });

  it("draws the ranked table: accuracy as a percentage, score, club, medals on 1 to 3", async () => {
    await showing();
    expect(headers()).toEqual(["Rank", "Player", "Club", "Accuracy", "Score"]);
    expect(cells(bodyRows()[0]).slice(2)).toEqual(["Club 1", "89%", "19"]);
    expect(bodyRows()[0].querySelector(".lb-medal--1")).not.toBeNull();
    expect(bodyRows()[3].querySelector(".lb-medal")).toBeNull();
    expect(cells(bodyRows()[3]).slice(2)).toEqual(["—", "86%", "16"]);
  });

  it("shows the club of a minor's row: the page hides no club (R120 fixed it in the API)", async () => {
    // The row is an under-18 player's: the API now sends their represented club like anyone else's, and the
    // table draws whatever club the row carries, for every place.
    await showing({
      results: results({
        items: [row(1, { publicName: "Under-18 winner", club: { id: "k9", name: "Youth Athletic" } }), row(2), row(3)],
      }),
    });
    expect(cells(bodyRows()[0])[1]).toContain("Under-18 winner");
    expect(cells(bodyRows()[0])[2]).toBe("Youth Athletic");
    expect(cells(bodyRows()[1])[2]).toBe("Club 2");
  });

  it("pins the caller's own place and highlights their row", async () => {
    await showing();
    expect(screen.getByText("You placed 2nd")).toBeTruthy();
    expect(bodyRows()[1].className).toContain("lb-row--you");
    expect(within(bodyRows()[1]).getByText("You")).toBeTruthy();
    expect(bodyRows()[0].className).not.toContain("lb-row--you");
    expect(screen.queryByText("You entered but didn’t place.")).toBeNull();
  });

  it("says when the caller entered but did not place", async () => {
    await showing({ results: results({ mine: { entryId: "e9", rank: null, score: 0, accuracy: 0, votes: null } }) });
    expect(screen.getByText("You entered but didn’t place.")).toBeTruthy();
    expect(screen.queryByText(/You placed/)).toBeNull();
  });

  it("says neither to someone who did not enter", async () => {
    await showing({ myEntries: [], results: results({ mine: null }) });
    expect(screen.queryByText(/You placed|didn’t place/)).toBeNull();
  });

  it("shows VOTES for Commentary", async () => {
    await showing({
      type: "commentary",
      mechanism: "community_vote",
      results: results({ metric: "votes", items: [row(1, { score: 12, votes: 12, accuracy: null })], mine: null }),
    });
    expect(headers()).toEqual(["Rank", "Player", "Club", "Votes", "Score"]);
    expect(cells(bodyRows()[0]).slice(3)).toEqual(["12", "12"]);
  });

  it("has no metric column for a competition scored by hand", async () => {
    await showing({ mechanism: "custom", results: results({ metric: null, mine: null }) });
    expect(headers()).toEqual(["Rank", "Player", "Club", "Score"]);
  });

  it("says when there are no placings", async () => {
    await showing({ myEntries: [], results: results({ items: [], mine: null }) });
    expect(screen.getByText("No placings in this competition.")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByRole("list", { name: "Top three" })).toBeNull();
  });

  it("shows only the caller's own place when the leaderboard is private", async () => {
    await showing({ leaderboardVisible: false, results: results({ items: [] }) });
    expect(screen.getByText("You placed 2nd")).toBeTruthy();
    expect(screen.getByText("Placings for this competition aren’t public.")).toBeTruthy();
    expect(screen.queryByText("No placings in this competition.")).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("stacks on mobile, keeping rank, player, metric and score", async () => {
    window.innerWidth = 390;
    await showing();
    expect(headers()).toEqual(["#", "Player", "Score"]);
    expect(screen.getByRole("table").className).toContain("lb-table--compact");
    const [rank, player, score] = cells(bodyRows()[0]);
    expect(rank).toContain("1");
    expect(player).toContain("Player 1");
    expect(player).toContain("Club 1");
    expect(score).toBe("1989% accuracy");
  });

  it("loads further places from the last rank shown, with a retry after a failure", async () => {
    vi.mocked(getLeaderboardCompetitionResults)
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValueOnce({ competition: null, items: [row(5)], nextCursor: null });
    await showing({ results: results({ hasMore: true }) });

    fireEvent.click(screen.getByRole("button", { name: "Show more" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Couldn’t load more");
    fireEvent.click(screen.getByRole("button", { name: "Show more" }));
    expect(await screen.findByText("Player 5")).toBeTruthy();
    expect(getLeaderboardCompetitionResults).toHaveBeenLastCalledWith(token, { competitionId: "c1", cursor: "4" });
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
  });

  it("prints ordinals", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 102, 111].map(ordinal)).toEqual([
      "1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "102nd", "111th",
    ]);
  });
});
