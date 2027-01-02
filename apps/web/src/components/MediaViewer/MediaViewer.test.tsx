// The media viewer (Decision Log #1068): what opens it, what it shows, and what it leaves alone.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import PostMedia from "../../pages/community/PostMedia";
import ArticleBody from "../../pages/blog/ArticleBody";
import { resetSessionSound } from "../VideoPlayer/VideoPlayer";
import { viewerVideoWithin } from "../../lib/viewerVideo";
import type { FeedPostMedia } from "../../api/feed";

vi.mock("../../api/postMedia", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/postMedia")>();
  return { ...actual, getUpload: vi.fn(), deleteUpload: vi.fn(), reportMedia: vi.fn() };
});
import { getUpload, reportMedia, type PostMediaView } from "../../api/postMedia";

const play = vi.fn(function (this: HTMLMediaElement) {
  Object.defineProperty(this, "paused", { configurable: true, get: () => false });
  fireEvent.play(this);
  return Promise.resolve();
});
const pause = vi.fn(function (this: HTMLMediaElement) {
  Object.defineProperty(this, "paused", { configurable: true, get: () => true });
  fireEvent.pause(this);
});

beforeEach(() => {
  resetSessionSound();
  window.HTMLMediaElement.prototype.play = play;
  window.HTMLMediaElement.prototype.pause = pause;
  window.scrollTo = vi.fn();
  play.mockClear();
  pause.mockClear();
  vi.mocked(getUpload).mockReset();
  vi.mocked(reportMedia).mockReset();
});
afterEach(cleanup);

const ONE: FeedPostMedia[] = [{ id: "a", kind: "image" }];
const THREE: FeedPostMedia[] = [
  { id: "a", kind: "image" },
  { id: "b", kind: "image" },
  { id: "c", kind: "image" },
];
const URLS = ["https://cdn.test/a.jpg", "https://cdn.test/b.jpg", "https://cdn.test/c.jpg"];

function post(props: Partial<Parameters<typeof PostMedia>[0]> = {}) {
  return render(<PostMedia media={ONE} urls={URLS} accessToken="tok" postId="p" authorId="u" isOwn={false} {...props} />);
}
const viewer = () => screen.getByRole("dialog", { name: "Media viewer" });
const noViewer = () => expect(screen.queryByRole("dialog", { name: "Media viewer" })).toBeNull();
const openPicture = (n = 0) => fireEvent.click(screen.getAllByRole("button", { name: "Picture attached to this post" })[n]);
const shownImage = () =>
  viewer().querySelector<HTMLImageElement>('[data-viewer-current="true"] img.media-viewer__img') as HTMLImageElement;

describe("media viewer — pictures", () => {
  it("opens on a tap and shows the file with Back and the card's Report, nothing else", () => {
    post();
    openPicture();
    expect(shownImage().getAttribute("src")).toBe(URLS[0]);
    expect(within(viewer()).getByRole("button", { name: /Back/ })).not.toBeNull();
    expect(within(viewer()).getByRole("button", { name: "Report this picture" })).not.toBeNull();
    expect(within(viewer()).queryByText(/of/)).toBeNull();
    expect(viewer().querySelector("[download]")).toBeNull();
  });

  it("closes with Back and with Escape, and puts the page back", async () => {
    post();
    openPicture();
    fireEvent.click(within(viewer()).getByRole("button", { name: /Back/ }));
    noViewer();
    openPicture();
    fireEvent.keyDown(window, { key: "Escape" });
    noViewer();
    expect(document.body.style.position).toBe("");
  });

  it("closes on the browser's back gesture", async () => {
    post();
    const before = window.history.length;
    openPicture();
    await waitFor(() => expect(window.history.length).toBe(before + 1));
    act(() => window.history.back());
    await waitFor(noViewer);
  });

  it("moves between this post's files with the buttons, the arrow keys and a swipe, and stops at the ends", () => {
    post({ media: THREE });
    openPicture();
    const v = viewer();
    expect(within(v).getByText("1 of 3")).not.toBeNull();
    expect(within(v).queryByRole("button", { name: "Previous" })).toBeNull();
    fireEvent.click(within(v).getByRole("button", { name: "Next" }));
    expect(within(v).getByText("2 of 3")).not.toBeNull();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(within(v).getByText("3 of 3")).not.toBeNull();
    expect(within(v).queryByRole("button", { name: "Next" })).toBeNull();
    const stage = v.querySelector(".media-viewer__stage") as HTMLElement;
    const swipe = (from: number, to: number) => {
      fireEvent.touchStart(stage, { touches: [{ clientX: from, clientY: 100 }] });
      fireEvent.touchMove(stage, { touches: [{ clientX: to, clientY: 104 }] });
      fireEvent.touchEnd(stage, { changedTouches: [{ clientX: to, clientY: 104 }] });
    };
    swipe(300, 100);
    expect(within(v).getByText("3 of 3")).not.toBeNull();
    swipe(100, 300);
    expect(within(v).getByText("2 of 3")).not.toBeNull();
  });

  it("offers a Try again button when the file fails to load", () => {
    post();
    openPicture();
    fireEvent.error(shownImage());
    expect(within(viewer()).getByText("Couldn’t load this picture")).not.toBeNull();
    fireEvent.click(within(viewer()).getByRole("button", { name: "Try again" }));
    expect(shownImage().getAttribute("src")).toBe(URLS[0]);
    expect(within(viewer()).getByText("Loading…")).not.toBeNull();
  });

  it("a report sent from the viewer shows on the card too", async () => {
    vi.mocked(reportMedia).mockResolvedValue(undefined as never);
    post();
    openPicture();
    fireEvent.click(within(viewer()).getByRole("button", { name: "Report this picture" }));
    fireEvent.click(within(viewer()).getByRole("button", { name: "Submit report" }));
    await within(viewer()).findByText("Reported. Thanks, our team will review it.");
    fireEvent.click(within(viewer()).getByRole("button", { name: /Back/ }));
    expect(screen.getByText("Reported. Thanks, our team will review it.")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Report this picture" })).toBeNull();
  });

  it("keeps an unrevealed sensitive file covered, and a revealed one stays revealed", () => {
    post({ media: THREE.slice(0, 2), sensitive: true });
    const card = () => document.querySelectorAll(".post__media img.post__media-img");
    card().forEach((img) => fireEvent.load(img));
    fireEvent.click(screen.getAllByRole("button", { name: "Sensitive picture hidden. Tap to view." })[0]);
    openPicture();
    const v = viewer();
    fireEvent.load(shownImage());
    expect(within(v).queryByRole("button", { name: /Tap to view/ })).toBeNull();
    fireEvent.click(within(v).getByRole("button", { name: "Next" }));
    fireEvent.load(shownImage());
    const cover = within(v).getByRole("button", { name: "Sensitive picture hidden. Tap to view." });
    expect(shownImage().closest(".media-viewer__content")?.hasAttribute("inert")).toBe(true);
    fireEvent.click(cover);
    expect(shownImage().closest(".media-viewer__content")?.hasAttribute("inert")).toBe(false);
    fireEvent.click(within(v).getByRole("button", { name: /Back/ }));
    // Both are now open to tap on the card.
    expect(screen.getAllByRole("button", { name: "Picture attached to this post" })).toHaveLength(2);
  });
});

function ownView(over: Partial<PostMediaView>): PostMediaView {
  return {
    id: "a",
    kind: "image",
    uploadState: "ready",
    status: "approved",
    rejectionReason: null,
    url: URLS[0],
    viewUrl: null,
    contentType: "image/jpeg",
    byteSize: 1,
    durationSeconds: null,
    postId: "p",
    createdAt: "2027-01-01T00:00:00.000Z",
    ...over,
  };
}

describe("media viewer — your own post", () => {
  it("has no Report once the file is public", async () => {
    vi.mocked(getUpload).mockResolvedValue(ownView({}));
    post({ isOwn: true });
    await waitFor(() => expect(getUpload).toHaveBeenCalled());
    openPicture();
    expect(within(viewer()).queryByRole("button", { name: /Report/ })).toBeNull();
  });

  it.each(["pending", "rejected"] as const)("does not open a %s file", async (status) => {
    vi.mocked(getUpload).mockResolvedValue(ownView({ status, viewUrl: "https://private.test/a?sig=1" }));
    post({ isOwn: true, media: [{ id: "a", kind: "image", viewUrl: "https://private.test/a?sig=1" }] });
    await waitFor(() => expect(document.querySelector(`[data-media-status="${status}"]`)).not.toBeNull());
    expect(screen.queryByRole("button", { name: "Picture attached to this post" })).toBeNull();
  });
});

describe("media viewer — videos", () => {
  const VIDEO: FeedPostMedia[] = [{ id: "v", kind: "video" }];
  const inline = () => document.querySelector(".post__media video") as HTMLVideoElement;
  const shown = () => viewer().querySelector('[data-viewer-current="true"] video') as HTMLVideoElement;

  it("a tap on the video still plays and pauses; only the Open video button opens the viewer", () => {
    post({ media: VIDEO, urls: ["https://cdn.test/v.mp4"] });
    fireEvent.click(screen.getByRole("button", { name: "Play video" }));
    noViewer();
    fireEvent.click(screen.getByRole("button", { name: "Pause video" }));
    noViewer();
    fireEvent.click(screen.getByRole("button", { name: "Open video" }));
    expect(shown().getAttribute("src")).toBe("https://cdn.test/v.mp4");
  });

  it("carries on from where the card's player was, and hands the place back", () => {
    post({ media: VIDEO, urls: ["https://cdn.test/v.mp4"] });
    fireEvent.click(screen.getByRole("button", { name: "Play video" }));
    inline().currentTime = 7;
    fireEvent.click(screen.getByRole("button", { name: "Open video" }));
    expect(inline().paused).toBe(true);
    fireEvent.loadedMetadata(shown());
    expect(shown().currentTime).toBe(7);
    // The viewer's video is the one the view count listens to.
    expect(viewerVideoWithin(document.body)).toBe(shown());
    shown().currentTime = 12;
    play.mockClear();
    fireEvent.click(within(viewer()).getByRole("button", { name: /Back/ }));
    expect(inline().currentTime).toBe(12);
    expect(inline().paused).toBe(false);
    expect(viewerVideoWithin(document.body)).toBeNull();
  });

  it("a video paused in the viewer stays paused on the card", () => {
    post({ media: VIDEO, urls: ["https://cdn.test/v.mp4"] });
    fireEvent.click(screen.getByRole("button", { name: "Play video" }));
    inline().currentTime = 3;
    fireEvent.click(screen.getByRole("button", { name: "Open video" }));
    fireEvent.click(within(viewer()).getByRole("button", { name: "Pause video" }));
    fireEvent.click(within(viewer()).getByRole("button", { name: /Back/ }));
    expect(inline().paused).toBe(true);
  });
});

describe("media viewer — article pictures", () => {
  it("opens a picture inside an article, moves only between the article's pictures, and offers no Report", () => {
    const image = (position: number, alt: string) => ({
      position,
      url: `/media/article-${position}.jpg`,
      alt,
      caption: "A caption",
      width: 800,
      height: 600,
    });
    render(<ArticleBody body={"One\n[[image:1]]\nTwo\n[[image:2]]"} images={[image(1, "First"), image(2, "Second")]} />);
    fireEvent.click(screen.getByRole("button", { name: "Second" }));
    const v = viewer();
    expect(within(v).getByText("2 of 2")).not.toBeNull();
    expect(within(v).queryByText("A caption")).toBeNull();
    expect(within(v).queryByRole("button", { name: /Report/ })).toBeNull();
  });
});
