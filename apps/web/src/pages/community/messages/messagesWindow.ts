// Open / collapsed state of the floating Messages window on the Community page (Decision Log #886, corrected by #891).
//
// The Messages bar (inside CommunityMessages) is the only control for the window. The header's messages icon is
// not part of it: it is always the link to /messages, on Community and on every other page (#891). The state is
// still a tiny external store so the bar, the window's own Collapse button and the Escape handler stay in step.
//
//   - `open` is false by default (collapsed) and is reset when the Community window unmounts, so every visit to
//     Community starts collapsed.
import { useSyncExternalStore } from "react";

export interface MessagesWindowState {
  open: boolean;
}

let state: MessagesWindowState = { open: false };
const listeners = new Set<() => void>();

function set(next: Partial<MessagesWindowState>) {
  const merged = { ...state, ...next };
  if (merged.open === state.open) return;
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

/** Called by the desktop window while it is mounted; the returned function collapses it again on unmount. */
export function registerMessagesHost(): () => void {
  return () => set({ open: false });
}

/** Toggle from the Messages bar. */
export function toggleMessagesWindow(): void {
  set({ open: !state.open });
}

export function collapseMessagesWindow(): void {
  set({ open: false });
}
