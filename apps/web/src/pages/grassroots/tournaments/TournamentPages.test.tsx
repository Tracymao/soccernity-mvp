// The public tournament pages (TRN-2C): list, tournament page, area page. The API module is mocked; nothing here
// names a place, so the same specs run on a 3-area "Area" tournament and a 20-area "County" one.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter, Route, Routes } from "react-router";
import TournamentsListPage from "./TournamentsListPage";
import TournamentPage from "./TournamentPage";
import TournamentAreaPage from "./TournamentAreaPage";
import { SMALL, LARGE, withAreas } from "./testData";
import { TournamentsApiError, type PublicTournament, type PublicTournamentPage } from "../../../api/tournaments";
import { seedSession, clearSession } from "../../../test/session";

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

const page = (items: PublicTournament[], nextCursor: string | null = null): PublicTournamentPage => ({ items, nextCursor });

function at(path: string, pattern: string, element: ReactNode) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={pattern} element={element} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("Tournaments list", () => {
  it("lists tournaments with status, place and start date, linking to each one, and sends no token", async () => {
    vi.mocked(listPublicTournaments).mockResolvedValue(
      page([
        { ...SMALL, stages: [] },
        { ...LARGE, status: "open", registrationOpen: false },
        { ...LARGE, id: "t-run", name: "Running Cup", status: "running", startDate: "2026-11-07" },
      ]),
    );
    at("/grassroots/tournaments", "/grassroots/tournaments", <TournamentsListPage />);
    expect(await screen.findByText("Riverside Community Cup")).not.toBeNull();
    expect(screen.getByText("Open")).not.toBeNull();
    expect(screen.getByText("Registration closed")).not.toBeNull();
    expect(screen.getByText("Running")).not.toBeNull();
    expect(screen.getByText("Riverside State, United Kingdom")).not.toBeNull();
    expect(screen.getByText("Starts 14 March 2027")).not.toBeNull();
    expect(screen.getByText("Start date to be confirmed")).not.toBeNull();
    expect(screen.getByText("Started 7 November 2026")).not.toBeNull();
    expect(screen.getByRole("link", { name: /Riverside Community Cup/ }).getAttribute("href")).toBe(
      "/grassroots/tournaments/t-small",
    );
    // A public read: no token. The first page asks for 24.
    expect(listPublicTournaments).toHaveBeenCalledWith({ limit: 24 });
    // Three rows and no next page: no button, and no end line either.
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
    expect(screen.queryByText("That’s all the tournaments.")).toBeNull();
  });

  it("has an empty state", async () => {
    vi.mocked(listPublicTournaments).mockResolvedValue(page([]));
    at("/grassroots/tournaments", "/grassroots/tournaments", <TournamentsListPage />);
    expect(await screen.findByText("No tournaments yet")).not.toBeNull();
  });

  // CH-H49: the way back to Grassroots shows in every state.
  describe("back link", () => {
    const expectBack = () => {
      const back = screen.getByRole("link", { name: "← Grassroots" });
      expect(back.getAttribute("href")).toBe("/grassroots");
      expect(back.className).toContain("tn-back");
    };

    it("shows while the list is loading", () => {
      vi.mocked(listPublicTournaments).mockReturnValue(new Promise(() => {}));
      at("/grassroots/tournaments", "/grassroots/tournaments", <TournamentsListPage />);
      expectBack();
    });

    it("shows when the list failed to load", async () => {
      vi.mocked(listPublicTournaments).mockRejectedValue(new TournamentsApiError("down", { status: 500 }));
      at("/grassroots/tournaments", "/grassroots/tournaments", <TournamentsListPage />);
      await screen.findByRole("alert");
      expectBack();
    });

    it("shows when the list is empty", async () => {
      vi.mocked(listPublicTournaments).mockResolvedValue(page([]));
      at("/grassroots/tournaments", "/grassroots/tournaments", <TournamentsListPage />);
      await screen.findByText("No tournaments yet");
      expectBack();
    });

    it("shows when tournaments are listed", async () => {
      vi.mocked(listPublicTournaments).mockResolvedValue(page([{ ...SMALL, stages: [] }]));
      at("/grassroots/tournaments", "/grassroots/tournaments", <TournamentsListPage />);
      await screen.findByText("Riverside Community Cup");
      expectBack();
    });
  });

  it("shows an error and retries", async () => {
    vi.mocked(listPublicTournaments).mockRejectedValueOnce(new TournamentsApiError("down", { status: 500 }));
    vi.mocked(listPublicTournaments).mockResolvedValueOnce(page([{ ...SMALL, stages: [] }]));
    at("/grassroots/tournaments", "/grassroots/tournaments", <TournamentsListPage />);
    expect((await screen.findByRole("alert")).textContent).toContain("Couldn’t load tournaments");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Riverside Community Cup")).not.toBeNull();
  });
});

describe("Tournament page", () => {
  const open = () => at("/grassroots/tournaments/t-small", "/grassroots/tournaments/:id", <TournamentPage />);

  it("shows the tournament with 3 areas, using its own word for an area", async () => {
    vi.mocked(getPublicTournament).mockResolvedValue(SMALL);
    open();
    expect(await screen.findByRole("heading", { name: "Riverside Community Cup" })).not.toBeNull();
    expect(screen.getByText(/Team organisers can enter a team in any area\./)).not.toBeNull();
    expect(screen.getByRole("heading", { name: "Teams by area" })).not.toBeNull();
    expect(screen.getByText("Area knockout")).not.toBeNull();
    expect(screen.getByText("5 teams")).not.toBeNull();
    expect(screen.getByText("1 team")).not.toBeNull();
    expect(screen.getByText("No teams yet")).not.toBeNull();
    expect(screen.getByRole("link", { name: /North/ }).getAttribute("href")).toBe(
      "/grassroots/tournaments/t-small/areas/a-n",
    );
    // No search box for a short list; no age anywhere on the web page.
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.queryByText(/17/)).toBeNull();
  });

  it("shows 20 areas under the tournament's own label, with a start date to be confirmed", async () => {
    vi.mocked(getPublicTournament).mockResolvedValue(LARGE);
    at("/grassroots/tournaments/t-large", "/grassroots/tournaments/:id", <TournamentPage />);
    expect(await screen.findByRole("heading", { name: "Teams by county" })).not.toBeNull();
    expect(screen.getByText("Start date to be confirmed")).not.toBeNull();
    expect(screen.getByText("Highland Province, Kenya")).not.toBeNull();
    expect(screen.getAllByRole("link", { name: /County [A-T]/ })).toHaveLength(20);
    expect(screen.getByText("County knockout")).not.toBeNull();
    expect(screen.getByText("Final stage")).not.toBeNull();
    expect(screen.queryByRole("searchbox")).toBeNull();
  });

  it("offers a search above 24 areas and filters by name", async () => {
    vi.mocked(getPublicTournament).mockResolvedValue(withAreas(30));
    at("/grassroots/tournaments/t-large", "/grassroots/tournaments/:id", <TournamentPage />);
    const search = await screen.findByRole("searchbox", { name: "Search local government by name" });
    expect(screen.getAllByRole("link", { name: /Place/ })).toHaveLength(30);
    fireEvent.change(search, { target: { value: "place 3" } });
    expect(screen.getAllByRole("link", { name: /Place/ })).toHaveLength(2);
    fireEvent.change(search, { target: { value: "zzz" } });
    expect(screen.getByRole("status").textContent).toContain("No local government matches");
  });

  it.each([
    ["running", true, "This tournament is under way."],
    ["finished", false, "This tournament has finished."],
  ] as const)("says what a %s tournament is", async (status, registrationOpen, note) => {
    vi.mocked(getPublicTournament).mockResolvedValue({ ...SMALL, status, registrationOpen });
    open();
    expect(await screen.findByText(note)).not.toBeNull();
  });

  it("says registration is closed", async () => {
    vi.mocked(getPublicTournament).mockResolvedValue({ ...SMALL, registrationOpen: false });
    open();
    expect(await screen.findByText("Registration is closed. No more teams can be entered right now.")).not.toBeNull();
  });

  it("answers a hidden or missing tournament with not found", async () => {
    vi.mocked(getPublicTournament).mockRejectedValue(new TournamentsApiError("Tournament not found", { status: 404 }));
    open();
    expect(await screen.findByText("Tournament not found")).not.toBeNull();
  });
});

describe("Area page", () => {
  const open = () =>
    at(
      "/grassroots/tournaments/t-small/areas/a-n",
      "/grassroots/tournaments/:id/areas/:areaId",
      <TournamentAreaPage />,
    );

  beforeEach(() => {
    vi.mocked(getPublicTournament).mockResolvedValue(SMALL);
    vi.mocked(getPublicAreaTeams).mockResolvedValue({
      areaName: "North",
      teams: [
        { name: "Northgate Rovers", city: "Wexley" },
        { name: "Millside United", city: "Tarnby" },
      ],
      nextCursor: null,
    });
  });

  it("lists the approved teams (name and city only) and offers no entry to a signed-out visitor", async () => {
    open();
    expect(await screen.findByRole("heading", { name: "North" })).not.toBeNull();
    expect(screen.getByText("Area in Riverside Community Cup")).not.toBeNull();
    expect(screen.getByText("Northgate Rovers")).not.toBeNull();
    expect(screen.getByText("Wexley")).not.toBeNull();
    expect(screen.getByText("2 teams")).not.toBeNull();
    expect(screen.queryByRole("link", { name: "Enter your team" })).toBeNull();
    expect(getPublicAreaTeams).toHaveBeenCalledWith("t-small", "a-n", { limit: 50 });
  });

  it("never renders a person field the API was not expected to send", async () => {
    vi.mocked(getPublicAreaTeams).mockResolvedValue({
      areaName: "North",
      teams: [
        { name: "Northgate Rovers", city: "Wexley", organiserName: "Ada Organiser", organiserUsername: "ada_o", playerCount: 9137 },
      ],
      nextCursor: null,
    } as never);
    open();
    expect(await screen.findByText("Northgate Rovers")).not.toBeNull();
    for (const leaked of ["Ada Organiser", "ada_o", "9137"]) expect(document.body.textContent).not.toContain(leaked);
  });

  it("offers Enter your team to a signed-in visitor while registration is open, carrying the area", async () => {
    seedSession("tok");
    open();
    const link = await screen.findByRole("link", { name: "Enter your team" });
    expect(link.getAttribute("href")).toBe("/grassroots/tournaments/t-small/enter?area=a-n");
  });

  it("hides the entry link once registration is closed", async () => {
    seedSession("tok");
    vi.mocked(getPublicTournament).mockResolvedValue({ ...SMALL, registrationOpen: false });
    open();
    await screen.findByRole("heading", { name: "North" });
    expect(screen.queryByRole("link", { name: "Enter your team" })).toBeNull();
  });

  it("has an empty state", async () => {
    vi.mocked(getPublicAreaTeams).mockResolvedValue({ areaName: "North", teams: [], nextCursor: null });
    open();
    expect(await screen.findByText("No approved teams yet")).not.toBeNull();
  });

  it("answers an unknown area with not found", async () => {
    vi.mocked(getPublicAreaTeams).mockRejectedValue(new TournamentsApiError("Area not found", { status: 404 }));
    open();
    await waitFor(() => expect(screen.getByText("Tournament not found")).not.toBeNull());
    expect(within(document.body).queryByText("Northgate Rovers")).toBeNull();
  });
});
