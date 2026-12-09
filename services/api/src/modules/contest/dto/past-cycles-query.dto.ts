import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, Max, Min } from 'class-validator';

export const PAST_CYCLES_DEFAULT_LIMIT = 12;
export const PAST_CYCLES_MAX_LIMIT = 24;

// GET /contest/cycles (CH-H53, Decision Log #862): ended contests, newest first. The cursor is the month ("YYYY-MM")
// of the last item of the previous page.
export class PastCyclesQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(PAST_CYCLES_MAX_LIMIT)
  limit?: number = PAST_CYCLES_DEFAULT_LIMIT;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  cursor?: string;
}
