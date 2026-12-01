import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import CompetitionEnterPage from "./CompetitionEnterPage";
import type { CompetitionDetail } from "../../api/competitions";
import type { FeedPost } from "../../api/feed";

vi.mock("../../api/competitions", async () => {
  const actual = await vi.importActual<typeof import("../../api/competitions")>("../../api/competitions");
  return { ...actual, getCompetition: vi.fn(), createCompetitionEntry: vi.fn() };
});
vi.mock("../../api/feed", async () => {
  const actual = await vi.importActual<typeof import("../../api/feed")>("../../api/feed");
  return { ...actual, getFeed: vi.fn() };
});
vi.mock("../../api/postMedia", async () => {
  const actual = await vi.importActual<typeof import("../../api/postMedia")>("../../api/postMedia");
  return { ...actual, getUpload: vi.fn() };
});

import { CompetitionApiError, createCompetitionEntry, getCompetition } from "../../api/competitions";
import { getFeed } from "../../api/feed";
import { getUpload, type PostMediaView } from "../../api/postMedia";
import { seedSession, clearSession } from "../../test/session";
import { detail, ownEntry } from "./testData";

const TOKEN = `h.${btoa(JSON.stringify({ sub: "me", role: "player" }))}.s`;

const post = (id: string, over: Partial<FeedPost> = {}): FeedPost => ({
  id,
  authorId: "me",
  author: { id: "me", publicName: "Me", isFollowing: false },
  contentText: `Take ${id}`,
  mediaUrls: [],
  media: [],
  clubPageId: null,
  banterRoomId: null,
  likeCount: 0,
  commentCount: 0,
  viewCount: 0,
  createdAt: "2026-11-30T10:00:00.000Z",
  isLiked: false,
  isSaved: false,
  ...over,
});

const commentary = (over: Partial<CompetitionDetail> = {}) =>
  detail({ type: "commentary", mechanism: "community_vote", fixtures: [], ...over });

function show(over: Partial<CompetitionDetail> = {}, path = "/competitions/c1/enter") {
  vi.mocked(getCompetition).mockResolvedValue(commentary(over));
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/competitions/:id/enter" element={<CompetitionEnterPage />} />
        <Route path="/competitions/:id/predict" element={<p>predict page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

const radio = (name: RegExp) => screen.findByRole("radio", { name }) as Promise<HTMLInputElement>;
const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;

beforeEach(() => {
  clearSession();
  seedSession(TOKEN);
  vi.mocked(getCompetition).mockReset();
  vi.mocked(createCompetitionEntry).mockReset().mockResolvedValue({ entryId: "e9" });
  vi.mocked(getFeed).mockReset().mockResolvedValue({ items: [post("p1")], nextCursor: null });
  vi.mocked(getUpload).mockReset();
});
afterEach(cleanup);

describe("the post picker", () => {
  it("lists only the player's own posts, with checking, rejected and Contest ones disabled", async () => {
    const video = (id: string, viewUrl?: string) => ({ id, kind: "video" as const, viewUrl });
    vi.mocked(getFeed).mockResolvedValue({
      items: [
        post("p1"),
        post("p2", { media: [video("u2", "https://x/signed.mp4")], mediaUrls: ["https://x/u2.mp4"] }),
        post("p3", { media: [video("u3", "https://x/signed3.mp4")], mediaUrls: ["https://x/u3.mp4"] }),
        post("p4", { contest: { entryId: "ce", kind: "weekly", weekNumber: 1, pinned: false, label: "Contest post" } }),
        post("p5", { media: [video("u5")], mediaUrls: ["https://x/u5.mp4"] }),
        post("theirs", { authorId: "someone" }),
      ],
      nextCursor: null,
    });
    vi.mocked(getUpload).mockImplementation(
      async (_t, id) => ({ status: id === "u2" ? "pending" : "rejected" }) as PostMediaView,
    );
    show();

    expect((await radio(/Take p1/)).disabled).toBe(false);
    expect((await radio(/Take p2.*Checking/)).disabled).toBe(true);
    expect((await radio(/Take p3.*Not approved/)).disabled).toBe(true);
    expect((await radio(/Take p4.*Contest entry/)).disabled).toBe(true);
    expect((await radio(/Take p5/)).disabled).toBe(false);
    expect(screen.queryByText("Take theirs")).toBeNull();
    // The video thumbnail, with the public address for an approved file and the signed one otherwise.
    const sources = Array.from(document.querySelectorAll("video")).map((v) => v.getAttribute("src"));
    expect(sources).toContain("https://x/signed.mp4#t=0.1");
    expect(sources).toContain("https://x/u5.mp4#t=0.1");
    expect(button("Continue").disabled).toBe(true);
  });

  it("confirms with the entries left, then shows You're in with a link to the entry", async () => {
    show({ maxEntriesPerUser: 3, myEntries: [ownEntry({ entryId: "e1", postId: "old" })] });
    fireEvent.click(await radio(/Take p1/));
    fireEvent.click(button("Continue"));
    expect(screen.getByRole("heading", { name: "Enter this post" })).toBeTruthy();
    expect(screen.getByText("You have 2 entries left, including this one.")).toBeTruthy();
    expect(createCompetitionEntry).not.toHaveBeenCalled();
    fireEvent.click(button("Enter this post"));
    expect(await screen.findByRole("heading", { name: "You’re in" })).toBeTruthy();
    expect(createCompetitionEntry).toHaveBeenCalledWith(TOKEN, "c1", "p1");
    expect(screen.getByRole("link", { name: "View your entry" }).getAttribute("href")).toBe("/posts/p1");
  });

  it("keeps the confirm step and says why when the entry is refused", async () => {
    vi.mocked(createCompetitionEntry).mockRejectedValue(
      new CompetitionApiError("server text", { status: 409, code: "competition_post_already_entered" }),
    );
    show({ maxEntriesPerUser: 1 });
    fireEvent.click(await radio(/Take p1/));
    fireEvent.click(button("Continue"));
    expect(screen.getByText("This is your last entry for this competition.")).toBeTruthy();
    fireEvent.click(button("Enter this post"));
    expect((await screen.findByRole("alert")).textContent).toBe("That post is already in a competition.");
    fireEvent.click(button("Choose a different post"));
    expect(await radio(/Take p1/)).toBeTruthy();
  });

  it("offers a new post with a way back, and preselects the one that came back", async () => {
    show({}, "/competitions/c1/enter?post=p1");
    await waitFor(async () => expect((await radio(/Take p1/)).checked).toBe(true));
    expect(screen.getByRole("link", { name: "Write a new post" }).getAttribute("href")).toBe(
      "/community?forCompetition=c1",
    );
  });

  it("reads further feed pages until it finds an own post, and offers older ones", async () => {
    vi.mocked(getFeed)
      .mockResolvedValueOnce({ items: [post("t", { authorId: "x" })], nextCursor: "a" })
      .mockResolvedValueOnce({ items: [post("p1")], nextCursor: "b" })
      .mockResolvedValueOnce({ items: [post("p2")], nextCursor: null });
    show();
    expect(await radio(/Take p1/)).toBeTruthy();
    expect(getFeed).toHaveBeenCalledTimes(2);
    fireEvent.click(button("Show older posts"));
    expect(await radio(/Take p2/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Show older posts" })).toBeNull();
  });

  it("shows an empty state and an error with Retry", async () => {
    vi.mocked(getFeed).mockRejectedValueOnce(new Error("down")).mockResolvedValue({ items: [], nextCursor: null });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
    expect(await screen.findByText("You have no posts to enter yet.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Write a new post" })).toBeTruthy();
  });
});

describe("states", () => {
  it.each([
    [{ canEnter: false, cannotEnterReason: "closed" as const }, "Entries are closed."],
    [{ canEnter: false, cannotEnterReason: "not_open_yet" as const }, "This competition hasn’t opened yet."],
    [
      { canEnter: false, cannotEnterReason: "not_eligible" as const, notEligibleBecause: "profile_incomplete" as const },
      "Finish setting up your profile to enter.",
    ],
  ])("closed and not eligible (%#)", async (over, text) => {
    show(over);
    expect(await screen.findByText(text)).toBeTruthy();
    expect(getFeed).not.toHaveBeenCalled();
    expect(screen.getAllByRole("link", { name: /Back to the competition/ }).length).toBeGreaterThan(0);
  });

  it("shows You're in once every entry is used", async () => {
    show({ canEnter: false, cannotEnterReason: "limit_reached", myEntries: [ownEntry({ postId: "p7" })] });
    expect(await screen.findByRole("heading", { name: "You’re in" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "View your entry" }).getAttribute("href")).toBe("/posts/p7");
  });

  it("sends a Prediction competition to the predict screen", async () => {
    show({ type: "prediction", mechanism: "accuracy" });
    expect(await screen.findByText("predict page")).toBeTruthy();
  });
});
