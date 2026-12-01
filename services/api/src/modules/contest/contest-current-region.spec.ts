import { Continent } from '../../continents/continents';
import { ContestService } from './contest.service';

// GET /contest/current (Decision Log #662): each person row carries a continent, and ?region= narrows the people
// lists only. The read model is stubbed; the user table is a small in-memory one.
describe('ContestService.getCurrentContest continent and region', () => {
  const person = (id: string, profileCountry: string | null, derivedCountry: string | null, isMinor = false) => ({
    id,
    accountStatus: 'active',
    isMinor,
    profileCountry,
    derivedCountry,
    representedClubId: 'club-a',
  });
  const users = [
    person('profile-eu', 'FR', 'NG'),
    person('signup-eu', null, 'GB'),
    person('minor-profile-eu', 'DE', 'NG', true),
    person('minor-signup-only', null, 'GB', true),
    person('adult-af', 'NG', 'GB'),
    { ...person('gone-eu', 'FR', 'FR'), accountStatus: 'deactivated' },
  ];
  const people = users.map((u, i) => ({ userId: u.id, rank: i + 1, position: i + 1 }));
  const parts = {
    cycle: { id: 'cycle-1', status: 'active' },
    phase: 'crowned',
    calendarState: null,
    rounds: [{ id: 'round-4', weekNumber: 4, task: 'The final task' }],
    weeklyWinners: people,
    finalists: people,
    forfeitedWeeks: [],
    finalRanking: people,
    monthlyStandings: people,
    finalOutcome: 'pending',
    finalistUserIds: users.map((u) => u.id),
  };

  const prisma = {
    user: {
      findMany: jest.fn(async ({ where }: any) =>
        users.filter((u) => where.id.in.includes(u.id) && u.accountStatus === where.accountStatus),
      ),
    },
  };
  const readModel = { build: jest.fn(async () => parts) };
  const service = new ContestService(prisma as any, {} as any, readModel as any);
  jest.spyOn(service as any, 'resolveCurrentCycle').mockResolvedValue({ rounds: [] });

  const run = (region?: Continent) => service.getCurrentContest('adult-af', new Date('2026-09-26T12:00:00Z'), region);
  const lists = (r: Awaited<ReturnType<typeof run>>) => [r.weeklyWinners, r.finalists, r.finalRanking ?? [], r.monthlyStandings];

  it('labels every row with a continent or null, and returns no club or country code', async () => {
    for (const list of lists(await run())) {
      expect(list.map((r) => r.continent)).toEqual(['Europe', 'Europe', 'Europe', null, 'Africa', null]);
    }
    const body = JSON.stringify(await run());
    expect(body).not.toMatch(/club|Country|"(FR|GB|NG|DE)"/);
  });

  it('keeps only that region in all four lists, without renumbering ranks', async () => {
    for (const list of lists(await run('Europe'))) {
      expect(list.map((r) => (r as unknown as { userId: string }).userId)).toEqual(['profile-eu', 'signup-eu', 'minor-profile-eu']);
    }
    expect((await run('Africa')).finalRanking?.map((r) => r.rank)).toEqual([5]);
  });

  it('gives empty lists for a region with nobody', async () => {
    expect(lists(await run('Oceania'))).toEqual([[], [], [], []]);
  });

  it('leaves status, phase, tasks, outcome and the caller fields alone', async () => {
    const rest = (r: Awaited<ReturnType<typeof run>>) => ({
      ...r,
      weeklyWinners: null,
      finalists: null,
      finalRanking: null,
      monthlyStandings: null,
    });
    expect(rest(await run('Oceania'))).toEqual(rest(await run()));
  });
});
