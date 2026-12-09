import { IsOptional, IsString, MaxLength } from 'class-validator';

// GET ?token= . Optional and unbounded-looking input is still capped; a missing or wrong token is the one generic answer.
export class TokenQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(700)
  token?: string;
}

export class TokenBodyDto {
  @IsOptional()
  @IsString()
  @MaxLength(700)
  token?: string;
}
