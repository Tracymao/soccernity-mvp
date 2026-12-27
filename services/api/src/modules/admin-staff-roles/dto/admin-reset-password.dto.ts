import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';
import { ADMIN_PASSWORD_MIN_LENGTH } from '../../admin/admin-password.constants';

// POST /admin/auth/reset-password (TRN-4O1). The new password follows the SAME rule as POST /admin/auth/change-password
// (admin-change-password.dto.ts): a string of at least ADMIN_PASSWORD_MIN_LENGTH (12) characters. Nothing stricter or looser.
export class AdminResetPasswordDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(512)
  token!: string;

  @IsString()
  @MinLength(ADMIN_PASSWORD_MIN_LENGTH)
  newPassword!: string;
}
