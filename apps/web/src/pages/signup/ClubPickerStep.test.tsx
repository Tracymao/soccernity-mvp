// Second component test file in apps/web, following AgeGateStep.test.tsx's
// established pattern (Decision Log #19) -- plain DOM assertions only, no
// @testing-library/jest-dom (not a devDependency here). Mocks apps/web/src/
// api/clubs.ts rather than hitting a real network call -- GET /clubs and
// POST /clubs/:id/join are real, merged backend endpoints, but exercising
// them live is services/api's own e2e layer's job (test/clubs.e2e-spec.ts),
// not this component test's.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { MemoryRouter } from "react-router";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import ClubPickerStep from "./ClubPickerStep";
import { ClubsApiError } from "../../api/clubs";
import type { ClubSummary } from "../../api/clubs";

vi.mock("../../api/clubs", async () => {
  const actual = await vi.importActual<typeof import("../../api/clubs")>("../../api/clubs");
  return {
    ...actual,
    listClubs: vi.fn(),
    joinClub: vi.fn(),
  };
});

import { listClubs, joinClub } from "../../api/clubs";
import { CLUB_SEARCH_DEBOUNCE_MS } from "../leaderboard/ClubSearch";

afterEach(cleanup);
beforeEach(() => {
  vi.mocked(listClubs).mockReset();
  vi.mocked(joinClub).mockReset();
});

const CLUB_A: ClubSummary = {
  id: "club-a",
  name: "Riverside FC",
  league: "Sunday League",
  country: "England",
  logoUrl: null,
  memberCount: 12,
  joined: false,
};

const CLUB_B: ClubSummary = {
  id: "club-b",
  name: "Harbour United",
  league: null,
  country: null,
  logoUrl: null,
  memberCount: 0,
  joined: false,
};

function renderStep(onDone = vi.fn()) {
  render(
    <MemoryRouter>
      <ClubPickerStep accessToken="test-token" onDone={onDone} />
    </MemoryRouter>,
  );
  return { onDone };
}

describe("ClubPickerStep", () => {
  it("loads and renders clubs from GET /clubs on mount", async () => {
    vi.mocked(listClubs).mockResolvedValueOnce({ items: [CLUB_A, CLUB_B], nextCursor: null });

    renderStep();

    expect(await screen.findByText("Riverside FC")).not.toBeNull();
    expect(screen.getByText("Harbour United")).not.toBeNull();
    expect(listClubs).toHaveBeenCalledWith("test-token", undefined, { q: undefined, signal: expect.any(AbortSignal) });
  });

  it("calls POST /clubs/:id/join with the club id when Join is clicked, and reflects the joined state", async () => {
    vi.mocked(listClubs).mockResolvedValueOnce({ items: [CLUB_A], nextCursor: null });
    vi.mocked(joinClub).mockResolvedValueOnce({ clubId: CLUB_A.id, joined: true, memberCount: 13 });

    renderStep();
    await screen.findByText("Riverside FC");

    fireEvent.click(screen.getByRole("button", { name: "Join" }));

    expect(joinClub).toHaveBeenCalledWith("test-token", CLUB_A.id);
    const joinedButton = await screen.findByRole("button", { name: "Joined" });
    expect((joinedButton as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("13 members")).not.toBeNull();
  });

  it("shows an inline error on a failed join but still allows continuing", async () => {
    vi.mocked(listClubs).mockResolvedValueOnce({ items: [CLUB_A], nextCursor: null });
    vi.mocked(joinClub).mockRejectedValueOnce(new ClubsApiError("Couldn't join that club (500)."));

    const { onDone } = renderStep();
    await screen.findByText("Riverside FC");

    fireEvent.click(screen.getByRole("button", { name: "Join" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/couldn.t join/i);
    // The join button itself is still enabled (not stuck disabled from a
    // failed attempt) and the continue/skip action always works regardless.
    expect((screen.getByRole("button", { name: "Join" }) as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: /skip for now/i }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  // B-118 (Decision Log #403 item 15): joining needs a verified email. A 403
  // `email_verification_required` is not a generic failure -- the person is
  // prompted to verify first, the club is not marked failed, and continuing
  // still works.
  it("prompts verification on a 403 email_verification_required instead of a generic join error", async () => {
    vi.mocked(listClubs).mockResolvedValueOnce({ items: [CLUB_A], nextCursor: null });
    vi.mocked(joinClub).mockRejectedValueOnce(
      new ClubsApiError("Couldn't join that club (403).", { status: 403, code: "email_verification_required" }),
    );

    const { onDone } = renderStep();
    await screen.findByText("Riverside FC");
    fireEvent.click(screen.getByRole("button", { name: "Join" }));

    const prompt = await screen.findByTestId("club-picker-verify-prompt");
    expect(prompt.textContent).toMatch(/verify your email address before joining a club/i);
    const link = prompt.querySelector("a") as HTMLAnchorElement;
    expect(link.getAttribute("href")).toBe("/verify-email/prompt");
    // Not the generic per-club failure, and the button is usable again.
    expect(screen.queryByText(/couldn.t join\. try again/i)).toBeNull();
    expect((screen.getByRole("button", { name: "Join" }) as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: /skip for now/i }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("calls onDone when skipped without joining anything", async () => {
    vi.mocked(listClubs).mockResolvedValueOnce({ items: [CLUB_A], nextCursor: null });

    const { onDone } = renderStep();
    await screen.findByText("Riverside FC");

    fireEvent.click(screen.getByRole("button", { name: /skip for now/i }));

    expect(onDone).toHaveBeenCalledTimes(1);
    expect(joinClub).not.toHaveBeenCalled();
  });

  it("relabels the continue action once a club has been joined", async () => {
    vi.mocked(listClubs).mockResolvedValueOnce({ items: [CLUB_A], nextCursor: null });
    vi.mocked(joinClub).mockResolvedValueOnce({ clubId: CLUB_A.id, joined: true, memberCount: 13 });

    renderStep();
    await screen.findByText("Riverside FC");
    fireEvent.click(screen.getByRole("button", { name: "Join" }));
    await screen.findByRole("button", { name: "Joined" });

    expect(screen.getByRole("button", { name: /continue to soccernity/i })).not.toBeNull();
    expect(screen.queryByRole("button", { name: /skip for now/i })).toBeNull();
  });

  it("fetches the next page with the returned cursor when Load more is clicked", async () => {
    vi.mocked(listClubs).mockResolvedValueOnce({ items: [CLUB_A], nextCursor: "cursor-1" });
    vi.mocked(listClubs).mockResolvedValueOnce({ items: [CLUB_B], nextCursor: null });

    renderStep();
    await screen.findByText("Riverside FC");

    fireEvent.click(screen.getByRole("button", { name: /^load more$/i }));

    await waitFor(() =>
      expect(listClubs).toHaveBeenCalledWith("test-token", "cursor-1", { q: undefined, signal: expect.any(AbortSignal) }),
    );
    expect(await screen.findByText("Harbour United")).not.toBeNull();
    expect(screen.queryByRole("button", { name: /^load more$/i })).toBeNull();
  });

  it("shows the catalogue-empty message when GET /clubs returns zero clubs (Decision Log #40)", async () => {
    vi.mocked(listClubs).mockResolvedValueOnce({ items: [], nextCursor: null });

    renderStep();

    expect(await screen.findByText("No clubs available yet.")).not.toBeNull();
    expect(screen.queryByText("No clubs match that filter.")).toBeNull();
  });

  it("shows the filter-matched-nothing message when a search returns no clubs (Decision Log #40)", async () => {
    vi.mocked(listClubs).mockResolvedValueOnce({ items: [CLUB_A, CLUB_B], nextCursor: null });

    renderStep();
    await screen.findByText("Riverside FC");

    vi.mocked(listClubs).mockResolvedValueOnce({ items: [], nextCursor: null });
    fireEvent.change(screen.getByLabelText(/search clubs by name/i), { target: { value: "no such club" } });

    expect(await screen.findByText("No clubs match that filter.")).not.toBeNull();
    expect(screen.queryByText("No clubs available yet.")).toBeNull();
  });

  describe("server search (R133)", () => {
    const BRIGHTON: ClubSummary = { ...CLUB_B, id: "club-bha", name: "Brighton & Hove Albion", joined: false };
    const box = () => screen.getByLabelText(/search clubs by name/i);

    async function renderLoaded() {
      vi.mocked(listClubs).mockResolvedValueOnce({ items: [CLUB_A, CLUB_B], nextCursor: "c1" });
      renderStep();
      await screen.findByText("Riverside FC");
      vi.mocked(listClubs).mockClear();
    }

    it("sends q after the debounce and finds a club that was never in a loaded page", async () => {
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
      expect(listClubs).toHaveBeenCalledWith("test-token", undefined, { q: "Brighton", signal: expect.any(AbortSignal) });
    });

    it("clearing the box restores the first page", async () => {
      await renderLoaded();
      vi.mocked(listClubs).mockResolvedValueOnce({ items: [BRIGHTON], nextCursor: null });
      fireEvent.change(box(), { target: { value: "brighton" } });
      await screen.findByText("Brighton & Hove Albion");
      vi.mocked(listClubs).mockResolvedValueOnce({ items: [CLUB_A, CLUB_B], nextCursor: "c1" });
      fireEvent.change(box(), { target: { value: "" } });
      expect(await screen.findByText("Riverside FC")).not.toBeNull();
      expect(screen.getByRole("button", { name: /^load more$/i })).not.toBeNull();
    });

    it("ignores a stale response that arrives after a newer term", async () => {
      await renderLoaded();
      let resolveOld!: (v: { items: ClubSummary[]; nextCursor: string | null }) => void;
      vi.mocked(listClubs).mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve; }));
      vi.mocked(listClubs).mockResolvedValueOnce({ items: [BRIGHTON], nextCursor: null });
      fireEvent.change(box(), { target: { value: "riv" } });
      await waitFor(() => expect(listClubs).toHaveBeenCalledTimes(1));
      fireEvent.change(box(), { target: { value: "brighton" } });
      expect(await screen.findByText("Brighton & Hove Albion")).not.toBeNull();
      resolveOld({ items: [CLUB_A], nextCursor: null });
      await Promise.resolve();
      expect(screen.queryByText("Riverside FC")).toBeNull();
    });

    it("Load more keeps the same q", async () => {
      await renderLoaded();
      vi.mocked(listClubs).mockResolvedValueOnce({ items: [BRIGHTON], nextCursor: "c2" });
      fireEvent.change(box(), { target: { value: "hove" } });
      await screen.findByText("Brighton & Hove Albion");
      vi.mocked(listClubs).mockResolvedValueOnce({ items: [CLUB_A], nextCursor: null });
      fireEvent.click(screen.getByRole("button", { name: /^load more$/i }));
      await waitFor(() =>
        expect(listClubs).toHaveBeenLastCalledWith("test-token", "c2", { q: "hove", signal: expect.any(AbortSignal) }),
      );
    });

    it("a failed search keeps the previous list, shows the error and a working retry", async () => {
      await renderLoaded();
      vi.mocked(listClubs).mockRejectedValueOnce(new ClubsApiError("Couldn't load clubs (500)."));
      fireEvent.change(box(), { target: { value: "brighton" } });
      expect((await screen.findByRole("alert")).textContent).toMatch(/couldn.t load clubs/i);
      expect(screen.getByText("Riverside FC")).not.toBeNull();
      vi.mocked(listClubs).mockResolvedValueOnce({ items: [BRIGHTON], nextCursor: null });
      fireEvent.click(screen.getByRole("button", { name: /try again/i }));
      expect(await screen.findByText("Brighton & Hove Albion")).not.toBeNull();
    });

    it("a club already joined stays Joined when a new term replaces the list and it comes back", async () => {
      await renderLoaded();
      vi.mocked(joinClub).mockResolvedValueOnce({ clubId: CLUB_A.id, joined: true, memberCount: 13 });
      fireEvent.click(screen.getAllByRole("button", { name: "Join" })[0]);
      await screen.findByRole("button", { name: "Joined" });
      vi.mocked(listClubs).mockResolvedValueOnce({ items: [BRIGHTON], nextCursor: null });
      fireEvent.change(box(), { target: { value: "brighton" } });
      await screen.findByText("Brighton & Hove Albion");
      expect(screen.getByRole("button", { name: /continue to soccernity/i })).not.toBeNull();
      vi.mocked(listClubs).mockResolvedValueOnce({ items: [CLUB_A, CLUB_B], nextCursor: null });
      fireEvent.change(box(), { target: { value: "" } });
      await screen.findByText("Riverside FC");
      expect(screen.getAllByRole("button", { name: "Joined" })).toHaveLength(1);
    });
  });

  it("renders a club the caller already belongs to (joined: true from GET /clubs) in the Joined state on first paint, no click (Decision Log #154)", async () => {
    // Dead code in the app's current usage -- ClubPickerStep is only
    // reached right after registration, when a new account has joined
    // nothing -- but the right behaviour given the type change, and a
    // regression guard if this component is ever reused. Mirrors PR
    // #137's own PostCard.tsx initial-state test.
    vi.mocked(listClubs).mockResolvedValueOnce({
      items: [{ ...CLUB_A, joined: true }, CLUB_B],
      nextCursor: null,
    });

    renderStep();

    const joinedButton = await screen.findByRole("button", { name: "Joined" });
    expect((joinedButton as HTMLButtonElement).disabled).toBe(true);
    // The other club, joined: false, still shows a live Join button.
    expect((screen.getByRole("button", { name: "Join" }) as HTMLButtonElement).disabled).toBe(false);
    expect(joinClub).not.toHaveBeenCalled();
  });

  it("shows a load error without crashing", async () => {
    vi.mocked(listClubs).mockRejectedValueOnce(new ClubsApiError("Couldn't load clubs (500)."));

    renderStep();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/couldn.t load clubs/i);
  });
});


// W9 / B-175: markup that pins the differences found against the frames 5146:6635 / 5645:8023.
describe("ClubPickerStep -- W9 frame comparison", () => {
  const BIG: ClubSummary = { ...CLUB_A, id: "club-big", name: "Ijebu Ode Rovers FC", memberCount: 1284 };
  const ONE: ClubSummary = { ...CLUB_B, id: "club-one", name: "Peckham Town Youth", memberCount: 1 };

  it("shows the member count on its own line, with a thousands separator, apart from league and country", async () => {
    vi.mocked(listClubs).mockResolvedValueOnce({ items: [BIG, ONE], nextCursor: null });
    const { container } = render(
      <MemoryRouter>
        <ClubPickerStep accessToken="test-token" onDone={vi.fn()} />
      </MemoryRouter>,
    );
    await screen.findByText("Ijebu Ode Rovers FC");
    const secondary = container.querySelectorAll(".club-picker__secondary");
    const members = container.querySelectorAll(".club-picker__members");
    expect(secondary[0].textContent).toBe("Sunday League • England");
    expect(members[0].textContent).toBe("1,284 members");
    // No league or country: "Independent", and a singular count (frame 5146:6635, third card).
    expect(secondary[1].textContent).toBe("Independent");
    expect(members[1].textContent).toBe("1 member");
  });

  it("draws the search field icon as the exported 18px image, not a text glyph", async () => {
    vi.mocked(listClubs).mockResolvedValueOnce({ items: [BIG], nextCursor: null });
    const { container } = render(
      <MemoryRouter>
        <ClubPickerStep accessToken="test-token" onDone={vi.fn()} />
      </MemoryRouter>,
    );
    await screen.findByText("Ijebu Ode Rovers FC");
    const icon = container.querySelector("img.club-picker__search-icon") as HTMLImageElement | null;
    expect(icon).not.toBeNull();
    expect(icon?.getAttribute("width")).toBe("18");
    expect(container.textContent).not.toContain("⌕");
  });
});
