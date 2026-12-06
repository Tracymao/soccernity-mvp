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
    expect(screen.getByText("County knockout")).not.toBeNull();
    expect(screen.getByText("Final stage")).not.toBeNull();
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
    at("/tournaments/t1");
    fireEvent.click(await screen.findByRole("button", { name: "Cancel tournament" }));
    const dialog = screen.getByRole("dialog", { name: "Cancel this tournament?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep tournament" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(transitionTournament).not.toHaveBeenCalled();
  });

  it("cancels once confirmed, and then offers no further action", async () => {
    vi.mocked(transitionTournament).mockResolvedValue({ ...SMALL, status: "cancelled", registrationOpen: false });
    at("/tournaments/t1");
    fireEvent.click(await screen.findByRole("button", { name: "Cancel tournament" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel tournament" }));
    expect(await screen.findByText("This tournament is cancelled. It cannot be reopened.")).not.toBeNull();
    expect(transitionTournament).toHaveBeenCalledWith("t1", "cancel");
    expect(screen.queryByRole("button", { name: "Cancel tournament" })).toBeNull();
    expect(screen.queryByRole("button", { name: /registration/ })).toBeNull();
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

  it("lists team, city, area and status for each entry and draws no person", async () => {
    // A response that carries person fields the client does not expect: they must never reach the page.
    const withPeople = { ...first, organiserPublicName: "Ada Organiser", organiserUsername: "ada_o", organiserEmail: "ada@example.com" };
    vi.mocked(listTournamentEntries).mockResolvedValue({ items: [withPeople, second, third], nextCursor: null });
    const { container } = (at("/tournaments/t1/entries"), { container: document.body });
    expect(await screen.findByText("Northgate Rovers")).not.toBeNull();
    expect(screen.getByText("Wexley")).not.toBeNull();
    expect(screen.getByText("Note: Duplicate team")).not.toBeNull();
    expect(screen.queryByRole("columnheader", { name: "Organiser" })).toBeNull();
    for (const leaked of ["Ada Organiser", "ada_o", "ada@example.com"]) expect(container.textContent).not.toContain(leaked);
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
