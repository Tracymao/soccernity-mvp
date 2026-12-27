import { PrismaService } from '../../prisma/prisma.service';
import { CompetitionLifecycleService } from './competition-lifecycle.service';
import { COMPETITION_STATUSES, CompetitionStatus } from './competition.constants';

// R115 (B-100): every transition from every status, legal and illegal, and the extend-only edit.

const NOW = new Date('2026-12-10T12:00:00Z');
const at = (iso: string) => new Date(iso);

function setup(overrides: Record<string, unknown> = {}, fixtureCount = 3) {
  let row: Record<string, unknown> | null = {
    id: 'c1',
    type: 'prediction',
    mechanism: 'accuracy',
    status: 'draft',
    opensAt: at('2026-12-09T00:00:00Z'),
    closesAt: at('2026-12-20T00:00:00Z'),
    votingClosesAt: null,
    ...overrides,
  };
  const update = jest.fn(({ data }) => {
    row = { ...row, ...data };
    return Promise.resolve(row);
  });
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    competition: { findUnique: jest.fn(() => Promise.resolve(row)), update },
    competitionFixture: { count: jest.fn().mockResolvedValue(fixtureCount) },
    notification: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
  };
  const prisma = { $transaction: (work: (t: typeof tx) => unknown) => work(tx) };
  const service = new CompetitionLifecycleService(prisma as unknown as PrismaService, { now: () => NOW });
  return {
    service,
    update,
    tx,
    get: () => row as Record<string, unknown>,
    remove: () => {
      row = null;
    },
  };
}

const code = (c: string) => expect.objectContaining({ response: expect.objectContaining({ code: c }) });

type Method = 'open' | 'close' | 'markScored' | 'markJudged' | 'publish' | 'cancel';

const MATRIX: { method: Method; to: CompetitionStatus; from: CompetitionStatus[]; stamp: string; type: string }[] = [
  { method: 'open', to: 'open', from: ['draft'], stamp: 'openedAt', type: 'prediction' },
  { method: 'close', to: 'closed', from: ['open'], stamp: 'closedAt', type: 'prediction' },
  { method: 'markScored', to: 'scored', from: ['closed'], stamp: 'resultsReadyAt', type: 'prediction' },
  { method: 'markJudged', to: 'judged', from: ['closed'], stamp: 'resultsReadyAt', type: 'commentary' },
  { method: 'publish', to: 'published', from: ['scored', 'judged'], stamp: 'publishedAt', type: 'prediction' },
  { method: 'cancel', to: 'cancelled', from: ['draft', 'open', 'closed', 'scored', 'judged'], stamp: 'cancelledAt', type: 'prediction' },
];

describe('CompetitionLifecycleService transitions', () => {
  for (const { method, to, from, stamp, type } of MATRIX) {
    describe(method, () => {
      it.each(from)('legal from %s: moves to the target and stamps the time', async (status) => {
        const t = setup({ status, type });
        const result = await t.service[method]('c1');
        expect(result.changed).toBe(true);
        expect(t.get().status).toBe(to);
        expect(t.get()[stamp]).toEqual(NOW);
        expect(t.tx.$queryRaw).toHaveBeenCalled(); // the row lock
      });

      it('repeating it when already there changes nothing', async () => {
        const t = setup({ status: to, type });
        await expect(t.service[method]('c1')).resolves.toMatchObject({ changed: false });
        expect(t.update).not.toHaveBeenCalled();
      });

      const illegal = COMPETITION_STATUSES.filter((s) => s !== to && !from.includes(s));
      it.each(illegal)('illegal from %s', async (status) => {
        const t = setup({ status, type });
        await expect(t.service[method]('c1')).rejects.toEqual(code('competition_illegal_transition'));
        expect(t.update).not.toHaveBeenCalled();
      });

      it('404s for an unknown competition', async () => {
        const t = setup();
        t.remove();
        await expect(t.service[method]('nope')).rejects.toEqual(code('competition_not_found'));
      });
    });
  }

  it.each([
    ['markScored', 'commentary'],
    ['markJudged', 'prediction'],
  ] as const)('%s refuses a %s competition', async (method, type) => {
    const t = setup({ status: 'closed', type });
    await expect(t.service[method]('c1')).rejects.toEqual(code('competition_illegal_transition'));
  });

  it.each([0, 11])('a prediction competition with %i live fixtures cannot open', async (count) => {
    const t = setup({}, count);
    await expect(t.service.open('c1')).rejects.toEqual(code('competition_fixtures_required'));
    expect(t.tx.competitionFixture.count).toHaveBeenCalledWith({ where: { competitionId: 'c1', voidedAt: null } });
  });

  it('a commentary competition opens without fixtures', async () => {
    const t = setup({ type: 'commentary', mechanism: 'community_vote' }, 0);
    await expect(t.service.open('c1')).resolves.toMatchObject({ changed: true });
  });

  it('cannot open once closesAt has passed', async () => {
    const t = setup({ closesAt: NOW });
    await expect(t.service.open('c1')).rejects.toEqual(code('competition_closes_at_passed'));
  });

  it('cannot be judged while community voting is still open', async () => {
    const t = setup({ status: 'closed', type: 'commentary', mechanism: 'community_vote', votingClosesAt: at('2026-12-11T00:00:00Z') });
    await expect(t.service.markJudged('c1')).rejects.toEqual(code('competition_voting_still_open'));
    await expect(t.service.markJudged('c1', at('2026-12-11T00:00:00Z'))).resolves.toMatchObject({ changed: true });
  });
});

describe('CompetitionLifecycleService.extendClosingDate', () => {
  const commentary = (status: string) => ({
    status,
    type: 'commentary',
    mechanism: 'community_vote',
    closesAt: at('2026-12-20T00:00:00Z'),
    votingClosesAt: at('2026-12-23T00:00:00Z'),
  });

  it.each(['draft', 'scored', 'judged', 'published', 'cancelled'])('refuses a %s competition', async (status) => {
    const t = setup({ status });
    await expect(t.service.extendClosingDate('c1', { closesAt: at('2026-12-25T00:00:00Z') })).rejects.toEqual(
      code('competition_not_extendable'),
    );
  });

  it('moves closesAt later while open', async () => {
    const t = setup({ status: 'open' });
    await t.service.extendClosingDate('c1', { closesAt: at('2026-12-25T00:00:00Z') });
    expect(t.get().closesAt).toEqual(at('2026-12-25T00:00:00Z'));
  });

  it('treats the stored value as no change', async () => {
    const t = setup({ status: 'open' });
    await expect(t.service.extendClosingDate('c1', { closesAt: at('2026-12-20T00:00:00Z') })).resolves.toMatchObject({
      changed: false,
    });
    expect(t.update).not.toHaveBeenCalled();
  });

  it('refuses an earlier closesAt', async () => {
    const t = setup({ status: 'open' });
    await expect(t.service.extendClosingDate('c1', { closesAt: at('2026-12-19T00:00:00Z') })).rejects.toEqual(
      code('competition_not_an_extension'),
    );
  });

  it('refuses a later closesAt that is still in the past', async () => {
    const t = setup({ status: 'open', closesAt: at('2026-12-01T00:00:00Z') });
    await expect(t.service.extendClosingDate('c1', { closesAt: at('2026-12-02T00:00:00Z') })).rejects.toEqual(
      code('competition_not_an_extension'),
    );
  });

  it('refuses closesAt once entries have closed', async () => {
    const t = setup(commentary('closed'));
    await expect(t.service.extendClosingDate('c1', { closesAt: at('2026-12-21T00:00:00Z') })).rejects.toEqual(
      code('competition_not_extendable'),
    );
  });

  it.each(['open', 'closed'])('moves votingClosesAt later while %s', async (status) => {
    const t = setup(commentary(status));
    await t.service.extendClosingDate('c1', { votingClosesAt: at('2026-12-30T00:00:00Z') });
    expect(t.get().votingClosesAt).toEqual(at('2026-12-30T00:00:00Z'));
  });

  it('refuses an earlier votingClosesAt', async () => {
    const t = setup(commentary('open'));
    await expect(t.service.extendClosingDate('c1', { votingClosesAt: at('2026-12-22T00:00:00Z') })).rejects.toEqual(
      code('competition_not_an_extension'),
    );
  });

  it('refuses to reopen voting that has ended', async () => {
    const t = setup(commentary('closed'));
    await expect(
      t.service.extendClosingDate('c1', { votingClosesAt: at('2026-12-30T00:00:00Z') }, at('2026-12-23T00:00:00Z')),
    ).rejects.toEqual(code('competition_voting_already_closed'));
  });

  it('refuses votingClosesAt where there is no voting', async () => {
    const t = setup({ status: 'open' });
    await expect(t.service.extendClosingDate('c1', { votingClosesAt: at('2026-12-30T00:00:00Z') })).rejects.toEqual(
      code('competition_voting_not_applicable'),
    );
  });

  it('keeps votingClosesAt after closesAt', async () => {
    const t = setup(commentary('open'));
    await expect(t.service.extendClosingDate('c1', { closesAt: at('2026-12-23T00:00:00Z') })).rejects.toEqual(
      code('competition_voting_closes_too_early'),
    );
    await t.service.extendClosingDate('c1', {
      closesAt: at('2026-12-23T00:00:00Z'),
      votingClosesAt: at('2026-12-26T00:00:00Z'),
    });
    expect(t.get().closesAt).toEqual(at('2026-12-23T00:00:00Z'));
  });
});

// R120: a cancelled competition is a 404 for players, so its "is open" notices are marked read.
describe('cancel and the "is open" notice', () => {
  it('marks only that competition’s unread opens notices read', async () => {
    const t = setup({ status: 'open' });
    await t.service.cancel('c1');
    expect(t.tx.notification.updateMany).toHaveBeenCalledWith({
      where: { type: 'competition_opens', payloadRefId: 'c1', read: false },
      data: { read: true },
    });
  });

  it('touches nothing when it was already cancelled', async () => {
    const t = setup({ status: 'cancelled' });
    await t.service.cancel('c1');
    expect(t.tx.notification.updateMany).not.toHaveBeenCalled();
  });
});

// The audit step of a transition runs inside the transition's own transaction, only when something changed.
describe('the audit step of a transition', () => {
  it('runs once with the transaction client and the updated row when the status moves, after the update', async () => {
    const t = setup({ status: 'draft' });
    const audit = jest.fn().mockResolvedValue(undefined);
    await t.service.open('c1', undefined, audit);
    expect(audit).toHaveBeenCalledTimes(1);
    expect(audit).toHaveBeenCalledWith(t.tx, expect.objectContaining({ id: 'c1', status: 'open' }));
    expect(t.update.mock.invocationCallOrder[0]).toBeLessThan(audit.mock.invocationCallOrder[0]);
  });

  it('does not run for a repeat that changes nothing', async () => {
    const t = setup({ status: 'open' });
    const audit = jest.fn();
    await t.service.open('c1', undefined, audit);
    expect(audit).not.toHaveBeenCalled();
  });

  it('does not run for a refused transition, and a failing step fails the transition', async () => {
    const refused = setup({ status: 'published' });
    const audit = jest.fn();
    await expect(refused.service.open('c1', undefined, audit)).rejects.toBeDefined();
    expect(audit).not.toHaveBeenCalled();
    const t = setup({ status: 'draft' });
    await expect(t.service.open('c1', undefined, jest.fn().mockRejectedValue(new Error('audit down')))).rejects.toThrow('audit down');
  });

  it('extendClosingDate runs it only when a date moved', async () => {
    const t = setup({ status: 'open' });
    const audit = jest.fn().mockResolvedValue(undefined);
    await t.service.extendClosingDate('c1', { closesAt: at('2026-12-23T00:00:00Z') }, undefined, audit);
    expect(audit).toHaveBeenCalledTimes(1);
    expect(audit).toHaveBeenCalledWith(t.tx, expect.objectContaining({ closesAt: at('2026-12-23T00:00:00Z') }));
    audit.mockClear();
    await t.service.extendClosingDate('c1', { closesAt: at('2026-12-23T00:00:00Z') }, undefined, audit);
    expect(audit).not.toHaveBeenCalled();
  });
});
