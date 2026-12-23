// The note the sign-in page shows right after a person asks for their account to be deleted.
//
// The 30 days and "signing in cancels it" are the API's rules (the deletion sweep's grace period, and sign-in
// cancelling a wait the person started). One case differs: a child whose guardian has not approved yet cannot
// cancel by signing in unless the guardian approves during the 30 days, so the note is not shown to them and the
// Delete Account page says so.
import { getUser } from "../api/users";
import { decodeAccessToken } from "./session";

export const DELETION_SCHEDULED_NOTE =
  "Your account is scheduled for deletion in 30 days. Sign in before then to cancel it.";

/** Router state for /login that asks for the note. */
export const DELETION_NOTE_STATE = { deletionRequested: true } as const;

/**
 * Whether signing in would cancel the deletion this person is about to ask for: true, false (a child whose guardian
 * has not approved) or null when their profile could not be read. Call BEFORE the delete request (the session ends
 * with it). Show the note only on true.
 */
export async function signInCancelsDeletion(accessToken: string): Promise<boolean | null> {
  const userId = decodeAccessToken(accessToken)?.sub;
  if (!userId) return null;
  try {
    return (await getUser(accessToken, userId)).nextStep !== "restricted_pending";
  } catch {
    return null;
  }
}
