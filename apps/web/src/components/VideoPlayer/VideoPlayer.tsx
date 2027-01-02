// The one minimal video player of the web app (R112): tap or click to play or pause, a thin draggable progress bar
// along the bottom edge and an always-visible mute toggle. No volume slider, full screen, speed, download or
// picture-in-picture, and no native `controls` (the browser's own chrome is not used).
//
// A player on a page can also carry an "Open video" button (`onOpen`) for the media viewer; tapping the picture
// itself still plays or pauses.
//
// A real <video> element stays in the DOM where it always was, so the view-heartbeat engine (useViewHeartbeat,
// which looks for a playing <video> inside the observed element) and every "video loaded" callback work as before.
// Only one player plays at a time: starting one pauses the others.
//
// Two modes (CH-H44, Decision Log #715, modelled on how Instagram's player behaves; the behaviours, not its look):
//  - `feed`: a video in a scrolling list. It starts muted (or with the session's sound) once 60% of it is on
//    screen, pauses when under 30% is, or the tab is hidden, and plays up to FEED_MAX_PLAYS times in a row
//    (the first play plus two automatic replays; no native loop), then stops on the ended state with the
//    "Replay video" button. The count starts again when the video scrolls out of view (under 30%) and back in,
//    or when the person presses Replay. It never autoplays under
//    prefers-reduced-motion or the browser's data-saver setting (the first tap plays), and a video the person
//    paused stays paused until it has scrolled out of view.
//  - default: a video the person opened to watch (the contest voting entry, a consent preview, a post's own page).
//    It never starts or loops by itself; `autoPlay` is only for one a tap has just opened (it may have sound).
// Session sound: one module-level flag, off on every page load (no storage). Only a person pressing the mute
// button changes it; every feed video that starts afterwards follows it. Unmuted autoplay is therefore never
// started without a prior interaction, and a browser that still refuses sound falls back to muted.
// apps/admin keeps native controls on purpose (staff scrub through review items) and does not use this component.
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type SyntheticEvent,
} from "react";
import "./VideoPlayer.css";
import { prefersReducedMotionNow } from "../../lib/accessibilityPrefs";

const SEEK_STEP_SECONDS = 5;
/** A feed video starts once this share of it is on screen... */
export const AUTOPLAY_RATIO = 0.6;
/** A feed video plays this many times in a row (the first play plus two automatic replays), then stops. */
export const FEED_MAX_PLAYS = 3;
/** ...and pauses when less than this share is. In between, it keeps doing what it was doing. */
export const PAUSE_RATIO = 0.3;
/** How long the centre play or pause glyph stays after a tap (a 150ms fade is its last part). */
const FEEDBACK_MS = 600;

let currentlyPlaying: HTMLVideoElement | null = null;

// The session's sound: off on every page load, never stored. Only a person's press of a mute button writes it.
let soundOn = false;
const soundListeners = new Set<(on: boolean) => void>();
function setSessionSound(next: boolean) {
  if (soundOn === next) return;
  soundOn = next;
  soundListeners.forEach((listener) => listener(next));
}
/** Test helper: a new page load starts with the sound off. */
export function resetSessionSound() {
  soundOn = false;
}

// While the media viewer is open, nothing on the page behind it plays or starts by itself.
let holds = 0;
const resumers = new Set<() => void>();
export function holdInlinePlayback(): () => void {
  holds += 1;
  document.querySelectorAll("video").forEach((video) => {
    if (!video.closest(".media-viewer") && !video.paused) video.pause();
  });
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holds -= 1;
    // Feed videos decide again for themselves, unless something was just handed back playing. A tick later, so a
    // hold that is taken again at once (React's development double run) never starts anything in between.
    queueMicrotask(() => {
      const handedBack = currentlyPlaying && !currentlyPlaying.paused && !currentlyPlaying.closest(".media-viewer");
      if (holds === 0 && !handedBack) resumers.forEach((resume) => resume());
    });
  };
}

/** What a player on the page hands to the media viewer, and takes back when it closes. */
export interface PlayerState {
  time: number;
  muted: boolean;
  /** Playing now. */
  playing: boolean;
  /** Not started yet, or finished: the viewer starts it from the beginning. */
  fresh: boolean;
}
export interface PlayerHandle {
  read(): PlayerState;
  /** `playing` undefined leaves the player's own play or pause as it was. */
  giveBack(state: { time: number; muted: boolean; ended: boolean; playing?: boolean }): void;
}
const handles = new WeakMap<HTMLVideoElement, PlayerHandle>();
export function playerHandle(video: HTMLVideoElement | null): PlayerHandle | null {
  return (video && handles.get(video)) ?? null;
}

/** Feed autoplay is off for a person who asked for less motion or less data. */
function autoplayAllowed(): boolean {
  if (prefersReducedMotionNow()) return false;
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return !connection?.saveData;
}

export function formatClock(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

interface Props {
  src: string;
  /** The label of the <video> element itself (read by assistive technology). */
  videoLabel?: string;
  /** Class names for the <video> element (existing callers and styles key off these). */
  videoClassName?: string;
  /** Fill the width of the container (the contest voting entry). */
  fill?: boolean;
  /** A video in a scrolling list: autoplays in view and replays up to three times (see the top of the file). */
  feed?: boolean;
  /** Start now, because a person has just opened this video with a tap. Not for lists: use `feed`. */
  autoPlay?: boolean;
  preload?: "none" | "metadata" | "auto";
  onLoadError?: () => void;
  onLoadedData?: () => void;
  onDuration?: (seconds: number) => void;
  /** Shows the "Open video" button beside the mute button; it opens the media viewer. A tap on the picture
   *  still plays or pauses. */
  onOpen?: () => void;
  /** Where to start, and whether to start muted (the media viewer carries on from the page's player). */
  startAt?: number;
  startMuted?: boolean;
}

export default function VideoPlayer({
  src,
  videoLabel,
  videoClassName,
  fill,
  feed = false,
  autoPlay,
  preload = "metadata",
  onLoadError,
  onLoadedData,
  onDuration,
  onOpen,
  startAt,
  startMuted,
}: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  // True while the person's own pause stands: the in-view rule must not undo it.
  const userPaused = useRef(false);
  // How many times a feed video has played to the end since it last came into view or was replayed by hand.
  const completedPlays = useRef(0);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [paused, setPaused] = useState(!autoPlay);
  const [started, setStarted] = useState(false);
  const [ended, setEnded] = useState(false);
  const [flash, setFlash] = useState<{ kind: "play" | "pause"; n: number } | null>(null);
  const [muted, setMuted] = useState(startMuted ?? (feed ? !soundOn : false));
  const startedRef = useRef(false);
  const sought = useRef(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const sync = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    setTime(v.currentTime || 0);
    if (Number.isFinite(v.duration)) setDuration(v.duration);
  }, []);

  // Keep the played position moving smoothly while playing.
  useEffect(() => {
    if (paused) return;
    let frame = 0;
    const tick = () => {
      sync();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [paused, sync]);

  // Start playing. Sound may be blocked by the browser, so fall back to muted and let the toggle show the state.
  const play = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    const attempt = v.play?.();
    if (attempt && typeof attempt.catch === "function") {
      attempt.catch(() => {
        if (v.muted) {
          setPaused(true);
          return;
        }
        v.muted = true;
        setMuted(true);
        const retry = v.play?.();
        if (retry && typeof retry.catch === "function") retry.catch(() => setPaused(true));
      });
    }
  }, []);

  useLayoutEffect(() => {
    const v = videoRef.current;
    if (v && startMuted !== undefined) v.muted = startMuted;
  }, [startMuted]);

  // A video a tap has just opened starts at once (it may have sound: the tap is the person's interaction).
  useEffect(() => {
    if (autoPlay) play();
  }, [autoPlay, src, play]);

  // Feed videos follow the session sound, so the button is truthful for the next one that starts.
  useEffect(() => {
    const v = videoRef.current;
    if (!feed || !v) return;
    v.muted = !soundOn;
    setMuted(v.muted);
    const follow = (on: boolean) => {
      v.muted = !on;
      setMuted(!on);
    };
    soundListeners.add(follow);
    return () => {
      soundListeners.delete(follow);
    };
  }, [feed]);

  // Feed videos: play when 60% is in view, pause under 30% or when the tab is hidden.
  useEffect(() => {
    const root = rootRef.current;
    const v = videoRef.current;
    if (!feed || !root || !v || typeof IntersectionObserver === "undefined") return;
    let ratio = 0;
    const evaluate = () => {
      if (holds > 0 || document.hidden || ratio < PAUSE_RATIO) {
        if (!v.paused) v.pause();
        return;
      }
      if (ratio >= AUTOPLAY_RATIO && v.paused && !userPaused.current && autoplayAllowed()) {
        v.muted = !soundOn;
        setMuted(v.muted);
        play();
      }
    };
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (!entry) return;
        ratio = entry.isIntersecting ? entry.intersectionRatio : 0;
        // Scrolled right away: a pause by the person no longer stands, so coming back plays it again.
        if (ratio < PAUSE_RATIO) {
          userPaused.current = false;
          completedPlays.current = 0; // out of view: the next time it is in view it gets its three plays again
        }
        evaluate();
      },
      { threshold: [0, PAUSE_RATIO, AUTOPLAY_RATIO, 1] },
    );
    observer.observe(root);
    document.addEventListener("visibilitychange", evaluate);
    resumers.add(evaluate);
    return () => {
      resumers.delete(evaluate);
      observer.disconnect();
      document.removeEventListener("visibilitychange", evaluate);
    };
  }, [feed, play]);

  // The media viewer reads this player's place and gives it back when it closes.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    handles.set(v, {
      read: () => ({
        time: v.currentTime || 0,
        muted: v.muted,
        playing: !v.paused && !v.ended,
        fresh: !startedRef.current || v.ended,
      }),
      giveBack: (state) => {
        if (!feed) {
          v.muted = state.muted;
          setMuted(state.muted);
        }
        const time = state.ended ? 0 : state.time;
        if (state.ended) completedPlays.current = 0;
        if (Number.isFinite(time)) {
          v.currentTime = time;
          setTime(time);
        }
        if (time > 0.2) {
          startedRef.current = true;
          setStarted(true);
        }
        if (state.ended) userPaused.current = true;
        else if (state.playing !== undefined) userPaused.current = !state.playing;
        if (state.playing && !state.ended) {
          currentlyPlaying = v;
          play();
        }
      },
    });
    return () => {
      handles.delete(v);
    };
  }, [feed, play]);

  useEffect(
    () => () => {
      if (currentlyPlaying === videoRef.current) currentlyPlaying = null;
      if (flashTimer.current) clearTimeout(flashTimer.current);
    },
    [],
  );

  // A person's tap on the picture: play or pause, with a brief glyph in the middle as feedback.
  const toggle = () => {
    const v = videoRef.current;
    if (!v) return;
    const playing = !(v.paused || v.ended);
    userPaused.current = playing;
    if (!playing && (ended || v.ended)) completedPlays.current = 0; // Replay: three plays again
    if (!playing && feed) {
      v.muted = !soundOn;
      setMuted(v.muted);
    }
    setFlash((last) => ({ kind: playing ? "pause" : "play", n: (last?.n ?? 0) + 1 }));
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), FEEDBACK_MS);
    if (playing) v.pause();
    else play();
  };

  const toggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
    setSessionSound(!v.muted);
  };

  const seekTo = (seconds: number) => {
    const v = videoRef.current;
    if (!v || !Number.isFinite(seconds)) return;
    const max = Number.isFinite(v.duration) ? v.duration : duration;
    const next = Math.min(Math.max(0, seconds), max > 0 ? max : 0);
    v.currentTime = next;
    setTime(next);
  };

  const seekFromPointer = (clientX: number) => {
    const bar = barRef.current;
    const v = videoRef.current;
    if (!bar || !v) return;
    const rect = bar.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const max = Number.isFinite(v.duration) ? v.duration : duration;
    seekTo(ratio * (max > 0 ? max : 0));
  };

  const onBarPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    dragging.current = true;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    seekFromPointer(event.clientX);
  };
  const onBarPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dragging.current) seekFromPointer(event.clientX);
  };
  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    dragging.current = false;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
  };

  const onBarKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const v = videoRef.current;
    const now = v?.currentTime ?? time;
    const max = v && Number.isFinite(v.duration) ? v.duration : duration;
    let next: number | null = null;
    if (event.key === "ArrowRight") next = now + SEEK_STEP_SECONDS;
    else if (event.key === "ArrowLeft") next = now - SEEK_STEP_SECONDS;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = max;
    if (next === null) return;
    event.preventDefault();
    seekTo(next);
  };

  const percent = duration > 0 ? Math.min(100, (time / duration) * 100) : 0;

  return (
    <div
      ref={rootRef}
      className={`vp${fill ? " vp--fill" : ""}${onOpen ? " vp--openable" : ""}`}
      data-paused={paused ? "true" : "false"}
      data-state={ended ? "ended" : !started ? "idle" : paused ? "paused" : "playing"}
    >
      <video
        ref={videoRef}
        className={`vp__video${videoClassName ? ` ${videoClassName}` : ""}`}
        src={src}
        preload={preload}
        autoPlay={autoPlay}
        playsInline
        disablePictureInPicture
        disableRemotePlayback
        controlsList="nodownload noplaybackrate nofullscreen"
        aria-label={videoLabel}
        onContextMenu={(event) => event.preventDefault()}
        onError={onLoadError}
        onLoadedData={onLoadedData}
        onLoadedMetadata={(event: SyntheticEvent<HTMLVideoElement>) => {
          const seconds = event.currentTarget.duration;
          if (startAt && !sought.current) {
            sought.current = true;
            if (!Number.isFinite(seconds) || startAt < seconds) event.currentTarget.currentTime = startAt;
          }
          if (Number.isFinite(seconds)) {
            setDuration(seconds);
            onDuration?.(seconds);
          }
        }}
        onDurationChange={sync}
        onTimeUpdate={sync}
        onPlay={() => {
          const v = videoRef.current;
          // A late event from a video already paused again must not stop the one now playing.
          if (v && !v.paused) {
            if (currentlyPlaying && currentlyPlaying !== v) currentlyPlaying.pause();
            currentlyPlaying = v;
          }
          startedRef.current = true;
          setStarted(true);
          setEnded(false);
          setPaused(false);
        }}
        onPause={(event) => {
          // The pause that comes just before an automatic replay is not shown (no flicker of the play glyph).
          const v = event.currentTarget;
          if (feed && v.ended && completedPlays.current + 1 < FEED_MAX_PLAYS) return;
          setPaused(true);
          sync();
        }}
        onEnded={(event) => {
          if (feed) {
            completedPlays.current += 1;
            if (completedPlays.current < FEED_MAX_PLAYS) {
              event.currentTarget.currentTime = 0;
              play();
              return;
            }
          }
          setEnded(true);
          setPaused(true);
        }}
        onVolumeChange={(event) => setMuted(event.currentTarget.muted)}
      />
      <button
        type="button"
        className="vp__surface"
        onClick={toggle}
        aria-label={ended ? "Replay video" : paused ? "Play video" : "Pause video"}
      >
        {/* Resting glyph: shown before the first play and at the end. */}
        <span className="vp__play" aria-hidden="true">
          {ended ? (
            <svg viewBox="0 0 24 24" width="28" height="28" focusable="false">
              <path d="M6 12a6.5 6.5 0 106.5-6.5H9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
              <path d="M11 2.5L8 5.5l3 3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width="28" height="28" focusable="false">
              <path d="M8 5.5v13l11-6.5z" fill="currentColor" />
            </svg>
          )}
        </span>
        {/* Tap feedback: the new state's glyph, held briefly and faded out (CSS; no motion under reduced-motion). */}
        {flash && (
          <span key={flash.n} className="vp__flash" data-kind={flash.kind} aria-hidden="true">
            <svg viewBox="0 0 24 24" width="28" height="28" focusable="false">
              {flash.kind === "pause" ? (
                <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" />
              ) : (
                <path d="M8 5.5v13l11-6.5z" fill="currentColor" />
              )}
            </svg>
          </span>
        )}
      </button>
      {onOpen && (
        <button type="button" className="vp__open" onClick={onOpen} aria-label="Open video">
          <svg viewBox="0 0 24 24" width="22" height="22" focusable="false" aria-hidden="true">
            <path
              d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </svg>
        </button>
      )}
      <button
        type="button"
        className="vp__mute"
        onClick={toggleMute}
        aria-label={muted ? "Unmute video" : "Mute video"}
        aria-pressed={muted}
      >
        <svg viewBox="0 0 24 24" width="22" height="22" focusable="false" aria-hidden="true">
          <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
          {muted ? (
            <path d="M15 9.5l5 5m0-5l-5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
          ) : (
            <path
              d="M15 9a4 4 0 010 6m2.5-8.5a7.5 7.5 0 010 11"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              fill="none"
            />
          )}
        </svg>
      </button>
      <div
        ref={barRef}
        className="vp__bar"
        role="slider"
        tabIndex={0}
        aria-label="Video progress"
        aria-valuemin={0}
        aria-valuemax={Math.floor(duration)}
        aria-valuenow={Math.floor(time)}
        aria-valuetext={`${formatClock(time)} of ${formatClock(duration)}`}
        onKeyDown={onBarKeyDown}
        onPointerDown={onBarPointerDown}
        onPointerMove={onBarPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <div className="vp__track">
          <div className="vp__fill" style={{ width: `${percent}%` }} />
        </div>
      </div>
    </div>
  );
}
