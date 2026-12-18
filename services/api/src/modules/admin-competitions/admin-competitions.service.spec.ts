import { PrismaService } from '../../prisma/prisma.service';
import { AdminActionLogService } from '../admin-action-log/admin-action-log.service';
import { CompetitionLifecycleService } from '../competition/competition-lifecycle.service';
import { CompetitionResultsService } from '../competition/competition-results.service';
import { AdminCompetitionsService } from './admin-competitions.service';

// R115 (B-100): the admin service's validation and edit rules and its audit rows. Prisma is a mock;
// the real queries run in test/competition.e2e-spec.ts.

const at = (iso: string) => new Date(iso);
const OPENS = '2026-12-01T09:00:00Z';
const CLOSES = '2026-12-08T09:00:00Z';
const code = (c: string) => expect.objectContaining({ response: expect.objectContaining({ code: c }) });

function setup(row: Record<string, unknown> = {}) {
  const competition = {
    id: 'c1',
    type: 'prediction',
    mechanism: 'accuracy',
    customScoringText: null,
    status: 'draft',
    opensAt: at(OPENS),
    closesAt: at(CLOSES),
    votingClosesAt: null as Date | null,
    maxEntriesPerUser: 1,
    ...row,
  };
  const db = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    competition: {
      findUnique: jest.fn().mockResolvedValue({ ...competition, fixtures: [], _count: { fixtures: 0, entries: 0 } }),
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockResolvedValue({ id: 'c1' }),
      update: jest.fn().mockResolvedValue(competition),
    },
    competitionFixture: {
      findMany: jest.fn().mockResolvedValue([]),
      createMany: jest.fn(),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    matchData: { findMany: jest.fn().mockResolvedValue([]) },
  };
  const prisma = { ...db, $transaction: (work: (t: typeof db) => unknown) => work(db) };
  const lifecycle = { open: jest.fn(), close: jest.fn(), cancel: jest.fn(), extendClosingDate: jest.fn() };
  const results = { markReady: jest.fn(), publish: jest.fn(), setCustomScores: jest.fn() };
  const log = { record: jest.fn() };
  const service = new AdminCompetitionsService(
    prisma as unknown as PrismaService,
    lifecycle as unknown as CompetitionLifecycleService,
    log as unknown as AdminActionLogService,
    results as unknown as CompetitionResultsService,
  );
  return { service, db, lifecycle, results, log };
}

// A lifecycle / results stand-in: runs the audit hook it is given, with the transaction client, only when it changed something.
const changing =
  (tx: unknown, changed: boolean) =>
  async (_id: string, _now: unknown, audit?: (tx: unknown) => Promise<unknown>) => {
    if (changed && audit) await audit(tx);
    return { changed };
  };

const valid = { name: 'Weekend scores', type: 'prediction' as const, entryBrief: 'Predict them', opensAt: OPENS, closesAt: CLOSES };
const match = (externalRef: string, kickoff = '2026-12-05T15:00:00Z') => ({ externalRef, kickoffTime: at(kickoff) });

describe('AdminCompetitionsService.create', () => {
  it('applies the defaults and audits', async () => {
    const t = setup();
    await t.service.create('admin-1', valid);
    expect(t.db.competition.create.mock.calls[0][0].data).toMatchObject({
      mechanism: 'accuracy',
      votingClosesAt: null,
      maxEntriesPerUser: 1,
      leaderboardVisible: true,
      createdByAdminId: 'admin-1',
    });
    expect(t.log.record).toHaveBeenCalledWith('admin-1', 'competition.created', 'competition', 'c1', 'type=prediction mechanism=accuracy', t.db);
  });

  it('defaults a commentary competition to community voting that closes 3 days after entries', async () => {
    const t = setup();
    await t.service.create('admin-1', { ...valid, type: 'commentary' });
    expect(t.db.competition.create.mock.calls[0][0].data).toMatchObject({
      mechanism: 'community_vote',
      votingClosesAt: at('2026-12-11T09:00:00Z'),
    });
  });

  it('writes nothing for an invalid definition', async () => {
    const t = setup();
    await expect(t.service.create('admin-1', { ...valid, mechanism: 'custom' })).rejects.toEqual(
      code('competition_custom_text_required'),
    );
    expect(t.db.competition.create).not.toHaveBeenCalled();
    expect(t.log.record).not.toHaveBeenCalled();
  });
});

describe('AdminCompetitionsService.update', () => {
  it('rejects an empty body', async () => {
    await expect(setup().service.update('a', 'c1', {})).rejects.toEqual(code('competition_nothing_to_update'));
  });

  it('404s an unknown competition', async () => {
    const t = setup();
    t.db.competition.findUnique.mockResolvedValue(null);
    await expect(t.service.update('a', 'nope', { name: 'x' })).rejects.toEqual(code('competition_not_found'));
  });

  it('changes any field of a draft; a new type moves the default mechanism and voting date with it', async () => {
    const t = setup();
    await t.service.update('a', 'c1', { type: 'commentary', name: 'New name' });
    expect(t.db.competition.update.mock.calls[0][0].data).toMatchObject({
      name: 'New name',
      type: 'commentary',
      mechanism: 'community_vote',
      votingClosesAt: at('2026-12-11T09:00:00Z'),
    });
    expect(t.log.record).toHaveBeenCalledWith('a', 'competition.updated', 'competition', 'c1', 'fields=type,name', t.db);
  });

  it('moves a default voting date with closesAt, and leaves one the admin chose', async () => {
    const commentary = { type: 'commentary', mechanism: 'community_vote' };
    const onDefault = setup({ ...commentary, votingClosesAt: at('2026-12-11T09:00:00Z') });
    await onDefault.service.update('a', 'c1', { closesAt: '2026-12-09T09:00:00Z' });
    expect(onDefault.db.competition.update.mock.calls[0][0].data.votingClosesAt).toEqual(at('2026-12-12T09:00:00Z'));

    const chosen = setup({ ...commentary, votingClosesAt: at('2026-12-20T09:00:00Z') });
    await chosen.service.update('a', 'c1', { closesAt: '2026-12-09T09:00:00Z' });
    expect(chosen.db.competition.update.mock.calls[0][0].data.votingClosesAt).toEqual(at('2026-12-20T09:00:00Z'));
  });

  it('drops the custom text when the mechanism stops being custom', async () => {
    const t = setup({ mechanism: 'custom', customScoringText: 'By hand' });
    await t.service.update('a', 'c1', { mechanism: 'accuracy' });
    expect(t.db.competition.update.mock.calls[0][0].data.customScoringText).toBeNull();
  });

  it('refuses a change of type while fixtures are attached', async () => {
    const t = setup();
    t.db.competitionFixture.findMany.mockResolvedValue([{ match: match('m1') }]);
    await expect(t.service.update('a', 'c1', { type: 'commentary' })).rejects.toEqual(code('competition_has_fixtures'));
  });

  it('refuses an opening time after an attached kickoff', async () => {
    const t = setup();
    t.db.competitionFixture.findMany.mockResolvedValue([{ match: match('m1') }]);
    await expect(
      t.service.update('a', 'c1', { opensAt: '2026-12-05T15:00:00Z', closesAt: '2026-12-09T09:00:00Z' }),
    ).rejects.toEqual(code('competition_fixture_kickoff_too_early'));
  });

  it.each(['open', 'closed', 'scored', 'published', 'cancelled'])('refuses a non-date field once %s', async (status) => {
    const t = setup({ status });
    await expect(t.service.update('a', 'c1', { name: 'x' })).rejects.toEqual(code('competition_locked'));
    expect(t.db.competition.update).not.toHaveBeenCalled();
  });

  it('sends a later closing date to the lifecycle and audits only a real change', async () => {
    const t = setup({ status: 'open' });
    // The lifecycle runs the audit hook inside its own transaction, only when a date really moved.
    t.lifecycle.extendClosingDate.mockImplementationOnce(async (_id, _input, _now, audit) => {
      await audit(t.db, { closesAt: at('2026-12-10T09:00:00Z'), votingClosesAt: null });
      return { changed: true };
    });
    await t.service.update('a', 'c1', { closesAt: '2026-12-10T09:00:00Z' });
    expect(t.lifecycle.extendClosingDate).toHaveBeenCalledWith(
      'c1',
      { closesAt: at('2026-12-10T09:00:00Z'), votingClosesAt: undefined },
      undefined,
      expect.any(Function),
    );
    expect(t.log.record).toHaveBeenCalledWith(
      'a',
      'competition.closing_extended',
      'competition',
      'c1',
      'closesAt=2026-12-10T09:00:00.000Z votingClosesAt=none',
      t.db,
    );

    t.log.record.mockClear();
    t.lifecycle.extendClosingDate.mockResolvedValueOnce({ changed: false });
    await t.service.update('a', 'c1', { closesAt: CLOSES });
    expect(t.log.record).not.toHaveBeenCalled();
  });
});

describe('AdminCompetitionsService fixtures', () => {
  const attach = (t: ReturnType<typeof setup>, ids: string[]) => t.service.attachFixtures('a', 'c1', ids);

  it('attaches existing matches that kick off after opening, and audits', async () => {
    const t = setup();
    t.db.matchData.findMany.mockResolvedValue([match('m1'), match('m2')]);
    await attach(t, ['m1', 'm2']);
    expect(t.db.competitionFixture.createMany).toHaveBeenCalledWith({
      data: [
        { competitionId: 'c1', matchExternalRef: 'm1' },
        { competitionId: 'c1', matchExternalRef: 'm2' },
      ],
    });
    expect(t.log.record).toHaveBeenCalledWith('a', 'competition.fixtures_attached', 'competition', 'c1', 'matches=m1,m2', t.db);
  });

  it('rejects a repeat inside the request', async () => {
    await expect(attach(setup(), ['m1', 'm1'])).rejects.toEqual(code('competition_fixture_duplicate'));
  });

  it('rejects a match already attached', async () => {
    const t = setup();
    t.db.competitionFixture.findMany.mockResolvedValue([{ matchExternalRef: 'm1' }]);
    await expect(attach(t, ['m1'])).rejects.toEqual(code('competition_fixture_duplicate'));
  });

  it('rejects an eleventh fixture', async () => {
    const t = setup();
    t.db.competitionFixture.findMany.mockResolvedValue(Array.from({ length: 10 }, (_, i) => ({ matchExternalRef: `x${i}` })));
    await expect(attach(t, ['m1'])).rejects.toEqual(code('competition_too_many_fixtures'));
  });

  it('rejects a match that does not exist', async () => {
    const t = setup();
    t.db.matchData.findMany.mockResolvedValue([match('m1')]);
    await expect(attach(t, ['m1', 'ghost'])).rejects.toEqual(code('competition_fixture_not_found'));
  });

  it('rejects a kickoff at or before the opening time', async () => {
    const t = setup();
    t.db.matchData.findMany.mockResolvedValue([match('m1', OPENS)]);
    await expect(attach(t, ['m1'])).rejects.toEqual(code('competition_fixture_kickoff_too_early'));
    expect(t.db.competitionFixture.createMany).not.toHaveBeenCalled();
  });

  it('rejects fixtures on a commentary competition', async () => {
    const t = setup({ type: 'commentary' });
    await expect(attach(t, ['m1'])).rejects.toEqual(code('competition_fixtures_not_applicable'));
  });

  it('attaches and detaches only while draft', async () => {
    const t = setup({ status: 'open' });
    await expect(attach(t, ['m1'])).rejects.toEqual(code('competition_not_draft'));
    await expect(t.service.detachFixture('a', 'c1', 'm1')).rejects.toEqual(code('competition_not_draft'));
    expect(t.log.record).not.toHaveBeenCalled();
  });

  it('detaches and audits; 404s a match that is not attached', async () => {
    const t = setup();
    await t.service.detachFixture('a', 'c1', 'm1');
    expect(t.log.record).toHaveBeenCalledWith('a', 'competition.fixture_detached', 'competition', 'c1', 'match=m1', t.db);
    t.db.competitionFixture.deleteMany.mockResolvedValue({ count: 0 });
    await expect(t.service.detachFixture('a', 'c1', 'm1')).rejects.toEqual(code('competition_fixture_not_attached'));
  });
});

describe('AdminCompetitionsService transitions and list', () => {
  it.each([
    ['open', 'competition.opened'],
    ['close', 'competition.closed'],
    ['cancel', 'competition.cancelled'],
  ] as const)('%s audits a change and not a repeat', async (method, action) => {
    const t = setup();
    // The lifecycle runs the audit hook inside its own transaction, only when it changed something.
    t.lifecycle[method].mockImplementation(changing(t.db, true)).mockImplementationOnce(changing(t.db, true));
    await t.service[method]('a', 'c1');
    t.lifecycle[method].mockImplementation(changing(t.db, false));
    await t.service[method]('a', 'c1');
    expect(t.log.record).toHaveBeenCalledTimes(1);
    expect(t.log.record).toHaveBeenCalledWith('a', action, 'competition', 'c1', undefined, t.db);
  });

  it.each([
    ['markReady', 'competition.marked_ready'],
    ['publish', 'competition.published'],
  ] as const)('%s audits a change, in the same transaction, and not a repeat', async (method, action) => {
    const t = setup();
    t.results[method].mockImplementationOnce(changing(t.db, true)).mockImplementationOnce(changing(t.db, false));
    await t.service[method]('a', 'c1');
    await t.service[method]('a', 'c1');
    expect(t.log.record).toHaveBeenCalledTimes(1);
    expect(t.log.record).toHaveBeenCalledWith('a', action, 'competition', 'c1', undefined, t.db);
  });

  it('setScores audits a count only (no score, no entrant), only when a score changed, in the same transaction', async () => {
    const t = setup();
    t.results.setCustomScores.mockImplementationOnce(async (_id, _scores, audit) => {
      await audit(t.db, 2);
      return { changed: 2 };
    });
    await t.service.setScores('a', 'c1', [{ entryId: 'e1', score: 5 }, { entryId: 'e2', score: 6 }] as never);
    expect(t.log.record).toHaveBeenCalledWith('a', 'competition.scores_set', 'competition', 'c1', 'entries=2', t.db);
    t.log.record.mockClear();
    t.results.setCustomScores.mockResolvedValueOnce({ changed: 0 });
    await t.service.setScores('a', 'c1', []);
    expect(t.log.record).not.toHaveBeenCalled();
  });

  it('a failed audit write fails the transition (the lifecycle rolls the change back with it)', async () => {
    const t = setup();
    t.log.record.mockRejectedValueOnce(new Error('audit down'));
    t.lifecycle.open.mockImplementationOnce(changing(t.db, true));
    await expect(t.service.open('a', 'c1')).rejects.toThrow('audit down');
  });

  it('filters by status and type and pages by cursor', async () => {
    const t = setup();
    const row = (id: string) => ({ id, createdAt: at(OPENS), _count: { fixtures: 2, entries: 5 } });
    t.db.competition.findMany.mockResolvedValueOnce([row('b'), row('a')]);
    const first = await t.service.list({ status: 'draft', type: 'prediction', limit: 1 });
    expect(t.db.competition.findMany.mock.calls[0][0]).toMatchObject({ where: { status: 'draft', type: 'prediction' }, take: 2 });
    expect(first.items).toEqual([{ id: 'b', createdAt: at(OPENS), fixtureCount: 2, entryCount: 5 }]);
    expect(first.nextCursor).toEqual(expect.any(String));
    await t.service.list({ cursor: first.nextCursor! });
    expect(t.db.competition.findMany.mock.calls[1][0].where.OR).toEqual([
      { createdAt: { lt: at(OPENS) } },
      { createdAt: at(OPENS), id: { lt: 'b' } },
    ]);
  });
});
