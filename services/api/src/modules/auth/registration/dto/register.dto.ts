import { Type } from 'class-transformer';
import { IsDateString, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength, ValidateNested } from 'class-validator';
import { IsSafeEmail } from '../../../../email-address/safe-email';
import { GuardianDetailsDto } from './guardian-details.dto';

// Build Plan Section 4.1 (POST /auth/register) and Section 3 (User entity
// fields this maps onto). `guardian` is only required when the declared
// dateOfBirth makes the registrant a minor — that's a cross-field rule
// depending on computed age, so it's enforced in RegistrationService
// rather than as a static @IsOptional()/@IsNotEmpty() pair here.
export class RegisterDto {
  @IsSafeEmail()
  email!: string;

  // Build Plan Section 5.7 doesn't set a minimum password length; 8
  // characters is a conventional floor pending any stricter policy —
  // argon2id (PasswordService) does the actual hashing regardless of
  // input strength.
  @IsString()
  @MinLength(8)
  password!: string;

  @IsString()
  @MinLength(1)
  displayName!: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsDateString()
  dateOfBirth!: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => GuardianDetailsDto)
  guardian?: GuardianDetailsDto;

  // Sprint 2 / sprint-2/auto-join-on-signup — Build Plan Section 6's
  // Sprint 2 line called for "club fan pages ... with auto-join on
  // signup" but PR #58 (club pages themselves) shipped with no
  // club-selection field anywhere in RegisterDto, flagged there as an
  // open gap. Optional, matching ClubPage.id's real `@id
  // @default(uuid())` type (schema.prisma) — omitting this field
  // entirely is the "no club for now" path, not a special sentinel
  // value. See RegistrationService.register()'s handling of this field
  // for the club-existence-before-user-creation ordering this requires.
  @IsOptional()
  @IsUUID()
  clubId?: string;

  // The SELF-DECLARED country of residence, ISO-3166 alpha-2 ("US", "NG",
  // ...; "ZZ" = another country). Declared at the Age Gate (Decision Log #367/
  // #368) and REQUIRED for every registrant since apps/web's Age Gate always
  // sends it (B-073, FC1). Stored on User.declaredCountry for audit only: B-025
  // made the IP-DERIVED country authoritative, so this value can never loosen a
  // safeguarding decision -- typing a non-US code does not avoid card
  // verification. Case-insensitive on input. A request without it is a 400
  // (RegisterDto validation, before any user or guardian row exists).
  @Matches(/^[A-Za-z]{2}$/, { message: 'countryCode must be a 2-letter ISO country code' })
  countryCode!: string;

  // sprint-6/user-invitations (Decision Log #865): the token from a `/signup?invite=` link. Optional and never read by any
  // sign-up rule (age gate, guardian consent, verification). It is accepted so the form can send what the link carried;
  // acceptance is matched on the VERIFIED email, so a person who changed the address on the form is simply not matched.
  @IsOptional()
  @IsString()
  @MaxLength(200)
  inviteToken?: string;
}
