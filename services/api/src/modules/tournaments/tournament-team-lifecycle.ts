import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { TEAM_IN_TOURNAMENT_MESSAGE } from './tournament.constants';
import { detachTournamentPlayersFromMatches } from './tournament-match-detach';
import { releaseTournamentPlayers } from './tournament-player-release';

// What happens to a team's tournament entries when the team itself is deleted or taken over. Called from
// GrassrootsService inside its own transaction (the same place the roster rows are handled), so a refusal rolls
// the whole thing back. Plain functions on a transaction client, so grassroots needs no import of the tournament
// module's providers.
//
// A "live" entry is one still in play: submitted or approved. A withdrawn or rejected entry is history and does not
// stop a team being deleted.

type Tx = Prisma.TransactionClient;

const LIVE_ENTRY_STATUSES = ['submitted', 'approved'];
const IN_PLAY_TOURNAMENT_STATUSES = ['open', 'running'];

/**
 * Deleting a team that is entered in an open or running tournament is refused (409, plain message). TRN-4A: so is deleting
 * a team that has an entry in ANY match, whatever its status: matches are kept for the life of the tournament and point
 * at the entry (RESTRICT), so the entry must stay.
 */
export async function assertTeamNotInPlay(tx: Tx, teamId: string): Promise<void> {
  const inMatch = await tx.tournamentMatch.findFirst({
    where: { OR: [{ homeEntry: { is: { teamId } } }, { awayEntry: { is: { teamId } } }] },
    select: { id: true },
  });
  if (inMatch) throw new ConflictException(TEAM_IN_TOURNAMENT_MESSAGE);
  const live = await tx.tournamentEntry.findFirst({
    where: {
      teamId,
      status: { in: LIVE_ENTRY_STATUSES },
      tournament: { is: { status: { in: IN_PLAY_TOURNAMENT_STATUSES } } },
    },
    select: { id: true },
  });
  if (live) throw new ConflictException(TEAM_IN_TOURNAMENT_MESSAGE);
}

/**
 * The team is being deleted: its entries (all history) go first, because the foreign key is RESTRICT. TRN-3A: so do the
 * players registered on those entries (also RESTRICT), with the personal data they hold. Returns the private age-proof
 * keys of those players; the caller removes the stored documents AFTER its transaction commits (best effort, so a
 * storage outage never undoes the deletion).
 */
export async function deleteTeamEntries(tx: Tx, teamId: string): Promise<string[]> {
  const players = await tx.tournamentPlayer.findMany({
    where: { entry: { is: { teamId } } },
    select: { ageProofKey: true },
  });
  // TRN-4A: a team that is in a match never reaches here (assertTeamNotInPlay); a sheet row or a goal can only exist for a
  // team that is, but the players are detached all the same so the RESTRICT keys can never block this delete.
  await detachTournamentPlayersFromMatches(tx, { entry: { is: { teamId } } });
  await tx.tournamentPlayer.deleteMany({ where: { entry: { is: { teamId } } } });
  await tx.tournamentEntry.deleteMany({ where: { teamId } });
  return players.map((p) => p.ageProofKey).filter((k): k is string => Boolean(k));
}

/**
 * A new organiser takes over a team nobody runs. An entry that has not started playing (the tournament is a draft
 * or open) was submitted, and in a later phase prepared, by the previous organiser, so it is withdrawn: the new
 * organiser enters again if they want to. An entry in a tournament that is already running is left as it is (the
 * tournament is under way and the team is part of it), and so is any entry in a finished or cancelled one.
 *
 * TRN-3D1: the place is lost, so every player of a withdrawn entry is released in the same transaction (emergency
 * contact, guardian phone, both consent link hashes, the age-proof key). Returns the age-proof keys; the caller removes
 * the stored documents after its transaction commits, through deleteAgeProofObjects.
 */
export async function withdrawEntriesOnReclaim(tx: Tx, teamId: string): Promise<string[]> {
  const where = {
    teamId,
    status: { in: LIVE_ENTRY_STATUSES },
    tournament: { is: { status: { in: ['draft', 'open'] } } },
  };
  // TRN-4A: an entry that is named in a match that is not cancelled is left as it is, like an entry in a running tournament.
  const entries = await tx.tournamentEntry.findMany({
    where: {
      ...where,
      homeMatches: { none: { status: { not: 'cancelled' } } },
      awayMatches: { none: { status: { not: 'cancelled' } } },
    },
    select: { id: true },
  });
  if (entries.length === 0) return [];
  const ids = entries.map((e) => e.id);
  await tx.tournamentEntry.updateMany({ where: { id: { in: ids }, status: { in: LIVE_ENTRY_STATUSES } }, data: { status: 'withdrawn' } });
  return (await releaseTournamentPlayers(tx, { entryId: { in: ids } })).ageProofKeys;
}
