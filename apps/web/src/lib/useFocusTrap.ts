// One focus trap for every modal surface (Decision Log #795). It replaces the two copies that grew apart:
// layout/useFocusTrap.ts (the navigation drawer, #772) and pages/settings/useFocusTrap.ts (the Blocked users
// "Unblock" dialog, #776). No dependency.
//
// While `active` (default true):
//   - on activation the element that had focus is remembered, and focus moves to `initialFocus` (a CSS selector
//     inside the container, or a function returning an element); when that gives nothing, to the first focusable
//     element; when there is none, to the container itself (give it tabIndex={-1});
//   - Tab and Shift+Tab cycle among the container's focusable elements; with nothing focusable, focus stays on
//     the container; Shift+Tab from the container itself (a busy dialog parks focus there) goes to the last stop;
//   - focus that lands outside the container by any other route (a click on the page, a script) is pulled back
//     (`pullBack`, default true);
//   - Escape calls `onEscape` when one is given (the caller decides whether it may close, e.g. not while a
//     request runs); with none given, Escape is left alone (the drawer handles Escape itself).
// When it turns inactive or unmounts, focus goes to `returnTarget()` if one is given and that element is still in
// the page; with no `returnTarget`, to the element remembered on activation if it is still in the page (a
// signed-out header has no avatar any more, so there may be nothing to return to); otherwise to
// `fallbackTarget()`.
//
// The options are read at call time (a ref), so a caller may pass fresh arrows every render without the trap
// restarting; only `active` (and the container ref) restart it.
import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

export function focusableIn(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => !el.hidden && !el.hasAttribute("inert") && el.getAttribute("aria-hidden") !== "true",
  );
}

type Target = () => HTMLElement | null | undefined;

export interface FocusTrapOptions {
  containerRef: RefObject<HTMLElement | null>;
  /** Default true. */
  active?: boolean;
  /** What to focus on open: a selector inside the container, or a function (the safer default, e.g. Cancel). */
  initialFocus?: string | Target;
  /** Called on Escape. When omitted, Escape is not handled here. */
  onEscape?: () => void;
  /** The element that opened the trap. Used on close if it is still in the page. */
  returnTarget?: Target;
  /** Where focus goes on close when neither the return target nor the remembered element is in the page. */
  fallbackTarget?: Target;
  /** Pull focus back when it lands outside the container. Default true. */
  pullBack?: boolean;
  /** Pass `{ preventScroll }` to every focus() call. Default true; a dialog that wants the browser's own
   * scroll-into-view on return passes false. */
  preventScroll?: boolean;
}

export function useFocusTrap(options: FocusTrapOptions): void {
  const latest = useRef(options);
  latest.current = options;
  const { active = true, containerRef } = options;

  useEffect(() => {
    if (!active) return;
    const container = containerRef.current;
    if (!container) return;

    const focusOptions = () => ({ preventScroll: latest.current.preventScroll ?? true });
    const remembered = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const initial = latest.current.initialFocus;
    const preferred = typeof initial === "function" ? initial() : initial ? container.querySelector<HTMLElement>(initial) : null;
    (preferred ?? focusableIn(container)[0] ?? container).focus(focusOptions());

    function onKeyDown(event: KeyboardEvent) {
      const root = containerRef.current;
      if (!root) return;
      if (event.key === "Escape") {
        const onEscape = latest.current.onEscape;
        if (!onEscape) return;
        event.preventDefault();
        onEscape();
        return;
      }
      if (event.key !== "Tab") return;
      const stops = focusableIn(root);
      if (stops.length === 0) {
        event.preventDefault();
        root.focus(focusOptions());
        return;
      }
      const firstStop = stops[0];
      const lastStop = stops[stops.length - 1];
      const current = document.activeElement;
      if (event.shiftKey && (current === firstStop || current === root || !root.contains(current))) {
        event.preventDefault();
        lastStop.focus(focusOptions());
      } else if (!event.shiftKey && (current === lastStop || !root.contains(current))) {
        event.preventDefault();
        firstStop.focus(focusOptions());
      }
    }

    function onFocusIn(event: FocusEvent) {
      const root = containerRef.current;
      if (!root || latest.current.pullBack === false || root.contains(event.target as Node)) return;
      (focusableIn(root)[0] ?? root).focus(focusOptions());
    }

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("focusin", onFocusIn);
      const { returnTarget, fallbackTarget } = latest.current;
      const opener = returnTarget ? returnTarget() : remembered;
      const target = opener && opener.isConnected ? opener : fallbackTarget?.();
      target?.focus(focusOptions());
    };
  }, [active, containerRef]);
}
