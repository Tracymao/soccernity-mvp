import { IsIn, IsOptional, IsString, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { ROSTER_POSITIONS, RosterPosition } from '../roster.constants';

export class InviteMemberDto {
  @IsString()
  @MinLength(3)
  @MaxLength(31)
  username!: string;
}

export class ListMembersQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(400)
  cursor?: string;
}

export class SetPositionDto {
  // Present, and either one of the allowed positions or an explicit null (clear it).
  @ValidateIf((_, value) => value !== null)
  @IsIn(ROSTER_POSITIONS)
  position!: RosterPosition | null;
}

export class GuardianRosterDecisionDto {
  @IsString()
  @MaxLength(200)
  token!: string;

  @IsIn(['approve', 'cancel'])
  decision!: 'approve' | 'cancel';
}
