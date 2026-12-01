import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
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
  COMPETITION_BRIEF_MAX_LENGTH,
  COMPETITION_CUSTOM_SCORE_MAX,
  COMPETITION_CUSTOM_SCORES_PER_REQUEST,
  COMPETITION_CUSTOM_TEXT_MAX_LENGTH,
  COMPETITION_MAX_ENTRIES_PER_USER,
  COMPETITION_MAX_FIXTURES,
  COMPETITION_MECHANISMS,
  COMPETITION_MIN_ENTRIES_PER_USER,
  COMPETITION_NAME_MAX_LENGTH,
  COMPETITION_STATUSES,
  COMPETITION_TYPES,
  CompetitionMechanism,
  CompetitionStatus,
  CompetitionType,
} from '../../competition/competition.constants';

// There is deliberately no field for money, a prize, or placement points: the global ValidationPipe
// (forbidNonWhitelisted) rejects any of them.

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
// An instant must say its offset, so nothing is ever read as server-local time.
const OFFSET = /T.+(Z|[+-]\d{2}:\d{2})$/;
const OFFSET_MESSAGE = { message: '$property must be an ISO 8601 date-time with Z or an offset' };
/** Optional, but an explicit null is rejected (unlike @IsOptional). */
const Omittable = () => ValidateIf((_object, value) => value !== undefined);

export class CreateCompetitionDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(COMPETITION_NAME_MAX_LENGTH)
  name!: string;

  @IsIn(COMPETITION_TYPES)
  type!: CompetitionType;

  @Omittable()
  @IsIn(COMPETITION_MECHANISMS)
  mechanism?: CompetitionMechanism;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(COMPETITION_CUSTOM_TEXT_MAX_LENGTH)
  customScoringText?: string | null;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(COMPETITION_BRIEF_MAX_LENGTH)
  entryBrief!: string;

  @IsISO8601({ strict: true })
  @Matches(OFFSET, OFFSET_MESSAGE)
  opensAt!: string;

  @IsISO8601({ strict: true })
  @Matches(OFFSET, OFFSET_MESSAGE)
  closesAt!: string;

  @Omittable()
  @IsISO8601({ strict: true })
  @Matches(OFFSET, OFFSET_MESSAGE)
  votingClosesAt?: string;

  @Omittable()
  @IsInt()
  @Min(COMPETITION_MIN_ENTRIES_PER_USER)
  @Max(COMPETITION_MAX_ENTRIES_PER_USER)
  maxEntriesPerUser?: number;

  @Omittable()
  @IsBoolean()
  leaderboardVisible?: boolean;
}

export class UpdateCompetitionDto {
  @Omittable()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(COMPETITION_NAME_MAX_LENGTH)
  name?: string;

  @Omittable()
  @IsIn(COMPETITION_TYPES)
  type?: CompetitionType;

  @Omittable()
  @IsIn(COMPETITION_MECHANISMS)
  mechanism?: CompetitionMechanism;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(COMPETITION_CUSTOM_TEXT_MAX_LENGTH)
  customScoringText?: string | null;

  @Omittable()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(COMPETITION_BRIEF_MAX_LENGTH)
  entryBrief?: string;

  @Omittable()
  @IsISO8601({ strict: true })
  @Matches(OFFSET, OFFSET_MESSAGE)
  opensAt?: string;

  @Omittable()
  @IsISO8601({ strict: true })
  @Matches(OFFSET, OFFSET_MESSAGE)
  closesAt?: string;

  @Omittable()
  @IsISO8601({ strict: true })
  @Matches(OFFSET, OFFSET_MESSAGE)
  votingClosesAt?: string;

  @Omittable()
  @IsInt()
  @Min(COMPETITION_MIN_ENTRIES_PER_USER)
  @Max(COMPETITION_MAX_ENTRIES_PER_USER)
  maxEntriesPerUser?: number;

  @Omittable()
  @IsBoolean()
  leaderboardVisible?: boolean;
}

export class AttachFixturesDto {
  // The Sports Hub's public match id (MatchData.externalRef), as GET /sports/fixtures returns it.
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(COMPETITION_MAX_FIXTURES)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @MaxLength(100, { each: true })
  matchIds!: string[];
}

export class ListCompetitionsQueryDto {
  @IsOptional()
  @IsIn(COMPETITION_STATUSES)
  status?: CompetitionStatus;

  @IsOptional()
  @IsIn(COMPETITION_TYPES)
  type?: CompetitionType;

  @IsOptional()
  @IsString()
  cursor?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}

export class CustomScoreDto {
  @IsUUID()
  entryId!: string;

  @IsInt()
  @Min(0)
  @Max(COMPETITION_CUSTOM_SCORE_MAX)
  score!: number;
}

export class SetCustomScoresDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(COMPETITION_CUSTOM_SCORES_PER_REQUEST)
  @ArrayUnique((s: CustomScoreDto) => s?.entryId)
  @ValidateNested({ each: true })
  @Type(() => CustomScoreDto)
  scores!: CustomScoreDto[];
}

export class CompetitionResultsQueryDto {
  /** The nextCursor of the previous page. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  cursor?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}
