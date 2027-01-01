import { useEffect, useState } from "react";
import { followUser, unfollowUser, UsersApiError } from "../api/users";
import { announceFollowState, onFollowState } from "./followSignal";

// The one place a Follow button's state lives. Following someone under 18 as an adult is a request they approve, so a
// person is in one of three states with respect to another: not following, requested (waiting for the answer), or
// following. Pressing the button when "requested" cancels the request, like pressing "Following" unfollows.
// A server error is shown with the server's own words, so "You're following people too quickly. Please wait a
// little and try again." (429) reaches the person as written.
export type FollowState = "none" | "requested" | "following";

export function followStateFrom(flags: { following: boolean; requested?: boolean }): FollowState {
  if (flags.following) return "following";
  return flags.requested ? "requested" : "none";
}

export function followButtonLabel(state: FollowState): string {
  return state === "following" ? "Following" : state === "requested" ? "Requested" : "Follow";
}

export const FOLLOW_FALLBACK_ERROR = "Couldn't update that follow.";

export interface FollowToggle {
  state: FollowState;
  pending: boolean;
  error: string | null;
  toggle: () => Promise<FollowState | null>;
}

export function useFollowToggle(accessToken: string, userId: string, initial: FollowState = "none"): FollowToggle {
  const [state, setState] = useState<FollowState>(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Another button for the same person changed it (the profile header, another of their posts).
  useEffect(
    () =>
      onFollowState((changedId, next) => {
        if (changedId === userId) setState(next);
      }),
    [userId],
  );

  async function toggle(): Promise<FollowState | null> {
    if (pending) return null;
    setPending(true);
    setError(null);
    try {
      const result =
        state === "none" ? await followUser(accessToken, userId) : await unfollowUser(accessToken, userId);
      const next = followStateFrom(result);
      setState(next);
      announceFollowState(userId, next);
      return next;
    } catch (err) {
      setError(err instanceof UsersApiError ? err.message : FOLLOW_FALLBACK_ERROR);
      return null;
    } finally {
      setPending(false);
    }
  }

  return { state, pending, error, toggle };
}
