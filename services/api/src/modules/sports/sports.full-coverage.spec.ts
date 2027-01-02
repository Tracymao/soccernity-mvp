import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { isAnonymousSportsCaller, runAsSportsCaller } from '../../sports-data/sports-caller-context';
import { SportsDataBudgetService } from '../../sports-data/sports-data-budget.service';
import { ListMatchesParams, RawMatch, SportsDataClient } from '../../sports-data/sports-data-client';
import { SportsDataUpstreamError } from '../../sports-data/sports-data.errors';
import { SportsRefreshLock } from '../../sports-data/sports-refresh-lock';
import { NIGERIA_LEAGUE_RANK } from './league-priority.constants';
import { SportsService } from './sports.service';
import { MatchOn, selectTopLeagues } from './top-leagues';

// Full coverage (README, "Two modes"). The budget guard and the refresh lock are the real ones over an in-memory
// Redis; the provider and the database are fakes.

const NOW = new Date('2027-01-02T15:00:00.000Z');
const TODAY = '2027-01-02';
const YESTERDAY = '2027-01-01';
const REQUEST_COUNT = `sports:highlightly:request-count:${TODAY}`;
const OTHER_DATE_COUNT = `sports:highlightly:other-date-count:${TODAY}`;

function fakeRedis() {
  const values = new Map<string, string>();
  const ttls = new Map<string, number>();
  return {
    values,
    ttls,
    async set(key: string, value: string, _ex: 'EX', ttl: number, nx?: 'NX') {
      if (nx && values.has(key)) return null;
      values.set(key, value);
      ttls.set(key, Number(ttl));
      return 'OK' as const;
    },
    async get(key: string) {
      return values.get(key) ?? null;
    },
    async ttl(key: string) {
      return ttls.get(key) ?? -2;
    },
    async incr(key: string) {
      const next = Number(values.get(key) ?? 0) + 1;
      values.set(key, String(next));
      return next;
    },
    async expireat() {
      return 1;
    },
  };
}

// Enough of Prisma's `where` for the queries these reads make.
function matches(row: Record<string, unknown>, where: Record<string, unknown> | undefined): boolean {
  return Object.entries(where ?? {}).every(([field, condition]) => {
    if (field === 'AND') return (condition as Record<string, unknown>[]).every((c) => matches(row, c));
    const value = row[field];
    if (condition === null || typeof condition !== 'object' || condition instanceof Date) return value === condition;
    const c = condition as { gte?: Date; lt?: Date; lte?: Date; in?: unknown[]; not?: unknown };
    if (c.in && !c.in.includes(value)) return false;
    if ('not' in c && value === c.not) return false;
    if (c.gte && !((value as Date) >= c.gte)) return false;
    if (c.lt && !((value as Date) < c.lt)) return false;
    if (c.lte && !((value as Date) <= c.lte)) return false;
    return true;
  });
}

interface LeagueMeta {
  leagueId: string;
  name: string;
  countryName: string | null;
}

function fakePrisma(meta: LeagueMeta[] = []) {
  const rows = new Map<string, Record<string, unknown>>();
  const find = (where?: Record<string, unknown>) => [...rows.values()].filter((r) => matches(r, where));
  const prisma = {
    matchData: {
      findMany: jest.fn(async (args: { where?: Record<string, unknown> }) => find(args.where)),
      findFirst: jest.fn(async (args: { where?: Record<string, unknown> }) => find(args.where)[0] ?? null),
      findUnique: jest.fn(async () => null),
      upsert: jest.fn(async ({ create }: { create: Record<string, unknown> }) => {
        const row = { id: create.externalRef, updatedAt: new Date(), ...create };
        rows.set(create.externalRef as string, row);
        return row;
      }),
    },
    matchSubscription: { findMany: jest.fn(async () => []) },
    sportsLeague: { findMany: jest.fn(async () => meta) },
  };
  return { prisma: prisma as unknown as PrismaService, mocks: prisma, rows };
}

function rawMatch(id: number, o: { leagueId?: string; league?: string; date?: string; state?: string } = {}): RawMatch {
  return {
    id,
    date: o.date ?? `${TODAY}T14:00:00.000Z`,
    homeTeam: { id: id * 10, name: `Home ${id}` },
    awayTeam: { id: id * 10 + 1, name: `Away ${id}` },
    league: { id: o.leagueId ?? '999', name: o.league ?? 'Some League' },
    state: { description: o.state ?? 'Not started' },
  };
}

// `total` matches on every date asked for, served 100 to a page.
function pagedProvider(total: number) {
  return jest.fn(async (p: ListMatchesParams) => {
    const offset = p.offset ?? 0;
    const count = Math.max(0, Math.min(100, total - offset));
    const items = Array.from({ length: count }, (_, i) => rawMatch(offset + i + 1, { date: `${p.date}T20:00:00.000Z` }));
    return { items, totalCount: total };
  });
}

function build(
  options: { budget?: number | string; getMatches?: jest.Mock; meta?: LeagueMeta[]; config?: Record<string, unknown> } = {},
) {
  const values: Record<string, unknown> = {
    HIGHLIGHTLY_DAILY_REQUEST_BUDGET: options.budget ?? '7500',
    SPORTS_DATA_MAX_REFRESH_PAGES: '1',
    ...options.config,
  };
  const config = { get: (key: string) => values[key] } as unknown as ConfigService;
  const redis = fakeRedis();
  const budget = new SportsDataBudgetService(redis as never, config);
  const getMatches = options.getMatches ?? pagedProvider(1);
  // Every call spends from the budget first, as the real client does.
  const callers: boolean[] = [];
  const client = {
    getMatches: jest.fn(async (p: ListMatchesParams) => {
      callers.push(isAnonymousSportsCaller());
      await budget.reserveRequest();
      return getMatches(p);
    }),
    getLeagues: jest.fn(async () => ({ items: [], totalCount: 0 })),
  };
  const { prisma, mocks, rows } = fakePrisma(options.meta);
  const service = new SportsService(
    prisma,
    client as unknown as SportsDataClient,
    new SportsRefreshLock(redis as never),
    config,
    budget,
  );
  const asked = () => client.getMatches.mock.calls.map(([p]) => `${p.date}${p.leagueId ? `:${p.leagueId}` : ''}@${p.offset}`);
  const store = (raw: RawMatch, status = 'scheduled') =>
    rows.set(String(raw.id), {
      id: String(raw.id),
      externalRef: String(raw.id),
      status,
      kickoffTime: new Date(raw.date),
      leagueId: String(raw.league!.id),
      leagueName: raw.league!.name,
      homeTeamId: 'h',
      homeTeamName: 'H',
      awayTeamId: 'a',
      awayTeamName: 'A',
      updatedAt: new Date(),
    });
  return { service, client, redis, mocks, rows, asked, callers, store };
}

// Lets the work a request left running finish.
async function settle() {
  for (let i = 0; i < 200; i += 1) await new Promise((resolve) => setImmediate(resolve));
}

beforeEach(() => jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] }).setSystemTime(NOW));
afterEach(() => jest.useRealTimers());

describe('with the budget at 100, reads are as they were', () => {
  it('reads one page under the old key and live TTL, before answering, with nothing behind it', async () => {
    const t = build({ budget: '100', getMatches: pagedProvider(500) });

    const page = await t.service.listFixtures({ date: TODAY, limit: 50 } as never);

    expect(page.items).toHaveLength(50); // stored before the read of the list
    expect(t.asked()).toEqual([`${TODAY}@0`]);
    expect(t.redis.ttls.get(`sports:refresh:matches:${TODAY}`)).toBe(60);
    await settle();
    expect(t.client.getMatches).toHaveBeenCalledTimes(1);
    expect(t.mocks.matchData.findFirst).not.toHaveBeenCalled();
    expect(t.redis.values.has(`sports:refresh:full:${TODAY}`)).toBe(false);
  });

  it('is off below 5000 and on from 5000', async () => {
    for (const [budget, calls] of [['4999', 1], ['5000', 3]] as const) {
      const t = build({ budget, getMatches: pagedProvider(250) });
      await t.service.listLiveScores({} as never);
      await settle();
      expect(t.client.getMatches).toHaveBeenCalledTimes(calls);
    }
  });

  it('keeps a signed-out visitor as the caller of the read', async () => {
    const t = build({ budget: '100' });
    await runAsSportsCaller(true, () => t.service.listLiveScores({} as never));
    expect(t.callers).toEqual([true]);
  });
});

describe("full coverage: today's read", () => {
  it('reads every page one after another, whatever SPORTS_DATA_MAX_REFRESH_PAGES says, at most every 300 seconds', async () => {
    let running = 0;
    let most = 0;
    const pages = pagedProvider(350);
    const t = build({
      getMatches: jest.fn(async (p: ListMatchesParams) => {
        most = Math.max(most, (running += 1));
        await new Promise((resolve) => setImmediate(resolve));
        running -= 1;
        return pages(p);
      }),
    });

    await t.service.listFixtures({ date: TODAY } as never);
    await settle();
    await t.service.listLiveScores({} as never); // shares the lock
    await settle();

    expect(t.asked()).toEqual([0, 100, 200, 300].map((offset) => `${TODAY}@${offset}`));
    expect(most).toBe(1);
    expect(t.rows.size).toBe(350);
    expect(t.redis.ttls.get(`sports:refresh:full:${TODAY}`)).toBe(300);
    expect(t.redis.values.get('sports:full-read:pages')).toBe('4');
  });

  it('stops at 20 pages and warns', async () => {
    const t = build({ getMatches: pagedProvider(2500) });
    const warn = jest.spyOn((t.service as unknown as { logger: { warn: (m: string) => void } }).logger, 'warn');

    await t.service.listFixtures({ date: TODAY } as never);
    await settle();

    expect(t.client.getMatches).toHaveBeenCalledTimes(20);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('stopped at 20 pages'));
  });

  it('waits for the first page only when nothing is stored, and does not start a second read while one runs', async () => {
    let releaseSecondPage!: () => void;
    const held = new Promise<void>((resolve) => (releaseSecondPage = resolve));
    const pages = pagedProvider(150);
    const t = build({
      getMatches: jest.fn(async (p: ListMatchesParams) => {
        if (p.offset) await held;
        return pages(p);
      }),
    });

    const [first, second] = await Promise.all([
      t.service.listFixtures({ date: TODAY, limit: 50 } as never),
      t.service.listFixtures({ date: TODAY, limit: 50 } as never),
    ]);
    expect(first.items).toHaveLength(50);
    expect(second.items).toHaveLength(50);
    expect(t.rows.size).toBe(100);

    t.redis.values.delete(`sports:refresh:full:${TODAY}`); // as if the read outlived its lock
    await t.service.listFixtures({ date: TODAY } as never);
    releaseSecondPage();
    await settle();

    expect(t.asked()).toEqual([`${TODAY}@0`, `${TODAY}@100`]);
    expect(t.rows.size).toBe(150);
  });

  it('answers from what is stored without waiting, and a failed read fails no request', async () => {
    const t = build({ getMatches: jest.fn(() => new Promise(() => undefined)) });
    t.store(rawMatch(1));
    await expect(t.service.listFixtures({ date: TODAY } as never)).resolves.toMatchObject({ items: [{ id: '1' }] });

    const failing = build({
      getMatches: jest.fn(async () => {
        throw new SportsDataUpstreamError('down');
      }),
    });
    await expect(failing.service.listFixtures({ date: TODAY } as never)).resolves.toMatchObject({ items: [] });
  });

  it("is the app's own work for a signed-out visitor, so the 80% ceiling does not stop it", async () => {
    const t = build({ getMatches: pagedProvider(150) });
    t.redis.values.set(REQUEST_COUNT, '6000');

    await runAsSportsCaller(true, () => t.service.listLiveScores({} as never));
    await settle();

    expect(t.callers).toEqual([false, false]);
    expect(t.redis.values.get(REQUEST_COUNT)).toBe('6002');
  });

  it('skips a row that cannot be stored and goes on to the next page', async () => {
    const pages = pagedProvider(150);
    const t = build({
      getMatches: jest.fn(async (p: ListMatchesParams) => {
        const page = await pages(p);
        if (!p.offset) page.items[0] = { id: 1 } as RawMatch;
        return page;
      }),
    });

    await t.service.listFixtures({ date: TODAY } as never);
    await settle();

    expect(t.rows.size).toBe(149);
  });

  it('leaves a league-filtered read as it was: one page, old key, signed-out caller', async () => {
    const t = build({ getMatches: pagedProvider(250) });

    await runAsSportsCaller(true, () => t.service.listFixtures({ date: TODAY, league: '33973' } as never));
    await settle();

    expect(t.asked()).toEqual([`${TODAY}:33973@0`]);
    expect(t.callers).toEqual([true]);
    expect(t.redis.ttls.get(`sports:refresh:matches:${TODAY}:33973`)).toBe(60);
  });
});

describe('full coverage: top leagues', () => {
  const england = { leagueId: '33973', name: 'Premier League', countryName: 'England' };
  const other = { leagueId: '999', name: 'Some League', countryName: 'Wales' };
  const epl = (id: number, o: { date?: string } = {}) => rawMatch(id, { leagueId: '33973', league: 'Premier League', ...o });
  // The full read returns nothing here, so the only league calls are the top-league ones.
  const quiet = () => jest.fn(async () => ({ items: [], totalCount: 0 }));

  it("refreshes a ranked league that has a match on, on the match's own date, every 60 seconds", async () => {
    jest.setSystemTime(new Date(`${TODAY}T00:30:00.000Z`));
    const t = build({ getMatches: quiet(), meta: [england, other] });
    t.store(epl(1, { date: `${YESTERDAY}T23:00:00.000Z` }), 'live');
    t.store(rawMatch(2, { date: `${YESTERDAY}T23:00:00.000Z` }), 'live'); // not ranked

    await runAsSportsCaller(true, () => t.service.listLiveScores({} as never));
    await settle();

    expect(t.asked()).toContain(`${YESTERDAY}:33973@0`);
    expect(t.asked().filter((a) => a.includes(':'))).toHaveLength(1);
    expect(t.callers.every((anonymous) => !anonymous)).toBe(true);
    expect(t.redis.ttls.get(`sports:refresh:matches:${YESTERDAY}:33973`)).toBe(60);
  });

  it('counts a kicked-off match still marked scheduled, and not a finished, postponed, future or old one', async () => {
    for (const [status, date, calls] of [
      ['scheduled', `${TODAY}T14:00:00.000Z`, 1],
      ['finished', `${TODAY}T14:00:00.000Z`, 0],
      ['postponed', `${TODAY}T14:00:00.000Z`, 0],
      ['scheduled', `${TODAY}T16:00:00.000Z`, 0],
      ['scheduled', `${TODAY}T10:00:00.000Z`, 0],
    ] as const) {
      const t = build({ getMatches: quiet(), meta: [england] });
      t.store(epl(1, { date }), status);
      await t.service.listFixtures({ date: TODAY } as never);
      await settle();
      expect(t.asked().filter((a) => a.includes(':'))).toHaveLength(calls);
    }
  });

  it('shares the lock with the league filter, and takes over one left by a slower read of that date', async () => {
    const key = `sports:refresh:matches:${TODAY}:33973`;
    const run = async (ttlLeft: number | null) => {
      const t = build({ getMatches: quiet(), meta: [england] });
      t.store(epl(1), 'live');
      if (ttlLeft !== null) {
        t.redis.values.set(key, '1');
        t.redis.ttls.set(key, ttlLeft);
      }
      await t.service.listFixtures({ date: TODAY } as never);
      await settle();
      return t.asked().filter((a) => a.includes(':')).length;
    };

    expect(await run(45)).toBe(0); // someone just filtered by this league
    expect(await run(21_590)).toBe(0); // a 6-hour lock, ten seconds old
    expect(await run(20_000)).toBe(1); // a 6-hour lock from yesterday's look at "tomorrow"
  });

  it('is skipped when the calls left are only enough for the full reads still due, plus 500', async () => {
    // 15:00 UTC: 9 hours = 108 reads; 3 pages each = 324, plus 500 = 824.
    const run = async (used: number) => {
      const t = build({ getMatches: quiet(), meta: [england] });
      t.redis.values.set('sports:full-read:pages', '3');
      t.redis.values.set(REQUEST_COUNT, String(used));
      t.redis.values.set(`sports:refresh:full:${TODAY}`, '1');
      t.store(epl(1), 'live');
      const warn = jest.spyOn((t.service as unknown as { logger: { warn: (m: string) => void } }).logger, 'warn');
      await t.service.listFixtures({ date: TODAY } as never);
      await settle();
      return { calls: t.client.getMatches.mock.calls.length, warn };
    };

    const low = await run(7500 - 824);
    expect(low.calls).toBe(0);
    expect(low.warn).toHaveBeenCalledWith(expect.stringContaining('top-league refresh paused'));
    expect((await run(7500 - 825)).calls).toBe(1);
  });
});

describe('full coverage: other dates', () => {
  it('reads every page on the 6-hour TTL, answering after the first, and counts the calls', async () => {
    const t = build({ getMatches: pagedProvider(250) });

    await runAsSportsCaller(true, () => t.service.listFixtures({ date: YESTERDAY } as never));
    await settle();

    expect(t.asked()).toEqual([0, 100, 200].map((offset) => `${YESTERDAY}@${offset}`));
    expect(t.callers).toEqual([true, true, true]); // not the app's own work
    expect(t.redis.ttls.get(`sports:refresh:matches:${YESTERDAY}`)).toBe(21_600);
    expect(t.redis.values.get(OTHER_DATE_COUNT)).toBe('3');
  });

  it('reads one page once the 1000 calls are used, and stops part-way when they run out', async () => {
    for (const [used, calls] of [[1000, 1], [998, 2]] as const) {
      const t = build({ getMatches: pagedProvider(500) });
      t.redis.values.set(OTHER_DATE_COUNT, String(used));
      await t.service.listFixtures({ date: YESTERDAY } as never);
      await settle();
      expect(t.client.getMatches).toHaveBeenCalledTimes(calls);
    }
  });

  it('counts the kickoff watch for another date, not for today', async () => {
    const t = build({ getMatches: pagedProvider(150) });
    await t.service.refreshDateForKickoffWatch(TODAY);
    expect(t.redis.values.has(OTHER_DATE_COUNT)).toBe(false);
    await t.service.refreshDateForKickoffWatch(YESTERDAY);
    expect(t.redis.values.get(OTHER_DATE_COUNT)).toBe('2');
    expect(t.client.getMatches).toHaveBeenCalledTimes(4);
  });
});

describe('selectTopLeagues', () => {
  const on = (id: string, name: string, country: string, date = TODAY): MatchOn => ({ id, name, country, date });
  const eight = [
    on('5', 'Premier League', 'England'),
    on('6', 'UEFA Champions League', 'World'),
    on('7', 'La Liga', 'Spain'),
    on('8', 'Serie A', 'Italy'),
    on('9', 'Bundesliga', 'Germany'),
    on('10', 'Ligue 1', 'France'),
    on('11', 'UEFA Europa League', 'World'),
    on('12', 'UEFA Europa Conference League', 'World'),
  ];

  it('takes the 8 best ranked, best first, and drops unranked leagues', () => {
    const top = selectTopLeagues([on('99', 'Some League', 'Wales'), on('16', 'FA Cup', 'England'), ...[...eight].reverse()]);
    expect(top.map((l) => l.id)).toEqual(['5', '6', '7', '8', '9', '10', '11', '12']);
  });

  it("always gives Nigeria's league one of the 8 places when it has a match on", () => {
    const top = selectTopLeagues([...eight, on('340333', 'NPFL', 'Nigeria')]);
    expect(NIGERIA_LEAGUE_RANK).toBe(13);
    expect(top).toHaveLength(8);
    expect(top.map((l) => l.id)).toEqual(['5', '6', '7', '8', '9', '10', '11', '340333']);
  });

  it('keeps one place for a league with matches either side of midnight, with both dates', () => {
    const epl = on('5', 'Premier League', 'England');
    expect(selectTopLeagues([epl, { ...epl, date: YESTERDAY }, epl])).toEqual([{ id: '5', rank: 5, dates: [TODAY, YESTERDAY] }]);
  });
});
