// Founder decision 2026-12-30: approving a profile picture or a post file asks for confirmation before anything is
// sent. Both Approve buttons of the review page are covered.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { AdminApiError } from "../../api/adminClient";

vi.mock("../../api/mediaReview", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/mediaReview")>();
  return { ...actual, getMediaReviewItem: vi.fn(), approveMedia: vi.fn(), rejectMedia: vi.fn() };
});

import { approveMedia, getMediaReviewItem, rejectMedia, type MediaReviewItem } from "../../api/mediaReview";
import { mediaApproveText, mediaApproveTitle } from "./MediaApproveConfirmDialog";
import MediaReviewItemPage from "./MediaReviewItemPage";

function file(overrides: Partial<MediaReviewItem> = {}): MediaReviewItem {
  return {
    id: "media-1",
    type: "post_media",
    kind: "image",
    contentType: "image/jpeg",
    sizeBytes: 1234,
    durationSeconds: null,
    status: "pending",
    awaitingDecision: true,
    sources: ["auto_check"],
    reportCount: 0,
    hiddenPendingReview: false,
    checkLabels: [],
    uploader: { id: "u1", publicName: "ada_player" },
    postId: "post-12345678",
    uploadedAt: "2026-10-28T09:00:00.000Z",
    ageSeconds: 3600,
    enteredQueueAt: "2026-10-28T09:01:00.000Z",
    decidedAt: null,
    decisionSource: null,
    rejectionReason: null,
    viewUrl: "https://storage.test/signed/media-1?sig=1",
    viewUrlExpiresAt: "2026-10-28T09:06:00.000Z",
    ...overrides,
  };
}

async function renderItem(item: MediaReviewItem) {
  vi.mocked(getMediaReviewItem).mockResolvedValue(item);
  render(
    <MemoryRouter initialEntries={[{ pathname: `/moderation/media/${encodeURIComponent(item.id)}`, state: { item } }]}>
      <Routes>
        <Route path="/moderation/media/:id" element={<MediaReviewItemPage />} />
        <Route path="/moderation/media" element={<p>queue</p>} />
      </Routes>
    </MemoryRouter>,
  );
  await waitFor(() => expect(getMediaReviewItem).toHaveBeenCalled());
}

const pageApprove = () => screen.getByRole("button", { name: "Approve" }) as HTMLButtonElement;
const confirmApprove = () => within(screen.getByRole("dialog")).getByRole("button", { name: "Approve" });

const CASES: { name: string; item: MediaReviewItem; title: string }[] = [
  {
    name: "a profile picture",
    item: file({ id: "avatar:u1:a.jpg", type: "profile_avatar", postId: null }),
    title: "Approve this picture?",
  },
  { name: "a post picture", item: file(), title: "Approve this picture?" },
  { name: "a post video", item: file({ kind: "video", contentType: "video/mp4" }), title: "Approve this video?" },
];

beforeEach(() => {
  vi.mocked(getMediaReviewItem).mockReset();
  vi.mocked(approveMedia).mockReset();
  vi.mocked(approveMedia).mockResolvedValue({ id: "media-1", outcome: "approved" });
  vi.mocked(rejectMedia).mockReset();
});
afterEach(cleanup);

describe.each(CASES)("$name", ({ item, title }) => {
  it("opens a dialog with the title and text, and sends nothing", async () => {
    await renderItem(item);
    fireEvent.click(pageApprove());

    const dialog = screen.getByRole("dialog", { name: title });
    expect(dialog.querySelector(".mod-dialog__text")?.textContent).toBe(mediaApproveText(item));
    expect(within(dialog).getAllByRole("button").map((b) => b.textContent)).toEqual(["Cancel", "Approve"]);
    expect(dialog.textContent).not.toContain("ada_player");
    expect(dialog.querySelector("img, video")).toBeNull();
    expect(approveMedia).not.toHaveBeenCalled();
  });

  it.each(["Cancel", "Escape"])("%s sends nothing and returns focus to Approve", async (way) => {
    await renderItem(item);
    const opener = pageApprove();
    fireEvent.click(opener);
    if (way === "Cancel") fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    else fireEvent.keyDown(document, { key: "Escape" });

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(approveMedia).not.toHaveBeenCalled();
  });

  it("confirm sends the approval once, however often it is pressed", async () => {
    vi.mocked(approveMedia).mockReturnValue(new Promise(() => {}));
    await renderItem(item);
    fireEvent.click(pageApprove());
    const confirm = confirmApprove();
    fireEvent.click(confirm);
    fireEvent.click(confirm);

    expect(approveMedia).toHaveBeenCalledTimes(1);
    expect(approveMedia).toHaveBeenCalledWith(item.id);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect((screen.getByRole("button", { name: "Approving…" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("shows the server's message after a failure and asks again on the next press", async () => {
    vi.mocked(approveMedia).mockRejectedValueOnce(new AdminApiError(503, "Please try again."));
    await renderItem(item);
    fireEvent.click(pageApprove());
    fireEvent.click(confirmApprove());
    expect((await screen.findByRole("alert")).textContent).toBe("Please try again.");

    fireEvent.click(pageApprove());
    expect(approveMedia).toHaveBeenCalledTimes(1);
    fireEvent.click(confirmApprove());
    await waitFor(() => expect(approveMedia).toHaveBeenCalledTimes(2));
    expect(rejectMedia).not.toHaveBeenCalled();
  });
});

describe("what the dialog says", () => {
  it("matches what is shown", () => {
    expect(mediaApproveTitle(file())).toBe("Approve this picture?");
    expect(mediaApproveTitle(file({ kind: "video" }))).toBe("Approve this video?");
    expect(mediaApproveText(file({ type: "profile_avatar" }))).toBe(
      "The profile picture is published on the profile. Nobody is told.",
    );
    expect(mediaApproveText(file({ type: "profile_cover" }))).toBe(
      "The cover photo is published on the profile. Nobody is told.",
    );
    expect(mediaApproveText(file())).toBe(
      "The picture is published, unless its post or the file has since been removed. Nobody is told.",
    );
    expect(mediaApproveText(file({ kind: "video", reportCount: 1, sources: ["auto_check", "user_report"] }))).toBe(
      "The video is published and the reports are closed, unless its post or the file has since been removed. Nobody is told.",
    );
    expect(mediaApproveText(file({ status: "approved", reportCount: 2, sources: ["user_report"] }))).toBe(
      "The picture stays online, or is shown again if the reports had hidden it, and the reports are closed. Nobody is told.",
    );
  });
});
