// A small modal focus trap, written for the Blocked users "Unblock" dialog (Decision Log #776).
// While `active`:
//   - focus moves into the container on open: to `initialFocus()` if it returns an element, else the first
//     focusable one, else the container itself (give it tabIndex={-1});
//   - Tab and Shift+Tab stay inside the container (with nothing focusable, focus stays on the container);
//   - Escape calls `onEscape` (the caller decides whether it may close, e.g. not while a request runs).
// When it turns inactive (or unmounts) focus goes to `returnTarget()` if that element is still in the page,
// else to `fallbackTarget()`.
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
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => !el.hidden);
}

interface Options {
  active: boolean;
  containerRef: RefObject<HTMLElement | null>;
  /** The element to focus on open (the safer default, e.g. Cancel). */
  initialFocus?: () => HTMLElement | null | undefined;
  onEscape?: () => void;
  /** The element that opened the dialog. Used on close if it is still in the page. */
  returnTarget?: () => HTMLElement | null | undefined;
  /** Where focus goes on close when the opener is gone. */
  fallbackTarget?: () => HTMLElement | null | undefined;
}

export function useFocusTrap(options: Options): void {
  const latest = useRef(options);
  latest.current = options;
  const { active } = options;

  useEffect(() => {
    if (!active) return;
    const container = latest.current.containerRef.current;
    if (!container) return;

    const first = latest.current.initialFocus?.() ?? focusableIn(container)[0] ?? container;
    first.focus();

    function onKeyDown(event: KeyboardEvent) {
      const root = latest.current.containerRef.current;
      if (!root) return;
      if (event.key === "Escape") {
        event.preventDefault();
        latest.current.onEscape?.();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusableIn(root);
      if (items.length === 0) {
        event.preventDefault();
        root.focus();
        return;
      }
      const firstItem = items[0];
      const lastItem = items[items.length - 1];
      const current = document.activeElement;
      if (event.shiftKey && (current === firstItem || current === root || !root.contains(current))) {
        event.preventDefault();
        lastItem.focus();
      } else if (!event.shiftKey && (current === lastItem || !root.contains(current))) {
        event.preventDefault();
        firstItem.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      const opener = latest.current.returnTarget?.();
      const target = opener && opener.isConnected ? opener : latest.current.fallbackTarget?.();
      target?.focus();
    };
  }, [active]);
}
