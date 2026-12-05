// CH-H43: the shell's "Back to top" arrow (Decision Log: see docs/web-shell-components.md).
//
// Mounted once in AppShell, after the page outlet. It shows once the person has scrolled more than
// 1.5 viewport heights, which is also the length rule: a page can only be scrolled that far if it is
// at least 2.5 viewports tall, so a short page never shows it. Routes that must never show it are in
// backToTopRoutes.ts. The scroll listener is passive and runs through requestAnimationFrame.
import { useEffect, useState } from "react";
import { useLocation } from "react-router";
import { useBackToTopSuppressed } from "./backToTopRoutes";
import { useBackToTopTarget } from "./scrollTarget";
import "./BackToTop.css";

/** Show after scrolling more than this many viewport heights. */
export const BACK_TO_TOP_THRESHOLD_VIEWPORTS = 1.5;

const FOCUSABLE = "a[href], button, input, select, textarea, [tabindex]";

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Keyboard users must not lose their place: after scrolling, put focus on the page's main heading,
// else the main landmark, else the first focusable element in the site header.
function focusPageStart(): void {
  const main = document.getElementById("main");
  const target =
    main?.querySelector<HTMLElement>("h1") ??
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

  useEffect(() => {
    if (suppressed) {
      setVisible(false);
      return;
    }
    const offset = () => (scroller ? scroller.scrollTop : window.scrollY);
    const viewport = () => (scroller ? scroller.clientHeight : window.innerHeight);
    let frame = 0;
    const update = () => {
      frame = 0;
      setVisible(offset() > BACK_TO_TOP_THRESHOLD_VIEWPORTS * viewport());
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

  return (
    <button
      type="button"
      className={visible ? "sn-back-to-top sn-back-to-top--visible" : "sn-back-to-top"}
      aria-label="Back to top"
      aria-hidden={!visible}
      inert={!visible}
      data-visible={visible}
      onClick={handleClick}
    >
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
        <path d="M6 15l6-6 6 6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
