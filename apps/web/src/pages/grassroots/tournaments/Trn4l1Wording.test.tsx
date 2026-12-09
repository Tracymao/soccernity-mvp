// TRN-4L1: "Not played" in the places that still said "Scheduled" in a finished tournament (the public match page and the
// player's own Fixtures tab), and the real start date on the tournament line. One rule decides the wording everywhere:
// isNotPlayed in matchShared.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import TournamentMatchPage from "./TournamentMatchPage";
import EntryMatchesPanel from "./EntryMatchesPanel";
import { managerMatch, playedResult, publicMatch } from "./matchTestData";
import { SMALL } from "./testData";
import { whenLine } from "./tournamentShared";
import { TournamentsApiError, type MyTournamentEntry } from "../../../api/tournaments";

vi.mock("../../../api/tournaments", async () => {
  const actual = await vi.importActual<typeof import("../../../api/tournaments")>("../../../api/tournaments");
  return { ...actual, getPublicTournament: vi.fn() };
});
vi.mock("../../../api/tournamentMatches", async () => {
  const actual = await vi.importActual<typeof import("../../../api/tournamentMatches")>("../../../api/tournamentMatches");
  return { ...actual, getPublicMatch: vi.fn(), listManagerMatches: vi.fn() };
});
vi.mock("../../../api/tournamentPlayers", async () => {
  const actual = await vi.importActual<typeof import("../../../api/tournamentPlayers")>("../../../api/tournamentPlayers");
  return { ...actual, listTournamentPlayers: vi.fn().mockResolvedValue([]) };
});
import { getPublicTournament } from "../../../api/tournaments";
import { getPublicMatch, listManagerMatches } from "../../../api/tournamentMatches";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("the public match page", () => {
  const open = () =>
    render(
      <MemoryRouter initialEntries={["/grassroots/tournaments/t-small/matches/m-1"]}>
        <Routes>
          <Route path="/grassroots/tournaments/:id/matches/:matchId" element={<TournamentMatchPage />} />
        </Routes>
      </MemoryRouter>,
    );
  const scheduled = (over = {}) => ({ ...publicMatch({ status: "scheduled", ...over }), teamSheets: null, scorers: null });

  it("says Not played for a scheduled match in a finished tournament", async () => {
    vi.mocked(getPublicTournament).mockResolvedValue({ ...SMALL, status: "finished" });
    vi.mocked(getPublicMatch).mockResolvedValue(scheduled());
    open();
    expect((await screen.findByText("Not played")).className).toContain("tm-chip--scheduled");
    expect(screen.queryByText("Scheduled")).toBeNull();
  });

  it("keeps Scheduled while the tournament is not finished", async () => {
    vi.mocked(getPublicTournament).mockResolvedValue({ ...SMALL, status: "running" });
    vi.mocked(getPublicMatch).mockResolvedValue(scheduled());
    open();
    expect(await screen.findByText("Scheduled")).not.toBeNull();
    expect(screen.queryByText("Not played")).toBeNull();
  });

  it("keeps Result in, Postponed and Cancelled in a finished tournament", async () => {
    vi.mocked(getPublicTournament).mockResolvedValue({ ...SMALL, status: "finished" });
    for (const [status, text] of [["finished", "Result in"], ["postponed", "Postponed"], ["cancelled", "Cancelled"]] as const) {
      vi.mocked(getPublicMatch).mockResolvedValue(scheduled({ status, result: status === "finished" ? playedResult(2, 1) : null }));
      const { unmount } = open();
      expect(await screen.findByText(text)).not.toBeNull();
      expect(screen.queryByText("Not played")).toBeNull();
      unmount();
    }
  });

  it("still draws the match, with its own word, when the tournament cannot be read", async () => {
    vi.mocked(getPublicTournament).mockRejectedValue(new TournamentsApiError("boom", { status: 500 }));
    vi.mocked(getPublicMatch).mockResolvedValue(scheduled());
    open();
    expect(await screen.findByText("Scheduled")).not.toBeNull();
  });
});

describe("the player's own Fixtures tab", () => {
  const ENTRY = { id: "e1", teamId: "t1", teamName: "Dunmore Athletic", tournamentId: "tn1", tournamentName: "Valley Open", status: "approved" } as MyTournamentEntry;
  beforeEach(() => {
    vi.mocked(listManagerMatches).mockResolvedValue({
      timezone: "Europe/London",
      items: [managerMatch({ id: "a", status: "scheduled" }), managerMatch({ id: "b", status: "finished", result: playedResult(3, 1) })],
    });
  });
  const show = async (tournamentStatus: MyTournamentEntry["tournamentStatus"]) => {
    render(
      <MemoryRouter>
        <EntryMatchesPanel token="tok" entry={{ ...ENTRY, tournamentStatus }} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("tab", { name: "Fixtures" }));
    await screen.findByText("Result in");
  };

  it("says Not played for a scheduled match once the tournament is finished, and leaves a result alone", async () => {
    await show("finished");
    expect(screen.getByText("Not played")).not.toBeNull();
    expect(screen.queryByText("Scheduled")).toBeNull();
    expect(screen.getByText("Result in")).not.toBeNull();
  });

  it("keeps Scheduled in a running tournament", async () => {
    await show("running");
    expect(screen.getByText("Scheduled")).not.toBeNull();
    expect(screen.queryByText("Not played")).toBeNull();
  });
});

describe("whenLine with the real start date", () => {
  const eighthDec = new Date(2026, 11, 8, 10, 0, 0);
  it("uses the real day when the API gives it, even when the planned day is still ahead", () => {
    expect(whenLine({ status: "running", startDate: "2026-12-20", startedOn: "2026-12-08" }, eighthDec)).toBe("Started 8 December 2026");
    expect(whenLine({ status: "finished", startDate: null, startedOn: "2026-11-07" }, eighthDec)).toBe("Started 7 November 2026");
  });
  it("falls back to the earlier wording when it does not", () => {
    expect(whenLine({ status: "running", startDate: "2026-12-20", startedOn: null }, eighthDec)).toBe("Started");
    expect(whenLine({ status: "running", startDate: "2026-12-08" }, eighthDec)).toBe("Started 8 December 2026");
  });
  it("never shows a start day for a tournament that has not started", () => {
    expect(whenLine({ status: "open", startDate: "2026-12-20", startedOn: "2026-12-08" }, eighthDec)).toBe("Starts 20 December 2026");
  });
});
