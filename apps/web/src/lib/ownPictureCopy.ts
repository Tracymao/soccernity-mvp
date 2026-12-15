// The signed-in person's OWN approved picture, as the app-shell header's profile copy holds it (Decision Log #933).
//
// The header already loads the person's profile once and keeps it current (the #928 signal updates that copy when
// the picture changes). The post box and the Final-week upload box draw the same person's picture, so they read it
// from here instead of making another request: the Header publishes its copy, they subscribe. Nothing in the
// picture upload, polling or the #928 signal changes.
//
// ONE rule, shared with the header avatar (HeaderAvatarFace): only an APPROVED picture is ever drawn; a pending,
// rejected or missing one, or a profile that has not loaded, is `null` and the default avatar shows.
import { useSyncExternalStore } from "react";
import type { ProfileImage } from "../api/users";

/** The picture URL to draw for the signed-in person, or null. The header avatar and the post box both use this. */
export function approvedPictureUrl(avatar: ProfileImage | null | undefined): string | null {
  return avatar && avatar.status === "approved" && avatar.url ? avatar.url : null;
}

let current: string | null = null;
const listeners = new Set<() => void>();

/** Called by the Header with its own profile copy (null while loading, when signed out, or on unmount). */
export function publishOwnPicture(avatar: ProfileImage | null | undefined): void {
  const next = approvedPictureUrl(avatar);
  if (next === current) return;
  current = next;
  for (const listener of Array.from(listeners)) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The signed-in person's own approved picture URL (from the header's copy), or null. */
export function useOwnPictureUrl(): string | null {
  return useSyncExternalStore(subscribe, () => current, () => null);
}
