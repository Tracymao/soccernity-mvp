// CH-H43: the shell's "Back to top" arrow (Decision Log: see docs/web-shell-components.md).
//
// Mounted once in AppShell, after the page outlet. It shows once the person has scrolled more than
// 1.5 viewport heights, which is also the length rule: a page can only be scrolled that far if it is
// at least 2.5 viewports tall, so a short page never shows it. Routes that must never show it are in
// backToTopRoutes.ts. The scroll listener is passive and runs through requestAnimationFrame.
//
// CH-H46: the arrow YIELDS to a video's progress bar. While the arrow's box, grown by 8px, meets the touch area of a
// video player's bar (the 44px `.vp__bar` on touch screens, 24px otherwise), the arrow fades out and cannot be
// clicked or tabbed to; it comes back by itself once it is 16px clear. It never moves.
import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router";
import { useBackToTopSuppressed } from "./backToTopRoutes";
import { useBackToTopTarget } from "./scrollTarget";
import "../../styles/socialControls.css";
import "./BackToTop.css";
import { prefersReducedMotionNow as prefersReducedMotion } from "../../lib/accessibilityPrefs";

/** Show after scrolling more than this many viewport heights. */
export const BACK_TO_TOP_THRESHOLD_VIEWPORTS = 1.5;

/** The arrow hides when its box, grown by this many px, meets a video progress bar's touch area... */
export const BACK_TO_TOP_YIELD_MARGIN_PX = 8;
/** ...and shows again only when it is clear of the bar by this many px (hysteresis, so it cannot flicker). */
export const BACK_TO_TOP_RELEASE_MARGIN_PX = 16;
/** The video player's progress bar element: its own box is the drag area (VideoPlayer.css, `.vp__bar`). */
const VIDEO_BAR_SELECTOR = ".vp__bar";

const FOCUSABLE = "a[href], button, input, select, textarea, [tabindex]";

// True when `arrow`, grown by `margin` px on every side, meets the box of any video progress bar on the page. The
// bars are looked up on every call (a handful per screen, and the feed adds and removes videos), and a bar with no
// size (not rendered) is ignored.
function meetsVideoBar(arrow: DOMRect, margin: number): boolean {
  if (arrow.width === 0 || arrow.height === 0) return false;
  const left = arrow.left - margin;
  const right = arrow.right + margin;
  const top = arrow.top - margin;
  const bottom = arrow.bottom + margin;
  for (const bar of document.querySelectorAll<HTMLElement>(VIDEO_BAR_SELECTOR)) {
    const rect = bar.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    if (rect.right > left && rect.left < right && rect.bottom > top && rect.top < bottom) return true;
  }
  return false;
}

// Keyboard users must not lose their place: after scrolling, put focus on the page's main heading,
// else the main landmark, else the first focusable element in the site header.
function focusPageStart(): void {
  const main = document.getElementById("main");
  const target =
    // (not the off-screen stand-in heading: there the landmark is the better place to land)
    main?.querySelector<HTMLElement>("h1:not([data-fallback-heading])") ??
    main ??
    document.querySelector<HTMLElement>("header a[href], header button");
  if (!target) return;
  if (!target.matches(FOCUSABLE)) {
    target.setAttribute("tabindex", "-1");
    target.addEventListener("blur", () => target.removeAttribute("tabindex"), { once: true });
  }
  target.focus({ preventScroll: true });
}

export default function BackToTop() {
  const suppressed = useBackToTopSuppressed();
  const scroller = useBackToTopTarget();
  const { pathname } = useLocation();
  const [visible, setVisible] = useState(false);
  const [yielding, setYielding] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (suppressed) {
      setVisible(false);
      setYielding(false);
      return;
    }
    // A fresh effect (route change, new scroll target) starts clear; update() below re-measures at once.
    let isYielding = false;
    setYielding(false);
    const offset = () => (scroller ? scroller.scrollTop : window.scrollY);
    const viewport = () => (scroller ? scroller.clientHeight : window.innerHeight);
    let frame = 0;
    const update = () => {
      frame = 0;
      const far = offset() > BACK_TO_TOP_THRESHOLD_VIEWPORTS * viewport();
      setVisible(far);
      // Only worth measuring while the arrow could be showing.
      const rect = far ? buttonRef.current?.getBoundingClientRect() : undefined;
      const next = rect
        ? meetsVideoBar(rect, isYielding ? BACK_TO_TOP_RELEASE_MARGIN_PX : BACK_TO_TOP_YIELD_MARGIN_PX)
        : false;
      if (next !== isYielding) {
        isYielding = next;
        setYielding(next);
      }
    };
    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(update);
    };
    const source: HTMLElement | Window = scroller ?? window;
    source.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    update();
    return () => {
      source.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame !== 0) cancelAnimationFrame(frame);
    };
  }, [suppressed, scroller, pathname]);

  if (suppressed) return null;

  const handleClick = () => {
    const behavior: "auto" | "smooth" = prefersReducedMotion() ? "auto" : "smooth";
    if (scroller) scroller.scrollTo({ top: 0, behavior });
    else window.scrollTo({ top: 0, behavior });
    focusPageStart();
  };

  // Shown = scrolled far enough and not sitting over a video's progress bar.
  const shown = visible && !yielding;
  const className = ["sn-back-to-top", shown ? "sn-back-to-top--visible" : "", visible && yielding ? "sn-back-to-top--yielding" : ""]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      ref={buttonRef}
      type="button"
      className={className}
      aria-label="Back to top"
      aria-hidden={!shown}
      inert={!shown}
      data-visible={shown}
      onClick={handleClick}
    >
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
        <path d="M6 15l6-6 6 6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
