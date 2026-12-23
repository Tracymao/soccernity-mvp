import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import TournamentDetailPage from "./TournamentDetailPage";
import TournamentEntriesPage from "./TournamentEntriesPage";
import {
  approveEntry,
  getTournament,
  listTournamentEntries,
  rejectEntry,
  transitionTournament,
  updateStartDate,
  type TournamentDetail,
} from "../../api/tournaments";
import { AdminApiError } from "../../api/adminClient";
import { useAdminAuth } from "../../auth/AdminAuthContext";
import { entry, LARGE, SMALL } from "./testData";

vi.mock("../../auth/AdminAuthContext", () => ({ useAdminAuth: vi.fn() }));
vi.mock("../../api/tournaments", async (original) => ({
  ...(await original<typeof import("../../api/tournaments")>()),
  getTournament: vi.fn(),
  updateStartDate: vi.fn(),
  transitionTournament: vi.fn(),
  listTournamentEntries: vi.fn(),
  approveEntry: vi.fn(),
  rejectEntry: vi.fn(),
}));

const as = (role: string) => vi.mocked(useAdminAuth).mockReturnValue({ admin: { role } } as ReturnType<typeof useAdminAuth>);
const detail = (t: TournamentDetail) => vi.mocked(getTournament).mockResolvedValue(t);
const at = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/tournaments" element={<div>LIST PAGE</div>} />
        <Route path="/tournaments/:id" element={<TournamentDetailPage />} />
        <Route path="/tournaments/:id/entries" element={<TournamentEntriesPage />} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  as("editor");
  detail(SMALL);
  vi.mocked(listTournamentEntries).mockResolvedValue({ items: [], nextCursor: null });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const DRAFT_READY: TournamentDetail = { ...SMALL, status: "draft", registrationOpen: false };

describe("Tournament detail", () => {
  it("shows the facts, the stages and a row per area using the tournament's own word", async () => {
    at("/tournaments/t1");
    expect(await screen.findByRole("heading", { name: "Riverside Community Cup" })).not.toBeNull();
    expect(screen.getByText("Area knockout")).not.toBeNull();
    expect(screen.getByText("Teams by area")).not.toBeNull();
    expect(screen.getAllByRole("link", { name: /^View entries for / }).map((a) => a.getAttribute("href"))).toEqual([
      "/tournaments/t1/entries?area=a-n",
      "/tournaments/t1/entries?area=a-c",
      "/tournaments/t1/entries?area=a-s",
    ]);
  });

  it("handles 20 areas and 2 stages under another word", async () => {
    detail(LARGE);
    at("/tournaments/t2");
    expect(await screen.findByText("Teams by county")).not.toBeNull();
    expect(screen.getAllByRole("link", { name: /^View entries for County/ })).toHaveLength(20);
    // A draft's stages are editable cards, so the names are field values.
    expect(screen.getByDisplayValue("County knockout")).not.toBeNull();
    expect(screen.getByDisplayValue("Final stage")).not.toBeNull();
  });

  it("blocks Open and lists every reason on a draft that is not ready", async () => {
    detail({ ...LARGE, areas: [], stages: [] });
    at("/tournaments/t2");
    const open = await screen.findByRole("button", { name: "Open" });
    expect((open as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("Open is not available yet")).not.toBeNull();
    expect(screen.getByText("The start date has not been set.")).not.toBeNull();
    expect(screen.getByText("No county has been added.")).not.toBeNull();
    expect(screen.getByText("No stages have been added.")).not.toBeNull();
  });

  it("blocks Open when the start date has passed", async () => {
    detail({ ...DRAFT_READY, startDate: "2020-01-01" });
    at("/tournaments/t1");
    expect(await screen.findByText("The start date has passed. Choose a later one.")).not.toBeNull();
    expect((screen.getByRole("button", { name: "Open" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("opens a ready draft and shows what the API returned", async () => {
    detail(DRAFT_READY);
    vi.mocked(transitionTournament).mockResolvedValue({ ...SMALL });
    at("/tournaments/t1");
    const open = (await screen.findByRole("button", { name: "Open" })) as HTMLButtonElement;
    expect(open.disabled).toBe(false);
    fireEvent.click(open);
    expect(await screen.findByRole("button", { name: "Close registration" })).not.toBeNull();
    expect(transitionTournament).toHaveBeenCalledWith("t1", "open");
    expect(screen.queryByRole("button", { name: "Open" })).toBeNull();
  });

  it("closes and reopens registration", async () => {
    vi.mocked(transitionTournament).mockResolvedValueOnce({ ...SMALL, registrationOpen: false, registrationClosedAt: "2026-12-05T00:00:00.000Z" });
    at("/tournaments/t1");
    fireEvent.click(await screen.findByRole("button", { name: "Close registration" }));
    expect(await screen.findByRole("button", { name: "Reopen registration" })).not.toBeNull();
    expect(screen.getByText("Registration closed", { selector: ".ct-pill" })).not.toBeNull();
    vi.mocked(transitionTournament).mockResolvedValueOnce(SMALL);
    fireEvent.click(screen.getByRole("button", { name: "Reopen registration" }));
    expect(await screen.findByRole("button", { name: "Close registration" })).not.toBeNull();
    expect(transitionTournament).toHaveBeenNthCalledWith(2, "t1", "reopen-registration");
  });

  it("asks before cancelling, and can be backed out of", async () => {
    as("admin");
    at("/tournaments/t1");
    fireEvent.click(await screen.findByRole("button", { name: "Cancel tournament" }));
    const dialog = screen.getByRole("dialog", { name: "Cancel this tournament?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep tournament" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(transitionTournament).not.toHaveBeenCalled();
  });

  it("cancels once confirmed, and then offers no further action", async () => {
    as("admin");
    vi.mocked(transitionTournament).mockResolvedValue({ ...SMALL, status: "cancelled", registrationOpen: false });
    at("/tournaments/t1");
    fireEvent.click(await screen.findByRole("button", { name: "Cancel tournament" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel tournament" }));
    expect(await screen.findByText("This tournament is cancelled. It cannot be reopened.")).not.toBeNull();
    expect(transitionTournament).toHaveBeenCalledWith("t1", "cancel");
    expect(screen.queryByRole("button", { name: "Cancel tournament" })).toBeNull();
    expect(screen.queryByRole("button", { name: /registration/ })).toBeNull();
  });

  it.each([
    ["editor", "draft", false],
    ["editor", "open", false],
    ["editor", "running", false],
    ["moderator", "running", false],
    ["tournament_coordinator", "running", false],
    ["admin", "draft", true],
    ["admin", "open", true],
    ["admin", "running", true],
    ["superadmin", "running", true],
    ["admin", "finished", false],
    ["admin", "cancelled", false],
  ])("offers Cancel tournament to %s on a %s tournament: %s", async (role, status, offered) => {
    as(role);
    detail({ ...SMALL, status: status as TournamentDetail["status"] });
    at("/tournaments/t1");
    await screen.findByRole("heading", { name: "Riverside Community Cup" });
    expect(screen.queryByRole("button", { name: "Cancel tournament" }) !== null).toBe(offered);
  });

  it("cancels a running tournament through the same confirmation", async () => {
    as("admin");
    detail({ ...SMALL, status: "running" });
    vi.mocked(transitionTournament).mockResolvedValue({ ...SMALL, status: "cancelled", registrationOpen: false });
    at("/tournaments/t1");
    fireEvent.click(await screen.findByRole("button", { name: "Cancel tournament" }));
    expect(transitionTournament).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole("dialog", { name: "Cancel this tournament?" })).getByRole("button", { name: "Cancel tournament" }));
    await waitFor(() => expect(transitionTournament).toHaveBeenCalledWith("t1", "cancel"));
  });

  it("saves a changed start date", async () => {
    vi.mocked(updateStartDate).mockResolvedValue({ ...SMALL, startDate: "2999-04-01" });
    at("/tournaments/t1");
    const save = (await screen.findByRole("button", { name: "Save start date" })) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Start date", { selector: "input" }), { target: { value: "2999-04-01" } });
    fireEvent.click(save);
    await waitFor(() => expect(updateStartDate).toHaveBeenCalledWith("t1", "2999-04-01"));
  });

  it("shows the API's refusal as it comes", async () => {
    vi.mocked(transitionTournament).mockRejectedValue(new AdminApiError(409, "Registration is already closed"));
    at("/tournaments/t1");
    fireEvent.click(await screen.findByRole("button", { name: "Close registration" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Registration is already closed");
  });

  it("hides every control from a moderator rather than disabling it", async () => {
    as("moderator");
    detail(DRAFT_READY);
    at("/tournaments/t1");
    await screen.findByRole("heading", { name: "Riverside Community Cup" });
    for (const name of ["Open", "Close registration", "Reopen registration", "Cancel tournament", "Save start date"]) {
      expect(screen.queryByRole("button", { name })).toBeNull();
    }
    expect(screen.queryByLabelText("Start date", { selector: "input" })).toBeNull();
    expect(screen.queryByText("Open is not available yet")).toBeNull();
    expect(screen.getAllByRole("link", { name: /^View entries for/ })).toHaveLength(3);
  });

  it("says plainly when a tournament is not found", async () => {
    vi.mocked(getTournament).mockRejectedValue(new AdminApiError(404, "Tournament not found"));
    at("/tournaments/nope");
    expect((await screen.findByRole("alert")).textContent).toContain("Tournament not found.");
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });
});

describe("Tournament entries", () => {
  const first = entry();
  const second = entry({ id: "e2", teamName: "Southfield United", city: "Marlow", areaId: "a-s", areaName: "South", status: "approved" });
  const third = entry({ id: "e3", teamName: "Eastbrook FC", city: "Dunmore", status: "rejected", decisionNote: "Duplicate team" });

  it("lists team, city, organiser, area and status for each entry", async () => {
    vi.mocked(listTournamentEntries).mockResolvedValue({ items: [first, second, third], nextCursor: null });
    at("/tournaments/t1/entries");
    expect(await screen.findByText("Northgate Rovers")).not.toBeNull();
    expect(screen.getByText("Wexley")).not.toBeNull();
    expect(screen.getByText("Note: Duplicate team")).not.toBeNull();
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Team", "City", "Organiser", "Area", "Status"]);
    expect(screen.getAllByText("Dana Whitfield")).toHaveLength(3);
    expect(screen.getAllByText("@dana_w")).toHaveLength(3);
  });

  it("shows the organiser's public name and username only, whatever else the API sends", async () => {
    const extra = { ...first, organiserEmail: "ada@example.com", organiserId: "user-123", organiserBirthYear: 1984 };
    vi.mocked(listTournamentEntries).mockResolvedValue({ items: [extra], nextCursor: null });
    at("/tournaments/t1/entries");
    await screen.findByText("Dana Whitfield");
    for (const leaked of ["ada@example.com", "user-123", "1984"]) expect(document.body.textContent).not.toContain(leaked);
  });

  it("says plainly when an entry has no organiser, and cuts long names to one line", async () => {
    const long = entry({
      id: "e9",
      teamName: "Park End FC",
      organiserPublicName: "Maximilian Oluwaseun Adebayo-Hartley the Third",
      organiserUsername: "maximilian.o.adebayo_hartley",
    });
    const none = entry({ id: "e8", teamName: "Red Lane Athletic", organiserPublicName: null, organiserUsername: null });
    vi.mocked(listTournamentEntries).mockResolvedValue({ items: [long, none], nextCursor: null });
    at("/tournaments/t1/entries");
    await screen.findByText("Park End FC");
    expect(screen.getByText("Not available")).not.toBeNull();
    expect(screen.getByText("No organiser on this team")).not.toBeNull();
    // The whole name stays reachable as the cell's title even though the cell is cut to one line.
    expect(screen.getByTitle("Maximilian Oluwaseun Adebayo-Hartley the Third")).not.toBeNull();
    expect(screen.getByTitle("@maximilian.o.adebayo_hartley")).not.toBeNull();
  });

  it("offers Approve and Reject only on a submitted entry", async () => {
    vi.mocked(listTournamentEntries).mockResolvedValue({ items: [first, second, third], nextCursor: null });
    at("/tournaments/t1/entries");
    await screen.findByText("Northgate Rovers");
    expect(screen.getAllByRole("button", { name: /^Approve / })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: /^Reject / })).toHaveLength(1);
  });

  it("approves an entry and reloads the list", async () => {
    vi.mocked(listTournamentEntries)
      .mockResolvedValueOnce({ items: [first], nextCursor: null })
      .mockResolvedValueOnce({ items: [{ ...first, status: "approved" }], nextCursor: null });
    vi.mocked(approveEntry).mockResolvedValue({ ...first, status: "approved" });
    at("/tournaments/t1/entries");
    fireEvent.click(await screen.findByRole("button", { name: "Approve Northgate Rovers" }));
    await waitFor(() => expect(approveEntry).toHaveBeenCalledWith("t1", "e1"));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Approve Northgate Rovers" })).toBeNull());
  });

  it("rejects with a note, trimmed, from the dialog", async () => {
    vi.mocked(listTournamentEntries).mockResolvedValue({ items: [first], nextCursor: null });
    vi.mocked(rejectEntry).mockResolvedValue({ ...first, status: "rejected" });
    at("/tournaments/t1/entries");
    fireEvent.click(await screen.findByRole("button", { name: "Reject Northgate Rovers" }));
    const dialog = screen.getByRole("dialog", { name: "Reject this entry?" });
    fireEvent.change(within(dialog).getByLabelText(/^Note/), { target: { value: "  Wrong area  " } });
    expect(within(dialog).getByText("14 / 300")).not.toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Reject entry" }));
    await waitFor(() => expect(rejectEntry).toHaveBeenCalledWith("t1", "e1", "Wrong area"));
  });

  it("rejects with no note when none is typed", async () => {
    vi.mocked(listTournamentEntries).mockResolvedValue({ items: [first], nextCursor: null });
    vi.mocked(rejectEntry).mockResolvedValue({ ...first, status: "rejected" });
    at("/tournaments/t1/entries");
    fireEvent.click(await screen.findByRole("button", { name: "Reject Northgate Rovers" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Reject entry" }));
    await waitFor(() => expect(rejectEntry).toHaveBeenCalledWith("t1", "e1", undefined));
  });

  it("shows no decision buttons to a moderator", async () => {
    as("moderator");
    vi.mocked(listTournamentEntries).mockResolvedValue({ items: [first], nextCursor: null });
    at("/tournaments/t1/entries");
    await screen.findByText("Northgate Rovers");
    expect(screen.queryByRole("button", { name: /^(Approve|Reject) / })).toBeNull();
  });

  it("shows none once the tournament is cancelled", async () => {
    detail({ ...SMALL, status: "cancelled" });
    vi.mocked(listTournamentEntries).mockResolvedValue({ items: [first], nextCursor: null });
    at("/tournaments/t1/entries");
    await screen.findByText("Northgate Rovers");
    expect(screen.queryByRole("button", { name: /^(Approve|Reject) / })).toBeNull();
  });

  it("filters by the area from the link and by status, and clears both", async () => {
    vi.mocked(listTournamentEntries).mockResolvedValue({ items: [first], nextCursor: null });
    at("/tournaments/t1/entries?area=a-n");
    await screen.findByText("Northgate Rovers");
    expect(listTournamentEntries).toHaveBeenLastCalledWith("t1", { areaId: "a-n", status: "", cursor: undefined });
    expect((screen.getByLabelText("Area") as HTMLSelectElement).value).toBe("a-n");
    expect(within(screen.getByLabelText("Area")).getByRole("option", { name: "Any area" })).not.toBeNull();
    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "approved" } });
    await waitFor(() =>
      expect(listTournamentEntries).toHaveBeenLastCalledWith("t1", { areaId: "a-n", status: "approved", cursor: undefined }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    await waitFor(() => expect(listTournamentEntries).toHaveBeenLastCalledWith("t1", { areaId: undefined, status: "", cursor: undefined }));
  });

  it("uses the tournament's own word for the filter on a 20-area sample", async () => {
    detail(LARGE);
    at("/tournaments/t2/entries");
    expect(await screen.findByRole("option", { name: "Any county" })).not.toBeNull();
    expect(screen.getByLabelText("County")).not.toBeNull();
    expect(within(screen.getByLabelText("County")).getAllByRole("option")).toHaveLength(21);
  });

  it("has two empty states", async () => {
    at("/tournaments/t1/entries");
    expect(await screen.findByText("No entries yet")).not.toBeNull();
    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "rejected" } });
    expect(await screen.findByText("No entries match")).not.toBeNull();
  });

  it("shows the API's error on the list and tries again", async () => {
    vi.mocked(listTournamentEntries).mockRejectedValueOnce(new AdminApiError(500, "Server fell over"));
    vi.mocked(listTournamentEntries).mockResolvedValueOnce({ items: [first], nextCursor: null });
    at("/tournaments/t1/entries");
    expect((await screen.findByRole("alert")).textContent).toContain("Server fell over");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Northgate Rovers")).not.toBeNull();
  });

  it("shows the API's refusal when a decision fails", async () => {
    vi.mocked(listTournamentEntries).mockResolvedValue({ items: [first], nextCursor: null });
    vi.mocked(approveEntry).mockRejectedValue(new AdminApiError(409, "That entry has already been decided"));
    at("/tournaments/t1/entries");
    fireEvent.click(await screen.findByRole("button", { name: "Approve Northgate Rovers" }));
    expect((await screen.findByRole("alert")).textContent).toContain("That entry has already been decided");
  });
});
