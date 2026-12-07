import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import MatchesPage from "./MatchesPage";
import { listMatches } from "../../../api/tournamentMatches";
import { getTournament } from "../../../api/tournaments";
import { AdminApiError } from "../../../api/adminClient";
import { useAdminAuth } from "../../../auth/AdminAuthContext";
import { match, matches, running, slot } from "./matchTestData";

vi.mock("../../../auth/AdminAuthContext", () => ({ useAdminAuth: vi.fn() }));
vi.mock("../../../api/tournaments", async (original) => ({ ...(await original<typeof import("../../../api/tournaments")>()), getTournament: vi.fn() }));
vi.mock("../../../api/tournamentMatches", async (original) => ({ ...(await original<typeof import("../../../api/tournamentMatches")>()), listMatches: vi.fn() }));

const as = (role: string) => vi.mocked(useAdminAuth).mockReturnValue({ admin: { role } } as ReturnType<typeof useAdminAuth>);
const open = () =>
  render(
    <MemoryRouter initialEntries={["/tournaments/t1/matches"]}>
      <Routes>
        <Route path="/tournaments/:id/matches" element={<MatchesPage />} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  as("tournament_coordinator");
  vi.mocked(getTournament).mockResolvedValue(running());
  vi.mocked(listMatches).mockResolvedValue({ items: matches(3), nextCursor: null, disputedCount: 0 });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("Matches tab", () => {
  it("lists a row per match with the time in the tournament's zone, and the tab row", async () => {
    vi.mocked(listMatches).mockResolvedValue({ items: [match({ scheduledAt: "2027-07-14T22:30:00.000Z" })], nextCursor: null, disputedCount: 0 });
    vi.mocked(getTournament).mockResolvedValue(running({ timezone: "Australia/Sydney" }));
    open();
    expect(await screen.findByText("Team 1")).not.toBeNull();
    // 22:30 UTC on 14 Jul is 08:30 on 15 Jul in Sydney (UTC+10), whatever zone the browser is in.
    expect(screen.getByText(/15 Jul 2027, 08:30/)).not.toBeNull();
    expect(screen.getAllByRole("link", { name: "Matches" })[0].getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Standings" }).getAttribute("href")).toBe("/tournaments/t1/standings");
  });

  it("shows waiting slots as text and the score of a finished match", async () => {
    vi.mocked(listMatches).mockResolvedValue({
      items: [match({ home: slot("Winner of match 3"), away: slot("Group A, 2nd"), status: "scheduled" }), match({ id: "m2", matchNumber: 2, status: "confirmed", result: { type: "played", homeScore: 2, awayScore: 1, homePenalties: null, awayPenalties: null, winner: "home" } })],
      nextCursor: null,
      disputedCount: 0,
    });
    open();
    expect(await screen.findByText("Winner of match 3")).not.toBeNull();
    expect(screen.getByText("Group A, 2nd")).not.toBeNull();
    expect(screen.getByText(/2 – 1/)).not.toBeNull();
    expect(document.querySelector('[data-status="confirmed"]')?.textContent).toBe("Confirmed");
  });

  it("filters by stage, area and status, and asks the API with them", async () => {
    open();
    await screen.findByText("Team 1");
    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "postponed" } });
    await waitFor(() => expect(listMatches).toHaveBeenLastCalledWith("t1", expect.objectContaining({ status: "postponed" })));
    fireEvent.change(screen.getByLabelText("Stage"), { target: { value: "s1" } });
    fireEvent.change(screen.getByLabelText("Area"), { target: { value: "a-c" } });
    await waitFor(() => expect(listMatches).toHaveBeenLastCalledWith("t1", expect.objectContaining({ stageId: "s1", areaId: "a-c", status: "postponed" })));
  });

  it("pages with the API's cursor and appends", async () => {
    vi.mocked(listMatches).mockResolvedValueOnce({ items: matches(2), nextCursor: "c2", disputedCount: 0 });
    open();
    await screen.findByText("Team 1");
    vi.mocked(listMatches).mockResolvedValueOnce({ items: [match({ id: "m9", matchNumber: 9, home: { ...match().home, teamName: "Late FC" } })], nextCursor: null, disputedCount: 0 });
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(await screen.findByText("Late FC")).not.toBeNull();
    expect(screen.getByText("Team 1")).not.toBeNull();
    expect(listMatches).toHaveBeenLastCalledWith("t1", expect.objectContaining({ cursor: "c2" }));
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
  });

  it("shows the disputed badge and jumps to the Disputed filter", async () => {
    vi.mocked(listMatches).mockResolvedValue({ items: matches(2, { status: "disputed" }), nextCursor: null, disputedCount: 2 });
    open();
    const badge = await screen.findByTestId("disputed-badge");
    expect(badge.textContent).toBe("2 disputed");
    expect(within(screen.getByLabelText("Status")).getByRole("option", { name: "Disputed (2)" })).not.toBeNull();
    fireEvent.click(badge);
    await waitFor(() => expect(listMatches).toHaveBeenLastCalledWith("t1", expect.objectContaining({ status: "disputed" })));
  });

  it("has an empty state, and a different one when filtered", async () => {
    vi.mocked(listMatches).mockResolvedValue({ items: [], nextCursor: null, disputedCount: 0 });
    open();
    expect(await screen.findByText("No matches yet")).not.toBeNull();
    expect(screen.getByText("Generate fixtures from the entries, or add a match by hand.")).not.toBeNull();
    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "cancelled" } });
    expect(await screen.findByText("No matches match")).not.toBeNull();
  });

  it("shows the API's refusal and a retry; a 403 has no retry", async () => {
    vi.mocked(listMatches).mockRejectedValueOnce(new AdminApiError(500, "The matches could not be loaded."));
    open();
    expect(await screen.findByText("The matches could not be loaded.")).not.toBeNull();
    vi.mocked(listMatches).mockResolvedValueOnce({ items: matches(1), nextCursor: null, disputedCount: 0 });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Team 1")).not.toBeNull();
    cleanup();
    vi.mocked(listMatches).mockRejectedValue(new AdminApiError(403, "Your role cannot do this."));
    open();
    expect(await screen.findByText("Your role cannot do this.")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("offers Add a match, Schedule and Generate fixtures to the coordinator, admin and superadmin", async () => {
    for (const role of ["tournament_coordinator", "admin", "superadmin"]) {
      as(role);
      open();
      await screen.findByText("Team 1");
      expect(screen.getByRole("link", { name: "Generate fixtures" }).getAttribute("href")).toBe("/tournaments/t1/generate");
      expect(screen.getByRole("link", { name: "Add a match" }).getAttribute("href")).toBe("/tournaments/t1/matches/new");
      expect(screen.getByRole("link", { name: "Schedule matches" }).getAttribute("href")).toBe("/tournaments/t1/schedule");
      cleanup();
    }
  });
});
