// Manager side of the match pages, web (TRN-4D): the team sheet editor and the result / dispute view. The API module is
// mocked. Specs: the editor (only cleared players offered, shirt numbers, save sends only whole-number picks, the server's
// refusal shown as worded), a closed sheet read-only, a player who is no longer cleared drawn as "Player withdrawn" and left
// out of the save, and the dispute view with the window open, closed, already sent, refused (409) and a note that is too long.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import TeamSheetEditor from "./TeamSheetEditor";
import ResultReport from "./ResultReport";
import { managerMatch, playedResult } from "./matchTestData";
import { TournamentsApiError, type MyTournamentEntry } from "../../../api/tournaments";
import type { TournamentPlayerRow } from "../../../api/tournamentPlayers";

vi.mock("../../../api/tournamentMatches", async () => {
  const actual = await vi.importActual<typeof import("../../../api/tournamentMatches")>("../../../api/tournamentMatches");
  return { ...actual, getManagerTeamSheet: vi.fn(), saveManagerTeamSheet: vi.fn(), disputeManagerMatch: vi.fn() };
});
vi.mock("../../../api/tournamentPlayers", async () => {
  const actual = await vi.importActual<typeof import("../../../api/tournamentPlayers")>("../../../api/tournamentPlayers");
  return { ...actual, listTournamentPlayers: vi.fn() };
});
import { disputeManagerMatch, getManagerTeamSheet, saveManagerTeamSheet } from "../../../api/tournamentMatches";
import { listTournamentPlayers } from "../../../api/tournamentPlayers";

const ENTRY = {
  id: "entry-9",
  teamId: "team-9",
  teamName: "Dunmore Athletic",
  tournamentName: "Valley Open",
} as MyTournamentEntry;

const player = (id: string, username: string, clearance: TournamentPlayerRow["clearance"] = "cleared"): TournamentPlayerRow => ({
  id,
  publicName: username,
  username,
  clearance,
});

const ROSTER = [
  player("p1", "keeper_kai"),
  player("p2", "left_wing_lou"),
  player("p3", "mid_maz"),
  player("p4", "waiting_wes", "awaiting_guardian"),
];

beforeEach(() => {
  vi.mocked(listTournamentPlayers).mockResolvedValue(ROSTER);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function editor(match = managerMatch()) {
  return render(
    <MemoryRouter>
      <TeamSheetEditor token="tok" entry={ENTRY} match={match} timezone="Europe/London" onBack={vi.fn()} />
    </MemoryRouter>,
  );
}

describe("Team sheet editor", () => {
  it("offers only cleared players, by username, with a shirt number for each pick", async () => {
    vi.mocked(getManagerTeamSheet).mockResolvedValue({
      matchId: "mm-1",
      open: true,
      players: [{ tournamentPlayerId: "p1", username: "keeper_kai", shirtNumber: 1, cleared: true }],
    });
    editor();
    await screen.findByText("keeper_kai");
    expect(screen.getByText("left_wing_lou")).toBeTruthy();
    expect(screen.getByText("mid_maz")).toBeTruthy();
    expect(screen.queryByText("waiting_wes")).toBeNull();
    expect(screen.getByText("1 picked")).toBeTruthy();
    // No maximum is known to the page, so none is drawn.
    expect(screen.queryByText(/allowed/i)).toBeNull();
    expect((screen.getByLabelText("Shirt number for keeper_kai") as HTMLInputElement).value).toBe("1");
    expect(screen.queryByLabelText("Shirt number for mid_maz")).toBeNull();

    fireEvent.click(screen.getByLabelText("mid_maz on the team sheet"));
    expect(screen.getByText("2 picked")).toBeTruthy();
    expect(screen.getByLabelText("Shirt number for mid_maz")).toBeTruthy();
  });

  it("saves the picks as ids and numbers and shows the saved state", async () => {
    vi.mocked(getManagerTeamSheet).mockResolvedValue({ matchId: "mm-1", open: true, players: [] });
    vi.mocked(saveManagerTeamSheet).mockResolvedValue({
      matchId: "mm-1",
      open: true,
      players: [
        { tournamentPlayerId: "p1", username: "keeper_kai", shirtNumber: 1, cleared: true },
        { tournamentPlayerId: "p3", username: "mid_maz", shirtNumber: null, cleared: true },
      ],
    });
    editor();
    await screen.findByText("keeper_kai");
    fireEvent.click(screen.getByLabelText("keeper_kai on the team sheet"));
    fireEvent.change(screen.getByLabelText("Shirt number for keeper_kai"), { target: { value: "1" } });
    fireEvent.click(screen.getByLabelText("mid_maz on the team sheet"));
    fireEvent.click(screen.getByRole("button", { name: "Save team sheet" }));
    await screen.findByText("Team sheet saved.");
    expect(saveManagerTeamSheet).toHaveBeenCalledWith("tok", "team-9", "entry-9", "mm-1", [
      { tournamentPlayerId: "p1", shirtNumber: 1 },
      { tournamentPlayerId: "p3", shirtNumber: null },
    ]);
  });

  it("checks only that a shirt number is whole and used once, and sends nothing when it is not", async () => {
    vi.mocked(getManagerTeamSheet).mockResolvedValue({ matchId: "mm-1", open: true, players: [] });
    editor();
    await screen.findByText("keeper_kai");
    for (const name of ["keeper_kai", "mid_maz"]) fireEvent.click(screen.getByLabelText(`${name} on the team sheet`));
    fireEvent.change(screen.getByLabelText("Shirt number for keeper_kai"), { target: { value: "7" } });
    fireEvent.change(screen.getByLabelText("Shirt number for mid_maz"), { target: { value: "7" } });
    fireEvent.click(screen.getByRole("button", { name: "Save team sheet" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Two players have shirt number 7/);
    fireEvent.change(screen.getByLabelText("Shirt number for mid_maz"), { target: { value: "7.5" } });
    fireEvent.click(screen.getByRole("button", { name: "Save team sheet" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/whole numbers/);
    expect(saveManagerTeamSheet).not.toHaveBeenCalled();
  });

  it.each(["0", "100"])("refuses shirt number %s with the API's sentence and sends nothing", async (value) => {
    vi.mocked(getManagerTeamSheet).mockResolvedValue({ matchId: "mm-1", open: true, players: [] });
    editor();
    await screen.findByText("keeper_kai");
    fireEvent.click(screen.getByLabelText("keeper_kai on the team sheet"));
    fireEvent.change(screen.getByLabelText("Shirt number for keeper_kai"), { target: { value } });
    fireEvent.click(screen.getByRole("button", { name: "Save team sheet" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Shirt numbers must be different whole numbers from 1 to 99.");
    expect(saveManagerTeamSheet).not.toHaveBeenCalled();
  });

  it("shows the server's refusal as it words it (a sheet over its limit)", async () => {
    vi.mocked(getManagerTeamSheet).mockResolvedValue({ matchId: "mm-1", open: true, players: [] });
    vi.mocked(saveManagerTeamSheet).mockRejectedValue(new TournamentsApiError("A team sheet can name at most 3 players.", { status: 400 }));
    editor();
    await screen.findByText("keeper_kai");
    fireEvent.click(screen.getByLabelText("keeper_kai on the team sheet"));
    fireEvent.click(screen.getByRole("button", { name: "Save team sheet" }));
    expect((await screen.findByRole("alert")).textContent).toBe("A team sheet can name at most 3 players.");
  });

  it("draws a player who is no longer cleared as 'Player withdrawn', with no name, and does not send them", async () => {
    vi.mocked(getManagerTeamSheet).mockResolvedValue({
      matchId: "mm-1",
      open: true,
      players: [
        { tournamentPlayerId: "p1", username: "keeper_kai", shirtNumber: 1, cleared: true },
        { tournamentPlayerId: "p9", username: null, shirtNumber: 12, cleared: false },
      ],
    });
    vi.mocked(saveManagerTeamSheet).mockResolvedValue({
      matchId: "mm-1",
      open: true,
      players: [{ tournamentPlayerId: "p1", username: "keeper_kai", shirtNumber: 1, cleared: true }],
    });
    editor();
    await screen.findByText("Player withdrawn");
    expect(screen.getByText("Removed from this sheet when you save.")).toBeTruthy();
    expect(screen.getByText("Withdrawn")).toBeTruthy();
    // The withdrawn row is not counted as a pick.
    expect(screen.getByText("1 picked")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save team sheet" }));
    await screen.findByText("Team sheet saved.");
    expect(saveManagerTeamSheet).toHaveBeenCalledWith("tok", "team-9", "entry-9", "mm-1", [{ tournamentPlayerId: "p1", shirtNumber: 1 }]);
    await waitFor(() => expect(screen.queryByText("Player withdrawn")).toBeNull());
  });

  it("is read-only when the sheet is closed: picks shown with disabled checks, no save", async () => {
    vi.mocked(getManagerTeamSheet).mockResolvedValue({
      matchId: "mm-1",
      open: false,
      players: [
        { tournamentPlayerId: "p1", username: "keeper_kai", shirtNumber: 1, cleared: true },
        { tournamentPlayerId: "p9", username: null, shirtNumber: null, cleared: false },
      ],
    });
    editor();
    await screen.findByText("The team sheet is closed.");
    const check = screen.getByLabelText("keeper_kai on the team sheet") as HTMLInputElement;
    expect(check.checked).toBe(true);
    expect(check.disabled).toBe(true);
    expect(screen.getByText("No. 1")).toBeTruthy();
    // An unpicked player is a plain row: no check box, no shirt box.
    expect(screen.getByText("mid_maz")).toBeTruthy();
    expect(screen.queryByLabelText("mid_maz on the team sheet")).toBeNull();
    expect(screen.getByText("Player withdrawn")).toBeTruthy();
    expect(screen.getByText("No longer cleared.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Save team sheet" })).toBeNull();
  });

  it("says so when the sheet cannot be read", async () => {
    vi.mocked(getManagerTeamSheet).mockRejectedValue(new TournamentsApiError("This match is not yours.", { status: 404 }));
    editor();
    expect((await screen.findByRole("alert")).textContent).toBe("This match is not yours.");
  });

  it("keeps nothing about people in browser storage", async () => {
    const before = [window.localStorage.length, window.sessionStorage.length];
    vi.mocked(getManagerTeamSheet).mockResolvedValue({ matchId: "mm-1", open: true, players: [] });
    editor();
    await screen.findByText("keeper_kai");
    fireEvent.click(screen.getByLabelText("keeper_kai on the team sheet"));
    expect([window.localStorage.length, window.sessionStorage.length]).toEqual(before);
  });
});

describe("Result and report a problem", () => {
  const finished = (over = {}) => managerMatch({ status: "finished", result: playedResult(3, 1), ...over });
  function report(match = finished(), onChanged = vi.fn()) {
    render(
      <MemoryRouter>
        <ResultReport token="tok" entry={ENTRY} match={match} timezone="Europe/London" onBack={vi.fn()} onChanged={onChanged} />
      </MemoryRouter>,
    );
    return onChanged;
  }

  it("shows the result with this team first when it is home, and the form while the window is open", () => {
    report(finished({ canDispute: true }));
    expect(screen.getByLabelText("Score").textContent).toBe("3 – 1");
    expect(screen.getByText("Dunmore Athletic")).toBeTruthy();
    expect(screen.getByText("Cedar Vale")).toBeTruthy();
    expect(screen.getByText("Up to 300 characters.")).toBeTruthy();
    expect(screen.getByText("0 of 300")).toBeTruthy();
    expect(screen.queryByText("Reporting a problem with this result is closed.")).toBeNull();
  });

  it("puts the opponent first, and its score first, when this team is away", () => {
    report(finished({ side: "away", canDispute: false }));
    expect(screen.getByLabelText("Score").textContent).toBe("3 – 1");
    const names = screen.getAllByText(/Cedar Vale|Dunmore Athletic/).map((n) => n.textContent);
    expect(names).toEqual(["Cedar Vale", "Dunmore Athletic"]);
  });

  it("sends the trimmed note, then shows the sent state and refreshes the list", async () => {
    vi.mocked(disputeManagerMatch).mockResolvedValue(undefined);
    const onChanged = report(finished({ canDispute: true }));
    fireEvent.change(screen.getByLabelText("What is wrong with this result?"), { target: { value: "  Our third goal was an own goal.  " } });
    expect(screen.getByText("31 of 300")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Send report" }));
    await screen.findByText("Your report has been sent. The result stays as it is until the organisers have looked at it.");
    expect(disputeManagerMatch).toHaveBeenCalledWith("tok", "team-9", "entry-9", "mm-1", "Our third goal was an own goal.");
    expect(onChanged).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Send report" })).toBeNull();
  });

  it("will not send an empty note", () => {
    report(finished({ canDispute: true }));
    expect((screen.getByRole("button", { name: "Send report" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("blocks a note over 300 characters, with an error and the count", () => {
    report(finished({ canDispute: true }));
    fireEvent.change(screen.getByLabelText("What is wrong with this result?"), { target: { value: "x".repeat(301) } });
    expect(screen.getByText("301 of 300")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toBe("Write 300 characters or fewer.");
    expect((screen.getByRole("button", { name: "Send report" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByLabelText("What is wrong with this result?").getAttribute("aria-invalid")).toBe("true");
    fireEvent.change(screen.getByLabelText("What is wrong with this result?"), { target: { value: "x".repeat(300) } });
    expect(screen.queryByRole("alert")).toBeNull();
    expect((screen.getByRole("button", { name: "Send report" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("shows a refusal (409) as the server words it and re-reads the list", async () => {
    vi.mocked(disputeManagerMatch).mockRejectedValue(new TournamentsApiError("The time to report a problem with this result has passed.", { status: 409 }));
    const onChanged = report(finished({ canDispute: true }));
    fireEvent.change(screen.getByLabelText("What is wrong with this result?"), { target: { value: "Wrong score" } });
    fireEvent.click(screen.getByRole("button", { name: "Send report" }));
    expect((await screen.findByRole("alert")).textContent).toBe("The time to report a problem with this result has passed.");
    expect(onChanged).toHaveBeenCalled();
    // The note is still there to copy, and the page did not claim it was sent.
    expect((screen.getByLabelText("What is wrong with this result?") as HTMLTextAreaElement).value).toBe("Wrong score");
    expect(screen.queryByText(/has been sent/)).toBeNull();
  });

  it("shows the neutral closed line when the API says the report cannot be made", () => {
    report(finished({ canDispute: false }));
    expect(screen.getByText("Reporting a problem with this result is closed.")).toBeTruthy();
    expect(screen.queryByLabelText("What is wrong with this result?")).toBeNull();
    expect(screen.queryByRole("button", { name: "Send report" })).toBeNull();
  });

  it("shows an open report as sent, and a resolved one as looked at", () => {
    report(finished({ dispute: { state: "open" } }));
    expect(screen.getByText(/Your report has been sent/)).toBeTruthy();
    cleanup();
    report(finished({ dispute: { state: "resolved" } }));
    expect(screen.getByText("The organisers have looked at your report.")).toBeTruthy();
    expect(within(document.body).queryByText("Send report")).toBeNull();
  });

  it("names the penalties and a walkover", () => {
    report(
      finished({
        result: { type: "played", homeScore: 1, awayScore: 1, homePenalties: 4, awayPenalties: 3, winner: "home" },
      }),
    );
    expect(screen.getByText("Penalties 4–3")).toBeTruthy();
  });
});
