import { IsBoolean, IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export const HEADLINE_MAX = 80;
export const SPONSOR_MAX = 60;
const SLOT_TYPES = ['organic', 'editor_pick', 'sponsored'] as const;

export class SetWeekSourceDto {
  @IsIn(['community', 'contest'])
  source!: 'community' | 'contest';
}

export class AddSlateItemDto {
  @IsUUID()
  postId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(HEADLINE_MAX)
  headline!: string;

  @IsOptional()
  @IsIn(SLOT_TYPES)
  slotType?: (typeof SLOT_TYPES)[number];

  @IsOptional()
  @IsString()
  @MaxLength(SPONSOR_MAX)
  sponsorName?: string;

  @IsOptional()
  @IsBoolean()
  checked?: boolean;
}

export class UpdateSlateItemDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(HEADLINE_MAX)
  headline?: string;

  @IsOptional()
  @IsIn(SLOT_TYPES)
  slotType?: (typeof SLOT_TYPES)[number];

  @IsOptional()
  @IsString()
  @MaxLength(SPONSOR_MAX)
  sponsorName?: string;
}

export class MoveSlateItemDto {
  @IsIn(['up', 'down'])
  direction!: 'up' | 'down';
}

export class PublishWeekDto {
  @IsBoolean()
  checked!: boolean;
}

export class SetFeatureOnHomeDto {
  @IsBoolean()
  enabled!: boolean;
}

export class GuardianFeatureDecisionDto {
  @IsString()
  @MaxLength(200)
  token!: string;

  @IsIn(['approve', 'decline'])
  decision!: 'approve' | 'decline';
}
