// The Posts and Media tabs of a profile (CH-H33). API calls are mocked; PostCard is the real card.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import ProfilePostsTab from "./ProfilePostsTab";
import { FeedApiError, getUserMedia, getUserPosts, type FeedPost } from "../../api/feed";

vi.mock("../../api/feed", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/feed")>();
  return {
    ...actual,
    getUserPosts: vi.fn(),
    getUserMedia: vi.fn(),
    getComments: vi.fn(),
    recordViewHeartbeat: vi.fn(),
  };
});

afterEach(cleanup);
beforeEach(() => {
  vi.mocked(getUserPosts).mockReset();
  vi.mocked(getUserMedia).mockReset();
});

function post(id: string, text: string): FeedPost {
  return {
    id,
    authorId: "user-2",
    author: { id: "user-2", publicName: "Invented Player", isFollowing: false },
    isLiked: false,
    isSaved: false,
    contentText: text,
    mediaUrls: [],
    media: [],
    clubPageId: null,
    banterRoomId: null,
    likeCount: 0,
    commentCount: 0,
    viewCount: 0,
    createdAt: new Date().toISOString(),
  };
}

function renderTab(kind: "posts" | "media" = "posts") {
  return render(
    <MemoryRouter>
      <ProfilePostsTab kind={kind} accessToken="tok" userId="user-2" currentUserId="user-1" />
    </MemoryRouter>,
  );
}

describe.each([
  ["posts", getUserPosts, "No posts yet."],
  ["media", getUserMedia, "No photos or videos yet."],
] as const)("ProfilePostsTab (%s)", (kind, fetcher, emptyCopy) => {
  it("shows a loading state while the first page is in flight", () => {
    vi.mocked(fetcher).mockReturnValueOnce(new Promise(() => {}));
    renderTab(kind);
    expect(screen.getByRole("status").textContent).toMatch(/loading/i);
  });

  it("draws the person's posts as post cards", async () => {
    vi.mocked(fetcher).mockResolvedValueOnce({ items: [post("p1", "Invented match report")], nextCursor: null });
    renderTab(kind);
    expect(await screen.findByText("Invented match report")).not.toBeNull();
    expect(fetcher).toHaveBeenCalledWith("tok", "user-2");
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
  });

  it("shows its empty copy, also when the server answers 404", async () => {
    vi.mocked(fetcher).mockResolvedValueOnce({ items: [], nextCursor: null });
    renderTab(kind);
    expect(await screen.findByText(emptyCopy)).not.toBeNull();
    cleanup();
    vi.mocked(fetcher).mockRejectedValueOnce(new FeedApiError("User not found", { status: 404 }));
    renderTab(kind);
    expect(await screen.findByText(emptyCopy)).not.toBeNull();
  });

  it("offers a retry after a load error", async () => {
    vi.mocked(fetcher)
      .mockRejectedValueOnce(new FeedApiError("boom", { status: 500 }))
      .mockResolvedValueOnce({ items: [post("p1", "Back again")], nextCursor: null });
    renderTab(kind);
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Back again")).not.toBeNull();
  });

  it("keeps the list when load more fails, then appends on the next try", async () => {
    vi.mocked(fetcher)
      .mockResolvedValueOnce({ items: [post("p1", "First page")], nextCursor: "c1" })
      .mockRejectedValueOnce(new FeedApiError("boom", { status: 500 }))
      .mockResolvedValueOnce({ items: [post("p2", "Second page")], nextCursor: null });
    renderTab(kind);
    fireEvent.click(await screen.findByRole("button", { name: "Load more" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/load more/i);
    expect(screen.getByText("First page")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(await screen.findByText("Second page")).not.toBeNull();
    expect(screen.getByText("First page")).not.toBeNull();
    expect(fetcher).toHaveBeenLastCalledWith("tok", "user-2", "c1");
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
  });
});
