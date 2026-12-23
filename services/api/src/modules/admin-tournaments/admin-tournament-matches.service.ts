import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { APP_CLOCK, Clock } from '../../clock/clock';
import { hasSuperadminRank } from '../admin/guards/admin-role-access';
import { PrismaService } from '../../prisma/prisma.service';
import { ADMIN_ACTION_LOG_ACTIONS, ADMIN_ACTION_LOG_TARGET_TYPES } from '../admin-action-log/admin-action-log.constants';
import {
  CancelMatchDto,
  CreateMatchDto,
  ListMatchesQueryDto,
  MatchResultDto,
  PublishStageMatchesDto,
  RescheduleMatchDto,
  ResolveDisputeDto,
  TeamSheetDto,
  UpdateMatchDto,
} from '../tournaments/dto/tournament-match.dto';
import {
  ADMIN_MATCHES_PAGE_SIZE,
  MATCH_NOT_FOUND_MESSAGE,
  MATCH_TOURNAMENT_CLOSED_MESSAGE,
  MATCH_WRITE_TOURNAMENT_STATUSES,
  OPEN_STATUSES,
  PLAYER_WITHDRAWN_LABEL,
  RESULT_STATUSES,
} from '../tournaments/tournament-match.constants';
import { STAGE_DEFAULTS } from '../tournaments/tournament-stage.constants';
import { MATCH_ORDER, matchKeyset, nextMatchCursor } from '../tournaments/tournament-match.query';
import { evaluateResult, describeResult, StoredResult } from '../tournaments/tournament-match-result';
import { afterConfirm, beforeReopen, markRunning, reopenImpactOf } from '../tournaments/tournament-bracket-progress';
import { assertNotFinished } from '../tournaments/tournament-finished';
import { FIXTURE_MESSAGES } from '../tournaments/tournament-fixture.constants';
import { TIE_MATCH_SELECT } from '../tournaments/tournament-stage.query';
import { priorGoalsFor, toTieLeg } from '../tournaments/tournament-tie';
import { SIDE_ENTRY_SELECT, shapeResult, shapeSide } from '../tournaments/tournament-match.shape';
import { MatchAction, MatchActor, refusalFor, transitionFor } from '../tournaments/tournament-match-state';
import { createTournamentNotice } from '../tournaments/tournament-notice';
import { lockTournament } from '../tournaments/tournament-lock';
import { CLEARANCE_SELECT, TournamentPlayerClearanceService } from '../tournaments/tournament-player-clearance.service';
import { badRequest, conflict, forbidden, notFound } from '../tournaments/tournament-problem';
import { TournamentTeamSheetService } from '../tournaments/tournament-team-sheet.service';
import { decodeMatchCursor, encodeMatchCursor } from '../tournaments/tournament.cursor';
import { TOURNAMENT_NOT_FOUND_MESSAGE } from '../tournaments/tournament.constants';
import { PUBLIC_NAME_SELECT, resolvePublicName } from '../users/public-name.util';

// TRN-4A (Decision Log #798). The coordinator's and the superadmin's side of a tournament match.
//
// Rules every path here keeps:
//   - one transaction per write, holding the tournament lock, with the AdminActionLog row written in that same
//     transaction, so a log row exists exactly when the change committed;
//   - EVERY status change goes through tournament-match-state.ts (`transitionFor`) and a guarded `updateMany` on the
//     status read under the lock, so two coordinators acting at once cannot both win;
//   - the winner of a match is computed by evaluateResult (tournament-match-result.ts), never read from the request;
//   - a match is its own record: nothing here touches the grassroots Fixture or Competition*;
//   - nothing here names a country, a place, an age band, a number of teams or groups, a match length or a points system;
//   - what comes back about a person is a username (resolvePublicName) and a clearance label, nothing else: no date of
//     birth, no age, no contact, no account name. No admin id or name is returned either.
//   - audit notes carry scores, codes, field names and ids only, never a username or a name and never typed text.

type Tx = Prisma.TransactionClient;
const ACTIONS = ADMIN_ACTION_LOG_ACTIONS;

const matchNotFound = () => notFound('tournament_match_not_found', MATCH_NOT_FOUND_MESSAGE);
const tournamentNotFound = () => notFound('tournament_not_found', TOURNAMENT_NOT_FOUND_MESSAGE);

const MATCH_SELECT = {
  id: true,
  tournamentId: true,
  stageId: true,
  areaId: true,
  groupLabel: true,
  round: true,
  roundLabel: true,
  matchNumber: true,
  tieNumber: true,
  leg: true,
  homeEntryId: true,
  awayEntryId: true,
  homeSlot: true,
  awaySlot: true,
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
  resultEnteredAt: true,
  confirmedAt: true,
  disputedAt: true,
  disputeNote: true,
  disputeResolvedAt: true,
  resolutionNote: true,
  createdAt: true,
  updatedAt: true,
  stage: { select: { id: true, name: true, scope: true, walkoverScore: true } },
  area: { select: { id: true, name: true } },
  homeEntry: SIDE_ENTRY_SELECT,
  awayEntry: SIDE_ENTRY_SELECT,
} satisfies Prisma.TournamentMatchSelect;

type MatchRow = Prisma.TournamentMatchGetPayload<{ select: typeof MATCH_SELECT }>;

/** What the state machine needs to know of the caller. A superadmin is a coordinator who can also reopen. */
export const actorOf = (role: string): MatchActor => (hasSuperadminRank(role) ? 'superadmin' : 'coordinator');

@Injectable()
export class AdminTournamentMatchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clearance: TournamentPlayerClearanceService,
    private readonly sheets: TournamentTeamSheetService,
    @Inject(APP_CLOCK) private readonly clock: Clock,
  ) {}

  // ---------------------------------------------------------------- reads

  async list(tournamentId: string, query: ListMatchesQueryDto) {
    await this.loadTournament(this.prisma, tournamentId);
    const limit = query.limit ?? ADMIN_MATCHES_PAGE_SIZE;
    const cursor = query.cursor ? decodeMatchCursor(query.cursor) : null;
    const filters: Prisma.TournamentMatchWhereInput[] = [{ tournamentId }];
    if (query.stageId) filters.push({ stageId: query.stageId });
    if (query.areaId) filters.push({ areaId: query.areaId });
    if (query.status) filters.push({ status: query.status });
    if (query.entryId) filters.push({ OR: [{ homeEntryId: query.entryId }, { awayEntryId: query.entryId }] });
    if (query.from) filters.push({ scheduledAt: { gte: new Date(query.from) } });
    if (query.to) filters.push({ scheduledAt: { lte: new Date(query.to) } });
    const rows = await this.prisma.tournamentMatch.findMany({
      where: { AND: [...filters, matchKeyset(cursor)] },
      orderBy: MATCH_ORDER,
      take: limit + 1,
      select: MATCH_SELECT,
    });
    const next = nextMatchCursor(rows, limit);
    const disputed = await this.prisma.tournamentMatch.count({ where: { tournamentId, status: 'disputed' } });
    return {
      items: rows.slice(0, limit).map((r) => this.view(r)),
      nextCursor: next ? encodeMatchCursor(next) : null,
      disputedCount: disputed,
    };
  }

  async detail(tournamentId: string, matchId: string) {
    const row = await this.prisma.tournamentMatch.findFirst({ where: { id: matchId, tournamentId }, select: MATCH_SELECT });
    if (!row) throw matchNotFound();
    return this.fullView(this.prisma, row);
  }

  // --------------------------------------------------------------- create

  async create(adminId: string, tournamentId: string, dto: CreateMatchDto) {
    const id = await this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, tournamentId);
      await this.writableTournament(tx, tournamentId);
      const stage = await tx.tournamentStage.findFirst({ where: { id: dto.stageId, tournamentId }, select: { id: true, scope: true } });
      if (!stage) throw notFound('tournament_stage_not_found', 'Stage not found');
      const areaId = await this.checkArea(tx, tournamentId, stage.scope, dto.areaId ?? null);
      const sides = {
        homeEntryId: dto.homeEntryId ?? null,
        awayEntryId: dto.awayEntryId ?? null,
        homeSlot: dto.homeSlot ?? null,
        awaySlot: dto.awaySlot ?? null,
      };
      await this.checkSides(tx, tournamentId, stage.scope, areaId, sides);
      if (dto.matchNumber != null) await this.assertNumberFree(tx, stage.id, dto.matchNumber, null);
      const created = await tx.tournamentMatch.create({
        data: {
          tournamentId,
          stageId: stage.id,
          areaId,
          groupLabel: dto.groupLabel ?? null,
          round: dto.round ?? null,
          roundLabel: dto.roundLabel ?? null,
          matchNumber: dto.matchNumber ?? null,
          ...sides,
          scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null,
          venueName: dto.venueName ?? null,
          mustHaveWinner: dto.mustHaveWinner === true,
        },
        select: { id: true },
      });
      const set = [sides.homeEntryId || sides.homeSlot, sides.awayEntryId || sides.awaySlot].filter(Boolean).length;
      await this.log(tx, adminId, ACTIONS.TOURNAMENT_MATCH_CREATED, created.id, `stage=${stage.id} area=${areaId ?? 'none'} sides=${set} mustHaveWinner=${dto.mustHaveWinner === true}`);
      return created.id;
    });
    return this.detail(tournamentId, id);
  }

  // --------------------------------------------------------------- update

  async update(adminId: string, tournamentId: string, matchId: string, dto: UpdateMatchDto) {
    const fields = Object.entries(dto)
      .filter(([, v]) => v !== undefined)
      .map(([k]) => k);
    if (fields.length === 0) throw badRequest('tournament_match_nothing_to_update', 'No field to update');
    const sideFields = ['homeEntryId', 'awayEntryId', 'homeSlot', 'awaySlot', 'mustHaveWinner'];
    const touchesSides = fields.some((f) => sideFields.includes(f));

    await this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, tournamentId);
      await this.writableTournament(tx, tournamentId);
      const m = await this.lockedMatch(tx, tournamentId, matchId);
      if (m.status === 'cancelled') throw conflict('match_state_invalid', 'A cancelled match can’t be changed.', { from: m.status });
      if (touchesSides && !(OPEN_STATUSES as readonly string[]).includes(m.status)) {
        throw conflict('match_has_result', 'The teams of a match with a result can’t be changed.', { from: m.status });
      }

      const data: Prisma.TournamentMatchUncheckedUpdateInput = {};
      if (dto.scheduledAt !== undefined) data.scheduledAt = dto.scheduledAt ? new Date(dto.scheduledAt) : null;
      if (dto.venueName !== undefined) data.venueName = dto.venueName;
      if (dto.round !== undefined) data.round = dto.round;
      if (dto.roundLabel !== undefined) data.roundLabel = dto.roundLabel;
      if (dto.groupLabel !== undefined) data.groupLabel = dto.groupLabel;
      if (dto.mustHaveWinner !== undefined) data.mustHaveWinner = dto.mustHaveWinner;
      if (dto.matchNumber !== undefined) {
        if (dto.matchNumber !== null) await this.assertNumberFree(tx, m.stageId, dto.matchNumber, m.id);
        data.matchNumber = dto.matchNumber;
      }
      if (touchesSides) {
        // Setting a team clears that side's waiting slot, and setting a slot clears that side's team, unless the request
        // says both (which checkSides refuses).
        const next = {
          homeEntryId: dto.homeEntryId !== undefined ? dto.homeEntryId : m.homeEntryId,
          awayEntryId: dto.awayEntryId !== undefined ? dto.awayEntryId : m.awayEntryId,
          homeSlot: dto.homeSlot !== undefined ? dto.homeSlot : m.homeSlot,
          awaySlot: dto.awaySlot !== undefined ? dto.awaySlot : m.awaySlot,
        };
        if (dto.homeEntryId && dto.homeSlot === undefined) next.homeSlot = null;
        if (dto.homeSlot && dto.homeEntryId === undefined) next.homeEntryId = null;
        if (dto.awayEntryId && dto.awaySlot === undefined) next.awaySlot = null;
        if (dto.awaySlot && dto.awayEntryId === undefined) next.awayEntryId = null;
        await this.checkSides(tx, tournamentId, m.stage.scope, m.areaId, next);
        Object.assign(data, next);
        // A side that is no longer in the match takes its team sheet with it.
        const keep = [next.homeEntryId, next.awayEntryId].filter((x): x is string => !!x);
        await tx.tournamentMatchPlayer.deleteMany({ where: { matchId, entryId: { notIn: keep } } });
      }
      await this.guarded(tx, matchId, m.status, data);
      await this.log(tx, adminId, ACTIONS.TOURNAMENT_MATCH_UPDATED, matchId, `fields=${fields.join(',')}`);
    });
    return this.detail(tournamentId, matchId);
  }

  // ------------------------------------------- postpone, cancel, reschedule

  postpone(adminId: string, role: string, tournamentId: string, matchId: string) {
    return this.simple(adminId, role, tournamentId, matchId, 'postpone', {}, ACTIONS.TOURNAMENT_MATCH_POSTPONED, 'from=scheduled');
  }

  cancel(adminId: string, role: string, tournamentId: string, matchId: string, dto: CancelMatchDto) {
    // The staff note is kept in resolutionNote (staff only). It is never copied into the audit note.
    return this.simple(adminId, role, tournamentId, matchId, 'cancel', { resolutionNote: dto.note ?? null }, ACTIONS.TOURNAMENT_MATCH_CANCELLED, `note=${dto.note ? 'yes' : 'no'}`);
  }

  reschedule(adminId: string, role: string, tournamentId: string, matchId: string, dto: RescheduleMatchDto) {
    return this.simple(adminId, role, tournamentId, matchId, 'reschedule', { scheduledAt: new Date(dto.scheduledAt) }, ACTIONS.TOURNAMENT_MATCH_UPDATED, 'rescheduled');
  }

  private async simple(
    adminId: string,
    role: string,
    tournamentId: string,
    matchId: string,
    action: MatchAction,
    data: Prisma.TournamentMatchUncheckedUpdateInput,
    logAction: string,
    notes: string,
  ) {
    await this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, tournamentId);
      await this.writableTournament(tx, tournamentId);
      const m = await this.lockedMatch(tx, tournamentId, matchId);
      const to = this.target(action, m.status, role);
      await this.guarded(tx, matchId, m.status, { ...data, status: to });
      await this.log(tx, adminId, logAction, matchId, notes);
    });
    return this.detail(tournamentId, matchId);
  }

  // -------------------------------------------------------------- results

  /** The one route that enters or corrects a result. A disputed or confirmed match is refused with the way to go on. */
  async enterResult(adminId: string, role: string, tournamentId: string, matchId: string, dto: MatchResultDto) {
    await this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, tournamentId);
      await this.writableTournament(tx, tournamentId);
      const m = await this.lockedMatch(tx, tournamentId, matchId);
      if (m.status === 'disputed') {
        throw conflict('match_disputed_resolve_first', 'This result is disputed. Resolve the dispute to change it.', { from: m.status });
      }
      if (m.status === 'confirmed') {
        throw conflict('match_confirmed_reopen_first', 'This result is confirmed. A super admin has to reopen it before it can change.', { from: m.status });
      }
      const action: MatchAction = m.status === 'result_entered' ? 'correct_result' : 'enter_result';
      const to = this.target(action, m.status, role);
      const stored = await this.checkedResult(tx, m, dto);
      await this.writeResult(tx, adminId, m, to, stored, {});
      await markRunning(tx, m.stageId);
      const before = m.status === 'result_entered' ? describeResult({ resultType: (m.resultType as 'played' | 'walkover') ?? 'played', homeScore: m.homeScore, awayScore: m.awayScore, homePenalties: m.homePenalties, awayPenalties: m.awayPenalties }) : null;
      await this.log(
        tx,
        adminId,
        before ? ACTIONS.TOURNAMENT_MATCH_RESULT_CORRECTED : ACTIONS.TOURNAMENT_MATCH_RESULT_ENTERED,
        matchId,
        before ? `old=${before} new=${describeResult(stored)}` : `result=${describeResult(stored)}`,
      );
      await this.notifyOrganisers(tx, m, matchId);
    });
    return this.detail(tournamentId, matchId);
  }

  async confirm(adminId: string, role: string, tournamentId: string, matchId: string) {
    await this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, tournamentId);
      await this.writableTournament(tx, tournamentId);
      const m = await this.lockedMatch(tx, tournamentId, matchId);
      const to = this.target('confirm', m.status, role);
      await this.guarded(tx, matchId, m.status, { status: to, confirmedAt: this.clock.now(), confirmedByAdminId: adminId });
      await this.log(tx, adminId, ACTIONS.TOURNAMENT_MATCH_CONFIRMED, matchId, `result=${this.describe(m)}`);
      // TRN-4B: a confirmed knockout tie puts its winner into the next round, in this same transaction (idempotent).
      await afterConfirm(tx, m);
    });
    return this.detail(tournamentId, matchId);
  }

  /**
   * With a result: the corrected (or the same) result is entered and the match goes back to `result_entered` for a
   * coordinator to confirm. Without: the original result stands and the match is confirmed. Either way the resolution
   * note is kept (staff only) and the dispute is marked resolved.
   */
  async resolveDispute(adminId: string, role: string, tournamentId: string, matchId: string, dto: ResolveDisputeDto) {
    await this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, tournamentId);
      await this.writableTournament(tx, tournamentId);
      const m = await this.lockedMatch(tx, tournamentId, matchId);
      const now = this.clock.now();
      if (dto.result) {
        const to = this.target('resolve_with_result', m.status, role);
        const stored = await this.checkedResult(tx, m, dto.result);
        await this.writeResult(tx, adminId, m, to, stored, { disputeResolvedAt: now, resolutionNote: dto.resolutionNote });
        await this.log(tx, adminId, ACTIONS.TOURNAMENT_MATCH_DISPUTE_RESOLVED, matchId, `outcome=result old=${this.describe(m)} new=${describeResult(stored)}`);
        await this.notifyOrganisers(tx, m, matchId);
      } else {
        const to = this.target('confirm_after_review', m.status, role);
        await this.guarded(tx, matchId, m.status, {
          status: to,
          disputeResolvedAt: now,
          resolutionNote: dto.resolutionNote,
          confirmedAt: now,
          confirmedByAdminId: adminId,
        });
        await this.log(tx, adminId, ACTIONS.TOURNAMENT_MATCH_DISPUTE_RESOLVED, matchId, `outcome=confirmed result=${this.describe(m)}`);
        await afterConfirm(tx, m);
      }
    });
    return this.detail(tournamentId, matchId);
  }

  /** Superadmin only (the route and the state machine both say so). confirmed -> result_entered, cancelled -> scheduled. */
  async reopen(adminId: string, role: string, tournamentId: string, matchId: string) {
    await this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, tournamentId);
      // TRN-4F1: the one match write that still works on a finished tournament.
      await this.writableTournament(tx, tournamentId, { allowFinished: true });
      const m = await this.lockedMatch(tx, tournamentId, matchId);
      const action: MatchAction = m.status === 'cancelled' ? 'reopen_cancelled' : 'reopen_result';
      const to = this.target(action, m.status, role);
      // TRN-4B: reopening a confirmed knockout result takes its winner back out of the next round (or is refused if that match has a result).
      if (action === 'reopen_result') await beforeReopen(tx, m);
      const data: Prisma.TournamentMatchUncheckedUpdateInput =
        action === 'reopen_result' ? { status: to, confirmedAt: null, confirmedByAdminId: null } : { status: to, resolutionNote: null };
      await this.guarded(tx, matchId, m.status, data);
      await this.log(tx, adminId, ACTIONS.TOURNAMENT_MATCH_REOPENED, matchId, `from=${m.status} to=${to}`);
    });
    return this.detail(tournamentId, matchId);
  }

  // -------------------------------------------------------------- publish

  async publish(adminId: string, tournamentId: string, matchId: string) {
    await this.setPublished(adminId, tournamentId, matchId, true);
    return this.detail(tournamentId, matchId);
  }

  async unpublish(adminId: string, tournamentId: string, matchId: string) {
    await this.setPublished(adminId, tournamentId, matchId, false);
    return this.detail(tournamentId, matchId);
  }

  private async setPublished(adminId: string, tournamentId: string, matchId: string, published: boolean) {
    await this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, tournamentId);
      await this.writableTournament(tx, tournamentId);
      const m = await this.lockedMatch(tx, tournamentId, matchId);
      if ((m.publishedAt !== null) === published) return; // already so: nothing to change, nothing to log
      await tx.tournamentMatch.update({ where: { id: matchId }, data: { publishedAt: published ? this.clock.now() : null } });
      await this.log(tx, adminId, published ? ACTIONS.TOURNAMENT_MATCH_PUBLISHED : ACTIONS.TOURNAMENT_MATCH_UPDATED, matchId, published ? 'published' : 'unpublished');
    });
  }

  /** Publishes every unpublished match of a stage (and, for a per-area stage, optionally of one area) at once. */
  async publishStage(adminId: string, tournamentId: string, dto: PublishStageMatchesDto): Promise<{ published: number }> {
    return this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, tournamentId);
      await this.writableTournament(tx, tournamentId);
      const stage = await tx.tournamentStage.findFirst({ where: { id: dto.stageId, tournamentId }, select: { id: true, scope: true } });
      if (!stage) throw notFound('tournament_stage_not_found', 'Stage not found');
      if (dto.areaId) {
        if (stage.scope !== 'per_area') throw badRequest('match_area_not_allowed', 'This stage has no areas.');
        const area = await tx.tournamentArea.findFirst({ where: { id: dto.areaId, tournamentId }, select: { id: true } });
        if (!area) throw badRequest('match_area_invalid', 'That isn’t one of this tournament’s areas.');
      }
      const where: Prisma.TournamentMatchWhereInput = { tournamentId, stageId: stage.id, publishedAt: null, ...(dto.areaId ? { areaId: dto.areaId } : {}) };
      const rows = await tx.tournamentMatch.findMany({ where, select: { id: true } });
      if (rows.length === 0) return { published: 0 };
      const ids = rows.map((r) => r.id);
      await tx.tournamentMatch.updateMany({ where: { id: { in: ids }, publishedAt: null }, data: { publishedAt: this.clock.now() } });
      // One row per match, in one statement (never a loop of single inserts).
      await tx.adminActionLog.createMany({
        data: ids.map((id) => ({
          adminId,
          action: ACTIONS.TOURNAMENT_MATCH_PUBLISHED,
          targetType: ADMIN_ACTION_LOG_TARGET_TYPES.TOURNAMENT_MATCH,
          targetId: id,
          notes: `published stage=${stage.id}${dto.areaId ? ` area=${dto.areaId}` : ''}`,
        })),
      });
      return { published: ids.length };
    });
  }

  // ---------------------------------------------------------- team sheet

  /** The coordinator's help with the paper sheets. Same rules as the manager's, except the closing time. Audited. */
  async setTeamSheet(adminId: string, tournamentId: string, matchId: string, entryId: string, dto: TeamSheetDto) {
    await this.sheets.replace({
      tournamentId,
      matchId,
      entryId,
      players: dto.players,
      mode: 'staff',
      now: this.clock.now(),
      audit: (tx, { count }) => this.log(tx, adminId, ACTIONS.TOURNAMENT_MATCH_TEAM_SHEET_SET, matchId, `entry=${entryId} named=${count}`),
    });
    return this.detail(tournamentId, matchId);
  }

  // ------------------------------------------------------------ internals

  private async loadTournament(db: Tx | PrismaService, id: string) {
    const t = await db.tournament.findUnique({ where: { id }, select: { id: true, status: true, timezone: true } });
    if (!t) throw tournamentNotFound();
    return t;
  }

  /**
   * The tournament, if it is taking match changes. A finished tournament refuses with the one plain 409 (TRN-4F1), for every role;
   * only the match reopen passes `allowFinished`, so a mistake can still be put right by an admin or a superadmin (audited).
   */
  private async writableTournament(tx: Tx, id: string, opts: { allowFinished?: boolean } = {}) {
    const t = await this.loadTournament(tx, id);
    if (opts.allowFinished && t.status === 'finished') return t;
    assertNotFinished(t.status);
    if (!(MATCH_WRITE_TOURNAMENT_STATUSES as readonly string[]).includes(t.status)) {
      throw conflict('tournament_matches_closed', MATCH_TOURNAMENT_CLOSED_MESSAGE, { tournamentStatus: t.status });
    }
    return t;
  }

  /** The match, read inside the transaction under the tournament lock. */
  private async lockedMatch(tx: Tx, tournamentId: string, matchId: string) {
    const m = await tx.tournamentMatch.findFirst({ where: { id: matchId, tournamentId }, select: { ...MATCH_SELECT } });
    if (!m) throw matchNotFound();
    return m;
  }

  /** Where `action` leads from `from` for this caller, or the plain refusal that says why not. */
  private target(action: MatchAction, from: string, role: string) {
    const actor = actorOf(role);
    const to = transitionFor(action, from, actor);
    if (to) return to;
    if (refusalFor(action, from, actor) === 'wrong_actor') throw forbidden('match_action_not_allowed', 'Only a super admin can do that.');
    throw conflict('match_state_invalid', 'That can’t be done to a match in this state.', { from });
  }

  /** The guarded update: it only lands if the status is still the one we read, so the second of two racers is told. */
  private async guarded(tx: Tx, matchId: string, from: string, data: Prisma.TournamentMatchUncheckedUpdateInput) {
    const moved = await tx.tournamentMatch.updateMany({ where: { id: matchId, status: from }, data });
    if (moved.count === 0) throw conflict('match_changed', 'This match was changed by someone else. Reload it and try again.');
  }

  private describe(m: MatchRow): string {
    return describeResult({
      resultType: m.resultType === 'walkover' ? 'walkover' : 'played',
      homeScore: m.homeScore,
      awayScore: m.awayScore,
      homePenalties: m.homePenalties,
      awayPenalties: m.awayPenalties,
    });
  }

  private async log(tx: Tx, adminId: string, action: string, matchId: string, notes: string) {
    await tx.adminActionLog.create({
      data: { adminId, action, targetType: ADMIN_ACTION_LOG_TARGET_TYPES.TOURNAMENT_MATCH, targetId: matchId, notes },
    });
  }

  // ---- area and sides ----

  private async checkArea(tx: Tx, tournamentId: string, scope: string, areaId: string | null): Promise<string | null> {
    if (scope === 'overall') {
      if (areaId) throw badRequest('match_area_not_allowed', 'This stage is for the whole tournament, so a match has no area.');
      return null;
    }
    if (!areaId) throw badRequest('match_area_required', 'Choose the area this match is played in.');
    const area = await tx.tournamentArea.findFirst({ where: { id: areaId, tournamentId }, select: { id: true } });
    if (!area) throw badRequest('match_area_invalid', 'That isn’t one of this tournament’s areas.');
    return areaId;
  }

  /** Each side is a team or a waiting slot (not both); a team is approved in this tournament, and in the match's area for a per-area stage. */
  private async checkSides(
    tx: Tx,
    tournamentId: string,
    scope: string,
    areaId: string | null,
    s: { homeEntryId: string | null; awayEntryId: string | null; homeSlot: string | null; awaySlot: string | null },
  ) {
    if ((s.homeEntryId && s.homeSlot) || (s.awayEntryId && s.awaySlot)) {
      throw badRequest('match_side_conflict', 'A side is either a team or a waiting slot, not both.');
    }
    if (s.homeEntryId && s.homeEntryId === s.awayEntryId) throw badRequest('match_sides_same', 'A team can’t play itself.');
    for (const entryId of [s.homeEntryId, s.awayEntryId]) {
      if (!entryId) continue;
      const entry = await tx.tournamentEntry.findFirst({
        where: { id: entryId, tournamentId, status: 'approved', ...(scope === 'per_area' ? { areaId: areaId ?? '' } : {}) },
        select: { id: true },
      });
      if (!entry) throw badRequest('match_side_invalid', 'Each team must be an approved team of this tournament, in this match’s area.');
    }
  }

  private async assertNumberFree(tx: Tx, stageId: string, matchNumber: number, exceptId: string | null) {
    const taken = await tx.tournamentMatch.findFirst({
      where: { stageId, matchNumber, ...(exceptId ? { id: { not: exceptId } } : {}) },
      select: { id: true },
    });
    if (taken) throw conflict('match_number_taken', 'That match number is already used in this stage.');
  }

  // ---- results ----

  /** The pure rule first, then the checks that need the database: whose scorer is it, and is she on the sheet or cleared. */
  private async checkedResult(tx: Tx, m: MatchRow, dto: MatchResultDto): Promise<StoredResult> {
    const priorGoals = await this.priorGoals(tx, m);
    const checked = evaluateResult(
      {
        resultType: dto.resultType,
        homeScore: dto.homeScore,
        awayScore: dto.awayScore,
        homePenalties: dto.homePenalties,
        awayPenalties: dto.awayPenalties,
        walkoverWinnerEntryId: dto.walkoverWinnerEntryId,
        goals: dto.goals,
      },
      { homeEntryId: m.homeEntryId, awayEntryId: m.awayEntryId, mustHaveWinner: m.mustHaveWinner, priorGoals },
    );
    if (!checked.ok) throw badRequest(checked.code, checked.message);
    await this.checkScorers(tx, m, checked.value);
    return checked.value;
  }

  /** TRN-4B: for the second leg of a tie, what each side scored in the first, so penalties are asked for when the TIE is level. */
  private async priorGoals(tx: Tx, m: MatchRow) {
    if (m.tieNumber === null || m.leg === null || m.leg < 2) return null;
    const siblings = await tx.tournamentMatch.findMany({ where: { stageId: m.stageId, areaId: m.areaId, tieNumber: m.tieNumber }, select: TIE_MATCH_SELECT });
    const missing = siblings.find((s) => (s.leg ?? 1) < (m.leg as number) && s.status !== 'cancelled' && !(RESULT_STATUSES as readonly string[]).includes(s.status));
    if (missing) throw conflict('tie_first_leg_missing', FIXTURE_MESSAGES.firstLegMissing);
    const self = toTieLeg({ ...m, winnerEntryId: null });
    return priorGoalsFor(self, siblings.map(toTieLeg), m.stage.walkoverScore ?? STAGE_DEFAULTS.walkoverScore);
  }

  /**
   * A named scorer plays for the side the goal is credited to (for an own goal, for the OTHER side), and is on that
   * side's team sheet when a sheet exists, otherwise `cleared` now. A player who is no longer cleared may still stay
   * credited on a match already played, because the result is a fact (they are already on this match's goals or sheet).
   */
  private async checkScorers(tx: Tx, m: MatchRow, result: StoredResult) {
    const named = result.goals.filter((g) => g.tournamentPlayerId);
    if (named.length === 0) return;
    const ids = [...new Set(named.map((g) => g.tournamentPlayerId as string))];
    const players = await tx.tournamentPlayer.findMany({ where: { id: { in: ids }, tournamentId: m.tournamentId }, select: { id: true, entryId: true } });
    const entryOf = new Map(players.map((p) => [p.id, p.entryId]));
    const wrong = () => badRequest('match_result_scorer_invalid', 'A scorer must be a player of the team the goal is for, or of the other team for an own goal.');
    for (const g of named) {
      const owner = g.ownGoal ? (g.entryId === m.homeEntryId ? m.awayEntryId : m.homeEntryId) : g.entryId;
      if (entryOf.get(g.tournamentPlayerId as string) !== owner) throw wrong();
    }
    const sheets = await tx.tournamentMatchPlayer.findMany({ where: { matchId: m.id }, select: { entryId: true, tournamentPlayerId: true } });
    const sheetByEntry = new Map<string, Set<string>>();
    for (const s of sheets) sheetByEntry.set(s.entryId, (sheetByEntry.get(s.entryId) ?? new Set()).add(s.tournamentPlayerId));
    const already = new Set(
      (await tx.tournamentMatchGoal.findMany({ where: { matchId: m.id, tournamentPlayerId: { not: null } }, select: { tournamentPlayerId: true } })).map((g) => g.tournamentPlayerId as string),
    );
    const clearedNow = new Set((await this.clearance.findCleared({ id: { in: ids } }, { id: true })).map((p) => p.id));
    for (const id of ids) {
      const entryId = entryOf.get(id) as string;
      const sheet = sheetByEntry.get(entryId);
      const ok = sheet && sheet.size > 0 ? sheet.has(id) : clearedNow.has(id) || already.has(id);
      if (!ok) throw wrong();
    }
  }

  /** Writes the result and replaces the goals. `from` is the status read under the lock; the update is guarded on it. */
  private async writeResult(
    tx: Tx,
    adminId: string,
    m: MatchRow,
    to: string,
    r: StoredResult,
    extra: Prisma.TournamentMatchUncheckedUpdateInput,
  ) {
    await this.guarded(tx, m.id, m.status, {
      ...extra,
      status: to,
      resultType: r.resultType,
      homeScore: r.homeScore,
      awayScore: r.awayScore,
      homePenalties: r.homePenalties,
      awayPenalties: r.awayPenalties,
      winnerEntryId: r.winnerEntryId,
      walkoverWinnerEntryId: r.walkoverWinnerEntryId,
      resultEnteredByAdminId: adminId,
      resultEnteredAt: this.clock.now(),
      confirmedAt: null,
      confirmedByAdminId: null,
    });
    await tx.tournamentMatchGoal.deleteMany({ where: { matchId: m.id } });
    if (r.goals.length > 0) await tx.tournamentMatchGoal.createMany({ data: r.goals.map((g) => ({ ...g, matchId: m.id })) });
  }

  /** In-app only, to the two teams' organisers. No player, no admin, no note. */
  private async notifyOrganisers(tx: Tx, m: MatchRow, matchId: string) {
    const entries = await tx.tournamentEntry.findMany({
      where: { id: { in: [m.homeEntryId, m.awayEntryId].filter((x): x is string => !!x) } },
      select: { team: { select: { createdById: true } } },
    });
    const users = [...new Set(entries.map((e) => e.team.createdById).filter((x): x is string => !!x))];
    for (const userId of users) await createTournamentNotice(tx, { userId, actorId: null, type: 'tournament_match_result', refId: matchId });
  }

  // ---- views ----

  private view(m: MatchRow) {
    return {
      id: m.id,
      stageId: m.stage.id,
      stageName: m.stage.name,
      areaId: m.area?.id ?? null,
      areaName: m.area?.name ?? null,
      groupLabel: m.groupLabel,
      round: m.round,
      roundLabel: m.roundLabel,
      matchNumber: m.matchNumber,
      tieNumber: m.tieNumber,
      leg: m.leg,
      home: shapeSide(m.homeEntry, m.homeSlot, true),
      away: shapeSide(m.awayEntry, m.awaySlot, true),
      scheduledAt: m.scheduledAt,
      venueName: m.venueName,
      status: m.status,
      published: m.publishedAt !== null,
      publishedAt: m.publishedAt,
      mustHaveWinner: m.mustHaveWinner,
      result: shapeResult(m),
      resultEnteredAt: m.resultEnteredAt,
      confirmedAt: m.confirmedAt,
      createdAt: m.createdAt,
      updatedAt: m.updatedAt,
    };
  }

  private async fullView(db: PrismaService | Tx, m: MatchRow) {
    const [goals, history, tournament, reopenImpact] = await Promise.all([
      db.tournamentMatchGoal.findMany({
        where: { matchId: m.id },
        orderBy: [{ minute: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          entryId: true,
          ownGoal: true,
          minute: true,
          tournamentPlayer: { select: { ...CLEARANCE_SELECT, user: { select: { ...CLEARANCE_SELECT.user.select, ...PUBLIC_NAME_SELECT } } } },
        },
      }),
      db.adminActionLog.findMany({
        // W3-G: the contact reveal rows, shown and refused, are never shown here. Their notes carry the free-text reason, which
        // can hold health details, and match staff must not read it. The rows stay in the admin action log.
        where: {
          targetType: ADMIN_ACTION_LOG_TARGET_TYPES.TOURNAMENT_MATCH,
          targetId: m.id,
          action: { notIn: [ACTIONS.TOURNAMENT_MATCH_CONTACT_REVEALED, ACTIONS.TOURNAMENT_MATCH_CONTACT_REFUSED] },
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: { action: true, notes: true, createdAt: true },
      }),
      db.tournament.findUnique({ where: { id: m.tournamentId }, select: { timezone: true } }),
      // What the Reopen dialog warns of. Read-only, from the same lookup the reopen guard refuses on.
      reopenImpactOf(db, m),
    ]);
    const [home, away] = await Promise.all([
      m.homeEntryId ? this.sheets.read(m.homeEntryId, m.id, db) : Promise.resolve([]),
      m.awayEntryId ? this.sheets.read(m.awayEntryId, m.id, db) : Promise.resolve([]),
    ]);
    return {
      ...this.view(m),
      timezone: tournament?.timezone ?? null,
      reopenImpact,
      teamSheets: { home, away },
      goals: goals.map((g) => {
        const p = g.tournamentPlayer;
        const withdrawn = p ? this.clearance.clearanceOf(p) !== 'cleared' : false;
        return {
          id: g.id,
          entryId: g.entryId,
          side: g.entryId === m.homeEntryId ? 'home' : 'away',
          ownGoal: g.ownGoal,
          minute: g.minute,
          // An unknown scorer has no player. A player who is no longer cleared is shown as "Player withdrawn".
          player: p ? { tournamentPlayerId: p.id, publicName: withdrawn ? PLAYER_WITHDRAWN_LABEL : resolvePublicName(p.user), withdrawn } : null,
        };
      }),
      // Staff-only dispute record. The manager's note and the staff note are read here and nowhere else.
      dispute: m.disputedAt
        ? { disputedAt: m.disputedAt, note: m.disputeNote, resolvedAt: m.disputeResolvedAt, resolutionNote: m.resolutionNote }
        : null,
      staffNote: m.disputedAt ? null : m.resolutionNote,
      // The audit rows of this match: the action, when, and the notes (scores and codes only). Not who did it.
      history: history.map((h) => ({ action: h.action, at: h.createdAt, notes: h.notes })),
    };
  }
}
