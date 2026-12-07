import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { MATCH_GROUP_LABEL_MAX_LENGTH, MATCH_VENUE_MAX_LENGTH } from '../tournament-match.constants';
import { MAX_STAGE_ENTRIES, SCHEDULE_INTERVAL_BOUNDS, SCHEDULE_SLOTS_PER_VENUE_BOUNDS, SCHEDULE_VENUES_MAX, SEED_MAX_LENGTH } from '../tournament-stage.constants';

// TRN-4B. Shape and length only. What needs the database (is this area in this tournament, are those teams eligible) is the service's job.

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class PairingDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  homeEntryId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  awayEntryId!: string;
}

export class GenerateFixturesDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  areaId?: string;

  @IsOptional()
  @IsBoolean()
  preview?: boolean;

  /** Reproduces a random draw. Plain text; the draw that made it stores it in the audit note. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(SEED_MAX_LENGTH)
  seed?: string;

  /** Delete this stage-area's matches first, but only if none has a result, a team sheet or a dispute. */
  @IsOptional()
  @IsBoolean()
  replace?: boolean;

  /** Manual seeding only: the round-1 pairings of a knockout, in bracket order. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_STAGE_ENTRIES)
  @ValidateNested({ each: true })
  @Type(() => PairingDto)
  pairings?: PairingDto[];
}

export class GenerateAllFixturesDto {
  @IsOptional()
  @IsBoolean()
  preview?: boolean;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(SEED_MAX_LENGTH)
  seed?: string;

  @IsOptional()
  @IsBoolean()
  replace?: boolean;
}

export class ScheduleMatchesDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  stageId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  areaId?: string;

  /** The wall-clock time at the ground, in the tournament's own timezone, with no offset: 2027-03-14T10:00 */
  @Transform(trim)
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?$/, { message: 'startsAt must be a local time like 2027-03-14T10:00, in the tournament’s timezone, with no offset' })
  startsAt!: string;

  @Type(() => Number)
  @IsInt()
  @Min(SCHEDULE_INTERVAL_BOUNDS.min)
  @Max(SCHEDULE_INTERVAL_BOUNDS.max)
  intervalMinutes!: number;

  /** One venue. `venues` takes several. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(MATCH_VENUE_MAX_LENGTH)
  venueName?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(SCHEDULE_VENUES_MAX)
  @IsString({ each: true })
  @MaxLength(MATCH_VENUE_MAX_LENGTH, { each: true })
  venues?: string[];

  /** How many matches a venue holds at once. Default 1. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(SCHEDULE_SLOTS_PER_VENUE_BOUNDS.min)
  @Max(SCHEDULE_SLOTS_PER_VENUE_BOUNDS.max)
  slotsPerVenue?: number;

  @IsOptional()
  @IsBoolean()
  preview?: boolean;
}

export class ProgressionDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  areaId?: string;

  @IsBoolean()
  preview!: boolean;
}

export class StandingOrderDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  areaId?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(MATCH_GROUP_LABEL_MAX_LENGTH)
  group?: string;

  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(MAX_STAGE_ENTRIES)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  entryIds!: string[];
}

export class StandingsQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  areaId?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(MATCH_GROUP_LABEL_MAX_LENGTH)
  group?: string;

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

export class BracketQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  areaId?: string;
}
