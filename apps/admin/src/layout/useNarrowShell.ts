// Is the window narrower than the Admin Console's collapse point? (TRN-4F3, from the TRN-4F2 frames 22b to 22q; Decision Log #810 line 4,
// a DEFAULT the founder may veto: below 1024 wide the 260px sidebar becomes a Menu button.) One query, read once at the first render so
// the right layout is drawn straight away, and followed when the window is resized. Where `matchMedia` does not exist (a test
// environment) the answer is "not narrow", so the full shell is drawn.
import { useSyncExternalStore } from "react";

/** The one breakpoint. The tablet frames (820) and the narrow frames (640) are both under it; the desktop frames (1440) are not. */
export const NARROW_SHELL_QUERY = "(max-width: 1023px)";

const hasMatchMedia = () => typeof window !== "undefined" && typeof window.matchMedia === "function";

function subscribe(onChange: () => void): () => void {
  if (!hasMatchMedia()) return () => {};
  const query = window.matchMedia(NARROW_SHELL_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

const snapshot = (): boolean => (hasMatchMedia() ? window.matchMedia(NARROW_SHELL_QUERY).matches : false);

export function useNarrowShell(): boolean {
  return useSyncExternalStore(subscribe, snapshot, () => false);
}
