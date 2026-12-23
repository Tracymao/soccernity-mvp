import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { PUBLIC_NAME_SELECT, resolvePublicName } from '../users/public-name.util';
import {
  MATCH_NOT_FOUND_MESSAGE,
  MAX_SHIRT_NUMBER,
  MIN_SHIRT_NUMBER,
  OPEN_STATUSES,
  RESULT_STATUSES,
  TEAM_SHEET_CLOSED_MESSAGE,
  TEAM_SHEET_HAS_RESULT_MESSAGE,
  TEAM_SHEET_NOT_AVAILABLE_MESSAGE,
  TEAM_SHEET_PLAYER_MESSAGE,
  TEAM_SHEET_TOO_MANY_MESSAGE,
  TournamentMatchStatus,
} from './tournament-match.constants';
import { assertNotFinished } from './tournament-finished';
import { lockTournament } from './tournament-lock';
import { badRequest, conflict, notFound } from './tournament-problem';
import { CLEARANCE_SELECT, TournamentPlayerClearanceService } from './tournament-player-clearance.service';
import { Clearance } from './tournament-player.constants';

// TRN-4A (Decision Log #796, #797). THE ONE PLACE A TEAM SHEET IS WRITTEN. The organiser's route and the coordinator's
// route both come here, so the rules cannot drift apart.
//
//   - A sheet is optional: a result never needs one.
//   - Everyone named is on THAT entry and is `cleared` right now (TournamentPlayerClearanceService.findCleared, the one
//     decision). One plain refusal covers "not on the entry", "unknown" and "not cleared": it never says which, and it
//     says nothing about anyone's age or consent.
//   - At most Tournament.teamSheetMax players (null = no maximum).
//   - Only while the match has no result and is not cancelled.
//   - For the organiser only: not once teamSheetClosesMinutesBefore minutes before kick-off have begun (null = open until
//     a result; a match with no time has no closing). The coordinator is not held to the closing time.
//   - A write replaces the whole sheet of that side, under the tournament lock, in one transaction.
// What comes back about a person is the public name (the username) and a clearance label. Nothing else.

export interface SheetPlayerInput {
  tournamentPlayerId: string;
  shirtNumber?: number | null;
}

export type SheetMode = 'manager' | 'staff';

export interface SheetPlayer {
  tournamentPlayerId: string;
  publicName: string;
  username: string | null;
  shirtNumber: number | null;
  clearance: Clearance;
}

@Injectable()
export class TournamentTeamSheetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clearance: TournamentPlayerClearanceService,
  ) {}

  /** The sheet of one side, in shirt-number then name order. `clearance` is computed now. */
  async read(entryId: string, matchId: string, db: Prisma.TransactionClient | PrismaService = this.prisma): Promise<SheetPlayer[]> {
    const rows = await db.tournamentMatchPlayer.findMany({
      where: { matchId, entryId },
      select: {
        shirtNumber: true,
        tournamentPlayer: {
          select: { ...CLEARANCE_SELECT, user: { select: { ...CLEARANCE_SELECT.user.select, ...PUBLIC_NAME_SELECT } } },
        },
      },
    });
    const players = rows.map((r) => ({
      tournamentPlayerId: r.tournamentPlayer.id,
      publicName: resolvePublicName(r.tournamentPlayer.user),
      username: r.tournamentPlayer.user.username ?? null,
      shirtNumber: r.shirtNumber,
      clearance: this.clearance.clearanceOf(r.tournamentPlayer),
    }));
    players.sort((a, b) => (a.shirtNumber ?? 1000) - (b.shirtNumber ?? 1000) || a.publicName.localeCompare(b.publicName));
    return players;
  }

  /**
   * Replaces the sheet of `entryId` for `matchId`. `audit` runs in the same transaction, after the write, so a log row
   * exists exactly when the sheet changed. Returns the new sheet.
   */
  async replace(args: {
    tournamentId: string;
    matchId: string;
    entryId: string;
    players: SheetPlayerInput[];
    mode: SheetMode;
    now: Date;
    audit?: (tx: Prisma.TransactionClient, written: { count: number }) => Promise<void>;
  }): Promise<SheetPlayer[]> {
    const { tournamentId, matchId, entryId, mode, now } = args;
    const ids = args.players.map((p) => p.tournamentPlayerId);
    if (new Set(ids).size !== ids.length) throw badRequest('team_sheet_player_not_allowed', TEAM_SHEET_PLAYER_MESSAGE);
    const shirts = args.players.map((p) => p.shirtNumber).filter((n): n is number => n !== null && n !== undefined);
    if (
      shirts.some((n) => !Number.isInteger(n) || n < MIN_SHIRT_NUMBER || n > MAX_SHIRT_NUMBER) ||
      new Set(shirts).size !== shirts.length
    ) {
      throw badRequest('team_sheet_shirt_invalid', `Shirt numbers must be different whole numbers from ${MIN_SHIRT_NUMBER} to ${MAX_SHIRT_NUMBER}.`);
    }

    // Who is cleared right now, on THIS entry. Read before the transaction: the decision is computed on read and a
    // withdrawal in the next millisecond is the same as one a millisecond later.
    if (ids.length > 0) {
      const cleared = await this.clearance.findCleared({ id: { in: ids }, entryId }, { id: true });
      if (cleared.length !== ids.length) throw badRequest('team_sheet_player_not_allowed', TEAM_SHEET_PLAYER_MESSAGE);
    }

    await this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, tournamentId);
      const match = await tx.tournamentMatch.findFirst({
        where: { id: matchId, tournamentId },
        select: {
          status: true,
          scheduledAt: true,
          homeEntryId: true,
          awayEntryId: true,
          tournament: { select: { status: true, teamSheetMax: true, teamSheetClosesMinutesBefore: true } },
        },
      });
      if (!match || (match.homeEntryId !== entryId && match.awayEntryId !== entryId)) {
        throw notFound('tournament_match_not_found', MATCH_NOT_FOUND_MESSAGE);
      }
      assertNotFinished(match.tournament.status); // TRN-4F1: the same plain 409 as every other match write.
      if (!['open', 'running'].includes(match.tournament.status)) {
        throw conflict('team_sheet_not_available', TEAM_SHEET_NOT_AVAILABLE_MESSAGE);
      }
      if ((RESULT_STATUSES as readonly string[]).includes(match.status)) {
        throw conflict('team_sheet_has_result', TEAM_SHEET_HAS_RESULT_MESSAGE);
      }
      if (!(OPEN_STATUSES as readonly string[]).includes(match.status as TournamentMatchStatus)) {
        throw conflict('team_sheet_not_available', TEAM_SHEET_NOT_AVAILABLE_MESSAGE);
      }
      const { teamSheetMax, teamSheetClosesMinutesBefore } = match.tournament;
      if (mode === 'manager' && teamSheetClosesMinutesBefore !== null && match.scheduledAt) {
        const closesAt = match.scheduledAt.getTime() - teamSheetClosesMinutesBefore * 60_000;
        if (now.getTime() >= closesAt) throw conflict('team_sheet_closed', TEAM_SHEET_CLOSED_MESSAGE);
      }
      if (teamSheetMax !== null && ids.length > teamSheetMax) {
        throw badRequest('team_sheet_too_many', TEAM_SHEET_TOO_MANY_MESSAGE(teamSheetMax));
      }
      await tx.tournamentMatchPlayer.deleteMany({ where: { matchId, entryId } });
      if (args.players.length > 0) {
        await tx.tournamentMatchPlayer.createMany({
          data: args.players.map((p) => ({ matchId, entryId, tournamentPlayerId: p.tournamentPlayerId, shirtNumber: p.shirtNumber ?? null })),
        });
      }
      if (args.audit) await args.audit(tx, { count: args.players.length });
    });
    return this.read(entryId, matchId);
  }
}
