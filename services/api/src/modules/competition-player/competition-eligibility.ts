import { CompetitionType } from '../competition/competition.constants';

// R116 (B-100; #661 item 4, "eligibility is as for the Contest"). The pure half: who may enter.

/**
 * THE age rule, in one place. Under-18s may enter both types (founder, 2026-12-01). Counsel is being asked
 * about predictions for under-18s (#661 item 4): if the answer changes, change this function only. It is
 * called before an entry is created and before a prediction is set.
 */
export function competitionAgeAllows(_player: { isMinor: boolean }, _type: CompetitionType): boolean {
  return true;
}

export interface PlayerFacts {
  accountStatus: string;
  verificationStatus: string;
  username: string | null;
  isMinor: boolean;
  guardian: { consentStatus: string } | null;
}

export const PLAYER_FACTS_SELECT = {
  accountStatus: true,
  verificationStatus: true,
  username: true,
  isMinor: true,
  guardian: { select: { consentStatus: true } },
} as const;

export type IneligibleReason =
  | 'account_restricted'
  | 'guardian_consent_pending'
  | 'email_not_verified'
  | 'profile_incomplete'
  | 'age';

/** Why this account may not enter, or null when it may. A missing account is refused. */
export function ineligibleReason(player: PlayerFacts | null, type: CompetitionType): IneligibleReason | null {
  if (!player || player.accountStatus !== 'active') return 'account_restricted';
  if (player.isMinor && player.guardian?.consentStatus !== 'confirmed') return 'guardian_consent_pending';
  if (player.verificationStatus !== 'verified') return 'email_not_verified';
  if (!player.username) return 'profile_incomplete';
  if (!competitionAgeAllows(player, type)) return 'age';
  return null;
}
