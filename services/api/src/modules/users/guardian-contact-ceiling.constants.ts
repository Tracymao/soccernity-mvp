// How many DIFFERENT minors' guardian contacts one signed-in account may be shown in a rolling 24 hours
// (users/guardian-contact-gate.service.ts). The same minor shown again to the same viewer does not count twice.
//
// An account under GUARDIAN_CONTACT_NEW_ACCOUNT_DAYS days old gets the smaller number. 28 is the same boundary the
// follow pacing tiers use for "new" accounts (follow-pacing.constants.ts, W2-B). These numbers are founder-veto-able
// defaults, not counsel-sourced. They are typed constants, not settings, and appear in no user-facing text.
//
// They live in this small file because the follow pacing constants are in another pull request; they can move next to
// them once both have merged.
export const GUARDIAN_CONTACT_NEW_ACCOUNT_DAYS = 28;

export interface GuardianContactCeiling {
  /** Different minors per rolling 24 hours. */
  readonly perDay: number;
  readonly windowSeconds: number;
}

export const GUARDIAN_CONTACT_CEILING_NEW_ACCOUNT: GuardianContactCeiling = { perDay: 50, windowSeconds: 24 * 60 * 60 };
export const GUARDIAN_CONTACT_CEILING_ESTABLISHED: GuardianContactCeiling = { perDay: 200, windowSeconds: 24 * 60 * 60 };

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days since the account was created (never negative). */
export function accountAgeDays(createdAt: Date, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - createdAt.getTime()) / DAY_MS));
}

export function guardianContactCeilingFor(createdAt: Date, now: Date): GuardianContactCeiling {
  return accountAgeDays(createdAt, now) < GUARDIAN_CONTACT_NEW_ACCOUNT_DAYS
    ? GUARDIAN_CONTACT_CEILING_NEW_ACCOUNT
    : GUARDIAN_CONTACT_CEILING_ESTABLISHED;
}
