import { IsOptional, IsUUID } from 'class-validator';

// GET /contest/current?clubId= (Decision Log #660). Same validation as GET /leaderboard?clubId=. It narrows
// the response's people lists only; see ContestService.getCurrentContest.
export class CurrentContestQueryDto {
  @IsOptional()
  @IsUUID()
  clubId?: string;
}
