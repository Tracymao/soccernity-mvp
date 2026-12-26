// Decision Log #991 -- a sign-out the server has not confirmed yet.
//
// Set the moment a person signs out; cleared when POST /auth/logout answers, or by a new sign-in. While it is set this
// browser does not renew a session, and sends the sign-out again instead (lib/silentRefresh.ts). One localStorage key,
// shared by every tab. It holds no token and nothing about the person. Where storage is unavailable it does nothing.
export const SIGN_OUT_PENDING_KEY = "sn_signout_pending";

export function markSignOutPending(): void {
  try {
    window.localStorage.setItem(SIGN_OUT_PENDING_KEY, "1");
  } catch {
    /* storage unavailable: sign-out still happens */
  }
}

export function clearSignOutPending(): void {
  try {
    window.localStorage.removeItem(SIGN_OUT_PENDING_KEY);
  } catch {
    /* ignore */
  }
}

export function isSignOutPending(): boolean {
  try {
    return window.localStorage.getItem(SIGN_OUT_PENDING_KEY) !== null;
  } catch {
    return false;
  }
}
