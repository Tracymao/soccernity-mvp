// Decision Log #933: each author's approved picture on a post and on its comments. The server decides WHO may see
// which picture (the profile's own setting); the card just draws what it is sent, with the default avatar for
// no picture and for one that fails to load. The image is decorative and every size and name stays.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import PostCard from "./PostCard";
import type { FeedComment, FeedPost } from "../../api/feed";
import { getComments } from "../../api/feed";

vi.mock("../../api/feed", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/feed")>();
  return { ...actual, getComments: vi.fn(), recordViewHeartbeat: vi.fn() };
});

afterEach(cleanup);
beforeEach(() => vi.mocked(getComments).mockReset());

const URL_A = "https://media.example/profile-media/user-2/a.jpg";
const URL_B = "https://media.example/profile-media/user-3/b.jpg";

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
    commentCount: 1,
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

const postAvatar = () => document.querySelector(".post__avatar") as HTMLElement;

describe("PostCard: the author picture (Decision Log #933)", () => {
  it("shows the author's picture when the post carries one, decorative, keeping the circle and the name", () => {
    renderPost(post({ picture: { url: URL_A } }));
    const img = postAvatar().querySelector("img") as HTMLImageElement;
    expect(img.getAttribute("src")).toBe(URL_A);
    expect(img.getAttribute("alt")).toBe("");
    expect(postAvatar().querySelector("svg.sn-default-avatar")).toBeNull();
    expect(postAvatar().getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByText("Emeka John")).toBeTruthy();
  });

  it("shows the default silhouette when the post carries no picture (none sent, or null)", () => {
    const { unmount } = renderPost(post());
    expect(postAvatar().querySelector("svg.sn-default-avatar")).not.toBeNull();
    expect(postAvatar().querySelector("img")).toBeNull();
    unmount();
    renderPost(post({ picture: null }));
    expect(postAvatar().querySelector("svg.sn-default-avatar")).not.toBeNull();
    expect(postAvatar().querySelector("img")).toBeNull();
  });

  it("falls back to the silhouette when the image fails to load", () => {
    renderPost(post({ picture: { url: URL_A } }));
    fireEvent.error(postAvatar().querySelector("img") as HTMLImageElement);
    expect(postAvatar().querySelector("img")).toBeNull();
    expect(postAvatar().querySelector("svg.sn-default-avatar")).not.toBeNull();
  });

  it("draws each commenter's own picture, or the silhouette, in the comment circle", async () => {
    const comments: FeedComment[] = [
      {
        id: "c1",
        postId: "post-1",
        authorId: "user-3",
        author: { id: "user-3", publicName: "Bola", isFollowing: false, picture: { url: URL_B } },
        contentText: "Great",
        createdAt: new Date().toISOString(),
      },
      {
        id: "c2",
        postId: "post-1",
        authorId: "user-4",
        author: { id: "user-4", publicName: "Chi", isFollowing: false, picture: null },
        contentText: "Yes",
        createdAt: new Date().toISOString(),
      },
    ];
    vi.mocked(getComments).mockResolvedValueOnce({ items: comments, nextCursor: null });
    renderPost(post());
    fireEvent.click(screen.getByRole("button", { name: /comment/i }));
    const first = (await screen.findByText("Great")).closest(".comment") as HTMLElement;
    const second = screen.getByText("Yes").closest(".comment") as HTMLElement;
    const img = first.querySelector(".comment__avatar img") as HTMLImageElement;
    expect(img.getAttribute("src")).toBe(URL_B);
    expect(img.getAttribute("alt")).toBe("");
    expect(second.querySelector(".comment__avatar img")).toBeNull();
    expect(second.querySelector(".comment__avatar svg.sn-default-avatar")).not.toBeNull();
  });
});
