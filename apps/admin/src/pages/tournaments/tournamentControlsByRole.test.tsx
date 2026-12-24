// What each of the five staff roles is offered on a tournament's pages (TRN-4D): Settings, Start, the match settings, the player-
// names switch, the organiser/decision-note/players columns, and the Matches work. Every expectation follows the API gate that
// the route behind the control names (auth/adminRoles.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import TournamentDetailPage from "./TournamentDetailPage";
import TournamentEntriesPage from "./TournamentEntriesPage";
import MatchPage from "./matches/MatchPage";
import { getTournament, listTournamentEntries } from "../../api/tournaments";
import { getMatch, startTournament } from "../../api/tournamentMatches";
import { useAdminAuth } from "../../auth/AdminAuthContext";
import { entry } from "./testData";
import { detail, match, running, stage } from "./matches/matchTestData";

vi.mock("../../auth/AdminAuthContext", () => ({ useAdminAuth: vi.fn() }));
vi.mock("../../api/tournaments", async (original) => ({ ...(await original<typeof import("../../api/tournaments")>()), getTournament: vi.fn(), listTournamentEntries: vi.fn() }));
vi.mock("../../api/tournamentMatches", async (original) => ({ ...(await original<typeof import("../../api/tournamentMatches")>()), getMatch: vi.fn(), startTournament: vi.fn() }));

const as = (role: string) => vi.mocked(useAdminAuth).mockReturnValue({ admin: { role } } as ReturnType<typeof useAdminAuth>);
const at = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/tournaments/:id" element={<TournamentDetailPage />} />
        <Route path="/tournaments/:id/entries" element={<TournamentEntriesPage />} />
        <Route path="/tournaments/:id/matches/:matchId" element={<MatchPage />} />
      </Routes>
    </MemoryRouter>,
  );

const ROLES = ["tournament_coordinator", "admin", "superadmin", "editor", "moderator"] as const;
type Role = (typeof ROLES)[number];

// One line per control: which roles are shown it, taken from the API's gate for the route behind it.
const START: Role[] = ["admin", "superadmin", "editor"]; // MANAGERS = [editor, superadmin]; the admin passes `superadmin`
const MATCH_SETTINGS: Role[] = ["admin", "superadmin"]; // `superadmin` gate
const PLAYER_NAMES: Role[] = ["admin", "superadmin"]; // `superadmin` gate
const PLAYERS_LINK: Role[] = ["admin", "superadmin", "editor", "moderator"]; // editor, moderator, superadmin; not the coordinator
const FULL_SHAPE: Role[] = ["admin", "superadmin", "editor", "moderator"];
const REOPEN: Role[] = ["admin", "superadmin"];
const WORKS_MATCHES: Role[] = ["tournament_coordinator", "admin", "superadmin"];

beforeEach(() => {
  vi.mocked(listTournamentEntries).mockResolvedValue({
    items: [entry({ id: "e1", status: "approved" }), entry({ id: "e2", teamName: "Southgate", status: "rejected", decisionNote: "Duplicate team" })],
    nextCursor: null,
  });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

// The tab bar: Details and Entries for all five; Matches and Standings only for those who work matches.
function expectTabs(role: Role) {
  const tabs = within(screen.getByRole("navigation", { name: "Tournament sections" })).getAllByRole("link");
  expect(tabs.map((t) => t.textContent)).toEqual(WORKS_MATCHES.includes(role) ? ["Details", "Entries", "Matches", "Standings"] : ["Details", "Entries"]);
}

describe.each(ROLES)("tournament controls for %s", (role) => {
  it("Details: Start, the match settings and the player-names switch", async () => {
    as(role);
    vi.mocked(getTournament).mockResolvedValue(running({ status: "open", registrationOpen: false, stages: [stage({ status: "pending" })] }));
    at("/tournaments/t1");
    await screen.findByRole("heading", { name: "Riverside Community Cup" });
    expect(screen.queryByRole("button", { name: "Start tournament" }) !== null).toBe(START.includes(role));
    expect(screen.queryByTestId("tournament-settings") !== null).toBe(MATCH_SETTINGS.includes(role));
    expect(screen.queryByTestId("stage-settings-s1") !== null).toBe(MATCH_SETTINGS.includes(role));
    expect(screen.queryByText("Show player names") !== null).toBe(PLAYER_NAMES.includes(role));
    expect(screen.queryByRole("button", { name: "Cancel tournament" }) !== null).toBe(role === "admin" || role === "superadmin");
    expectTabs(role);
  });

  it("Entries: organiser column, decision note and Players link", async () => {
    as(role);
    vi.mocked(getTournament).mockResolvedValue(running());
    at("/tournaments/t1/entries");
    await screen.findByText("Northgate Rovers");
    expectTabs(role);
    expect(screen.queryByRole("columnheader", { name: "Organiser" }) !== null).toBe(FULL_SHAPE.includes(role));
    expect(screen.queryByText(/Duplicate team/) !== null).toBe(FULL_SHAPE.includes(role));
    expect(screen.queryAllByText("Dana Whitfield").length > 0).toBe(FULL_SHAPE.includes(role));
    expect(screen.queryByRole("link", { name: /^Players on the / }) !== null).toBe(PLAYERS_LINK.includes(role));
  });

  it("a confirmed match: Reopen is for the admin and the super admin, and the contact reveal for the three who work matches", async () => {
    as(role);
    vi.mocked(getTournament).mockResolvedValue(running());
    vi.mocked(getMatch).mockResolvedValue(detail({ ...match({ status: "confirmed", result: null }), id: "m1" }));
    at("/tournaments/t1/matches/m1");
    await screen.findByRole("heading", { name: "Team 1 v Team 2" });
    expect(screen.queryByRole("button", { name: /^Reopen/ }) !== null).toBe(REOPEN.includes(role));
    expect(screen.queryAllByRole("button", { name: /Show emergency contact/ }).length > 0).toBe(WORKS_MATCHES.includes(role));
  });
});

describe("Start tournament", () => {
  it("asks first, then calls the API's start route and reloads", async () => {
    as("admin");
    vi.mocked(getTournament).mockResolvedValue(running({ status: "open", registrationOpen: false }));
    vi.mocked(startTournament).mockResolvedValue({});
    at("/tournaments/t1");
    fireEvent.click(await screen.findByRole("button", { name: "Start tournament" }));
    const dialog = await screen.findByRole("dialog");
    expect(startTournament).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Start tournament" }));
    await waitFor(() => expect(startTournament).toHaveBeenCalledWith("t1"));
    await waitFor(() => expect(vi.mocked(getTournament).mock.calls.length).toBeGreaterThanOrEqual(2));
  });
});
