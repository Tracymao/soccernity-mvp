import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { selectGroupsKnockout } from './tournament-progression';
import { resolveStageSettings, ResolvedStageSettings } from './tournament-stage-settings';
import { StageRow, TABLE_MATCH_SELECT, TIE_MATCH_SELECT } from './tournament-stage.query';
import { computeStandings, ManualOrderRow, StandingsEntry, StandingsMatch, StandingsTable, unresolvedTies } from './tournament-standings';

// TRN-4B (Decision Log #799). STANDINGS, COMPUTED ON READ, never stored: the same style as tournament-player-clearance.service.ts. The
// pure rules are in tournament-standings.ts; this reads the matches, entries and recorded manual orders and hands them to it. The
// public routes and the staff routes both ask this one service, so a table can never be spelled two ways.

type Db = Prisma.TransactionClient | PrismaService;

export interface StageTables {
  settings: ResolvedStageSettings;
  tables: StandingsTable[];
  /** The best teams from the next place across the groups, ranked (groups_knockout with bestRunnersUp only). */
  runnersUp: StandingsTable | null;
  manualOrders: ManualOrderRow[];
  ties: ReturnType<typeof unresolvedTies>;
  excludeWithdrawn: boolean;
}

@Injectable()
export class TournamentStandingsService {
  constructor(private readonly prisma: PrismaService) {}

  /** `publishedOnly`: the public view counts only matches a coordinator has published, so an unpublished result is never visible through a table. */
  async forStageArea(db: Db, stage: StageRow, areaId: string | null, opts: { publishedOnly: boolean; excludeWithdrawn?: boolean }): Promise<StageTables> {
    const settings = resolveStageSettings(stage);
    const excludeWithdrawn =
      opts.excludeWithdrawn ?? !!(await db.tournament.findUnique({ where: { id: stage.tournamentId }, select: { excludeWithdrawnFromTables: true } }))?.excludeWithdrawnFromTables;
    const matchRows = await db.tournamentMatch.findMany({
      where: { stageId: stage.id, areaId, tieNumber: null, ...(opts.publishedOnly ? { publishedAt: { not: null } } : {}) },
      select: TABLE_MATCH_SELECT,
    });
    const entryIds = [...new Set(matchRows.flatMap((m) => [m.homeEntryId, m.awayEntryId]).filter((x): x is string => !!x))];
    const entryRows = entryIds.length
      ? await db.tournamentEntry.findMany({ where: { id: { in: entryIds } }, select: { id: true, status: true, team: { select: { id: true, name: true } }, area: { select: { name: true } } } })
      : [];
    const groupOf = new Map<string, string | null>();
    for (const m of matchRows) {
      for (const id of [m.homeEntryId, m.awayEntryId]) if (id && (!groupOf.has(id) || groupOf.get(id) === null)) groupOf.set(id, m.groupLabel);
    }
    const entries: StandingsEntry[] = entryRows.map((e) => ({
      entryId: e.id,
      teamId: e.team.id,
      teamName: e.team.name,
      areaName: e.area.name,
      withdrawn: e.status !== 'approved',
      groupLabel: groupOf.get(e.id) ?? null,
    }));
    const matches: StandingsMatch[] = matchRows.map((m) => ({
      matchNumber: m.matchNumber,
      at: m.scheduledAt ?? m.resultEnteredAt,
      homeEntryId: m.homeEntryId,
      awayEntryId: m.awayEntryId,
      status: m.status,
      resultType: m.resultType,
      homeScore: m.homeScore,
      awayScore: m.awayScore,
      walkoverWinnerEntryId: m.walkoverWinnerEntryId,
    }));
    const manualOrders = (await db.tournamentStandingOrder.findMany({ where: { stageId: stage.id, areaId }, select: { groupLabel: true, position: true, entryId: true } })) as ManualOrderRow[];
    const tables = computeStandings({ entries, matches, settings, excludeWithdrawn, manualOrders });
    const runnersUp = stage.format === 'groups_knockout' && settings.bestRunnersUp > 0 ? selectGroupsKnockout(tables, settings, manualOrders).runnersUp : null;
    const ties = [...tables, ...(runnersUp ? [runnersUp] : [])].flatMap(unresolvedTies);
    return { settings, tables, runnersUp, manualOrders, ties, excludeWithdrawn };
  }

  /** The ties as they would be with NO recorded manual order: what a manual order is checked against. */
  async rawTies(db: Db, stage: StageRow, areaId: string | null): Promise<ReturnType<typeof unresolvedTies>> {
    const full = await this.forStageArea(db, stage, areaId, { publishedOnly: false });
    const settings = full.settings;
    const matchRows = await db.tournamentMatch.findMany({ where: { stageId: stage.id, areaId, tieNumber: null }, select: TABLE_MATCH_SELECT });
    const rows = full.tables.flatMap((t) => t.rows.map((r) => ({ r, groupLabel: t.groupLabel })));
    const entries: StandingsEntry[] = rows.map(({ r, groupLabel }) => ({ entryId: r.entryId, teamId: r.teamId, teamName: r.teamName, areaName: r.areaName, withdrawn: r.withdrawn, groupLabel }));
    const matches: StandingsMatch[] = matchRows.map((m) => ({
      matchNumber: m.matchNumber,
      at: m.scheduledAt ?? m.resultEnteredAt,
      homeEntryId: m.homeEntryId,
      awayEntryId: m.awayEntryId,
      status: m.status,
      resultType: m.resultType,
      homeScore: m.homeScore,
      awayScore: m.awayScore,
      walkoverWinnerEntryId: m.walkoverWinnerEntryId,
    }));
    const bare = computeStandings({ entries, matches, settings, excludeWithdrawn: full.excludeWithdrawn, manualOrders: [] });
    const runnersUp = stage.format === 'groups_knockout' && settings.bestRunnersUp > 0 ? selectGroupsKnockout(bare, settings, []).runnersUp : null;
    return [...bare, ...(runnersUp ? [runnersUp] : [])].flatMap(unresolvedTies);
  }

  /** The legs of every knockout tie in a stage-area, grouped by tie number. */
  async ties(db: Db, stage: StageRow, areaId: string | null) {
    const rows = await db.tournamentMatch.findMany({ where: { stageId: stage.id, areaId, tieNumber: { not: null } }, select: TIE_MATCH_SELECT });
    const byTie = new Map<number, typeof rows>();
    for (const r of rows) byTie.set(r.tieNumber as number, [...(byTie.get(r.tieNumber as number) ?? []), r]);
    return byTie;
  }
}
