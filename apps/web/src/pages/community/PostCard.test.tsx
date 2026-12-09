// PostCard.tsx had no dedicated test file before this -- its like/save/
// comment behavior is exercised indirectly via CommunityPage.test.tsx /
// ClubFanPage.test.tsx / BanterRoomPage.test.tsx. This file covers only
// the new report affordances this PR adds (a real backend gap: nothing
// in apps/web ever called POST /reports before it), following the same
// "test the thing this PR actually built" discipline rather than
// re-testing what's already covered elsewhere.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import PostCard from "./PostCard";
import type { FeedComment, FeedPost } from "../../api/feed";
import { getComments, recordViewHeartbeat } from "../../api/feed";
import { createReport } from "../../api/moderation";

type ObserverCallback = (entries: IntersectionObserverEntry[], observer: IntersectionObserver) => void;

vi.mock("../../api/feed", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/feed")>();
  return { ...actual, getComments: vi.fn(), recordViewHeartbeat: vi.fn() };
});
vi.mock("../../api/moderation", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/moderation")>();
  return { ...actual, createReport: vi.fn() };
});

afterEach(cleanup);
beforeEach(() => {
  vi.mocked(createReport).mockReset();
  vi.mocked(getComments).mockReset();
});

function post(overrides: Partial<FeedPost> = {}): FeedPost {
  return {
    id: "post-1",
    authorId: "user-2",
    author: { id: "user-2", publicName: "Emeka John", isFollowing: false },
    contentText: "First goal of the season",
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

function renderPost(p: FeedPost, currentUserId = "user-1") {
  return render(
    <MemoryRouter>
      <PostCard post={p} accessToken="tok" currentUserId={currentUserId} />
    </MemoryRouter>,
  );
}

describe("PostCard — report affordances", () => {
  it("shows a Report trigger for another user's post, offering both post and user targets", () => {
    renderPost(post());
    fireEvent.click(screen.getByRole("button", { name: "Report" }));
    expect(screen.getByRole("button", { name: "Report post" })).not.toBeNull();
    expect(screen.getByRole("button", { name: "Report user" })).not.toBeNull();
  });

  it("hides the Report trigger on the caller's own post", () => {
    renderPost(post({ authorId: "user-1" }), "user-1");
    expect(screen.queryByRole("button", { name: "Report" })).toBeNull();
  });

  it("submits a post report with the post's real id", async () => {
    vi.mocked(createReport).mockResolvedValueOnce({
      id: "r1",
      targetType: "post",
      targetId: "post-1",
      reason: "Spam",
      status: "open",
      createdAt: new Date().toISOString(),
    });

    renderPost(post());
    fireEvent.click(screen.getByRole("button", { name: "Report" }));
    fireEvent.click(screen.getByRole("button", { name: "Report post" }));
    expect(screen.getByRole("heading", { name: "Report this post" })).not.toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "Spam or scam" }));
    fireEvent.change(screen.getByLabelText("Details (optional)"), { target: { value: "Spam" } });
    fireEvent.click(screen.getByRole("button", { name: "Submit report" }));

    expect(await screen.findByText("Reported, thanks")).not.toBeNull();
    expect(screen.getByText("Our team will review it.")).not.toBeNull();
    expect(createReport).toHaveBeenCalledWith("tok", {
      targetType: "post",
      targetId: "post-1",
      reasonCategory: "spam_or_scam",
      reason: "Spam",
    });
  });

  it("submits a user report with the post author's real id", async () => {
    vi.mocked(createReport).mockResolvedValueOnce({
      id: "r2",
      targetType: "user",
      targetId: "user-2",
      reason: "Impersonation",
      status: "open",
      createdAt: new Date().toISOString(),
    });

    renderPost(post());
    fireEvent.click(screen.getByRole("button", { name: "Report" }));
    fireEvent.click(screen.getByRole("button", { name: "Report user" }));
    expect(screen.getByRole("heading", { name: "Report this user" })).not.toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "Impersonation or fake account" }));
    fireEvent.click(screen.getByRole("button", { name: "Submit report" }));

    expect(await screen.findByText("Reported, thanks")).not.toBeNull();
    // The description is optional: nothing is sent for it.
    expect(vi.mocked(createReport).mock.calls[0][1]).toEqual({
      targetType: "user",
      targetId: "user-2",
      reasonCategory: "impersonation_or_fake_account",
      reason: undefined,
    });
  });

  it("offers Report on another user's comment, but not on the caller's own comment", async () => {
    const comments: FeedComment[] = [
      { id: "c1", postId: "post-1", authorId: "user-2", author: { id: "user-2", publicName: "Emeka", isFollowing: false }, contentText: "Nice one", createdAt: new Date().toISOString() },
      { id: "c2", postId: "post-1", authorId: "user-1", author: { id: "user-1", publicName: "Me", isFollowing: false }, contentText: "Thanks", createdAt: new Date().toISOString() },
    ];
    vi.mocked(getComments).mockResolvedValueOnce({ items: comments, nextCursor: null });

    renderPost(post());
    fireEvent.click(screen.getByRole("button", { name: /comment/i }));

    const otherComment = (await screen.findByText("Nice one")).closest(".comment") as HTMLElement;
    const ownComment = screen.getByText("Thanks").closest(".comment") as HTMLElement;
    expect(within(otherComment).getByRole("button", { name: "Report" })).not.toBeNull();
    expect(within(ownComment).queryByRole("button", { name: "Report" })).toBeNull();

    vi.mocked(createReport).mockResolvedValueOnce({
      id: "r3",
      targetType: "comment",
      targetId: "c1",
      reason: "Off-topic",
      status: "open",
      createdAt: new Date().toISOString(),
    });
    fireEvent.click(within(otherComment).getByRole("button", { name: "Report" }));
    expect(screen.getByRole("heading", { name: "Report this comment" })).not.toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "Other" }));
    fireEvent.change(screen.getByLabelText("Details (required)"), { target: { value: "Off-topic" } });
    fireEvent.click(screen.getByRole("button", { name: "Submit report" }));

    expect(await screen.findByText("Reported, thanks")).not.toBeNull();
    expect(createReport).toHaveBeenCalledWith("tok", {
      targetType: "comment",
      targetId: "c1",
      reasonCategory: "other",
      reason: "Off-topic",
    });
  });
});

describe("PostCard — locked final entry (engagementLocked)", () => {
  const finalEntry = (over: Partial<FeedPost> = {}) =>
    post({
      authorId: "user-1",
      author: { id: "user-1", publicName: "Sarah Bello", isFollowing: false },
      mediaUrls: ["https://cdn.example.com/final.mp4"],
      media: [{ id: "media-1", kind: "video" }],
      contest: { entryId: "e1", kind: "final", weekNumber: 4, pinned: true, label: "Contest post" },
      ...over,
    });

  const renderLocked = (p: FeedPost) =>
    render(
      <MemoryRouter>
        <PostCard post={p} accessToken="tok" currentUserId="user-1" engagementLocked />
      </MemoryRouter>,
    );

  it("draws the controls disabled, hides every count and says why", () => {
    renderLocked(finalEntry({ likeCount: 8, commentCount: 31 }));
    expect(screen.getByTestId("engagement-locked").textContent).toMatch(/Engagement is locked until the reveal/);
    expect(screen.getByText("Contest post")).not.toBeNull();
    for (const name of [/Comments \(locked/, /Like \(locked/, /Save \(locked/]) {
      expect((screen.getByRole("button", { name }) as HTMLButtonElement).disabled).toBe(true);
    }
    expect(screen.queryByText(/\b8\b/)).toBeNull();
    expect(screen.queryByText(/\b31\b/)).toBeNull();
    expect(screen.queryByText(/likes?$/)).toBeNull();
  });

  it("does not open or fetch comments when locked, even if asked to", () => {
    render(
      <MemoryRouter>
        <PostCard post={finalEntry()} accessToken="tok" currentUserId="user-1" engagementLocked initialCommentsOpen />
      </MemoryRouter>,
    );
    expect(getComments).not.toHaveBeenCalled();
  });

  it("is an ordinary card when not locked (the default)", () => {
    renderPost(post({ likeCount: 3 }));
    expect(screen.queryByTestId("engagement-locked")).toBeNull();
    expect(screen.getByRole("button", { name: /3 likes/ })).not.toBeNull();
  });
});

describe("PostCard — standalone entry page options", () => {
  it("plays a video inline when asked, and still shows a player (not a bare link) otherwise", () => {
    const p = post({ mediaUrls: ["https://cdn.example.com/a.mp4"], media: [{ id: "media-1", kind: "video" }] });
    const { container, unmount } = render(
      <MemoryRouter>
        <PostCard post={p} accessToken="tok" currentUserId="user-1" playVideo />
      </MemoryRouter>,
    );
    expect(container.querySelector("video")).not.toBeNull();
    unmount();
    const plain = render(
      <MemoryRouter>
        <PostCard post={p} accessToken="tok" currentUserId="user-1" />
      </MemoryRouter>,
    );
    // A video is always a real player (never a bare link to a URL); only how eagerly it loads differs.
    expect(plain.container.querySelector("video")?.getAttribute("preload")).toBe("none");
    expect(screen.queryByRole("link", { name: "https://cdn.example.com/a.mp4" })).toBeNull();
  });

  it("opens the comment thread straight away with initialCommentsOpen", async () => {
    vi.mocked(getComments).mockResolvedValue({ items: [], nextCursor: null });
    render(
      <MemoryRouter>
        <PostCard post={post()} accessToken="tok" currentUserId="user-1" initialCommentsOpen />
      </MemoryRouter>,
    );
    await screen.findByLabelText("Write a comment");
    expect(getComments).toHaveBeenCalledWith("tok", "post-1");
  });
});

describe("PostCard — view heartbeats (B-093)", () => {
  class FakeObserver {
    static last: FakeObserver | null = null;
    callback: ObserverCallback;
    constructor(cb: ObserverCallback) {
      this.callback = cb;
      FakeObserver.last = this;
    }
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
    show(ratio: number) {
      this.callback(
        [{ intersectionRatio: ratio, isIntersecting: ratio > 0 } as IntersectionObserverEntry],
        this as unknown as IntersectionObserver,
      );
    }
  }

  beforeEach(() => {
    FakeObserver.last = null;
    vi.stubGlobal("IntersectionObserver", FakeObserver);
    vi.mocked(recordViewHeartbeat).mockReset();
    vi.mocked(recordViewHeartbeat).mockResolvedValue({ done: false });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reports another person's post that is on screen, and never says whether anything was awarded", () => {
    renderPost(post());
    act(() => FakeObserver.last?.show(1));
    expect(recordViewHeartbeat).toHaveBeenCalledWith("tok", "post-1", expect.objectContaining({ active: true }));
    expect(screen.queryByText(/point/i)).toBeNull();
  });

  it("does not report the viewer's own post", () => {
    renderPost(post({ authorId: "user-1", author: { id: "user-1", publicName: "Me", isFollowing: false } }), "user-1");
    expect(FakeObserver.last).toBeNull();
    expect(recordViewHeartbeat).not.toHaveBeenCalled();
  });

  it("reports the viewer's own post when it is a weekly contest entry (self-views count in the contest tally)", () => {
    const own = post({
      authorId: "user-1",
      author: { id: "user-1", publicName: "Me", isFollowing: false },
      contest: { entryId: "e1", kind: "weekly", weekNumber: 2, pinned: true, label: "Contest post" },
    });
    renderPost(own, "user-1");
    act(() => FakeObserver.last?.show(1));
    expect(recordViewHeartbeat).toHaveBeenCalledWith("tok", "post-1", expect.objectContaining({ active: true }));
  });

  it("reports the viewer's own REVEALED final entry", () => {
    const own = post({
      authorId: "user-1",
      author: { id: "user-1", publicName: "Me", isFollowing: false },
      contest: { entryId: "e4", kind: "final", weekNumber: 4, pinned: true, label: "Contest post" },
    });
    renderPost(own, "user-1");
    act(() => FakeObserver.last?.show(1));
    expect(recordViewHeartbeat).toHaveBeenCalled();
  });

  it("never reports the viewer's own HIDDEN final entry before the reveal (engagement is locked)", () => {
    const own = post({
      authorId: "user-1",
      author: { id: "user-1", publicName: "Me", isFollowing: false },
      contest: { entryId: "e4", kind: "final", weekNumber: 4, pinned: false, label: "Contest post" },
    });
    render(
      <MemoryRouter>
        <PostCard post={own} accessToken="tok" currentUserId="user-1" engagementLocked />
      </MemoryRouter>,
    );
    expect(FakeObserver.last).toBeNull();
    expect(recordViewHeartbeat).not.toHaveBeenCalled();
  });

  it("still does not report the viewer's own post when it is not a contest entry", () => {
    const own = post({ authorId: "user-1", author: { id: "user-1", publicName: "Me", isFollowing: false }, contest: null });
    renderPost(own, "user-1");
    expect(FakeObserver.last).toBeNull();
    expect(recordViewHeartbeat).not.toHaveBeenCalled();
  });

  it("does not report a locked final entry", () => {
    render(
      <MemoryRouter>
        <PostCard post={post()} accessToken="tok" currentUserId="user-9" engagementLocked />
      </MemoryRouter>,
    );
    expect(FakeObserver.last).toBeNull();
  });
});

describe("PostCard — comments load error: Try again (Decision Log #721)", () => {
  it("repeats the same request, keeps the error while it runs, and shows the comments when it succeeds", async () => {
    vi.mocked(getComments).mockRejectedValueOnce(new Error("boom"));
    let release: (v: { items: FeedComment[]; nextCursor: string | null }) => void = () => {};
    vi.mocked(getComments).mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
    renderPost(post());
    fireEvent.click(screen.getByRole("button", { name: /comment/ }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Couldn't load comments.");
    expect(getComments).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(getComments).toHaveBeenCalledTimes(2));
    expect(getComments).toHaveBeenLastCalledWith("tok", "post-1");
    expect(screen.getByRole("alert").textContent).toContain("Couldn't load comments.");
    expect((screen.getByRole("button", { name: "Try again" }) as HTMLButtonElement).disabled).toBe(true);

    await act(async () => {
      release({
        items: [
          {
            id: "c1",
            postId: "post-1",
            authorId: "user-3",
            author: { id: "user-3", publicName: "Ngozi", isFollowing: false },
            contentText: "Great goal",
            createdAt: new Date().toISOString(),
          },
        ],
        nextCursor: null,
      });
    });
    expect(await screen.findByText("Great goal")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(screen.queryByText("Couldn't load comments.")).toBeNull();
  });

  it("keeps the error and the button when the second try fails too", async () => {
    vi.mocked(getComments).mockRejectedValue(new Error("boom"));
    renderPost(post());
    fireEvent.click(screen.getByRole("button", { name: /comment/ }));
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(getComments).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect((screen.getByRole("button", { name: "Try again" }) as HTMLButtonElement).disabled).toBe(false),
    );
    expect(screen.getByRole("alert").textContent).toContain("Couldn't load comments.");
  });
});

describe("PostCard — comments section exit (Decision Log #721)", () => {
  function stubReducedMotion(reduce: boolean) {
    vi.stubGlobal(
      "matchMedia",
      (query: string) =>
        ({
          matches: reduce && query.includes("prefers-reduced-motion"),
          media: query,
          addEventListener() {},
          removeEventListener() {},
          addListener() {},
          removeListener() {},
        }) as unknown as MediaQueryList,
    );
  }
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.mocked(getComments).mockResolvedValue({ items: [], nextCursor: null });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  async function openThenGetButton() {
    renderPost(post());
    const button = screen.getByRole("button", { name: /comment/ });
    fireEvent.click(button);
    await screen.findByLabelText("Write a comment");
    return button;
  }

  it("stays mounted for 150ms with the exit class, then unmounts, and focus returns to the comments button", async () => {
    stubReducedMotion(false);
    const button = await openThenGetButton();
    fireEvent.click(button);
    const section = document.querySelector(".comments");
    expect(section).not.toBeNull();
    expect(section?.classList.contains("comments--exit")).toBe(true);
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(button);
    act(() => {
      vi.advanceTimersByTime(149);
    });
    expect(document.querySelector(".comments")).not.toBeNull();
    act(() => {
      vi.advanceTimersByTime(2);
    });
    expect(document.querySelector(".comments")).toBeNull();
  });

  it("closes at once with reduced motion", async () => {
    stubReducedMotion(true);
    const button = await openThenGetButton();
    fireEvent.click(button);
    expect(document.querySelector(".comments")).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("does not stack timers or stick when it is closed and reopened quickly", async () => {
    stubReducedMotion(false);
    const button = await openThenGetButton();
    const clearSpy = vi.spyOn(window, "clearTimeout");
    for (let i = 0; i < 3; i += 1) {
      fireEvent.click(button); // close
      fireEvent.click(button); // reopen inside the 150ms
    }
    // The section is open (not the exit state) and the earlier close timers were cleared, not left running.
    expect(document.querySelector(".comments")?.classList.contains("comments--exit")).toBe(false);
    expect(clearSpy).toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(document.querySelector(".comments")).not.toBeNull();
    expect(button.getAttribute("aria-expanded")).toBe("true");
    // One close after all that still unmounts after exactly one exit.
    fireEvent.click(button);
    act(() => {
      vi.advanceTimersByTime(151);
    });
    expect(document.querySelector(".comments")).toBeNull();
    clearSpy.mockRestore();
  });
});

describe("PostCard — Report popover placement (Decision Log #721)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function layout(headerTop: number, headerBottom: number, popoverHeight: number, viewport: number) {
    vi.stubGlobal("innerHeight", viewport);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
      () => ({ top: headerTop, bottom: headerBottom, left: 0, right: 0, width: 0, height: headerBottom - headerTop }) as DOMRect,
    );
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(popoverHeight);
  }

  it("opens downward when it fits below the post header", async () => {
    layout(100, 160, 120, 800);
    renderPost(post());
    fireEvent.click(screen.getByRole("button", { name: "Report" }));
    await screen.findByRole("menu");
    expect(document.querySelector(".post__report")?.classList.contains("post__report--flip")).toBe(false);
  });

  it("flips up when it would run past the bottom of the window and there is room above", async () => {
    layout(700, 760, 120, 800);
    renderPost(post());
    fireEvent.click(screen.getByRole("button", { name: "Report" }));
    await screen.findByRole("menu");
    await waitFor(() =>
      expect(document.querySelector(".post__report")?.classList.contains("post__report--flip")).toBe(true),
    );
  });

  it("stays downward when it fits in neither direction (it never leaves the window at the top)", async () => {
    layout(40, 100, 400, 300);
    renderPost(post());
    fireEvent.click(screen.getByRole("button", { name: "Report" }));
    await screen.findByRole("menu");
    expect(document.querySelector(".post__report")?.classList.contains("post__report--flip")).toBe(false);
  });
});
