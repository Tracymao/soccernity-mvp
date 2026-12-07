import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { AddMatchPage, EditMatchPage } from "./MatchFormPage";
import { createMatch, getMatch, updateMatch } from "../../../api/tournamentMatches";
import { getTournament, listTournamentEntries } from "../../../api/tournaments";
import { AdminApiError } from "../../../api/adminClient";
import { useAdminAuth } from "../../../auth/AdminAuthContext";
import { detail, running, stage } from "./matchTestData";
import { entry } from "../testData";

vi.mock("../../../auth/AdminAuthContext", () => ({ useAdminAuth: vi.fn() }));
vi.mock("../../../api/tournaments", async (original) => ({ ...(await original<typeof import("../../../api/tournaments")>()), getTournament: vi.fn(), listTournamentEntries: vi.fn() }));
vi.mock("../../../api/tournamentMatches", async (original) => ({ ...(await original<typeof import("../../../api/tournamentMatches")>()), createMatch: vi.fn(), updateMatch: vi.fn(), getMatch: vi.fn() }));

const as = (role: string) => vi.mocked(useAdminAuth).mockReturnValue({ admin: { role } } as ReturnType<typeof useAdminAuth>);
const add = () =>
  render(
    <MemoryRouter initialEntries={["/tournaments/t1/matches/new"]}>
      <Routes>
        <Route path="/tournaments/:id/matches/new" element={<AddMatchPage />} />
        <Route path="/tournaments/:id/matches/:matchId" element={<div>MATCH PAGE</div>} />
      </Routes>
    </MemoryRouter>,
  );
const edit = () =>
  render(
    <MemoryRouter initialEntries={["/tournaments/t1/matches/m1/edit"]}>
      <Routes>
        <Route path="/tournaments/:id/matches/:matchId/edit" element={<EditMatchPage />} />
        <Route path="/tournaments/:id/matches/:matchId" element={<div>MATCH PAGE</div>} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  as("tournament_coordinator");
  vi.mocked(getTournament).mockResolvedValue(running());
  vi.mocked(listTournamentEntries).mockResolvedValue({
    items: [entry({ id: "e1", teamName: "Northgate Rovers", areaName: "North" }), entry({ id: "e2", teamName: "Southgate", areaName: "North" })],
    nextCursor: null,
  });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("Add a match", () => {
  it("needs a stage's area for a per-area stage and says so", async () => {
    add();
    fireEvent.click(await screen.findByRole("button", { name: "Add match" }));
    expect(screen.getByRole("alert").textContent).toContain("Choose the area this match belongs to.");
    expect(createMatch).not.toHaveBeenCalled();
  });

  it("sends the time as UTC, read in the tournament's zone, with the chosen teams", async () => {
    vi.mocked(createMatch).mockResolvedValue(detail({ id: "new1" }));
    vi.mocked(getTournament).mockResolvedValue(running({ timezone: "Africa/Nairobi" }));
    add();
    await screen.findByRole("button", { name: "Add match" });
    fireEvent.change(screen.getByLabelText("Area"), { target: { value: "a-n" } });
    await screen.findAllByRole("option", { name: "Northgate Rovers (North)" });
    fireEvent.change(screen.getByLabelText("Home team or waiting slot"), { target: { value: "e1" } });
    fireEvent.change(screen.getByLabelText("Away team or waiting slot"), { target: { value: "e2" } });
    fireEvent.change(screen.getByLabelText(/Date and time \(Africa\/Nairobi\)/), { target: { value: "2027-03-14T10:00" } });
    fireEvent.change(screen.getByLabelText("Ground"), { target: { value: " Riverside Park " } });
    fireEvent.change(screen.getByLabelText("Round"), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Add match" }));
    await waitFor(() => expect(createMatch).toHaveBeenCalled());
    expect(createMatch).toHaveBeenCalledWith("t1", expect.objectContaining({
      stageId: "s1", areaId: "a-n", homeEntryId: "e1", awayEntryId: "e2", scheduledAt: "2027-03-14T07:00:00.000Z", venueName: "Riverside Park", round: 2,
      homeSlot: null, awaySlot: null, mustHaveWinner: false,
    }));
    expect(await screen.findByText("MATCH PAGE")).not.toBeNull();
  });

  it("takes a waiting slot instead of a team", async () => {
    vi.mocked(createMatch).mockResolvedValue(detail({ id: "new1" }));
    vi.mocked(getTournament).mockResolvedValue(running({ stages: [stage({ scope: "overall", format: "knockout" })] }));
    add();
    await screen.findByRole("button", { name: "Add match" });
    fireEvent.change(screen.getByLabelText("Home team or waiting slot"), { target: { value: "__slot" } });
    fireEvent.change(screen.getByLabelText("Home waiting slot text"), { target: { value: "Winner of match 3" } });
    fireEvent.change(screen.getByLabelText("Away team or waiting slot"), { target: { value: "__slot" } });
    fireEvent.change(screen.getByLabelText("Away waiting slot text"), { target: { value: "Winner of match 4" } });
    fireEvent.click(screen.getByLabelText(/must have a winner/));
    fireEvent.click(screen.getByRole("button", { name: "Add match" }));
    await waitFor(() => expect(createMatch).toHaveBeenCalledWith("t1", expect.objectContaining({ homeSlot: "Winner of match 3", awaySlot: "Winner of match 4", homeEntryId: null, awayEntryId: null, mustHaveWinner: true })));
  });

  it.each([
    ["Round", "0", "Round must be 1 to"],
    ["Round", "abc", "Round must be 1 to"],
    ["Match number", "0", "Match number must be 1 to"],
  ])("checks %s = %s against the API's range", async (label, value, text) => {
    vi.mocked(getTournament).mockResolvedValue(running({ stages: [stage({ scope: "overall" })] }));
    add();
    await screen.findByRole("button", { name: "Add match" });
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
    fireEvent.click(screen.getByRole("button", { name: "Add match" }));
    expect(screen.getByRole("alert").textContent).toContain(text);
    expect(createMatch).not.toHaveBeenCalled();
  });

  it("shows an API refusal as it comes, and stays on the form", async () => {
    vi.mocked(getTournament).mockResolvedValue(running({ stages: [stage({ scope: "overall" })] }));
    vi.mocked(createMatch).mockRejectedValue(new AdminApiError(400, "A team cannot play itself."));
    add();
    await screen.findByRole("button", { name: "Add match" });
    fireEvent.click(screen.getByRole("button", { name: "Add match" }));
    expect(await screen.findByText("A team cannot play itself.")).not.toBeNull();
    expect(screen.queryByText("MATCH PAGE")).toBeNull();
  });

  it("is closed to an editor and a moderator", async () => {
    as("editor");
    add();
    expect(await screen.findByText("Your role cannot add or change matches.")).not.toBeNull();
  });
});

describe("Edit a match", () => {
  it("shows the saved time in the tournament's zone and saves only through PATCH", async () => {
    vi.mocked(getMatch).mockResolvedValue(detail({ scheduledAt: "2027-07-14T09:00:00.000Z" }));
    vi.mocked(updateMatch).mockResolvedValue(detail());
    edit();
    const when = (await screen.findByLabelText(/Date and time \(Europe\/London\)/)) as HTMLInputElement;
    expect(when.value).toBe("2027-07-14T10:00");
    fireEvent.change(when, { target: { value: "2027-07-14T11:30" } });
    fireEvent.click(screen.getByRole("button", { name: "Save match" }));
    await waitFor(() => expect(updateMatch).toHaveBeenCalledWith("t1", "m1", expect.objectContaining({ scheduledAt: "2027-07-14T10:30:00.000Z" })));
    expect(await screen.findByText("MATCH PAGE")).not.toBeNull();
    expect(createMatch).not.toHaveBeenCalled();
  });

  it("starts a waiting slot as a slot and a team as a team", async () => {
    vi.mocked(getMatch).mockResolvedValue(detail({ home: { entryId: null, teamId: null, teamName: null, areaName: null, slot: "Winner of match 1" } }));
    edit();
    expect(((await screen.findByLabelText("Home waiting slot text")) as HTMLInputElement).value).toBe("Winner of match 1");
    // The entries (the select's options) load separately from the match, so wait for the value instead of reading it at once.
    await waitFor(() => expect((screen.getByLabelText("Away team or waiting slot") as HTMLSelectElement).value).toBe("e2"));
  });

  it("says when the match already has a result", async () => {
    vi.mocked(getMatch).mockResolvedValue(detail({ status: "result_entered", result: { homeScore: 2, awayScore: 1 } as never }));
    edit();
    expect(await screen.findByText(/This match has a result\./)).not.toBeNull();
  });

  it("shows a missing match plainly", async () => {
    vi.mocked(getMatch).mockRejectedValue(new AdminApiError(404, "That match does not exist."));
    edit();
    expect(await screen.findByText("That match does not exist.")).not.toBeNull();
  });
});
