import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { GetStandingsQueryDto } from './get-standings-query.dto';
import { ListFixturesQueryDto } from './list-fixtures-query.dto';
import { ListLiveScoresQueryDto } from './list-live-scores-query.dto';
import { MatchHighlightsParamDto, MatchIdParamDto } from './match-id-param.dto';
import {
  MATCH_ID_PATTERN,
  PROVIDER_MATCH_ID_PATTERN,
  isAllowedSportsDate,
  isAllowedSportsSeason,
} from './sports-params';

const TODAY = new Date('2026-12-17T10:00:00Z');

describe('isAllowedSportsDate', () => {
  it('accepts real days inside the range', () => {
    for (const d of ['2015-01-01', '2026-12-17', '2027-12-18', '2024-02-29']) expect(isAllowedSportsDate(d, TODAY)).toBe(true);
  });

  it('refuses days that do not exist, however well formed', () => {
    for (const d of ['2026-02-30', '2026-13-01', '2026-00-10', '2025-02-29', '9999-99-99', '2026-12-32']) {
      expect(isAllowedSportsDate(d, TODAY)).toBe(false);
    }
  });

  it('refuses days outside 2015-01-01 to a year ahead of today', () => {
    for (const d of ['2014-12-31', '1999-01-01', '2027-12-19', '9999-12-31']) expect(isAllowedSportsDate(d, TODAY)).toBe(false);
  });

  it('refuses anything that is not YYYY-MM-DD text', () => {
    for (const d of ['2026-1-1', '20261217', '2026-12-17T00:00', ' 2026-12-17', 20261217, null, undefined]) {
      expect(isAllowedSportsDate(d, TODAY)).toBe(false);
    }
  });
});

describe('isAllowedSportsSeason', () => {
  it('accepts a four-digit year from 2000 to next year', () => {
    for (const s of ['2000', '2026', '2027']) expect(isAllowedSportsSeason(s, TODAY)).toBe(true);
  });
  it('refuses the rest', () => {
    for (const s of ['1999', '2028', '26', '2026-27', 'abcd', '', 2026]) expect(isAllowedSportsSeason(s, TODAY)).toBe(false);
  });
});

describe('id patterns', () => {
  it('stored match ids are short letters, digits, _ and -', () => {
    expect(MATCH_ID_PATTERN.test('1234567')).toBe(true);
    expect(MATCH_ID_PATTERN.test('e2e-match-1_a')).toBe(true);
    for (const bad of ['', 'a b', 'a/b', 'a.b', '%00', 'x'.repeat(65)]) expect(MATCH_ID_PATTERN.test(bad)).toBe(false);
  });
  it('provider match ids are up to 15 digits', () => {
    expect(PROVIDER_MATCH_ID_PATTERN.test('123456789012345')).toBe(true);
    for (const bad of ['', 'abc', '1234567890123456', '12a']) expect(PROVIDER_MATCH_ID_PATTERN.test(bad)).toBe(false);
  });
});

async function errorsFor<T extends object>(cls: new () => T, plain: Record<string, unknown>): Promise<string[]> {
  const errors = await validate(plainToInstance(cls, plain));
  return errors.map((e) => e.property);
}

describe('sports query and param DTOs', () => {
  it('fixtures: a real date and a numeric league pass', async () => {
    expect(await errorsFor(ListFixturesQueryDto, { date: '2026-12-17', league: '133' })).toEqual([]);
  });

  it('fixtures: an impossible date, an old date and a non-numeric or long league are refused', async () => {
    expect(await errorsFor(ListFixturesQueryDto, { date: '2026-02-30' })).toEqual(['date']);
    expect(await errorsFor(ListFixturesQueryDto, { date: '1999-01-01' })).toEqual(['date']);
    expect(await errorsFor(ListFixturesQueryDto, { date: '2026-12-17', league: 'premier-league' })).toEqual(['league']);
    expect(await errorsFor(ListFixturesQueryDto, { date: '2026-12-17', league: '1234567890' })).toEqual(['league']);
  });

  it('live scores: league must be numeric', async () => {
    expect(await errorsFor(ListLiveScoresQueryDto, { league: '133' })).toEqual([]);
    expect(await errorsFor(ListLiveScoresQueryDto, { league: '13 3' })).toEqual(['league']);
  });

  it('standings: league is required and numeric, season is a four-digit year', async () => {
    expect(await errorsFor(GetStandingsQueryDto, { league: '133', season: '2026' })).toEqual([]);
    expect(await errorsFor(GetStandingsQueryDto, { league: '133' })).toEqual([]);
    expect(await errorsFor(GetStandingsQueryDto, { season: '2026' })).toEqual(['league']);
    expect(await errorsFor(GetStandingsQueryDto, { league: 'x', season: '2026' })).toEqual(['league']);
    expect(await errorsFor(GetStandingsQueryDto, { league: '133', season: '20266' })).toEqual(['season']);
  });

  it('match id params', async () => {
    expect(await errorsFor(MatchIdParamDto, { id: '12345' })).toEqual([]);
    expect(await errorsFor(MatchIdParamDto, { id: 'a.b' })).toEqual(['id']);
    expect(await errorsFor(MatchHighlightsParamDto, { matchId: '12345' })).toEqual([]);
    expect(await errorsFor(MatchHighlightsParamDto, { matchId: 'x'.repeat(65) })).toEqual(['matchId']);
  });
});
