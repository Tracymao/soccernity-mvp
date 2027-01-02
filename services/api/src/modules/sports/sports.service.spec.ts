import { ConfigService } from '@nestjs/config';
import { NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { SportsDataClient, SportsDataNotFoundError } from '../../sports-data/sports-data-client';
import { SportsDataBudgetExhaustedError, SportsDataUpstreamError } from '../../sports-data/sports-data.errors';
import { SportsRefreshLock } from '../../sports-data/sports-refresh-lock';
import { SportsService } from './sports.service';

function buildPrismaMock() {
  return {
    matchData: { findUnique: jest.fn(), findMany: jest.fn(), upsert: jest.fn(), update: jest.fn() },
    standing: { findUnique: jest.fn(), findFirst: jest.fn(), upsert: jest.fn() },
  } as unknown as PrismaService;
}

function buildClientMock() {
  return {
    getMatches: jest.fn().mockResolvedValue({ items: [], totalCount: 0 }),
    getMatchById: jest.fn(),
    getMatchStatistics: jest.fn(),
    getMatchLineups: jest.fn(),
    getMatchEvents: jest.fn().mockResolvedValue([]),
    getHeadToHead: jest.fn(),
    getLastFiveGames: jest.fn(),
    getStandings: jest.fn(),
    getHighlights: jest.fn(),
  } as unknown as SportsDataClient;
}

// Real (non-Redis) lock fake — acquires by default, can be forced to reject the next N attempts.
function buildLockMock(acquires = true) {
  const tryAcquire = jest.fn().mockResolvedValue(acquires);
  return { tryAcquire, tryAcquireOverSlower: tryAcquire } as unknown as SportsRefreshLock;
}

function buildConfig(overrides: Record<string, unknown> = {}): ConfigService {
  return { get: (key: string) => overrides[key] } as unknown as ConfigService;
}

function matchRow(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'row-1',
    externalRef: 'match-1',
    competition: 'Premier League',
    teams: ['Liverpool', 'Chelsea'],
    score: '3 - 1',
    status: 'live',
    statusDetail: 'Second half',
    kickoffTime: new Date('2026-09-16T15:00:00.000Z'),
    leagueId: '133',
    leagueName: 'Premier League',
    season: '2026',
    round: 'Matchday 5',
    venue: 'Anfield',
    homeTeamId: 'home-1',
    homeTeamName: 'Liverpool',
    homeTeamLogo: null,
    awayTeamId: 'away-1',
    awayTeamName: 'Chelsea',
    awayTeamLogo: null,
    homeScore: 3,
    awayScore: 1,
    statistics: null,
    statisticsUpdatedAt: null,
    lineups: null,
    lineupsUpdatedAt: null,
    events: null,
    eventsUpdatedAt: null,
    h2h: null,
    h2hUpdatedAt: null,
    highlights: null,
    highlightsUpdatedAt: null,
    createdAt: new Date('2026-09-16T14:00:00.000Z'),
    updatedAt: new Date(), // "now" — fresh by default
    ...overrides,
  };
}

describe('SportsService', () => {
  describe('listFixtures', () => {
    it('refreshes matches for the given date then reads the matching DB rows', async () => {
      const prisma = buildPrismaMock();
      const client = buildClientMock();
      const lock = buildLockMock(true);
      (client.getMatches as jest.Mock).mockResolvedValue({
        items: [{ id: 1, date: '2026-09-16T15:00:00.000Z', homeTeam: { id: 1, name: 'Liverpool' }, awayTeam: { id: 2, name: 'Chelsea' }, state: { description: 'Not started' } }],
        totalCount: 1,
      });
      (prisma.matchData.upsert as jest.Mock).mockResolvedValue(matchRow());
      (prisma.matchData.findMany as jest.Mock).mockResolvedValue([matchRow()]);

      const service = new SportsService(prisma, client, lock, buildConfig());
      const page = await service.listFixtures({ date: '2026-09-16' } as never);

      expect(client.getMatches).toHaveBeenCalledWith(expect.objectContaining({ date: '2026-09-16' }));
      expect(prisma.matchData.upsert).toHaveBeenCalled();
      expect(page.items).toHaveLength(1);
      expect(page.items[0].id).toBe('match-1');
    });

    it('skips the upstream refresh entirely when the refresh lock is not acquired (another request already refreshed)', async () => {
      const prisma = buildPrismaMock();
      const client = buildClientMock();
      const lock = buildLockMock(false);
      (prisma.matchData.findMany as jest.Mock).mockResolvedValue([]);

      const service = new SportsService(prisma, client, lock, buildConfig());
      await service.listFixtures({ date: '2026-09-16' } as never);

      expect(client.getMatches).not.toHaveBeenCalled();
    });

    it('caps the number of /matches pages fetched at SPORTS_DATA_MAX_REFRESH_PAGES', async () => {
      const prisma = buildPrismaMock();
      const client = buildClientMock();
      const lock = buildLockMock(true);
      (client.getMatches as jest.Mock).mockResolvedValue({
        items: [{ id: 1, date: '2026-09-16T15:00:00.000Z', homeTeam: { id: 1, name: 'A' }, awayTeam: { id: 2, name: 'B' }, state: { description: 'Not started' } }],
        totalCount: 500, // far more than one page could ever cover
      });
      (prisma.matchData.upsert as jest.Mock).mockResolvedValue(matchRow());
      (prisma.matchData.findMany as jest.Mock).mockResolvedValue([]);

      const service = new SportsService(prisma, client, lock, buildConfig({ SPORTS_DATA_MAX_REFRESH_PAGES: 2 }));
      await service.listFixtures({ date: '2026-09-16' } as never);

      expect(client.getMatches).toHaveBeenCalledTimes(2);
    });
  });

  describe('listLiveScores', () => {
    it('reads only status=live rows and triggers the SAME today-date refresh listFixtures would', async () => {
      const prisma = buildPrismaMock();
      const client = buildClientMock();
      const lock = buildLockMock(true);
      (prisma.matchData.findMany as jest.Mock).mockResolvedValue([matchRow({ status: 'live' })]);

      const service = new SportsService(prisma, client, lock, buildConfig());
      const page = await service.listLiveScores({} as never);

      expect(client.getMatches).toHaveBeenCalled();
      const whereArg = (prisma.matchData.findMany as jest.Mock).mock.calls.at(-1)[0];
      expect(JSON.stringify(whereArg)).toContain('"status":"live"');
      expect(page.items).toHaveLength(1);
    });

    describe('the 4-hour window and older rows still marked live', () => {
      const NOW = new Date('2026-09-16T20:00:00.000Z');
      beforeEach(() => jest.useFakeTimers().setSystemTime(NOW));
      afterEach(() => {
        jest.useRealTimers();
        jest.restoreAllMocks();
      });

      // The lock keeps every key it has handed out, and the cached values it is given.
      function memoryLock() {
        const held = new Set<string>();
        const store = new Map<string, string>();
        const tryAcquire = jest.fn(async (key: string) => (held.has(key) ? false : (held.add(key), true)));
        const lock = {
          tryAcquire,
          tryAcquireOverSlower: tryAcquire,
          readCached: jest.fn(async (key: string) => store.get(key) ?? null),
          writeCached: jest.fn(async (key: string, value: string) => void store.set(key, value)),
        } as unknown as SportsRefreshLock;
        return { lock, held };
      }

      // First findMany of a request is the older rows, the second the live page.
      function prismaWithStale(stale: Array<{ externalRef: string; kickoffTime: Date }>) {
        const prisma = buildPrismaMock();
        (prisma.matchData.findMany as jest.Mock).mockImplementation(async (args: { select?: unknown }) =>
          args.select ? stale : [],
        );
        (prisma.matchData.upsert as jest.Mock).mockResolvedValue(matchRow());
        return prisma;
      }

      const old = (externalRef: string, iso: string) => ({ externalRef, kickoffTime: new Date(iso) });
      const rawFinished = {
        id: '11',
        date: '2026-09-14T15:00:00.000Z',
        homeTeam: { id: 1, name: 'A' },
        awayTeam: { id: 2, name: 'B' },
        state: { description: 'Finished', score: { current: '2 - 0' } },
      };
      const datesAsked = (client: SportsDataClient) =>
        (client.getMatches as jest.Mock).mock.calls.map((c) => c[0].date).filter((d) => d !== '2026-09-16');

      it('lists only live rows that kicked off within the last 4 hours', async () => {
        const prisma = prismaWithStale([]);
        const service = new SportsService(prisma, buildClientMock(), memoryLock().lock, buildConfig());

        await service.listLiveScores({} as never);

        const where = (prisma.matchData.findMany as jest.Mock).mock.calls.at(-1)[0].where;
        expect(where.AND).toEqual(
          expect.arrayContaining([
            { kickoffTime: { gte: new Date('2026-09-16T16:00:00.000Z') } },
            { kickoffTime: { lt: new Date(NOW.getTime() + 1) } },
            { status: 'live' },
          ]),
        );
      });

      it('does not take the correction lock or call the provider for one when there is no older row', async () => {
        const client = buildClientMock();
        const { lock, held } = memoryLock();
        const service = new SportsService(prismaWithStale([]), client, lock, buildConfig());

        await service.listLiveScores({} as never);

        expect(held.has('sports:refresh:stale-live')).toBe(false);
        expect(client.getMatchById).not.toHaveBeenCalled();
        expect(datesAsked(client)).toEqual([]);
      });

      it('reads a single older row by id, and only once per scheduled TTL', async () => {
        const client = buildClientMock();
        (client.getMatchById as jest.Mock).mockResolvedValue(rawFinished);
        const prisma = prismaWithStale([old('11', '2026-09-14T15:00:00.000Z')]);
        const { lock } = memoryLock();
        const service = new SportsService(prisma, client, lock, buildConfig());

        await service.listLiveScores({} as never);
        await service.listLiveScores({} as never);

        expect(client.getMatchById).toHaveBeenCalledTimes(1);
        expect(client.getMatchById).toHaveBeenCalledWith('11');
        expect(datesAsked(client)).toEqual([]);
        expect(lock.tryAcquire).toHaveBeenCalledWith('sports:refresh:stale-live', 6 * 60 * 60);
        const upsert = (prisma.matchData.upsert as jest.Mock).mock.calls[0][0];
        expect(upsert.update).toMatchObject({ status: 'finished', score: '2 - 0' });
      });

      it('reads one date per turn: a whole past date once, then by id, and the other dates get their turn', async () => {
        const client = buildClientMock();
        (client.getMatchById as jest.Mock).mockResolvedValue(rawFinished);
        const prisma = prismaWithStale([
          old('21', '2026-09-15T15:00:00.000Z'),
          old('22', '2026-09-15T12:00:00.000Z'),
          old('11', '2026-09-14T15:00:00.000Z'),
        ]);
        const { lock, held } = memoryLock();
        const service = new SportsService(prisma, client, lock, buildConfig());
        const nextTurn = async () => {
          held.clear(); // the scheduled TTL has passed
          await service.listLiveScores({} as never);
        };

        await nextTurn();
        expect(datesAsked(client)).toEqual(['2026-09-15']);
        expect(client.getMatchById).not.toHaveBeenCalled();

        await nextTurn();
        expect(datesAsked(client)).toEqual(['2026-09-15']);
        expect(client.getMatchById).toHaveBeenLastCalledWith('11');

        await nextTurn(); // 2026-09-15 again: its whole-day read is done, so one match by id
        expect(datesAsked(client)).toEqual(['2026-09-15']);
        expect(client.getMatchById).toHaveBeenCalledTimes(2);
        expect(['21', '22']).toContain((client.getMatchById as jest.Mock).mock.calls[1][0]);
      });

      it("reads today's older rows by id, as the today refresh already reads the day", async () => {
        const client = buildClientMock();
        (client.getMatchById as jest.Mock).mockResolvedValue(rawFinished);
        const prisma = prismaWithStale([old('31', '2026-09-16T10:00:00.000Z'), old('32', '2026-09-16T11:00:00.000Z')]);
        const service = new SportsService(prisma, client, memoryLock().lock, buildConfig());

        await service.listLiveScores({} as never);

        expect(client.getMatchById).toHaveBeenCalledTimes(1);
        expect(client.getMatches).toHaveBeenCalledTimes(1);
      });

      it.each([
        ['a spent budget', () => new SportsDataBudgetExhaustedError()],
        ['a provider failure', () => new SportsDataUpstreamError('rate limited')],
        ['a match the provider no longer has', () => new SportsDataNotFoundError()],
      ])('still answers the live list on %s, and writes nothing for the row', async (_label, error) => {
        const client = buildClientMock();
        (client.getMatchById as jest.Mock).mockRejectedValue(error());
        const prisma = prismaWithStale([old('11', '2026-09-14T15:00:00.000Z')]);
        const service = new SportsService(prisma, client, memoryLock().lock, buildConfig());

        await expect(service.listLiveScores({} as never)).resolves.toEqual({ items: [], nextCursor: null });
        expect(prisma.matchData.upsert).not.toHaveBeenCalled();
      });
    });
  });

  describe('getMatchById', () => {
    it('serves the cached row without calling the client when it is still fresh', async () => {
      const prisma = buildPrismaMock();
      const client = buildClientMock();
      const lock = buildLockMock(true);
      (prisma.matchData.findUnique as jest.Mock).mockResolvedValue(matchRow({ updatedAt: new Date() }));

      const service = new SportsService(prisma, client, lock, buildConfig());
      const result = await service.getMatchById('match-1');

      expect(client.getMatchById).not.toHaveBeenCalled();
      expect(result.id).toBe('match-1');
    });

    it('refreshes a stale row from the client and upserts the result', async () => {
      const prisma = buildPrismaMock();
      const client = buildClientMock();
      const lock = buildLockMock(true);
      const staleRow = matchRow({ status: 'live', updatedAt: new Date(Date.now() - 10 * 60 * 1000) });
      (prisma.matchData.findUnique as jest.Mock).mockResolvedValue(staleRow);
      (client.getMatchById as jest.Mock).mockResolvedValue({
        id: 'match-1',
        date: '2026-09-16T15:00:00.000Z',
        homeTeam: { id: 'home-1', name: 'Liverpool' },
        awayTeam: { id: 'away-1', name: 'Chelsea' },
        state: { description: 'Second half', score: { current: '3 - 1' } },
      });
      (prisma.matchData.upsert as jest.Mock).mockResolvedValue(matchRow());

      const service = new SportsService(prisma, client, lock, buildConfig());
      await service.getMatchById('match-1');

      expect(client.getMatchById).toHaveBeenCalledWith('match-1');
      expect(prisma.matchData.upsert).toHaveBeenCalled();
    });

    it('falls back to the stale cached row when the upstream refresh fails and a row already exists', async () => {
      const prisma = buildPrismaMock();
      const client = buildClientMock();
      const lock = buildLockMock(true);
      const staleRow = matchRow({ updatedAt: new Date(Date.now() - 10 * 60 * 1000) });
      (prisma.matchData.findUnique as jest.Mock).mockResolvedValue(staleRow);
      (client.getMatchById as jest.Mock).mockRejectedValue(new SportsDataUpstreamError('network down'));

      const service = new SportsService(prisma, client, lock, buildConfig());
      const result = await service.getMatchById('match-1');

      expect(result.id).toBe('match-1'); // degraded to the stale row, not thrown
    });

    it('throws NotFoundException when no row exists and Highlightly genuinely says 404', async () => {
      const prisma = buildPrismaMock();
      const client = buildClientMock();
      const lock = buildLockMock(true);
      (prisma.matchData.findUnique as jest.Mock).mockResolvedValue(null);
      (client.getMatchById as jest.Mock).mockRejectedValue(new SportsDataNotFoundError());

      const service = new SportsService(prisma, client, lock, buildConfig());
      await expect(service.getMatchById('missing')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('propagates a genuine upstream failure when there is no row to fall back on at all', async () => {
      const prisma = buildPrismaMock();
      const client = buildClientMock();
      const lock = buildLockMock(true);
      (prisma.matchData.findUnique as jest.Mock).mockResolvedValue(null);
      (client.getMatchById as jest.Mock).mockRejectedValue(new SportsDataUpstreamError('network down'));

      const service = new SportsService(prisma, client, lock, buildConfig());
      await expect(service.getMatchById('123456')).rejects.toBeInstanceOf(SportsDataUpstreamError);
    });

    it('answers 404 without any upstream call or lock for an id that is not stored and is not a provider (numeric) id', async () => {
      const prisma = buildPrismaMock();
      const client = buildClientMock();
      const lock = buildLockMock(true);
      (prisma.matchData.findUnique as jest.Mock).mockResolvedValue(null);

      const service = new SportsService(prisma, client, lock, buildConfig());
      await expect(service.getMatchById('not-a-provider-id')).rejects.toBeInstanceOf(NotFoundException);
      expect(client.getMatchById).not.toHaveBeenCalled();
      expect(lock.tryAcquire).not.toHaveBeenCalled();
    });

    it('answers a plain "try again later" 503 when the daily budget (or the anonymous ceiling) is spent and nothing is stored', async () => {
      const prisma = buildPrismaMock();
      const client = buildClientMock();
      const lock = buildLockMock(true);
      (prisma.matchData.findUnique as jest.Mock).mockResolvedValue(null);
      (client.getMatchById as jest.Mock).mockRejectedValue(new SportsDataBudgetExhaustedError());

      const service = new SportsService(prisma, client, lock, buildConfig());
      await expect(service.getMatchById('123456')).rejects.toBeInstanceOf(ServiceUnavailableException);
    });
  });

  describe('getMatchStatistics', () => {
    it('throws NotFoundException for an unknown match id, without ever calling the client', async () => {
      const prisma = buildPrismaMock();
      const client = buildClientMock();
      const lock = buildLockMock(true);
      (prisma.matchData.findUnique as jest.Mock).mockResolvedValue(null);

      const service = new SportsService(prisma, client, lock, buildConfig());
      await expect(service.getMatchStatistics('missing')).rejects.toBeInstanceOf(NotFoundException);
      expect(client.getMatchStatistics).not.toHaveBeenCalled();
    });

    it('correctly assigns home/away statistics by matching team id against the match row, not array order', async () => {
      const prisma = buildPrismaMock();
      const client = buildClientMock();
      const lock = buildLockMock(true);
      const cachedStats = [
        { team: { id: 'away-1', name: 'Chelsea' }, statistics: [{ displayName: 'Shots', value: 5 }] },
        { team: { id: 'home-1', name: 'Liverpool' }, statistics: [{ displayName: 'Shots', value: 9 }] },
      ];
      (prisma.matchData.findUnique as jest.Mock).mockResolvedValue(matchRow({ statistics: cachedStats, statisticsUpdatedAt: new Date() }));

      const service = new SportsService(prisma, client, lock, buildConfig());
      const result = await service.getMatchStatistics('match-1');

      expect(result.home?.team.id).toBe('home-1');
      expect(result.away?.team.id).toBe('away-1');
      expect(client.getMatchStatistics).not.toHaveBeenCalled(); // already fresh
    });

    it('never fabricates a player box score — statistics response has no player field at all', async () => {
      const prisma = buildPrismaMock();
      const client = buildClientMock();
      const lock = buildLockMock(true);
      const cachedStats = [
        { team: { id: 'home-1', name: 'Liverpool' }, statistics: [{ displayName: 'Shots', value: 9 }] },
        { team: { id: 'away-1', name: 'Chelsea' }, statistics: [{ displayName: 'Shots', value: 5 }] },
      ];
      (prisma.matchData.findUnique as jest.Mock).mockResolvedValue(matchRow({ statistics: cachedStats, statisticsUpdatedAt: new Date() }));

      const service = new SportsService(prisma, client, lock, buildConfig());
      const result = await service.getMatchStatistics('match-1');

      expect(result).not.toHaveProperty('players');
      expect(result.home).not.toHaveProperty('players');
    });
  });

  describe('vendor-only field availability signals (sports-data-provider.constants.ts)', () => {
    const statsRow = () => matchRow({ statistics: [], statisticsUpdatedAt: new Date() });

    it('marks pressureIndex and shotMaps not_available_from_provider on highlightly (ratings and xG live on the box score)', async () => {
      const prisma = buildPrismaMock();
      (prisma.matchData.findUnique as jest.Mock).mockResolvedValue(statsRow());
      const service = new SportsService(prisma, buildClientMock(), buildLockMock(true), buildConfig());

      const { availability } = await service.getMatchStatistics('match-1');

      expect(availability).toEqual({
        pressureIndex: 'not_available_from_provider',
        shotMaps: 'not_available_from_provider',
      });
    });

    it('reports no_data (never available) on sportmonks for fields it supports, since nothing is ingested yet — and keeps shotMaps unavailable because the docs do not confirm it', async () => {
      const prisma = buildPrismaMock();
      (prisma.matchData.findUnique as jest.Mock).mockResolvedValue(statsRow());
      const service = new SportsService(prisma, buildClientMock(), buildLockMock(true), buildConfig({ SPORTS_DATA_PROVIDER: 'sportmonks' }));

      const { availability } = await service.getMatchStatistics('match-1');

      expect(availability).toEqual({
        pressureIndex: 'no_data',
        shotMaps: 'not_available_from_provider',
      });
    });

    it('marks expectedLineups not_available_from_provider on both providers — sportmonks is only unconfirmed in the registry, and unconfirmed is never emitted as supported', async () => {
      const lineupRow = () => matchRow({ lineups: null, lineupsUpdatedAt: new Date() });

      const onHighlightlyPrisma = buildPrismaMock();
      (onHighlightlyPrisma.matchData.findUnique as jest.Mock).mockResolvedValue(lineupRow());
      const onHighlightly = new SportsService(onHighlightlyPrisma, buildClientMock(), buildLockMock(true), buildConfig());
      expect((await onHighlightly.getMatchLineups('match-1')).expectedLineups).toBe('not_available_from_provider');

      const onSportmonksPrisma = buildPrismaMock();
      (onSportmonksPrisma.matchData.findUnique as jest.Mock).mockResolvedValue(lineupRow());
      const onSportmonks = new SportsService(onSportmonksPrisma, buildClientMock(), buildLockMock(true), buildConfig({ SPORTS_DATA_PROVIDER: 'sportmonks' }));
      expect((await onSportmonks.getMatchLineups('match-1')).expectedLineups).toBe('not_available_from_provider');
    });

    it('top scorers: not_available_from_provider on highlightly, with an empty list and no vendor or database call', () => {
      const prisma = buildPrismaMock();
      const client = buildClientMock();
      const service = new SportsService(prisma, client, buildLockMock(true), buildConfig());

      const result = service.getTopScorers({ league: '133', season: '2026' });

      expect(result).toEqual({ leagueId: '133', season: '2026', availability: 'not_available_from_provider', items: [] });
      expect(client.getMatches).not.toHaveBeenCalled();
      expect(prisma.standing.findFirst).not.toHaveBeenCalled();
    });

    it('top scorers: no_data on sportmonks, and leaves season null rather than inventing one when none is requested', () => {
      const service = new SportsService(buildPrismaMock(), buildClientMock(), buildLockMock(true), buildConfig({ SPORTS_DATA_PROVIDER: 'sportmonks' }));

      expect(service.getTopScorers({ league: '133' })).toEqual({ leagueId: '133', season: null, availability: 'no_data', items: [] });
    });
  });

  describe('getMatchLineups', () => {
    it('derives substitutions from the already-cached events column, without fetching events itself', async () => {
      const prisma = buildPrismaMock();
      const client = buildClientMock();
      const lock = buildLockMock(true);
      const events = [{ team: { id: 'away-1' }, time: '62', type: 'Substitution', player: 'Sterling', substituted: 'Palmer' }];
      const lineups = {
        homeTeam: { id: 'home-1', name: 'Liverpool', formation: '4-3-3', initialLineup: [[{ name: 'Alisson' }]], substitutes: [] },
        awayTeam: { id: 'away-1', name: 'Chelsea', formation: '4-2-3-1', initialLineup: [[{ name: 'Sánchez' }]], substitutes: [] },
      };
      (prisma.matchData.findUnique as jest.Mock).mockResolvedValue(
        matchRow({ lineups, lineupsUpdatedAt: new Date(), events, eventsUpdatedAt: new Date() }),
      );

      const service = new SportsService(prisma, client, lock, buildConfig());
      const result = await service.getMatchLineups('match-1');

      expect(client.getMatchLineups).not.toHaveBeenCalled();
      expect(result.substitutions).toEqual([{ minute: 62, side: 'away', playerOff: 'Sterling', playerOn: 'Palmer' }]);
      expect(result.home.startingXI).toHaveLength(1);
    });
  });

  describe('getHeadToHead', () => {
    const meeting = (id: number, current: string | null) => ({
      id,
      date: '2025-01-01T00:00:00.000Z',
      homeTeam: { id: 'home-1', name: 'Liverpool' },
      awayTeam: { id: 'away-1', name: 'Chelsea' },
      state: { description: 'Finished', score: { current } },
    });
    const cachedRow = (h2h: unknown[]) => {
      const prisma = buildPrismaMock();
      (prisma.matchData.findUnique as jest.Mock).mockResolvedValue(matchRow({ h2h, h2hUpdatedAt: new Date() }));
      return prisma;
    };
    const cacheLock = () => {
      const store = new Map<string, string>();
      return {
        tryAcquire: jest.fn().mockResolvedValue(true),
        readCached: jest.fn(async (key: string) => store.get(key) ?? null),
        writeCached: jest.fn(async (key: string, value: string) => void store.set(key, value)),
      } as unknown as SportsRefreshLock;
    };

    it('counts both-teams-scored and clean sheets, skipping a meeting with no score', async () => {
      const prisma = cachedRow([
        meeting(1, '2 - 1'),
        meeting(2, '0 - 0'),
        meeting(3, '3 - 0'),
        meeting(4, '0 - 2'),
        meeting(5, null),
      ]);
      const service = new SportsService(prisma, buildClientMock(), buildLockMock(true), buildConfig());

      const { aggregate } = await service.getHeadToHead('match-1');

      expect(aggregate).toMatchObject({ played: 4, draws: 1, bothTeamsScored: 1, cleanSheetsHome: 2, cleanSheetsAway: 2 });
    });

    it('returns each team its last matches and serves the second read from the cache', async () => {
      const client = buildClientMock();
      (client.getLastFiveGames as jest.Mock).mockResolvedValue([meeting(9, '1 - 0')]);
      const service = new SportsService(cachedRow([]), client, cacheLock(), buildConfig());

      const first = await service.getHeadToHead('match-1');
      await service.getHeadToHead('match-1');

      expect(first.recentForm?.home).toHaveLength(1);
      expect(first.recentForm?.away[0]).toMatchObject({ id: '9', homeScore: 1, awayScore: 0 });
      expect(client.getLastFiveGames).toHaveBeenCalledTimes(2);
    });

    it('gives recentForm: null, and still answers, when the provider call throws', async () => {
      const client = buildClientMock();
      (client.getLastFiveGames as jest.Mock).mockRejectedValue(new Error('upstream'));
      const service = new SportsService(cachedRow([meeting(1, '1 - 1')]), client, cacheLock(), buildConfig());

      const result = await service.getHeadToHead('match-1');

      expect(result.recentForm).toBeNull();
      expect(result.meetings).toHaveLength(1);
    });

    it('computes the aggregate from the CURRENT match perspective, regardless of which side was home in each historical meeting', async () => {
      const prisma = buildPrismaMock();
      const client = buildClientMock();
      const lock = buildLockMock(true);
      // Meeting 1: current home team (home-1) played AWAY and lost 1-2.
      // Meeting 2: current home team (home-1) played HOME and won 3-0.
      const meetings = [
        { id: 100, date: '2025-01-01T00:00:00.000Z', homeTeam: { id: 'away-1', name: 'Chelsea' }, awayTeam: { id: 'home-1', name: 'Liverpool' }, state: { description: 'Finished', score: { current: '2 - 1' } } },
        { id: 101, date: '2024-06-01T00:00:00.000Z', homeTeam: { id: 'home-1', name: 'Liverpool' }, awayTeam: { id: 'away-1', name: 'Chelsea' }, state: { description: 'Finished', score: { current: '3 - 0' } } },
      ];
      (prisma.matchData.findUnique as jest.Mock).mockResolvedValue(matchRow({ h2h: meetings, h2hUpdatedAt: new Date() }));

      const service = new SportsService(prisma, client, lock, buildConfig());
      const result = await service.getHeadToHead('match-1');

      expect(result.aggregate.played).toBe(2);
      expect(result.aggregate.homeTeamWins).toBe(1); // meeting 2
      expect(result.aggregate.awayTeamWins).toBe(1); // meeting 1 (home-1 lost as the away side)
      expect(result.aggregate.homeTeamGoals).toBe(4); // 1 (meeting 1) + 3 (meeting 2)
      expect(result.aggregate.awayTeamGoals).toBe(2); // 2 (meeting 1) + 0 (meeting 2)
    });
  });

  describe('getStandings', () => {
    it('defaults season to whatever is already cached for the league when none is requested', async () => {
      const prisma = buildPrismaMock();
      const client = buildClientMock();
      const lock = buildLockMock(true);
      (prisma.standing.findFirst as jest.Mock).mockResolvedValue({ leagueId: '133', season: '2025', table: [], updatedAt: new Date() });
      (prisma.standing.findUnique as jest.Mock).mockResolvedValue({ leagueId: '133', season: '2025', table: [], updatedAt: new Date() });

      const service = new SportsService(prisma, client, lock, buildConfig());
      const result = await service.getStandings({ league: '133' } as never);

      expect(result.season).toBe('2025');
    });

    it('never returns a "form" field — Highlightly\'s own standings row has none (a real, disclosed data gap)', async () => {
      const prisma = buildPrismaMock();
      const client = buildClientMock();
      const lock = buildLockMock(true);
      const table = [{ name: 'Premier League', standings: [{ position: 1, points: 63, team: { id: 't1', name: 'Arsenal' }, total: { games: 17, wins: 11, draws: 4, loses: 5, scoredGoals: 28, receivedGoals: 27 } }] }];
      (prisma.standing.findUnique as jest.Mock).mockResolvedValue({ leagueId: '133', season: '2026', table, updatedAt: new Date() });

      const service = new SportsService(prisma, client, lock, buildConfig());
      const result = await service.getStandings({ league: '133', season: '2026' } as never);

      expect(result.groups[0].rows[0]).not.toHaveProperty('form');
      expect(result.groups[0].rows[0].goalDifference).toBe(1);
    });

    describe('capability gating of standings `form` (ACTIVE provider)', () => {
      const rowWithForm = (form: unknown) => ({
        position: 1,
        points: 63,
        team: { id: 't1', name: 'Arsenal' },
        total: { games: 17, wins: 11, draws: 4, loses: 5, scoredGoals: 28, receivedGoals: 27 },
        ...(form === undefined ? {} : { form }),
      });

      async function standingsRow(providerConfig: Record<string, unknown>, form: unknown) {
        const prisma = buildPrismaMock();
        (prisma.standing.findUnique as jest.Mock).mockResolvedValue({
          leagueId: '133',
          season: '2026',
          table: [{ name: 'League', standings: [rowWithForm(form)] }],
          updatedAt: new Date(),
        });
        const service = new SportsService(prisma, buildClientMock(), buildLockMock(true), buildConfig(providerConfig));
        return (await service.getStandings({ league: '133', season: '2026' } as never)).groups[0].rows[0];
      }

      it('omits `form` on highlightly even if a raw row somehow carries it (never trust data the vendor is not documented to supply)', async () => {
        const row = await standingsRow({}, ['W', 'D', 'L']);
        expect(row).not.toHaveProperty('form');
      });

      it("emits `form` when the active provider is flipped to sportmonks and the row has data", async () => {
        const row = await standingsRow({ SPORTS_DATA_PROVIDER: 'sportmonks' }, ['w', 'D', 'L', 'x']);
        expect(row.form).toEqual(['W', 'D', 'L']); // normalised to upper-case, junk dropped
      });

      it('still omits the key entirely (not null / []) on sportmonks when the row has no form data', async () => {
        expect(await standingsRow({ SPORTS_DATA_PROVIDER: 'sportmonks' }, undefined)).not.toHaveProperty('form');
        expect(await standingsRow({ SPORTS_DATA_PROVIDER: 'sportmonks' }, null)).not.toHaveProperty('form');
        expect(await standingsRow({ SPORTS_DATA_PROVIDER: 'sportmonks' }, [])).not.toHaveProperty('form');
        expect(await standingsRow({ SPORTS_DATA_PROVIDER: 'sportmonks' }, ['x'])).not.toHaveProperty('form');
      });

      it('fails fast on an invalid SPORTS_DATA_PROVIDER', () => {
        expect(() => new SportsService(buildPrismaMock(), buildClientMock(), buildLockMock(true), buildConfig({ SPORTS_DATA_PROVIDER: 'nope' }))).toThrow(
          /SPORTS_DATA_PROVIDER/,
        );
      });
    });
  });

  describe('getStandings zones', () => {
    const table = [
      {
        standings: Array.from({ length: 20 }, (_, i) => ({
          position: i + 1,
          points: 40 - i,
          team: { id: `t${i + 1}`, name: `Team ${i + 1}` },
          total: { games: 10, wins: 5, draws: 0, loses: 5, scoredGoals: 10, receivedGoals: 10 },
        })),
      },
    ];

    async function standingsFor(leagueRow: Record<string, unknown> | null) {
      const prisma = buildPrismaMock();
      const client = buildClientMock();
      (prisma.standing.findUnique as jest.Mock).mockResolvedValue({ table, updatedAt: new Date() });
      Object.assign(prisma, { sportsLeague: { findMany: jest.fn().mockResolvedValue(leagueRow ? [leagueRow] : []) } });
      const service = new SportsService(prisma, client, buildLockMock(true), buildConfig());
      const result = await service.getStandings({ league: '133', season: '2026' } as never);
      return { result, client };
    }

    it('adds row zones and a legend for a league with a rule, from the stored metadata only', async () => {
      const { result, client } = await standingsFor({ leagueId: '133', name: 'Premier League', countryName: 'England' });
      const rows = result.groups[0].rows;
      expect(rows[0].zone).toBe('champions-league');
      expect(rows[4].zone).toBe('europa-league');
      expect(rows[5]).not.toHaveProperty('zone');
      expect(rows[19].zone).toBe('relegation');
      expect(result.zones).toEqual([
        { zone: 'champions-league', label: 'UEFA Champions League' },
        { zone: 'europa-league', label: 'UEFA Europa League' },
        { zone: 'relegation', label: 'Relegation' },
      ]);
      expect((client as unknown as { getStandings: jest.Mock }).getStandings).not.toHaveBeenCalled();
    });

    it.each([
      ['an unlisted league', { leagueId: '133', name: 'Championship', countryName: 'England' }],
      ['no stored metadata', null],
    ])('adds no zone fields for %s', async (_label, leagueRow) => {
      const { result } = await standingsFor(leagueRow);
      expect(result).not.toHaveProperty('zones');
      expect(result.groups[0].rows.some((r) => 'zone' in r)).toBe(false);
    });
  });

  describe('getHighlights', () => {
    it('throws NotFoundException for an unknown match id', async () => {
      const prisma = buildPrismaMock();
      const client = buildClientMock();
      const lock = buildLockMock(true);
      (prisma.matchData.findUnique as jest.Mock).mockResolvedValue(null);

      const service = new SportsService(prisma, client, lock, buildConfig());
      await expect(service.getHighlights('missing')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('getMatchMomentum', () => {
    it('builds the chart from the normalised rows', async () => {
      const prisma = buildPrismaMock();
      const events = [{ time: '30', type: 'Goal', player: 'Taker (pen)', team: { id: 'home-1' } }];
      (prisma.matchData.findUnique as jest.Mock).mockResolvedValue(matchRow({ events, eventsUpdatedAt: new Date() }));

      const service = new SportsService(prisma, buildClientMock(), buildLockMock(true), buildConfig());
      const { markers } = await service.getMatchMomentum('match-1');

      expect(markers).toEqual([expect.objectContaining({ type: 'Penalty', label: 'Penalty: Taker' })]);
    });
  });

  describe('getMatchEvents', () => {
    it('orders events newest-first (Decision Log #316 — Live Commentary reads newest-first)', async () => {
      const prisma = buildPrismaMock();
      const client = buildClientMock();
      const lock = buildLockMock(true);
      const events = [
        { time: '23', type: 'Goal', player: 'Salah', team: { id: 'home-1' } },
        { time: '71', type: 'Goal', player: 'Jackson', team: { id: 'away-1' } },
      ];
      (prisma.matchData.findUnique as jest.Mock).mockResolvedValue(matchRow({ events, eventsUpdatedAt: new Date(), status: 'finished' }));

      const service = new SportsService(prisma, client, lock, buildConfig());
      const result = await service.getMatchEvents('match-1');

      const goalMinutes = result.items.filter((e) => e.type === 'Goal').map((e) => e.minute);
      expect(goalMinutes).toEqual([71, 23]);
    });

    it('normalises the provider rows: substitution direction and tagged goals', async () => {
      const prisma = buildPrismaMock();
      const events = [
        { time: '62', type: 'Substitution', player: 'Off Man', substituted: 'On Man', team: { id: 'home-1' } },
        { time: '30', type: 'Goal', player: 'Taker (pen)', team: { id: 'home-1' } },
        { time: '10', type: 'Goal', player: 'Unlucky (OG)', team: { id: 'away-1' } },
      ];
      (prisma.matchData.findUnique as jest.Mock).mockResolvedValue(matchRow({ events, eventsUpdatedAt: new Date() }));

      const service = new SportsService(prisma, buildClientMock(), buildLockMock(true), buildConfig());
      const { items } = await service.getMatchEvents('match-1');

      expect(items).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ type: 'Substitution', player: 'On Man', detail: 'Replaced Off Man' }),
          expect.objectContaining({ type: 'Penalty', player: 'Taker' }),
          expect.objectContaining({ type: 'Own Goal', player: 'Unlucky' }),
        ]),
      );
    });

    it('includes synthetic Kick Off / Half Time / Full Time markers for a finished match', async () => {
      const prisma = buildPrismaMock();
      const client = buildClientMock();
      const lock = buildLockMock(true);
      (prisma.matchData.findUnique as jest.Mock).mockResolvedValue(matchRow({ events: [], eventsUpdatedAt: new Date(), status: 'finished' }));

      const service = new SportsService(prisma, client, lock, buildConfig());
      const result = await service.getMatchEvents('match-1');

      expect(result.items.map((e) => e.type)).toEqual(expect.arrayContaining(['Kick Off', 'Half Time', 'Full Time']));
    });
  });
});

// A date read while it is still "tomorrow" takes a 6-hour lock on the same key today's 60-second reads use.
describe('SportsService: a look at a later date does not hold up the day itself', () => {
  const DAY = '2026-09-16';

  // The real lock over an in-memory Redis whose keys expire with the (faked) clock.
  function expiringRedis() {
    const expiresAt = new Map<string, number>();
    const left = (key: string) => Math.ceil(((expiresAt.get(key) ?? 0) - Date.now()) / 1000);
    return {
      async set(key: string, _value: string, _ex: 'EX', ttl: number, nx?: 'NX') {
        if (nx && left(key) > 0) return null;
        expiresAt.set(key, Date.now() + Number(ttl) * 1000);
        return 'OK' as const;
      },
      async get() {
        return null;
      },
      async ttl(key: string) {
        return left(key) > 0 ? left(key) : -2;
      },
    };
  }

  function build() {
    const prisma = buildPrismaMock();
    (prisma.matchData.findMany as jest.Mock).mockResolvedValue([]);
    const client = buildClientMock();
    // Strings, as the environment gives them.
    const config = buildConfig({ SPORTS_LIVE_CACHE_TTL_SECONDS: '60', SPORTS_SCHEDULED_CACHE_TTL_SECONDS: '21600' });
    const service = new SportsService(prisma, client, new SportsRefreshLock(expiringRedis() as never), config);
    return { service, calls: () => (client.getMatches as jest.Mock).mock.calls.length };
  }

  const at = (iso: string) => jest.setSystemTime(new Date(iso));

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it.each([
    ['the live list', undefined, (s: SportsService) => s.listLiveScores({} as never)],
    ['the fixtures', undefined, (s: SportsService) => s.listFixtures({ date: DAY } as never)],
    ['a league filter', '33973', (s: SportsService) => s.listFixtures({ date: DAY, league: '33973' } as never)],
  ])('%s refreshes on the day, every 60 seconds, after the date was viewed the evening before', async (_name, league, read) => {
    const { service, calls } = build();
    at('2026-09-15T23:00:00.000Z');
    await service.listFixtures({ date: DAY, league } as never);
    expect(calls()).toBe(1);

    at('2026-09-16T00:30:00.000Z'); // 4.5 hours of that lock are left
    await read(service);
    expect(calls()).toBe(2);

    at('2026-09-16T00:30:59.000Z');
    await read(service);
    expect(calls()).toBe(2);

    at('2026-09-16T00:31:01.000Z');
    await read(service);
    expect(calls()).toBe(3);
  });

  it('does not read again within 60 seconds of that look', async () => {
    const { service, calls } = build();
    at('2026-09-15T23:59:30.000Z');
    await service.listFixtures({ date: DAY } as never);

    at('2026-09-16T00:00:10.000Z');
    await service.listLiveScores({} as never);
    expect(calls()).toBe(1);

    at('2026-09-16T00:00:31.000Z');
    await service.listLiveScores({} as never);
    expect(calls()).toBe(2);
  });

  it('leaves another date on its 6-hour lock', async () => {
    const { service, calls } = build();
    at('2026-09-16T10:00:00.000Z');
    await service.listFixtures({ date: '2026-09-20' } as never);

    at('2026-09-16T11:00:00.000Z');
    await service.listFixtures({ date: '2026-09-20' } as never);
    expect(calls()).toBe(1);
  });
});
