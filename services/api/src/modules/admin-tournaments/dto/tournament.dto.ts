import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  AREAS_PER_REQUEST_MAX,
  DECISION_NOTE_MAX_LENGTH,
  MAX_MAX_AGE_YEARS,
  MAX_STAGES_PER_TOURNAMENT,
  MIN_MAX_AGE_YEARS,
  TOURNAMENT_AREA_LABEL_MAX_LENGTH,
  TOURNAMENT_AREA_NAME_MAX_LENGTH,
  TOURNAMENT_ENTRY_STATUSES,
  TOURNAMENT_NAME_MAX_LENGTH,
  TOURNAMENT_REGION_MAX_LENGTH,
  TOURNAMENT_STAGE_FORMATS,
  TOURNAMENT_STAGE_NAME_MAX_LENGTH,
  TOURNAMENT_STAGE_SCOPES,
  TOURNAMENT_STATUSES,
  TournamentEntryStatus,
  TournamentStageFormat,
  TournamentStageScope,
  TournamentStatus,
} from '../../tournaments/tournament.constants';
import {
  DISPUTE_WINDOW_HOURS_BOUNDS,
  TEAM_SHEET_CLOSES_MINUTES_BOUNDS,
  TEAM_SHEET_MAX_BOUNDS,
} from '../../tournaments/tournament-match.constants';
import { STAGE_LEGS, STAGE_SEEDING_MODES, STAGE_SETTING_BOUNDS, TIE_BREAK_CODES } from '../../tournaments/tournament-stage.constants';

// Country, timezone, the start date's place on the calendar and the duplicate-name rules are checked in the service
// (they need the country list, the tournament's own timezone and the rows already stored). These classes check shape
// and length only.

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
/** Optional, but an explicit null is rejected (unlike @IsOptional). */
const Omittable = () => ValidateIf((_object, value) => value !== undefined);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MESSAGE = { message: '$property must be a date in the form YYYY-MM-DD' };

export class TournamentStageInputDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(TOURNAMENT_STAGE_NAME_MAX_LENGTH)
  name!: string;

  @IsIn(TOURNAMENT_STAGE_SCOPES)
  scope!: TournamentStageScope;

  @IsIn(TOURNAMENT_STAGE_FORMATS)
  format!: TournamentStageFormat;
}

export class CreateTournamentDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(TOURNAMENT_NAME_MAX_LENGTH)
  name!: string;

  @Transform(trim)
  @IsString()
  @Matches(/^[A-Za-z]{2}$/, { message: 'country must be a two-letter country code' })
  country!: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(TOURNAMENT_REGION_MAX_LENGTH)
  regionName?: string | null;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  timezone!: string;

  @Omittable()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(TOURNAMENT_AREA_LABEL_MAX_LENGTH)
  areaLabel?: string;

  @IsInt()
  @Min(MIN_MAX_AGE_YEARS)
  @Max(MAX_MAX_AGE_YEARS)
  maxAgeYears!: number;

  @Omittable()
  @IsString()
  @Matches(DAY, DAY_MESSAGE)
  startDate?: string;

  @Omittable()
  @IsArray()
  @ArrayMaxSize(AREAS_PER_REQUEST_MAX)
  @IsString({ each: true })
  @Transform(({ value }) => (Array.isArray(value) ? value.map((v) => (typeof v === 'string' ? v.trim() : v)) : value))
  @IsNotEmpty({ each: true })
  @MaxLength(TOURNAMENT_AREA_NAME_MAX_LENGTH, { each: true })
  areas?: string[];

  @Omittable()
  @IsArray()
  @ArrayMaxSize(MAX_STAGES_PER_TOURNAMENT)
  @ValidateNested({ each: true })
  @Type(() => TournamentStageInputDto)
  stages?: TournamentStageInputDto[];
}

// TRN-4F1. The body of POST admin/tournaments/:id/finish. It may be empty. `acknowledgeOpenMatches` must be the boolean true
// to finish while matches are still scheduled, postponed or waiting for a confirmation; anything else is a refusal.
export class FinishTournamentDto {
  @Omittable()
  @IsBoolean()
  acknowledgeOpenMatches?: boolean;
}

export class UpdateTournamentDto {
  @Omittable()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(TOURNAMENT_NAME_MAX_LENGTH)
  name?: string;

  @Omittable()
  @Transform(trim)
  @IsString()
  @Matches(/^[A-Za-z]{2}$/, { message: 'country must be a two-letter country code' })
  country?: string;

  /** null or an empty string clears it. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(TOURNAMENT_REGION_MAX_LENGTH)
  regionName?: string | null;

  @Omittable()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  timezone?: string;

  @Omittable()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(TOURNAMENT_AREA_LABEL_MAX_LENGTH)
  areaLabel?: string;

  @Omittable()
  @IsInt()
  @Min(MIN_MAX_AGE_YEARS)
  @Max(MAX_MAX_AGE_YEARS)
  maxAgeYears?: number;

  @Omittable()
  @IsString()
  @Matches(DAY, DAY_MESSAGE)
  startDate?: string;

  // TRN-4A (Decision Log #795, DEFAULT, founder-veto-able). Superadmin only (the service refuses anyone else). null clears the
  // setting ("no limit" or "feature off"). Not editable once the tournament is finished or cancelled (the route's existing rule).
  @IsOptional()
  @IsInt()
  @Min(TEAM_SHEET_MAX_BOUNDS.min)
  @Max(TEAM_SHEET_MAX_BOUNDS.max)
  teamSheetMax?: number | null;

  @IsOptional()
  @IsInt()
  @Min(TEAM_SHEET_CLOSES_MINUTES_BOUNDS.min)
  @Max(TEAM_SHEET_CLOSES_MINUTES_BOUNDS.max)
  teamSheetClosesMinutesBefore?: number | null;

  @IsOptional()
  @IsInt()
  @Min(DISPUTE_WINDOW_HOURS_BOUNDS.min)
  @Max(DISPUTE_WINDOW_HOURS_BOUNDS.max)
  disputeWindowHours?: number | null;

  // TRN-4B (DEFAULT, founder-veto-able). Superadmin only. false = a withdrawn team stays in the tables; true = it is hidden.
  @Omittable()
  @IsBoolean()
  excludeWithdrawnFromTables?: boolean;
}

export class ListTournamentsQueryDto {
  @IsOptional()
  @IsIn(TOURNAMENT_STATUSES)
  status?: TournamentStatus;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Matches(/^[A-Z]{2}$/)
  country?: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  cursor?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}

export class AddAreasDto {
  // One name or a list (bulk paste). A single string is treated as a list of one.
  @Transform(({ value }) => {
    if (value === undefined || value === null) return value;
    return (Array.isArray(value) ? value : [value]).map((v: unknown) => (typeof v === 'string' ? v.trim() : v));
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(AREAS_PER_REQUEST_MAX)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @MaxLength(TOURNAMENT_AREA_NAME_MAX_LENGTH, { each: true })
  names!: string[];
}

export class UpdateAreaDto {
  @Omittable()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(TOURNAMENT_AREA_NAME_MAX_LENGTH)
  name?: string;

  /** The place in the list, counted from 0. The other areas move to make room. */
  @Omittable()
  @IsInt()
  @Min(0)
  position?: number;
}

export class CreateStageDto extends TournamentStageInputDto {
  @Omittable()
  @IsInt()
  @Min(0)
  position?: number;
}

export class UpdateStageDto {
  @Omittable()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(TOURNAMENT_STAGE_NAME_MAX_LENGTH)
  name?: string;

  @Omittable()
  @IsIn(TOURNAMENT_STAGE_SCOPES)
  scope?: TournamentStageScope;

  @Omittable()
  @IsIn(TOURNAMENT_STAGE_FORMATS)
  format?: TournamentStageFormat;

  @Omittable()
  @IsInt()
  @Min(0)
  position?: number;

  // TRN-4B stage settings. Superadmin only (the service refuses anyone else); null clears one back to its default in
  // tournament-stage.constants.ts. Which of them a format accepts is checked in the service.

  @IsOptional()
  @IsInt()
  @Min(STAGE_SETTING_BOUNDS.groupCount.min)
  @Max(STAGE_SETTING_BOUNDS.groupCount.max)
  groupCount?: number | null;

  @IsOptional()
  @IsInt()
  @Min(STAGE_SETTING_BOUNDS.groupSize.min)
  @Max(STAGE_SETTING_BOUNDS.groupSize.max)
  groupSize?: number | null;

  @IsOptional()
  @IsInt()
  @Min(STAGE_SETTING_BOUNDS.qualifiersPerGroup.min)
  @Max(STAGE_SETTING_BOUNDS.qualifiersPerGroup.max)
  qualifiersPerGroup?: number | null;

  @IsOptional()
  @IsInt()
  @Min(STAGE_SETTING_BOUNDS.bestRunnersUp.min)
  @Max(STAGE_SETTING_BOUNDS.bestRunnersUp.max)
  bestRunnersUp?: number | null;

  @IsOptional()
  @IsInt()
  @Min(STAGE_SETTING_BOUNDS.qualifiersPerArea.min)
  @Max(STAGE_SETTING_BOUNDS.qualifiersPerArea.max)
  qualifiersPerArea?: number | null;

  @IsOptional()
  @IsInt()
  @Min(STAGE_SETTING_BOUNDS.points.min)
  @Max(STAGE_SETTING_BOUNDS.points.max)
  pointsWin?: number | null;

  @IsOptional()
  @IsInt()
  @Min(STAGE_SETTING_BOUNDS.points.min)
  @Max(STAGE_SETTING_BOUNDS.points.max)
  pointsDraw?: number | null;

  @IsOptional()
  @IsInt()
  @Min(STAGE_SETTING_BOUNDS.points.min)
  @Max(STAGE_SETTING_BOUNDS.points.max)
  pointsLoss?: number | null;

  @IsOptional()
  @IsInt()
  @Min(STAGE_SETTING_BOUNDS.walkoverScore.min)
  @Max(STAGE_SETTING_BOUNDS.walkoverScore.max)
  walkoverScore?: number | null;

  @IsOptional()
  @IsInt()
  @Min(STAGE_SETTING_BOUNDS.matchLengthMinutes.min)
  @Max(STAGE_SETTING_BOUNDS.matchLengthMinutes.max)
  matchLengthMinutes?: number | null;

  @IsOptional()
  @IsIn(STAGE_LEGS)
  legs?: number | null;

  @IsOptional()
  @IsIn(STAGE_SEEDING_MODES)
  seedingMode?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(TIE_BREAK_CODES.length)
  @IsString({ each: true })
  tieBreakers?: string[] | null;
}

export class ListEntriesQueryDto {
  @IsOptional()
  @IsUUID()
  areaId?: string;

  @IsOptional()
  @IsIn(TOURNAMENT_ENTRY_STATUSES)
  status?: TournamentEntryStatus;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  cursor?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class RejectEntryDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(DECISION_NOTE_MAX_LENGTH)
  decisionNote?: string;
}

// ---- TRN-3A: age-proof review ----

export class ListAgeProofsQueryDto {
  // Default 'submitted' (the queue). A decided proof stays listed with its outcome; its file is already gone.
  @IsOptional()
  @IsIn(['submitted', 'approved', 'rejected'])
  status?: 'submitted' | 'approved' | 'rejected';

  @IsOptional()
  @IsUUID()
  tournamentId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  cursor?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
