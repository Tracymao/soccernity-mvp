import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useRef } from "react";
import VideoPlayer, { formatClock, resetSessionSound } from "./VideoPlayer";
import { useViewHeartbeat, type HeartbeatBeat } from "../../lib/useViewHeartbeat";

// jsdom has no media playback: give every <video> a small working play/pause/currentTime/duration.
let durationValue = 65;
let playRejects = false;

beforeEach(() => {
  if (typeof window.PointerEvent === "undefined") {
    class PointerEventPolyfill extends MouseEvent {
      pointerId: number;
      constructor(type: string, init: ConstructorParameters<typeof MouseEvent>[1] & { pointerId?: number } = {}) {
        super(type, init);
        this.pointerId = init.pointerId ?? 1;
      }
    }
    vi.stubGlobal("PointerEvent", PointerEventPolyfill);
  }
  durationValue = 65;
  playRejects = false;
  resetSessionSound();
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => {});
  Object.defineProperty(HTMLMediaElement.prototype, "duration", {
    configurable: true,
    get: () => durationValue,
  });
  Object.defineProperty(HTMLMediaElement.prototype, "paused", {
    configurable: true,
    get(this: HTMLMediaElement & { __paused?: boolean }) {
      return this.__paused !== false;
    },
  });
  HTMLMediaElement.prototype.play = function (this: HTMLMediaElement & { __paused?: boolean }) {
    if (playRejects && !this.muted) return Promise.reject(new Error("NotAllowedError"));
    this.__paused = false;
    this.dispatchEvent(new Event("play"));
    return Promise.resolve();
  };
  HTMLMediaElement.prototype.pause = function (this: HTMLMediaElement & { __paused?: boolean }) {
    this.__paused = true;
    this.dispatchEvent(new Event("pause"));
  };
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// A controllable IntersectionObserver: `see(ratio)` reports how much of every observed player is on screen.
type IOCallback = (entries: IntersectionObserverEntry[]) => void;
let observers: Array<{ cb: IOCallback; live: boolean }> = [];
class FakeObserver {
  private entry: { cb: IOCallback; live: boolean };
  constructor(cb: IOCallback) {
    this.entry = { cb, live: true };
    observers.push(this.entry);
  }
  observe() {}
  unobserve() {}
  disconnect() {
    this.entry.live = false;
  }
  takeRecords() {
    return [];
  }
}
const see = (ratio: number, index?: number) =>
  act(() => {
    observers.forEach((o, i) => {
      if (o.live && (index === undefined || index === i)) {
        o.cb([{ isIntersecting: ratio > 0, intersectionRatio: ratio } as IntersectionObserverEntry]);
      }
    });
  });

const video = (container: HTMLElement) => container.querySelector("video") as HTMLVideoElement;

describe("formatClock", () => {
  it("formats minutes and seconds", () => {
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(12.9)).toBe("0:12");
    expect(formatClock(65)).toBe("1:05");
    expect(formatClock(Number.NaN)).toBe("0:00");
  });
});

describe("VideoPlayer", () => {
  it("renders a real <video> with no native controls and no fullscreen, download or picture-in-picture", () => {
    const { container } = render(<VideoPlayer src="/a.mp4" videoLabel="Clip" />);
    const v = video(container);
    expect(v).toBeTruthy();
    expect(v.hasAttribute("controls")).toBe(false);
    expect(v.getAttribute("controlslist")).toBe("nodownload noplaybackrate nofullscreen");
    expect(v.hasAttribute("disablepictureinpicture")).toBe(true);
    expect(v.getAttribute("aria-label")).toBe("Clip");
    expect(screen.queryByRole("button", { name: /full ?screen|download|speed|picture/i })).toBeNull();
  });

  it("plays and pauses by clicking the video surface, with the button name following the state", () => {
    const { container } = render(<VideoPlayer src="/a.mp4" />);
    fireEvent.click(screen.getByRole("button", { name: "Play video" }));
    expect(video(container).paused).toBe(false);
    expect(container.querySelector(".vp")?.getAttribute("data-paused")).toBe("false");
    fireEvent.click(screen.getByRole("button", { name: "Pause video" }));
    expect(video(container).paused).toBe(true);
    expect(screen.getByRole("button", { name: "Play video" })).toBeTruthy();
  });

  it("toggles mute with an accessible, pressed state", () => {
    const { container } = render(<VideoPlayer src="/a.mp4" />);
    const mute = screen.getByRole("button", { name: "Mute video" });
    expect(mute.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(mute);
    expect(video(container).muted).toBe(true);
    const unmute = screen.getByRole("button", { name: "Unmute video" });
    expect(unmute.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(unmute);
    expect(video(container).muted).toBe(false);
  });

  it("exposes the progress bar as a labelled slider that follows playback", () => {
    const { container } = render(<VideoPlayer src="/a.mp4" />);
    const v = video(container);
    fireEvent.loadedMetadata(v);
    act(() => {
      v.currentTime = 12;
      fireEvent.timeUpdate(v);
    });
    const slider = screen.getByRole("slider", { name: "Video progress" });
    expect(slider.getAttribute("aria-valuemin")).toBe("0");
    expect(slider.getAttribute("aria-valuemax")).toBe("65");
    expect(slider.getAttribute("aria-valuenow")).toBe("12");
    expect(slider.getAttribute("aria-valuetext")).toBe("0:12 of 1:05");
  });

  it("seeks with the keyboard: arrows move 5 seconds, Home and End jump", () => {
    const { container } = render(<VideoPlayer src="/a.mp4" />);
    const v = video(container);
    fireEvent.loadedMetadata(v);
    const slider = screen.getByRole("slider", { name: "Video progress" });
    v.currentTime = 20;
    fireEvent.keyDown(slider, { key: "ArrowRight" });
    expect(v.currentTime).toBe(25);
    fireEvent.keyDown(slider, { key: "ArrowLeft" });
    expect(v.currentTime).toBe(20);
    fireEvent.keyDown(slider, { key: "End" });
    expect(v.currentTime).toBe(65);
    fireEvent.keyDown(slider, { key: "Home" });
    expect(v.currentTime).toBe(0);
    v.currentTime = 2;
    fireEvent.keyDown(slider, { key: "ArrowLeft" });
    expect(v.currentTime).toBe(0);
  });

  it("seeks by pointer, including while dragging", () => {
    const { container } = render(<VideoPlayer src="/a.mp4" />);
    const v = video(container);
    fireEvent.loadedMetadata(v);
    const slider = screen.getByRole("slider", { name: "Video progress" });
    slider.getBoundingClientRect = () =>
      ({ left: 0, width: 200, top: 0, height: 24, right: 200, bottom: 24, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
    fireEvent.pointerDown(slider, { clientX: 100, pointerId: 1 });
    expect(v.currentTime).toBeCloseTo(32.5);
    fireEvent.pointerMove(slider, { clientX: 200, pointerId: 1 });
    expect(v.currentTime).toBe(65);
    fireEvent.pointerMove(slider, { clientX: -50, pointerId: 1 });
    expect(v.currentTime).toBe(0);
    fireEvent.pointerUp(slider, { pointerId: 1 });
    fireEvent.pointerMove(slider, { clientX: 100, pointerId: 1 });
    expect(v.currentTime).toBe(0);
  });

  it("pauses any other player when one starts", () => {
    const { container } = render(
      <>
        <VideoPlayer src="/a.mp4" videoLabel="A" />
        <VideoPlayer src="/b.mp4" videoLabel="B" />
      </>,
    );
    const [a, b] = Array.from(container.querySelectorAll("video"));
    const [playA, playB] = screen.getAllByRole("button", { name: "Play video" });
    fireEvent.click(playA);
    expect(a.paused).toBe(false);
    fireEvent.click(playB);
    expect(b.paused).toBe(false);
    expect(a.paused).toBe(true);
  });

  it("passes load, duration and error callbacks through", () => {
    const onLoadedData = vi.fn();
    const onDuration = vi.fn();
    const onLoadError = vi.fn();
    const { container } = render(
      <VideoPlayer src="/a.mp4" onLoadedData={onLoadedData} onDuration={onDuration} onLoadError={onLoadError} />,
    );
    const v = video(container);
    fireEvent.loadedData(v);
    fireEvent.loadedMetadata(v);
    fireEvent.error(v);
    expect(onLoadedData).toHaveBeenCalledTimes(1);
    expect(onDuration).toHaveBeenCalledWith(65);
    expect(onLoadError).toHaveBeenCalledTimes(1);
  });

  it("autoplays, and falls back to muted when the browser blocks sound", async () => {
    playRejects = true;
    const { container } = render(<VideoPlayer src="/a.mp4" autoPlay />);
    await act(async () => {});
    expect(video(container).muted).toBe(true);
    expect(video(container).paused).toBe(false);
    expect(screen.getByRole("button", { name: "Unmute video" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("does not autoplay unless asked", () => {
    const { container } = render(<VideoPlayer src="/a.mp4" />);
    expect(video(container).paused).toBe(true);
  });

  it("blocks the browser context menu on the video", () => {
    const { container } = render(<VideoPlayer src="/a.mp4" />);
    const notCancelled = fireEvent.contextMenu(video(container));
    expect(notCancelled).toBe(false);
  });
});

describe("VideoPlayer with the view heartbeat", () => {
  it("keeps a real, playing <video> inside the observed element so beats carry the playhead", () => {
    type Cb = (entries: IntersectionObserverEntry[]) => void;
    let callback: Cb = () => {};
    class FakeObserver {
      constructor(cb: Cb) {
        callback = cb;
      }
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    }
    vi.stubGlobal("IntersectionObserver", FakeObserver);
    const send = vi.fn().mockResolvedValue({ done: false });

    function Probe() {
      const ref = useRef<HTMLDivElement | null>(null);
      useViewHeartbeat(ref, { enabled: true, hasVideo: true, send });
      return (
        <div ref={ref}>
          <VideoPlayer src="/a.mp4" />
        </div>
      );
    }
    const { container } = render(<Probe />);
    const v = video(container);
    fireEvent.loadedMetadata(v);
    fireEvent.click(screen.getByRole("button", { name: "Play video" }));
    v.currentTime = 7;
    act(() =>
      callback([{ intersectionRatio: 1, isIntersecting: true } as IntersectionObserverEntry]),
    );
    expect(send).toHaveBeenCalled();
    const beat = send.mock.calls[0][0] as HeartbeatBeat;
    expect(beat.active).toBe(true);
    expect(beat.positionSeconds).toBe(7);
    expect(beat.durationSeconds).toBe(65);
  });
});

describe("VideoPlayer in a feed: autoplay in view, loop, session sound", () => {
  beforeEach(() => {
    observers = [];
    vi.stubGlobal("IntersectionObserver", FakeObserver);
  });
  afterEach(() => {
    Reflect.deleteProperty(navigator, "connection");
    Reflect.deleteProperty(document, "hidden");
  });
  const clips = (container: HTMLElement) => Array.from(container.querySelectorAll("video"));

  it("starts muted at 60% in view, keeps playing between 30% and 60%, and pauses under 30%", () => {
    const { container } = render(<VideoPlayer feed src="/a.mp4" />);
    const v = video(container);
    see(0.59);
    expect(v.paused).toBe(true);
    see(0.6);
    expect(v.paused).toBe(false);
    expect(v.muted).toBe(true);
    expect(screen.getByRole("button", { name: "Unmute video" }).getAttribute("aria-pressed")).toBe("true");
    see(0.45);
    expect(v.paused).toBe(false);
    see(0.29);
    expect(v.paused).toBe(true);
    see(0.8);
    expect(v.paused).toBe(false);
  });

  it("never starts a video the person opened to watch, even when it is in view", () => {
    const { container } = render(<VideoPlayer src="/a.mp4" />);
    see(1);
    expect(video(container).paused).toBe(true);
    expect(observers).toHaveLength(0);
  });

  it("does not autoplay under reduced motion: the first tap plays", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("reduce"), media: query }));
    const { container } = render(<VideoPlayer feed src="/a.mp4" />);
    see(1);
    expect(video(container).paused).toBe(true);
    expect(container.querySelector(".vp")?.getAttribute("data-state")).toBe("idle");
    fireEvent.click(screen.getByRole("button", { name: "Play video" }));
    expect(video(container).paused).toBe(false);
  });

  it("does not autoplay when the browser asks for less data", () => {
    Object.defineProperty(navigator, "connection", { configurable: true, value: { saveData: true } });
    const { container } = render(<VideoPlayer feed src="/a.mp4" />);
    see(1);
    expect(video(container).paused).toBe(true);
  });

  it("pauses when the tab is hidden and plays again when it returns while still in view", () => {
    let hidden = false;
    Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
    const { container } = render(<VideoPlayer feed src="/a.mp4" />);
    see(1);
    expect(video(container).paused).toBe(false);
    hidden = true;
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(video(container).paused).toBe(true);
    hidden = false;
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(video(container).paused).toBe(false);
  });

  it("keeps a video the person paused paused until it has scrolled out of view and back", () => {
    const { container } = render(<VideoPlayer feed src="/a.mp4" />);
    see(1);
    fireEvent.click(screen.getByRole("button", { name: "Pause video" }));
    expect(video(container).paused).toBe(true);
    see(0.7);
    expect(video(container).paused).toBe(true);
    see(0.1);
    see(0.9);
    expect(video(container).paused).toBe(false);
  });

  it("plays only one video at a time when two are in view", () => {
    const { container } = render(
      <>
        <VideoPlayer feed src="/a.mp4" />
        <VideoPlayer feed src="/b.mp4" />
      </>,
    );
    const [a, b] = clips(container);
    see(1, 0);
    expect(a.paused).toBe(false);
    see(1, 1);
    expect(b.paused).toBe(false);
    expect(a.paused).toBe(true);
  });

  it("carries the sound across players for the session, until a person mutes one", () => {
    const { container } = render(
      <>
        <VideoPlayer feed src="/a.mp4" videoLabel="A" />
        <VideoPlayer feed src="/b.mp4" videoLabel="B" />
      </>,
    );
    const [a, b] = clips(container);
    see(1, 0);
    expect(a.muted).toBe(true);
    fireEvent.click(screen.getAllByRole("button", { name: "Unmute video" })[0]);
    expect(a.muted).toBe(false);
    // The next video starts with sound; the other player's button already tells the truth.
    see(0, 0);
    see(1, 1);
    expect(b.paused).toBe(false);
    expect(b.muted).toBe(false);
    expect(screen.getAllByRole("button", { name: "Mute video" })).toHaveLength(2);
    // A person mutes it: the one after that is silent again.
    fireEvent.click(screen.getAllByRole("button", { name: "Mute video" })[1]);
    expect(b.muted).toBe(true);
    see(0, 1);
    see(1, 0);
    expect(a.paused).toBe(false);
    expect(a.muted).toBe(true);
  });

  it("starts every page load with the sound off", () => {
    const first = render(<VideoPlayer feed src="/a.mp4" />);
    fireEvent.click(screen.getByRole("button", { name: "Unmute video" }));
    expect(video(first.container).muted).toBe(false);
    first.unmount();
    resetSessionSound(); // a new page load
    const second = render(<VideoPlayer feed src="/b.mp4" />);
    see(1);
    expect(video(second.container).muted).toBe(true);
  });

  it("falls back to muted, and says so, when the browser refuses sound", async () => {
    const { container } = render(<VideoPlayer feed src="/a.mp4" />);
    fireEvent.click(screen.getByRole("button", { name: "Unmute video" }));
    playRejects = true;
    see(1);
    await act(async () => {});
    expect(video(container).paused).toBe(false);
    expect(video(container).muted).toBe(true);
    expect(screen.getByRole("button", { name: "Unmute video" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("lets a person who started a video by tapping have sound", () => {
    const { container } = render(<VideoPlayer src="/a.mp4" />);
    fireEvent.click(screen.getByRole("button", { name: "Play video" }));
    expect(video(container).paused).toBe(false);
    expect(video(container).muted).toBe(false);
  });

  it("has no native loop in a feed or anywhere else", () => {
    const { container } = render(
      <>
        <VideoPlayer feed src="/a.mp4" />
        <VideoPlayer src="/b.mp4" />
      </>,
    );
    for (const clip of clips(container)) expect(clip.loop).toBe(false);
  });

  // A real browser pauses the element when it reaches the end, then fires "ended".
  const finishPlay = (v: HTMLVideoElement) => {
    act(() => v.pause());
    fireEvent.ended(v);
  };

  it("plays a feed video three times in a row, then stops on the ended state with Replay", () => {
    const { container } = render(<VideoPlayer feed src="/a.mp4" />);
    const v = video(container);
    const state = () => container.querySelector(".vp")?.getAttribute("data-state");
    see(0.8);
    expect(v.paused).toBe(false);
    finishPlay(v); // first play ends: replay 1
    expect(v.paused).toBe(false);
    expect(state()).toBe("playing");
    finishPlay(v); // replay 1 ends: replay 2
    expect(v.paused).toBe(false);
    expect(state()).toBe("playing");
    finishPlay(v); // third play ends: stop
    expect(state()).toBe("ended");
    expect(v.paused).toBe(true);
    expect(screen.getByRole("button", { name: "Replay video" })).not.toBeNull();
  });

  it("starts the count again when Replay is pressed", () => {
    const { container } = render(<VideoPlayer feed src="/a.mp4" />);
    const v = video(container);
    see(0.8);
    finishPlay(v);
    finishPlay(v);
    finishPlay(v);
    fireEvent.click(screen.getByRole("button", { name: "Replay video" }));
    expect(v.paused).toBe(false);
    finishPlay(v);
    finishPlay(v);
    expect(v.paused).toBe(false); // plays 1 and 2 of the new round: still going
    finishPlay(v);
    expect(container.querySelector(".vp")?.getAttribute("data-state")).toBe("ended");
  });

  it("starts the count again when the video scrolls out of view (under 30%) and back in", () => {
    const { container } = render(<VideoPlayer feed src="/a.mp4" />);
    const v = video(container);
    see(0.8);
    finishPlay(v);
    finishPlay(v);
    finishPlay(v);
    expect(container.querySelector(".vp")?.getAttribute("data-state")).toBe("ended");
    see(0.2);
    see(0.8);
    expect(v.paused).toBe(false);
    finishPlay(v);
    finishPlay(v);
    expect(v.paused).toBe(false);
    finishPlay(v);
    expect(container.querySelector(".vp")?.getAttribute("data-state")).toBe("ended");
  });

  it("does not count or replay a video the person opened: it stops at the first end", () => {
    const { container } = render(<VideoPlayer src="/a.mp4" />);
    fireEvent.click(screen.getByRole("button", { name: "Play video" }));
    finishPlay(video(container));
    expect(container.querySelector(".vp")?.getAttribute("data-state")).toBe("ended");
  });

  it("shows the replay glyph at the end of a video that does not loop, and replays on tap", () => {
    const { container } = render(<VideoPlayer src="/a.mp4" />);
    fireEvent.click(screen.getByRole("button", { name: "Play video" }));
    // A real browser pauses the element when it reaches the end, then fires "ended".
    act(() => video(container).pause());
    fireEvent.ended(video(container));
    expect(container.querySelector(".vp")?.getAttribute("data-state")).toBe("ended");
    fireEvent.click(screen.getByRole("button", { name: "Replay video" }));
    expect(video(container).paused).toBe(false);
    expect(container.querySelector(".vp")?.getAttribute("data-state")).toBe("playing");
  });

  it("flashes a play or pause glyph on each tap, then removes it, and keeps the mute button while paused", () => {
    vi.useFakeTimers();
    try {
      const { container } = render(<VideoPlayer src="/a.mp4" />);
      expect(container.querySelector(".vp__flash")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Play video" }));
      expect(container.querySelector(".vp__flash")?.getAttribute("data-kind")).toBe("play");
      act(() => {
        vi.advanceTimersByTime(600);
      });
      expect(container.querySelector(".vp__flash")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Pause video" }));
      expect(container.querySelector(".vp__flash")?.getAttribute("data-kind")).toBe("pause");
      expect(container.querySelector(".vp")?.getAttribute("data-state")).toBe("paused");
      expect(screen.getByRole("button", { name: "Mute video" })).toBeTruthy();
      expect(screen.getByRole("slider", { name: "Video progress" })).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it("counts an autoplayed muted view: the heartbeat sees a playing <video> with its playhead", () => {
    const send = vi.fn().mockResolvedValue({ done: false });
    function Probe() {
      const ref = useRef<HTMLDivElement | null>(null);
      useViewHeartbeat(ref, { enabled: true, hasVideo: true, send });
      return (
        <div ref={ref}>
          <VideoPlayer feed src="/a.mp4" />
        </div>
      );
    }
    const { container } = render(<Probe />);
    const v = video(container);
    fireEvent.loadedMetadata(v);
    see(1);
    expect(v.paused).toBe(false);
    expect(v.muted).toBe(true);
    expect(send).toHaveBeenCalled();
    const beat = send.mock.calls[send.mock.calls.length - 1][0] as HeartbeatBeat;
    expect(beat.active).toBe(true);
    expect(beat.durationSeconds).toBe(65);
  });
});
