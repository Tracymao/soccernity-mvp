import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator';
import { PUBLIC_TOURNAMENT_STATUSES } from '../tournament.constants';

// TRN-2D1. `limit` and `cursor` page the public lists. There is deliberately no @Max on `limit`: a limit above the
// server's own cap is clamped by the service, not refused, so a client may ask for "as many as you allow".
export class PublicPageQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(400)
  cursor?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number;
}

export class PublicTournamentsQueryDto extends PublicPageQueryDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Matches(/^[A-Z]{2}$/)
  country?: string;

  // A draft or cancelled tournament is never public, so asking for one is refused, not answered with an empty list.
  @IsOptional()
  @IsIn(PUBLIC_TOURNAMENT_STATUSES)
  status?: (typeof PUBLIC_TOURNAMENT_STATUSES)[number];
}

export class PublicAreaTeamsQueryDto extends PublicPageQueryDto {}

// TRN-4A: the public match list. `status` takes the PUBLIC words only (never "disputed"). As elsewhere, a `limit` above the
// server cap is clamped, not refused.
export class PublicMatchesQueryDto extends PublicPageQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  stageId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  areaId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  teamId?: string;

  @IsOptional()
  @IsIn(['scheduled', 'postponed', 'cancelled', 'finished'])
  status?: 'scheduled' | 'postponed' | 'cancelled' | 'finished';
}
