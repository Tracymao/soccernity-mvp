import { ContestService } from './contest.service';

// Decision Log #934 (founder decisions 2026-12-15): contest winners (weekly winners and the monthly standings) carry
// the person's approved picture as { url } when the viewer may see it on their profile page, else null. The entry
// lists themselves (GET /contest/rounds/:id/entries) are untouched (Decision Log 2026-12-09 entry display rules).
// The read model is stubbed; the user table is a small in-memory one.
describe('ContestService winners: the picture (Decision Log #934)', () => {
  const NOW = new Date('2026-09-26T12:00:00Z');
  const pic = (id: string, over: Record<string, unknown> = {}) => ({
    id,
    accountStatus: 'active',
    isMinor: false,
    isProfilePublic: true,
    guardian: null,
    avatarUrl: `https://media.example/profile-media/${id}/a.jpg`,
    avatarKey: `profile-media/${id}/a.jpg`,
    avatarStatus: 'approved',
    followedBy: [],
    blockedBy: [],
    blocksMade: [],
    ...over,
  });
  const table = [
    pic('pub'),
    pic('priv', { isProfilePublic: false }),
    pic('pending', { avatarStatus: 'pending', avatarKey: 'private-profile/pending/a.jpg' }),
  ];
  const rows = (ids: string[]) => ids.map((userId, i) => ({ userId, position: i + 1, publicName: userId, weekNumber: 1, entryId: `e-${userId}`, postId: `p-${userId}` }));
  const people = ['pub', 'priv', 'pending'];

  function setup() {
    const parts = {
      cycle: { id: 'cycle-1', status: 'completed', monthKey: '2026-08', title: 'T' },
      phase: 'crowned',
      calendarState: null,
      rounds: [],
      weeklyWinners: rows(people),
      finalists: [],
      forfeitedWeeks: [],
      notRunWeeks: [],
      finalRanking: null,
      monthlyStandings: rows(people),
      finalOutcome: 'winners',
      finalistUserIds: [],
    };
    const prisma = {
      user: {
        findMany: jest.fn(async ({ where }: { where: { id: { in: string[] }; accountStatus?: string } }) =>
          // continentsOf asks for active accounts and a continent; the picture read asks for the picture rows
          where.accountStatus ? people.map((id) => ({ id, isMinor: false, profileCountry: 'FR', derivedCountry: 'FR' })) : table.filter((u) => where.id.in.includes(u.id)),
        ),
      },
      contestCycle: { findUnique: jest.fn(async () => ({ id: 'cycle-1', rounds: [] })), findMany: jest.fn(async () => [{ id: 'cycle-1', monthKey: '2026-08', title: 'T', rounds: [], standings: [], finalists: [] }]) },
    };
    const readModel = { build: jest.fn(async () => parts) };
    const service = new ContestService(prisma as never, {} as never, readModel as never, { now: () => NOW } as never);
    jest.spyOn(service as never, 'resolveCurrentCycle' as never).mockResolvedValue({ rounds: [] } as never);
    return { service, prisma };
  }
  const urls = (list: Array<{ picture: { url: string } | null }>) => list.map((r) => r.picture?.url ?? null);
  const PUB = 'https://media.example/profile-media/pub/a.jpg';
  const PRIV = 'https://media.example/profile-media/priv/a.jpg'; // a private profile keeps its approved picture (Decision Log #935)

  it('GET /contest/current: winners and monthly standings carry the picture the caller may see, from one batched read', async () => {
    const { service, prisma } = setup();
    const res = await service.getCurrentContest('viewer-1', NOW);
    expect(urls(res.weeklyWinners)).toEqual([PUB, PRIV, null]);
    expect(urls(res.monthlyStandings)).toEqual([PUB, PRIV, null]);
    const pictureReads = prisma.user.findMany.mock.calls.filter(([a]) => !(a as { where: { accountStatus?: string } }).where.accountStatus);
    expect(pictureReads).toHaveLength(1);
    expect(Object.keys(res.weeklyWinners[0].picture ?? {})).toEqual(['url']);
  });

  it('GET /contest/cycles/:id: the same, for the viewer; a signed-out read carries none', async () => {
    const { service } = setup();
    const res = await service.getCycleById('cycle-1', NOW, 'viewer-1');
    expect(urls(res.weeklyWinners)).toEqual([PUB, PRIV, null]);
    expect(urls(res.monthlyStandings)).toEqual([PUB, PRIV, null]);
    const anon = await service.getCycleById('cycle-1', NOW);
    expect(urls(anon.weeklyWinners)).toEqual([null, null, null]);
  });

  it('GET /contest/cycles: the top three of each month carry it too', async () => {
    const { service } = setup();
    const { items } = await service.listPastCycles({}, NOW, 'viewer-1');
    expect(urls(items[0].topThree)).toEqual([PUB, PRIV, null]);
  });
});
