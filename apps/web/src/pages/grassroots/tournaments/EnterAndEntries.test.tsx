// Enter your team and My entries (TRN-2C). The API modules are mocked. The server's refusals are shown as it words
// them, never rewritten, and no person other than the signed-in organiser's own teams appears.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import EnterTeamPage from "./EnterTeamPage";
import MyEntriesSection from "./MyEntriesSection";
import { SMALL, LARGE } from "./testData";
import { TournamentsApiError, type MyTournamentEntry } from "../../../api/tournaments";
import { seedSession, clearSession } from "../../../test/session";

vi.mock("../../../api/tournaments", async () => {
  const actual = await vi.importActual<typeof import("../../../api/tournaments")>("../../../api/tournaments");
  return {
    ...actual,
    getPublicTournament: vi.fn(),
    submitTournamentEntry: vi.fn(),
    getMyTournamentEntries: vi.fn(),
    withdrawTournamentEntry: vi.fn(),
  };
});
vi.mock("../../../api/grassrootsRoster", () => ({ getMyTeams: vi.fn() }));
import {
  getPublicTournament,
  submitTournamentEntry,
  getMyTournamentEntries,
  withdrawTournamentEntry,
} from "../../../api/tournaments";
import { getMyTeams } from "../../../api/grassrootsRoster";

const TEAMS = [
  { id: "team-1", name: "Northgate Rovers", city: "Wexley", leagueType: "informal" as const },
  { id: "team-2", name: "Millside United", city: "Tarnby", leagueType: "school" as const },
];
const mine = (running = TEAMS) => ({ running, playing: [], invitations: [], requests: [] });

beforeEach(() => {
  clearSession();
  vi.resetAllMocks();
  vi.mocked(getPublicTournament).mockResolvedValue(SMALL);
  vi.mocked(getMyTeams).mockResolvedValue(mine());
});
afterEach(cleanup);

const enter = (search = "?area=a-n") =>
  render(
    <MemoryRouter initialEntries={[`/grassroots/tournaments/t-small/enter${search}`]}>
      <Routes>
        <Route path="/grassroots/tournaments/:id/enter" element={<EnterTeamPage />} />
      </Routes>
    </MemoryRouter>,
  );

describe("Enter your team", () => {
  it("asks a signed-out visitor to sign in and never lists teams", async () => {
    enter();
    expect(await screen.findByText("Sign in to enter a team")).not.toBeNull();
    expect(getMyTeams).not.toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/login");
  });

  it("keeps a back link to Tournaments when the tournament is not found (CH-H49)", async () => {
    seedSession("tok");
    vi.mocked(getPublicTournament).mockRejectedValue(new TournamentsApiError("Tournament not found", { status: 404 }));
    enter();
    expect(await screen.findByText("Tournament not found")).not.toBeNull();
    const back = screen.getByRole("link", { name: "← Tournaments" });
    expect(back.getAttribute("href")).toBe("/grassroots/tournaments");
    expect(back.className).toContain("tn-back");
  });

  it("says entries are closed when registration is closed", async () => {
    seedSession("tok");
    vi.mocked(getPublicTournament).mockResolvedValue({ ...SMALL, registrationOpen: false });
    enter();
    expect(await screen.findByText("Entries are closed")).not.toBeNull();
    expect(screen.getByText("Riverside Community Cup is not taking entries right now.")).not.toBeNull();
  });

  it("points a visitor with no team at Register your team", async () => {
    seedSession("tok");
    vi.mocked(getMyTeams).mockResolvedValue(mine([]));
    enter();
    expect(await screen.findByText("You have no teams yet")).not.toBeNull();
    expect(screen.getByRole("link", { name: "Register your team" }).getAttribute("href")).toBe("/grassroots/register");
  });

  it("submits the chosen team and the area from the link, then shows the success state", async () => {
    seedSession("tok");
    vi.mocked(submitTournamentEntry).mockResolvedValue({
      id: "e1",
      tournamentId: "t-small",
      teamId: "team-2",
      areaId: "a-n",
      status: "submitted",
    });
    enter();
    expect(await screen.findByText("You are entering Northgate Rovers in North. An admin will check the entry before it appears.")).not.toBeNull();
    fireEvent.click(screen.getByLabelText(/Millside United/));
    fireEvent.click(screen.getByRole("button", { name: "Submit entry" }));
    expect(await screen.findByText("Entry submitted")).not.toBeNull();
    expect(submitTournamentEntry).toHaveBeenCalledWith("tok", "team-2", "t-small", "a-n");
    expect(screen.getByText(/Millside United is entered in North and is waiting for approval/)).not.toBeNull();
    expect(screen.getByRole("link", { name: "View my entries" }).getAttribute("href")).toBe("/grassroots#my-entries");
  });

  it("uses the tournament's own area label and needs an area chosen", async () => {
    seedSession("tok");
    vi.mocked(getPublicTournament).mockResolvedValue(LARGE);
    enter("");
    expect(await screen.findByLabelText("County")).not.toBeNull();
    expect((screen.getByRole("button", { name: "Submit entry" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("option", { name: "Choose a county" })).not.toBeNull();
    fireEvent.change(screen.getByLabelText("County"), { target: { value: "c-3" } });
    expect((screen.getByRole("button", { name: "Submit entry" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("shows the server's refusal word for word", async () => {
    seedSession("tok");
    vi.mocked(submitTournamentEntry).mockRejectedValue(
      new TournamentsApiError("You can’t enter this tournament with this team right now.", { status: 403 }),
    );
    enter();
    fireEvent.click(await screen.findByRole("button", { name: "Submit entry" }));
    expect((await screen.findByRole("alert")).textContent).toBe("You can’t enter this tournament with this team right now.");
    expect(screen.queryByText("Entry submitted")).toBeNull();
  });

  it("shows an already-entered answer and keeps the form", async () => {
    seedSession("tok");
    vi.mocked(submitTournamentEntry).mockRejectedValue(
      new TournamentsApiError("This team has already entered this tournament.", { status: 409 }),
    );
    enter();
    fireEvent.click(await screen.findByRole("button", { name: "Submit entry" }));
    expect((await screen.findByRole("alert")).textContent).toContain("already entered");
    expect(screen.getByRole("button", { name: "Submit entry" })).not.toBeNull();
  });

  it("links to the consent page when the account is awaiting consent", async () => {
    seedSession("tok");
    vi.mocked(submitTournamentEntry).mockRejectedValue(
      new TournamentsApiError("This account is awaiting guardian consent and cannot access this feature yet.", {
        status: 403,
        code: "guardian_consent_pending",
      }),
    );
    enter();
    fireEvent.click(await screen.findByRole("button", { name: "Submit entry" }));
    expect(await screen.findByRole("link", { name: "Check consent status" })).not.toBeNull();
  });
});

const entry = (over: Partial<MyTournamentEntry> = {}): MyTournamentEntry => ({
  id: "e1",
  status: "submitted",
  decisionNote: null,
  createdAt: "2026-12-01T10:00:00.000Z",
  teamId: "team-1",
  teamName: "Northgate Rovers",
  city: "Wexley",
  areaId: "a-n",
  areaName: "North",
  areaLabel: "Area",
  tournamentId: "t-small",
  tournamentName: "Riverside Community Cup",
  tournamentStatus: "open",
  ...over,
});

const section = () =>
  render(
    <MemoryRouter>
      <MyEntriesSection token="tok" />
    </MemoryRouter>,
  );

describe("My entries", () => {
  it("shows each entry with its status, the area under the tournament's label, and the admin's note on a rejection", async () => {
    vi.mocked(getMyTournamentEntries).mockResolvedValue([
      entry(),
      entry({ id: "e2", status: "approved", teamName: "Millside United", areaLabel: "County", areaName: "Alder" }),
      entry({ id: "e3", status: "rejected", decisionNote: "Please enter the team where it plays." }),
      entry({ id: "e4", status: "withdrawn" }),
    ]);
    section();
    expect(await screen.findByText("Submitted")).not.toBeNull();
    expect(screen.getByText("Approved")).not.toBeNull();
    expect(screen.getByText("Millside United · County: Alder")).not.toBeNull();
    expect(screen.getByText("Note from the admin: Please enter the team where it plays.")).not.toBeNull();
    expect(screen.getAllByRole("link", { name: "Riverside Community Cup" })[0].getAttribute("href")).toBe(
      "/grassroots/tournaments/t-small",
    );
    // Withdraw only on a submitted or approved entry.
    expect(screen.getAllByRole("button", { name: /^Withdraw / })).toHaveLength(2);
  });

  it("never renders a person field the API was not expected to send", async () => {
    vi.mocked(getMyTournamentEntries).mockResolvedValue([
      { ...entry(), decidedByName: "Sam Moderator", organiserEmail: "ada@example.com" } as never,
    ]);
    const { container } = section();
    expect(await screen.findByText("Submitted")).not.toBeNull();
    for (const leaked of ["Sam Moderator", "ada@example.com"]) expect(container.textContent).not.toContain(leaked);
  });

  it("has an empty state", async () => {
    vi.mocked(getMyTournamentEntries).mockResolvedValue([]);
    section();
    expect(await screen.findByText(/You have not entered a team in a tournament yet/)).not.toBeNull();
  });

  it("confirms before withdrawing, then withdraws and reloads", async () => {
    vi.mocked(getMyTournamentEntries).mockResolvedValueOnce([entry()]).mockResolvedValue([entry({ status: "withdrawn" })]);
    vi.mocked(withdrawTournamentEntry).mockResolvedValue(undefined);
    section();
    fireEvent.click(await screen.findByRole("button", { name: "Withdraw Northgate Rovers from Riverside Community Cup" }));
    expect(screen.getByText("Withdraw Northgate Rovers from Riverside Community Cup?")).not.toBeNull();
    expect(withdrawTournamentEntry).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Withdraw entry" }));
    await waitFor(() => expect(withdrawTournamentEntry).toHaveBeenCalledWith("tok", "team-1", "e1"));
    expect(await screen.findByText("Northgate Rovers is withdrawn from Riverside Community Cup.")).not.toBeNull();
    expect(screen.queryByRole("button", { name: /^Withdraw / })).toBeNull();
  });

  it("keeps the entry when the organiser changes their mind", async () => {
    vi.mocked(getMyTournamentEntries).mockResolvedValue([entry()]);
    section();
    fireEvent.click(await screen.findByRole("button", { name: /^Withdraw Northgate/ }));
    fireEvent.click(screen.getByRole("button", { name: "Keep entry" }));
    expect(withdrawTournamentEntry).not.toHaveBeenCalled();
    expect(screen.queryByText(/will be removed from the tournament/)).toBeNull();
  });

  it("shows the server's refusal to withdraw as it comes", async () => {
    vi.mocked(getMyTournamentEntries).mockResolvedValue([entry()]);
    vi.mocked(withdrawTournamentEntry).mockRejectedValue(
      new TournamentsApiError("This tournament has started, so the entry can’t be withdrawn here.", { status: 409 }),
    );
    section();
    fireEvent.click(await screen.findByRole("button", { name: /^Withdraw Northgate/ }));
    fireEvent.click(screen.getByRole("button", { name: "Withdraw entry" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "This tournament has started, so the entry can’t be withdrawn here.",
    );
  });

  it("says so when the entries cannot be loaded", async () => {
    vi.mocked(getMyTournamentEntries).mockRejectedValue(new TournamentsApiError("x", { status: 500 }));
    section();
    expect((await screen.findByRole("alert")).textContent).toContain("Couldn’t load your entries");
  });
});
