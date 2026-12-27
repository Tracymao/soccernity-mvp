import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ADMIN_ACTION_LOG_ACTIONS, ADMIN_ACTION_LOG_TARGET_TYPES } from '../admin-action-log/admin-action-log.constants';
import { PUBLIC_NAME_SELECT, resolvePublicName } from '../users/public-name.util';
import { CLEARANCE_SELECT, TournamentPlayerClearanceService } from '../tournaments/tournament-player-clearance.service';
import { lockTournament } from '../tournaments/tournament-lock';
import { TOURNAMENT_NOT_FOUND_MESSAGE } from '../tournaments/tournament.constants';
import { CLEARANCE_VALUES, Clearance } from '../tournaments/tournament-player.constants';

// TRN-3A, stage 7 (staff side). What staff see of a team's players, and the superadmin's switch for showing names on the
// public pages.
//   - The players list shows public name, username and clearance, plus counts. NO date of birth, no age, no contact, no
//     guardian detail, no reject reason: a clearance value is as far as it goes (the age-proof screen is the one place a
//     date of birth is shown, and it is separate);
//   - the switch is superadmin only and is written with its audit row in one transaction. Switching ON is refused (409
//     `tournament_cancelled`) once the tournament is cancelled; switching OFF is always allowed, and draft, open, running and
//     finished behave as before.

const LIST_MAX = 300;

function problem(status: HttpStatus, label: string, code: string, message: string) {
  return new HttpException({ statusCode: status, error: label, code, message }, status);
}
const notFound = () => problem(HttpStatus.NOT_FOUND, 'Not Found', 'tournament_not_found', TOURNAMENT_NOT_FOUND_MESSAGE);
const cancelled = () =>
  problem(HttpStatus.CONFLICT, 'Conflict', 'tournament_cancelled', 'Player names can’t be switched on for a cancelled tournament.');

@Injectable()
export class AdminTournamentPlayersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clearance: TournamentPlayerClearanceService,
  ) {}

  async listEntryPlayers(tournamentId: string, entryId: string) {
    const entry = await this.prisma.tournamentEntry.findFirst({ where: { id: entryId, tournamentId }, select: { id: true } });
    if (!entry) throw notFound();
    const rows = await this.prisma.tournamentPlayer.findMany({
      where: { entryId, removedAt: null },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: LIST_MAX,
      select: { ...CLEARANCE_SELECT, user: { select: { ...CLEARANCE_SELECT.user.select, ...PUBLIC_NAME_SELECT } } },
    });
    const players = rows.map((r) => ({
      playerId: r.id,
      publicName: resolvePublicName(r.user),
      username: r.user.username ?? null,
      clearance: this.clearance.clearanceOf(r),
    }));
    const byClearance = Object.fromEntries(CLEARANCE_VALUES.map((v) => [v, 0])) as Record<Clearance, number>;
    for (const p of players) byClearance[p.clearance]++;
    return { players, counts: { total: players.length, cleared: byClearance.cleared, byClearance } };
  }

  async setPlayerNames(adminId: string, tournamentId: string, enabled: boolean): Promise<{ showPlayerNames: boolean }> {
    await this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, tournamentId);
      if (enabled) {
        // Read under the tournament lock, so a cancel that is running at the same moment cannot slip past this check.
        const t = await tx.tournament.findFirst({ where: { id: tournamentId }, select: { status: true } });
        if (!t) throw notFound();
        if (t.status === 'cancelled') throw cancelled();
      }
      const moved = await tx.tournament.updateMany({ where: { id: tournamentId }, data: { showPlayerNames: enabled } });
      if (moved.count === 0) throw notFound();
      await tx.adminActionLog.create({
        data: {
          adminId,
          action: ADMIN_ACTION_LOG_ACTIONS.TOURNAMENT_PLAYER_NAMES_SET,
          targetType: ADMIN_ACTION_LOG_TARGET_TYPES.TOURNAMENT,
          targetId: tournamentId,
          notes: `enabled=${enabled}`,
        },
      });
    });
    return { showPlayerNames: enabled };
  }
}
