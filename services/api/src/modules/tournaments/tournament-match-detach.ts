import { Prisma } from '@prisma/client';

type Tx = Prisma.TransactionClient;

/**
 * TRN-4A. A tournament player row is about to be DELETED (an account is anonymised, or a team is deleted). Two RESTRICT
 * foreign keys point at it, so they are dealt with first, in the same transaction:
 *   - the team-sheet rows that name the player are deleted (a sheet is only "who was named", and the person is gone);
 *   - the goals credited to the player keep their row, with the player set to null, so the score they explain does not
 *     change: the public page already shows a goal with no player as "unknown scorer".
 * Two statements whatever the number of players, never a loop.
 */
export async function detachTournamentPlayersFromMatches(tx: Tx, where: Prisma.TournamentPlayerWhereInput): Promise<void> {
  await tx.tournamentMatchPlayer.deleteMany({ where: { tournamentPlayer: { is: where } } });
  await tx.tournamentMatchGoal.updateMany({ where: { tournamentPlayer: { is: where } }, data: { tournamentPlayerId: null } });
}
