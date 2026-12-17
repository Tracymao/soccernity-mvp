import { Transform } from 'class-transformer';
import { IsIn, IsString, MinLength } from 'class-validator';
import { IsSafeEmail } from '../../../../email-address/safe-email';
import { GUARDIAN_RELATIONSHIPS, GuardianRelationship } from '../constants/guardian-relationship.constants';
import { IsRelationshipOther, normaliseRelationshipOtherInput } from './relationship-other.validator';

// Build Plan Section 8.3, step 2 ("Guardian-details capture"): guardian
// name, email and relationship to the minor, captured before account
// creation completes for any declared-under-18 registrant.
export class GuardianDetailsDto {
  @IsString()
  @MinLength(1)
  name!: string;

  @IsSafeEmail()
  email!: string;

  @IsIn(GUARDIAN_RELATIONSHIPS)
  relationship!: GuardianRelationship;

  // CH-H41: the relationship in the minor's own words, required when
  // relationship is 'Other' and refused otherwise (see relationship-other
  // .validator.ts). Stored as `Other: <text>` in Guardian.relationship via
  // buildStoredGuardianRelationship. No IsOptional-skipping: the validator
  // itself decides when absence is fine.
  @Transform(normaliseRelationshipOtherInput)
  @IsRelationshipOther()
  relationshipOther?: string;
}
