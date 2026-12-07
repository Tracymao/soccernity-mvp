// "Show more" on the public Tournaments list and an area's team list (TRN-2D3). The API module is mocked and answers
// the `limit`, `cursor` and `nextCursor` of TRN-2D1. Page sizes are 24 tournaments and 50 teams (display choices).
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter, Route, Routes } from "react-router";
import TournamentsListPage from "./TournamentsListPage";
import TournamentAreaPage from "./TournamentAreaPage";
import { LARGE, SMALL } from "./testData";
import { TournamentsApiError, type PublicAreaTeams, type PublicTournament, type PublicTournamentPage } from "../../../api/tournaments";
import { clearSession } from "../../../test/session";

vi.mock("../../../api/tournaments", async () => {
  const actual = await vi.importActual<typeof import("../../../api/tournaments")>("../../../api/tournaments");
  return { ...actual, listPublicTournaments: vi.fn(), getPublicTournament: vi.fn(), getPublicAreaTeams: vi.fn() };
});
import { listPublicTournaments, getPublicTournament, getPublicAreaTeams } from "../../../api/tournaments";

beforeEach(() => {
  clearSession();
  vi.mocked(listPublicTournaments).mockReset();
  vi.mocked(getPublicTournament).mockReset();
  vi.mocked(getPublicAreaTeams).mockReset();
});
afterEach(cleanup);

function at(path: string, pattern: string, element: ReactNode) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={pattern} element={element} />
      </Routes>
    </MemoryRouter>,
  );
}

// The tournament rows: every link except the page's own back link (CH-H49).
const rows = () => screen.getAllByRole("link").filter((link) => !link.classList.contains("tn-back"));
const cups = (from: number, count: number): PublicTournament[] =>
  Array.from({ length: count }, (_, i) => ({ ...SMALL, stages: [], id: `t-${from + i}`, name: `Cup ${from + i}` }));
const tournamentPage = (items: PublicTournament[], nextCursor: string | null): PublicTournamentPage => ({ items, nextCursor });
const squads = (from: number, count: number) =>
  Array.from({ length: count }, (_, i) => ({ name: `Team ${String(from + i).padStart(3, "0")}`, city: "Wexley" }));
const teamPage = (teams: PublicAreaTeams["teams"], nextCursor: string | null): PublicAreaTeams => ({ areaName: "North", teams, nextCursor });

/** A promise the spec settles by hand, to look at the loading state. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("Tournaments list: Show more", () => {
  const open = () => at("/grassroots/tournaments", "/grassroots/tournaments", <TournamentsListPage />);

  it("asks for 24, shows the button while the API has more, and reads on with the cursor it gave", async () => {
    vi.mocked(listPublicTournaments)
      .mockResolvedValueOnce(tournamentPage(cups(1, 24), "cursor-1"))
      .mockResolvedValueOnce(tournamentPage(cups(25, 5), null));
    open();
    expect(await screen.findByText("Cup 1")).not.toBeNull();
    expect(listPublicTournaments).toHaveBeenLastCalledWith({ limit: 24 });
    expect(rows()).toHaveLength(24);
    // More to show: the button, and no end line yet.
    expect(screen.queryByText("That’s all the tournaments.")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show more" }));
    expect(await screen.findByText("Cup 29")).not.toBeNull();
    expect(listPublicTournaments).toHaveBeenLastCalledWith({ limit: 24, cursor: "cursor-1" });
    expect(rows()).toHaveLength(29);
    // End: the button is gone and the end line shows.
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("That’s all the tournaments.");
  });

  it("keeps the rows and disables the button while the next page loads", async () => {
    const next = deferred<PublicTournamentPage>();
    vi.mocked(listPublicTournaments).mockResolvedValueOnce(tournamentPage(cups(1, 24), "cursor-1")).mockReturnValueOnce(next.promise);
    open();
    await screen.findByText("Cup 1");
    fireEvent.click(screen.getByRole("button", { name: "Show more" }));
    const loading = (await screen.findByRole("button", { name: "Loading…" })) as HTMLButtonElement;
    expect(loading.disabled).toBe(true);
    expect(rows()).toHaveLength(24);
    // A second press while loading is not sent.
    fireEvent.click(loading);
    expect(listPublicTournaments).toHaveBeenCalledTimes(2);
    await act(async () => next.resolve(tournamentPage(cups(25, 1), null)));
    expect(await screen.findByText("Cup 25")).not.toBeNull();
  });

  it("says so when more cannot be loaded, keeps the rows, and tries the same page again", async () => {
    vi.mocked(listPublicTournaments)
      .mockResolvedValueOnce(tournamentPage(cups(1, 24), "cursor-1"))
      .mockRejectedValueOnce(new TournamentsApiError("down", { status: 500 }))
      .mockResolvedValueOnce(tournamentPage(cups(25, 2), null));
    open();
    await screen.findByText("Cup 1");
    fireEvent.click(screen.getByRole("button", { name: "Show more" }));
    expect((await screen.findByRole("alert")).textContent).toBe("We couldn’t load more tournaments.");
    expect(rows()).toHaveLength(24);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Cup 26")).not.toBeNull();
    expect(listPublicTournaments).toHaveBeenLastCalledWith({ limit: 24, cursor: "cursor-1" });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("That’s all the tournaments.");
  });

  it("shows nothing extra when a full page is also the last page", async () => {
    vi.mocked(listPublicTournaments).mockResolvedValue(tournamentPage(cups(1, 24), null));
    open();
    await screen.findByText("Cup 24");
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });
});

describe("Area team list: Show more", () => {
  const open = () =>
    at("/grassroots/tournaments/t-small/areas/a-n", "/grassroots/tournaments/:id/areas/:areaId", <TournamentAreaPage />);
  const cards = () => document.querySelectorAll(".grassroots-card");

  it("asks for 50, reads on with the cursor, and ends with its own line", async () => {
    vi.mocked(getPublicTournament).mockResolvedValue({ ...SMALL, areas: [{ id: "a-n", name: "North", approvedTeamCount: 70 }] });
    vi.mocked(getPublicAreaTeams)
      .mockResolvedValueOnce(teamPage(squads(1, 50), "cursor-1"))
      .mockResolvedValueOnce(teamPage(squads(51, 20), null));
    open();
    expect(await screen.findByText("Team 001")).not.toBeNull();
    expect(getPublicAreaTeams).toHaveBeenLastCalledWith("t-small", "a-n", { limit: 50 });
    expect(cards()).toHaveLength(50);
    // The teams endpoint has no total, so the count is the tournament page's approved number while more remain.
    expect(screen.getByText("70 teams")).not.toBeNull();
    expect(screen.queryByText("That’s all the teams in this area.")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show more" }));
    expect(await screen.findByText("Team 070")).not.toBeNull();
    expect(getPublicAreaTeams).toHaveBeenLastCalledWith("t-small", "a-n", { limit: 50, cursor: "cursor-1" });
    expect(cards()).toHaveLength(70);
    expect(screen.getByText("70 teams")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("That’s all the teams in this area.");
  });

  it("never shows a count lower than the rows on screen", async () => {
    // The tournament page's number is older than the list (a team was approved since): the rows win.
    vi.mocked(getPublicTournament).mockResolvedValue({ ...LARGE, id: "t-small", areas: [{ id: "a-n", name: "North", approvedTeamCount: 3 }] });
    vi.mocked(getPublicAreaTeams).mockResolvedValue(teamPage(squads(1, 50), "cursor-1"));
    open();
    await screen.findByText("Team 001");
    expect(screen.getByText("50 teams")).not.toBeNull();
  });

  it("keeps the teams, says so, and retries the same page when more cannot be loaded", async () => {
    vi.mocked(getPublicTournament).mockResolvedValue(SMALL);
    vi.mocked(getPublicAreaTeams)
      .mockResolvedValueOnce(teamPage(squads(1, 50), "cursor-1"))
      .mockRejectedValueOnce(new TournamentsApiError("down", { status: 500 }))
      .mockResolvedValueOnce(teamPage(squads(51, 1), null));
    open();
    await screen.findByText("Team 001");
    fireEvent.click(screen.getByRole("button", { name: "Show more" }));
    expect((await screen.findByRole("alert")).textContent).toBe("We couldn’t load more teams in this area.");
    expect(cards()).toHaveLength(50);
    expect(screen.getByRole("heading", { name: "North" })).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Team 051")).not.toBeNull();
    expect(getPublicAreaTeams).toHaveBeenLastCalledWith("t-small", "a-n", { limit: 50, cursor: "cursor-1" });
    expect(cards()).toHaveLength(51);
  });

  it("shows the button disabled as Loading while the next page comes", async () => {
    vi.mocked(getPublicTournament).mockResolvedValue(SMALL);
    const next = deferred<PublicAreaTeams>();
    vi.mocked(getPublicAreaTeams).mockResolvedValueOnce(teamPage(squads(1, 50), "cursor-1")).mockReturnValueOnce(next.promise);
    open();
    await screen.findByText("Team 001");
    fireEvent.click(screen.getByRole("button", { name: "Show more" }));
    expect(((await screen.findByRole("button", { name: "Loading…" })) as HTMLButtonElement).disabled).toBe(true);
    expect(cards()).toHaveLength(50);
    await act(async () => next.resolve(teamPage(squads(51, 1), null)));
    expect(await screen.findByText("Team 051")).not.toBeNull();
  });

  it("has no button or end line for a short list", async () => {
    vi.mocked(getPublicTournament).mockResolvedValue(SMALL);
    vi.mocked(getPublicAreaTeams).mockResolvedValue(teamPage(squads(1, 2), null));
    open();
    await screen.findByText("Team 001");
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByText("2 teams")).not.toBeNull();
  });
});
