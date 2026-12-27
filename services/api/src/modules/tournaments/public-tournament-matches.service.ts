import { openCursor, sealCursor } from '../../signed-cursor/signed-cursor';
import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { PUBLIC_NAME_SELECT } from '../users/public-name.util';
import { PublicMatchesQueryDto } from './dto/public-tournaments-query.dto';
import { MATCH_NOT_FOUND_MESSAGE, PUBLIC_MATCHES_MAX, RESULT_STATUSES } from './tournament-match.constants';
import { MATCH_ORDER, matchKeyset, nextMatchCursor, publicStatus } from './tournament-match.query';
import { SIDE_ENTRY_SELECT, shapeResult, shapeSide } from './tournament-match.shape';
import { MATCH_ORGANISERS_ACTIVE } from './public-tournament-cache';
import { PUBLIC_TOURNAMENT_STATUSES } from './tournament.constants';
import { decodeMatchCursor, encodeMatchCursor } from './tournament.cursor';
import { CLEARANCE_SELECT, TournamentPlayerClearanceService } from './tournament-player-clearance.service';

// TRN-4A, stage 7 (Decision Log #799, #800). What a signed-out visitor may read about matches. Allow-rules, the same
// shape as public-tournaments.service.ts: a field or a row is shown only if it is named here.
//   - Only a PUBLISHED match (publishedAt set), in a tournament that is open, running or finished. A draft, a cancelled
//     tournament and a hidden one answer exactly like one that does not exist. An unpublished match is a 404.
//   - A match whose side is not decided yet shows its slot text.
//   - The status is a public word (scheduled, postponed, cancelled, finished). `disputed` is NEVER a public word: a
//     disputed match reads as the finished match it was, and the dispute and its notes are not returned at all.
//   - The result is the score (and penalties), or "walkover" with its winner.
//   - A match is shown only while every team it names is run by an active account (the rule the team list applies): a
//     match with a side whose organiser is not active is not in the list and is a 404 on its own page.
//   - The match page adds the two team sheets and the scorers ONLY when the tournament shows player names, the caller is
//     signed in, AND only for a match that has a result. A name is a username (never the account name); a person with no username, or who is not
//     `cleared` now, is left out (the goal still counts in the score). When names are off, neither is returned at all.
//   - Never returned: any admin id or name, a dispute or resolution note, the manager's name, an entry id, a user id.

const PUBLIC_MATCH_SELECT = {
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
  stage: { select: { id: true, name: true } },
  area: { select: { id: true, name: true } },
  homeEntry: SIDE_ENTRY_SELECT,
  awayEntry: SIDE_ENTRY_SELECT,
} satisfies Prisma.TournamentMatchSelect;

type PublicMatchRow = Prisma.TournamentMatchGetPayload<{ select: typeof PUBLIC_MATCH_SELECT }>;

const FINISHED: string[] = [...RESULT_STATUSES];

function pageSize(requested: number | undefined): number {
  return Math.min(requested ?? PUBLIC_MATCHES_MAX, PUBLIC_MATCHES_MAX);
}

@Injectable()
export class PublicTournamentMatchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clearance: TournamentPlayerClearanceService,
  ) {}

  async list(tournamentId: string, query: PublicMatchesQueryDto) {
    const tournament = await this.visible(tournamentId);
    const limit = pageSize(query.limit);
    // Public route, no sign-in: the signed-out page limit applies. Past it the answer is an empty last page.
    const opened = openCursor(query.cursor, 'tournaments:matches', false);
    if (opened.exhausted) return { timezone: tournament.timezone, items: [], nextCursor: null };
    const cursor = opened.inner ? decodeMatchCursor(opened.inner) : null;
    const filters: Prisma.TournamentMatchWhereInput[] = [{ tournamentId, publishedAt: { not: null } }, MATCH_ORGANISERS_ACTIVE];
    if (query.stageId) filters.push({ stageId: query.stageId });
    if (query.areaId) filters.push({ areaId: query.areaId });
    if (query.teamId) {
      filters.push({ OR: [{ homeEntry: { is: { teamId: query.teamId } } }, { awayEntry: { is: { teamId: query.teamId } } }] });
    }
    if (query.status === 'finished') filters.push({ status: { in: FINISHED } });
    else if (query.status) filters.push({ status: query.status });
    const rows = await this.prisma.tournamentMatch.findMany({
      where: { AND: [...filters, matchKeyset(cursor)] },
      orderBy: MATCH_ORDER,
      take: limit + 1,
      select: PUBLIC_MATCH_SELECT,
    });
    const next = nextMatchCursor(rows, limit);
    return {
      timezone: tournament.timezone,
      items: rows.slice(0, limit).map((r) => this.shape(r, tournament.timezone)),
      nextCursor: next ? sealCursor(encodeMatchCursor(next), 'tournaments:matches', opened.pages + 1) : null,
    };
  }

  async detail(tournamentId: string, matchId: string, viewerId?: string) {
    const tournament = await this.visible(tournamentId);
    const row = await this.prisma.tournamentMatch.findFirst({
      where: { id: matchId, tournamentId, publishedAt: { not: null }, ...MATCH_ORGANISERS_ACTIVE },
      select: PUBLIC_MATCH_SELECT,
    });
    if (!row) throw new NotFoundException(MATCH_NOT_FOUND_MESSAGE);
    const base = this.shape(row, tournament.timezone);
    // Names off, nobody signed in, or no result yet: neither the sheets nor the scorers are returned at all (not even as
    // empty lists). Player names are for signed-in visitors only.
    if (!viewerId || !tournament.showPlayerNames || !FINISHED.includes(row.status)) return base;
    return { ...base, ...(await this.people(row)) };
  }

  // ---------- internals ----------

  /** The cleared players named for each side and the cleared players credited with a goal, by username only. */
  private async people(row: PublicMatchRow) {
    const named = async (entryId: string | null): Promise<string[]> => {
      if (!entryId) return [];
      const cleared = await this.clearance.findCleared(
        { matchPlayers: { some: { matchId: row.id, entryId } }, user: { is: { username: { not: null } } } },
        { user: { select: { ...CLEARANCE_SELECT.user.select, ...PUBLIC_NAME_SELECT } }, matchPlayers: { where: { matchId: row.id }, select: { shirtNumber: true } } },
      );
      return cleared
        .sort((a, b) => (a.matchPlayers[0]?.shirtNumber ?? 1000) - (b.matchPlayers[0]?.shirtNumber ?? 1000) || (a.user.username ?? '').localeCompare(b.user.username ?? ''))
        .map((p) => p.user.username)
        .filter((n): n is string => !!n);
    };
    const [home, away] = await Promise.all([named(row.homeEntryId), named(row.awayEntryId)]);

    const goals = await this.prisma.tournamentMatchGoal.findMany({
      where: { matchId: row.id, tournamentPlayerId: { not: null } },
      orderBy: [{ minute: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true, entryId: true, ownGoal: true, minute: true, tournamentPlayerId: true },
    });
    const ids = [...new Set(goals.map((g) => g.tournamentPlayerId as string))];
    const scorers = ids.length
      ? await this.clearance.findCleared({ id: { in: ids }, user: { is: { username: { not: null } } } }, { id: true, user: { select: { ...CLEARANCE_SELECT.user.select, ...PUBLIC_NAME_SELECT } } })
      : [];
    const nameById = new Map(scorers.map((s) => [s.id, s.user.username as string]));
    return {
      teamSheets: { home: home.map((publicName) => ({ publicName })), away: away.map((publicName) => ({ publicName })) },
      scorers: goals
        .filter((g) => nameById.has(g.tournamentPlayerId as string))
        .map((g) => ({
          publicName: nameById.get(g.tournamentPlayerId as string) as string,
          side: g.entryId === row.homeEntryId ? ('home' as const) : ('away' as const),
          ownGoal: g.ownGoal,
          minute: g.minute,
        })),
    };
  }

  private shape(m: PublicMatchRow, timezone: string) {
    return {
      id: m.id,
      stageName: m.stage.name,
      areaName: m.area?.name ?? null,
      groupLabel: m.groupLabel,
      round: m.round,
      roundLabel: m.roundLabel,
      matchNumber: m.matchNumber,
      scheduledAt: m.scheduledAt,
      timezone,
      venueName: m.venueName,
      home: shapeSide(m.homeEntry, m.homeSlot, false),
      away: shapeSide(m.awayEntry, m.awaySlot, false),
      status: publicStatus(m.status),
      result: shapeResult(m),
    };
  }

  // A tournament that is not public answers exactly like one that does not exist.
  private async visible(id: string) {
    const t = await this.prisma.tournament.findFirst({
      where: { id, status: { in: [...PUBLIC_TOURNAMENT_STATUSES] } },
      select: { id: true, timezone: true, showPlayerNames: true },
    });
    if (!t) throw new NotFoundException('Tournament not found');
    return t;
  }
}
