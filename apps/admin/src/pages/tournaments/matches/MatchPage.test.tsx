// One match: the actions each status offers to each role, and the result form through the page (valid, goals above the score, missing
// penalties, 409, 403), correcting, confirming, resolving a dispute and reopening.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import MatchPage from "./MatchPage";
import * as api from "../../../api/tournamentMatches";
import { getTournament } from "../../../api/tournaments";
import { AdminApiError } from "../../../api/adminClient";
import { useAdminAuth } from "../../../auth/AdminAuthContext";
import { detail, running } from "./matchTestData";
import type { MatchDetail } from "../../../api/tournamentMatches";

vi.mock("../../../auth/AdminAuthContext", () => ({ useAdminAuth: vi.fn() }));
vi.mock("../../../api/tournaments", async (original) => ({ ...(await original<typeof import("../../../api/tournaments")>()), getTournament: vi.fn(), listTournamentEntries: vi.fn() }));
vi.mock("../../../api/tournamentMatches", async (original) => {
  const real = await original<typeof import("../../../api/tournamentMatches")>();
  return {
    ...real,
    getMatch: vi.fn(), enterResult: vi.fn(), confirmMatch: vi.fn(), resolveDispute: vi.fn(), reopenMatch: vi.fn(),
    postponeMatch: vi.fn(), cancelMatch: vi.fn(), rescheduleMatch: vi.fn(), publishMatch: vi.fn(), unpublishMatch: vi.fn(),
    revealEmergencyContact: vi.fn(),
  };
});

const as = (role: string) => vi.mocked(useAdminAuth).mockReturnValue({ admin: { role } } as ReturnType<typeof useAdminAuth>);
const show = (m: Partial<MatchDetail>) => vi.mocked(api.getMatch).mockResolvedValue(detail(m));
const open = () =>
  render(
    <MemoryRouter initialEntries={["/tournaments/t1/matches/m1"]}>
      <Routes>
        <Route path="/tournaments/:id/matches/:matchId" element={<MatchPage />} />
        <Route path="/tournaments/:id/matches/:matchId/edit" element={<div>EDIT PAGE</div>} />
      </Routes>
    </MemoryRouter>,
  );
const button = (name: string | RegExp) => screen.queryByRole("button", { name });
const RESULT = { type: "played" as const, homeScore: 2, awayScore: 1, homePenalties: null, awayPenalties: null, winner: "home" as const };

beforeEach(() => {
  as("tournament_coordinator");
  vi.mocked(getTournament).mockResolvedValue(running());
  show({});
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("actions by status", () => {
  it("scheduled: enter a result, postpone, cancel, edit, publish", async () => {
    open();
    await screen.findByRole("heading", { name: "Team 1 v Team 2" });
    for (const n of ["Enter result", "Postpone", "Cancel match", "Publish"]) expect(button(n), n).not.toBeNull();
    expect(screen.getByRole("link", { name: "Edit" })).not.toBeNull();
    for (const n of ["Confirm result", "Correct result", "Reopen", "Reschedule"]) expect(button(n), n).toBeNull();
  });

  it("postponed: reschedule and cancel, but no result", async () => {
    show({ status: "postponed", scheduledAt: null });
    open();
    await screen.findByRole("heading", { name: "Team 1 v Team 2" });
    expect(button("Reschedule")).not.toBeNull();
    expect(button("Cancel match")).not.toBeNull();
    expect(button("Enter result")).toBeNull();
  });

  it("a match whose sides are not both set cannot take a result", async () => {
    show({ away: { entryId: null, teamId: null, teamName: null, areaName: null, slot: "Winner of match 3" } });
    open();
    await screen.findByText("Team 1 v Winner of match 3");
    expect(button("Enter result")).toBeNull();
  });

  it("result in: correct and confirm", async () => {
    show({ status: "result_entered", result: RESULT });
    open();
    await screen.findByTestId("match-result");
    expect(screen.getByTestId("match-result").textContent).toBe("2 – 1");
    expect(button("Correct result")).not.toBeNull();
    expect(button("Confirm result")).not.toBeNull();
    expect(button("Enter result")).toBeNull();
  });

  it("disputed: keep the result or correct it, and shows the manager's note", async () => {
    show({ status: "disputed", result: RESULT, dispute: { disputedAt: "2027-03-14T14:00:00.000Z", note: "Score should be 2 – 2.", resolvedAt: null, resolutionNote: null } });
    open();
    expect(await screen.findByText("Score should be 2 – 2.")).not.toBeNull();
    expect(button("Keep the result")).not.toBeNull();
    expect(button("Correct the result")).not.toBeNull();
    expect(button("Confirm result")).toBeNull();
  });

  it("confirmed: no edit and no correction; Reopen is for admin and superadmin only", async () => {
    show({ status: "confirmed", result: RESULT });
    for (const [role, reopen] of [["tournament_coordinator", false], ["admin", true], ["superadmin", true]] as const) {
      as(role);
      open();
      await screen.findByTestId("match-result");
      expect(button("Reopen") !== null, role).toBe(reopen);
      expect(button("Correct result")).toBeNull();
      expect(screen.queryByRole("link", { name: "Edit" })).toBeNull();
      cleanup();
    }
  });

  it("cancelled: Reopen for admin and superadmin only", async () => {
    show({ status: "cancelled" });
    as("tournament_coordinator");
    open();
    await screen.findByRole("heading", { name: "Team 1 v Team 2" });
    expect(button("Reopen")).toBeNull();
    cleanup();
    as("admin");
    open();
    await screen.findByRole("heading", { name: "Team 1 v Team 2" });
    expect(button("Reopen")).not.toBeNull();
  });

  it("an editor or a moderator who reaches the page (the API refuses them) is drawn no action", async () => {
    for (const role of ["editor", "moderator"]) {
      as(role);
      open();
      await screen.findByRole("heading", { name: "Team 1 v Team 2" });
      expect(screen.queryByLabelText("Match actions")).toBeNull();
      expect(screen.queryByRole("button", { name: /Emergency contact/ })).toBeNull();
      cleanup();
    }
  });
});

describe("entering a result", () => {
  async function startEntering() {
    open();
    await screen.findByRole("heading", { name: "Team 1 v Team 2" });
    fireEvent.click(button("Enter result")!);
    await screen.findByLabelText("Team 1 score");
  }
  const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

  it("sends a valid result and shows it", async () => {
    vi.mocked(api.enterResult).mockResolvedValue(detail({ status: "result_entered", result: RESULT }));
    await startEntering();
    type("Team 1 score", "2");
    type("Team 2 score", "1");
    fireEvent.click(button("Save result")!);
    await waitFor(() => expect(api.enterResult).toHaveBeenCalledWith("t1", "m1", { resultType: "played", homeScore: 2, awayScore: 1, goals: [] }));
    expect(await screen.findByTestId("match-result")).not.toBeNull();
    expect(button("Confirm result")).not.toBeNull();
  });

  it("sends nothing and says what is wrong when a score is missing", async () => {
    await startEntering();
    type("Team 1 score", "2");
    fireEvent.click(button("Save result")!);
    expect(await screen.findByText("Enter a whole number from 0 to 99.")).not.toBeNull();
    expect(api.enterResult).not.toHaveBeenCalled();
  });

  it("refuses more goals than the score before sending", async () => {
    await startEntering();
    type("Team 1 score", "1");
    type("Team 2 score", "0");
    fireEvent.click(button("Add a scorer")!);
    fireEvent.click(button("Add a scorer")!);
    fireEvent.click(button("Save result")!);
    expect(await screen.findByText(/More goals are named for the home team \(2\) than its score \(1\)/)).not.toBeNull();
    expect(api.enterResult).not.toHaveBeenCalled();
  });

  it("offers cleared players as scorers, and never a player who is no longer cleared", async () => {
    await startEntering();
    fireEvent.click(button("Add a scorer")!);
    const options = within(screen.getByLabelText("Scorer")).getAllByRole("option").map((o) => o.textContent);
    expect(options).toEqual(["Not named", "Skipper_9", "Wing_Back", "Keeper_1"]);
  });

  it("asks for penalties on a drawn match that needs a winner, and sends nothing without them", async () => {
    show({ mustHaveWinner: true, round: 1, groupLabel: null });
    await startEntering();
    expect(screen.queryByTestId("penalties")).toBeNull();
    type("Team 1 score", "1");
    type("Team 2 score", "1");
    expect(await screen.findByTestId("penalties")).not.toBeNull();
    fireEvent.click(button("Save result")!);
    expect(await screen.findByText("This match needs a winner, so a drawn score needs penalties.")).not.toBeNull();
    expect(api.enterResult).not.toHaveBeenCalled();
    type("Team 1 penalties", "4");
    type("Team 2 penalties", "2");
    vi.mocked(api.enterResult).mockResolvedValue(detail({ status: "result_entered", mustHaveWinner: true, result: { ...RESULT, homeScore: 1, awayScore: 1, homePenalties: 4, awayPenalties: 2 } }));
    fireEvent.click(button("Save result")!);
    await waitFor(() => expect(api.enterResult).toHaveBeenCalledWith("t1", "m1", expect.objectContaining({ homePenalties: 4, awayPenalties: 2 })));
    expect((await screen.findByTestId("match-result")).textContent).toBe("1 – 1 (4–2 on penalties)");
  });

  it("hides penalties again when the score stops being level", async () => {
    show({ mustHaveWinner: true });
    await startEntering();
    type("Team 1 score", "1");
    type("Team 2 score", "1");
    await screen.findByTestId("penalties");
    type("Team 1 penalties", "4");
    type("Team 1 score", "2");
    expect(screen.queryByTestId("penalties")).toBeNull();
    vi.mocked(api.enterResult).mockResolvedValue(detail({ status: "result_entered", result: RESULT }));
    fireEvent.click(button("Save result")!);
    await waitFor(() => expect(api.enterResult).toHaveBeenCalledWith("t1", "m1", expect.not.objectContaining({ homePenalties: expect.anything() })));
  });

  it("takes a walkover with only a winner", async () => {
    await startEntering();
    fireEvent.click(button("Walkover")!);
    expect(screen.queryByLabelText("Team 1 score")).toBeNull();
    fireEvent.click(button("Save result")!);
    expect(await screen.findByText("Choose the team that wins the walkover.")).not.toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "Team 2" }));
    vi.mocked(api.enterResult).mockResolvedValue(detail({ status: "result_entered", result: { type: "walkover", homeScore: null, awayScore: null, homePenalties: null, awayPenalties: null, winner: "away" } }));
    fireEvent.click(button("Save result")!);
    await waitFor(() => expect(api.enterResult).toHaveBeenCalledWith("t1", "m1", { resultType: "walkover", walkoverWinnerEntryId: "e2" }));
  });

  it("a 409 says the match changed and offers a reload that fetches it again", async () => {
    vi.mocked(api.enterResult).mockRejectedValue(new AdminApiError(409, "This match already has a result."));
    await startEntering();
    type("Team 1 score", "2");
    type("Team 2 score", "1");
    fireEvent.click(button("Save result")!);
    const refusal = await screen.findByTestId("result-refusal");
    expect(refusal.textContent).toContain("This match changed since you opened it. This match already has a result.");
    show({ status: "result_entered", result: RESULT });
    fireEvent.click(within(refusal).getByRole("button", { name: "Reload the match" }));
    expect(await screen.findByTestId("match-result")).not.toBeNull();
  });

  it("a 403 says the role has no access and shows the API's words", async () => {
    vi.mocked(api.enterResult).mockRejectedValue(new AdminApiError(403, "Your role cannot do this."));
    await startEntering();
    type("Team 1 score", "0");
    type("Team 2 score", "0");
    fireEvent.click(button("Save result")!);
    const refusal = await screen.findByTestId("result-refusal");
    expect(refusal.textContent).toContain("Your role has no access to this action. Your role cannot do this.");
    expect(within(refusal).queryByRole("button", { name: "Reload the match" })).toBeNull();
  });

  it("shows any other API refusal exactly as it comes and keeps the typed values", async () => {
    vi.mocked(api.enterResult).mockRejectedValue(new AdminApiError(400, "More goals are named for a team than its score. Own goals count for the other team."));
    await startEntering();
    type("Team 1 score", "3");
    type("Team 2 score", "2");
    fireEvent.click(button("Save result")!);
    expect(await screen.findByText("More goals are named for a team than its score. Own goals count for the other team.")).not.toBeNull();
    expect((screen.getByLabelText("Team 1 score") as HTMLInputElement).value).toBe("3");
  });
});

describe("correct, confirm, resolve, reopen and the other actions", () => {
  it("corrects a result from the saved scores", async () => {
    show({ status: "result_entered", result: RESULT });
    vi.mocked(api.enterResult).mockResolvedValue(detail({ status: "result_entered", result: { ...RESULT, homeScore: 2, awayScore: 2, winner: null } }));
    open();
    await screen.findByTestId("match-result");
    fireEvent.click(button("Correct result")!);
    expect((await screen.findByLabelText("Team 2 score") as HTMLInputElement).value).toBe("1");
    fireEvent.change(screen.getByLabelText("Team 2 score"), { target: { value: "2" } });
    fireEvent.click(button("Save correction")!);
    await waitFor(() => expect(api.enterResult).toHaveBeenCalledWith("t1", "m1", expect.objectContaining({ homeScore: 2, awayScore: 2 })));
    expect((await screen.findByTestId("match-result")).textContent).toBe("2 – 2");
  });

  it("confirms after a dialog", async () => {
    show({ status: "result_entered", result: RESULT });
    vi.mocked(api.confirmMatch).mockResolvedValue(detail({ status: "confirmed", result: RESULT }));
    open();
    await screen.findByTestId("match-result");
    fireEvent.click(button("Confirm result")!);
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm result" }));
    await waitFor(() => expect(api.confirmMatch).toHaveBeenCalledWith("t1", "m1"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(button("Confirm result")).toBeNull();
  });

  it("resolves a dispute keeping the result, only with a written decision", async () => {
    show({ status: "disputed", result: RESULT, dispute: { disputedAt: "2027-03-14T14:00:00.000Z", note: null, resolvedAt: null, resolutionNote: null } });
    vi.mocked(api.resolveDispute).mockResolvedValue(detail({ status: "confirmed", result: RESULT }));
    open();
    await screen.findByTestId("dispute");
    fireEvent.click(button("Keep the result")!);
    const keep = await screen.findByRole("button", { name: "Keep and confirm" });
    expect((keep as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/What you decided/), { target: { value: "Checked the sheet; 2 – 1 stands." } });
    fireEvent.click(keep);
    await waitFor(() => expect(api.resolveDispute).toHaveBeenCalledWith("t1", "m1", { resolutionNote: "Checked the sheet; 2 – 1 stands." }));
  });

  it("resolves a dispute with a corrected result", async () => {
    show({ status: "disputed", result: RESULT, dispute: { disputedAt: "2027-03-14T14:00:00.000Z", note: null, resolvedAt: null, resolutionNote: null } });
    vi.mocked(api.resolveDispute).mockResolvedValue(detail({ status: "result_entered", result: { ...RESULT, homeScore: 1 } }));
    open();
    await screen.findByTestId("dispute");
    fireEvent.click(button("Correct the result")!);
    await screen.findByLabelText("Team 1 score");
    fireEvent.change(screen.getByLabelText(/What you decided/), { target: { value: "Away goal was offside." } });
    fireEvent.change(screen.getByLabelText("Team 1 score"), { target: { value: "1" } });
    fireEvent.click(button("Save and resolve")!);
    await waitFor(() => expect(api.resolveDispute).toHaveBeenCalledWith("t1", "m1", { resolutionNote: "Away goal was offside.", result: expect.objectContaining({ homeScore: 1, awayScore: 1 }) }));
  });

  it("says to write the decision first when a corrected result is saved with an empty note, and sends nothing", async () => {
    show({ status: "disputed", result: RESULT, dispute: { disputedAt: "2027-03-14T14:00:00.000Z", note: null, resolvedAt: null, resolutionNote: null } });
    open();
    await screen.findByTestId("dispute");
    fireEvent.click(button("Correct the result")!);
    await screen.findByLabelText("Team 1 score");
    fireEvent.click(button("Save and resolve")!);
    expect((await screen.findByTestId("result-refusal")).textContent).toContain("Write what you decided first.");
    expect(api.resolveDispute).not.toHaveBeenCalled();
  });

  it("reopens a confirmed result for an admin, and shows the API's refusal when a later match depends on it", async () => {
    as("admin");
    show({ status: "confirmed", result: RESULT });
    vi.mocked(api.reopenMatch).mockRejectedValue(new AdminApiError(409, "A later match already depends on this result."));
    open();
    await screen.findByTestId("match-result");
    fireEvent.click(button("Reopen")!);
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Reopen" }));
    expect(await screen.findByText("A later match already depends on this result.")).not.toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  describe("the Reopen dialog says what reopening does to the next match", () => {
    const openReopen = async (reopenImpact: MatchDetail["reopenImpact"]) => {
      as("superadmin");
      show({ status: "confirmed", result: RESULT, reopenImpact });
      open();
      await screen.findByTestId("match-result");
      fireEvent.click(button("Reopen")!);
      return within(await screen.findByRole("dialog"));
    };

    it("says nothing extra when no later match holds the winner", async () => {
      const dialog = await openReopen(null);
      expect(screen.queryByTestId("reopen-impact")).toBeNull();
      expect((dialog.getByRole("button", { name: "Reopen" }) as HTMLButtonElement).disabled).toBe(false);
    });

    it("names the match that already has the winner in it, and keeps Reopen enabled", async () => {
      const dialog = await openReopen({ matchNumber: 36, roundLabel: "Semi-final", winnerName: "Northgate Rovers", hasResult: false });
      expect(screen.getByTestId("reopen-impact").textContent).toBe(
        "Match 36, Semi-final already has Northgate Rovers in it. Reopening takes them out of that match until this result is confirmed again.",
      );
      expect((dialog.getByRole("button", { name: "Reopen" }) as HTMLButtonElement).disabled).toBe(false);
    });

    it("says \"The next match\" when the later match has no number, and leaves the round out when it has none", async () => {
      await openReopen({ matchNumber: null, roundLabel: null, winnerName: "Northgate Rovers", hasResult: false });
      expect(screen.getByTestId("reopen-impact").textContent).toMatch(/^The next match already has Northgate Rovers in it\./);
      cleanup();
      await openReopen({ matchNumber: 36, roundLabel: null, winnerName: "Northgate Rovers", hasResult: false });
      expect(screen.getByTestId("reopen-impact").textContent).toMatch(/^Match 36 already has Northgate Rovers in it\./);
    });

    it("says the API will refuse when the later match has a result, and disables Reopen", async () => {
      const dialog = await openReopen({ matchNumber: 36, roundLabel: "Semi-final", winnerName: "Northgate Rovers", hasResult: true });
      expect(screen.getByTestId("reopen-impact").textContent).toBe("Match 36, Semi-final already has a result of its own. Reopen that match first.");
      const reopen = dialog.getByRole("button", { name: "Reopen" }) as HTMLButtonElement;
      expect(reopen.disabled).toBe(true);
      fireEvent.click(reopen);
      expect(api.reopenMatch).not.toHaveBeenCalled();
      expect((dialog.getByRole("button", { name: "Keep as it is" }) as HTMLButtonElement).disabled).toBe(false);
    });

    it("a result entered after the dialog opened is still refused by the API, and the refusal shows as before", async () => {
      as("superadmin");
      show({ status: "confirmed", result: RESULT, reopenImpact: { matchNumber: 36, roundLabel: "Semi-final", winnerName: "Northgate Rovers", hasResult: false } });
      vi.mocked(api.reopenMatch).mockRejectedValue(new AdminApiError(409, "Match 36 follows from this result and already has a result of its own. Reopen that match first."));
      open();
      await screen.findByTestId("match-result");
      fireEvent.click(button("Reopen")!);
      fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Reopen" }));
      expect(await screen.findByText(/follows from this result and already has a result of its own/)).not.toBeNull();
    });
  });

  it("postpones, cancels with a note, and reschedules in the tournament's zone", async () => {
    vi.mocked(api.postponeMatch).mockResolvedValue(detail({ status: "postponed", scheduledAt: null }));
    open();
    await screen.findByRole("heading", { name: "Team 1 v Team 2" });
    fireEvent.click(button("Postpone")!);
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Postpone" }));
    await waitFor(() => expect(api.postponeMatch).toHaveBeenCalledWith("t1", "m1"));
    fireEvent.click(await screen.findByRole("button", { name: "Reschedule" }));
    const dialog = await screen.findByRole("dialog");
    const reschedule = within(dialog).getByRole("button", { name: "Reschedule" }) as HTMLButtonElement;
    expect(reschedule.disabled).toBe(true);
    // 10:00 at the ground in London in July is 09:00 UTC; in a browser zone that is not London the API still gets 09:00Z.
    fireEvent.change(within(dialog).getByLabelText(/New date and time/), { target: { value: "2027-07-14T10:00" } });
    vi.mocked(api.rescheduleMatch).mockResolvedValue(detail({ scheduledAt: "2027-07-14T09:00:00.000Z" }));
    fireEvent.click(reschedule);
    await waitFor(() => expect(api.rescheduleMatch).toHaveBeenCalledWith("t1", "m1", "2027-07-14T09:00:00.000Z"));
  });

  it("cancels with a note", async () => {
    vi.mocked(api.cancelMatch).mockResolvedValue(detail({ status: "cancelled" }));
    open();
    await screen.findByRole("heading", { name: "Team 1 v Team 2" });
    fireEvent.click(button("Cancel match")!);
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(/Note/), { target: { value: "Pitch waterlogged" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel match" }));
    await waitFor(() => expect(api.cancelMatch).toHaveBeenCalledWith("t1", "m1", "Pitch waterlogged"));
  });

  it("shows a refused action in the API's words", async () => {
    vi.mocked(api.publishMatch).mockRejectedValue(new AdminApiError(409, "Both teams must be set before a match is published."));
    open();
    await screen.findByRole("heading", { name: "Team 1 v Team 2" });
    fireEvent.click(button("Publish")!);
    expect(await screen.findByText("Both teams must be set before a match is published.")).not.toBeNull();
  });
});

describe("the team sheets and people", () => {
  it("lists usernames only and names a player who is no longer cleared as withdrawn", async () => {
    open();
    await screen.findByText("Skipper_9 · 9");
    expect(screen.getByText("Keeper_1 · 1")).not.toBeNull();
    expect(screen.getByText("Player withdrawn", { exact: false }).textContent).toContain("Consent withdrawn");
    expect(screen.queryByText(/Late_Joiner/)).toBeNull();
  });
});

describe("TRN-4J2: History wording and the closed tournament", () => {
  it("History reads as short sentences, never the raw action code or its notes", async () => {
    show({
      history: [
        { action: "tournament.match_created", at: "2027-03-14T10:00:00.000Z", notes: "stage=abc mustHaveWinner=false" },
        { action: "tournament.match_result_entered", at: "2027-03-14T14:00:00.000Z", notes: "2-1" },
        { action: "tournament.match_something_new", at: "2027-03-14T15:00:00.000Z", notes: null },
      ],
    });
    open();
    const history = await screen.findByLabelText("History");
    expect(within(history).getByText("Added")).not.toBeNull();
    expect(within(history).getByText("Result entered")).not.toBeNull();
    expect(within(history).getByText("Something new")).not.toBeNull();
    expect(history.textContent).not.toMatch(/tournament[._]match|mustHaveWinner|stage=/);
  });

  it("offers Emergency contact on a running tournament and not on a finished one", async () => {
    as("tournament_coordinator");
    open();
    await screen.findByRole("heading", { name: "Team 1 v Team 2" });
    expect(screen.getAllByRole("button", { name: /Show emergency contact/ }).length).toBeGreaterThan(0);
    cleanup();
    vi.mocked(getTournament).mockResolvedValue({ ...running(), status: "finished" });
    open();
    await screen.findByRole("heading", { name: "Team 1 v Team 2" });
    expect(screen.queryByRole("button", { name: /Show emergency contact/ })).toBeNull();
  });

  it("draws the reveal button only for players on the sheet who are cleared", async () => {
    open();
    await screen.findByRole("heading", { name: "Team 1 v Team 2" });
    const names = screen.getAllByRole("button", { name: /Show emergency contact/ }).map((b) => b.getAttribute("aria-label") ?? b.textContent);
    expect(names).toEqual(["Show emergency contact for Skipper_9", "Show emergency contact for Wing_Back", "Show emergency contact for Keeper_1"]);
    expect(button("Show emergency contact for Late_Joiner")).toBeNull();
  });

  it.each([
    ["a cancelled match", "cancelled", "running"],
    ["a draft tournament", "scheduled", "draft"],
    ["a cancelled tournament", "scheduled", "cancelled"],
    ["a finished tournament", "confirmed", "finished"],
  ] as const)("draws no reveal button on %s", async (_name, matchStatus, tournamentStatus) => {
    vi.mocked(getTournament).mockResolvedValue({ ...running(), status: tournamentStatus });
    show({ status: matchStatus });
    open();
    await screen.findByRole("heading", { name: "Team 1 v Team 2" });
    expect(screen.queryByRole("button", { name: /Show emergency contact/ })).toBeNull();
  });
});
