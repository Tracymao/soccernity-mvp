import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

// POST /users/me/data-export. The password re-confirms that the person at the keyboard is the account holder (the
// same re-entry change-password, deactivate and delete require). Not length-limited here: it is only compared.
export class RequestDataExportDto {
  @IsString()
  @IsNotEmpty()
  password!: string;

  // Required (by a coded 403 two_factor_required) only when the account has two-factor on: a current authenticator code
  // or an unused backup code. An account without two-factor never sends it.
  @IsOptional()
  @IsString()
  @MaxLength(64)
  twoFactorCode?: string;
}
