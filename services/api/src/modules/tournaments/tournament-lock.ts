import { Prisma } from '@prisma/client';

// Everything that changes a tournament's status, areas, or entries first takes this lock, so an admin opening,
// closing or cancelling and an organiser submitting are decided one at a time (the same advisory-lock pattern as the
// roster). Transaction-scoped: released at commit or rollback.
export async function lockTournament(tx: Prisma.TransactionClient, tournamentId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`tournament:${tournamentId}`}))`;
}
