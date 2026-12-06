// TRN-3A. What is cleared when a registration ends (the organiser removes the player, the guardian or the adult
// withdraws, an admin decides an age proof). Shared so every path clears exactly the same personal data.
//
// Kept for the audit: removedAt, the consent timestamps (consentGivenAt, consentWithdrawnAt), consentGuardianKey, who
// decided an age proof and when, and the outcome. Everything a person typed or uploaded for the registration goes.

export const RELEASED_PERSONAL_DATA = {
  emergencyName: null,
  emergencyRelationship: null,
  emergencyPhone: null,
  guardianPhone: null,
  consentTokenHash: null,
  consentTokenExpiresAt: null,
  withdrawTokenHash: null,
  ageProofKey: null,
} as const;

/**
 * An age proof that was waiting for a decision has no file once the file is deleted, so it goes back to "none". A
 * decided proof (approved or rejected) keeps its outcome, who decided and when.
 */
export function ageProofFieldsAfterRelease(status: string): { ageProofStatus?: 'none'; ageProofSubmittedAt?: null } {
  return status === 'submitted' ? { ageProofStatus: 'none', ageProofSubmittedAt: null } : {};
}
