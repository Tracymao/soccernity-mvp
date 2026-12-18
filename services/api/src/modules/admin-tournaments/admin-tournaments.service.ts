import { HttpException, HttpStatus, Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { APP_CLOCK, Clock } from '../../clock/clock';
import { DobEncryptionService } from '../../crypto/dob-encryption.service';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../../storage/storage.service';
import { ADMIN_ACTION_LOG_ACTIONS, ADMIN_ACTION_LOG_TARGET_TYPES } from '../admin-action-log/admin-action-log.constants';
import { hasSuperadminRank } from '../admin/guards/admin-role-access';
import { TOURNAMENT_WORK_ROLES } from '../admin-staff-roles/admin-staff-roles.constants';
import { decodeAdminContentCursor, encodeAdminContentCursor } from '../admin-content/cursor.util';
import { PROFILE_COUNTRY_CODES } from '../users/profile-country.constants';
import { PUBLIC_NAME_SELECT, resolvePublicName } from '../users/public-name.util';
import { removeAgeProofFiles } from '../tournaments/tournament-age-proof-file.util';
import { isEligibleByAge, readDateOfBirth } from '../tournaments/tournament-eligibility.util';
import { lockTournament } from '../tournaments/tournament-lock';
import { releaseTournamentPlayers } from '../tournaments/tournament-player-release';
import { assessFinish, countsFromGroups, finishNote, FinishAssessment } from '../tournaments/tournament-finished';
import {
  ADMIN_ENTRIES_PAGE_SIZE,
  ADMIN_TOURNAMENTS_PAGE_SIZE,
  AREA_ADD_DELETE_STATUSES,
  BEFORE_RUNNING_STATUSES,
  DEFAULT_AREA_LABEL,
  ENTRY_DECISION_STATUSES,
  MAX_AREAS_PER_TOURNAMENT,
  MAX_STAGES_PER_TOURNAMENT,
  TOURNAMENT_ENTRY_STATUSES,
  TOURNAMENT_NOT_FOUND_MESSAGE,
  TournamentEntryStatus,
} from '../tournaments/tournament.constants';
import { assertValidTimezone, dateToDay, dayToDate, isFutureDay } from '../tournaments/tournament-time.util';
import { checkStageSettings, resolveStageSettings } from '../tournaments/tournament-stage-settings';
import { STAGE_FIXTURE_FIELDS, STAGE_SETTING_FIELDS } from '../tournaments/tournament-stage.constants';
import {
  AddAreasDto,
  CreateStageDto,
  CreateTournamentDto,
  FinishTournamentDto,
  ListEntriesQueryDto,
  ListTournamentsQueryDto,
  UpdateAreaDto,
  UpdateStageDto,
  UpdateTournamentDto,
} from './dto/tournament.dto';

// TRN-2A. Admin side of the tournament shell. Rules every write here keeps:
//   - one transaction per write, holding the tournament lock (lockTournament), with the AdminActionLog row written in
//     that same transaction, so a log row exists exactly when the change committed;
//   - nothing place-specific is in this file: the country, the area label, the areas, the age limit and the stages
//     all come from the request;
//   - nothing returned names a person except an entry's organiser, by public name and username only (the fields the
//     roster shows): no email, no age, no id of a user.

type Tx = Prisma.TransactionClient;

// TRN-4A: the tournament fields only a superadmin may set.
const MATCH_SETTING_FIELDS = ['teamSheetMax', 'teamSheetClosesMinutesBefore', 'disputeWindowHours', 'excludeWithdrawnFromTables'];

// TRN-4B: a stage's settings are in tournament-stage.constants.ts (STAGE_SETTING_FIELDS, and STAGE_FIXTURE_FIELDS for the
// ones that decide the shape of the fixtures: locked once the stage has a match).
// What decides who goes through: it cannot change once teams have been advanced from the stage (undo that first).
const PROGRESSION_STAGE_SETTINGS = ['qualifiersPerGroup', 'bestRunnersUp', 'qualifiersPerArea'];

const ACTIONS = ADMIN_ACTION_LOG_ACTIONS;

// Same body shape the other admin modules send: { statusCode, error, code, message }.
function problem(status: HttpStatus, label: string, code: string, message: string, extra: object = {}) {
  return new HttpException({ statusCode: status, error: label, code, message, ...extra }, status);
}
const badRequest = (code: string, message: string, extra?: object) =>
  problem(HttpStatus.BAD_REQUEST, 'Bad Request', code, message, extra);
const conflict = (code: string, message: string, extra?: object) =>
  problem(HttpStatus.CONFLICT, 'Conflict', code, message, extra);
const notFound = (message = TOURNAMENT_NOT_FOUND_MESSAGE, code = 'tournament_not_found') =>
  problem(HttpStatus.NOT_FOUND, 'Not Found', code, message);

const lower = (s: string) => s.trim().toLowerCase();

// The organiser shown on an entry is whoever runs the team NOW. Public name and username only.
const ORGANISER_SELECT = { select: PUBLIC_NAME_SELECT } as const;

@Injectable()
export class AdminTournamentsService {
  private readonly logger = new Logger(AdminTournamentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(APP_CLOCK) private readonly clock: Clock,
    // TRN-3D1: to remove the age-proof documents of players released when an entry is rejected or a tournament cancelled.
    @Optional() private readonly storage?: StorageService,
    // Reads the registered players' dates of birth, only to check a lowered age limit (assertAgeLimitFitsPlayers).
    @Optional() private readonly dobEncryption?: DobEncryptionService,
  ) {}

  // ---------- Tournament ----------

  async create(adminId: string, dto: CreateTournamentDto) {
    const country = this.country(dto.country);
    assertValidTimezone(dto.timezone);
    const startDate = dto.startDate === undefined ? null : this.futureDay(dto.startDate, dto.timezone);
    const areaNames = this.freshNames(dto.areas ?? [], []);
    const stages = dto.stages ?? [];

    const id = await this.prisma.$transaction(async (tx) => {
      const created = await tx.tournament.create({
        data: {
          name: dto.name,
          country,
          regionName: dto.regionName?.trim() || null,
          timezone: dto.timezone,
          areaLabel: dto.areaLabel ?? DEFAULT_AREA_LABEL,
          maxAgeYears: dto.maxAgeYears,
          startDate,
          createdByAdminId: adminId,
          areas: { create: areaNames.map((name, position) => ({ name, position })) },
          stages: { create: stages.map((s, position) => ({ name: s.name, scope: s.scope, format: s.format, position })) },
        },
        select: { id: true },
      });
      await this.log(tx, adminId, ACTIONS.TOURNAMENT_CREATED, created.id, `areas=${areaNames.length} stages=${stages.length}`);
      return created.id;
    });
    return this.detail(id);
  }

  async update(adminId: string, id: string, dto: UpdateTournamentDto, role?: string) {
    const fields = Object.entries(dto)
      .filter(([, value]) => value !== undefined)
      .map(([key]) => key);
    if (fields.length === 0) throw badRequest('tournament_nothing_to_update', 'No field to update');
    // TRN-4A: the three match settings are the superadmin's alone (an editor may change everything else on this route).
    if (fields.some((f) => MATCH_SETTING_FIELDS.includes(f)) && !hasSuperadminRank(role)) {
      throw problem(HttpStatus.FORBIDDEN, 'Forbidden', 'tournament_match_settings_superadmin_only', 'Only a super admin can change the match settings.');
    }

    await this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, id);
      const t = await this.load(tx, id);
      if (t.status === 'finished' || t.status === 'cancelled') {
        throw conflict('tournament_not_editable', 'A finished or cancelled tournament can’t be changed', { from: t.status });
      }
      const beforeRunning = BEFORE_RUNNING_STATUSES.includes(t.status as never);
      const locked = fields.filter((f) => ['startDate', 'maxAgeYears', 'timezone'].includes(f));
      if (locked.length > 0 && !beforeRunning) {
        throw conflict('tournament_locked', 'The start date, age limit and timezone can only change before the tournament is running', {
          fields: locked,
        });
      }

      const data: Prisma.TournamentUpdateInput = {};
      if (dto.name !== undefined) data.name = dto.name;
      if (dto.areaLabel !== undefined) data.areaLabel = dto.areaLabel;
      if (dto.regionName !== undefined) data.regionName = dto.regionName?.trim() || null;
      if (dto.maxAgeYears !== undefined) data.maxAgeYears = dto.maxAgeYears;
      if (dto.teamSheetMax !== undefined) data.teamSheetMax = dto.teamSheetMax;
      if (dto.teamSheetClosesMinutesBefore !== undefined) data.teamSheetClosesMinutesBefore = dto.teamSheetClosesMinutesBefore;
      if (dto.disputeWindowHours !== undefined) data.disputeWindowHours = dto.disputeWindowHours;
      if (dto.excludeWithdrawnFromTables !== undefined) data.excludeWithdrawnFromTables = dto.excludeWithdrawnFromTables;
      if (dto.timezone !== undefined) {
        assertValidTimezone(dto.timezone);
        data.timezone = dto.timezone;
      }
      if (dto.country !== undefined) {
        const country = this.country(dto.country);
        if (country !== t.country) {
          const entries = await tx.tournamentEntry.count({ where: { tournamentId: id } });
          if (t.status !== 'draft' || entries > 0) {
            throw conflict('tournament_country_locked', 'The country can only change while the tournament is a draft with no entries');
          }
          data.country = country;
        }
      }
      let startDate = t.startDate;
      if (dto.startDate !== undefined) {
        // Re-sending the date it already has is not a change, so it is not asked to be in the future again.
        const unchanged = t.startDate !== null && dateToDay(t.startDate) === dto.startDate;
        startDate = unchanged ? t.startDate : this.futureDay(dto.startDate, dto.timezone ?? t.timezone);
        data.startDate = startDate;
      }
      if (dto.maxAgeYears !== undefined && dto.maxAgeYears !== t.maxAgeYears) {
        await this.assertAgeLimitFitsPlayers(tx, id, startDate, t.maxAgeYears, dto.maxAgeYears);
      }

      await tx.tournament.update({ where: { id }, data });
      await this.log(tx, adminId, ACTIONS.TOURNAMENT_UPDATED, id, `fields=${fields.join(',')}`);
    });
    return this.detail(id);
  }

  /**
   * The age limit may change after players have registered only if the new limit leaves out nobody who is registered. A
   * limit that is the same or higher can never leave anyone out. A lower one is checked against every live registration's
   * age on the start date; one person it would leave out, or one whose date of birth cannot be read, refuses the change
   * (409 `tournament_age_limit_locked`). The refusal names no person and no count. Runs inside the tournament lock, the
   * same one that adding a player takes, so no registration can slip in between the check and the change.
   */
  private async assertAgeLimitFitsPlayers(tx: Tx, tournamentId: string, startDate: Date | null, current: number, next: number): Promise<void> {
    if (next >= current) return;
    const where: Prisma.TournamentPlayerWhereInput = {
      tournamentId,
      removedAt: null,
      entry: { is: { status: { in: ['submitted', 'approved'] } } },
    };
    const refuse = () =>
      conflict('tournament_age_limit_locked', 'The age limit can’t be lowered because players have already registered who it would leave out.');
    if ((await tx.tournamentPlayer.count({ where })) === 0) return;
    if (!this.dobEncryption || !startDate) throw refuse();
    let after: string | undefined;
    for (;;) {
      const page = await tx.tournamentPlayer.findMany({
        where,
        orderBy: { id: 'asc' },
        take: 200,
        ...(after ? { cursor: { id: after }, skip: 1 } : {}),
        select: { id: true, user: { select: { dateOfBirth: true } } },
      });
      for (const p of page) {
        if (!isEligibleByAge(readDateOfBirth(p.user.dateOfBirth, this.dobEncryption), { startDate, maxAgeYears: next })) throw refuse();
      }
      if (page.length < 200) return;
      after = page[page.length - 1].id;
    }
  }

  // ---------- Areas ----------

  async addAreas(adminId: string, id: string, dto: AddAreasDto) {
    await this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, id);
      const t = await this.load(tx, id);
      this.assertIn(t.status, AREA_ADD_DELETE_STATUSES, 'tournament_areas_locked', 'Areas can only be added while the tournament is a draft or open');
      const existing = await tx.tournamentArea.findMany({ where: { tournamentId: id }, select: { name: true, position: true } });
      const names = this.freshNames(dto.names, existing.map((a) => a.name));
      if (existing.length + names.length > MAX_AREAS_PER_TOURNAMENT) {
        throw badRequest('tournament_too_many_areas', `A tournament can have at most ${MAX_AREAS_PER_TOURNAMENT} areas`);
      }
      const next = existing.reduce((max, a) => Math.max(max, a.position + 1), 0);
      await tx.tournamentArea.createMany({ data: names.map((name, i) => ({ tournamentId: id, name, position: next + i })) });
      await this.log(tx, adminId, ACTIONS.TOURNAMENT_AREAS_ADDED, id, `added=${names.length}`);
    });
    return this.detail(id);
  }

  async updateArea(adminId: string, id: string, areaId: string, dto: UpdateAreaDto) {
    const fields = Object.entries(dto)
      .filter(([, v]) => v !== undefined)
      .map(([k]) => k);
    if (fields.length === 0) throw badRequest('tournament_nothing_to_update', 'No field to update');

    await this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, id);
      const t = await this.load(tx, id);
      this.assertIn(t.status, BEFORE_RUNNING_STATUSES, 'tournament_areas_locked', 'Areas can only be changed before the tournament is running');
      const areas = await tx.tournamentArea.findMany({
        where: { tournamentId: id },
        orderBy: [{ position: 'asc' }, { id: 'asc' }],
        select: { id: true, name: true },
      });
      const area = areas.find((a) => a.id === areaId);
      if (!area) throw notFound('Area not found', 'tournament_area_not_found');

      if (dto.name !== undefined && lower(dto.name) !== lower(area.name)) {
        if (areas.some((a) => a.id !== areaId && lower(a.name) === lower(dto.name!))) {
          throw conflict('tournament_area_duplicate', `There is already an area called “${dto.name}”`);
        }
      }
      if (dto.name !== undefined) await tx.tournamentArea.update({ where: { id: areaId }, data: { name: dto.name } });
      if (dto.position !== undefined) {
        await this.renumber(tx.tournamentArea, this.moved(areas.map((a) => a.id), areaId, dto.position));
      }
      await this.log(tx, adminId, ACTIONS.TOURNAMENT_AREA_UPDATED, id, `area=${areaId} fields=${fields.join(',')}`);
    });
    return this.detail(id);
  }

  async deleteArea(adminId: string, id: string, areaId: string) {
    await this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, id);
      const t = await this.load(tx, id);
      this.assertIn(t.status, AREA_ADD_DELETE_STATUSES, 'tournament_areas_locked', 'Areas can only be deleted while the tournament is a draft or open');
      const area = await tx.tournamentArea.findFirst({ where: { id: areaId, tournamentId: id }, select: { id: true } });
      if (!area) throw notFound('Area not found', 'tournament_area_not_found');
      const entries = await tx.tournamentEntry.count({ where: { areaId } });
      if (entries > 0) {
        throw conflict('tournament_area_has_entries', 'This area has entries, so it can’t be deleted');
      }
      await tx.tournamentArea.delete({ where: { id: areaId } });
      const rest = await tx.tournamentArea.findMany({
        where: { tournamentId: id },
        orderBy: [{ position: 'asc' }, { id: 'asc' }],
        select: { id: true },
      });
      await this.renumber(tx.tournamentArea, rest.map((a) => a.id));
      await this.log(tx, adminId, ACTIONS.TOURNAMENT_AREA_DELETED, id, `area=${areaId}`);
    });
    return this.detail(id);
  }

  // ---------- Stages (draft only) ----------

  async addStage(adminId: string, id: string, dto: CreateStageDto) {
    await this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, id);
      const t = await this.load(tx, id);
      this.assertStagesOpen(t.status);
      const stages = await this.stageIds(tx, id);
      if (stages.length >= MAX_STAGES_PER_TOURNAMENT) {
        throw badRequest('tournament_too_many_stages', `A tournament can have at most ${MAX_STAGES_PER_TOURNAMENT} stages`);
      }
      const created = await tx.tournamentStage.create({
        data: { tournamentId: id, name: dto.name, scope: dto.scope, format: dto.format, position: stages.length },
        select: { id: true },
      });
      if (dto.position !== undefined) {
        await this.renumber(tx.tournamentStage, this.moved([...stages, created.id], created.id, dto.position));
      }
      await this.log(tx, adminId, ACTIONS.TOURNAMENT_STAGE_ADDED, id, `stage=${created.id}`);
    });
    return this.detail(id);
  }

  async updateStage(adminId: string, id: string, stageId: string, dto: UpdateStageDto, role?: string) {
    const fields = Object.entries(dto)
      .filter(([, v]) => v !== undefined)
      .map(([k]) => k);
    if (fields.length === 0) throw badRequest('tournament_nothing_to_update', 'No field to update');
    const settingFields = fields.filter((f) => (STAGE_SETTING_FIELDS as readonly string[]).includes(f));
    // TRN-4B: the stage settings are the superadmin's alone; name, scope, format and position stay with every manager.
    if (settingFields.length > 0 && !hasSuperadminRank(role)) {
      throw problem(HttpStatus.FORBIDDEN, 'Forbidden', 'tournament_stage_settings_superadmin_only', 'Only a super admin can change a stage’s settings.');
    }
    const { position, ...rest } = dto;
    const structuralFields = fields.filter((f) => ['name', 'scope', 'format'].includes(f));

    await this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, id);
      const t = await this.load(tx, id);
      // Name, scope, format and position: draft only (TRN-2A, unchanged). Settings: until the tournament is finished or cancelled.
      if (structuralFields.length > 0 || position !== undefined) this.assertStagesOpen(t.status);
      else if (t.status === 'finished' || t.status === 'cancelled') {
        throw conflict('tournament_not_editable', 'A finished or cancelled tournament can’t be changed', { from: t.status });
      }
      const stages = await this.stageIds(tx, id);
      if (!stages.includes(stageId)) throw notFound('Stage not found', 'tournament_stage_not_found');

      if (settingFields.length > 0) {
        const stage = await tx.tournamentStage.findUnique({ where: { id: stageId } });
        if (!stage) throw notFound('Stage not found', 'tournament_stage_not_found');
        const format = rest.format ?? stage.format;
        const check = checkStageSettings(
          Object.fromEntries(settingFields.map((f) => [f, (dto as Record<string, unknown>)[f]])),
          format,
        );
        if (!check.ok) throw badRequest(check.code, check.message);
        const changed = (f: string) => (dto as Record<string, unknown>)[f] !== undefined;
        const fixtureFields = STAGE_FIXTURE_FIELDS.filter(changed);
        if (fixtureFields.length > 0 && (await tx.tournamentMatch.count({ where: { stageId, status: { not: 'cancelled' } } })) > 0) {
          throw conflict('stage_settings_locked_by_fixtures', 'This stage already has matches. Delete or regenerate them before changing how they are made.', {
            fields: fixtureFields,
          });
        }
        if (PROGRESSION_STAGE_SETTINGS.some(changed) && (await tx.tournamentStageAdvance.count({ where: { stageId } })) > 0) {
          throw conflict('stage_settings_locked_by_progression', 'Teams have already been advanced from this stage. Undo that before changing who goes through.', {
            fields: PROGRESSION_STAGE_SETTINGS.filter(changed),
          });
        }
      }

      const { tieBreakers, ...plain } = rest;
      const data: Prisma.TournamentStageUpdateInput = { ...plain };
      if (tieBreakers !== undefined) data.tieBreakers = tieBreakers === null ? Prisma.DbNull : tieBreakers;
      if (Object.values(rest).some((v) => v !== undefined)) await tx.tournamentStage.update({ where: { id: stageId }, data });
      if (position !== undefined) await this.renumber(tx.tournamentStage, this.moved(stages, stageId, position));
      await this.log(tx, adminId, ACTIONS.TOURNAMENT_STAGE_UPDATED, id, `stage=${stageId} fields=${fields.join(',')}`);
    });
    return this.detail(id);
  }

  async deleteStage(adminId: string, id: string, stageId: string) {
    await this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, id);
      const t = await this.load(tx, id);
      this.assertStagesOpen(t.status);
      const stages = await this.stageIds(tx, id);
      if (!stages.includes(stageId)) throw notFound('Stage not found', 'tournament_stage_not_found');
      await tx.tournamentStage.delete({ where: { id: stageId } });
      await this.renumber(tx.tournamentStage, stages.filter((s) => s !== stageId));
      await this.log(tx, adminId, ACTIONS.TOURNAMENT_STAGE_DELETED, id, `stage=${stageId}`);
    });
    return this.detail(id);
  }

  // ---------- Status ----------

  /**
   * draft -> open. Team entries (and, in phase 3, player registration) are only possible while open, and a player's
   * eligibility date comes from the start date, so it must be set first. Phases 4 and 5 own running and finished.
   */
  async open(adminId: string, id: string) {
    await this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, id);
      const t = await this.load(tx, id);
      if (t.status !== 'draft') throw conflict('tournament_not_draft', 'Only a draft tournament can be opened', { from: t.status });
      const [areas, stages] = await Promise.all([
        tx.tournamentArea.count({ where: { tournamentId: id } }),
        tx.tournamentStage.count({ where: { tournamentId: id } }),
      ]);
      const missing: string[] = [];
      if (!t.startDate) missing.push('start_date');
      else if (!isFutureDay(dateToDay(t.startDate), t.timezone, this.clock.now())) missing.push('start_date_in_future');
      if (areas === 0) missing.push('area');
      if (stages === 0) missing.push('stage');
      if (missing.length > 0) {
        throw conflict(
          'tournament_not_ready',
          'Before opening, the tournament needs a start date in the future, at least one area and at least one stage',
          { missing },
        );
      }
      await tx.tournament.update({ where: { id }, data: { status: 'open' } });
      await this.log(tx, adminId, ACTIONS.TOURNAMENT_OPENED, id);
    });
    return this.detail(id);
  }

  /**
   * TRN-4A follow-up: open to running. From here teams can no longer enter or withdraw (registration is closed by the status
   * itself), and matches can be written. Only an open tournament can be started. It does not close or cancel anything else.
   */
  async start(adminId: string, id: string) {
    await this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, id);
      const t = await this.load(tx, id);
      if (t.status !== 'open') throw conflict('tournament_not_open', 'Only an open tournament can be started', { from: t.status });
      await tx.tournament.update({ where: { id }, data: { status: 'running' } });
      await this.log(tx, adminId, ACTIONS.TOURNAMENT_STARTED, id);
    });
    return this.detail(id);
  }

  /**
   * TRN-4F1 (Decision Log #808). What "Finish tournament" would do, so the button can say so first. Changes nothing, writes no
   * audit row. The same rule (`assessFinish`) the finish route applies, so the two cannot disagree.
   */
  async finishCheck(id: string): Promise<FinishAssessment> {
    const t = await this.load(this.prisma, id);
    return assessFinish(t.status, await this.matchCounts(this.prisma, id));
  }

  /**
   * TRN-4F1 (Decision Log #808, founder-decided 2026-12-07): running to finished, by an admin or a superadmin, and by nothing
   * else: a tournament never finishes by itself. ONE transaction under the tournament lock, with a guarded `updateMany` on the
   * status:
   *   - only a running tournament (any other status: 409);
   *   - a disputed match refuses (409, names the count);
   *   - a scheduled, postponed or result-entered match refuses (409, names the counts) unless `acknowledgeOpenMatches` is true;
   *     those matches are then left exactly as they are, not cancelled and not confirmed;
   *   - every stage that is not finished becomes finished;
   *   - DEFAULT (founder-veto-able): every player of every entry is released exactly as a cancel releases them
   *     (releaseTournamentPlayers: emergency contact, guardian phone, consent and withdraw links, age-proof key; the consent
   *     status and history stay), because guardians are told the contact is kept for this tournament only;
   *   - one `tournament.finished` audit row, counts only.
   * The age-proof files are deleted after the commit, honouring a set-aside hold, as for a cancel.
   */
  async finish(adminId: string, id: string, dto: FinishTournamentDto = {}) {
    const acknowledged = dto.acknowledgeOpenMatches === true;
    const keys = await this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, id);
      const t = await this.load(tx, id);
      if (t.status !== 'running') {
        throw conflict('tournament_not_running', 'Only a running tournament can be finished.', { from: t.status });
      }
      const counts = await this.matchCounts(tx, id);
      const verdict = assessFinish(t.status, counts);
      const disputed = verdict.blockers.find((b) => b.code === 'tournament_disputed_matches');
      if (disputed) throw conflict(disputed.code, disputed.message, { disputed: counts.disputed });
      if (verdict.needsAcknowledgement && !acknowledged) {
        throw conflict(
          'tournament_open_matches',
          `${verdict.openMatches} ${verdict.openMatches === 1 ? 'match has' : 'matches have'} no confirmed result yet ` +
            `(${counts.scheduled} scheduled, ${counts.postponed} postponed, ${counts.resultEntered} with a result not yet confirmed). ` +
            'Finishing leaves them as they are. Confirm that to finish anyway.',
          { scheduled: counts.scheduled, postponed: counts.postponed, resultEntered: counts.resultEntered, acknowledgeOpenMatches: false },
        );
      }
      const moved = await tx.tournament.updateMany({
        where: { id, status: 'running' },
        data: { status: 'finished', finishedAt: this.clock.now(), finishedByAdminId: adminId },
      });
      if (moved.count === 0) throw conflict('tournament_changed', 'This tournament was changed by someone else. Reload it and try again.');
      await tx.tournamentStage.updateMany({ where: { tournamentId: id, status: { not: 'finished' } }, data: { status: 'finished' } });
      // DEFAULT: the emergency contact was kept "for this tournament only", so it goes now (one updateMany, not a loop).
      const released = await releaseTournamentPlayers(tx, { tournamentId: id });
      await this.log(tx, adminId, ACTIONS.TOURNAMENT_FINISHED, id, finishNote(counts, acknowledged, released.released));
      return released.ageProofKeys;
    });
    // Best effort, AFTER the commit; a file a set-aside record protects is kept.
    await removeAgeProofFiles(this.storage, this.logger, keys, { db: this.prisma, now: this.clock.now() });
    return this.detail(id);
  }

  private async matchCounts(db: Tx | PrismaService, tournamentId: string) {
    const rows = await db.tournamentMatch.groupBy({ by: ['status'], where: { tournamentId }, _count: { _all: true } });
    return countsFromGroups(rows);
  }

  async closeRegistration(adminId: string, id: string) {
    return this.setRegistration(adminId, id, true);
  }

  async reopenRegistration(adminId: string, id: string) {
    return this.setRegistration(adminId, id, false);
  }

  private async setRegistration(adminId: string, id: string, close: boolean) {
    await this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, id);
      const t = await this.load(tx, id);
      if (t.status !== 'open') throw conflict('tournament_not_open', 'Registration can only be changed while the tournament is open', { from: t.status });
      // A repeat that changes nothing writes no audit row.
      if (close === (t.registrationClosedAt !== null)) return;
      await tx.tournament.update({ where: { id }, data: { registrationClosedAt: close ? this.clock.now() : null } });
      await this.log(
        tx,
        adminId,
        close ? ACTIONS.TOURNAMENT_REGISTRATION_CLOSED : ACTIONS.TOURNAMENT_REGISTRATION_REOPENED,
        id,
      );
    });
    return this.detail(id);
  }

  /** Any status except finished. Every entry still in play becomes withdrawn, in the same transaction. */
  async cancel(adminId: string, id: string) {
    const keys = await this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, id);
      const t = await this.load(tx, id);
      if (t.status === 'cancelled') return [];
      if (t.status === 'finished') throw conflict('tournament_finished', 'A finished tournament can’t be cancelled');
      const withdrawn = await tx.tournamentEntry.updateMany({
        where: { tournamentId: id, status: { in: ['submitted', 'approved'] } },
        data: { status: 'withdrawn' },
      });
      await tx.tournament.update({ where: { id }, data: { status: 'cancelled', cancelledAt: this.clock.now() } });
      await this.log(tx, adminId, ACTIONS.TOURNAMENT_CANCELLED, id, `from=${t.status} entriesWithdrawn=${withdrawn.count}`);
      // TRN-3D1: the places are lost, so every player of the tournament is released in this same transaction (one
      // updateMany, not a loop): emergency contact, guardian phone, both consent links, the age-proof key.
      return (await releaseTournamentPlayers(tx, { tournamentId: id })).ageProofKeys;
    });
    // Best effort, AFTER the commit; a file a set-aside record protects is kept.
    await removeAgeProofFiles(this.storage, this.logger, keys, { db: this.prisma, now: this.clock.now() });
    return this.detail(id);
  }

  // ---------- Entries ----------

  async listEntries(id: string, query: ListEntriesQueryDto, role?: string) {
    await this.load(this.prisma, id);
    const limit = query.limit ?? ADMIN_ENTRIES_PAGE_SIZE;
    const cursor = query.cursor ? decodeAdminContentCursor(query.cursor) : null;
    const rows = await this.prisma.tournamentEntry.findMany({
      where: {
        tournamentId: id,
        areaId: query.areaId,
        status: query.status,
        ...(cursor && {
          OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } }],
        }),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: {
        id: true,
        status: true,
        decisionNote: true,
        decidedAt: true,
        createdAt: true,
        updatedAt: true,
        area: { select: { id: true, name: true } },
        team: { select: { id: true, name: true, city: true, createdBy: ORGANISER_SELECT } },
      },
    });
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    const coordinator = role !== undefined && TOURNAMENT_WORK_ROLES.includes(role);
    return {
      items: page.map((r) => ({
        id: r.id,
        status: r.status,
        teamId: r.team.id,
        teamName: r.team.name,
        city: r.team.city,
        // TRN-4A: a tournament coordinator reads which teams are in which area, and nothing about the people or the staff
        // decision: no organiser, no decision note.
        organiserPublicName: coordinator ? null : r.team.createdBy ? resolvePublicName(r.team.createdBy) : null,
        organiserUsername: coordinator ? null : (r.team.createdBy?.username ?? null),
        areaId: r.area.id,
        areaName: r.area.name,
        decisionNote: coordinator ? null : r.decisionNote,
        decidedAt: r.decidedAt,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
      })),
      nextCursor: rows.length > limit && last ? encodeAdminContentCursor({ createdAt: last.createdAt, id: last.id }) : null,
    };
  }

  approveEntry(adminId: string, id: string, entryId: string) {
    return this.decide(adminId, id, entryId, 'approved', null);
  }

  rejectEntry(adminId: string, id: string, entryId: string, note?: string) {
    return this.decide(adminId, id, entryId, 'rejected', note?.trim() || null);
  }

  // Guarded updateMany from 'submitted' only, so two admins deciding at once cannot both win. Allowed while the
  // tournament is a draft or open; never after it is running. Not capped by area: who is approved is the admin's job.
  private async decide(adminId: string, id: string, entryId: string, to: 'approved' | 'rejected', note: string | null) {
    let keys: string[] = [];
    const result = await this.prisma.$transaction(async (tx) => {
      await lockTournament(tx, id);
      const t = await this.load(tx, id);
      this.assertIn(t.status, ENTRY_DECISION_STATUSES, 'tournament_entries_locked', 'Entries can only be decided while the tournament is a draft or open', {
        from: t.status,
      });
      const entry = await tx.tournamentEntry.findFirst({
        where: { id: entryId, tournamentId: id },
        select: { id: true, teamId: true, areaId: true },
      });
      if (!entry) throw notFound('Entry not found', 'tournament_entry_not_found');
      const now = this.clock.now();
      const moved = await tx.tournamentEntry.updateMany({
        where: { id: entryId, tournamentId: id, status: 'submitted' },
        data: { status: to, decidedByAdminId: adminId, decidedAt: now, decisionNote: note },
      });
      if (moved.count === 0) throw conflict('tournament_entry_already_decided', 'This entry has already been decided or withdrawn');
      await this.log(
        tx,
        adminId,
        to === 'approved' ? ACTIONS.TOURNAMENT_ENTRY_APPROVED : ACTIONS.TOURNAMENT_ENTRY_REJECTED,
        id,
        `entry=${entryId} team=${entry.teamId} area=${entry.areaId}`,
      );
      // TRN-3D1: a rejected entry has lost its place, so its players are released in this same transaction. An
      // approval releases nothing, and an entry that stays pending is not touched at all.
      if (to === 'rejected') keys = (await releaseTournamentPlayers(tx, { entryId })).ageProofKeys;
      return { id: entryId, status: to, decidedAt: now, decisionNote: note };
    });
    // Best effort, AFTER the commit; a file a set-aside record protects is kept.
    await removeAgeProofFiles(this.storage, this.logger, keys, { db: this.prisma, now: this.clock.now() });
    return result;
  }

  // ---------- Reads ----------

  async list(query: ListTournamentsQueryDto, role?: string) {
    const limit = query.limit ?? ADMIN_TOURNAMENTS_PAGE_SIZE;
    const cursor = query.cursor ? decodeAdminContentCursor(query.cursor) : null;
    const rows = await this.prisma.tournament.findMany({
      where: {
        status: query.status,
        country: query.country,
        ...(cursor && {
          OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } }],
        }),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      include: { _count: { select: { areas: true, stages: true, entries: true } } },
    });
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    return {
      items: page.map(({ _count, ...t }) => ({
        ...this.forRole(this.shape(t), role),
        areaCount: _count.areas,
        stageCount: _count.stages,
        entryCount: _count.entries,
      })),
      nextCursor: rows.length > limit && last ? encodeAdminContentCursor({ createdAt: last.createdAt, id: last.id }) : null,
    };
  }

  async detail(id: string, role?: string) {
    const t = await this.prisma.tournament.findUnique({
      where: { id },
      include: {
        areas: { orderBy: [{ position: 'asc' }, { id: 'asc' }] },
        stages: { orderBy: [{ position: 'asc' }, { id: 'asc' }] },
      },
    });
    if (!t) throw notFound();
    const grouped = await this.prisma.tournamentEntry.groupBy({
      by: ['areaId', 'status'],
      where: { tournamentId: id },
      _count: { _all: true },
    });
    const blank = () => Object.fromEntries(TOURNAMENT_ENTRY_STATUSES.map((s) => [s, 0])) as Record<TournamentEntryStatus, number>;
    const byArea = new Map<string, Record<TournamentEntryStatus, number>>();
    const totals = blank();
    for (const g of grouped) {
      const counts = byArea.get(g.areaId) ?? blank();
      counts[g.status as TournamentEntryStatus] += g._count._all;
      totals[g.status as TournamentEntryStatus] += g._count._all;
      byArea.set(g.areaId, counts);
    }
    const { areas, stages, ...rest } = t;
    return {
      ...this.forRole(this.shape(rest), role),
      areas: areas.map((a) => ({
        id: a.id,
        name: a.name,
        position: a.position,
        createdAt: a.createdAt,
        entryCounts: byArea.get(a.id) ?? blank(),
      })),
      stages: stages.map((s) => ({
        id: s.id,
        name: s.name,
        scope: s.scope,
        format: s.format,
        status: s.status,
        position: s.position,
        // TRN-4B: what the superadmin set (null = not set) and what the stage actually uses (null filled from the defaults).
        settings: {
          groupCount: s.groupCount,
          groupSize: s.groupSize,
          qualifiersPerGroup: s.qualifiersPerGroup,
          bestRunnersUp: s.bestRunnersUp,
          qualifiersPerArea: s.qualifiersPerArea,
          legs: s.legs,
          pointsWin: s.pointsWin,
          pointsDraw: s.pointsDraw,
          pointsLoss: s.pointsLoss,
          tieBreakers: Array.isArray(s.tieBreakers) ? s.tieBreakers : null,
          walkoverScore: s.walkoverScore,
          matchLengthMinutes: s.matchLengthMinutes,
          seedingMode: s.seedingMode,
        },
        resolvedSettings: resolveStageSettings(s),
      })),
      entryCounts: totals,
    };
  }

  // ---------- Helpers ----------

  private shape(t: {
    id: string;
    name: string;
    country: string;
    regionName: string | null;
    timezone: string;
    areaLabel: string;
    maxAgeYears: number;
    status: string;
    startDate: Date | null;
    registrationClosedAt: Date | null;
    createdByAdminId: string;
    createdAt: Date;
    updatedAt: Date;
    cancelledAt: Date | null;
    finishedAt: Date | null;
    finishedByAdminId: string | null;
    showPlayerNames: boolean;
    teamSheetMax: number | null;
    teamSheetClosesMinutesBefore: number | null;
    disputeWindowHours: number | null;
    excludeWithdrawnFromTables: boolean;
  }) {
    return {
      id: t.id,
      name: t.name,
      country: t.country,
      regionName: t.regionName,
      timezone: t.timezone,
      areaLabel: t.areaLabel,
      maxAgeYears: t.maxAgeYears,
      status: t.status,
      startDate: t.startDate ? dateToDay(t.startDate) : null,
      registrationClosedAt: t.registrationClosedAt,
      registrationOpen: t.status === 'open' && t.registrationClosedAt === null,
      createdByAdminId: t.createdByAdminId,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
      cancelledAt: t.cancelledAt,
      // TRN-4F1: both null until an admin or superadmin finishes the tournament. The admin id is hidden from a coordinator, like the creator.
      finishedAt: t.finishedAt,
      finishedByAdminId: t.finishedByAdminId,
      // TRN-3A: whether the public pages may list this tournament's cleared players by public name (superadmin's switch).
      showPlayerNames: t.showPlayerNames,
      // TRN-4A: the three optional match settings (null = no limit or feature off).
      teamSheetMax: t.teamSheetMax,
      teamSheetClosesMinutesBefore: t.teamSheetClosesMinutesBefore,
      disputeWindowHours: t.disputeWindowHours,
      // TRN-4B: whether a withdrawn team is left out of the standings tables (false = it stays, with its results).
      excludeWithdrawnFromTables: t.excludeWithdrawnFromTables,
    };
  }

  /** A tournament coordinator or admin gets no admin id (a staff detail); everyone else gets the full shape. */
  private forRole<T extends { createdByAdminId: string; finishedByAdminId: string | null }>(
    shaped: T,
    role?: string,
  ): Omit<T, 'createdByAdminId' | 'finishedByAdminId'> & { createdByAdminId: string | null; finishedByAdminId: string | null } {
    return role !== undefined && TOURNAMENT_WORK_ROLES.includes(role) ? { ...shaped, createdByAdminId: null, finishedByAdminId: null } : shaped;
  }

  private async load(db: Tx | PrismaService, id: string) {
    const t = await db.tournament.findUnique({ where: { id } });
    if (!t) throw notFound();
    return t;
  }

  private assertIn(status: string, allowed: readonly string[], code: string, message: string, extra: object = { from: status }): void {
    if (!allowed.includes(status)) throw conflict(code, message, extra);
  }

  private assertStagesOpen(status: string): void {
    this.assertIn(status, ['draft'], 'tournament_stages_locked', 'Stages can only be changed while the tournament is a draft');
  }

  private country(raw: string): string {
    const code = raw.trim().toUpperCase();
    if (!PROFILE_COUNTRY_CODES.has(code)) {
      throw badRequest('tournament_country_invalid', 'The country must be a valid two-letter country code');
    }
    return code;
  }

  /** A start date has to be a real calendar day, and after today in the tournament's own timezone. */
  private futureDay(day: string, timezone: string): Date {
    const date = dayToDate(day);
    if (Number.isNaN(date.getTime()) || dateToDay(date) !== day) {
      throw badRequest('tournament_start_date_invalid', 'The start date is not a real date');
    }
    if (!isFutureDay(day, timezone, this.clock.now())) {
      throw badRequest('tournament_start_date_not_future', 'The start date must be in the future');
    }
    return date;
  }

  /**
   * The names to add: trimmed, none empty, none repeated in the request (ignoring case; 400) and none already in
   * `existing` (409).
   */
  private freshNames(names: string[], existing: string[]): string[] {
    const stored = new Set(existing.map(lower));
    const seen = new Set<string>();
    const out: string[] = [];
    for (const raw of names) {
      const name = raw.trim();
      if (!name) throw badRequest('tournament_area_name_empty', 'An area name can’t be empty');
      if (stored.has(lower(name))) throw conflict('tournament_area_duplicate', `There is already an area called “${name}”`);
      if (seen.has(lower(name))) throw badRequest('tournament_area_duplicate', `“${name}” is listed twice`);
      seen.add(lower(name));
      out.push(name);
    }
    if (out.length > MAX_AREAS_PER_TOURNAMENT) {
      throw badRequest('tournament_too_many_areas', `A tournament can have at most ${MAX_AREAS_PER_TOURNAMENT} areas`);
    }
    return out;
  }

  private async stageIds(tx: Tx, tournamentId: string): Promise<string[]> {
    const rows = await tx.tournamentStage.findMany({
      where: { tournamentId },
      orderBy: [{ position: 'asc' }, { id: 'asc' }],
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  /** `ids` with `id` taken out and put back at `position` (counted from 0, clamped to the list). */
  private moved(ids: string[], id: string, position: number): string[] {
    const rest = ids.filter((i) => i !== id);
    rest.splice(Math.min(position, rest.length), 0, id);
    return rest;
  }

  /** Positions 0..n-1 in the order given. */
  private async renumber(
    table: { update(args: { where: { id: string }; data: { position: number } }): Promise<unknown> },
    ids: string[],
  ): Promise<void> {
    for (const [position, id] of ids.entries()) await table.update({ where: { id }, data: { position } });
  }

  private log(tx: Tx, adminId: string, action: string, tournamentId: string, notes?: string) {
    return tx.adminActionLog.create({
      data: { adminId, action, targetType: ADMIN_ACTION_LOG_TARGET_TYPES.TOURNAMENT, targetId: tournamentId, notes: notes ?? null },
    });
  }
}

