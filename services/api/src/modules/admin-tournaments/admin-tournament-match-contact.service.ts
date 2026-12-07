import { Injectable } from '@nestjs/common';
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
//   - the response is never cached (the controller sets no-store).
//
// A separate file on purpose: admin-tournament-matches.service.ts still reads no contact field, and the role matrix spec checks both.

export const CONTACT_NOT_HELD_MESSAGE = 'No emergency contact is held for this player.';
const matchNotFound = () => notFound('tournament_match_not_found', MATCH_NOT_FOUND_MESSAGE);
const playerNotFound = () => notFound('tournament_match_player_not_found', 'That player isn’t on this match’s team sheet.');

@Injectable()
export class AdminTournamentMatchContactService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clearance: TournamentPlayerClearanceService,
  ) {}

  async reveal(adminId: string, tournamentId: string, matchId: string, tournamentPlayerId: string, reason: string) {
    const tournament = await this.prisma.tournament.findUnique({ where: { id: tournamentId }, select: { status: true } });
    if (!tournament) throw notFound('tournament_not_found', TOURNAMENT_NOT_FOUND_MESSAGE);
    // TRN-4F1 (DEFAULT, founder-veto-able): a finished tournament holds no emergency contact (it was released when the tournament
    // finished: "kept for this tournament only"), so the answer is the plain "none held", whoever asks and whatever the player.
    // It does not read a contact field, writes no audit row and shows nothing.
    if (tournament.status === 'finished') {
      const finishedMatch = await this.prisma.tournamentMatch.findFirst({ where: { id: matchId, tournamentId }, select: { id: true } });
      if (!finishedMatch) throw matchNotFound();
      throw notFound('tournament_match_contact_not_held', CONTACT_NOT_HELD_MESSAGE);
    }
    if (!(MATCH_WRITE_TOURNAMENT_STATUSES as readonly string[]).includes(tournament.status)) {
      throw conflict('tournament_matches_closed', MATCH_TOURNAMENT_CLOSED_MESSAGE, { tournamentStatus: tournament.status });
    }
    const match = await this.prisma.tournamentMatch.findFirst({ where: { id: matchId, tournamentId }, select: { id: true, status: true } });
    if (!match || match.status === 'cancelled') throw matchNotFound();

    const onSheet = await this.prisma.tournamentMatchPlayer.findUnique({
      where: { matchId_tournamentPlayerId: { matchId, tournamentPlayerId } },
      select: { id: true },
    });
    if (!onSheet) throw playerNotFound();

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
    if (!player || this.clearance.clearanceOf(player) !== 'cleared') throw playerNotFound();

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
