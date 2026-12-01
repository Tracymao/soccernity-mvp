import { IsIn, IsOptional } from 'class-validator';
import { Continent, CONTINENTS } from '../../../continents/continents';

// GET /contest/current?region= (Decision Log #662). Same validation as GET /leaderboard?region=. It narrows
// the response's people lists only; see ContestService.getCurrentContest.
export class CurrentContestQueryDto {
  @IsOptional()
  @IsIn(CONTINENTS)
  region?: Continent;
}
