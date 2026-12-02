import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

// CH-H34 (POST /auth/guardian-consent/reinstate/check).
export class CheckReinstatementDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  reinstatementToken!: string;
}
