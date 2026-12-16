import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { CLUB_COUNTRY_MAX, CLUB_LEAGUE_MAX, CLUB_NAME_MAX, TidyText } from './club-fields';

export const ADMIN_CLUBS_DEFAULT_PAGE_SIZE = 20;
export const ADMIN_CLUBS_MAX_PAGE_SIZE = 50;

export const ADMIN_CLUB_STATUS_FILTERS = ['all', 'active', 'disabled'] as const;
export type AdminClubStatusFilter = (typeof ADMIN_CLUB_STATUS_FILTERS)[number];

export class ListAdminClubsQueryDto {
  @IsOptional()
  @IsString()
  cursor?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(ADMIN_CLUBS_MAX_PAGE_SIZE)
  limit?: number;

  // Name search, case and accent insensitive (club-name-search.ts). Blank means no search.
  @IsOptional()
  @TidyText()
  @IsString()
  @MaxLength(CLUB_NAME_MAX)
  q?: string;

  // Exact match, case insensitive.
  @IsOptional()
  @TidyText()
  @IsString()
  @MaxLength(CLUB_COUNTRY_MAX)
  country?: string;

  @IsOptional()
  @TidyText()
  @IsString()
  @MaxLength(CLUB_LEAGUE_MAX)
  league?: string;
  // CH-H57. 'all' (the default when absent), 'active' (enabled clubs only) or 'disabled'.
  @IsOptional()
  @IsIn(ADMIN_CLUB_STATUS_FILTERS)
  status?: AdminClubStatusFilter;
}
