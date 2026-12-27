// A tiny in-app signal: "the signed-in person's OWN profile picture changed" (Decision Log #928).
//
// ProfilePage learns about every picture change (upload, replace, remove, and the approved or rejected result
// of the automatic check) and emits it here; the app-shell Header subscribes and updates its own copy of the
// person's avatar, so the header follows without a reload and without another request.
//
// The signal carries the new avatar value itself (a ProfileImage, or null for none), never a request to
// re-fetch. It is only ever the signed-in person's own picture: the only emitter is ProfilePage, which shows
// the signed-in person's own profile (it loads getUser(token, decoded.sub)). Never emit another user's picture.
//
// A plain module-level listener set: no dependency, no window event, nothing to type-augment. With no listener
// (no Header mounted, e.g. Create Profile before sign-in is complete) emit does nothing and does not throw.
import type { ProfileImage } from "../api/users";

export type OwnAvatarListener = (avatar: ProfileImage | null) => void;

const listeners = new Set<OwnAvatarListener>();

/** Subscribe to own-avatar changes. Returns the function that unsubscribes. */
export function subscribeOwnAvatar(listener: OwnAvatarListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Announce the signed-in person's own new avatar (null = no picture). Safe with no subscriber. */
export function emitOwnAvatar(avatar: ProfileImage | null): void {
  // Copy first: a listener that unsubscribes while being called must not disturb the loop.
  for (const listener of Array.from(listeners)) listener(avatar);
}
