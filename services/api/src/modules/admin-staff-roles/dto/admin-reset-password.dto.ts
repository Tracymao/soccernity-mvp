import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

// POST /admin/auth/reset-password (TRN-4O1). The new password follows the SAME rule as POST /admin/auth/change-password
// (admin-change-password.dto.ts re-exports the user DTO: a string of at least 8 characters). Nothing stricter or looser.
export class AdminResetPasswordDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(512)
  token!: string;

  @IsString()
  @MinLength(8)
  newPassword!: string;
}
