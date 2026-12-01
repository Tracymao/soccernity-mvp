import { ConflictException, Logger } from '@nestjs/common';
import { COMPETITION_SCHEDULER_LOCK_KEY, CompetitionSchedulerService } from './competition-scheduler.service';

// R117 (B-100): the four scheduled jobs against an injected clock, each run twice, plus the Redis lock. The
// fake tables apply the same `where` the service sends, so a second pass finds nothing to do. The same jobs
// on real Postgres are in test/competition-scoring.e2e-spec.ts.

const NOW = new Date('2027-03-10T12:00:00Z');
const hours = (h: number) => new Date(NOW.getTime() + h * 3_600_000);

interface Row {
  id: string;
  type: string;
  mechanism: string;
  status: string;
  opensAt: Date;
  closesAt: Date;
  votingClosesAt: Date | null;
  opensNotifiedAt: Date | null;
  resultsNotifiedAt: Date | null;
}

const row = (id: string, over: Partial<Row> = {}): Row => ({
  id,
  type: 'prediction',
  mechanism: 'accuracy',
  status: 'open',
  opensAt: hours(-48),
  closesAt: hours(48),
  votingClosesAt: null,
  opensNotifiedAt: hours(-47),
  resultsNotifiedAt: null,
  ...over,
});

// Equality, null, { lte }, { gt } and { in }: everything the scheduler asks of the Competition table.
function matches(value: unknown, condition: unknown): boolean {
  if (condition === null || typeof condition !== 'object') return value === condition;
  const c = condition as { lte?: Date; gt?: Date; in?: unknown[] };
  if (c.in) return c.in.includes(value);
  if (!(value instanceof Date)) return false;
  return c.lte ? value <= c.lte : value > (c.gt as Date);
}

function setup(rows: Row[]) {
  const find = (id: string) => rows.find((r) => r.id === id) as Row;
  const prisma = {
    competition: {
      findMany: jest.fn(async ({ where }: { where: Record<string, unknown> }) =>
        rows.filter((r) => Object.entries(where).every(([k, v]) => matches(r[k as keyof Row], v))),
      ),
    },
    competitionFixture: { findMany: jest.fn().mockResolvedValue([]), updateMany: jest.fn() },
  };
  const move = (status: string) =>
    jest.fn(async (id: string) => {
      find(id).status = status;
      return { changed: true };
    });
  const lifecycle = { closeIfDue: move('closed') };
  const results = {
    score: move('scored'),
    judge: move('judged'),
    sendOpensNotifications: jest.fn(async (id: string) => {
      find(id).opensNotifiedAt = NOW;
      return 3;
    }),
    sendResultsNotifications: jest.fn(async (id: string) => {
      find(id).resultsNotifiedAt = NOW;
      return 2;
    }),
  };
  const sports = { refreshDateForKickoffWatch: jest.fn() };
  const redis = { set: jest.fn().mockResolvedValue('OK'), eval: jest.fn().mockResolvedValue(1) };
  const clock = { now: () => NOW };
  const service = new CompetitionSchedulerService(
    prisma as never,
    lifecycle as never,
    results as never,
    sports as never,
    redis as never,
    clock,
  );
  return { service, prisma, lifecycle, results, sports, redis };
}

beforeAll(() => {
  jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
});

describe('opens', () => {
  it('notifies a competition once, when opensAt has passed; never a draft or one not yet open', async () => {
    const t = setup([
      row('due', { opensAt: NOW, opensNotifiedAt: null }),
      row('future', { opensAt: hours(1), opensNotifiedAt: null }),
      row('draft', { status: 'draft', opensNotifiedAt: null }),
    ]);
    await expect(t.service.runOnce()).resolves.toMatchObject({ opensNotified: 3 });
    await expect(t.service.runOnce()).resolves.toMatchObject({ opensNotified: 0 });
    expect(t.results.sendOpensNotifications.mock.calls).toEqual([['due', NOW]]);
  });
});

describe('close', () => {
  it('closes at closesAt, once; a draft past its date is left alone', async () => {
    const t = setup([
      row('due', { closesAt: NOW, mechanism: 'custom' }),
      row('later', { closesAt: hours(1) }),
      row('draft', { status: 'draft', closesAt: hours(-1) }),
    ]);
    await expect(t.service.runOnce()).resolves.toMatchObject({ closed: 1 });
    await expect(t.service.runOnce()).resolves.toMatchObject({ closed: 0 });
    expect(t.lifecycle.closeIfDue.mock.calls).toEqual([['due', NOW]]);
  });
});

describe('score', () => {
  it('scores only a closed accuracy competition, once; a custom one never', async () => {
    const t = setup([
      row('closed', { status: 'closed' }),
      row('custom', { status: 'closed', mechanism: 'custom' }),
      row('open'),
    ]);
    await expect(t.service.runOnce()).resolves.toMatchObject({ scored: 1 });
    await expect(t.service.runOnce()).resolves.toMatchObject({ scored: 0 });
    expect(t.results.score.mock.calls).toEqual([['closed', NOW]]);
  });

  it('waits quietly while a match is unfinished, and asks for that date again', async () => {
    const t = setup([row('waiting', { status: 'closed' })]);
    t.results.score.mockRejectedValue(new ConflictException({ code: 'competition_results_not_ready' }));
    t.prisma.competitionFixture.findMany.mockImplementation(async ({ select }: { select: { id?: boolean } }) =>
      select.id ? [] : [{ match: { kickoffTime: hours(-3) } }, { match: { kickoffTime: hours(-2) } }],
    );
    const error = jest.spyOn(Logger.prototype, 'error');
    error.mockClear();
    await expect(t.service.runOnce()).resolves.toMatchObject({ scored: 0 });
    expect(t.sports.refreshDateForKickoffWatch.mock.calls).toEqual([['2027-03-10']]);
    expect(error).not.toHaveBeenCalled();
  });
});

describe('judge', () => {
  it('judges a community vote at votingClosesAt, once', async () => {
    const voting = { type: 'commentary', mechanism: 'community_vote', status: 'closed' };
    const t = setup([
      row('due', { ...voting, votingClosesAt: NOW }),
      row('still-voting', { ...voting, votingClosesAt: hours(1) }),
      row('custom', { type: 'commentary', mechanism: 'custom', status: 'closed' }),
    ]);
    await expect(t.service.runOnce()).resolves.toMatchObject({ judged: 1 });
    await expect(t.service.runOnce()).resolves.toMatchObject({ judged: 0 });
    expect(t.results.judge.mock.calls).toEqual([['due', NOW]]);
  });
});

describe('recovery and failures', () => {
  it('sends result notices a crash left unsent, once', async () => {
    const t = setup([row('published', { status: 'published' })]);
    await expect(t.service.runOnce()).resolves.toMatchObject({ resultsNotified: 2 });
    await expect(t.service.runOnce()).resolves.toMatchObject({ resultsNotified: 0 });
  });

  it('one competition failing does not stop the next', async () => {
    const t = setup([row('bad', { closesAt: NOW }), row('good', { closesAt: NOW })]);
    t.lifecycle.closeIfDue.mockRejectedValueOnce(new Error('boom'));
    await expect(t.service.runOnce()).resolves.toMatchObject({ closed: 1 });
  });
});

describe('the Redis lock', () => {
  it('takes it, runs, and releases only its own', async () => {
    const t = setup([row('due', { closesAt: NOW })]);
    await t.service.handleCron();
    const [key, token, , , mode] = t.redis.set.mock.calls[0];
    expect([key, mode]).toEqual([COMPETITION_SCHEDULER_LOCK_KEY, 'NX']);
    expect(t.redis.eval.mock.calls[0].slice(1)).toEqual([1, COMPETITION_SCHEDULER_LOCK_KEY, token]);
    expect(t.lifecycle.closeIfDue).toHaveBeenCalledTimes(1);
  });

  it('does nothing while another instance holds it', async () => {
    const t = setup([row('due', { closesAt: NOW })]);
    t.redis.set.mockResolvedValue(null);
    await t.service.handleCron();
    expect(t.lifecycle.closeIfDue).not.toHaveBeenCalled();
    expect(t.redis.eval).not.toHaveBeenCalled();
  });

  it('runs without it when Redis is down: the database is the guard', async () => {
    const t = setup([row('due', { closesAt: NOW })]);
    t.redis.set.mockRejectedValue(new Error('down'));
    await t.service.handleCron();
    expect(t.lifecycle.closeIfDue).toHaveBeenCalledTimes(1);
    expect(t.redis.eval).not.toHaveBeenCalled();
  });
});

// R120: the 15-minute refresh that keeps the pick lock's kickoff and status fresh.
describe('fixture freshness', () => {
  function withRefresh(refs: string[], outcome: (ref: string) => string = () => 'refreshed') {
    const findMany = jest.fn().mockResolvedValue(refs.map((matchExternalRef) => ({ matchExternalRef })));
    const refresh = jest.fn(async (ref: string, _purpose: string) => outcome(ref));
    const service = new CompetitionSchedulerService(
      { competitionFixture: { findMany } } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      { now: () => NOW },
      { refresh } as never,
    );
    return { service, findMany, refresh };
  }

  it('asks for Open and Closed Prediction competitions with a kickoff in the next 24 hours, nearest first', async () => {
    const t = withRefresh(['m1']);
    await t.service.refreshUpcomingFixtures();
    const { where, orderBy } = t.findMany.mock.calls[0][0];
    expect(where).toEqual({
      voidedAt: null,
      match: { is: { kickoffTime: { gt: NOW }, status: { not: 'finished' } } },
      competition: {
        is: {
          type: 'prediction',
          status: { in: ['open', 'closed'] },
          fixtures: {
            some: { voidedAt: null, match: { is: { status: { not: 'finished' }, kickoffTime: { gt: NOW, lte: hours(24) } } } },
          },
        },
      },
    });
    expect(orderBy[0]).toEqual({ match: { kickoffTime: 'asc' } });
  });

  it('refreshes each match once, and a failing provider does not stop the next', async () => {
    const t = withRefresh(['bad', 'bad', 'good'], (ref) => (ref === 'bad' ? 'failed' : 'refreshed'));
    await expect(t.service.refreshUpcomingFixtures()).resolves.toBe(1);
    expect(t.refresh.mock.calls).toEqual([
      ['bad', 'scheduled'],
      ['good', 'scheduled'],
    ]);
  });

  it('the cron swallows a database failure', async () => {
    const t = withRefresh([]);
    t.findMany.mockRejectedValue(new Error('down'));
    await expect(t.service.handleFixtureRefreshCron()).resolves.toBeUndefined();
  });
});
