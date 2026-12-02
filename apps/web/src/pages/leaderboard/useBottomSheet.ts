// Page-level behaviour of the Leaderboard's mobile bottom sheet (founder decision 2026-12-01): a scroll lock that
// holds on iOS, a sheet sized to the visible viewport above the on-screen keyboard, and a history entry so the
// Android Back button closes the sheet instead of leaving the page. No other component uses these yet.
import { useEffect, type RefObject } from "react";

// --- Scroll lock ---------------------------------------------------------------------------------------------
// `overflow: hidden` on body does not always hold on iOS, so the page is pinned with `position: fixed` and put
// back at the same scroll position on release. One shared lock with a counter: a second lock while one is held
// (a repeated or nested open) adds to the count and never re-reads the already-fixed body.
let lockCount = 0;
let saved: { scrollY: number; position: string; top: string; width: string; overflow: string } | null = null;

export function lockPageScroll(): () => void {
  const body = document.body;
  if (lockCount === 0) {
    saved = {
      scrollY: window.scrollY,
      position: body.style.position,
      top: body.style.top,
      width: body.style.width,
      overflow: body.style.overflow,
    };
    body.style.position = "fixed";
    body.style.top = `-${saved.scrollY}px`;
    body.style.width = "100%";
    body.style.overflow = "hidden";
  }
  lockCount += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    lockCount -= 1;
    if (lockCount > 0 || !saved) return;
    const was = saved;
    saved = null;
    body.style.position = was.position;
    body.style.top = was.top;
    body.style.width = was.width;
    body.style.overflow = was.overflow;
    window.scrollTo(0, was.scrollY);
  };
}

export function usePageScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    return lockPageScroll();
  }, [active]);
}

// --- Visible viewport ----------------------------------------------------------------------------------------
// With the on-screen keyboard up, the layout viewport (and `dvh`) keeps its full height while only the visual
// viewport shrinks, so a fixed sheet would sit behind the keyboard. These variables, set on the sheet's
// backdrop, follow the visual viewport; the CSS falls back to 80dvh and a full-screen backdrop without them.
export const SHEET_HEIGHT_VAR = "--lb-sheet-height";
export const SHEET_TOP_VAR = "--lb-sheet-top";
export const SHEET_VIEWPORT_HEIGHT_VAR = "--lb-sheet-viewport-height";

export function useVisualViewportSizing(active: boolean, target: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const vv = window.visualViewport;
    const el = target.current;
    if (!active || !vv || !el) return;
    const apply = () => {
      el.style.setProperty(SHEET_VIEWPORT_HEIGHT_VAR, `${vv.height}px`);
      el.style.setProperty(SHEET_TOP_VAR, `${vv.offsetTop}px`);
      el.style.setProperty(SHEET_HEIGHT_VAR, `${Math.round(vv.height * 0.8)}px`);
    };
    apply();
    vv.addEventListener("resize", apply);
    vv.addEventListener("scroll", apply);
    return () => {
      vv.removeEventListener("resize", apply);
      vv.removeEventListener("scroll", apply);
      el.style.removeProperty(SHEET_VIEWPORT_HEIGHT_VAR);
      el.style.removeProperty(SHEET_TOP_VAR);
      el.style.removeProperty(SHEET_HEIGHT_VAR);
    };
  }, [active, target]);
}

// --- Back button ---------------------------------------------------------------------------------------------
// Opening adds exactly one history entry, tagged with a marker. Back (a popstate that leaves the marked entry)
// calls `onBack` and the entry is already gone. Any other close removes the entry with one history.back(), but
// only while the marked entry is still the current one: if the app has since navigated on (a route change), the
// entry is left alone rather than undoing that navigation. The state already on the entry (the router's key and
// index) is carried onto the new one, so the router sees the same location when Back returns to it. The push is
// deferred one tick so a StrictMode mount-unmount-mount never pushes and pops in the same breath.
const MARKER = "lbClubSheet";

export function useSheetHistoryEntry(active: boolean, onBack: () => void): void {
  useEffect(() => {
    if (!active) return;
    const marker = `${Date.now()}-${Math.random()}`;
    let pushed = false;
    let popped = false;
    const timer = window.setTimeout(() => {
      const current = window.history.state;
      window.history.pushState({ ...(current && typeof current === "object" ? current : {}), [MARKER]: marker }, "");
      pushed = true;
    }, 0);
    const onPop = () => {
      if (!pushed || window.history.state?.[MARKER] === marker) return;
      popped = true;
      onBack();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("popstate", onPop);
      if (pushed && !popped && window.history.state?.[MARKER] === marker) window.history.back();
    };
    // `onBack` is only ever the sheet's own close(), which is stable in effect.
  }, [active]);
}
