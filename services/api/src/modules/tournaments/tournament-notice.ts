import { Prisma } from '@prisma/client';
import { hasBlockBetween } from '../block/block.util';

// TRN-3A. In-app notices about a tournament player. In-app only (no email, no push). payloadRefId is the
// TournamentPlayer id, or "<player id>:<reject reason code>" for a rejected age proof. The notice carries no date of
// birth, no age, no staff note and no contact detail (the read model, notifications.service.ts, adds the tournament
// and team names).
export const TOURNAMENT_NOTICE_TYPES = [
  'tournament_player_added',
  'tournament_age_proof_approved',
  'tournament_age_proof_rejected',
  'tournament_consent_withdrawn',
] as const;
// TRN-4A. A result was entered or corrected for a match the team plays in. payloadRefId is the TournamentMatch id. The
// notice carries no player, no admin and no note; the read model (notifications.service.ts) adds the tournament name,
// the two team names and the score. Sent to the team's adult organiser only, in-app only (no email, no push).
export const TOURNAMENT_MATCH_NOTICE_TYPES = ['tournament_match_result'] as const;
export type TournamentMatchNoticeType = (typeof TOURNAMENT_MATCH_NOTICE_TYPES)[number];
export type TournamentNoticeType = (typeof TOURNAMENT_NOTICE_TYPES)[number] | TournamentMatchNoticeType;

export async function createTournamentNotice(
  tx: Prisma.TransactionClient,
  notice: { userId: string; actorId: string | null; type: TournamentNoticeType; refId: string },
): Promise<void> {
  // Never across a Block (the same rule as the roster notices). A notice with no actor is from the system or an admin.
  if (notice.actorId && (await hasBlockBetween(tx, notice.actorId, notice.userId))) return;
  await tx.notification.create({
    data: { userId: notice.userId, actorId: notice.actorId, type: notice.type, payloadRefId: notice.refId },
  });
}
