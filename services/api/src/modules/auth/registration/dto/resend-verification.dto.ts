import { IsSafeEmail } from '../../../../email-address/safe-email';

// B-128 (POST /auth/resend-verification-email). Validated by the controller's
// ValidationPipe like every other auth DTO.
export class ResendVerificationDto {
  @IsSafeEmail()
  email!: string;
}
