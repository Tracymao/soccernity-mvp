import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';
import { LEADERBOARD_MAX_PAGE_SIZE } from '../leaderboard.constants';

// R117 (B-100 / B-052): GET /leaderboard/competitions and /leaderboard/competition-results.
export class CompetitionListQueryDto {
  @IsOptional()
  @IsString()
  cursor?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(LEADERBOARD_MAX_PAGE_SIZE)
  limit?: number;
}

export class CompetitionBoardQueryDto {
  @IsOptional()
  @IsUUID()
  competitionId?: string;

  @IsOptional()
  @IsUUID()
  clubId?: string;

  /** The nextCursor of the previous page (the last rank shown). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  cursor?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(LEADERBOARD_MAX_PAGE_SIZE)
  limit?: number;
}
