// Open / collapsed state of the floating Messages window on the Community page (Decision Log #885).
//
// Two controls drive it from different parts of the tree: the Messages bar (inside CommunityMessages) and the
// header's messages icon (layout/Header.tsx). A tiny external store keeps them in step without lifting state
// through the router outlet.
//
//   - `hostMounted` is true only while CommunityMessages is rendering its desktop window (Community page, wider
//     than 820px). The header icon is a toggle button (aria-pressed) exactly then; everywhere else it stays the
//     link to /messages.
//   - `open` is false by default (collapsed) and is reset when the host unmounts, so every visit to Community
//     starts collapsed.
//   - `opener` is the control that last opened the window, so Escape can return focus to it.
import { useSyncExternalStore } from "react";

export interface MessagesWindowState {
  hostMounted: boolean;
  open: boolean;
}

let state: MessagesWindowState = { hostMounted: false, open: false };
let opener: HTMLElement | null = null;
const listeners = new Set<() => void>();

function set(next: Partial<MessagesWindowState>) {
  const merged = { ...state, ...next };
  if (merged.hostMounted === state.hostMounted && merged.open === state.open) return;
  state = merged;
  for (const listener of [...listeners]) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useMessagesWindow(): MessagesWindowState {
  return useSyncExternalStore(subscribe, () => state, () => state);
}

/** Called by the desktop window while it is mounted; the returned function undoes it. */
export function registerMessagesHost(): () => void {
  set({ hostMounted: true });
  return () => {
    opener = null;
    set({ hostMounted: false, open: false });
  };
}

/** Toggle from a control; that control becomes the one Escape returns focus to when the window opens. */
export function toggleMessagesWindow(from: HTMLElement | null): void {
  if (!state.open) opener = from;
  set({ open: !state.open });
}

export function collapseMessagesWindow(): void {
  set({ open: false });
}

export function getMessagesOpener(): HTMLElement | null {
  return opener;
}
