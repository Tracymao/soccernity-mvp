// A33-A. "Welcome back. Your account deletion is cancelled and everything is as you left it."
//
// Set once, by the sign-in whose answer says `deletionCancelled` (LoginPage's finishSignIn, which both the password-only and
// the two-factor path end in). It lives in this module's memory only: not in storage, not in the URL, not on the server. A
// reload starts with it off, the next sign-in sets or clears it from its own answer, and the end of the session clears it, so
// it can never come back for a later sign-in or a different person.
// This file imports nothing from session.ts (session.ts calls clearDeletionCancelledNotice), so there is no import cycle.
import { useSyncExternalStore } from "react";

let shown = false;
const listeners = new Set<() => void>();

function set(next: boolean): void {
  if (shown === next) return;
  shown = next;
  for (const listener of [...listeners]) listener();
}

/** Called by a sign-in with what its answer said: true shows the banner, anything else makes sure it is off. */
export function setDeletionCancelledNotice(value: boolean): void {
  set(value === true);
}

/** The Close button, the end of the session. */
export function clearDeletionCancelledNotice(): void {
  set(false);
}

export function useDeletionCancelledNotice(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => shown,
    () => false,
  );
}

/** Test-only. */
export function __resetDeletionCancelledNoticeForTests(): void {
  shown = false;
  listeners.clear();
}
