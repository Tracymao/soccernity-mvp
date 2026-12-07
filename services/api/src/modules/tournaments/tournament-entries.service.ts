import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { APP_CLOCK, Clock } from '../../clock/clock';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../../storage/storage.service';
import {
  ALREADY_ENTERED_MESSAGE,
  CANNOT_ENTER_MESSAGE,
  CANNOT_WITHDRAW_IN_FIXTURE_MESSAGE,
  CANNOT_WITHDRAW_STARTED_MESSAGE,
  ENTRY_CLOSED_FOR_GOOD_MESSAGE,
  ENTRY_NOT_FOUND_MESSAGE,
  MY_ENTRIES_MAX,
  NOT_AN_AREA_OF_TOURNAMENT_MESSAGE,
} from './tournament.constants';
import { TournamentEntryLimiter } from './tournament-entry.limiter';
import { deleteAgeProofObjects } from './tournament-age-proof-file.util';
import { lockTournament } from './tournament-lock';
import { releaseTournamentPlayers } from './tournament-player-release';

// TRN-2A. The organiser's side: a signed-in, adult team organiser enters a team in an OPEN tournament for one area,
// withdraws it, and reads their own entries. Rules every path here keeps:
//   - the caller must be the team's createdById, read inside the transaction holding the tournament lock;
//   - ONE refusal (403, CANNOT_ENTER_MESSAGE) for a team that is not theirs, an unknown team, an unknown tournament,
//     a tournament that is not open, registration that is closed, and an account that may not enter (not active, or
//     under 18). The route never says which, so it discloses neither an age nor whether an id exists;
//   - a status change is a guarded updateMany, so two requests cannot both win;
//   - nothing about a person is read or returned. An entry is about a team.


const LIVE = ['submitted', 'approved'];

@Injectable()
export class TournamentEntriesService {
  private readonly logger = new Logger(TournamentEntriesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly limiter: TournamentEntryLimiter,
    @Inject(APP_CLOCK) private readonly clock: Clock,
    // TRN-3D1: to remove the age-proof documents of players released when an entry is withdrawn.
    @Optional() private readonly storage?: StorageService,
  ) {}

  async submit(userId: string, teamId: string, tournamentId: string, areaId: string) {
    // Every attempt counts, refused ones too.
    await this.limiter.consume(userId);

    return this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, tournamentId);

      // An account that is not active, or is under 18, gets the same refusal as everything else.
      const me = await tx.user.findUnique({ where: { id: userId }, select: { accountStatus: true, isMinor: true } });
      if (!me || me.accountStatus !== 'active' || me.isMinor) throw refused();

      const tournament = await tx.tournament.findUnique({
        where: { id: tournamentId },
        select: { id: true, status: true, registrationClosedAt: true },
      });
      if (!tournament || tournament.status !== 'open' || tournament.registrationClosedAt !== null) throw refused();

      const team = await tx.grassrootsTeam.findUnique({ where: { id: teamId }, select: { id: true, createdById: true } });
      if (!team || team.createdById !== userId) throw refused();

      const area = await tx.tournamentArea.findFirst({ where: { id: areaId, tournamentId }, select: { id: true } });
      if (!area) throw new BadRequestException(NOT_AN_AREA_OF_TOURNAMENT_MESSAGE);

      const existing = await tx.tournamentEntry.findUnique({
        where: { tournamentId_teamId: { tournamentId, teamId } },
        select: { id: true, status: true },
      });
      if (existing) {
        if (existing.status === 'rejected') throw new ConflictException(ENTRY_CLOSED_FOR_GOOD_MESSAGE);
        if (existing.status !== 'withdrawn') throw new ConflictException(ALREADY_ENTERED_MESSAGE);
        // A withdrawn entry is submitted again on the same row (a team enters a tournament once), from scratch.
        const moved = await tx.tournamentEntry.updateMany({
          where: { id: existing.id, status: 'withdrawn' },
          data: {
            status: 'submitted',
            areaId,
            submittedById: userId,
            decidedByAdminId: null,
            decidedAt: null,
            decisionNote: null,
          },
        });
        if (moved.count === 0) throw new ConflictException(ALREADY_ENTERED_MESSAGE);
        return { id: existing.id, tournamentId, teamId, areaId, status: 'submitted' as const };
      }

      const created = await tx.tournamentEntry.create({
        data: { tournamentId, teamId, areaId, status: 'submitted', submittedById: userId },
        select: { id: true },
      });
      return { id: created.id, tournamentId, teamId, areaId, status: 'submitted' as const };
    });
  }

  // Withdraws while the tournament is not running. A not-active account cannot. Entry missing, not this team's, or
  // not the caller's: one plain 404.
  async withdraw(userId: string, teamId: string, entryId: string): Promise<void> {
    const found = await this.prisma.tournamentEntry.findFirst({
      where: { id: entryId, teamId },
      select: { tournamentId: true },
    });
    if (!found) throw new NotFoundException(ENTRY_NOT_FOUND_MESSAGE);

    const keys = await this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, found.tournamentId);
      const me = await tx.user.findUnique({ where: { id: userId }, select: { accountStatus: true } });
      if (!me || me.accountStatus !== 'active') throw new NotFoundException(ENTRY_NOT_FOUND_MESSAGE);

      const entry = await tx.tournamentEntry.findFirst({
        where: { id: entryId, teamId, team: { is: { createdById: userId } } },
        select: { id: true, tournament: { select: { status: true } } },
      });
      if (!entry) throw new NotFoundException(ENTRY_NOT_FOUND_MESSAGE);
      if (entry.tournament.status === 'running' || entry.tournament.status === 'finished') {
        throw new ConflictException(CANNOT_WITHDRAW_STARTED_MESSAGE);
      }
      // TRN-4A: a team named in a live match keeps its entry (matches are kept and point at it).
      const inMatch = await tx.tournamentMatch.findFirst({
        where: { status: { not: 'cancelled' }, OR: [{ homeEntryId: entryId }, { awayEntryId: entryId }] },
        select: { id: true },
      });
      if (inMatch) throw new ConflictException(CANNOT_WITHDRAW_IN_FIXTURE_MESSAGE);
      const moved = await tx.tournamentEntry.updateMany({
        where: { id: entryId, status: { in: LIVE } },
        data: { status: 'withdrawn' },
      });
      if (moved.count === 0) throw new NotFoundException(ENTRY_NOT_FOUND_MESSAGE);
      // TRN-3D1: the place is lost, so every player on the entry is released in this same transaction (emergency
      // contact, guardian phone, both consent links, the age-proof key). Who decided and when is kept.
      return (await releaseTournamentPlayers(tx, { entryId })).ageProofKeys;
    });
    // Best effort, AFTER the commit; a file a set-aside record protects is kept.
    await deleteAgeProofObjects(this.storage, this.logger, keys, { db: this.prisma, now: this.clock.now() });
  }

  // The entries of the teams the caller runs now. Team and tournament names, the area and its label, the status and
  // the admin's note. Nothing about any person.
  async myEntries(userId: string) {
    const rows = await this.prisma.tournamentEntry.findMany({
      where: { team: { is: { createdById: userId } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: MY_ENTRIES_MAX,
      select: {
        id: true,
        status: true,
        decisionNote: true,
        createdAt: true,
        team: { select: { id: true, name: true, city: true } },
        area: { select: { id: true, name: true } },
        tournament: { select: { id: true, name: true, status: true, areaLabel: true, registrationClosedAt: true } },
      },
    });
    return {
      items: rows.map((r) => ({
        id: r.id,
        status: r.status,
        decisionNote: r.decisionNote,
        createdAt: r.createdAt,
        teamId: r.team.id,
        teamName: r.team.name,
        city: r.team.city,
        areaId: r.area.id,
        areaName: r.area.name,
        areaLabel: r.tournament.areaLabel,
        tournamentId: r.tournament.id,
        tournamentName: r.tournament.name,
        tournamentStatus: r.tournament.status,
      })),
    };
  }
}

function refused(): ForbiddenException {
  return new ForbiddenException(CANNOT_ENTER_MESSAGE);
}
