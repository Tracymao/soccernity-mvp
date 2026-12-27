import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { IsSafeEmail } from '../../../email-address/safe-email';
import { ADMIN_PASSWORD_MIN_LENGTH } from '../../admin/admin-password.constants';
import { ADMIN_USER_ROLES, AdminUserRole } from '../admin-staff-roles.constants';

// POST /admin/staff — superadmin-only. Provisions a new AdminUser
// (Decision Log #191: previously direct-DB-insert only).
//
// `temporaryPassword` is OPTIONAL. Omitted -> the service generates a
// random one and returns it exactly once in the response. Supplied ->
// at least ADMIN_PASSWORD_MIN_LENGTH (12) characters and at most 128, the
// same minimum change-password and reset-password apply to staff. (A
// generated one is 16 characters.)
export class CreateAdminStaffDto {
  @IsSafeEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  fullName!: string;

  @IsIn(ADMIN_USER_ROLES)
  role!: AdminUserRole;

  @IsOptional()
  @IsString()
  @MinLength(ADMIN_PASSWORD_MIN_LENGTH)
  @MaxLength(128)
  temporaryPassword?: string;
}
