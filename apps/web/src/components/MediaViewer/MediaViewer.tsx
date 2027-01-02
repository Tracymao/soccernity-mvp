// The media viewer (Decision Log #1068; Figma 8798:489387, build note 8798:490095): one picture or video of a
// post or article on its own, over a navy page, with Back. It shows the media only, plus the screen's own Report
// control for that file where the screen has one. Swiping and the arrows stay inside the same post or article.
//
//  - Back, Escape and the browser or phone back gesture all close it and leave the page where it was: it adds one
//    history entry, locks the page scroll and makes the page behind it inert while open.
//  - A video carries on from where the page's player was, with that player's sound, and hands its place back.
//    A tap on a video plays or pauses it, here as on the page.
//  - A sensitive file stays blurred until the person reveals it; one already revealed on the page stays revealed.
//  - Addresses are used exactly as the screen that opened it has them. The screen decides which files may open.
//  - There is no download, share or save control.
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type TouchEvent as ReactTouchEvent,
} from "react";
import { createPortal } from "react-dom";
import VideoPlayer, { holdInlinePlayback, playerHandle, type PlayerState } from "../VideoPlayer/VideoPlayer";
import { usePageScrollLock, useSheetHistoryEntry } from "../../pages/leaderboard/useBottomSheet";
import { setViewerVideo } from "../../lib/viewerVideo";
import eyeOffIcon from "../../assets/icons/sensitive-eye-off.svg";
import "../../styles/socialControls.css";
import "../../pages/community/SensitiveMedia.css";
import "./MediaViewer.css";

export interface ViewerItem {
  key: string;
  kind: "image" | "video";
  src: string;
  /** The picture's alternative text, or the video's label. */
  label: string;
  /** Blurred until revealed. */
  sensitive?: boolean;
  /** The player on the page that shows this same video, if there is one. */
  player?: () => HTMLVideoElement | null;
  /** The screen's own Report control for this file, where it offers one. */
  report?: ReactNode;
}

interface Props {
  items: ViewerItem[];
  /** The file that was opened. */
  startKey: string;
  /** Keys of the sensitive files the person has revealed (shared with the card). */
  revealed?: ReadonlySet<string>;
  onRevealChange?: (key: string, revealed: boolean) => void;
  /** An element inside the card this was opened from, so a video watched here counts as on the card. */
  owner?: () => Element | null;
  /** The dialog's name for assistive technology; nothing of it is shown. */
  label?: string;
  onClose: () => void;
}

/** A video's place: where it was on the page, then where the viewer left it. */
interface Place {
  time: number;
  muted: boolean;
  playing: boolean | undefined;
  fresh: boolean;
  ended: boolean;
}

const SWIPE_DISTANCE = 50;

// The browser would otherwise restore the scroll of the locked page (the top) when the added history entry goes.
let restorationBefore: History["scrollRestoration"] | null = null;
let restorationTimer: ReturnType<typeof setTimeout> | undefined;
function useManualScrollRestoration() {
  useEffect(() => {
    clearTimeout(restorationTimer);
    if (restorationBefore === null) restorationBefore = window.history.scrollRestoration ?? "auto";
    window.history.scrollRestoration = "manual";
    return () => {
      restorationTimer = setTimeout(() => {
        if (restorationBefore !== null) window.history.scrollRestoration = restorationBefore;
        restorationBefore = null;
      }, 500);
    };
  }, []);
}

function asPlace(state: PlayerState): Place {
  // A video not started on the page keeps its own play or pause if the viewer is closed before it plays.
  return { ...state, playing: state.playing ? true : state.fresh ? undefined : false, ended: false };
}

export default function MediaViewer({ items, startKey, revealed, onRevealChange, owner, label = "Media viewer", onClose }: Props) {
  const [key, setKey] = useState(startKey);
  const [loaded, setLoaded] = useState<Record<string, "ready" | "failed">>({});
  const [attempts, setAttempts] = useState<Record<string, number>>({});
  const [drag, setDrag] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const coverRef = useRef<HTMLButtonElement>(null);
  const hideRef = useRef<HTMLButtonElement>(null);
  const moveFocus = useRef<"hide" | "cover" | null>(null);
  const touch = useRef<{ x: number; y: number; sideways: boolean | null } | null>(null);
  const [opener] = useState(() => document.activeElement as HTMLElement | null);
  // Read before anything is paused: what each of this post's videos was doing on the page.
  const [initial] = useState(() => {
    const found = new Map<string, Place>();
    for (const item of items) {
      const state = playerHandle(item.player?.() ?? null)?.read();
      if (state) found.set(item.key, asPlace(state));
    }
    return found;
  });
  const places = useRef(new Map(initial));
  const seen = useRef(new Set<string>([startKey]));

  const found = items.findIndex((item) => item.key === key);
  const index = found < 0 ? 0 : found;
  const current = items[index];
  const covered = Boolean(current?.sensitive && !revealed?.has(current.key));
  const failed = current ? loaded[current.key] === "failed" : false;
  const attempt = current ? (attempts[current.key] ?? 0) : 0;

  const currentVideo = () =>
    dialogRef.current?.querySelector<HTMLVideoElement>('[data-viewer-current="true"] video') ?? null;

  // Remember where the video on screen is, before leaving it.
  function keep() {
    if (!current) return;
    seen.current.add(current.key);
    const video = currentVideo();
    const state = playerHandle(video)?.read();
    // A viewer video that never started has nothing to hand back.
    if (!video || !state || (state.fresh && !video.ended)) return;
    places.current.set(current.key, { ...state, ended: video.ended });
  }

  const closed = useRef(false);
  const closeNow = useRef<() => void>(() => undefined);
  closeNow.current = () => {
    if (closed.current) return;
    closed.current = true;
    keep();
    for (const item of items) {
      const place = places.current.get(item.key);
      if (!place || !seen.current.has(item.key)) continue;
      playerHandle(item.player?.() ?? null)?.giveBack({
        time: place.time,
        muted: place.muted,
        ended: place.ended,
        playing: item.key === startKey ? place.playing : undefined,
      });
    }
    onClose();
  };
  const close = useCallback(() => closeNow.current(), []);

  function go(delta: number) {
    const next = items[index + delta];
    if (!next) return;
    keep();
    setKey(next.key);
  }
  const goRef = useRef(go);
  goRef.current = go;

  usePageScrollLock(true);
  useManualScrollRestoration();
  useSheetHistoryEntry(true, close);

  useEffect(() => holdInlinePlayback(), []);

  useEffect(() => {
    const page = document.getElementById("root");
    page?.setAttribute("inert", "");
    document.body.classList.add("media-viewer-open");
    backRef.current?.focus();
    return () => {
      page?.removeAttribute("inert");
      document.body.classList.remove("media-viewer-open");
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [opener]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      // The general report dialog (opened from the daily-limit sheet) handles its own keys.
      if (target?.closest?.(".report-dialog, .report-dialog-overlay")) return;
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }
      if (event.defaultPrevented || target?.closest?.('input, textarea, select, [role="slider"]')) return;
      if (event.key === "ArrowLeft") goRef.current(-1);
      if (event.key === "ArrowRight") goRef.current(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  useEffect(() => {
    if (items.length === 0) close();
  }, [items.length, close]);

  // An arrow that has just been removed (first or last file) must not drop the focus to the page behind.
  useEffect(() => {
    const active = document.activeElement;
    if (!active || active === document.body) backRef.current?.focus();
  }, [index]);

  useEffect(() => {
    if (moveFocus.current === "hide") hideRef.current?.focus();
    if (moveFocus.current === "cover") coverRef.current?.focus();
    moveFocus.current = null;
  }, [covered]);

  useEffect(() => {
    const holder = owner?.();
    const video = currentVideo();
    if (!holder || !video || covered) return;
    setViewerVideo(holder, video);
    return () => setViewerVideo(holder, null);
    // `owner` only looks an element up; the video on screen changes with these.
  }, [current?.key, attempt, covered, failed]);

  function onTouchStart(event: ReactTouchEvent) {
    const zoomed = (window.visualViewport?.scale ?? 1) > 1.01;
    const onControl = (event.target as HTMLElement).closest(".vp__bar, .vp__mute, .sensitive__hide");
    touch.current =
      event.touches.length === 1 && !zoomed && !onControl
        ? { x: event.touches[0].clientX, y: event.touches[0].clientY, sideways: null }
        : null;
  }
  function onTouchMove(event: ReactTouchEvent) {
    const start = touch.current;
    if (!start) return;
    if (event.touches.length !== 1) {
      touch.current = null;
      setDrag(null);
      return;
    }
    const dx = event.touches[0].clientX - start.x;
    const dy = event.touches[0].clientY - start.y;
    if (start.sideways === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      start.sideways = Math.abs(dx) > Math.abs(dy);
    }
    if (!start.sideways) return;
    const atEnd = (dx > 0 && index === 0) || (dx < 0 && index === items.length - 1);
    setDrag(atEnd ? dx / 4 : dx);
  }
  function onTouchEnd(event: ReactTouchEvent) {
    const start = touch.current;
    touch.current = null;
    setDrag(null);
    const end = event.changedTouches[0];
    if (!start || !end) return;
    const dx = end.clientX - start.x;
    const dy = end.clientY - start.y;
    if (Math.abs(dx) > SWIPE_DISTANCE && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
  }

  function media(item: ViewerItem, isCurrent: boolean) {
    const noun = item.kind === "video" ? "video" : "picture";
    const state = loaded[item.key];
    const tryNumber = attempts[item.key] ?? 0;
    const hidden = Boolean(item.sensitive && !revealed?.has(item.key));
    const mark = (next: "ready" | "failed") => () =>
      setLoaded((all) => (all[item.key] === next || all[item.key] === "failed" ? all : { ...all, [item.key]: next }));

    if (state === "failed") {
      return (
        <div className="media-viewer__failed">
          <p role="alert">Couldn’t load this {noun}</p>
          <button
            type="button"
            className="media-viewer__pill"
            onClick={() => {
              setAttempts((all) => ({ ...all, [item.key]: tryNumber + 1 }));
              setLoaded((all) => {
                const rest = { ...all };
                delete rest[item.key];
                return rest;
              });
            }}
          >
            Try again
          </button>
        </div>
      );
    }

    const place = places.current.get(item.key);
    return (
      <>
        <div className={`media-viewer__media media-viewer__media--${item.kind}${hidden ? " media-viewer__media--hidden" : ""}`}>
          {/* A blurred file can't be played, focused or read out. */}
          <div className="media-viewer__content" inert={hidden} aria-hidden={hidden ? true : undefined}>
            {item.kind === "image" ? (
              <img
                key={tryNumber}
                className="media-viewer__img"
                src={item.src}
                alt={item.label}
                draggable={false}
                onLoad={mark("ready")}
                onError={mark("failed")}
              />
            ) : isCurrent && !hidden ? (
              <VideoPlayer
                key={tryNumber}
                src={item.src}
                fill
                videoLabel={item.label}
                preload="auto"
                autoPlay={place ? place.playing === true || place.fresh : true}
                startAt={place && !place.fresh ? place.time : 0}
                startMuted={place?.muted ?? false}
                onLoadedData={mark("ready")}
                onLoadError={mark("failed")}
              />
            ) : (
              <video
                key={tryNumber}
                className="media-viewer__still"
                src={item.src.includes("#") ? item.src : `${item.src}#t=0.1`}
                preload="metadata"
                muted
                playsInline
                onLoadedData={mark("ready")}
                onError={mark("failed")}
              />
            )}
          </div>
          {isCurrent && hidden && state === "ready" && (
            <button
              ref={coverRef}
              type="button"
              className="sensitive__cover"
              aria-label={`Sensitive ${noun} hidden. Tap to view.`}
              onClick={() => {
                moveFocus.current = "hide";
                onRevealChange?.(item.key, true);
              }}
            >
              <img className="sensitive__cover-icon sn-ink-icon" src={eyeOffIcon} alt="" width={22} height={22} />
              <span className="sensitive__cover-title">Sensitive content</span>
              <span className="sensitive__cover-hint">Tap to view</span>
            </button>
          )}
          {isCurrent && item.sensitive && !hidden && (
            <button
              ref={hideRef}
              type="button"
              className="sensitive__hide media-viewer__hide"
              onClick={() => {
                keep();
                moveFocus.current = "cover";
                onRevealChange?.(item.key, false);
              }}
            >
              <img className="sn-ink-icon" src={eyeOffIcon} alt="" width={14} height={14} />
              Hide
            </button>
          )}
        </div>
        {isCurrent && !state && (
          <p className="media-viewer__loading" role="status">
            Loading…
          </p>
        )}
      </>
    );
  }

  if (!current) return null;

  return createPortal(
    <div ref={dialogRef} className="media-viewer" role="dialog" aria-modal="true" aria-label={label}>
      <div
        className="media-viewer__stage"
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={() => {
          touch.current = null;
          setDrag(null);
        }}
      >
        {items.map((item, i) =>
          Math.abs(i - index) > 1 ? null : (
            <div
              key={item.key}
              className={`media-viewer__slide${drag === null ? " media-viewer__slide--settling" : ""}`}
              data-viewer-current={i === index ? "true" : "false"}
              style={{ transform: `translateX(calc(${(i - index) * 100}% + ${drag ?? 0}px))` }}
              inert={i !== index}
              aria-hidden={i !== index ? true : undefined}
            >
              {media(item, i === index)}
            </div>
          ),
        )}
      </div>

      <button ref={backRef} type="button" className="media-viewer__pill media-viewer__back" onClick={close}>
        <span aria-hidden="true">←</span> Back
      </button>
      {items.length > 1 && (
        <p className="media-viewer__count" aria-live="polite">
          {index + 1} of {items.length}
        </p>
      )}
      {index > 0 && (
        <button type="button" className="media-viewer__arrow media-viewer__arrow--previous" aria-label="Previous" onClick={() => go(-1)}>
          <span aria-hidden="true">‹</span>
        </button>
      )}
      {index < items.length - 1 && (
        <button type="button" className="media-viewer__arrow media-viewer__arrow--next" aria-label="Next" onClick={() => go(1)}>
          <span aria-hidden="true">›</span>
        </button>
      )}
      {current.report && (
        <div className="media-viewer__report" key={current.key}>
          {current.report}
        </div>
      )}
    </div>,
    document.body,
  );
}
