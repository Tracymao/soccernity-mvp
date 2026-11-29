import { Type } from 'class-transformer';
import { IsInt, IsOptional, Matches, Max, MaxLength, Min } from 'class-validator';
import { TEAM_RECENT_MAX_LIMIT, TEAM_RECENT_MAX_MATCHES } from '../sports.constants';

// GET /sports/teams/:teamId/recent-matches?offset=&limit=&exclude= — public (CH-H27).
// `teamId` and the excluded match ids are the provider's own numeric ids.
export class TeamIdParamDto {
  @Matches(/^\d{1,15}$/, { message: 'teamId must be a number' })
  teamId!: string;
}

export class ListTeamRecentMatchesQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(TEAM_RECENT_MAX_MATCHES)
  offset?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(TEAM_RECENT_MAX_LIMIT)
  limit?: number;

  // Comma separated match ids the caller already shows.
  @IsOptional()
  @MaxLength(400)
  @Matches(/^\d{1,15}(,\d{1,15})*$/, { message: 'exclude must be comma separated numbers' })
  exclude?: string;
}
