// Tells every Follow button for one person about a change made by another button, so a profile's header and that
// person's posts never disagree ("Requested" at the top, "Follow" on each post). In memory only: a fresh page load reads
// the state from the server again.
import type { FollowState } from "./useFollowToggle";

type Listener = (userId: string, state: FollowState) => void;

const listeners = new Set<Listener>();

export function announceFollowState(userId: string, state: FollowState): void {
  for (const listener of [...listeners]) listener(userId, state);
}

/** Returns the function that stops listening. */
export function onFollowState(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
