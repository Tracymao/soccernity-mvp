import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { APP_CLOCK, Clock } from '../../clock/clock';
import { PrismaService } from '../../prisma/prisma.service';
import { DisputeResultDto, TeamSheetDto } from './dto/tournament-match.dto';
import {
  DISPUTE_ALREADY_MESSAGE,
  DISPUTE_NOT_AVAILABLE_MESSAGE,
  DISPUTE_WINDOW_PASSED_MESSAGE,
  MANAGER_MATCHES_MAX,
  MATCH_NOT_FOUND_MESSAGE,
  OPEN_STATUSES,
} from './tournament-match.constants';
import { transitionFor } from './tournament-match-state';
import { publicStatus } from './tournament-match.query';
import { SIDE_ENTRY_SELECT, shapeResult, shapeSide } from './tournament-match.shape';
import { assertNotFinished } from './tournament-finished';
import { lockTournament } from './tournament-lock';
import { TournamentTeamSheetService } from './tournament-team-sheet.service';
import { conflict, notFound } from './tournament-problem';

// TRN-4A, stage 5 (Decision Log #797, #798). The team's adult organiser's side of a match: the published fixtures of an
// entry, the team sheet, and one dispute. The caller must be the team's own organiser (team.createdById, as for entries
// and players); anything else, and anything unknown, is the same plain 404.
//
// What a manager NEVER gets: the other team's sheet (it appears on the public page only after a result, and only if the
// tournament shows names), an admin id or name, the staff notes, a username of a person on the other side.

const NOT_FOUND = () => notFound('tournament_match_not_found', MATCH_NOT_FOUND_MESSAGE);
const MANAGER_TOURNAMENT_STATUSES = ['open', 'running', 'finished'];

@Injectable()
export class TournamentMatchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sheets: TournamentTeamSheetService,
    @Inject(APP_CLOCK) private readonly clock: Clock,
  ) {}

  // ---------- Fixtures of one entry ----------

  async list(userId: string, teamId: string, entryId: string) {
    const entry = await this.ownEntry(this.prisma, userId, teamId, entryId);
    const now = this.clock.now();
    const rows = await this.prisma.tournamentMatch.findMany({
      where: {
        publishedAt: { not: null },
        OR: [{ homeEntryId: entryId }, { awayEntryId: entryId }],
        tournament: { is: { status: { in: MANAGER_TOURNAMENT_STATUSES } } },
      },
      orderBy: [{ scheduledAt: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }],
      take: MANAGER_MATCHES_MAX,
      select: MATCH_SELECT,
    });
    return { timezone: entry.tournament.timezone, items: rows.map((r) => this.view(r, entryId, now)) };
  }

  // ---------- Team sheet ----------

  /** The caller's own side's sheet, and nothing of the other side. */
  async getSheet(userId: string, teamId: string, entryId: string, matchId: string) {
    await this.ownEntry(this.prisma, userId, teamId, entryId);
    const match = await this.ownMatch(this.prisma, entryId, matchId);
    const open = this.sheetOpen(match, this.clock.now());
    return { matchId, open, players: await this.sheets.read(entryId, matchId) };
  }

  async setSheet(userId: string, teamId: string, entryId: string, matchId: string, dto: TeamSheetDto) {
    const entry = await this.ownEntry(this.prisma, userId, teamId, entryId, { adultActive: true });
    await this.ownMatch(this.prisma, entryId, matchId);
    const players = await this.sheets.replace({
      tournamentId: entry.tournamentId,
      matchId,
      entryId,
      players: dto.players,
      mode: 'manager',
      now: this.clock.now(),
    });
    return { matchId, open: true, players };
  }

  // ---------- Dispute ----------

  /**
   * One dispute per match, only while the result is `result_entered` and inside the tournament's dispute window. With no
   * window set, managers cannot dispute at all. No notice goes to anyone: coordinators work from the `disputed` filter.
   */
  async dispute(userId: string, teamId: string, entryId: string, matchId: string, dto: DisputeResultDto): Promise<{ status: 'disputed' }> {
    const entry = await this.ownEntry(this.prisma, userId, teamId, entryId, { adultActive: true });
    await this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, entry.tournamentId);
      const match = await tx.tournamentMatch.findFirst({
        where: { id: matchId, publishedAt: { not: null }, OR: [{ homeEntryId: entryId }, { awayEntryId: entryId }] },
        select: {
          status: true,
          disputedAt: true,
          resultEnteredAt: true,
          tournament: { select: { status: true, disputeWindowHours: true } },
        },
      });
      if (!match) throw NOT_FOUND();
      const window = match.tournament.disputeWindowHours;
      assertNotFinished(match.tournament.status); // TRN-4F1: the same plain 409 as every other match write.
      if (window === null || !['open', 'running'].includes(match.tournament.status) || transitionFor('dispute', match.status, 'manager') === null) {
        throw conflict('match_dispute_not_available', DISPUTE_NOT_AVAILABLE_MESSAGE);
      }
      if (match.disputedAt !== null) throw conflict('match_dispute_already', DISPUTE_ALREADY_MESSAGE);
      const closes = (match.resultEnteredAt?.getTime() ?? 0) + window * 3_600_000;
      if (this.clock.now().getTime() > closes) throw conflict('match_dispute_window_passed', DISPUTE_WINDOW_PASSED_MESSAGE);
      // Guarded: a coordinator confirming or correcting at the same moment decides who wins.
      const moved = await tx.tournamentMatch.updateMany({
        where: { id: matchId, status: 'result_entered', disputedAt: null },
        data: { status: 'disputed', disputedAt: this.clock.now(), disputeNote: dto.note },
      });
      if (moved.count === 0) throw conflict('match_dispute_not_available', DISPUTE_NOT_AVAILABLE_MESSAGE);
    });
    return { status: 'disputed' };
  }

  // ---------- internals ----------

  private async ownEntry(
    db: Prisma.TransactionClient | PrismaService,
    userId: string,
    teamId: string,
    entryId: string,
    opts: { adultActive?: boolean } = {},
  ) {
    const entry = await db.tournamentEntry.findFirst({
      where: { id: entryId, teamId, status: 'approved', team: { is: { createdById: userId } } },
      select: { id: true, tournamentId: true, tournament: { select: { timezone: true, status: true } } },
    });
    if (!entry) throw NOT_FOUND();
    if (opts.adultActive) {
      const me = await db.user.findUnique({ where: { id: userId }, select: { accountStatus: true, isMinor: true } });
      if (!me || me.accountStatus !== 'active' || me.isMinor) throw NOT_FOUND();
    }
    return entry;
  }

  /** The match must be a published match of this entry. */
  private async ownMatch(db: Prisma.TransactionClient | PrismaService, entryId: string, matchId: string) {
    const match = await db.tournamentMatch.findFirst({
      where: { id: matchId, publishedAt: { not: null }, OR: [{ homeEntryId: entryId }, { awayEntryId: entryId }] },
      select: MATCH_SELECT,
    });
    if (!match) throw NOT_FOUND();
    return match;
  }

  private sheetOpen(m: MatchRow, now: Date): boolean {
    if (!(OPEN_STATUSES as readonly string[]).includes(m.status) || !['open', 'running'].includes(m.tournament.status)) return false;
    const closes = m.tournament.teamSheetClosesMinutesBefore;
    if (closes === null || !m.scheduledAt) return true;
    return now.getTime() < m.scheduledAt.getTime() - closes * 60_000;
  }

  private view(m: MatchRow, entryId: string, now: Date) {
    const side = m.homeEntryId === entryId ? 'home' : 'away';
    const opponent = side === 'home' ? shapeSide(m.awayEntry, m.awaySlot, false) : shapeSide(m.homeEntry, m.homeSlot, false);
    const window = m.tournament.disputeWindowHours;
    const canDispute =
      m.status === 'result_entered' &&
      m.disputedAt === null &&
      window !== null &&
      m.resultEnteredAt !== null &&
      now.getTime() <= m.resultEnteredAt.getTime() + window * 3_600_000;
    return {
      id: m.id,
      stageName: m.stage.name,
      areaName: m.area?.name ?? null,
      groupLabel: m.groupLabel,
      round: m.round,
      roundLabel: m.roundLabel,
      matchNumber: m.matchNumber,
      side,
      opponent,
      scheduledAt: m.scheduledAt,
      timezone: m.tournament.timezone,
      venueName: m.venueName,
      status: publicStatus(m.status),
      result: shapeResult(m),
      teamSheet: { open: this.sheetOpen(m, now) },
      dispute: m.disputedAt === null ? null : { state: m.status === 'disputed' ? 'open' : 'resolved' },
      canDispute,
    };
  }
}

const MATCH_SELECT = {
  id: true,
  status: true,
  groupLabel: true,
  round: true,
  roundLabel: true,
  matchNumber: true,
  scheduledAt: true,
  venueName: true,
  homeEntryId: true,
  awayEntryId: true,
  homeSlot: true,
  awaySlot: true,
  resultType: true,
  homeScore: true,
  awayScore: true,
  homePenalties: true,
  awayPenalties: true,
  winnerEntryId: true,
  resultEnteredAt: true,
  disputedAt: true,
  stage: { select: { name: true } },
  area: { select: { name: true } },
  homeEntry: SIDE_ENTRY_SELECT,
  awayEntry: SIDE_ENTRY_SELECT,
  tournament: { select: { timezone: true, status: true, teamSheetClosesMinutesBefore: true, disputeWindowHours: true } },
} satisfies Prisma.TournamentMatchSelect;

type MatchRow = Prisma.TournamentMatchGetPayload<{ select: typeof MATCH_SELECT }>;
