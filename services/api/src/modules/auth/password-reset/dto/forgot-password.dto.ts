import {  } from 'class-validator';
import { IsSafeEmail } from '../../../../email-address/safe-email';

// Build Plan Section 4.1 (POST /auth/forgot-password). Validated by
// main.ts's global ValidationPipe (added in PR B6) like every other auth
// DTO — see ../../registration/dto/register.dto.ts for the same pattern.
export class ForgotPasswordDto {
  @IsSafeEmail()
  email!: string;
}
