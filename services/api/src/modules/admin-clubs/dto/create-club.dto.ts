import { IsString, Length } from 'class-validator';
import {
  CLUB_COUNTRY_MAX,
  CLUB_COUNTRY_MIN,
  CLUB_LEAGUE_MAX,
  CLUB_LEAGUE_MIN,
  CLUB_NAME_MAX,
  CLUB_NAME_MIN,
  TidyText,
} from './club-fields';

// POST /admin/clubs. Only these three fields: memberCount, members and logoUrl are never writable here
// (the ValidationPipe is whitelist + forbidNonWhitelisted, so sending one is a 400).
export class CreateClubDto {
  @TidyText()
  @IsString()
  @Length(CLUB_NAME_MIN, CLUB_NAME_MAX)
  name!: string;

  @TidyText()
  @IsString()
  @Length(CLUB_LEAGUE_MIN, CLUB_LEAGUE_MAX)
  league!: string;

  @TidyText()
  @IsString()
  @Length(CLUB_COUNTRY_MIN, CLUB_COUNTRY_MAX)
  country!: string;
}
