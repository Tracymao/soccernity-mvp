import { IsOptional } from 'class-validator';
import { IsAllowedSportsSeason, IsLeagueId } from './sports-params';

// GET /sports/standings?league=&season= — NO AUTH REQUIRED (Section 4.6's own literal contract
// names only `league`; `season` is an additional, optional param this integration genuinely needs
// — Highlightly's own /standings endpoint requires both leagueId AND season. See
// sports.service.ts's `resolveStandingsSeason` for what happens when `season` is omitted: it
// defaults to whatever season is already cached for that league, falling back to a computed
// current-year guess only if nothing is cached yet at all — flagged as a Decision Log candidate in
// modules/sports/README.md, not silently invented.
export class GetStandingsQueryDto {
  @IsLeagueId()
  league!: string;

  @IsOptional()
  @IsAllowedSportsSeason()
  season?: string;
}
