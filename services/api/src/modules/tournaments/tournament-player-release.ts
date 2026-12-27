import { Prisma } from '@prisma/client';

// TRN-3A. What is cleared when a registration ends (the organiser removes the player, the guardian or the adult
// withdraws, an admin decides an age proof). Shared so every path clears exactly the same personal data.
//
// Kept for the audit: removedAt, the consent timestamps (consentGivenAt, consentWithdrawnAt), consentGuardianKey, who
// decided an age proof and when, and the outcome. Everything a person typed or uploaded for the registration goes.
//
// The age-proof key is NOT cleared here. The file is deleted first and the pointer is cleared only once the delete worked
// (removeAgeProofFiles in tournament-age-proof-file.util.ts), so a delete that failed leaves the pointer and the file is
// found again by the next release or by the daily sweep.

export const RELEASED_PERSONAL_DATA = {
  emergencyName: null,
  emergencyRelationship: null,
  emergencyPhone: null,
  guardianPhone: null,
  consentTokenHash: null,
  consentTokenExpiresAt: null,
  withdrawTokenHash: null,
} as const;

/**
 * An age proof that was waiting for a decision has no file once the file is deleted, so it goes back to "none". A
 * decided proof (approved or rejected) keeps its outcome, who decided and when.
 */
export function ageProofFieldsAfterRelease(status: string): { ageProofStatus?: 'none'; ageProofSubmittedAt?: null } {
  return status === 'submitted' ? { ageProofStatus: 'none', ageProofSubmittedAt: null } : {};
}

/**
 * TRN-3D1. A whole place is lost: the entry is withdrawn or rejected, or the tournament is cancelled, or the team that
 * held the entry is taken over. Releases every player still registered on the matching rows, INSIDE the caller's
 * transaction (the same one that changes the entry or the tournament status), with the same data a removal clears:
 * emergencyName, emergencyRelationship, emergencyPhone, guardianPhone and both consent link hashes, and a proof still
 * waiting goes back to "none". The age-proof key stays until the file is deleted (see above).
 *
 * Kept: who decided an age proof and when, and the outcome (a decided proof is left as it is); consentStatus and the
 * consent timestamps and consentGuardianKey, as a removal keeps them; removedAt is NOT set (the player is not removed,
 * the place is gone). Nothing is restored if the entry is ever re-entered: the guardian and the player give the
 * details again.
 *
 * Two writes however large the entry is: one updateMany for the personal data, one for the proofs that were waiting,
 * plus one read for the file keys. Returns the keys of the stored documents; the caller removes them AFTER the commit
 * through removeAgeProofFiles, which keeps any file a set-aside record protects (a set-aside file has no key on the
 * row anyway: the set-aside moves it to the record) and clears the pointer only for a file that is gone.
 */
export async function releaseTournamentPlayers(
  tx: Prisma.TransactionClient,
  where: Prisma.TournamentPlayerWhereInput,
): Promise<{ released: number; ageProofKeys: string[] }> {
  const scope: Prisma.TournamentPlayerWhereInput = { AND: [where, { removedAt: null }] };
  const withFiles = await tx.tournamentPlayer.findMany({
    where: { AND: [scope, { ageProofKey: { not: null } }] },
    select: { ageProofKey: true },
  });
  // Waiting proofs first: their status is the part of the scope this write changes, and the second write keys on the
  // columns the first one does not touch.
  await tx.tournamentPlayer.updateMany({
    where: { AND: [scope, { ageProofStatus: 'submitted' }] },
    data: { ageProofStatus: 'none', ageProofSubmittedAt: null },
  });
  const released = await tx.tournamentPlayer.updateMany({ where: scope, data: { ...RELEASED_PERSONAL_DATA } });
  return {
    released: released.count,
    ageProofKeys: withFiles.map((p) => p.ageProofKey).filter((k): k is string => Boolean(k)),
  };
}
