import { DobEncryptionService } from '../../crypto/dob-encryption.service';
import { calculateAge } from '../auth/registration/age.util';

// TRN-3A. How old a person is ON A TOURNAMENT'S START DATE, and the earliest birth date that is still allowed.
// Both come from the account's encrypted date of birth and the tournament's own startDate and maxAgeYears; nothing here
// names a country, a band or a number. The stored User.isMinor flag is never used for eligibility (it says WHO gives
// consent, not whether a person may play).
//
// A date of birth or an age computed here is never returned by any route except as the single eligibility date
// ("you can play if you were born on or after X") on the player's own screen, and as the date of birth on the admin
// age-proof screen.

/**
 * calculateAge() reads local-time parts, while a stored date of birth and a @db.Date start date are midnight UTC. Both
 * are turned into the SAME calendar day at local midnight first, so the answer does not depend on the server's time
 * zone.
 */
function asLocalCalendarDay(d: Date): Date {
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/** Whole years old on `startDate`, by the project's own calculateAge. */
export function ageOnStartDate(dob: Date, startDate: Date): number {
  return calculateAge(asLocalCalendarDay(dob), asLocalCalendarDay(startDate));
}

/** The date of birth behind a stored (encrypted) value, or null when it is missing or cannot be read (fail closed). */
export function readDateOfBirth(stored: string | null | undefined, dobEncryption: DobEncryptionService): Date | null {
  if (!stored) return null;
  try {
    const dob = dobEncryption.decrypt(stored);
    return Number.isNaN(dob.getTime()) ? null : dob;
  } catch {
    // Nothing is logged: the value and the person are personal data.
    return null;
  }
}

/** True when the person is old enough or young enough on the start date. False when anything cannot be worked out. */
export function isEligibleByAge(
  dob: Date | null,
  tournament: { startDate: Date | null; maxAgeYears: number },
): boolean {
  if (!dob || !tournament.startDate) return false;
  const age = ageOnStartDate(dob, tournament.startDate);
  return Number.isFinite(age) && age <= tournament.maxAgeYears;
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * The earliest birth date (YYYY-MM-DD) from which a person is eligible: anyone born on or after it is `maxAgeYears` or
 * younger on `startDate`. UTC date arithmetic only. A person is `maxAgeYears + 1` on the start date exactly when their
 * birthday in that year has come, so the latest ineligible birth date is the start date's own month and day,
 * `maxAgeYears + 1` years earlier, and the answer is the next day. Two edges follow calculateAge's own rule that a
 * 29 February birthday has come on 1 March in a year with no 29 February:
 *   - a start date of 29 February, with no 29 February `maxAgeYears + 1` years earlier, counts from 28 February;
 *   - a 29 February birth date is allowed the day after a 28 February cut-off.
 */
export function bornOnOrAfter(tournament: { startDate: Date; maxAgeYears: number }): string {
  const start = tournament.startDate;
  const year = start.getUTCFullYear() - (tournament.maxAgeYears + 1);
  const month = start.getUTCMonth();
  let latestIneligible = new Date(Date.UTC(year, month, start.getUTCDate()));
  // 29 February in a year without one rolls into March: use the last day of February instead.
  if (latestIneligible.getUTCMonth() !== month) latestIneligible = new Date(Date.UTC(year, month + 1, 0));
  const next = new Date(latestIneligible.getTime() + 24 * 60 * 60 * 1000);
  return `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}`;
}
