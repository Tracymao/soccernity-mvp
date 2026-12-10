// Page loader (Decision Log #581): code-only.
// A soft enter animation on the page area whenever the path changes. It
// restarts a CSS class instead of keying on the location, so pages that stay
// mounted across a parameter change keep their state.

import { useLayoutEffect, useRef, type AnimationEvent } from "react";
import { useLocation } from "react-router";
import "./loading.css";
import { prefersReducedMotionNow } from "../../lib/accessibilityPrefs";

const CLASS = "sn-page-arrive";

// Decision Log #833. A navigation runs as a view transition or as the arrival fade, never both.
// The links opt in only where `supportsViewTransitions()` is true, and the hook below skips the
// fade only while the browser reports an active view transition, so the two cannot disagree.
export function supportsViewTransitions(): boolean {
  try {
    if (typeof document === "undefined" || typeof document.startViewTransition !== "function") return false;
    if (!CSS.supports("selector(:active-view-transition)")) return false;
    return !prefersReducedMotionNow();
  } catch {
    return false;
  }
}

/** Spread onto the header, drawer and footer links (and nowhere else). */
export function topLevelLinkProps(): { viewTransition?: true } {
  return supportsViewTransitions() ? { viewTransition: true } : {};
}

// react-router replays a view transition in reverse on browser back/forward when the same pair of pages
// was reached by an opted-in link. Decision Log #833 says back and forward never animate, so a popstate
// marks <html> and viewTransitions.css names nothing while the mark is there; the hook below
// clears the mark and lets the arrival fade run, as it did before.
const POP_ATTR = "data-sn-pop";
if (typeof window !== "undefined") {
  window.addEventListener("popstate", () => document.documentElement.setAttribute(POP_ATTR, ""), true);
}

function viewTransitionActive(): boolean {
  try {
    return document.documentElement.matches(":active-view-transition");
  } catch {
    return false;
  }
}

export function usePageArrival() {
  const ref = useRef<HTMLElement>(null);
  const { pathname } = useLocation();

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.classList.remove(CLASS);
    // The router commits the new page inside the view transition's callback, so this
    // check runs while it is still active.
    const popped = element.ownerDocument.documentElement.hasAttribute(POP_ATTR);
    element.ownerDocument.documentElement.removeAttribute(POP_ATTR);
    if (viewTransitionActive() && !popped) return;
    // Reduce motion (device or the setting on this device): the page simply appears.
    if (prefersReducedMotionNow()) return;
    void element.offsetWidth; // forces a reflow so the animation restarts
    element.classList.add(CLASS);
  }, [pathname]);

  // The class is removed when done, so no transform lingers on the page area
  // (it would change how fixed-position children are placed).
  const onAnimationEnd = (event: AnimationEvent<HTMLElement>) => {
    if (event.target === event.currentTarget) event.currentTarget.classList.remove(CLASS);
  };

  return { ref, onAnimationEnd };
}
