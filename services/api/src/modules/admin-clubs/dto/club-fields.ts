import { Transform } from 'class-transformer';

// R131. ClubPage.name is a plain String and league / country are plain nullable Strings (schema.prisma): no column
// limit, so these are the API's own limits (founder brief 2026-12-08).
export const CLUB_NAME_MIN = 2;
export const CLUB_NAME_MAX = 80;
export const CLUB_LEAGUE_MIN = 2;
export const CLUB_LEAGUE_MAX = 80;
export const CLUB_COUNTRY_MIN = 2;
export const CLUB_COUNTRY_MAX = 60;

/** Trim and collapse every run of white space to one space. Anything that is not a string is left for the validator. */
export function tidyText(value: unknown): unknown {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : value;
}

export const TidyText = () => Transform(({ value }) => tidyText(value));
