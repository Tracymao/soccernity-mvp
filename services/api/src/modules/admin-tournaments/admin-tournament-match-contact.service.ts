import { HttpException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ADMIN_ACTION_LOG_ACTIONS, ADMIN_ACTION_LOG_TARGET_TYPES } from '../admin-action-log/admin-action-log.constants';
import { MATCH_NOT_FOUND_MESSAGE, MATCH_WRITE_TOURNAMENT_STATUSES, MATCH_TOURNAMENT_CLOSED_MESSAGE } from '../tournaments/tournament-match.constants';
import { CLEARANCE_SELECT, TournamentPlayerClearanceService } from '../tournaments/tournament-player-clearance.service';
import { conflict, notFound } from '../tournaments/tournament-problem';
import { TOURNAMENT_NOT_FOUND_MESSAGE } from '../tournaments/tournament.constants';
import { PUBLIC_NAME_SELECT, resolvePublicName } from '../users/public-name.util';

// TRN-4A follow-up (Decision Log #798 line 17, founder-decided 2026-12-06): THE ONLY PLACE a tournament coordinator can
// reach a person's contact detail, and the only contact detail it can reach. A match-day injury needs a designated person to
// ring the player's emergency contact, so a coordinator or superadmin may ask for it, once per request, with a reason.
//
// Rules, each pinned by a spec:
//   - the emergency contact ONLY (name, relationship, phone). Never the guardian phone, the date of birth, the age proof, the
//     account name or email: this file selects none of them;
//   - only a player NAMED ON THIS MATCH'S TEAM SHEET, who is cleared right now, in a match that is not cancelled, in a tournament
//     that is open or running. Anything else is the same plain 404 (a coordinator cannot probe other players);
//   - the reason is required, and the log row is written BEFORE the detail is returned: if the row cannot be written, nothing
//     is shown. The row carries the match, the player id and the reason, never the contact detail or the player's name;
//   - every attempt this service refuses is logged too (founder-decided 2026-12-23): who, when, the match, the player id, the
//     reason typed and why it was refused (the refusal code), under its own action. Never the contact detail or a name;
//   - the response is never cached (the controller sets no-store).
//
// A separate file on purpose: admin-tournament-matches.service.ts still reads no contact field, and the role matrix spec checks both.

export const CONTACT_NOT_HELD_MESSAGE = 'No emergency contact is held for this player.';
const matchNotFound = () => notFound('tournament_match_not_found', MATCH_NOT_FOUND_MESSAGE);
const playerNotFound = () => notFound('tournament_match_player_not_found', 'That player isn’t on this match’s team sheet.');

// The log says why in one more step than the answer does: a player on the sheet who is not cleared gets the same answer as a
// player who is not on it, and the row records which of the two it was.
export const PLAYER_NOT_CLEARED_REFUSAL = 'tournament_match_player_not_cleared';
// Both ids come from the address of the request, so only id characters, and not more than an id's length, go into a row.
const logId = (id: string) => id.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);

@Injectable()
export class AdminTournamentMatchContactService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clearance: TournamentPlayerClearanceService,
  ) {}

  async reveal(adminId: string, tournamentId: string, matchId: string, tournamentPlayerId: string, reason: string) {
    // Writes the refused attempt's row, then hands the refusal back to be thrown. The answer to the caller is unchanged.
    const refused = async (error: HttpException, code = (error.getResponse() as { code: string }).code) => {
      await this.prisma.adminActionLog.create({
        data: {
          adminId,
          action: ADMIN_ACTION_LOG_ACTIONS.TOURNAMENT_MATCH_CONTACT_REFUSED,
          targetType: ADMIN_ACTION_LOG_TARGET_TYPES.TOURNAMENT_MATCH,
          targetId: logId(matchId),
          notes: `player=${logId(tournamentPlayerId)} refused=${code} reason=${reason}`,
        },
      });
      return error;
    };

    const tournament = await this.prisma.tournament.findUnique({ where: { id: tournamentId }, select: { status: true } });
    if (!tournament) throw await refused(notFound('tournament_not_found', TOURNAMENT_NOT_FOUND_MESSAGE));
    // TRN-4F1 (DEFAULT, founder-veto-able): a finished tournament holds no emergency contact (it was released when the tournament
    // finished: "kept for this tournament only"), so the answer is the plain "none held", whoever asks and whatever the player.
    // It does not read a contact field and shows nothing; the attempt is logged as refused like any other.
    if (tournament.status === 'finished') {
      const finishedMatch = await this.prisma.tournamentMatch.findFirst({ where: { id: matchId, tournamentId }, select: { id: true } });
      if (!finishedMatch) throw await refused(matchNotFound());
      throw await refused(notFound('tournament_match_contact_not_held', CONTACT_NOT_HELD_MESSAGE));
    }
    if (!(MATCH_WRITE_TOURNAMENT_STATUSES as readonly string[]).includes(tournament.status)) {
      throw await refused(conflict('tournament_matches_closed', MATCH_TOURNAMENT_CLOSED_MESSAGE, { tournamentStatus: tournament.status }));
    }
    const match = await this.prisma.tournamentMatch.findFirst({ where: { id: matchId, tournamentId }, select: { id: true, status: true } });
    if (!match || match.status === 'cancelled') throw await refused(matchNotFound());

    const onSheet = await this.prisma.tournamentMatchPlayer.findUnique({
      where: { matchId_tournamentPlayerId: { matchId, tournamentPlayerId } },
      select: { id: true },
    });
    if (!onSheet) throw await refused(playerNotFound());

    const player = await this.prisma.tournamentPlayer.findUnique({
      where: { id: tournamentPlayerId },
      select: {
        ...CLEARANCE_SELECT,
        emergencyName: true,
        emergencyRelationship: true,
        emergencyPhone: true,
        user: { select: { ...CLEARANCE_SELECT.user.select, ...PUBLIC_NAME_SELECT } },
      },
    });
    if (!player || this.clearance.clearanceOf(player) !== 'cleared') throw await refused(playerNotFound(), PLAYER_NOT_CLEARED_REFUSAL);

    // The row first: if it cannot be written, this throws and nothing is shown.
    await this.prisma.adminActionLog.create({
      data: {
        adminId,
        action: ADMIN_ACTION_LOG_ACTIONS.TOURNAMENT_MATCH_CONTACT_REVEALED,
        targetType: ADMIN_ACTION_LOG_TARGET_TYPES.TOURNAMENT_MATCH,
        targetId: matchId,
        notes: `player=${tournamentPlayerId} reason=${reason}`,
      },
    });

    return {
      player: resolvePublicName(player.user),
      emergencyContact: {
        name: player.emergencyName,
        relationship: player.emergencyRelationship,
        phone: player.emergencyPhone,
      },
    };
  }
}
