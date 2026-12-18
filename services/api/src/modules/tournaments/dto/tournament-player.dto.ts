import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';
import {
  AGE_PROOF_NOTE_MAX_LENGTH,
  AGE_PROOF_REJECT_REASONS,
  AGE_PROOF_SUSPECTED_REASON_MAX_LENGTH,
  AgeProofRejectReason,
  EMERGENCY_NAME_MAX_LENGTH,
  EMERGENCY_PHONE_MAX_LENGTH,
  EMERGENCY_RELATIONSHIP_MAX_LENGTH,
  GUARDIAN_PHONE_MAX_LENGTH,
  PHONE_SHAPE,
} from '../tournament-player.constants';

// Shape and length only. Nothing here knows who the person is, how old they are or what country they are in.

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const PHONE_MESSAGE = { message: '$property must look like a phone number' };

/** The emergency contact. A name, a relationship and a phone, all required. No medical details are collected. */
export class EmergencyContactDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(EMERGENCY_NAME_MAX_LENGTH)
  emergencyName!: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(EMERGENCY_RELATIONSHIP_MAX_LENGTH)
  emergencyRelationship!: string;

  // Shape only: no country is assumed.
  @Transform(trim)
  @IsString()
  @MaxLength(EMERGENCY_PHONE_MAX_LENGTH)
  @Matches(PHONE_SHAPE, PHONE_MESSAGE)
  emergencyPhone!: string;
}

export class AddTournamentPlayerDto {
  @IsUUID()
  userId!: string;

  // Optional, typed by the organiser for a minor. Stored, never returned by any route in phase 3.
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(GUARDIAN_PHONE_MAX_LENGTH)
  @Matches(PHONE_SHAPE, PHONE_MESSAGE)
  guardianPhone?: string;
}

/** A public guardian route's credential: the single-use token from the email. */
export class ConsentTokenDto {
  @IsString()
  @MaxLength(300)
  token!: string;
}

/** Asking for the withdraw link to be sent again: the registration it is for (the id part of any link already sent). */
export class WithdrawLinkRequestDto {
  @IsUUID()
  registrationId!: string;
}

export class GuardianApproveDto extends EmergencyContactDto {
  @IsString()
  @MaxLength(300)
  token!: string;
}

// ---- admin ----

export class RejectAgeProofDto {
  @IsIn(AGE_PROOF_REJECT_REASONS)
  reason!: AgeProofRejectReason;

  // Read by staff only; never shown to the player.
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(AGE_PROOF_NOTE_MAX_LENGTH)
  note?: string;
}

/** POST /admin/tournaments/age-proofs/:playerId/suspected-illegal. Staff only: never shown to the player, never in an audit note. */
export class SuspectedIllegalAgeProofDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(AGE_PROOF_SUSPECTED_REASON_MAX_LENGTH)
  reason!: string;
}

export class SetPlayerNamesDto {
  @IsBoolean()
  enabled!: boolean;
}
