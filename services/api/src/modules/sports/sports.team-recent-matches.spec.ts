import { AnonymousIpLimitGuard } from '../../rate-limit/anonymous-ip-limit';
import { INestApplication, ServiceUnavailableException, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { PrismaService } from '../../prisma/prisma.service';
import { ListMatchesParams, RawMatch, SportsDataClient } from '../../sports-data/sports-data-client';
import { SportsRefreshLock } from '../../sports-data/sports-refresh-lock';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import { MatchKickoffService } from './match-kickoff.service';
import { SportsMatchesController } from './sports-matches.controller';
import { SportsService } from './sports.service';

// CH-H27: GET /sports/teams/:teamId/recent-matches.

const TEAM = '10';

function match(id: number, date: string, description = 'Finished'): RawMatch {
  return {
    id,
    date,
    state: { description, score: { current: '1 - 0' } },
    homeTeam: { id: 10, name: 'Ten' },
    awayTeam: { id: 20, name: 'Twenty' },
    league: { id: 1, name: 'League', season: 2026 },
  } as unknown as RawMatch;
}

// n finished matches of one season, ids year*100+1.. with later ids kicking off later.
const season = (year: number, n: number) =>
  Array.from({ length: n }, (_, i) => match(year * 100 + i + 1, `${year}-01-${String(i + 1).padStart(2, '0')}T15:00:00Z`));

function build(data: Record<number, { home?: RawMatch[]; away?: RawMatch[] }>) {
  const getMatches = jest.fn(async (p: ListMatchesParams) => {
    const rows = data[p.season as number] ?? {};
    return { items: (p.homeTeamId ? rows.home : rows.away) ?? [] };
  });
  const store = new Map<string, string>();
  const writeCached = jest.fn(async (key: string, value: string, _ttl: number) => void store.set(key, value));
  const lock = { readCached: jest.fn(async (key: string) => store.get(key) ?? null), writeCached };
  const service = new SportsService(
    {} as PrismaService,
    { getMatches } as unknown as SportsDataClient,
    lock as unknown as SportsRefreshLock,
    { get: () => undefined } as unknown as ConfigService,
  );
  return { service, getMatches, writeCached };
}

describe('team recent matches', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-11-29T12:00:00Z') });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('merges home and away, newest first, without duplicates', async () => {
    const [a, b, c] = season(2026, 3);
    const { service, getMatches } = build({ 2026: { home: [a, c], away: [b, c] } });

    const { items } = await service.getTeamRecentMatches(TEAM, { limit: 3 });

    expect(items.map((m) => m.id)).toEqual(['202603', '202602', '202601']);
    expect(getMatches).toHaveBeenCalledWith({ homeTeamId: TEAM, season: 2026, limit: 100 });
    expect(getMatches).toHaveBeenCalledWith({ awayTeamId: TEAM, season: 2026, limit: 100 });
  });

  it('keeps finished matches whose kickoff has passed, and nothing else', async () => {
    const { service } = build({
      2026: {
        home: [
          match(1, '2026-10-01T15:00:00Z'),
          match(2, '2026-10-02T15:00:00Z', 'Postponed'),
          match(3, '2026-10-03T15:00:00Z', 'Second half'),
          match(4, '2026-12-24T15:00:00Z'),
          match(5, 'not a date'),
        ],
      },
    });

    const result = await service.getTeamRecentMatches(TEAM, {});

    expect(result.items.map((m) => m.id)).toEqual(['1']);
    expect(result.nextOffset).toBeNull();
  });

  it('skips excluded ids and pages through the rest in steps', async () => {
    const { service } = build({ 2026: { home: season(2026, 12) } });
    const exclude = '202612,202611,202610,202609,202608';

    const first = await service.getTeamRecentMatches(TEAM, { exclude, limit: 5 });
    const second = await service.getTeamRecentMatches(TEAM, { exclude, limit: 5, offset: first.nextOffset as number });

    expect(first.items.map((m) => m.id)).toEqual(['202607', '202606', '202605', '202604', '202603']);
    expect(first.nextOffset).toBe(5);
    expect(second.items.map((m) => m.id)).toEqual(['202602', '202601']);
    expect(second.nextOffset).toBeNull();
  });

  it('goes back a season only when the page reaches into it', async () => {
    const { service, getMatches } = build({ 2026: { home: season(2026, 7) }, 2025: { away: season(2025, 3) } });

    await service.getTeamRecentMatches(TEAM, {});
    expect(getMatches).toHaveBeenCalledTimes(2);

    const next = await service.getTeamRecentMatches(TEAM, { offset: 5 });
    expect(next.items.map((m) => m.id)).toEqual(['202602', '202601', '202503', '202502', '202501']);
    expect(next.nextOffset).toBeNull();
  });

  it('stops at four seasons', async () => {
    const { service, getMatches } = build({ 2022: { home: season(2022, 5) } });

    const result = await service.getTeamRecentMatches(TEAM, {});

    expect(result).toEqual({ items: [], nextOffset: null });
    expect(getMatches.mock.calls.map(([p]) => p.season)).toEqual([2026, 2026, 2025, 2025, 2024, 2024, 2023, 2023]);
  });

  it('stops at fifty matches', async () => {
    const { service } = build({ 2026: { home: season(2026, 28) }, 2025: { home: season(2025, 28) } });

    const last = await service.getTeamRecentMatches(TEAM, { offset: 45 });

    expect(last.items).toHaveLength(5);
    expect(last.nextOffset).toBeNull();
  });

  it('caches each season for ten minutes and shares one fetch between concurrent reads', async () => {
    const { service, getMatches, writeCached } = build({ 2026: { home: season(2026, 12) } });

    await Promise.all([service.getTeamRecentMatches(TEAM, {}), service.getTeamRecentMatches(TEAM, {})]);
    await service.getTeamRecentMatches(TEAM, { offset: 5 });

    expect(getMatches).toHaveBeenCalledTimes(2);
    expect(writeCached).toHaveBeenCalledWith('sports:teammatches:10:2026', expect.any(String), 600);
  });

  it('answers 503 when the provider fails, and tries again on the next read', async () => {
    const { service, getMatches, writeCached } = build({ 2026: { home: season(2026, 6) } });
    getMatches.mockRejectedValueOnce(new Error('upstream'));

    await expect(service.getTeamRecentMatches(TEAM, {})).rejects.toThrow(ServiceUnavailableException);
    expect(writeCached).not.toHaveBeenCalled();
    await expect(service.getTeamRecentMatches(TEAM, {})).resolves.toMatchObject({ nextOffset: 5 });
  });
});

describe('GET /sports/teams/:teamId/recent-matches (HTTP)', () => {
  let app: INestApplication;
  const sportsService = { getTeamRecentMatches: jest.fn().mockResolvedValue({ items: [], nextOffset: null }) };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [SportsMatchesController],
      providers: [
        { provide: SportsService, useValue: sportsService },
        { provide: MatchKickoffService, useValue: {} },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => false })
      .overrideGuard(OptionalJwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(AnonymousIpLimitGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });
  afterAll(async () => {
    await app.close();
  });

  it('is public and passes the parsed query through', async () => {
    await request(app.getHttpServer()).get('/sports/teams/10/recent-matches?offset=5&limit=5&exclude=1,2').expect(200);
    expect(sportsService.getTeamRecentMatches).toHaveBeenCalledWith('10', { offset: 5, limit: 5, exclude: '1,2' });
  });

  it.each([
    '/sports/teams/abc/recent-matches',
    '/sports/teams/10/recent-matches?limit=0',
    '/sports/teams/10/recent-matches?limit=11',
    '/sports/teams/10/recent-matches?offset=-1',
    '/sports/teams/10/recent-matches?offset=51',
    '/sports/teams/10/recent-matches?exclude=1,x',
    '/sports/teams/10/recent-matches?season=2026',
  ])('rejects %s', async (url) => {
    await request(app.getHttpServer()).get(url).expect(400);
  });
});
