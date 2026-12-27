import { usersInContinent } from '../../continents/continent-filter';
import { visibleAuthorWhere } from '../users/visible-author';
import { PrismaService } from '../../prisma/prisma.service';
import { CompetitionLifecycleService } from './competition-lifecycle.service';
import { readRankedRows, RESULT_ENTRY_SELECT, toResultRow } from './competition-results.query';
import { CompetitionResultsService } from './competition-results.service';

// The one reader of competition places: the clubs it shows and the filters it puts in the database. Prisma is
// mocked; the paging and the filters run on Postgres only in the e2e suite.

const CLUB = { id: 'club-a', name: 'Club A' };
const COMPETITION = { id: 'c1', mechanism: 'accuracy' };

const entry = (rank: number, user: Record<string, unknown> = {}) => ({
  id: `e${rank}`,
  userId: `u${rank}`,
  score: 10 - rank,
  accuracy: 70,
  rank,
  submittedAt: new Date('2027-01-02T00:00:00Z'),
  user: { username: `p${rank}`, representedClub: CLUB, ...user },
});

function mock(rows: unknown[] = []) {
  const findMany = jest.fn().mockResolvedValue(rows);
  const prisma = {
    competitionEntry: { findMany },
    competitionFixture: { count: jest.fn().mockResolvedValue(1) },
    competition: { findUnique: jest.fn().mockResolvedValue({ ...COMPETITION, status: 'published' }) },
  } as unknown as PrismaService;
  return { prisma, findMany };
}

// Enough of Prisma's `where` to run usersInContinent() over made-up people. As in SQL, `in` and `notIn` never
// match a null column.
function matches(person: Record<string, unknown>, where: Record<string, unknown>): boolean {
  return Object.entries(where).every(([key, condition]) => {
    if (key === 'OR') return (condition as Record<string, unknown>[]).some((w) => matches(person, w));
    const value = person[key];
    if (condition === null || typeof condition !== 'object') return value === condition;
    const { in: inList, notIn } = condition as { in?: string[]; notIn?: string[] };
    if (value === null) return false;
    return inList ? inList.includes(value as string) : !(notIn as string[]).includes(value as string);
  });
}

describe('the club on a competition result', () => {
  // Founder decision 2026-12-01: a fan club is public on every competition surface, under-18s included.
  it('is the represented club whatever the age, and null only when there is none', () => {
    expect(toResultRow('accuracy', entry(1, { isMinor: true }) as never).club).toEqual(CLUB);
    expect(toResultRow('accuracy', entry(1, { isMinor: false }) as never).club).toEqual(CLUB);
    expect(toResultRow('accuracy', entry(1, { representedClub: null }) as never).club).toBeNull();
  });

  it('is the same on the player page rows and the admin preview', async () => {
    const { prisma } = mock([entry(1, { isMinor: true })]);
    const ranked = await readRankedRows(prisma, COMPETITION, { limit: 50 });
    expect(ranked.items[0].club).toEqual(CLUB);

    const service = new CompetitionResultsService(prisma, {} as CompetitionLifecycleService);
    const preview = await service.preview('c1', { limit: 20 });
    expect(preview.items[0].club).toEqual(CLUB);
  });
});

describe('readRankedRows with a region', () => {
  it('filters in the database exactly as the Overall board does, beside the club and the paging cursor', async () => {
    const { prisma, findMany } = mock();
    await readRankedRows(prisma, COMPETITION, { clubId: 'club-a', region: 'Africa', afterRank: 4, limit: 20 });

    const { where, orderBy, take } = findMany.mock.calls[0][0];
    expect(where.user).toEqual({
      is: { AND: [visibleAuthorWhere()], representedClubId: 'club-a', ...usersInContinent('Africa') },
    });
    expect(where.rank).toEqual({ gt: 4 });
    expect(orderBy).toEqual({ rank: 'asc' });
    expect(take).toBe(21);
  });

  it('adds no country condition without a region', async () => {
    const { prisma, findMany } = mock();
    await readRankedRows(prisma, COMPETITION, { limit: 20 });
    expect(findMany.mock.calls[0][0].where.user).toEqual({ is: { AND: [visibleAuthorWhere()] } });
  });

  it('places a minor by profile country only, and an adult by profile then sign-up country', () => {
    const europe = usersInContinent('Europe') as Record<string, unknown>;
    const person = (isMinor: boolean, profileCountry: string | null, derivedCountry: string | null) => ({
      isMinor,
      profileCountry,
      derivedCountry,
    });
    expect(matches(person(true, 'DE', null), europe)).toBe(true);
    expect(matches(person(true, null, 'GB'), europe)).toBe(false);
    expect(matches(person(true, null, null), europe)).toBe(false);
    expect(matches(person(true, 'NG', 'GB'), europe)).toBe(false);
    expect(matches(person(false, null, 'GB'), europe)).toBe(true);
    expect(matches(person(false, 'NG', 'GB'), europe)).toBe(false);
  });

  it('keeps the stored ranks and returns no continent or country field', async () => {
    const { prisma } = mock([entry(4), entry(7), entry(9)]);
    const page = await readRankedRows(prisma, COMPETITION, { region: 'Europe', limit: 2 });

    expect(page.items.map((r) => [r.rank, r.overallRank])).toEqual([
      [4, 4],
      [7, 7],
    ]);
    expect(page.nextCursor).toBe('7');
    for (const row of page.items) {
      expect(Object.keys(row).filter((k) => /continent|country|region/i.test(k))).toEqual([]);
    }
    // No country column is even read.
    expect(JSON.stringify(RESULT_ENTRY_SELECT)).not.toMatch(/country|continent/i);
  });
});
