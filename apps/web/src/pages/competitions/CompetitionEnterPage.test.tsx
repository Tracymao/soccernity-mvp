import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import CompetitionEnterPage from "./CompetitionEnterPage";
import type { CompetitionDetail, CompetitionOwnPost } from "../../api/competitions";

vi.mock("../../api/competitions", async () => {
  const actual = await vi.importActual<typeof import("../../api/competitions")>("../../api/competitions");
  return { ...actual, getCompetition: vi.fn(), createCompetitionEntry: vi.fn(), listCompetitionOwnPosts: vi.fn() };
});

import {
  CompetitionApiError,
  createCompetitionEntry,
  getCompetition,
  listCompetitionOwnPosts,
} from "../../api/competitions";
import { seedSession, clearSession } from "../../test/session";
import { detail, ownEntry } from "./testData";

const TOKEN = `h.${btoa(JSON.stringify({ sub: "me", role: "player" }))}.s`;

const ownPost = (id: string, over: Partial<CompetitionOwnPost> = {}): CompetitionOwnPost => ({
  postId: id,
  contentText: `Take ${id}`,
  createdAt: "2026-11-30T10:00:00.000Z",
  mediaUrls: [],
  media: [],
  mediaKinds: [],
  mediaSensitive: false,
  mediaState: "ready",
  inCompetition: false,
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
  vi.mocked(listCompetitionOwnPosts).mockReset().mockResolvedValue({ items: [ownPost("p1")], nextCursor: null });
});
afterEach(cleanup);

describe("the post picker", () => {
  it("reads the caller's own posts from the own-posts endpoint, not the feed", async () => {
    show();
    expect(await radio(/Take p1/)).toBeTruthy();
    expect(listCompetitionOwnPosts).toHaveBeenCalledTimes(1);
    expect(listCompetitionOwnPosts).toHaveBeenCalledWith(TOKEN);
  });

  it("shows the API's check state: ready is enabled, checking and rejected are disabled", async () => {
    const video = (id: string, viewUrl?: string) => ({ id, kind: "video" as const, viewUrl });
    vi.mocked(listCompetitionOwnPosts).mockResolvedValue({
      items: [
        ownPost("p1"),
        ownPost("p2", {
          media: [video("u2", "https://x/signed.mp4")],
          mediaKinds: ["video"],
          mediaUrls: ["https://x/u2.mp4"],
          mediaState: "checking",
        }),
        ownPost("p3", {
          media: [video("u3", "https://x/signed3.mp4")],
          mediaKinds: ["video"],
          mediaUrls: ["https://x/u3.mp4"],
          mediaState: "rejected",
        }),
        ownPost("p5", { media: [video("u5")], mediaKinds: ["video"], mediaUrls: ["https://x/u5.mp4"] }),
      ],
      nextCursor: null,
    });
    show();

    expect((await radio(/Take p1/)).disabled).toBe(false);
    expect((await radio(/Take p2.*Checking/)).disabled).toBe(true);
    expect((await radio(/Take p3.*Not approved/)).disabled).toBe(true);
    expect((await radio(/Take p5/)).disabled).toBe(false);
    // The video thumbnail, with the public address for an approved file and the signed one otherwise.
    const sources = Array.from(document.querySelectorAll("video")).map((v) => v.getAttribute("src"));
    expect(sources).toContain("https://x/signed.mp4#t=0.1");
    expect(sources).toContain("https://x/u5.mp4#t=0.1");
    expect(button("Continue").disabled).toBe(true);
  });

  it("marks a post that is already in a competition, before confirming, and cannot choose it", async () => {
    vi.mocked(listCompetitionOwnPosts).mockResolvedValue({
      items: [ownPost("p1"), ownPost("p2", { inCompetition: true })],
      nextCursor: null,
    });
    show();
    const taken = await radio(/Take p2.*Already in a competition/);
    expect(taken.disabled).toBe(true);
    fireEvent.click(taken);
    expect(button("Continue").disabled).toBe(true);
    expect((await radio(/Take p1/)).disabled).toBe(false);
  });

  it("does not show a sensitive post's file in the list, and covers it at the confirm step", async () => {
    vi.mocked(listCompetitionOwnPosts).mockResolvedValue({
      items: [
        ownPost("p1", {
          media: [{ id: "u1", kind: "image" }],
          mediaKinds: ["image"],
          mediaUrls: ["https://x/u1.jpg"],
          mediaSensitive: true,
        }),
      ],
      nextCursor: null,
    });
    show();
    fireEvent.click(await radio(/Take p1/));
    expect(document.querySelector("img[src='https://x/u1.jpg']")).toBeNull();
    fireEvent.click(button("Continue"));
    // The feed's own SensitiveMedia is mounted: the picture is in the page but inert behind the cover.
    expect(document.querySelector(".sensitive")).toBeTruthy();
    expect(document.querySelector(".sensitive__media--blurred")).toBeTruthy();
    // No bare copy of the picture beside the cover.
    const pictures = Array.from(document.querySelectorAll("img[src='https://x/u1.jpg']"));
    expect(pictures).toHaveLength(1);
    expect(pictures[0].closest(".sensitive")).not.toBeNull();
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

  it("keeps the confirm step and says why when the entry is refused (the fallback)", async () => {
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

  it("does not preselect a post that is still being checked", async () => {
    vi.mocked(listCompetitionOwnPosts).mockResolvedValue({
      items: [ownPost("p1", { mediaState: "checking" })],
      nextCursor: null,
    });
    show({}, "/competitions/c1/enter?post=p1");
    expect((await radio(/Take p1/)).checked).toBe(false);
  });

  it("offers older posts with the cursor and stops when there are no more", async () => {
    vi.mocked(listCompetitionOwnPosts)
      .mockResolvedValueOnce({ items: [ownPost("p1")], nextCursor: "b" })
      .mockResolvedValueOnce({ items: [ownPost("p2")], nextCursor: null });
    show();
    expect(await radio(/Take p1/)).toBeTruthy();
    fireEvent.click(button("Show older posts"));
    expect(await radio(/Take p2/)).toBeTruthy();
    expect(listCompetitionOwnPosts).toHaveBeenLastCalledWith(TOKEN, "b");
    expect(screen.queryByRole("button", { name: "Show older posts" })).toBeNull();
  });

  it("shows an empty state and an error with Try again", async () => {
    vi.mocked(listCompetitionOwnPosts)
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValue({ items: [], nextCursor: null });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("You have no posts to enter yet.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Write a new post" })).toBeTruthy();
  });
});

describe("opening a post's file", () => {
  const picture = (id: string, over: Partial<CompetitionOwnPost> = {}) =>
    ownPost(id, {
      media: [{ id: `u-${id}`, kind: "image" }],
      mediaKinds: ["image"],
      mediaUrls: [`https://x/${id}.jpg`],
      ...over,
    });
  const viewer = () => screen.queryByRole("dialog", { name: "Media viewer" });

  it("opens the picture from the list without choosing the post", async () => {
    vi.mocked(listCompetitionOwnPosts).mockResolvedValue({ items: [picture("p1")], nextCursor: null });
    show();
    await radio(/Take p1/);
    fireEvent.click(button("Picture attached to this post"));
    expect(viewer()?.querySelector("img.media-viewer__img")?.getAttribute("src")).toBe("https://x/p1.jpg");
    expect((await radio(/Take p1/)).checked).toBe(false);
  });

  it("opens a ready video from the list, and gives a file still being checked no opener", async () => {
    vi.mocked(listCompetitionOwnPosts).mockResolvedValue({
      items: [
        ownPost("p1", { media: [{ id: "v1", kind: "video" }], mediaKinds: ["video"], mediaUrls: ["https://x/p1.mp4"] }),
        picture("p2", { mediaState: "checking" }),
      ],
      nextCursor: null,
    });
    window.scrollTo = vi.fn();
    window.HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve());
    window.HTMLMediaElement.prototype.pause = vi.fn();
    show();
    await radio(/Take p1/);
    expect(screen.queryByRole("button", { name: "Picture attached to this post" })).toBeNull();
    fireEvent.click(button("Open video"));
    expect(viewer()?.querySelector("video")?.getAttribute("src")).toBe("https://x/p1.mp4");
  });

  it("opens from the confirm step too", async () => {
    vi.mocked(listCompetitionOwnPosts).mockResolvedValue({ items: [picture("p1")], nextCursor: null });
    show();
    fireEvent.click(await radio(/Take p1/));
    fireEvent.click(button("Continue"));
    fireEvent.click(button("Picture attached to this post"));
    expect(viewer()).not.toBeNull();
  });

  it("opens a sensitive file only once it is revealed", async () => {
    vi.mocked(listCompetitionOwnPosts).mockResolvedValue({
      items: [picture("p1", { mediaSensitive: true })],
      nextCursor: null,
    });
    show();
    fireEvent.click(await radio(/Take p1/));
    fireEvent.click(button("Continue"));
    fireEvent.load(document.querySelector(".sensitive img") as HTMLImageElement);
    expect(screen.queryByRole("button", { name: "Picture attached to this post" })).toBeNull();
    fireEvent.click(button("Sensitive picture hidden. Tap to view."));
    fireEvent.click(button("Picture attached to this post"));
    expect(viewer()).not.toBeNull();
    expect(viewer()?.querySelector(".sensitive__cover")).toBeNull();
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
    expect(listCompetitionOwnPosts).not.toHaveBeenCalled();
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
