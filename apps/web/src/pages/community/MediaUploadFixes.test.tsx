// Decision Log #914: "Choose another file" opens the right picker, a file nobody has decided on after 20 seconds
// becomes "Under review" (and is still picked up when a moderator decides), and the duplicate refusals show in the
// tray with the same fix. The API module is mocked at its network edge; hook, tray and composer are the real ones.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import PostComposer from "./PostComposer";
import { UNDER_REVIEW_AFTER_MS, UNDER_REVIEW_POLL_INTERVAL_MS } from "./useMediaUploads";

vi.mock("../../api/feed", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/feed")>();
  return { ...actual, createPost: vi.fn() };
});
vi.mock("../../api/postMedia", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/postMedia")>();
  return { ...actual, createUpload: vi.fn(), putFile: vi.fn(), confirmUpload: vi.fn(), getUpload: vi.fn(), deleteUpload: vi.fn() };
});
import { createPost } from "../../api/feed";
import { PostMediaApiError, confirmUpload, createUpload, deleteUpload, getUpload, putFile, type PostMediaView } from "../../api/postMedia";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
beforeEach(() => {
  for (const fn of [createPost, createUpload, putFile, confirmUpload, getUpload, deleteUpload]) vi.mocked(fn).mockReset();
  vi.mocked(createUpload).mockResolvedValue({
    id: "m1",
    uploadUrl: "https://storage.test/put",
    uploadMethod: "PUT",
    uploadHeaders: {},
    expiresAt: "2026-12-12T10:15:00.000Z",
    maxBytes: 10 * 1024 * 1024,
  });
  vi.mocked(putFile).mockResolvedValue(undefined);
  vi.mocked(deleteUpload).mockResolvedValue(undefined);
  vi.mocked(createPost).mockResolvedValue({
    id: "p1",
    authorId: "u1",
    author: { id: "u1", publicName: "Ada" },
    contentText: "x",
    mediaUrls: [],
    media: [],
    clubPageId: null,
    banterRoomId: null,
    likeCount: 0,
    commentCount: 0,
    viewCount: 0,
    createdAt: "2026-12-12T10:00:00.000Z",
  });
});

function mediaView(over: Partial<PostMediaView> = {}): PostMediaView {
  return {
    id: "m1",
    kind: "image",
    uploadState: "ready",
    status: "pending",
    rejectionReason: null,
    url: null,
    contentType: "image/png",
    byteSize: 10,
    durationSeconds: null,
    postId: null,
    createdAt: "2026-12-12T10:00:00.000Z",
    ...over,
  };
}

function renderComposer() {
  render(
    <MemoryRouter>
      <PostComposer accessToken="tok" authorName="Ada Player" contest={null} onCreated={vi.fn()} />
    </MemoryRouter>,
  );
}
const pick = (testId: string, name: string, type: string) =>
  fireEvent.change(screen.getByTestId(testId), { target: { files: [new File(["12345"], name, { type })] } });
const write = (text = "What a goal") => fireEvent.change(screen.getByLabelText("What's happening?"), { target: { value: text } });
const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

describe("Choose another file opens the picker for the item's own kind", () => {
  it.each([
    ["video", "video-input", "picture-input", "clip.mp4", "video/mp4", "video_too_long"],
    ["picture", "picture-input", "video-input", "goal.png", "image/png", "file_too_large"],
  ])("a failed %s opens the %s, not the %s, and removes the failed item", async (_kind, wanted, other, name, type, code) => {
    vi.mocked(createUpload).mockRejectedValueOnce(new PostMediaApiError("Too big.", { status: 400, code }));
    renderComposer();
    const wantedClick = vi.spyOn(screen.getByTestId(wanted), "click");
    const otherClick = vi.spyOn(screen.getByTestId(other), "click");
    pick(wanted, name, type);
    const button = await screen.findByRole("button", { name: "Choose another file" });

    fireEvent.click(button);
    // Synchronously, in the same click: no await in between, or a browser would block the picker.
    expect(wantedClick).toHaveBeenCalledTimes(1);
    expect(otherClick).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Choose another file" })).toBeNull());
  });

  it("the tray's duplicate refusals show the server's wording with the same Choose another file fix", async () => {
    const cases = [
      ["duplicate_media_held", "That file is already under review", "This file is already under review. Choose a different one or wait for the decision."],
      ["duplicate_media_rejected", "That file wasn't approved before", "This file wasn't approved before. Choose a different one."],
    ];
    for (const [code, heading, message] of cases) {
      vi.mocked(createUpload).mockResolvedValueOnce({
        id: "m1",
        uploadUrl: "https://storage.test/put",
        uploadMethod: "PUT",
        uploadHeaders: {},
        expiresAt: "2026-12-12T10:15:00.000Z",
        maxBytes: 1,
      });
      vi.mocked(confirmUpload).mockRejectedValueOnce(new PostMediaApiError(message, { status: 409, code }));
      renderComposer();
      const click = vi.spyOn(screen.getByTestId("picture-input"), "click");
      pick("picture-input", "goal.png", "image/png");
      await screen.findByText(heading);
      expect(screen.getByText(message)).not.toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Choose another file" }));
      expect(click).toHaveBeenCalledTimes(1);
      cleanup();
    }
  });
});

describe("a file nobody has decided on becomes Under review", () => {
  const UNDER = "A moderator is checking this file. It won't appear on your post until it's approved.";

  async function reachUnderReview() {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.mocked(confirmUpload).mockResolvedValue(mediaView());
    vi.mocked(getUpload).mockResolvedValue(mediaView());
    renderComposer();
    write();
    pick("picture-input", "goal.png", "image/png");
    await screen.findByRole("progressbar", { name: /Checking/ });
    await advance(UNDER_REVIEW_AFTER_MS - 2000);
    expect(screen.queryByText("Under review")).toBeNull(); // still checking before 20 seconds
    await advance(3000);
    await screen.findByText("Under review");
  }

  it("switches after 20 seconds, says so, does not block Post, and leaves the file off the post", async () => {
    await reachUnderReview();
    expect(screen.getByText(UNDER)).not.toBeNull();
    expect(screen.queryByRole("progressbar")).toBeNull();
    const post = screen.getByRole("button", { name: "Post" }) as HTMLButtonElement;
    expect(post.disabled).toBe(false);
    fireEvent.click(post);
    await waitFor(() => expect(createPost).toHaveBeenCalledWith("tok", { contentText: "What a goal" }));
  });

  it("polls more slowly while under review (every 10 seconds, not every 3)", async () => {
    await reachUnderReview();
    vi.mocked(getUpload).mockClear();
    await advance(30_000);
    // About one ask per 10 seconds (three or four in 30 s), where "checking" would ask about ten times.
    const calls = vi.mocked(getUpload).mock.calls.length;
    expect(calls).toBeGreaterThanOrEqual(2);
    expect(calls).toBeLessThanOrEqual(4);
  });

  it("goes back to a normal state when a moderator approves it while the person is still here", async () => {
    await reachUnderReview();
    vi.mocked(getUpload).mockResolvedValue(mediaView({ status: "approved" }));
    await advance(UNDER_REVIEW_POLL_INTERVAL_MS + 1500);
    await waitFor(() => expect(screen.queryByText("Under review")).toBeNull());
    expect(screen.getByText("goal.png")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Post" }));
    await waitFor(() => expect(createPost).toHaveBeenCalledWith("tok", { contentText: "What a goal", mediaIds: ["m1"] }));
  });

  it("shows the normal not-approved state when a moderator rejects it", async () => {
    await reachUnderReview();
    vi.mocked(getUpload).mockResolvedValue(mediaView({ status: "rejected", rejectionReason: "Not allowed" }));
    await advance(UNDER_REVIEW_POLL_INTERVAL_MS + 1500);
    await screen.findByText("This picture wasn’t approved");
    expect(screen.queryByText("Under review")).toBeNull();
    expect((screen.getByRole("button", { name: "Post" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("Remove deletes the upload; Post without it only drops it from the draft", async () => {
    await reachUnderReview();
    fireEvent.click(screen.getByRole("button", { name: "Post without it" }));
    expect(screen.queryByText("Under review")).toBeNull();
    expect(deleteUpload).not.toHaveBeenCalled();
    expect((screen.getByRole("button", { name: "Post" }) as HTMLButtonElement).disabled).toBe(false);

    cleanup();
    await reachUnderReview();
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(deleteUpload).toHaveBeenCalledWith("tok", "m1"));
  });
});
