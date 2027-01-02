// Which account turned push on in THIS browser. A push subscription belongs to the browser, not to a tab or a
// sign-in, so it can outlive the session that made it (the session expired with no tab open, or a tab opened before
// that sign-in is used to sign in as someone else). This is how the next sign-in knows the alerts are not theirs
// (lib/session.ts). Holds the account id only: no token, name or address. Removed when the subscription is.

const KEY = "sn_push_owner";

export function rememberPushOwner(accountId: string): void {
  try {
    window.localStorage.setItem(KEY, accountId);
  } catch {
    /* storage unavailable: a switch is still caught by a tab that holds the earlier account's session */
  }
}

export function readPushOwner(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function forgetPushOwner(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
