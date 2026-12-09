import { ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { INVITATION_EMAIL_MAX, INVITATION_STATUSES, type InvitationStatus } from '../user-invitations.constants';

export class CreateInvitationsDto {
  // Not validated per element here: a bad address is reported back as `invalid` in the per-address results, and the
  // 500-address limit has its own plain message in the service (a class-validator ArrayMaxSize message cannot carry it).
  @IsArray()
  @ArrayMinSize(1, { message: 'Add at least one email address.' })
  @IsString({ each: true })
  @MaxLength(INVITATION_EMAIL_MAX + 100, { each: true })
  emails!: string[];

  // The admin's attestation that these people asked to hear from Soccernity or expect the invitation. Required true.
  @IsBoolean()
  attested!: boolean;
}

export class ListInvitationsQueryDto {
  @IsOptional()
  @IsIn(INVITATION_STATUSES as unknown as string[])
  status?: InvitationStatus;

  @IsOptional()
  @IsString()
  cursor?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
