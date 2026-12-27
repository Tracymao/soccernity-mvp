import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  MATCH_GROUP_LABEL_MAX_LENGTH,
  MATCH_NOTE_MAX_LENGTH,
  MATCH_ROUND_LABEL_MAX_LENGTH,
  MATCH_SLOT_MAX_LENGTH,
  MATCH_VENUE_MAX_LENGTH,
  MAX_GOALS_PER_MATCH,
  MAX_MATCH_NUMBER,
  MAX_MATCH_ROUND,
  MAX_SHIRT_NUMBER,
  MIN_SHIRT_NUMBER,
  TOURNAMENT_MATCH_RESULT_TYPES,
  TOURNAMENT_MATCH_STATUSES,
  TournamentMatchResultType,
  TournamentMatchStatus,
} from '../tournament-match.constants';

// TRN-4A. Shape and length only. Everything that needs the database (is this stage in this tournament, is this team
// approved in that area, may this match still change) is the service's job.

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
/** An empty or whitespace-only string means "clear it". */
const blankToNull = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() || null : value);
/** Optional and null is allowed (null clears the value). */
const Nullable = () => IsOptional();
/** Optional, but an explicit null is refused (unlike IsOptional, which lets null through to the database as a 500). */
const Omittable = () => ValidateIf((_object, value) => value !== undefined);

// ---------- Team sheet (the manager's route and the coordinator's) ----------

export class TeamSheetPlayerDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  tournamentPlayerId!: string;

  @Nullable()
  @IsInt()
  @Min(MIN_SHIRT_NUMBER)
  @Max(MAX_SHIRT_NUMBER)
  shirtNumber?: number | null;
}

export class TeamSheetDto {
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => TeamSheetPlayerDto)
  players!: TeamSheetPlayerDto[];
}

export class DisputeResultDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(MATCH_NOTE_MAX_LENGTH)
  note!: string;
}

/** Why the coordinator needs the emergency contact. Required: it is written to the admin action log with the reveal. */
export class RevealContactDto {
  @Transform(trim)
  @IsString()
  @MinLength(5)
  @MaxLength(MATCH_NOTE_MAX_LENGTH)
  reason!: string;
}

// ---------- Result (the one route that enters or corrects one) ----------

export class MatchGoalDto {
  /** The side that is credited with the goal. For an own goal, the side that benefits. */
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  entryId!: string;

  @Nullable()
  @IsString()
  @MaxLength(64)
  tournamentPlayerId?: string | null;

  @IsOptional()
  @IsBoolean()
  ownGoal?: boolean;

  @Nullable()
  @IsInt()
  @Min(0)
  minute?: number | null;
}

export class MatchResultDto {
  @IsIn(TOURNAMENT_MATCH_RESULT_TYPES)
  resultType!: TournamentMatchResultType;

  // The value checks (0 to 99, penalties rules) are in tournament-match-result.ts so the one rule is in one place.
  @Nullable()
  homeScore?: number | null;
  @Nullable()
  awayScore?: number | null;
  @Nullable()
  homePenalties?: number | null;
  @Nullable()
  awayPenalties?: number | null;

  @Nullable()
  @IsString()
  @MaxLength(64)
  walkoverWinnerEntryId?: string | null;

  @Nullable()
  @IsArray()
  @ArrayMaxSize(MAX_GOALS_PER_MATCH)
  @ValidateNested({ each: true })
  @Type(() => MatchGoalDto)
  goals?: MatchGoalDto[] | null;
}

export class ResolveDisputeDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(MATCH_NOTE_MAX_LENGTH)
  resolutionNote!: string;

  /** With a result: the corrected (or the same) result is entered. Without: the original result stands and is confirmed. */
  @IsOptional()
  @ValidateNested()
  @Type(() => MatchResultDto)
  result?: MatchResultDto;
}

// ---------- Match fields ----------

class MatchFieldsDto {
  @Nullable()
  @IsISO8601({ strict: true })
  scheduledAt?: string | null;

  @Nullable()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(MATCH_VENUE_MAX_LENGTH)
  venueName?: string | null;

  @Nullable()
  @IsInt()
  @Min(0)
  @Max(MAX_MATCH_ROUND)
  round?: number | null;

  @Nullable()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(MATCH_ROUND_LABEL_MAX_LENGTH)
  roundLabel?: string | null;

  @Nullable()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(MATCH_GROUP_LABEL_MAX_LENGTH)
  groupLabel?: string | null;

  @Nullable()
  @IsInt()
  @Min(1)
  @Max(MAX_MATCH_NUMBER)
  matchNumber?: number | null;

  @Nullable()
  @IsString()
  @MaxLength(64)
  homeEntryId?: string | null;

  @Nullable()
  @IsString()
  @MaxLength(64)
  awayEntryId?: string | null;

  @Nullable()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(MATCH_SLOT_MAX_LENGTH)
  homeSlot?: string | null;

  @Nullable()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(MATCH_SLOT_MAX_LENGTH)
  awaySlot?: string | null;
}

export class CreateMatchDto extends MatchFieldsDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  stageId!: string;

  /** Required for a per_area stage; must be left out for an overall stage. */
  @Nullable()
  @IsString()
  @MaxLength(64)
  areaId?: string | null;

  /** Whether the match must produce a winner (a draw needs penalties). Default false. A null is a 400. */
  @Omittable()
  @IsBoolean()
  mustHaveWinner?: boolean;
}

export class UpdateMatchDto extends MatchFieldsDto {
  @Omittable()
  @IsBoolean()
  mustHaveWinner?: boolean;
}

export class CancelMatchDto {
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(MATCH_NOTE_MAX_LENGTH)
  note?: string | null;
}

export class RescheduleMatchDto {
  @IsISO8601({ strict: true })
  scheduledAt!: string;
}

export class PublishStageMatchesDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  stageId!: string;

  @Nullable()
  @IsString()
  @MaxLength(64)
  areaId?: string | null;
}

export class ListMatchesQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  stageId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  areaId?: string;

  @IsOptional()
  @IsIn(TOURNAMENT_MATCH_STATUSES)
  status?: TournamentMatchStatus;

  @IsOptional()
  @IsISO8601({ strict: true })
  from?: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  to?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  entryId?: string;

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
