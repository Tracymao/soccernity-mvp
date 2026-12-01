import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/guards/current-user.decorator';
import { AccessTokenPayload } from '../auth/token/token.types';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CompetitionBoardQueryDto, CompetitionListQueryDto } from './dto/competition-board-query.dto';
import { LeaderboardQueryDto } from './dto/leaderboard-query.dto';
import { LeaderboardService } from './leaderboard.service';

// Build Plan Section 4.9 (Leaderboard Service), Sprint 6.
@Controller('leaderboard')
export class LeaderboardController {
  constructor(private readonly leaderboardService: LeaderboardService) {}

  // GET /leaderboard?period=&cursor=&limit= — JwtAuthGuard only, no
  // GuardianConsentGuard: reading the board is not a "posting"-class
  // action under Section 5.7, and there is no logged-out view at all
  // (Decision Log #129), matching the guard style
  // apps/web's LeaderboardPage.tsx already assumes. No @CurrentUser() —
  // the response carries no per-caller field (unlike GET /posts/feed);
  // see leaderboard.service.ts's own comment.
  @Get()
  @UseGuards(JwtAuthGuard)
  async list(@CurrentUser() user: AccessTokenPayload, @Query() query: LeaderboardQueryDto) {
    return this.leaderboardService.getLeaderboard(user.sub, query);
  }

  // R117 (B-100 / B-052): the Competition tab. Same guard as the board itself.
  @Get('competitions')
  @UseGuards(JwtAuthGuard)
  async competitions(@Query() query: CompetitionListQueryDto) {
    return this.leaderboardService.listCompetitions(query);
  }

  @Get('competition-results')
  @UseGuards(JwtAuthGuard)
  async competitionResults(@CurrentUser() user: AccessTokenPayload, @Query() query: CompetitionBoardQueryDto) {
    return this.leaderboardService.getCompetitionResults(user.sub, query);
  }
}
