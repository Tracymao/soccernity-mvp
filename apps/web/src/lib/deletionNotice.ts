// The note the sign-in page shows right after a person asks for their account to be deleted.
//
// The 30 days is the deletion sweep's grace period. Whether signing in would cancel the wait comes from the API's delete
// answers (cancelBySignIn: the rule sign-in itself applies), and only then does the note say so.
//
// signInCancelsDeletion is for the one screen that speaks BEFORE the request: the Delete Account page.
import { getUser } from "../api/users";
import { decodeAccessToken } from "./session";

export const DELETION_SCHEDULED_NOTE = "Your account is scheduled for deletion in 30 days.";
const CANCEL_BY_SIGNING_IN = "Sign in before then to cancel it.";

export function deletionNote(cancelBySignIn: boolean): string {
  return cancelBySignIn ? `${DELETION_SCHEDULED_NOTE} ${CANCEL_BY_SIGNING_IN}` : DELETION_SCHEDULED_NOTE;
}

/** Router state for /login that asks for the note. */
export function deletionNoteState(cancelBySignIn: boolean) {
  return { deletionRequested: true, cancelBySignIn };
}

/**
 * Whether signing in would cancel a deletion this person asked for now: true, false (a child whose guardian has not
 * approved) or null when their profile could not be read.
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
