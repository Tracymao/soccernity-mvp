import { Injectable, NotFoundException } from '@nestjs/common';
import { Competition, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AdminActionLogService } from '../admin-action-log/admin-action-log.service';
import { ADMIN_ACTION_LOG_ACTIONS, ADMIN_ACTION_LOG_TARGET_TYPES } from '../admin-action-log/admin-action-log.constants';
import { decodeAdminContentCursor, encodeAdminContentCursor } from '../admin-content/cursor.util';
import {
  CompetitionLifecycleService,
  competitionConflict,
  competitionNotFound,
  lockCompetition,
  TransitionAudit,
  TransitionResult,
} from '../competition/competition-lifecycle.service';
import { CompetitionResultsService, CustomScore } from '../competition/competition-results.service';
import { COMPETITION_MAX_FIXTURES, CompetitionMechanism, CompetitionType } from '../competition/competition.constants';
import {
  assertValidDefinition,
  badRequest,
  defaultMechanism,
  defaultVotingClosesAt,
  hasVoting,
} from '../competition/competition.rules';
import { COMPETITION_LIVE_ENTRY } from '../competition/competition-visibility.filters';
import {
  CompetitionResultsQueryDto,
  CreateCompetitionDto,
  ListCompetitionsQueryDto,
  UpdateCompetitionDto,
} from './dto/competition.dto';

const DEFAULT_PAGE_SIZE = 20;
const COUNTS = { _count: { select: { fixtures: true, entries: { where: COMPETITION_LIVE_ENTRY } } } } satisfies Prisma.CompetitionInclude;

@Injectable()
export class AdminCompetitionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lifecycle: CompetitionLifecycleService,
    private readonly actionLog: AdminActionLogService,
    private readonly resultsService: CompetitionResultsService,
  ) {}

  async create(adminId: string, dto: CreateCompetitionDto) {
    const mechanism = dto.mechanism ?? defaultMechanism(dto.type);
    const closesAt = new Date(dto.closesAt);
    let votingClosesAt: Date | null = hasVoting(mechanism) ? defaultVotingClosesAt(closesAt) : null;
    if (dto.votingClosesAt) votingClosesAt = new Date(dto.votingClosesAt);
    const definition = {
      type: dto.type,
      mechanism,
      customScoringText: dto.customScoringText || null,
      opensAt: new Date(dto.opensAt),
      closesAt,
      votingClosesAt,
      maxEntriesPerUser: dto.maxEntriesPerUser ?? 1,
    };
    assertValidDefinition(definition);
    // Every audit row below is written in the same transaction as the change it records.
    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.competition.create({
        data: {
          ...definition,
          name: dto.name,
          entryBrief: dto.entryBrief,
          leaderboardVisible: dto.leaderboardVisible ?? true,
          createdByAdminId: adminId,
        },
      });
      await this.log(adminId, ADMIN_ACTION_LOG_ACTIONS.COMPETITION_CREATED, row.id, `type=${dto.type} mechanism=${mechanism}`, tx);
      return row;
    });
    return this.detail(created.id);
  }

  /** Any field while draft; afterwards only a later closesAt / votingClosesAt. */
  async update(adminId: string, id: string, dto: UpdateCompetitionDto) {
    const fields = Object.entries(dto)
      .filter(([, value]) => value !== undefined)
      .map(([key]) => key);
    if (fields.length === 0) throw badRequest('competition_nothing_to_update', 'No field to update');

    const current = await this.prisma.competition.findUnique({ where: { id } });
    if (!current) throw competitionNotFound();

    if (current.status === 'draft') {
      await this.prisma.$transaction(async (tx) => {
        await this.updateDraft(tx, id, dto);
        await this.log(adminId, ADMIN_ACTION_LOG_ACTIONS.COMPETITION_UPDATED, id, `fields=${fields.join(',')}`, tx);
      });
      return this.detail(id);
    }

    const locked = fields.filter((f) => f !== 'closesAt' && f !== 'votingClosesAt');
    if (locked.length > 0) {
      throw competitionConflict('competition_locked', 'After a competition opens only its closing dates can be extended', {
        fields: locked,
      });
    }
    await this.lifecycle.extendClosingDate(
      id,
      {
        closesAt: dto.closesAt ? new Date(dto.closesAt) : undefined,
        votingClosesAt: dto.votingClosesAt ? new Date(dto.votingClosesAt) : undefined,
      },
      undefined,
      // Runs in the same transaction, only when a date really moved.
      (tx, { closesAt, votingClosesAt }) =>
        this.log(
          adminId,
          ADMIN_ACTION_LOG_ACTIONS.COMPETITION_CLOSING_EXTENDED,
          id,
          `closesAt=${closesAt.toISOString()} votingClosesAt=${votingClosesAt?.toISOString() ?? 'none'}`,
          tx,
        ),
    );
    return this.detail(id);
  }

  async attachFixtures(adminId: string, id: string, matchIds: string[]) {
    if (new Set(matchIds).size !== matchIds.length) {
      throw badRequest('competition_fixture_duplicate', 'The same match is listed twice');
    }
    await this.prisma.$transaction(async (tx) => {
      const competition = await this.lockDraft(tx, id);
      if (competition.type !== 'prediction') {
        throw badRequest('competition_fixtures_not_applicable', 'Only a prediction competition has fixtures');
      }
      const attached = await tx.competitionFixture.findMany({ where: { competitionId: id }, select: { matchExternalRef: true } });
      if (attached.some((f) => matchIds.includes(f.matchExternalRef))) {
        throw badRequest('competition_fixture_duplicate', 'That match is already attached');
      }
      if (attached.length + matchIds.length > COMPETITION_MAX_FIXTURES) {
        throw badRequest('competition_too_many_fixtures', `A competition has at most ${COMPETITION_MAX_FIXTURES} fixtures`);
      }
      const matches = await tx.matchData.findMany({
        where: { externalRef: { in: matchIds } },
        select: { externalRef: true, kickoffTime: true },
      });
      if (matches.length !== matchIds.length) {
        throw badRequest('competition_fixture_not_found', 'One of those matches does not exist');
      }
      if (matches.some((m) => m.kickoffTime.getTime() <= competition.opensAt.getTime())) {
        throw badRequest('competition_fixture_kickoff_too_early', 'Every match must kick off after the competition opens');
      }
      await tx.competitionFixture.createMany({ data: matchIds.map((m) => ({ competitionId: id, matchExternalRef: m })) });
      await this.log(adminId, ADMIN_ACTION_LOG_ACTIONS.COMPETITION_FIXTURES_ATTACHED, id, `matches=${matchIds.join(',')}`, tx);
    });
    return this.detail(id);
  }

  async detachFixture(adminId: string, id: string, matchId: string) {
    await this.prisma.$transaction(async (tx) => {
      await this.lockDraft(tx, id);
      const removed = await tx.competitionFixture.deleteMany({ where: { competitionId: id, matchExternalRef: matchId } });
      if (removed.count === 0) {
        throw new NotFoundException({
          statusCode: 404,
          error: 'Not Found',
          code: 'competition_fixture_not_attached',
          message: 'That match is not attached to this competition',
        });
      }
      await this.log(adminId, ADMIN_ACTION_LOG_ACTIONS.COMPETITION_FIXTURE_DETACHED, id, `match=${matchId}`, tx);
    });
    return this.detail(id);
  }

  open(adminId: string, id: string) {
    return this.afterTransition(id, this.lifecycle.open(id, undefined, this.audit(adminId, ADMIN_ACTION_LOG_ACTIONS.COMPETITION_OPENED, id)));
  }

  close(adminId: string, id: string) {
    return this.afterTransition(id, this.lifecycle.close(id, undefined, this.audit(adminId, ADMIN_ACTION_LOG_ACTIONS.COMPETITION_CLOSED, id)));
  }

  cancel(adminId: string, id: string) {
    return this.afterTransition(id, this.lifecycle.cancel(id, undefined, this.audit(adminId, ADMIN_ACTION_LOG_ACTIONS.COMPETITION_CANCELLED, id)));
  }

  results(id: string, query: CompetitionResultsQueryDto) {
    return this.resultsService.preview(id, { cursor: query.cursor, limit: query.limit ?? DEFAULT_PAGE_SIZE });
  }

  async setScores(adminId: string, id: string, scores: CustomScore[]) {
    // Counts only: no score and no entrant goes in the audit notes. Written in the same transaction, only when a score changed.
    const { changed } = await this.resultsService.setCustomScores(id, scores, (tx, count) =>
      this.log(adminId, ADMIN_ACTION_LOG_ACTIONS.COMPETITION_SCORES_SET, id, `entries=${count}`, tx),
    );
    return { competitionId: id, changed };
  }

  markReady(adminId: string, id: string) {
    const transition = this.resultsService.markReady(id, undefined, this.audit(adminId, ADMIN_ACTION_LOG_ACTIONS.COMPETITION_MARKED_READY, id));
    return this.afterTransition(id, transition);
  }

  publish(adminId: string, id: string) {
    const transition = this.resultsService.publish(id, undefined, this.audit(adminId, ADMIN_ACTION_LOG_ACTIONS.COMPETITION_PUBLISHED, id));
    return this.afterTransition(id, transition);
  }

  async list(query: ListCompetitionsQueryDto) {
    const limit = query.limit ?? DEFAULT_PAGE_SIZE;
    const cursor = query.cursor ? decodeAdminContentCursor(query.cursor) : null;
    const rows = await this.prisma.competition.findMany({
      where: {
        status: query.status,
        type: query.type,
        ...(cursor && {
          OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } }],
        }),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      include: COUNTS,
    });
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    return {
      items: page.map(({ _count, ...competition }) => ({
        ...competition,
        fixtureCount: _count.fixtures,
        entryCount: _count.entries,
      })),
      nextCursor: rows.length > limit && last ? encodeAdminContentCursor({ createdAt: last.createdAt, id: last.id }) : null,
    };
  }

  async detail(id: string) {
    const row = await this.prisma.competition.findUnique({
      where: { id },
      include: {
        ...COUNTS,
        fixtures: {
          orderBy: [{ match: { kickoffTime: 'asc' } }, { matchExternalRef: 'asc' }],
          select: {
            matchExternalRef: true,
            voidedAt: true,
            match: {
              select: {
                kickoffTime: true,
                status: true,
                leagueName: true,
                homeTeamName: true,
                awayTeamName: true,
                homeScore: true,
                awayScore: true,
              },
            },
          },
        },
      },
    });
    if (!row) throw competitionNotFound();
    const { _count, fixtures, ...competition } = row;
    return {
      ...competition,
      fixtures: fixtures.map((f) => ({ matchId: f.matchExternalRef, voidedAt: f.voidedAt, ...f.match })),
      entryCount: _count.entries,
    };
  }

  private async updateDraft(tx: Prisma.TransactionClient, id: string, dto: UpdateCompetitionDto): Promise<void> {
    const c = await this.lockDraft(tx, id);
    const type = (dto.type ?? c.type) as CompetitionType;
    // A change of type moves a default mechanism to the new type's default; custom stays custom.
    const carried = type !== c.type && c.mechanism !== 'custom' ? defaultMechanism(type) : c.mechanism;
    const mechanism = (dto.mechanism ?? carried) as CompetitionMechanism;
    const opensAt = dto.opensAt ? new Date(dto.opensAt) : c.opensAt;
    const closesAt = dto.closesAt ? new Date(dto.closesAt) : c.closesAt;

    // Leaving the custom mechanism drops its text unless the request supplies one (which is then refused).
    let customScoringText = mechanism === 'custom' ? c.customScoringText : null;
    if (dto.customScoringText !== undefined) customScoringText = dto.customScoringText || null;

    let votingClosesAt: Date | null = null;
    if (hasVoting(mechanism)) {
      // A voting date still on the default follows closesAt; one the admin chose stays.
      const onDefault = !c.votingClosesAt || c.votingClosesAt.getTime() === defaultVotingClosesAt(c.closesAt).getTime();
      votingClosesAt = onDefault ? defaultVotingClosesAt(closesAt) : c.votingClosesAt;
    }
    if (dto.votingClosesAt) votingClosesAt = new Date(dto.votingClosesAt);

    const maxEntriesPerUser = dto.maxEntriesPerUser ?? c.maxEntriesPerUser;
    const definition = { type, mechanism, customScoringText, opensAt, closesAt, votingClosesAt, maxEntriesPerUser };
    assertValidDefinition(definition);

    const fixtures = await tx.competitionFixture.findMany({
      where: { competitionId: id },
      select: { match: { select: { kickoffTime: true } } },
    });
    if (fixtures.length > 0 && type !== 'prediction') {
      throw competitionConflict('competition_has_fixtures', 'Detach the fixtures before changing the type');
    }
    if (dto.opensAt && fixtures.some((f) => f.match.kickoffTime.getTime() <= opensAt.getTime())) {
      throw badRequest('competition_fixture_kickoff_too_early', 'An attached match would kick off before the new opening time');
    }

    await tx.competition.update({
      where: { id },
      data: { ...definition, name: dto.name, entryBrief: dto.entryBrief, leaderboardVisible: dto.leaderboardVisible },
    });
  }

  private async lockDraft(tx: Prisma.TransactionClient, id: string): Promise<Competition> {
    const competition = await lockCompetition(tx, id);
    if (competition.status !== 'draft') {
      throw competitionConflict('competition_not_draft', 'This can only be changed while the competition is a draft', {
        from: competition.status,
      });
    }
    return competition;
  }

  // The audit row of a lifecycle transition: handed to the lifecycle, which runs it in the transition's own transaction and
  // only when something changed (a repeat that changed nothing writes no audit row).
  private audit(adminId: string, action: string, id: string): TransitionAudit {
    return (tx) => this.log(adminId, action, id, undefined, tx);
  }

  private async afterTransition(id: string, transition: Promise<TransitionResult>) {
    await transition;
    return this.detail(id);
  }

  private log(adminId: string, action: string, competitionId: string, notes: string | undefined, tx: Prisma.TransactionClient) {
    return this.actionLog.record(adminId, action, ADMIN_ACTION_LOG_TARGET_TYPES.COMPETITION, competitionId, notes, tx);
  }
}
