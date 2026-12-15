import { ContestReadModel } from './contest-read-model.service';
import { ContestService } from './contest.service';

// GET /contest/cycles (CH-H53, Decision Log #862): the ended contests, newest first. The real read model runs over a
// mocked database; invented names only.

const user = (username: string) => ({ username, displayName: 'Hidden Real Name' });
const clock = { now: () => new Date('2026-12-09T12:00:00.000Z') };

const dates = {
  opensAt: new Date('2026-01-01T00:00:00.000Z'),
  closesAt: new Date('2026-01-07T00:00:00.000Z'),
  judgedAt: null,
  task: 'A task',
  viewWatchLimitSeconds: null,
};

function cycle(monthKey: string, over: Record<string, unknown> = {}) {
  return {
    id: `cycle-${monthKey}`,
    title: `Contest ${monthKey}`,
    description: null,
    monthKey,
    status: 'completed',
    startsAt: new Date('2026-01-01T00:00:00.000Z'),
    endsAt: new Date('2026-01-31T23:00:00.000Z'),
    finalOpenedAt: null,
    crownedAt: null,
    rounds: [
      { id: `r1-${monthKey}`, weekNumber: 1, status: 'judged', ...dates, forfeited: false, forfeitReason: null, winners: [] },
      { id: `r2-${monthKey}`, weekNumber: 2, status: 'judged', ...dates, forfeited: false, forfeitReason: null, winners: [] },
      { id: `r3-${monthKey}`, weekNumber: 3, status: 'judged', ...dates, forfeited: false, forfeitReason: null, winners: [] },
    ],
    standings: [],
    finalists: [],
    ...over,
  };
}

function setup(cycles: ReturnType<typeof cycle>[], declinedMinorIds: string[] = []) {
  const prisma = {
    contestCycle: { findMany: jest.fn(async () => cycles) },
    guardian: {
      findMany: jest.fn(async ({ where }: { where: { minorUserId: { in: string[] } } }) =>
        where.minorUserId.in.filter((id) => declinedMinorIds.includes(id)).map((minorUserId) => ({ minorUserId })),
      ),
    },
  };
  const readModel = new ContestReadModel(prisma as never);
  const service = new ContestService(prisma as never, {} as never, readModel, clock as never);
  return { service, prisma };
}

describe('ContestService.listPastCycles', () => {
  it('asks only for completed cycles that have a month, newest month first, one extra row to detect another page', async () => {
    const { service, prisma } = setup([]);
    await service.listPastCycles({});
    expect(prisma.contestCycle.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: 'completed', monthKey: { not: null } },
        orderBy: { monthKey: 'desc' },
        take: 13,
      }),
    );
  });

  it('pages by month: the cursor is the last month returned', async () => {
    const { service, prisma } = setup([cycle('2026-11'), cycle('2026-10'), cycle('2026-09')]);
    const page = await service.listPastCycles({ limit: 2 });
    expect(page.items.map((i) => i.monthKey)).toEqual(['2026-11', '2026-10']);
    expect(page.nextCursor).toBe('2026-10');
    await service.listPastCycles({ limit: 2, cursor: '2026-10' });
    expect(prisma.contestCycle.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ where: { status: 'completed', monthKey: { lt: '2026-10', not: null } } }),
    );
  });

  it('a month with winners lists the top 3 by public name and the weekly winner count; no counts, no real names', async () => {
    const withWinners = cycle('2026-11', {
      standings: [
        { position: 2, userId: 'u2', user: user('second_one') },
        { position: 1, userId: 'u1', user: user('first_one') },
        { position: 3, userId: 'u3', user: user('third_one') },
      ],
      rounds: [
        {
          id: 'r1',
          weekNumber: 1,
          status: 'judged',
          ...dates,
          forfeited: false,
          forfeitReason: null,
          winners: [
            { position: 1, userId: 'u1', entryId: 'e1', user: user('first_one'), entry: { postId: 'p1' } },
            { position: 2, userId: 'u9', entryId: 'e9', user: user('nine'), entry: { postId: 'p9' } },
          ],
        },
        { id: 'r2', weekNumber: 2, status: 'judged', ...dates, forfeited: true, forfeitReason: 'too_few_entries', winners: [] },
        { id: 'r3', weekNumber: 3, status: 'judged', ...dates, forfeited: false, forfeitReason: null, winners: [] },
      ],
    });
    const { service } = setup([withWinners]);
    const { items } = await service.listPastCycles({});
    expect(items).toEqual([
      {
        id: 'cycle-2026-11',
        monthKey: '2026-11',
        title: 'Contest 2026-11',
        outcome: 'winners',
        topThree: [
          { position: 1, userId: 'u1', publicName: 'first_one', picture: null },
          { position: 2, userId: 'u2', publicName: 'second_one', picture: null },
          { position: 3, userId: 'u3', publicName: 'third_one', picture: null },
        ],
        weeklyWinnersCount: 2,
      },
    ]);
    expect(JSON.stringify(items)).not.toContain('Hidden Real Name');
  });

  it('a month with no standings says no winner (or no final when the weeks did not all run)', async () => {
    // A weekly winner exists, so there were finalists; the month still ended with nobody ranked.
    const week1 = {
      id: 'r1', weekNumber: 1, status: 'judged', ...dates, forfeited: false, forfeitReason: null,
      winners: [{ position: 1, userId: 'u1', entryId: 'e1', user: user('first_one'), entry: { postId: 'p1' } }],
    };
    const base = cycle('2026-10');
    const noWinner = cycle('2026-10', { rounds: [week1, ...base.rounds.slice(1)] });
    const noFinal = cycle('2026-09', {
      rounds: [{ id: 'r1', weekNumber: 1, status: 'judged', ...dates, forfeited: true, forfeitReason: 'x', winners: [] }],
    });
    const { service } = setup([noWinner, noFinal]);
    const { items } = await service.listPastCycles({});
    expect(items.map((i) => [i.monthKey, i.outcome, i.topThree])).toEqual([
      ['2026-10', 'no_winner', []],
      ['2026-09', 'no_final', []],
    ]);
  });

  it('leaves out an account whose guardian consent was withdrawn, exactly as GET /contest/cycles/:id does', async () => {
    const c = cycle('2026-11', {
      standings: [
        { position: 1, userId: 'minor-1', user: user('withdrawn_minor') },
        { position: 2, userId: 'u2', user: user('second_one') },
      ],
    });
    const { service } = setup([c], ['minor-1']);
    const { items } = await service.listPastCycles({});
    expect(items[0].topThree).toEqual([{ position: 2, userId: 'u2', publicName: 'second_one', picture: null }]);
    expect(JSON.stringify(items)).not.toContain('withdrawn_minor');
  });
});
