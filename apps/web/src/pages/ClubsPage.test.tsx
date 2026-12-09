// ClubsPage (Clubs — Browse). Follows CommunityPage.test.tsx /
// ClubPickerStep.test.tsx: plain DOM assertions, mocks src/api/clubs.ts,
// session seeded directly into the in-memory session store. GET /clubs, POST/DELETE
// /clubs/:id/join are real merged endpoints — exercising them live is
// services/api's e2e layer's job (test/clubs.e2e-spec.ts).
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import ClubsPage from "./ClubsPage";
import { ClubsApiError, type ClubSummary } from "../api/clubs";

vi.mock("../api/clubs", async () => {
  const actual = await vi.importActual<typeof import("../api/clubs")>("../api/clubs");
  return {
    ...actual,
    listClubs: vi.fn(),
    joinClub: vi.fn(),
    leaveClub: vi.fn(),
  };
});

import { listClubs, joinClub, leaveClub } from "../api/clubs";
import { seedSession, clearSession } from "../test/session";
import { CLUB_SEARCH_DEBOUNCE_MS } from "./leaderboard/ClubSearch";

const RIVERSIDE: ClubSummary = {
  id: "club-a",
  name: "Riverside FC",
  league: "Sunday League",
  country: "England",
  logoUrl: null,
  memberCount: 12,
  joined: false,
};

const HARBOUR: ClubSummary = {
  id: "club-b",
  name: "Harbour United",
  league: null,
  country: null,
  logoUrl: null,
  memberCount: 1,
  joined: true,
};

afterEach(cleanup);
beforeEach(() => {
  clearSession();
  vi.mocked(listClubs).mockReset();
  vi.mocked(joinClub).mockReset();
  vi.mocked(leaveClub).mockReset();
});

function renderPage() {
  render(
    <MemoryRouter initialEntries={["/clubs"]}>
      <ClubsPage />
    </MemoryRouter>,
  );
}

describe("ClubsPage", () => {
  it("shows a log-in prompt and never calls GET /clubs with no session", () => {
    renderPage();
    expect(screen.getByText(/log in to browse clubs/i)).not.toBeNull();
    expect(listClubs).not.toHaveBeenCalled();
  });

  it("renders a loaded page of clubs with Join / Leave button states from real `joined` values", async () => {
    seedSession("test-token");
    vi.mocked(listClubs).mockResolvedValueOnce({ items: [RIVERSIDE, HARBOUR], nextCursor: null });

    renderPage();

    expect(await screen.findByText("Riverside FC")).not.toBeNull();
    expect(screen.getByText("Sunday League • England")).not.toBeNull();
    expect(screen.getByText("12 members")).not.toBeNull();
    // Harbour: no league/country -> "Independent", memberCount 1 -> singular
    expect(screen.getByText("Independent")).not.toBeNull();
    expect(screen.getByText("1 member")).not.toBeNull();

    // joined:false -> "Join"; joined:true -> "Leave"
    expect(screen.getByRole("button", { name: "Join" })).not.toBeNull();
    expect(screen.getByRole("button", { name: "Leave" })).not.toBeNull();
    expect(listClubs).toHaveBeenCalledWith("test-token", undefined, { q: undefined, signal: expect.any(AbortSignal) });
  });

  it("joins a club via POST /clubs/:id/join and flips the button to Leave", async () => {
    seedSession("test-token");
    vi.mocked(listClubs).mockResolvedValueOnce({ items: [RIVERSIDE], nextCursor: null });
    vi.mocked(joinClub).mockResolvedValueOnce({ clubId: RIVERSIDE.id, joined: true, memberCount: 13 });

    renderPage();
    await screen.findByText("Riverside FC");

    fireEvent.click(screen.getByRole("button", { name: "Join" }));

    await waitFor(() => expect(joinClub).toHaveBeenCalledWith("test-token", RIVERSIDE.id));
    expect(await screen.findByRole("button", { name: "Leave" })).not.toBeNull();
    expect(screen.getByText("13 members")).not.toBeNull();
  });

  it("leaves a club via DELETE /clubs/:id/join and flips the button to Join", async () => {
    seedSession("test-token");
    vi.mocked(listClubs).mockResolvedValueOnce({ items: [HARBOUR], nextCursor: null });
    vi.mocked(leaveClub).mockResolvedValueOnce({ clubId: HARBOUR.id, joined: false, memberCount: 0 });

    renderPage();
    await screen.findByText("Harbour United");

    fireEvent.click(screen.getByRole("button", { name: "Leave" }));

    await waitFor(() => expect(leaveClub).toHaveBeenCalledWith("test-token", HARBOUR.id));
    expect(await screen.findByRole("button", { name: "Join" })).not.toBeNull();
    expect(joinClub).not.toHaveBeenCalled();
  });

  it("fetches the first page with no q, aborting-capable", async () => {
    seedSession("test-token");
    vi.mocked(listClubs).mockResolvedValueOnce({ items: [RIVERSIDE], nextCursor: null });
    renderPage();
    await screen.findByText("Riverside FC");
    expect(listClubs).toHaveBeenCalledWith("test-token", undefined, { q: undefined, signal: expect.any(AbortSignal) });
  });

  describe("server search", () => {
    const BRIGHTON: ClubSummary = { ...HARBOUR, id: "club-bha", name: "Brighton & Hove Albion", joined: false, memberCount: 5 };
    const box = () => screen.getByLabelText(/search clubs by name/i);

    async function renderLoaded() {
      seedSession("test-token");
      vi.mocked(listClubs).mockResolvedValueOnce({ items: [RIVERSIDE, HARBOUR], nextCursor: "c1" });
      renderPage();
      await screen.findByText("Riverside FC");
      vi.mocked(listClubs).mockClear();
    }

    it("sends q only after the debounce and finds a club that was never in a loaded page", async () => {
      await renderLoaded();
      vi.mocked(listClubs).mockResolvedValueOnce({ items: [BRIGHTON], nextCursor: null });
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        fireEvent.change(box(), { target: { value: "Brighton" } });
        expect(listClubs).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(CLUB_SEARCH_DEBOUNCE_MS);
      } finally {
        vi.useRealTimers();
      }
      expect(await screen.findByText("Brighton & Hove Albion")).not.toBeNull();
      expect(screen.queryByText("Riverside FC")).toBeNull();
      expect(listClubs).toHaveBeenCalledTimes(1);
      expect(listClubs).toHaveBeenCalledWith("test-token", undefined, { q: "Brighton", signal: expect.any(AbortSignal) });
      // The new term's list has no more pages.
      expect(screen.queryByRole("button", { name: /load more/i })).toBeNull();
    });

    it("clearing the box returns to the normal first page", async () => {
      await renderLoaded();
      vi.mocked(listClubs).mockResolvedValueOnce({ items: [BRIGHTON], nextCursor: null });
      fireEvent.change(box(), { target: { value: "brighton" } });
      await screen.findByText("Brighton & Hove Albion");
      vi.mocked(listClubs).mockResolvedValueOnce({ items: [RIVERSIDE, HARBOUR], nextCursor: "c1" });
      fireEvent.change(box(), { target: { value: "" } });
      expect(await screen.findByText("Riverside FC")).not.toBeNull();
      expect(listClubs).toHaveBeenLastCalledWith("test-token", undefined, { q: undefined, signal: expect.any(AbortSignal) });
      expect(screen.getByRole("button", { name: /load more/i })).not.toBeNull();
    });

    it("ignores a stale response that arrives after a newer term", async () => {
      await renderLoaded();
      let resolveOld!: (v: { items: ClubSummary[]; nextCursor: string | null }) => void;
      vi.mocked(listClubs).mockImplementationOnce(
        () => new Promise((resolve) => { resolveOld = resolve; }),
      );
      vi.mocked(listClubs).mockResolvedValueOnce({ items: [BRIGHTON], nextCursor: null });
      fireEvent.change(box(), { target: { value: "riv" } });
      await waitFor(() => expect(listClubs).toHaveBeenCalledTimes(1));
      fireEvent.change(box(), { target: { value: "brighton" } });
      expect(await screen.findByText("Brighton & Hove Albion")).not.toBeNull();
      resolveOld({ items: [RIVERSIDE], nextCursor: null });
      await Promise.resolve();
      expect(screen.queryByText("Riverside FC")).toBeNull();
      expect(screen.getByText("Brighton & Hove Albion")).not.toBeNull();
    });

    it("Load more keeps the same q", async () => {
      await renderLoaded();
      vi.mocked(listClubs).mockResolvedValueOnce({ items: [BRIGHTON], nextCursor: "c2" });
      fireEvent.change(box(), { target: { value: "hove" } });
      await screen.findByText("Brighton & Hove Albion");
      vi.mocked(listClubs).mockResolvedValueOnce({ items: [RIVERSIDE], nextCursor: null });
      fireEvent.click(screen.getByRole("button", { name: /load more/i }));
      await waitFor(() =>
        expect(listClubs).toHaveBeenLastCalledWith("test-token", "c2", { q: "hove", signal: expect.any(AbortSignal) }),
      );
      expect(await screen.findByText("Riverside FC")).not.toBeNull();
    });

    it("shows 'No clubs match that filter.' for a term with zero results, and 'No clubs yet.' only with no term", async () => {
      await renderLoaded();
      vi.mocked(listClubs).mockResolvedValueOnce({ items: [], nextCursor: null });
      fireEvent.change(box(), { target: { value: "zzz" } });
      expect(await screen.findByText("No clubs match that filter.")).not.toBeNull();
      expect(screen.queryByText("No clubs yet.")).toBeNull();
      vi.mocked(listClubs).mockResolvedValueOnce({ items: [], nextCursor: null });
      fireEvent.change(box(), { target: { value: "" } });
      expect(await screen.findByText("No clubs yet.")).not.toBeNull();
    });

    it("a failed search keeps the previous list, shows the error with a retry, and retry works", async () => {
      await renderLoaded();
      vi.mocked(listClubs).mockRejectedValueOnce(new ClubsApiError("Couldn't load clubs (500)."));
      fireEvent.change(box(), { target: { value: "brighton" } });
      expect((await screen.findByRole("alert")).textContent).toMatch(/couldn.t load clubs/i);
      expect(screen.getByText("Riverside FC")).not.toBeNull();
      vi.mocked(listClubs).mockResolvedValueOnce({ items: [BRIGHTON], nextCursor: null });
      fireEvent.click(screen.getByRole("button", { name: /try again/i }));
      expect(await screen.findByText("Brighton & Hove Albion")).not.toBeNull();
      expect(screen.queryByRole("alert")).toBeNull();
    });
  });

  it("fetches the next page with the returned cursor when Load more is clicked", async () => {
    seedSession("test-token");
    vi.mocked(listClubs).mockResolvedValueOnce({ items: [RIVERSIDE], nextCursor: "cursor-1" });
    vi.mocked(listClubs).mockResolvedValueOnce({ items: [HARBOUR], nextCursor: null });

    renderPage();
    await screen.findByText("Riverside FC");

    fireEvent.click(screen.getByRole("button", { name: /load more/i }));

    await waitFor(() =>
      expect(listClubs).toHaveBeenCalledWith("test-token", "cursor-1", { q: undefined, signal: expect.any(AbortSignal) }),
    );
    expect(await screen.findByText("Harbour United")).not.toBeNull();
    expect(screen.queryByRole("button", { name: /load more/i })).toBeNull();
  });

  it("shows a load error without crashing", async () => {
    seedSession("test-token");
    vi.mocked(listClubs).mockRejectedValueOnce(new ClubsApiError("Couldn't load clubs (500)."));

    renderPage();

    expect(await screen.findByRole("alert")).not.toBeNull();
    expect(screen.getByRole("alert").textContent).toMatch(/couldn.t load clubs/i);
  });
});
