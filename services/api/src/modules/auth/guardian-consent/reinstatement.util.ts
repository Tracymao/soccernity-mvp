import { GRACE_PERIOD_DAYS } from '../../account-deletion/account-deletion-sweep.service';
import { computeIsMinor } from '../registration/age.util';

// CH-H34: THE rule for "may this guardian bring this account back?". Every reinstatement entry point (link
// request, link check, summary, card step, confirm) asks it, so they cannot drift. Fails closed: anything
// missing or unexpected means no.

export const REINSTATEMENT_PAGE_PATH = '/guardian-consent/reinstate';
export const REINSTATEMENT_UNAVAILABLE_MESSAGE =
  'This account can no longer be reinstated. [COPY PENDING LEGAL REVIEW]';

export interface ReinstatementGuardian {
  consentStatus: string;
  consentDeclineSource: string | null;
  refusalDeletionAt: Date | null;
}

export interface ReinstatementUser {
  accountStatus: string;
  pendingDeletionAt: Date | null;
  isMinor: boolean;
}

export function reinstatementDeadline(pendingDeletionAt: Date): Date {
  return new Date(pendingDeletionAt.getTime() + GRACE_PERIOD_DAYS * 24 * 60 * 60 * 1000);
}

export function isReinstatable(
  guardian: ReinstatementGuardian,
  user: ReinstatementUser | null,
  now: Date = new Date(),
): boolean {
  return Boolean(
    user &&
      guardian.consentStatus === 'declined' &&
      // decline, withdrawal or expiry: the only three values the column can hold.
      guardian.consentDeclineSource &&
      guardian.refusalDeletionAt &&
      user.accountStatus === 'pending_deletion' &&
      user.pendingDeletionAt &&
      // The deletion clock running now is the one the refusal started.
      user.pendingDeletionAt.getTime() === guardian.refusalDeletionAt.getTime() &&
      reinstatementDeadline(user.pendingDeletionAt).getTime() > now.getTime() &&
      user.isMinor,
  );
}

// The isMinor flag is refreshed by a daily sweep, so a birthday since the last run is checked from the date of
// birth too. `decrypt` throwing, or no date of birth, means no.
export function isStillUnder18(
  encryptedDob: string | null,
  decrypt: (value: string) => Date,
  now: Date = new Date(),
): boolean {
  if (!encryptedDob) return false;
  try {
    return computeIsMinor(decrypt(encryptedDob), now);
  } catch {
    return false;
  }
}
