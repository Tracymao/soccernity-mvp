import { ConflictException, Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { APP_CLOCK, Clock, systemClock } from '../../clock/clock';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { CompetitionLifecycleService } from '../competition/competition-lifecycle.service';
import { CompetitionResultsService } from '../competition/competition-results.service';
import { voidFixtures } from '../competition/competition-results.util';
import { FixtureRefreshService } from '../sports/fixture-refresh.service';
import { SportsService } from '../sports/sports.service';

// R117 (B-100): the Competition scheduler. As the Contest lifecycle does (contest-lifecycle.service.ts),
// every step is a function of the data and the clock, each is safe to run twice and after a restart, and a
// late tick does what an on-time one would. The guard against double work is the database (a row lock and a
// status check in every transition, a unique dedupeKey on every notice). The Redis lock only stops two
// instances doing the same reads, so it fails OPEN. Draft competitions are never selected; a custom
// competition is never scored here.

export const COMPETITION_SCHEDULER_LOCK_KEY = 'competition:scheduler:lock';
const LOCK_SECONDS = 10 * 60;
// R120: the pick lock reads MatchData, so matches about to be played are re-read.
export const FIXTURE_FRESHNESS_WINDOW_MS = 24 * 60 * 60 * 1000;
const RELEASE_IF_MINE = "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) end return 0";

// The ordinary "not this tick" answers, not failures.
const EXPECTED_CONFLICTS = ['competition_results_not_ready', 'competition_illegal_transition', 'competition_not_due'];

export interface CompetitionSchedulerResult {
  fixturesVoided: number;
  closed: number;
  opensNotified: number;
  scored: number;
  judged: number;
  resultsNotified: number;
}

@Injectable()
export class CompetitionSchedulerService {
  private readonly logger = new Logger(CompetitionSchedulerService.name);
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly lifecycle: CompetitionLifecycleService,
    private readonly results: CompetitionResultsService,
    private readonly sports: SportsService,
    private readonly redis: RedisService,
    @Optional() @Inject(APP_CLOCK) private readonly clock: Clock = systemClock,
    @Optional() private readonly fixtureRefresh?: FixtureRefreshService,
  ) {}

  @Cron('*/15 * * * *')
  async handleFixtureRefreshCron(): Promise<void> {
    await this.step('fixture freshness', () => this.refreshUpcomingFixtures(this.clock.now()));
  }

  /**
   * R120: while any attached kickoff of an Open or Closed Prediction competition is within 24 hours, re-reads
   * that competition's matches still to be played, nearest kickoff first, one provider call each. Each call is
   * marker- and budget-gated (FixtureRefreshService), so a second instance or an overlap spends nothing.
   * Returns how many were refreshed.
   */
  async refreshUpcomingFixtures(now: Date = this.clock.now()): Promise<number> {
    if (!this.fixtureRefresh) return 0;
    const upcoming: Prisma.MatchDataWhereInput = { kickoffTime: { gt: now }, status: { not: 'finished' } };
    const soon = new Date(now.getTime() + FIXTURE_FRESHNESS_WINDOW_MS);
    const fixtures = await this.prisma.competitionFixture.findMany({
      where: {
        voidedAt: null,
        match: { is: upcoming },
        competition: {
          is: {
            type: 'prediction',
            status: { in: ['open', 'closed'] },
            fixtures: { some: { voidedAt: null, match: { is: { ...upcoming, kickoffTime: { gt: now, lte: soon } } } } },
          },
        },
      },
      orderBy: [{ match: { kickoffTime: 'asc' } }, { matchExternalRef: 'asc' }],
      select: { matchExternalRef: true },
    });
    let refreshed = 0;
    for (const ref of new Set(fixtures.map((f) => f.matchExternalRef))) {
      if ((await this.fixtureRefresh.refresh(ref, 'scheduled')) === 'refreshed') refreshed += 1;
    }
    return refreshed;
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async handleCron(): Promise<void> {
    if (this.running) {
      this.logger.warn('Competition scheduler still running; skipping this tick');
      return;
    }
    this.running = true;
    const token = randomUUID();
    let locked = false;
    try {
      try {
        if ((await this.redis.set(COMPETITION_SCHEDULER_LOCK_KEY, token, 'EX', LOCK_SECONDS, 'NX')) !== 'OK') return;
        locked = true;
      } catch (err) {
        this.logger.warn(`Competition scheduler lock unavailable, running without it: ${(err as Error).message}`);
      }
      const result = await this.runOnce(this.clock.now());
      if (Object.values(result).some((n) => n > 0)) this.logger.log(`Competition scheduler: ${JSON.stringify(result)}`);
    } catch (err) {
      this.logger.error(`Competition scheduler failed: ${(err as Error).message}`);
    } finally {
      if (locked) {
        await this.redis.eval(RELEASE_IF_MINE, 1, COMPETITION_SCHEDULER_LOCK_KEY, token).catch(() => undefined);
      }
      this.running = false;
    }
  }

  /** One pass at a given instant. Public and clock-injected so tests need no fake timers. */
  async runOnce(now: Date = this.clock.now()): Promise<CompetitionSchedulerResult> {
    const result: CompetitionSchedulerResult = {
      fixturesVoided: 0,
      closed: 0,
      opensNotified: 0,
      scored: 0,
      judged: 0,
      resultsNotified: 0,
    };
    await this.step('close', () => this.closeDue(now, result));
    await this.step('opens', () => this.notifyOpened(now, result));
    await this.step('score', () => this.scorePredictions(now, result));
    await this.step('judge', () => this.judgeVotes(now, result));
    await this.step('results', () => this.notifyResults(now, result));
    return result;
  }

  private async closeDue(now: Date, result: CompetitionSchedulerResult): Promise<void> {
    for (const id of await this.ids({ status: 'open', closesAt: { lte: now } })) {
      await this.step(`close ${id}`, async () => {
        if ((await this.lifecycle.closeIfDue(id, now)).changed) result.closed += 1;
      });
    }
  }

  private async notifyOpened(now: Date, result: CompetitionSchedulerResult): Promise<void> {
    const due = await this.ids({ status: 'open', opensNotifiedAt: null, opensAt: { lte: now }, closesAt: { gt: now } });
    for (const id of due) {
      await this.step(`opens ${id}`, async () => {
        result.opensNotified += await this.results.sendOpensNotifications(id, now);
      });
    }
  }

  private async scorePredictions(now: Date, result: CompetitionSchedulerResult): Promise<void> {
    await this.step('refresh', () => this.refreshMatches(now));
    // A postponed, abandoned or cancelled match is voided as soon as it is seen, while entries are still open
    // too, so it cannot come back as 'scheduled' and take predictions again.
    result.fixturesVoided += await voidFixtures(this.prisma, { type: 'prediction', status: { in: ['open', 'closed'] } }, now);
    for (const id of await this.ids({ type: 'prediction', mechanism: 'accuracy', status: 'closed' })) {
      await this.step(`score ${id}`, async () => {
        if ((await this.results.score(id, now)).changed) result.scored += 1;
      });
    }
  }

  // MatchData is only as fresh as the last read of its date, so a competition waiting on a match asks for
  // that date again. Lock-gated in SportsService (the kickoff watch's key and TTL, 6 hours by default).
  private async refreshMatches(now: Date): Promise<void> {
    const fixtures = await this.prisma.competitionFixture.findMany({
      where: {
        voidedAt: null,
        competition: { is: { type: 'prediction', mechanism: 'accuracy', status: 'closed' } },
        match: { is: { status: { not: 'finished' }, kickoffTime: { lte: now } } },
      },
      select: { match: { select: { kickoffTime: true } } },
    });
    for (const date of new Set(fixtures.map((f) => f.match.kickoffTime.toISOString().slice(0, 10)))) {
      await this.step(`refresh ${date}`, () => this.sports.refreshDateForKickoffWatch(date));
    }
  }

  private async judgeVotes(now: Date, result: CompetitionSchedulerResult): Promise<void> {
    const due = await this.ids({
      type: 'commentary',
      mechanism: 'community_vote',
      status: 'closed',
      votingClosesAt: { lte: now },
    });
    for (const id of due) {
      await this.step(`judge ${id}`, async () => {
        if ((await this.results.judge(id, now)).changed) result.judged += 1;
      });
    }
  }

  // Recovery only: publish sends these itself. Anything left unsent (a crash between the two) goes here.
  private async notifyResults(now: Date, result: CompetitionSchedulerResult): Promise<void> {
    for (const id of await this.ids({ status: 'published', resultsNotifiedAt: null })) {
      await this.step(`results ${id}`, async () => {
        result.resultsNotified += await this.results.sendResultsNotifications(id, now);
      });
    }
  }

  private async ids(where: Prisma.CompetitionWhereInput): Promise<string[]> {
    const rows = await this.prisma.competition.findMany({ where, select: { id: true }, orderBy: { closesAt: 'asc' } });
    return rows.map((r) => r.id);
  }

  // One competition failing must not starve the others; the next tick retries it.
  private async step(name: string, work: () => Promise<unknown>): Promise<void> {
    try {
      await work();
    } catch (err) {
      const code = err instanceof ConflictException ? (err.getResponse() as { code?: string }).code : undefined;
      if (code && EXPECTED_CONFLICTS.includes(code)) return;
      this.logger.error(`Competition scheduler step "${name}" failed: ${(err as Error).message}`);
    }
  }
}
