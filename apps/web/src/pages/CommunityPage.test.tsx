// Following ProfilePage.test.tsx's pattern -- plain DOM assertions, mocks
// src/api/feed.ts and src/api/users.ts rather than hitting the network,
// session seeded directly into the in-memory session store.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import CommunityPage from "./CommunityPage";
import type { FeedPost } from "../api/feed";

// Decision Log #879: the left rail is the real TrendsForYou panel (its own test covers it). Stubbed here so its
// unmocked request cannot add an alert to the feed-error assertions.
vi.mock("./search/TrendsForYou", () => ({ default: () => <section data-testid="rail-trends"><h2>Trends for you</h2></section> }));

// Decision Log #886: the right rail is the Search page's Fixtures then Suggested panels (their own tests cover them).
vi.mock("./search/FixturesPanel", () => ({ default: () => <section data-testid="rail-fixtures"><h2>Fixtures</h2></section> }));
vi.mock("./search/SuggestedPeoplePanel", () => ({
  default: () => <section data-testid="rail-suggested"><h2>Suggested</h2></section>,
}));

vi.mock("../api/feed", async () => {
  const actual = await vi.importActual<typeof import("../api/feed")>("../api/feed");
  return {
    ...actual,
    getFeed: vi.fn(),
    createPost: vi.fn(),
    likePost: vi.fn(),
    unlikePost: vi.fn(),
    savePost: vi.fn(),
    unsavePost: vi.fn(),
    getComments: vi.fn(),
    addComment: vi.fn(),
  };
});

vi.mock("../api/users", async () => {
  const actual = await vi.importActual<typeof import("../api/users")>("../api/users");
  return {
    ...actual,
    getUser: vi.fn(),
    followUser: vi.fn(),
    unfollowUser: vi.fn(),
  };
});

vi.mock("../api/contest", async () => {
  const actual = await vi.importActual<typeof import("../api/contest")>("../api/contest");
  return {
    ...actual,
    getCurrentContest: vi.fn(),
    submitContestEntry: vi.fn(),
    getFinalWeekCarousel: vi.fn(),
    recordImpression: vi.fn(),
  };
});

vi.mock("../api/messaging", async () => {
  const actual = await vi.importActual<typeof import("../api/messaging")>("../api/messaging");
  return {
    ...actual,
    listConversations: vi.fn(),
    getMessages: vi.fn(),
    sendMessage: vi.fn(),
    markConversationRead: vi.fn(),
  };
});

import { getFeed, createPost, likePost } from "../api/feed";
import { listConversations } from "../api/messaging";
import { getUser } from "../api/users";
import {
  getCurrentContest,
  getFinalWeekCarousel,
  submitContestEntry,
  type CurrentContestResponse,
} from "../api/contest";
import { noContest, openContest as baseOpenContest } from "./contest/contestFixtures";
import { seedSession, clearSession } from "../test/session";
import { publishOwnAccountLimits } from "../lib/ownAccountLimits";

const openContest = (overrides: Partial<CurrentContestResponse> = {}) => baseOpenContest(overrides);

function base64UrlEncode(value: object): string {
  return btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fakeAccessToken(sub = "user-1"): string {
  return `${base64UrlEncode({ alg: "none" })}.${base64UrlEncode({ sub, role: "fan" })}.sig`;
}

function post(overrides: Partial<FeedPost> = {}): FeedPost {
  return {
    id: "post-1",
    authorId: "user-2",
    author: { id: "user-2", publicName: "Emeka John", isFollowing: false },
    contentText: "First goal of the season, what a feeling",
    mediaUrls: [],
    media: [],
    clubPageId: null,
    banterRoomId: null,
    likeCount: 3,
    commentCount: 1,
    viewCount: 0,
    createdAt: new Date().toISOString(),
    isLiked: false,
    isSaved: false,
    ...overrides,
  };
}

afterEach(cleanup);
beforeEach(() => {
  clearSession();
  vi.mocked(getFeed).mockReset();
  vi.mocked(createPost).mockReset();
  vi.mocked(likePost).mockReset();
  vi.mocked(getUser).mockReset();
  vi.mocked(getCurrentContest).mockReset();
  vi.mocked(getCurrentContest).mockResolvedValue(noContest());
  vi.mocked(submitContestEntry).mockReset();
  vi.mocked(getFinalWeekCarousel).mockReset();
  vi.mocked(getFinalWeekCarousel).mockResolvedValue({ live: false, items: [] });
  vi.mocked(listConversations).mockReset();
  vi.mocked(listConversations).mockResolvedValue({ items: [], nextCursor: null });
});

function renderPage(path = "/community") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <CommunityPage />
    </MemoryRouter>,
  );
}

describe("CommunityPage", () => {
  it("tells a person waiting for a guardian before they write: no post box, a link to their consent status", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getFeed).mockResolvedValue({ items: [], nextCursor: null });
    publishOwnAccountLimits({ isMinor: true, dateOfBirth: "2012-01-01", nextStep: "restricted_pending" });
    try {
      const { container } = renderPage();
      expect((await screen.findByRole("link", { name: "Check your consent status" })).getAttribute("href")).toBe("/guardian-consent");
      expect((await screen.findByText(/your feed is quiet/i)).textContent).toBe(
        "Your feed is quiet. Following and posting switch on once your guardian approves.",
      );
      expect(container.querySelector(".composer")).toBeNull();
    } finally {
      publishOwnAccountLimits(null);
    }
  });

  it("shows a log-in prompt and never calls GET /posts/feed when there is no session", () => {
    renderPage();
    expect(screen.getByText(/log in to see your community feed/i)).not.toBeNull();
    expect(getFeed).not.toHaveBeenCalled();
  });

  it("offers no way to post or message with no stored token: no composer, no Messages window, only the log-in prompt", async () => {
    renderPage();
    expect(await screen.findByText(/log in to see your community feed/i)).not.toBeNull();
    expect(screen.getByRole("link", { name: "Log in" }).getAttribute("href")).toBe("/login");
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button", { name: "Post" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Messages/ })).toBeNull();
    expect(listConversations).not.toHaveBeenCalled();
  });

  it("draws the composer and the Messages window for a signed-in visitor (so the test above means something)", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getFeed).mockResolvedValue({ items: [], nextCursor: null });
    vi.mocked(getUser).mockResolvedValue({ publicName: "Ada Player" } as never);
    renderPage();
    expect(await screen.findByRole("textbox")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Post" })).not.toBeNull();
    expect(screen.getByRole("button", { name: /^Messages/ })).not.toBeNull();
  });

  it("loads and renders the feed via GET /posts/feed", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getFeed).mockResolvedValueOnce({ items: [post()], nextCursor: null });
    vi.mocked(getUser).mockResolvedValueOnce({ publicName: "Ada Player" } as never);

    renderPage();

    expect(await screen.findByText(/first goal of the season/i)).not.toBeNull();
    expect(getFeed).toHaveBeenCalledWith(expect.any(String));
  });

  it("shows the Final week carousel above the feed during a live final week, and nothing otherwise", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getFeed).mockResolvedValue({ items: [post()], nextCursor: null });
    vi.mocked(getUser).mockResolvedValue({ publicName: "Ada Player" } as never);
    vi.mocked(getFinalWeekCarousel).mockResolvedValue({
      live: true,
      items: [
        {
          entryId: "e1",
          postId: "p1",
          finalist: { userId: "u9", publicName: "Sarah Bello" },
          post: { id: "p1", contentText: "Drill", mediaUrls: [], createdAt: "2026-09-24T10:00:00.000Z" },
        },
      ],
    });

    renderPage();

    const carousel = await screen.findByTestId("final-week-carousel");
    expect(carousel.textContent).toContain("Sarah Bello");
    const feedPost = await screen.findByText(/first goal of the season/i);
    // The module sits above the first post.
    expect(carousel.compareDocumentPosition(feedPost) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("renders no carousel when the final week is not live", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getFeed).mockResolvedValue({ items: [post()], nextCursor: null });
    vi.mocked(getUser).mockResolvedValue({ publicName: "Ada Player" } as never);
    renderPage();
    await screen.findByText(/first goal of the season/i);
    expect(getFinalWeekCarousel).toHaveBeenCalled();
    expect(screen.queryByTestId("final-week-carousel")).toBeNull();
  });

  it("publishes a post via POST /posts and prepends it to the feed", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getFeed).mockResolvedValueOnce({ items: [], nextCursor: null });
    vi.mocked(getUser).mockResolvedValueOnce({ publicName: "Ada Player" } as never);
    vi.mocked(createPost).mockResolvedValueOnce(
      post({
        id: "new-post",
        authorId: "user-1",
        author: { id: "user-1", publicName: "Ada Player", isFollowing: false },
        contentText: "Just posted this",
      }),
    );

    renderPage();
    await screen.findByText(/your feed is quiet/i);

    fireEvent.change(screen.getByLabelText("What's happening?"), { target: { value: "Just posted this" } });
    fireEvent.click(screen.getByRole("button", { name: "Post" }));

    await waitFor(() => expect(createPost).toHaveBeenCalledWith(expect.any(String), { contentText: "Just posted this" }));
    expect(await screen.findByText("Just posted this")).not.toBeNull();
  });

  it("likes a post via POST /posts/:id/like and reflects the server's fresh count", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getFeed).mockResolvedValueOnce({ items: [post({ likeCount: 3 })], nextCursor: null });
    vi.mocked(getUser).mockResolvedValueOnce({ publicName: "Ada Player" } as never);
    vi.mocked(likePost).mockResolvedValueOnce({ postId: "post-1", liked: true, likeCount: 4 });

    renderPage();
    const likeBtn = await screen.findByRole("button", { name: /3 likes/i });
    fireEvent.click(likeBtn);

    await waitFor(() => expect(likePost).toHaveBeenCalledWith(expect.any(String), "post-1"));
    expect(await screen.findByRole("button", { name: /4 likes/i })).not.toBeNull();
  });

  it("does not render a Follow button on the caller's own post", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getFeed).mockResolvedValueOnce({
      items: [post({ authorId: "user-1", author: { id: "user-1", publicName: "Ada Player", isFollowing: false } })],
      nextCursor: null,
    });
    vi.mocked(getUser).mockResolvedValueOnce({ publicName: "Ada Player" } as never);

    renderPage();
    await screen.findByText(/first goal of the season/i);
    expect(screen.queryByRole("button", { name: "Follow" })).toBeNull();
  });

  it("shows no Contest tab in the composer when no contest is accepting entries", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getFeed).mockResolvedValueOnce({ items: [], nextCursor: null });
    vi.mocked(getUser).mockResolvedValueOnce({ publicName: "Ada Player" } as never);
    vi.mocked(getCurrentContest).mockResolvedValue(noContest());

    renderPage();
    await screen.findByText(/your feed is quiet/i);

    expect(screen.queryByRole("tab", { name: /contest/i })).toBeNull();
  });

  it("submits a contest entry: POST /posts then POST /contest/entries with the new post's id", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getFeed).mockResolvedValueOnce({ items: [], nextCursor: null });
    vi.mocked(getUser).mockResolvedValueOnce({ publicName: "Ada Player" } as never);
    vi.mocked(getCurrentContest).mockResolvedValue(openContest());
    vi.mocked(createPost).mockResolvedValueOnce(
      post({ id: "entry-post", authorId: "user-1", contentText: "my skill clip caption" }) as never,
    );
    vi.mocked(submitContestEntry).mockResolvedValueOnce({
      id: "ce-1",
      cycleId: "cycle-1",
      roundId: "round-2",
      weekNumber: 2,
      postId: "entry-post",
      submittedAt: new Date().toISOString(),
    });

    renderPage("/community?compose=contest");
    await screen.findByText(/your feed is quiet/i);

    // Deep-linked into contest mode (GET /contest/current resolves after the feed).
    const caption = await screen.findByLabelText(/caption for your contest entry/i);
    expect(screen.getByRole("tab", { name: /contest/i }).getAttribute("aria-selected")).toBe("true");

    fireEvent.change(caption, { target: { value: "my skill clip caption" } });
    fireEvent.click(screen.getByRole("button", { name: /submit entry/i }));

    await waitFor(() =>
      expect(createPost).toHaveBeenCalledWith(expect.any(String), { contentText: "my skill clip caption" }),
    );
    await waitFor(() => expect(submitContestEntry).toHaveBeenCalledWith(expect.any(String), "entry-post"));
    // The entry post is also prepended to the normal feed.
    expect(await screen.findByText("my skill clip caption")).not.toBeNull();
    expect(await screen.findByText(/your entry is in for this week/i)).not.toBeNull();
  });

  it("shows an 'already entered' state in contest mode when callerEntry is set", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getFeed).mockResolvedValueOnce({ items: [], nextCursor: null });
    vi.mocked(getUser).mockResolvedValueOnce({ publicName: "Ada Player" } as never);
    vi.mocked(getCurrentContest).mockResolvedValue(
      openContest({ callerEntry: { roundId: "round-2", weekNumber: 2, postId: "p9" } }),
    );

    renderPage("/community?compose=contest");
    await screen.findByText(/your feed is quiet/i);

    fireEvent.click(await screen.findByRole("tab", { name: /contest/i }));
    expect(await screen.findByText(/entered this week.s contest \(week 2\)/i)).not.toBeNull();
    expect(screen.queryByRole("button", { name: /submit entry/i })).toBeNull();
  });

  it("renders like / save / follow in their already-acted state on initial load from the API's per-caller fields (Decision Log #153)", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getFeed).mockResolvedValueOnce({
      items: [
        post({
          likeCount: 7,
          isLiked: true,
          isSaved: true,
          author: { id: "user-2", publicName: "Emeka John", isFollowing: true },
        }),
      ],
      nextCursor: null,
    });
    vi.mocked(getUser).mockResolvedValueOnce({ publicName: "Ada Player" } as never);

    renderPage();

    // No clicks -- this is the initial render straight from GET /posts/feed.
    const likeBtn = await screen.findByRole("button", { name: /7 likes/i });
    expect(likeBtn.getAttribute("aria-pressed")).toBe("true");

    const saveBtn = screen.getByRole("button", { name: /saved/i });
    expect(saveBtn.getAttribute("aria-pressed")).toBe("true");

    expect(screen.getByRole("button", { name: "Following" })).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Follow" })).toBeNull();
    expect(likePost).not.toHaveBeenCalled();
  });

  // Decision Log #886 (reverses #378): left Trends, right Fixtures then Suggested, Messages floating and collapsed.
  it("puts Trends in the left rail and Fixtures then Suggested in the right rail, 12px apart in a column", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getFeed).mockResolvedValue({ items: [post()], nextCursor: null });
    vi.mocked(getUser).mockResolvedValue({ publicName: "Ada Player" } as never);

    const { container } = renderPage();
    await screen.findByText(/first goal of the season/i);

    const left = container.querySelector(".community__left") as HTMLElement;
    const right = container.querySelector(".community__right") as HTMLElement;
    expect(left.querySelector('[data-testid="rail-trends"]')).not.toBeNull();
    const order = Array.from(right.children).map((el) => el.getAttribute("data-testid"));
    expect(order).toEqual(["rail-fixtures", "rail-suggested"]);
    // Messages is not a grid column: nothing of it inside either rail.
    expect(right.querySelector(".msg-panel, .msg-bar")).toBeNull();
    expect(left.querySelector(".msg-panel, .msg-bar")).toBeNull();
  });

  // B-066 (Figma frame 1306:354): the Messages window, floating and collapsed by default (#886).
  it("shows the Messages bar collapsed at desktop width, still wired to GET /conversations, and opens the window from it", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getFeed).mockResolvedValue({ items: [post()], nextCursor: null });
    vi.mocked(getUser).mockResolvedValue({ publicName: "Ada Player" } as never);
    vi.mocked(listConversations).mockResolvedValue({
      items: [
        {
          id: "c1",
          otherParticipant: { id: "u2", publicName: "Kingsley Chukwudi" },
          lastMessageAt: new Date().toISOString(),
          createdAt: new Date().toISOString(),
          lastMessage: { contentText: "Morning", senderId: "u2", sentAt: new Date().toISOString() },
          unreadCount: 1,
        },
      ],
      nextCursor: null,
    });

    renderPage();

    const bar = await screen.findByRole("button", { name: "Messages, unread messages" });
    expect(bar.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("complementary", { name: "Messages" })).toBeNull();
    await waitFor(() => expect(listConversations).toHaveBeenCalledWith(expect.any(String)));

    fireEvent.click(bar);
    expect(await screen.findByText("Kingsley Chukwudi")).not.toBeNull();
    expect(screen.getByRole("complementary", { name: "Messages" })).not.toBeNull();
    // The old sample right-rail cards are gone.
    expect(screen.queryByText("Who to follow")).toBeNull();
  });

  it("shows no message sidebar and fetches no conversations at phone width", async () => {
    const original = window.innerWidth;
    Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 500 });
    try {
      seedSession(fakeAccessToken("user-1"));
      vi.mocked(getFeed).mockResolvedValue({ items: [post()], nextCursor: null });
      vi.mocked(getUser).mockResolvedValue({ publicName: "Ada Player" } as never);

      renderPage();

      expect(await screen.findByText(/first goal of the season/i)).not.toBeNull();
      expect(screen.queryByRole("complementary", { name: "Messages" })).toBeNull();
      expect(screen.queryByRole("button", { name: /^Messages/ })).toBeNull();
      expect(listConversations).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: original });
    }
  });

  it("does not load conversations when there is no session", () => {
    renderPage();
    expect(listConversations).not.toHaveBeenCalled();
  });
});

// R119b: "Write a new post" from a competition's enter screen.
// Entrance motion (Decision Log #703). jsdom runs no animation, so these read the classes that drive it.
describe("CommunityPage, entrance motion", () => {
  const manyPosts = (n: number, prefix = "p") =>
    Array.from({ length: n }, (_, i) => post({ id: `${prefix}-${i}`, contentText: `Post number ${prefix}-${i}` }));
  const card = (text: string) => screen.getByText(text).closest("article") as HTMLElement;

  beforeEach(() => {
    window.sessionStorage.clear();
  });

  it("animates the first 6 posts on the first load only, staggered by position", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getFeed).mockResolvedValueOnce({ items: manyPosts(8), nextCursor: null });
    vi.mocked(getUser).mockResolvedValueOnce({ publicName: "Ada Player" } as never);

    renderPage();
    await screen.findByText("Post number p-0");

    for (let i = 0; i < 6; i++) {
      expect(card(`Post number p-${i}`).className).toContain("post--enter-first");
      expect(card(`Post number p-${i}`).style.getPropertyValue("--enter-index")).toBe(String(i));
    }
    expect(card("Post number p-6").className).not.toContain("post--enter");
    expect(card("Post number p-7").className).not.toContain("post--enter");
  });

  it("does not replay on a second visit to the feed in the same tab", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getFeed).mockResolvedValue({ items: manyPosts(2), nextCursor: null });
    vi.mocked(getUser).mockResolvedValue({ publicName: "Ada Player" } as never);

    renderPage();
    await screen.findByText("Post number p-0");
    expect(card("Post number p-0").className).toContain("post--enter-first");
    cleanup();

    renderPage();
    await screen.findByText("Post number p-0");
    expect(card("Post number p-0").className).not.toContain("post--enter");
  });

  it("does not animate the posts that Load more adds", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getFeed)
      .mockResolvedValueOnce({ items: manyPosts(2), nextCursor: "c2" })
      .mockResolvedValueOnce({ items: manyPosts(2, "more"), nextCursor: null });
    vi.mocked(getUser).mockResolvedValueOnce({ publicName: "Ada Player" } as never);

    renderPage();
    await screen.findByText("Post number p-0");
    fireEvent.click(screen.getByRole("button", { name: "Load more posts" }));

    expect(await screen.findByText("Post number more-0")).not.toBeNull();
    expect(card("Post number more-0").className).not.toContain("post--enter");
    expect(card("Post number more-1").className).not.toContain("post--enter");
  });

  it("enters a post you publish at the top, and only that post", async () => {
    seedSession(fakeAccessToken("user-1"));
    window.sessionStorage.setItem("sn-community-feed-intro", "1");
    vi.mocked(getFeed).mockResolvedValueOnce({ items: manyPosts(1), nextCursor: null });
    vi.mocked(getUser).mockResolvedValueOnce({ publicName: "Ada Player" } as never);
    vi.mocked(createPost).mockResolvedValueOnce(
      post({ id: "new-post", authorId: "user-1", author: { id: "user-1", publicName: "Ada Player", isFollowing: false }, contentText: "Just posted this" }),
    );

    renderPage();
    await screen.findByText("Post number p-0");
    fireEvent.change(screen.getByLabelText("What's happening?"), { target: { value: "Just posted this" } });
    fireEvent.click(screen.getByRole("button", { name: "Post" }));

    expect(await screen.findByText("Just posted this")).not.toBeNull();
    expect(card("Just posted this").className).toContain("post--enter-own");
    expect(card("Post number p-0").className).not.toContain("post--enter");
  });

  it("pops the like icon after your own like, and not on load", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getFeed).mockResolvedValueOnce({ items: [post({ likeCount: 3 })], nextCursor: null });
    vi.mocked(getUser).mockResolvedValueOnce({ publicName: "Ada Player" } as never);
    vi.mocked(likePost).mockResolvedValueOnce({ postId: "post-1", liked: true, likeCount: 4 });

    renderPage();
    const likeBtn = await screen.findByRole("button", { name: /3 likes/i });
    expect(likeBtn.querySelector(".post__action-icon--pop")).toBeNull();
    fireEvent.click(likeBtn);

    const liked = await screen.findByRole("button", { name: /4 likes/i });
    await waitFor(() => expect(liked.querySelector(".post__action-icon--pop")).not.toBeNull());
  });
});

describe("CommunityPage, writing a post for a competition", () => {
  const where = () => screen.queryByTestId("where")?.textContent;
  function Where() {
    const location = useLocation();
    return <p data-testid="where">{location.pathname + location.search}</p>;
  }
  const show = () =>
    render(
      <MemoryRouter initialEntries={["/community?forCompetition=c1"]}>
        <Routes>
          <Route path="/community" element={<CommunityPage />} />
          <Route path="/competitions/:id/enter" element={<Where />} />
        </Routes>
      </MemoryRouter>,
    );

  beforeEach(() => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getFeed).mockResolvedValue({ items: [], nextCursor: null });
    vi.mocked(getUser).mockResolvedValue({ publicName: "Ada Player" } as never);
    vi.mocked(getCurrentContest).mockResolvedValue(baseOpenContest());
  });

  it("shows a banner with a way back and no Contest tab", async () => {
    show();
    expect(screen.getByText(/Writing a post for a competition/)).not.toBeNull();
    expect(screen.getByRole("link", { name: "Back without posting" }).getAttribute("href")).toBe("/competitions/c1/enter");
    await screen.findByText(/your feed is quiet/i);
    await waitFor(() => expect(getCurrentContest).toHaveBeenCalled());
    expect(screen.queryByRole("tab")).toBeNull();
  });

  it("goes back to the enter screen with the new post", async () => {
    vi.mocked(createPost).mockResolvedValueOnce(post({ id: "new-post", authorId: "user-1" }));
    show();
    await screen.findByText(/your feed is quiet/i);
    fireEvent.change(screen.getByLabelText("What's happening?"), { target: { value: "My take" } });
    fireEvent.click(screen.getByRole("button", { name: "Post" }));
    await waitFor(() => expect(where()).toBe("/competitions/c1/enter?post=new-post"));
  });
});

describe("feed load error: Try again (Decision Log #721)", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  it("repeats GET /posts/feed, keeps the error while it runs, and shows the feed when it succeeds", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getFeed).mockRejectedValueOnce(new Error("boom"));
    vi.mocked(getUser).mockResolvedValue({ publicName: "Ada Player" } as never);
    let release: (v: { items: FeedPost[]; nextCursor: string | null }) => void = () => {};
    vi.mocked(getFeed).mockReturnValueOnce(new Promise((resolve) => (release = resolve)));

    renderPage();
    const error = await screen.findByRole("alert");
    expect(error.textContent).toContain("Couldn’t load your feed");
    expect(vi.mocked(getFeed)).toHaveBeenCalledTimes(1);

    const button = screen.getByRole("button", { name: "Try again" }) as HTMLButtonElement;
    fireEvent.click(button);
    // The request is made again; the error text is still there and the button is disabled while it runs.
    await waitFor(() => expect(vi.mocked(getFeed)).toHaveBeenCalledTimes(2));
    expect(screen.getByRole("alert").textContent).toContain("Couldn’t load your feed");
    expect((screen.getByRole("button", { name: "Try again" }) as HTMLButtonElement).disabled).toBe(true);

    release({ items: [post({ contentText: "Back again" })], nextCursor: null });
    expect(await screen.findByText("Back again")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(screen.queryByText(/Couldn’t load your feed/)).toBeNull();
  });

  it("keeps the error and the button when the second try fails too", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getFeed).mockRejectedValue(new Error("boom"));
    vi.mocked(getUser).mockResolvedValue({ publicName: "Ada Player" } as never);

    renderPage();
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(vi.mocked(getFeed)).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect((screen.getByRole("button", { name: "Try again" }) as HTMLButtonElement).disabled).toBe(false),
    );
    expect(screen.getByRole("alert").textContent).toContain("Couldn’t load your feed");
  });
});

describe("CommunityPage: the left rail (Decision Log #879)", () => {
  afterEach(() => cleanup());
  it("uses the real Trends panel, not sample content", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getFeed).mockResolvedValue({ items: [], nextCursor: null });
    vi.mocked(getUser).mockResolvedValue({ publicName: "Ada Player" } as never);
    renderPage();
    expect(await screen.findByTestId("rail-trends")).not.toBeNull();
    expect(screen.queryByText(/Sample, not yet personalised/)).toBeNull();
    expect(screen.queryByText("#ChelseaVsArsenal")).toBeNull();
  });
});
