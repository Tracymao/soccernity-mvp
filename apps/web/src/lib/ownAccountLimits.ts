// What the signed-in person's OWN account can't do yet, read from the app-shell header's profile copy, so no screen makes a
// request of its own (the same way as lib/ownPictureCopy.ts). Screens use it to leave out buttons that would only be
// refused, and to explain before someone writes.
//
// This is a courtesy, never the protection: the server refuses these actions whatever the screen shows. Until the profile
// has loaded (or if it can't be) nothing is hidden.
import { useSyncExternalStore } from "react";
import type { UserProfile } from "../api/users";
import { isAtLeast16 } from "./age";

export interface OwnAccountLimits {
  /** Direct messages, Bants and starting a Community Group are off at this age. Never say why on screen (lib/under16.ts). */
  under16: boolean;
  /** A guardian has not approved the account (or has refused, or taken approval back). */
  awaitingGuardian: boolean;
}

const NO_LIMITS: OwnAccountLimits = { under16: false, awaitingGuardian: false };

let current: OwnAccountLimits = NO_LIMITS;
const listeners = new Set<() => void>();

function set(next: OwnAccountLimits): void {
  if (next.under16 === current.under16 && next.awaitingGuardian === current.awaitingGuardian) return;
  current = next;
  for (const listener of Array.from(listeners)) listener();
}

/** Called by the Header with its own profile copy (null while loading, when signed out, or on unmount). */
export function publishOwnAccountLimits(
  profile: Pick<UserProfile, "isMinor" | "dateOfBirth" | "nextStep"> | null | undefined,
): void {
  set(
    profile
      ? {
          under16: profile.isMinor === true && Boolean(profile.dateOfBirth) && !isAtLeast16(profile.dateOfBirth),
          awaitingGuardian: profile.nextStep === "restricted_pending",
        }
      : NO_LIMITS,
  );
}

/** The guardian page has just read the real status, which can be newer than the header's copy. */
export function publishGuardianApproved(): void {
  set({ ...current, awaitingGuardian: false });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useOwnAccountLimits(): OwnAccountLimits {
  return useSyncExternalStore(subscribe, () => current, () => NO_LIMITS);
}
