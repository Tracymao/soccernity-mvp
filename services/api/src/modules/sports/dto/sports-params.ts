import { registerDecorator, ValidationOptions } from 'class-validator';
import { Matches } from 'class-validator';

// Every value a visitor can send to a sports route that ends up in a cache key, a database lookup or a call to the paid
// provider is checked here first, so the set of things a visitor can ask the provider about stays small.

// The earliest and latest day /sports/fixtures will look up: from 2015-01-01 to a year ahead of today.
export const SPORTS_EARLIEST_DATE = '2015-01-01';
export const SPORTS_DATE_DAYS_AHEAD = 366;
// The earliest season, and how many years past the current one are allowed.
export const SPORTS_EARLIEST_SEASON = 2000;

/** A real calendar day, YYYY-MM-DD, inside the allowed range. `today` is injectable for tests. */
export function isAllowedSportsDate(value: unknown, today: Date = new Date()): boolean {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) return false;
  const latest = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + SPORTS_DATE_DAYS_AHEAD);
  return parsed.getTime() >= Date.parse(`${SPORTS_EARLIEST_DATE}T00:00:00.000Z`) && parsed.getTime() <= latest;
}

/** A four-digit season from 2000 to next year. */
export function isAllowedSportsSeason(value: unknown, today: Date = new Date()): boolean {
  if (typeof value !== 'string' || !/^\d{4}$/.test(value)) return false;
  const year = Number(value);
  return year >= SPORTS_EARLIEST_SEASON && year <= today.getUTCFullYear() + 1;
}

export function IsAllowedSportsDate(options?: ValidationOptions) {
  return (target: object, propertyName: string) =>
    registerDecorator({
      name: 'isAllowedSportsDate',
      target: target.constructor,
      propertyName,
      options: {
        message: 'date must be a real day (YYYY-MM-DD) between 2015-01-01 and a year from today',
        ...options,
      },
      validator: { validate: (value: unknown) => isAllowedSportsDate(value) },
    });
}

export function IsAllowedSportsSeason(options?: ValidationOptions) {
  return (target: object, propertyName: string) =>
    registerDecorator({
      name: 'isAllowedSportsSeason',
      target: target.constructor,
      propertyName,
      options: { message: 'season must be a four-digit year from 2000 to next year', ...options },
      validator: { validate: (value: unknown) => isAllowedSportsSeason(value) },
    });
}

/** A league id: digits only, at most nine of them. */
export const LEAGUE_ID_PATTERN = /^\d{1,9}$/;
export const IsLeagueId = () => Matches(LEAGUE_ID_PATTERN, { message: 'league must be a number' });

/** A match id as stored: letters, digits, '_' and '-', at most 64. (The provider's own ids are numbers; see getMatchById.) */
export const MATCH_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
/** The provider's match ids. Only these are ever looked up upstream. */
export const PROVIDER_MATCH_ID_PATTERN = /^\d{1,15}$/;
