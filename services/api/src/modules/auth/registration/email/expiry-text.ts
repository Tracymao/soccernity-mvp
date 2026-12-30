// How long a single-use link lives, in the words an email uses: whole hours as "1 hour" or "2 hours", anything
// else in minutes ("90 minutes"). Shared by the staff and the account "set a new password" emails.
export function expiryText(minutes: number): string {
  if (minutes % 60 === 0) return `${minutes / 60} hour${minutes === 60 ? '' : 's'}`;
  return `${minutes} minute${minutes === 1 ? '' : 's'}`;
}
