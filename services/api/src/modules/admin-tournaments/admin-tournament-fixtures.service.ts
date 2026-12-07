import { HttpException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ADMIN_ACTION_LOG_ACTIONS, ADMIN_ACTION_LOG_TARGET_TYPES } from '../admin-action-log/admin-action-log.constants';
import {
  GenerateAllFixturesDto,
  GenerateFixturesDto,
  ProgressionDto,
  ScheduleMatchesDto,
  StandingOrderDto,
  StandingsQueryDto,
} from '../tournaments/dto/tournament-fixtures.dto';
import { FIXTURE_MESSAGES } from '../tournaments/tournament-fixture.constants';
import { FixtureError, GenerateOutput, generateFixtures } from '../tournaments/tournament-fixtures';
import { lockTournament } from '../tournaments/tournament-lock';
import { assertNotFinished } from '../tournaments/tournament-finished';
import { MATCH_TOURNAMENT_CLOSED_MESSAGE, MATCH_WRITE_TOURNAMENT_STATUSES, RESULT_STATUSES } from '../tournaments/tournament-match.constants';
import { badRequest, conflict, notFound } from '../tournaments/tournament-problem';
import { selectGroupsKnockout, selectRoundRobin, Qualifier, Selection } from '../tournaments/tournament-progression';
import { planSchedule } from '../tournaments/tournament-schedule';
import { newSeed } from '../tournaments/tournament-seeded-random';
import { markRunning } from '../tournaments/tournament-bracket-progress';
import { resolveStageSettings } from '../tournaments/tournament-stage-settings';
import { SCHEDULE_DEFAULT_SLOTS_PER_VENUE } from '../tournaments/tournament-stage.constants';
import { StageRow, TIE_MATCH_SELECT, loadStage, resolveArea } from '../tournaments/tournament-stage.query';
import { TournamentStandingsService } from '../tournaments/tournament-standings.service';
import { pageSize, pageTables, staffRow } from '../tournaments/tournament-standings.view';
import { tieOutcome, toTieLeg } from '../tournaments/tournament-tie';
import { localTimeToUtc } from '../tournaments/tournament-time.util';
import { decodeOffsetCursor, encodeOffsetCursor } from '../tournaments/tournament.cursor';

// TRN-4B (Decision Log #805). The coordinator's routes for fixtures: generate, schedule, record a manual order for a tie, apply
// progression, and read the standings with the ties. Rules every write here keeps (the same as the TRN-4A matches service):
//   - one transaction per write, holding the tournament lock, with the AdminActionLog row in that same transaction;
//   - a preview reads and returns, and writes nothing, not even a log row;
//   - nothing here is about a country, a place, an age band or any number of teams, groups or qualifiers: they come from the
//     stage's settings (tournament-stage.constants.ts holds the defaults);
//   - a response names teams (never a person), and every audit note carries ids, counts and the draw's seed only.

type Tx = Prisma.TransactionClient;
type Db = Tx | PrismaService;
const ACTIONS = ADMIN_ACTION_LOG_ACTIONS;

interface Plan {
  areaId: string | null;
  seed: string | null;
  names: Map<string, string>;
  output: GenerateOutput;
  replaceIds: string[];
}

interface ResultView {
  code: string;
  message: string;
}

const failure = (e: unknown): ResultView | null => {
  if (!(e instanceof HttpException)) return null;
  const body = e.getResponse() as { code?: string; message?: string };
  return typeof body === 'object' && body.code ? { code: body.code, message: String(body.message ?? '') } : null;
};

@Injectable()
export class AdminTournamentFixturesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly standings: TournamentStandingsService,
  ) {}

  // ------------------------------------------------------------------ generate

  async generate(adminId: string, tournamentId: string, stageId: string, dto: GenerateFixturesDto) {
    const run = async (db: Db, write: boolean) => {
      await this.writable(db, tournamentId);
      const stage = await loadStage(db, tournamentId, stageId);
      const areaId = await resolveArea(db, tournamentId, stage, dto.areaId);
      const plan = await this.plan(db, tournamentId, stage, areaId, dto);
      if (write) await this.write(db as Tx, adminId, tournamentId, stage, plan, dto.replace === true);
      return this.view(write, stage, plan);
    };
    if (dto.preview === true) return run(this.prisma, false);
    return this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, tournamentId);
      return run(tx, true);
    });
  }

  /** The convenience route: every area of a per-area stage, one result each. An area that can't be made (too few teams, fixtures already there) is reported and skipped. */
  async generateAll(adminId: string, tournamentId: string, stageId: string, dto: GenerateAllFixturesDto) {
    const run = async (db: Db, write: boolean) => {
      await this.writable(db, tournamentId);
      const stage = await loadStage(db, tournamentId, stageId);
      if (stage.scope !== 'per_area') throw badRequest('generate_all_per_area_only', FIXTURE_MESSAGES.generateAllPerArea);
      const areas = await db.tournamentArea.findMany({ where: { tournamentId }, orderBy: [{ position: 'asc' }, { id: 'asc' }], select: { id: true, name: true } });
      const results: Array<Record<string, unknown>> = [];
      let generated = 0;
      for (const area of areas) {
        try {
          const plan = await this.plan(db, tournamentId, stage, area.id, dto);
          if (write) await this.write(db as Tx, adminId, tournamentId, stage, plan, dto.replace === true);
          generated += plan.output.matches.length;
          results.push({ ...this.view(write, stage, plan), areaName: area.name, ok: true });
        } catch (e) {
          const f = e instanceof FixtureError ? { code: e.code, message: e.message } : failure(e);
          if (!f) throw e;
          results.push({ areaId: area.id, areaName: area.name, ok: false, ...f });
        }
      }
      return { preview: !write, stageId: stage.id, areas: results, matches: generated };
    };
    if (dto.preview === true) return run(this.prisma, false);
    return this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, tournamentId);
      return run(tx, true);
    });
  }

  /** Reads everything generation depends on and refuses in plain words; writes nothing. */
  private async plan(
    db: Db,
    tournamentId: string,
    stage: StageRow,
    areaId: string | null,
    opts: { seed?: string; replace?: boolean; pairings?: Array<{ homeEntryId: string; awayEntryId: string }> },
  ): Promise<Plan> {
    const settings = resolveStageSettings(stage);
    const eligible = await this.eligible(db, tournamentId, stage, areaId);
    if (eligible.length < 2) {
      throw conflict('fixtures_too_few_entries', FIXTURE_MESSAGES.tooFewEntries(eligible.length), { entries: eligible.length });
    }

    const inStage = await db.tournamentMatch.findMany({
      where: { stageId: stage.id },
      select: { id: true, areaId: true, status: true, resultType: true, disputedAt: true, matchNumber: true, tieNumber: true },
    });
    const existing = inStage.filter((m) => m.areaId === areaId);
    let replaceIds: string[] = [];
    if (existing.length > 0) {
      if (opts.replace !== true) throw conflict('fixtures_exist', FIXTURE_MESSAGES.hasMatches(existing.length), { matches: existing.length });
      const sheeted = new Set(
        (await db.tournamentMatchPlayer.findMany({ where: { matchId: { in: existing.map((m) => m.id) } }, select: { matchId: true } })).map((r) => r.matchId),
      );
      const blocking = existing.filter(
        (m) => (RESULT_STATUSES as readonly string[]).includes(m.status) || m.resultType !== null || m.disputedAt !== null || sheeted.has(m.id),
      );
      if (blocking.length > 0) throw conflict('fixtures_replace_blocked', FIXTURE_MESSAGES.replaceBlocked(blocking.length), { blocking: blocking.length });
      if ((await db.tournamentStageAdvance.count({ where: { stageId: stage.id, areaId } })) > 0) {
        throw conflict('fixtures_replace_blocked', FIXTURE_MESSAGES.replaceAfterProgression);
      }
      replaceIds = existing.map((m) => m.id);
    }

    const kept = inStage.filter((m) => !replaceIds.includes(m.id));
    const top = (values: Array<number | null>) => values.reduce<number>((max, v) => Math.max(max, v ?? 0), 0);
    const seed = opts.seed ?? newSeed();
    let output: GenerateOutput;
    try {
      output = generateFixtures({
        format: stage.format,
        entries: eligible.map((e) => e.id),
        settings,
        seed,
        pairings: opts.pairings ?? null,
        firstMatchNumber: top(kept.map((m) => m.matchNumber)) + 1,
        firstTieNumber: top(kept.map((m) => m.tieNumber)) + 1,
      });
    } catch (e) {
      if (e instanceof FixtureError) throw (e.code.startsWith('fixtures_manual') ? badRequest : conflict)(e.code, e.message);
      throw e;
    }
    return {
      areaId,
      seed: settings.seedingMode === 'random' ? seed : null,
      names: new Map(eligible.map((e) => [e.id, e.teamName])),
      output,
      replaceIds,
    };
  }

  private async write(tx: Tx, adminId: string, tournamentId: string, stage: StageRow, plan: Plan, replace: boolean) {
    if (plan.replaceIds.length > 0) {
      await tx.tournamentStandingOrder.deleteMany({ where: { stageId: stage.id, areaId: plan.areaId } });
      await tx.tournamentMatch.deleteMany({ where: { id: { in: plan.replaceIds } } });
    }
    await tx.tournamentMatch.createMany({
      data: plan.output.matches.map((m) => ({
        tournamentId,
        stageId: stage.id,
        areaId: plan.areaId,
        groupLabel: m.groupLabel,
        round: m.round,
        roundLabel: m.roundLabel,
        matchNumber: m.matchNumber,
        tieNumber: m.tieNumber,
        leg: m.leg,
        homeEntryId: m.homeEntryId,
        awayEntryId: m.awayEntryId,
        homeSlot: m.homeSlot,
        awaySlot: m.awaySlot,
        mustHaveWinner: m.mustHaveWinner,
        status: 'scheduled',
        publishedAt: null,
      })),
    });
    await this.log(
      tx,
      adminId,
      ACTIONS.TOURNAMENT_FIXTURES_GENERATED,
      tournamentId,
      `stage=${stage.id} area=${plan.areaId ?? 'none'} entries=${plan.output.summary.entries} matches=${plan.output.matches.length} seed=${plan.seed ?? 'none'} replace=${replace}`,
    );
  }

  private view(written: boolean, stage: StageRow, plan: Plan) {
    const side = (entryId: string | null, slot: string | null) => ({ entryId, teamName: entryId ? (plan.names.get(entryId) ?? null) : null, slot });
    return {
      preview: !written,
      stageId: stage.id,
      areaId: plan.areaId,
      format: stage.format,
      seed: plan.seed,
      replaced: written ? plan.replaceIds.length : 0,
      summary: plan.output.summary,
      matches: plan.output.matches.map((m) => ({
        matchNumber: m.matchNumber,
        groupLabel: m.groupLabel,
        round: m.round,
        roundLabel: m.roundLabel,
        tieNumber: m.tieNumber,
        leg: m.leg,
        mustHaveWinner: m.mustHaveWinner,
        home: side(m.homeEntryId, m.homeSlot),
        away: side(m.awayEntryId, m.awaySlot),
      })),
    };
  }

  /**
   * Who takes part. A per-area stage: the approved entries of the area, in the order they were approved. An overall stage: the entries
   * the stage before it passed on (best places first), or, when it is the first stage, every approved entry.
   */
  private async eligible(db: Db, tournamentId: string, stage: StageRow, areaId: string | null): Promise<Array<{ id: string; teamName: string }>> {
    const select = { id: true, team: { select: { name: true } } } as const;
    const shape = (rows: Array<{ id: string; team: { name: string } }>) => rows.map((r) => ({ id: r.id, teamName: r.team.name }));
    const approved = { tournamentId, status: 'approved' } as const;
    const byApproval = [{ decidedAt: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }] as const;
    if (stage.scope === 'per_area') {
      return shape(await db.tournamentEntry.findMany({ where: { ...approved, areaId: areaId as string }, orderBy: [...byApproval], select }));
    }
    const before = await db.tournamentStage.findMany({ where: { tournamentId, position: { lt: stage.position } }, orderBy: { position: 'desc' }, take: 1, select: { id: true } });
    if (before.length === 0) return shape(await db.tournamentEntry.findMany({ where: approved, orderBy: [...byApproval], select }));
    const advances = await db.tournamentStageAdvance.findMany({
      where: { stageId: before[0].id },
      orderBy: [{ fromPosition: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
      select: { entryId: true },
    });
    if (advances.length === 0) throw conflict('stage_previous_not_applied', FIXTURE_MESSAGES.previousNotApplied);
    const rows = await db.tournamentEntry.findMany({ where: { ...approved, id: { in: advances.map((a) => a.entryId) } }, select });
    const rank = new Map(advances.map((a, i) => [a.entryId, i]));
    return shape(rows.sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0)));
  }

  // ------------------------------------------------------------------ schedule

  async schedule(adminId: string, tournamentId: string, dto: ScheduleMatchesDto) {
    const run = async (db: Db, write: boolean) => {
      const t = await this.writable(db, tournamentId);
      const stage = await loadStage(db, tournamentId, dto.stageId);
      const areaId = await resolveArea(db, tournamentId, stage, dto.areaId);
      const start = localTimeToUtc(dto.startsAt, t.timezone);
      if (!start) throw badRequest('schedule_start_invalid', FIXTURE_MESSAGES.scheduleStartInvalid);
      const venues = [...new Set([...(dto.venues ?? []), ...(dto.venueName ? [dto.venueName] : [])].map((v) => v.trim()).filter(Boolean))];

      const open = await db.tournamentMatch.findMany({
        where: { stageId: stage.id, areaId, status: 'scheduled', scheduledAt: null },
        select: { id: true, matchNumber: true, round: true, leg: true, homeEntryId: true, awayEntryId: true },
      });
      if (open.length === 0) throw conflict('schedule_nothing_to_place', FIXTURE_MESSAGES.scheduleNothing);

      const teams = [...new Set(open.flatMap((m) => [m.homeEntryId, m.awayEntryId]).filter((x): x is string => !!x))];
      const diary = teams.length
        ? await db.tournamentMatch.findMany({
            where: { tournamentId, scheduledAt: { not: null }, status: { not: 'cancelled' }, OR: [{ homeEntryId: { in: teams } }, { awayEntryId: { in: teams } }] },
            select: { homeEntryId: true, awayEntryId: true, scheduledAt: true },
          })
        : [];
      const busy = diary.flatMap((m) =>
        [m.homeEntryId, m.awayEntryId].filter((x): x is string => !!x && teams.includes(x)).map((entryId) => ({ entryId, at: (m.scheduledAt as Date).getTime() })),
      );

      const { placed, unplaced } = planSchedule({
        matches: open,
        startMs: start.getTime(),
        intervalMinutes: dto.intervalMinutes,
        venues,
        slotsPerVenue: dto.slotsPerVenue ?? SCHEDULE_DEFAULT_SLOTS_PER_VENUE,
        busy,
      });
      if (write) {
        const tx = db as Tx;
        for (const p of placed) {
          await tx.tournamentMatch.update({ where: { id: p.id }, data: { scheduledAt: p.scheduledAt, ...(p.venueName ? { venueName: p.venueName } : {}) } });
        }
        await this.log(tx, adminId, ACTIONS.TOURNAMENT_FIXTURES_SCHEDULED, tournamentId, `stage=${stage.id} area=${areaId ?? 'none'} placed=${placed.length} unplaced=${unplaced.length}`);
      }
      return { preview: !write, stageId: stage.id, areaId, timezone: t.timezone, placed, unplaced };
    };
    if (dto.preview === true) return run(this.prisma, false);
    return this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, tournamentId);
      return run(tx, true);
    });
  }

  // ------------------------------------------------------------------ standings

  async standingsFor(tournamentId: string, stageId: string, query: StandingsQueryDto) {
    await this.tournament(this.prisma, tournamentId);
    const stage = await loadStage(this.prisma, tournamentId, stageId);
    if (stage.format === 'knockout') throw conflict('stage_has_no_table', FIXTURE_MESSAGES.noTable);
    const areaId = await resolveArea(this.prisma, tournamentId, stage, query.areaId);
    const full = await this.standings.forStageArea(this.prisma, stage, areaId, { publishedOnly: false });
    const all = [...full.tables, ...(full.runnersUp ? [full.runnersUp] : [])].filter((t) => query.group === undefined || t.groupLabel === query.group);
    const offset = query.cursor ? decodeOffsetCursor(query.cursor) : 0;
    const page = pageTables(all, offset, pageSize(query.limit), staffRow, (t, rows) => ({ groupLabel: t.groupLabel, rows }));
    return {
      stageId: stage.id,
      areaId,
      settings: {
        pointsWin: full.settings.pointsWin,
        pointsDraw: full.settings.pointsDraw,
        pointsLoss: full.settings.pointsLoss,
        tieBreakers: full.settings.tieBreakers,
        walkoverScore: full.settings.walkoverScore,
      },
      excludeWithdrawn: full.excludeWithdrawn,
      tables: page.items,
      // Where teams are still level after every tie-break and no manual order is recorded.
      unresolvedTies: full.ties,
      nextCursor: page.next === null ? null : encodeOffsetCursor(page.next),
    };
  }

  /** The lots are drawn on paper and typed here. Only a tie that really exists (and is exactly these teams) can be ordered. */
  async setStandingsOrder(adminId: string, tournamentId: string, stageId: string, dto: StandingOrderDto) {
    if (new Set(dto.entryIds).size !== dto.entryIds.length) throw badRequest('standings_order_duplicate', FIXTURE_MESSAGES.noTie);
    await this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, tournamentId);
      await this.writable(tx, tournamentId);
      const stage = await loadStage(tx, tournamentId, stageId);
      if (stage.format === 'knockout') throw conflict('stage_has_no_table', FIXTURE_MESSAGES.noTable);
      const areaId = await resolveArea(tx, tournamentId, stage, dto.areaId);
      const group = dto.group ?? null;
      const ties = await this.standings.rawTies(tx, stage, areaId);
      const wanted = [...dto.entryIds].sort().join('|');
      const tie = ties.find((t) => t.groupLabel === group && [...t.entryIds].sort().join('|') === wanted);
      if (!tie) throw conflict('standings_order_not_tied', FIXTURE_MESSAGES.orderNotInTie);
      await tx.tournamentStandingOrder.deleteMany({ where: { stageId: stage.id, entryId: { in: dto.entryIds } } });
      await tx.tournamentStandingOrder.createMany({
        data: dto.entryIds.map((entryId, i) => ({ stageId: stage.id, areaId, groupLabel: group, position: i + 1, entryId })),
      });
      await this.log(tx, adminId, ACTIONS.TOURNAMENT_STANDINGS_ORDER_SET, tournamentId, `stage=${stage.id} area=${areaId ?? 'none'} group=${group ?? 'none'} entries=${dto.entryIds.length}`);
    });
    return this.standingsFor(tournamentId, stageId, { areaId: dto.areaId, group: dto.group });
  }

  // ------------------------------------------------------------------ progression

  async progression(adminId: string, tournamentId: string, stageId: string, dto: ProgressionDto) {
    const run = async (db: Db, write: boolean) => {
      await this.writable(db, tournamentId);
      const stage = await loadStage(db, tournamentId, stageId);
      const areaId = await resolveArea(db, tournamentId, stage, dto.areaId);
      const settings = resolveStageSettings(stage);

      const matches = await db.tournamentMatch.findMany({
        where: { stageId: stage.id, areaId },
        select: { id: true, status: true, tieNumber: true, round: true, homeEntryId: true, awayEntryId: true, homeSlot: true, awaySlot: true },
      });
      if (matches.length === 0) throw conflict('progression_no_matches', FIXTURE_MESSAGES.noMatches);
      // A groups-then-knockout stage passes teams into ITS OWN knockout, which is still to be played: only the group matches decide.
      const deciding = stage.format === 'groups_knockout' ? matches.filter((m) => m.tieNumber === null) : matches;
      const disputed = deciding.filter((m) => m.status === 'disputed').length;
      if (disputed > 0) throw conflict('progression_disputed', FIXTURE_MESSAGES.disputedBlocks(disputed), { matches: disputed });
      const unfinished = deciding.filter((m) => m.status !== 'confirmed' && m.status !== 'cancelled').length;
      if (unfinished > 0) throw conflict('progression_not_confirmed', FIXTURE_MESSAGES.notAllConfirmed(unfinished), { matches: unfinished });
      if ((await db.tournamentStageAdvance.count({ where: { stageId: stage.id, areaId } })) > 0) {
        throw conflict('progression_already_applied', FIXTURE_MESSAGES.alreadyApplied);
      }

      let selection: Selection;
      if (stage.format === 'knockout') {
        selection = await this.finalists(db, stage, areaId, settings.qualifiersPerArea, settings.walkoverScore);
      } else {
        const full = await this.standings.forStageArea(db, stage, areaId, { publishedOnly: false });
        if (full.tables.length === 0) throw conflict('progression_no_matches', FIXTURE_MESSAGES.noMatches);
        selection =
          stage.format === 'round_robin' ? selectRoundRobin(full.tables[0], settings) : selectGroupsKnockout(full.tables, settings, full.manualOrders);
      }
      if (selection.blockers.length > 0) throw conflict('progression_tie_unresolved', FIXTURE_MESSAGES.tieBlocks, { blockers: selection.blockers });

      const waiting = matches.filter((m) => (m.homeSlot && selection.slots[m.homeSlot]) || (m.awaySlot && selection.slots[m.awaySlot]));
      const slotsToFill = waiting.reduce((n, m) => n + (m.homeSlot && selection.slots[m.homeSlot] ? 1 : 0) + (m.awaySlot && selection.slots[m.awaySlot] ? 1 : 0), 0);
      const names = await this.teamNames(db, selection.qualifiers.map((q) => q.entryId));
      if (write) {
        const tx = db as Tx;
        await tx.tournamentStageAdvance.createMany({
          data: selection.qualifiers.map((q) => ({ stageId: stage.id, areaId, entryId: q.entryId, fromPosition: q.fromPosition, groupLabel: q.groupLabel })),
        });
        for (const m of waiting) {
          const data: Prisma.TournamentMatchUncheckedUpdateInput = {};
          if (m.homeSlot && selection.slots[m.homeSlot]) Object.assign(data, { homeEntryId: selection.slots[m.homeSlot], homeSlot: null });
          if (m.awaySlot && selection.slots[m.awaySlot]) Object.assign(data, { awayEntryId: selection.slots[m.awaySlot], awaySlot: null });
          await tx.tournamentMatch.update({ where: { id: m.id }, data });
        }
        await this.finishRoundRobin(tx, stage);
        await markRunning(tx, stage.id);
        await this.log(tx, adminId, ACTIONS.TOURNAMENT_PROGRESSION_APPLIED, tournamentId, `stage=${stage.id} area=${areaId ?? 'none'} advanced=${selection.qualifiers.length} slotsFilled=${slotsToFill}`);
      }
      return {
        preview: !write,
        stageId: stage.id,
        areaId,
        advances: selection.qualifiers.map((q) => ({ entryId: q.entryId, teamName: names.get(q.entryId) ?? null, groupLabel: q.groupLabel, fromPosition: q.fromPosition, kind: q.kind })),
        slotsFilled: slotsToFill,
      };
    };
    if (dto.preview === true) return run(this.prisma, false);
    return this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, tournamentId);
      return run(tx, true);
    });
  }

  /** A knockout passes on its champion and, if the stage asks for two, the beaten finalist. */
  private async finalists(db: Db, stage: StageRow, areaId: string | null, quota: number, walkoverScore: number): Promise<Selection> {
    const rows = await db.tournamentMatch.findMany({ where: { stageId: stage.id, areaId, tieNumber: { not: null } }, select: TIE_MATCH_SELECT });
    const last = rows.reduce((max, r) => Math.max(max, r.round ?? 0), 0);
    const finalLegs = rows.filter((r) => (r.round ?? 0) === last);
    const outcome = tieOutcome(finalLegs.map(toTieLeg), finalLegs.length, walkoverScore);
    if (!outcome.decided || finalLegs.some((l) => l.status !== 'confirmed')) throw conflict('progression_final_not_decided', FIXTURE_MESSAGES.finalNotDecided);
    const sides = [...new Set(finalLegs.flatMap((l) => [l.homeEntryId, l.awayEntryId]).filter((x): x is string => !!x))];
    const beaten = sides.find((id) => id !== outcome.winnerEntryId) ?? null;
    const qualifiers: Qualifier[] = [{ entryId: outcome.winnerEntryId, groupLabel: null, fromPosition: 1, kind: 'place' }];
    if (quota > 1 && beaten) qualifiers.push({ entryId: beaten, groupLabel: null, fromPosition: 2, kind: 'place' });
    return { qualifiers, blockers: [], slots: {}, runnersUp: null };
  }

  /** A round-robin stage is finished once every area that has matches has passed its teams on. A knockout finishes on its final. */
  private async finishRoundRobin(tx: Tx, stage: StageRow) {
    if (stage.format !== 'round_robin') return;
    const played = new Set((await tx.tournamentMatch.findMany({ where: { stageId: stage.id }, select: { areaId: true } })).map((m) => m.areaId));
    const advanced = new Set((await tx.tournamentStageAdvance.findMany({ where: { stageId: stage.id }, select: { areaId: true } })).map((a) => a.areaId));
    if ([...played].every((a) => advanced.has(a))) await tx.tournamentStage.updateMany({ where: { id: stage.id, status: { not: 'finished' } }, data: { status: 'finished' } });
  }

  // ------------------------------------------------------------------ helpers

  private async teamNames(db: Db, entryIds: string[]): Promise<Map<string, string>> {
    if (entryIds.length === 0) return new Map();
    const rows = await db.tournamentEntry.findMany({ where: { id: { in: entryIds } }, select: { id: true, team: { select: { name: true } } } });
    return new Map(rows.map((r) => [r.id, r.team.name]));
  }

  private async tournament(db: Db, id: string) {
    const t = await db.tournament.findUnique({ where: { id }, select: { id: true, status: true, timezone: true } });
    if (!t) throw notFound('tournament_not_found', 'Tournament not found');
    return t;
  }

  /** The tournament, if it is taking match changes (open or running: the same rule as the TRN-4A matches routes). */
  private async writable(db: Db, id: string) {
    const t = await this.tournament(db, id);
    assertNotFinished(t.status); // TRN-4F1: a finished tournament refuses every fixture write with one plain 409.
    if (!(MATCH_WRITE_TOURNAMENT_STATUSES as readonly string[]).includes(t.status)) {
      throw conflict('tournament_matches_closed', MATCH_TOURNAMENT_CLOSED_MESSAGE, { tournamentStatus: t.status });
    }
    return t;
  }

  private async log(tx: Tx, adminId: string, action: string, tournamentId: string, notes: string) {
    await tx.adminActionLog.create({ data: { adminId, action, targetType: ADMIN_ACTION_LOG_TARGET_TYPES.TOURNAMENT, targetId: tournamentId, notes } });
  }
}
