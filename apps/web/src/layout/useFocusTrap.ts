// A small focus trap for the navigation drawer (Decision Log #772). No dependency.
//
// While `active`:
//   - on mount the element that had focus is remembered and focus moves to `initialFocus` (a selector inside
//     the container; the first focusable element when it matches nothing);
//   - Tab and Shift+Tab cycle among the container's focusable elements;
//   - focus that lands outside the container by any other route (a click on the page, a script) is pulled back;
//   - on unmount focus returns to the remembered element if it is still in the document (a signed-out header
//     has no avatar any more, so there is nothing to return to, and that is fine).
import { useEffect, type RefObject } from "react";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function focusableIn(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => !el.hasAttribute("inert") && el.getAttribute("aria-hidden") !== "true",
  );
}

export function useFocusTrap(containerRef: RefObject<HTMLElement | null>, initialFocus: string, active = true): void {
  useEffect(() => {
    const container = containerRef.current;
    if (!active || !container) return;

    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const first = container.querySelector<HTMLElement>(initialFocus) ?? focusableIn(container)[0];
    first?.focus({ preventScroll: true });

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Tab" || !container) return;
      const stops = focusableIn(container);
      if (stops.length === 0) {
        event.preventDefault();
        return;
      }
      const firstStop = stops[0];
      const lastStop = stops[stops.length - 1];
      const current = document.activeElement;
      if (event.shiftKey && (current === firstStop || !container.contains(current))) {
        event.preventDefault();
        lastStop.focus();
      } else if (!event.shiftKey && (current === lastStop || !container.contains(current))) {
        event.preventDefault();
        firstStop.focus();
      }
    }

    function onFocusIn(event: FocusEvent) {
      if (!container || container.contains(event.target as Node)) return;
      (focusableIn(container)[0] ?? container).focus({ preventScroll: true });
    }

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("focusin", onFocusIn);
      if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [containerRef, initialFocus, active]);
}
