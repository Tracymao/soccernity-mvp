// A Match Centre tab opened early must not hold up the reads during and after the match. Real refresh lock
// over an in-memory Redis whose keys expire with the faked clock; no provider is ever called.
import { SportsRefreshLock } from '../../sports-data/sports-refresh-lock';
import { SportsService } from './sports.service';

const KICKOFF = new Date('2026-09-16T15:00:00.000Z');

function expiringRedis() {
  const expiresAt = new Map<string, number>();
  return {
    async set(key: string, _value: string, _ex: 'EX', ttl: number, nx?: 'NX') {
      if (nx && (expiresAt.get(key) ?? 0) > Date.now()) return null;
      expiresAt.set(key, Date.now() + Number(ttl) * 1000);
      return 'OK' as const;
    },
  };
}

function build() {
  const row: Record<string, unknown> = {
    externalRef: '100',
    status: 'scheduled',
    statusDetail: 'Not started',
    kickoffTime: KICKOFF,
    updatedAt: new Date('2026-09-16T06:00:00.000Z'),
    statisticsUpdatedAt: null,
    boxScoreUpdatedAt: null,
    lineupsUpdatedAt: null,
    eventsUpdatedAt: null,
    h2hUpdatedAt: null,
    statistics: null,
    boxScore: null,
    lineups: null,
    events: null,
    teams: ['Home', 'Away'],
    competition: 'League',
    homeTeamId: '1',
    homeTeamName: 'Home',
    awayTeamId: '2',
    awayTeamName: 'Away',
    leagueId: null,
  };
  const prisma = {
    matchData: {
      findUnique: jest.fn(async () => ({ ...row })),
      update: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        Object.assign(row, data, { updatedAt: new Date() });
        return { ...row };
      }),
      upsert: jest.fn(async () => {
        row.updatedAt = new Date();
        return { ...row };
      }),
    },
    sportsLeague: { findMany: jest.fn(async () => []) },
  };
  const client = {
    getMatchById: jest.fn(async () => ({
      id: 100,
      date: KICKOFF.toISOString(),
      homeTeam: { id: 1, name: 'Home' },
      awayTeam: { id: 2, name: 'Away' },
      state: { description: 'Not started' },
    })),
    getMatchStatistics: jest.fn(async () => []),
    getMatchBoxScore: jest.fn(async () => []),
    getMatchLineups: jest.fn(async () => null),
    getMatchEvents: jest.fn(async () => []),
  };
  const values: Record<string, string> = {
    SPORTS_LIVE_CACHE_TTL_SECONDS: '60',
    SPORTS_SCHEDULED_CACHE_TTL_SECONDS: '21600',
    SPORTS_FINISHED_CACHE_TTL_SECONDS: '86400',
    SPORTS_BOX_SCORE_LIVE_CACHE_TTL_SECONDS: '300',
  };
  const service = new SportsService(
    prisma as never,
    client as never,
    new SportsRefreshLock(expiringRedis() as never),
    { get: (key: string) => values[key] } as never,
  );
  return { service, client, row };
}

const at = (time: string) => jest.setSystemTime(new Date(`2026-09-16T${time}.000Z`));

type Tab = [string, keyof ReturnType<typeof build>['client'], number, (s: SportsService) => Promise<unknown>];
const TABS: Tab[] = [
  ['statistics', 'getMatchStatistics', 60, (s) => s.getMatchStatistics('100')],
  ['box score', 'getMatchBoxScore', 300, (s) => s.getMatchBoxScore('100')],
  ['line-ups', 'getMatchLineups', 60, (s) => s.getMatchLineups('100')],
  ['events', 'getMatchEvents', 60, (s) => s.getMatchEvents('100')],
  ['momentum', 'getMatchEvents', 60, (s) => s.getMatchMomentum('100')],
];

describe('SportsService: Match Centre locks', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  describe.each(TABS)('%s', (_name, method, liveTtl, read) => {
    it.each(['live', 'scheduled'])('refreshes during the match (row %s) after being opened before kickoff', async (status) => {
      const { service, client, row } = build();
      const calls = () => client[method].mock.calls.length;

      at('14:30:00');
      await read(service);
      await read(service);
      expect(calls()).toBe(1); // before kickoff: once per 6 hours, as before

      row.status = status;
      at('15:20:00');
      await read(service);
      expect(calls()).toBe(2);

      jest.advanceTimersByTime((liveTtl - 1) * 1000);
      await read(service);
      expect(calls()).toBe(2);
      jest.advanceTimersByTime(2000);
      await read(service);
      expect(calls()).toBe(3);
    });

    it.each(['14:30:00', '16:00:00'])('reads once more after full time when last read at %s', async (early) => {
      const { service, client, row } = build();
      const calls = () => client[method].mock.calls.length;

      at(early);
      row.status = early < '15' ? 'scheduled' : 'live';
      await read(service);

      row.status = 'finished';
      at('17:05:00'); // under 3 hours after kickoff
      await read(service);
      expect(calls()).toBe(2);

      at('19:00:00');
      await read(service);
      expect(calls()).toBe(2); // the finished lock holds for its 24 hours
    });
  });

  it('asks for the match itself again after kickoff although it was viewed just before', async () => {
    const { service, client } = build();

    at('14:30:00');
    await service.getMatchById('100');
    expect(client.getMatchById).toHaveBeenCalledTimes(1);

    at('14:59:00');
    await service.getMatchById('100');
    expect(client.getMatchById).toHaveBeenCalledTimes(1);

    at('15:05:00');
    await service.getMatchById('100');
    expect(client.getMatchById).toHaveBeenCalledTimes(2);
  });
});
