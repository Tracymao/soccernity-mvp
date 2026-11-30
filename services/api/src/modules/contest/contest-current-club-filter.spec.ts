import { ContestService } from './contest.service';

// GET /contest/current?clubId= (Decision Log #660): the filter narrows the people lists only, and applies the
// leaderboard's own club visibility rules. The read model is stubbed; the user table is a small in-memory one
// that honours the same where clause the service sends.
describe('ContestService.getCurrentContest club filter', () => {
  const CLUB = 'club-a';
  const users = [
    { id: 'adult-a', accountStatus: 'active', isMinor: false, representedClubId: CLUB },
    { id: 'adult-b', accountStatus: 'active', isMinor: false, representedClubId: 'club-b' },
    // Covers restricted-pending accounts too: only a minor can be restricted.
    { id: 'minor-a', accountStatus: 'active', isMinor: true, representedClubId: CLUB },
    { id: 'gone-a', accountStatus: 'deactivated', isMinor: false, representedClubId: CLUB },
  ];
  const people = users.map((u) => ({ userId: u.id }));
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
    // The caller has joined CLUB only.
    clubPage: { findFirst: jest.fn(async ({ where }: any) => (where.id === CLUB ? { id: CLUB } : null)) },
    user: {
      findMany: jest.fn(async ({ where }: any) =>
        users.filter(
          (u) =>
            where.id.in.includes(u.id) &&
            u.accountStatus === where.accountStatus &&
            u.isMinor === where.isMinor &&
            u.representedClubId === where.representedClubId,
        ),
      ),
    },
  };
  const readModel = { build: jest.fn(async () => parts) };
  const service = new ContestService(prisma as any, {} as any, readModel as any);
  jest.spyOn(service as any, 'resolveCurrentCycle').mockResolvedValue({ rounds: [] });

  const run = (clubId?: string) => service.getCurrentContest('adult-a', new Date('2026-09-26T12:00:00Z'), clubId);
  const lists = (r: Awaited<ReturnType<typeof run>>) =>
    [r.weeklyWinners, r.finalists, r.finalRanking ?? [], r.monthlyStandings].map((l: { userId: string }[]) =>
      l.map((row) => row.userId),
    );

  it('returns everyone, and reads no club, without clubId', async () => {
    prisma.user.findMany.mockClear();
    for (const list of lists(await run())) expect(list).toHaveLength(4);
    expect(prisma.user.findMany).not.toHaveBeenCalled();
  });

  it('keeps only that club in all four lists, never a minor or a non-active account', async () => {
    for (const list of lists(await run(CLUB))) expect(list).toEqual(['adult-a']);
  });

  it.each(['club-unknown', 'club-b'])('gives empty lists, not an error, for %s (not joined)', async (clubId) => {
    expect(lists(await run(clubId))).toEqual([[], [], [], []]);
  });

  it('leaves status, phase, tasks, outcome and the caller fields alone', async () => {
    const rest = (r: Awaited<ReturnType<typeof run>>) => ({
      ...r,
      weeklyWinners: null,
      finalists: null,
      finalRanking: null,
      monthlyStandings: null,
    });
    expect(rest(await run('club-unknown'))).toEqual(rest(await run()));
  });
});
