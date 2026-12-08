import { IsOptional, IsString, Length } from 'class-validator';
import {
  CLUB_COUNTRY_MAX,
  CLUB_COUNTRY_MIN,
  CLUB_LEAGUE_MAX,
  CLUB_LEAGUE_MIN,
  CLUB_NAME_MAX,
  CLUB_NAME_MIN,
  TidyText,
} from './club-fields';

// PATCH /admin/clubs/:id: any subset of the three fields (the service refuses an empty body).
export class UpdateClubDto {
  @IsOptional()
  @TidyText()
  @IsString()
  @Length(CLUB_NAME_MIN, CLUB_NAME_MAX)
  name?: string;

  @IsOptional()
  @TidyText()
  @IsString()
  @Length(CLUB_LEAGUE_MIN, CLUB_LEAGUE_MAX)
  league?: string;

  @IsOptional()
  @TidyText()
  @IsString()
  @Length(CLUB_COUNTRY_MIN, CLUB_COUNTRY_MAX)
  country?: string;
}
