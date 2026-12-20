// ClubFanPage (Club — Fan Page). Same conventions as ClubsPage.test.tsx:
// plain DOM assertions, mocks src/api/clubs.ts + src/api/users.ts,
// session seeded into the in-memory session store. GET /clubs/:id, GET /clubs/:id/feed,
// GET /clubs/:id/members and POST/DELETE /users/:id/follow are all real
// merged endpoints — exercising them live is services/api's e2e layer's
// job (test/clubs.e2e-spec.ts).
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import ClubFanPage from "./ClubFanPage";
import { ClubsApiError, type ClubSummary } from "../api/clubs";
import type { FeedPost } from "../api/feed";

vi.mock("../api/clubs", async () => {
  const actual = await vi.importActual<typeof import("../api/clubs")>("../api/clubs");
  return {
    ...actual,
    getClubById: vi.fn(),
    getClubFeed: vi.fn(),
    getClubMembers: vi.fn(),
    joinClub: vi.fn(),
    leaveClub: vi.fn(),
  };
});

vi.mock("../api/users", async () => {
  const actual = await vi.importActual<typeof import("../api/users")>("../api/users");
  return { ...actual, followUser: vi.fn(), unfollowUser: vi.fn() };
});

import { getClubById, getClubFeed, getClubMembers, joinClub, leaveClub } from "../api/clubs";
import { followUser, unfollowUser } from "../api/users";
import { seedSession, clearSession } from "../test/session";

const SURULERE: ClubSummary = {
  id: "club-s",
  name: "Surulere United",
  league: "Lagos Island Amateur",
  country: "Nigeria",
  logoUrl: null,
  memberCount: 2106,
  joined: false,
};

function post(overrides: Partial<FeedPost> = {}): FeedPost {
  return {
    id: "post-1",
    authorId: "author-1",
    author: { id: "author-1", publicName: "Marcus Obi", isFollowing: false },
    contentText: "Massive win at the weekend — 3–1 and up to 2nd in the league.",
    mediaUrls: [],
    media: [],
    clubPageId: "club-s",
    banterRoomId: null,
    likeCount: 124,
    commentCount: 25,
    viewCount: 0,
    createdAt: "2026-09-04T00:00:00.000Z",
    isLiked: false,
    isSaved: false,
    ...overrides,
  };
}

const EMPTY_PAGE = { items: [], nextCursor: null };

afterEach(cleanup);
beforeEach(() => {
  clearSession();
  vi.mocked(getClubById).mockReset();
  vi.mocked(getClubFeed).mockReset().mockResolvedValue(EMPTY_PAGE);
  vi.mocked(getClubMembers).mockReset().mockResolvedValue(EMPTY_PAGE);
  vi.mocked(joinClub).mockReset();
  vi.mocked(leaveClub).mockReset();
  vi.mocked(followUser).mockReset();
  vi.mocked(unfollowUser).mockReset();
});

function renderPage(id = "club-s") {
  render(
    <MemoryRouter initialEntries={[`/clubs/${id}`]}>
      <Routes>
        <Route path="/clubs/:id" element={<ClubFanPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("ClubFanPage", () => {
  it("shows a log-in prompt and never calls the API with no session", () => {
    renderPage();
    expect(screen.getByText(/log in to view this club/i)).not.toBeNull();
    expect(getClubById).not.toHaveBeenCalled();
    expect(getClubFeed).not.toHaveBeenCalled();
    expect(getClubMembers).not.toHaveBeenCalled();
  });

  it("renders a club's real header data and no longer shows the old scope note", async () => {
    seedSession("test-token");
    vi.mocked(getClubById).mockResolvedValueOnce(SURULERE);

    renderPage();

    expect(await screen.findByRole("heading", { name: "Surulere United" })).not.toBeNull();
    expect(screen.getByText("Lagos Island Amateur • Nigeria")).not.toBeNull();
    // memberLine appears both in the header and the Members section header.
    expect(screen.getAllByText("2,106 members").length).toBeGreaterThanOrEqual(1);
    expect(getClubById).toHaveBeenCalledWith("test-token", "club-s");
    expect(getClubFeed).toHaveBeenCalledWith("test-token", "club-s");
    expect(getClubMembers).toHaveBeenCalledWith("test-token", "club-s");
    expect(screen.queryByText(/aren.t part of club pages yet/i)).toBeNull();
  });

  describe("a disabled club (CH-H58)", () => {
    it("shows 'This club isn't available right now.' in place of Join to a non-member", async () => {
      seedSession("test-token");
      vi.mocked(getClubById).mockResolvedValueOnce({ ...SURULERE, disabled: true });

      renderPage();

      expect(await screen.findByRole("heading", { name: "Surulere United" })).not.toBeNull();
      expect(screen.getByText("This club isn\u2019t available right now.").getAttribute("role")).toBe("status");
      expect(screen.queryByRole("button", { name: /^join/i })).toBeNull();
      expect(screen.queryByRole("button", { name: /^leave/i })).toBeNull();
    });

    it("a member of a disabled club sees the page as before, with Leave still working", async () => {
      seedSession("test-token");
      vi.mocked(getClubById).mockResolvedValueOnce({ ...SURULERE, disabled: true, joined: true });
      vi.mocked(leaveClub).mockResolvedValueOnce({ clubId: "club-s", joined: false, memberCount: 2105 });

      renderPage();

      const leave = await screen.findByRole("button", { name: /leave/i });
      expect(screen.queryByText(/isn.t available right now/i)).toBeNull();
      fireEvent.click(leave);
      await waitFor(() => expect(leaveClub).toHaveBeenCalledWith("test-token", "club-s"));
    });

    it("an enabled club still shows Join and no unavailable line", async () => {
      seedSession("test-token");
      vi.mocked(getClubById).mockResolvedValueOnce({ ...SURULERE, disabled: false });

      renderPage();

      expect(await screen.findByRole("button", { name: /join/i })).not.toBeNull();
      expect(screen.queryByText(/isn.t available right now/i)).toBeNull();
    });
  });

  it("renders the club feed from GET /clubs/:id/feed", async () => {
    seedSession("test-token");
    vi.mocked(getClubById).mockResolvedValueOnce(SURULERE);
    vi.mocked(getClubFeed).mockReset().mockResolvedValueOnce({
      items: [
        post({ id: "p1", author: { id: "a1", publicName: "Marcus Obi", isFollowing: false } }),
        post({
          id: "p2",
          contentText: "Anyone driving to the away match on Sunday with a spare seat?",
          author: { id: "a2", publicName: "Tunde Adeyemi", isFollowing: false },
        }),
      ],
      nextCursor: null,
    });

    renderPage();

    expect(await screen.findByText(/Massive win at the weekend/)).not.toBeNull();
    expect(screen.getByText(/Anyone driving to the away match/)).not.toBeNull();
    expect(screen.getByRole("heading", { name: "Club feed" })).not.toBeNull();
  });

  it("shows an empty-feed message when the club has no posts", async () => {
    seedSession("test-token");
    vi.mocked(getClubById).mockResolvedValueOnce(SURULERE);

    renderPage();

    expect(await screen.findByText(/no posts in this club.s feed yet/i)).not.toBeNull();
  });

  it("keeps the page working when the feed fails to load (club header still renders)", async () => {
    seedSession("test-token");
    vi.mocked(getClubById).mockResolvedValueOnce(SURULERE);
    vi.mocked(getClubFeed).mockReset().mockRejectedValueOnce(new ClubsApiError("boom", { status: 500 }));

    renderPage();

    expect(await screen.findByRole("heading", { name: "Surulere United" })).not.toBeNull();
    expect(screen.getByText(/couldn.t load this club.s feed/i)).not.toBeNull();
  });

  it("renders the member roster and paginates it with 'Load more members'", async () => {
    seedSession("test-token");
    vi.mocked(getClubById).mockResolvedValueOnce(SURULERE);
    vi.mocked(getClubMembers)
      .mockReset()
      .mockResolvedValueOnce({
        items: [{ id: "m1", publicName: "Marcus Obi", isFollowing: false }],
        nextCursor: "cursor-1",
      })
      .mockResolvedValueOnce({
        items: [{ id: "m2", publicName: "Tunde Adeyemi", isFollowing: false }],
        nextCursor: null,
      });

    renderPage();

    expect(await screen.findByText("Marcus Obi")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /load more members/i }));

    await waitFor(() => expect(getClubMembers).toHaveBeenCalledWith("test-token", "club-s", "cursor-1"));
    expect(await screen.findByText("Tunde Adeyemi")).not.toBeNull();
    expect(screen.queryByRole("button", { name: /load more members/i })).toBeNull();
  });

  it("follows a member via POST /users/:id/follow and flips the button to Following", async () => {
    seedSession("test-token");
    vi.mocked(getClubById).mockResolvedValueOnce(SURULERE);
    vi.mocked(getClubMembers).mockReset().mockResolvedValueOnce({
      items: [{ id: "m1", publicName: "Marcus Obi", isFollowing: false }],
      nextCursor: null,
    });
    vi.mocked(followUser).mockResolvedValueOnce({ following: true });

    renderPage();

    const followBtn = await screen.findByRole("button", { name: "Follow" });
    fireEvent.click(followBtn);

    await waitFor(() => expect(followUser).toHaveBeenCalledWith("test-token", "m1"));
    expect(await screen.findByRole("button", { name: "Following" })).not.toBeNull();
  });

  it("renders a roster member the caller already follows as Following on first paint, with no click", async () => {
    seedSession("test-token");
    vi.mocked(getClubById).mockResolvedValueOnce(SURULERE);
    vi.mocked(getClubMembers).mockReset().mockResolvedValueOnce({
      items: [{ id: "m1", publicName: "Marcus Obi", isFollowing: true }],
      nextCursor: null,
    });

    renderPage();

    expect(await screen.findByRole("button", { name: "Following" })).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Follow" })).toBeNull();
    expect(followUser).not.toHaveBeenCalled();
  });

  it("toggles the club Join button to Leave (header action unchanged)", async () => {
    seedSession("test-token");
    vi.mocked(getClubById).mockResolvedValueOnce(SURULERE);
    vi.mocked(joinClub).mockResolvedValueOnce({ clubId: SURULERE.id, joined: true, memberCount: 2107 });

    renderPage();
    await screen.findByRole("heading", { name: "Surulere United" });

    fireEvent.click(screen.getByRole("button", { name: "Join" }));

    await waitFor(() => expect(joinClub).toHaveBeenCalledWith("test-token", "club-s"));
    expect(await screen.findByRole("button", { name: "Leave" })).not.toBeNull();
    expect(leaveClub).not.toHaveBeenCalled();
  });

  describe("roster refresh on Join and Leave (CH-H59)", () => {
    const ME = { id: "m-me", publicName: "Test Fan", isFollowing: false };
    const OTHER = { id: "m-other", publicName: "Marcus Obi", isFollowing: false };

    it("Leave: the person's entry is gone from the roster without a reload, the count as the endpoint returned it", async () => {
      seedSession("test-token");
      vi.mocked(getClubById).mockResolvedValueOnce({ ...SURULERE, joined: true });
      vi.mocked(getClubMembers)
        .mockReset()
        .mockResolvedValueOnce({ items: [OTHER, ME], nextCursor: null })
        .mockResolvedValueOnce({ items: [OTHER], nextCursor: null });
      vi.mocked(leaveClub).mockResolvedValueOnce({ clubId: SURULERE.id, joined: false, memberCount: 2105 });

      renderPage();
      expect(await screen.findByText("Test Fan")).not.toBeNull();

      fireEvent.click(screen.getByRole("button", { name: "Leave" }));

      await waitFor(() => expect(screen.queryByText("Test Fan")).toBeNull());
      expect(screen.getByText("Marcus Obi")).not.toBeNull();
      // Re-read from the first page (no cursor).
      expect(getClubMembers).toHaveBeenCalledTimes(2);
      expect(vi.mocked(getClubMembers).mock.calls[1]).toEqual(["test-token", "club-s"]);
      expect(screen.getAllByText("2,105 members").length).toBeGreaterThan(0);
    });

    it("Join: the person's entry appears in the roster without a reload", async () => {
      seedSession("test-token");
      vi.mocked(getClubById).mockResolvedValueOnce(SURULERE);
      vi.mocked(getClubMembers)
        .mockReset()
        .mockResolvedValueOnce({ items: [OTHER], nextCursor: null })
        .mockResolvedValueOnce({ items: [OTHER, ME], nextCursor: null });
      vi.mocked(joinClub).mockResolvedValueOnce({ clubId: SURULERE.id, joined: true, memberCount: 2107 });

      renderPage();
      await screen.findByText("Marcus Obi");
      expect(screen.queryByText("Test Fan")).toBeNull();

      fireEvent.click(screen.getByRole("button", { name: "Join" }));

      expect(await screen.findByText("Test Fan")).not.toBeNull();
      expect(getClubMembers).toHaveBeenCalledTimes(2);
    });

    it("starts the roster over: a second page loaded before Leave is dropped, and Load more continues from the new cursor", async () => {
      seedSession("test-token");
      vi.mocked(getClubById).mockResolvedValueOnce({ ...SURULERE, joined: true });
      vi.mocked(getClubMembers)
        .mockReset()
        .mockResolvedValueOnce({ items: [ME], nextCursor: "cursor-old" })
        .mockResolvedValueOnce({ items: [OTHER], nextCursor: "cursor-new" })
        .mockResolvedValueOnce({ items: [{ id: "m3", publicName: "Tunde Adeyemi", isFollowing: false }], nextCursor: null });
      vi.mocked(leaveClub).mockResolvedValueOnce({ clubId: SURULERE.id, joined: false, memberCount: 2105 });

      renderPage();
      await screen.findByText("Test Fan");
      fireEvent.click(screen.getByRole("button", { name: "Leave" }));
      await waitFor(() => expect(screen.queryByText("Test Fan")).toBeNull());

      fireEvent.click(screen.getByRole("button", { name: /load more members/i }));
      await waitFor(() => expect(getClubMembers).toHaveBeenLastCalledWith("test-token", "club-s", "cursor-new"));
      expect(await screen.findByText("Tunde Adeyemi")).not.toBeNull();
    });

    it("a failed refresh keeps the roster as it was, and a failed Leave does not refresh at all", async () => {
      seedSession("test-token");
      vi.mocked(getClubById).mockResolvedValueOnce({ ...SURULERE, joined: true });
      vi.mocked(getClubMembers)
        .mockReset()
        .mockResolvedValueOnce({ items: [ME], nextCursor: null })
        .mockRejectedValueOnce(new ClubsApiError("boom", { status: 500 }));
      vi.mocked(leaveClub)
        .mockRejectedValueOnce(new ClubsApiError("Couldn't leave that club.", { status: 500 }))
        .mockResolvedValueOnce({ clubId: SURULERE.id, joined: false, memberCount: 2105 });

      renderPage();
      await screen.findByText("Test Fan");

      fireEvent.click(screen.getByRole("button", { name: "Leave" }));
      await screen.findByRole("alert");
      expect(getClubMembers).toHaveBeenCalledTimes(1);

      fireEvent.click(screen.getByRole("button", { name: "Leave" }));
      await waitFor(() => expect(getClubMembers).toHaveBeenCalledTimes(2));
      expect(screen.getByText("Test Fan")).not.toBeNull();
    });
  });

  describe("the roster is for members", () => {
    const ME = { id: "m-me", publicName: "Test Fan", isFollowing: false };
    const MEMBERS_ONLY = () => new ClubsApiError("Couldn't load this club's members (403).", { status: 403, code: "club_members_only" });
    const LINE = "Join this club to see its members.";

    it("a 403 club_members_only shows one quiet line: no error styling, no alert, no retry button, and the member count stays", async () => {
      seedSession("test-token");
      vi.mocked(getClubById).mockResolvedValueOnce(SURULERE);
      vi.mocked(getClubMembers).mockReset().mockRejectedValueOnce(MEMBERS_ONLY());

      renderPage();

      const line = await screen.findByText(LINE);
      expect(line.getAttribute("role")).toBe("status");
      expect(line.className).not.toMatch(/error/);
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.queryByText(/couldn.t load this club.s members/i)).toBeNull();
      expect(screen.queryByRole("button", { name: /try again|retry/i })).toBeNull();
      expect(screen.queryByRole("button", { name: /load more members/i })).toBeNull();
      expect(screen.getAllByText("2,106 members").length).toBeGreaterThanOrEqual(1);
    });

    it("after Join the list replaces the line", async () => {
      seedSession("test-token");
      vi.mocked(getClubById).mockResolvedValueOnce(SURULERE);
      vi.mocked(getClubMembers)
        .mockReset()
        .mockRejectedValueOnce(MEMBERS_ONLY())
        .mockResolvedValueOnce({ items: [ME], nextCursor: null });
      vi.mocked(joinClub).mockResolvedValueOnce({ clubId: SURULERE.id, joined: true, memberCount: 2107 });

      renderPage();
      await screen.findByText(LINE);

      fireEvent.click(screen.getByRole("button", { name: "Join" }));

      expect(await screen.findByText("Test Fan")).not.toBeNull();
      expect(screen.queryByText(LINE)).toBeNull();
      expect(getClubMembers).toHaveBeenCalledTimes(2);
    });

    it("after Leave the list is cleared (and its Load more gone) and the line returns", async () => {
      seedSession("test-token");
      vi.mocked(getClubById).mockResolvedValueOnce({ ...SURULERE, joined: true });
      vi.mocked(getClubMembers)
        .mockReset()
        .mockResolvedValueOnce({ items: [ME], nextCursor: "cursor-1" })
        .mockRejectedValueOnce(MEMBERS_ONLY());
      vi.mocked(leaveClub).mockResolvedValueOnce({ clubId: SURULERE.id, joined: false, memberCount: 2105 });

      renderPage();
      await screen.findByText("Test Fan");

      fireEvent.click(screen.getByRole("button", { name: "Leave" }));

      expect(await screen.findByText(LINE)).not.toBeNull();
      expect(screen.queryByText("Test Fan")).toBeNull();
      expect(screen.queryByRole("button", { name: /load more members/i })).toBeNull();
      expect(screen.queryByRole("alert")).toBeNull();
    });

    it("any other roster failure behaves as before: the error line on first load, the roster kept on a failed refresh", async () => {
      seedSession("test-token");
      vi.mocked(getClubById).mockResolvedValueOnce(SURULERE);
      vi.mocked(getClubMembers).mockReset().mockRejectedValueOnce(new ClubsApiError("boom", { status: 500 }));
      renderPage();
      expect((await screen.findByRole("alert")).textContent).toMatch(/couldn.t load this club.s members/i);
      expect(screen.queryByText(LINE)).toBeNull();
      cleanup();

      // a 403 with a different code is not the members-only answer
      vi.mocked(getClubById).mockResolvedValueOnce(SURULERE);
      vi.mocked(getClubMembers).mockReset().mockRejectedValueOnce(new ClubsApiError("nope", { status: 403, code: "guardian_consent_pending" }));
      renderPage();
      expect((await screen.findByRole("alert")).textContent).toMatch(/couldn.t load this club.s members/i);
      expect(screen.queryByText(LINE)).toBeNull();
      cleanup();

      vi.mocked(getClubById).mockResolvedValueOnce({ ...SURULERE, joined: true });
      vi.mocked(getClubMembers)
        .mockReset()
        .mockResolvedValueOnce({ items: [ME], nextCursor: null })
        .mockRejectedValueOnce(new ClubsApiError("boom", { status: 500 }));
      vi.mocked(leaveClub).mockResolvedValueOnce({ clubId: SURULERE.id, joined: false, memberCount: 2105 });
      renderPage();
      await screen.findByText("Test Fan");
      fireEvent.click(screen.getByRole("button", { name: "Leave" }));
      await waitFor(() => expect(getClubMembers).toHaveBeenCalledTimes(2));
      expect(screen.getByText("Test Fan")).not.toBeNull();
      expect(screen.queryByText(LINE)).toBeNull();
    });
  });

  it("renders an honest 'Club not found' state on a 404, with a link back to /clubs", async () => {
    seedSession("test-token");
    vi.mocked(getClubById).mockRejectedValueOnce(new ClubsApiError("Couldn't load that club (404).", { status: 404 }));

    renderPage("does-not-exist");

    expect(await screen.findByText(/club not found/i)).not.toBeNull();
    expect(screen.getAllByRole("link", { name: /clubs/i }).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /join|leave/i })).toBeNull();
    // Feed / members are never fetched when the club itself 404s.
    expect(getClubFeed).not.toHaveBeenCalled();
    expect(getClubMembers).not.toHaveBeenCalled();
  });

  it("shows a generic error (not 'not found') on a non-404 club failure", async () => {
    seedSession("test-token");
    vi.mocked(getClubById).mockRejectedValueOnce(new ClubsApiError("Couldn't load that club (500).", { status: 500 }));

    renderPage();

    expect(await screen.findByRole("alert")).not.toBeNull();
    expect(screen.getByRole("alert").textContent).toMatch(/couldn.t load this club/i);
  });
});
