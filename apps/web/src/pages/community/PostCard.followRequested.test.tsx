// The Follow button on a post starts from the same answer the profile page gives: "Requested" while the caller's
// follow request to this under-18 author is waiting (or was recently declined: the two look the same), else "Follow".
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import PostCard from "./PostCard";
import type { FeedPost } from "../../api/feed";

vi.mock("../../api/feed", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/feed")>();
  return { ...actual, getComments: vi.fn(), recordViewHeartbeat: vi.fn() };
});

afterEach(cleanup);

function post(author: Partial<FeedPost["author"]> = {}): FeedPost {
  return {
    id: "post-1",
    authorId: "user-2",
    author: { id: "user-2", publicName: "Emeka John", isFollowing: false, ...author },
    contentText: "First goal of the season",
    mediaUrls: [],
    media: [],
    clubPageId: null,
    banterRoomId: null,
    likeCount: 0,
    commentCount: 0,
    viewCount: 0,
    createdAt: new Date().toISOString(),
    isLiked: false,
    isSaved: false,
  };
}

function renderPost(p: FeedPost) {
  return render(
    <MemoryRouter>
      <PostCard post={p} accessToken="tok" currentUserId="user-1" />
    </MemoryRouter>,
  );
}

describe("PostCard: the Follow button label", () => {
  it('reads "Requested" when the author carries followRequested: true', () => {
    renderPost(post({ followRequested: true }));
    expect(screen.getByRole("button", { name: "Requested" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Follow" })).toBeNull();
  });

  it('reads "Follow" when followRequested is absent (an older response)', () => {
    renderPost(post());
    expect(screen.getByRole("button", { name: "Follow" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Requested" })).toBeNull();
  });

  it('reads "Following" when the caller follows the author', () => {
    renderPost(post({ isFollowing: true }));
    expect(screen.getByRole("button", { name: "Following" })).toBeTruthy();
  });
});
