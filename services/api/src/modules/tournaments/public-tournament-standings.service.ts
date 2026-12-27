import { openCursor, sealCursor } from '../../signed-cursor/signed-cursor';
import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { BracketQueryDto, StandingsQueryDto } from './dto/tournament-fixtures.dto';
import { FIXTURE_MESSAGES } from './tournament-fixture.constants';
import { SIDE_ENTRY_SELECT, shapeResult, shapeSide } from './tournament-match.shape';
import { publicStatus } from './tournament-match.query';
import { conflict } from './tournament-problem';
import { loadStage, resolveArea } from './tournament-stage.query';
import { TournamentStandingsService } from './tournament-standings.service';
import { pageSize, pageTables, publicRow } from './tournament-standings.view';
import { tieOutcome, toTieLeg } from './tournament-tie';
import { resolveStageSettings } from './tournament-stage-settings';
import { PUBLIC_TOURNAMENT_STATUSES } from './tournament.constants';
import { decodeOffsetCursor, encodeOffsetCursor } from './tournament.cursor';
import { ORGANISER_ACTIVE } from './public-tournament-cache';

// TRN-4B (Decision Log #805). What a signed-out visitor may read about a stage's table and its bracket. The same allow-rule as
// the other public tournament reads:
//   - a tournament that is not open, running or finished answers exactly like one that does not exist;
//   - a table counts PUBLISHED matches only, so an unpublished result is never readable through a total;
//   - a row is team name, area and numbers: no entry id, no username, no admin data, no tie notes;
//   - a team run by an account that is not active is not shown (the rule the team list applies): its row is left out of a table
//     (the other rows keep the position they were computed with) and a tie that names it is left out of the bracket;
//   - the bracket shows PUBLISHED matches only, a side that is not decided yet as its slot text, and a tie's winner only once every
//     leg of it is published and confirmed.

const BRACKET_SELECT = {
  id: true,
  round: true,
  roundLabel: true,
  tieNumber: true,
  leg: true,
  matchNumber: true,
  scheduledAt: true,
  venueName: true,
  status: true,
  publishedAt: true,
  mustHaveWinner: true,
  resultType: true,
  homeScore: true,
  awayScore: true,
  homePenalties: true,
  awayPenalties: true,
  winnerEntryId: true,
  walkoverWinnerEntryId: true,
  homeEntryId: true,
  awayEntryId: true,
  homeSlot: true,
  awaySlot: true,
  homeEntry: SIDE_ENTRY_SELECT,
  awayEntry: SIDE_ENTRY_SELECT,
} satisfies Prisma.TournamentMatchSelect;
type BracketRow = Prisma.TournamentMatchGetPayload<{ select: typeof BRACKET_SELECT }>;

@Injectable()
export class PublicTournamentStandingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly standings: TournamentStandingsService,
  ) {}

  async standingsFor(tournamentId: string, stageId: string, query: StandingsQueryDto) {
    await this.visible(tournamentId);
    const stage = await loadStage(this.prisma, tournamentId, stageId);
    if (stage.format === 'knockout') throw conflict('stage_has_no_table', FIXTURE_MESSAGES.noTable);
    const areaId = await resolveArea(this.prisma, tournamentId, stage, query.areaId);
    const full = await this.standings.forStageArea(this.prisma, stage, areaId, { publishedOnly: true });
    const shown = await this.shownEntryIds(tournamentId, [...full.tables, ...(full.runnersUp ? [full.runnersUp] : [])].flatMap((t) => t.rows.map((r) => r.entryId)));
    const all = [...full.tables, ...(full.runnersUp ? [full.runnersUp] : [])]
      .filter((t) => query.group === undefined || t.groupLabel === query.group)
      .map((t) => ({ ...t, rows: t.rows.filter((r) => shown.has(r.entryId)) }));
    // Public route, no sign-in: the signed-out page limit applies. Past it the offset is the end, so the page is empty.
    const opened = openCursor(query.cursor, 'tournaments:standings', false);
    const offset = opened.exhausted ? all.length : opened.inner ? decodeOffsetCursor(opened.inner) : 0;
    const page = pageTables(all, offset, pageSize(query.limit), publicRow, (t, rows) => ({ groupLabel: t.groupLabel, rows }));
    return {
      stageName: stage.name,
      pointsWin: full.settings.pointsWin,
      pointsDraw: full.settings.pointsDraw,
      pointsLoss: full.settings.pointsLoss,
      tables: page.items,
      nextCursor: page.next === null ? null : sealCursor(encodeOffsetCursor(page.next), 'tournaments:standings', opened.pages + 1),
    };
  }

  async bracket(tournamentId: string, stageId: string, query: BracketQueryDto) {
    const tournament = await this.visible(tournamentId);
    const stage = await loadStage(this.prisma, tournamentId, stageId);
    if (stage.format === 'round_robin') throw conflict('stage_has_no_bracket', 'A round-robin stage has no bracket. Read its table instead.');
    const areaId = await resolveArea(this.prisma, tournamentId, stage, query.areaId);
    const settings = resolveStageSettings(stage);
    const rows = await this.prisma.tournamentMatch.findMany({
      where: { stageId: stage.id, areaId, tieNumber: { not: null } },
      orderBy: [{ round: 'asc' }, { tieNumber: 'asc' }, { leg: 'asc' }],
      select: BRACKET_SELECT,
    });
    const shown = await this.shownEntryIds(
      tournamentId,
      rows.flatMap((r) => [r.homeEntryId, r.awayEntryId]).filter((id): id is string => id !== null),
    );
    const byTie = new Map<number, BracketRow[]>();
    for (const r of rows) byTie.set(r.tieNumber as number, [...(byTie.get(r.tieNumber as number) ?? []), r]);
    // A tie that names a team whose organiser is not active is left out whole (a half-shown tie would give a wrong winner).
    for (const [tieNumber, legs] of byTie) {
      if (legs.some((l) => [l.homeEntryId, l.awayEntryId].some((id) => id !== null && !shown.has(id)))) byTie.delete(tieNumber);
    }

    const rounds = new Map<number, { round: number; roundLabel: string | null; ties: unknown[] }>();
    for (const [tieNumber, legs] of byTie) {
      const published = legs.filter((l) => l.publishedAt !== null);
      if (published.length === 0) continue;
      const first = legs[0];
      const round = first.round ?? 0;
      const entry = rounds.get(round) ?? { round, roundLabel: first.roundLabel, ties: [] };
      // The winner only once every leg is out in the open and confirmed: an unpublished leg is never counted.
      const decided = published.length === legs.length && legs.every((l) => l.status === 'confirmed') ? tieOutcome(legs.map(toTieLeg), legs.length, settings.walkoverScore) : null;
      const winnerEntryId = decided && decided.decided ? decided.winnerEntryId : null;
      const head = published[0];
      entry.ties.push({
        tieNumber,
        legs: published.map((l) => ({
          id: l.id,
          leg: l.leg,
          matchNumber: l.matchNumber,
          scheduledAt: l.scheduledAt,
          timezone: tournament.timezone,
          venueName: l.venueName,
          home: shapeSide(l.homeEntry, l.homeSlot, false),
          away: shapeSide(l.awayEntry, l.awaySlot, false),
          status: publicStatus(l.status),
          result: shapeResult(l),
        })),
        winner: winnerEntryId === null ? null : winnerEntryId === head.homeEntryId ? 'home' : winnerEntryId === head.awayEntryId ? 'away' : null,
      });
      rounds.set(round, entry);
    }
    return {
      stageName: stage.name,
      areaId,
      twoLegs: settings.legs === 2,
      rounds: [...rounds.values()].sort((a, b) => a.round - b.round),
    };
  }

  /** Of these entries, the ones whose team is run by an active account. An entry nobody can vouch for is not in the set. */
  private async shownEntryIds(tournamentId: string, entryIds: string[]): Promise<Set<string>> {
    const ids = [...new Set(entryIds)];
    if (ids.length === 0) return new Set();
    const rows = await this.prisma.tournamentEntry.findMany({
      where: { tournamentId, id: { in: ids }, ...ORGANISER_ACTIVE },
      select: { id: true },
    });
    return new Set(rows.map((r) => r.id));
  }

  private async visible(id: string) {
    const t = await this.prisma.tournament.findFirst({ where: { id, status: { in: [...PUBLIC_TOURNAMENT_STATUSES] } }, select: { id: true, timezone: true } });
    if (!t) throw new NotFoundException('Tournament not found');
    return t;
  }
}
