import { IsString, MinLength } from 'class-validator';
import { ADMIN_PASSWORD_MIN_LENGTH } from '../admin-password.constants';

// POST /admin/auth/change-password. Its own DTO, NOT the user-facing ChangePasswordDto: a staff password must be at least
// ADMIN_PASSWORD_MIN_LENGTH (12) characters, where a platform user's is 8, and the user rule must not move with it.
// `currentPassword` carries no length rule (an existing password shorter than 12 must still be accepted as the current one).
export class AdminChangePasswordDto {
  @IsString()
  currentPassword!: string;

  @IsString()
  @MinLength(ADMIN_PASSWORD_MIN_LENGTH)
  newPassword!: string;
}
