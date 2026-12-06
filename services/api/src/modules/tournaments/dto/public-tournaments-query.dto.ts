import { Transform } from 'class-transformer';
import { IsIn, IsOptional, Matches } from 'class-validator';
import { PUBLIC_TOURNAMENT_STATUSES } from '../tournament.constants';

export class PublicTournamentsQueryDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Matches(/^[A-Z]{2}$/)
  country?: string;

  // A draft or cancelled tournament is never public, so asking for one is refused, not answered with an empty list.
  @IsOptional()
  @IsIn(PUBLIC_TOURNAMENT_STATUSES)
  status?: (typeof PUBLIC_TOURNAMENT_STATUSES)[number];
}
