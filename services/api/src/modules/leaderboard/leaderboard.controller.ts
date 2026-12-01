import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CompetitionBoardQueryDto, CompetitionListQueryDto } from './dto/competition-board-query.dto';
import { LeaderboardQueryDto } from './dto/leaderboard-query.dto';
import { LeaderboardService } from './leaderboard.service';

// Build Plan Section 4.9 (Leaderboard Service), Sprint 6.
@Controller('leaderboard')
export class LeaderboardController {
  constructor(private readonly leaderboardService: LeaderboardService) {}

  // GET /leaderboard?period=&clubId=&region=&cursor=&limit= — JwtAuthGuard only, no GuardianConsentGuard:
  // reading the board is not a "posting"-class action under Section 5.7, and there is no logged-out view at
  // all (Decision Log #129). The response carries no per-caller field.
  @Get()
  @UseGuards(JwtAuthGuard)
  async list(@Query() query: LeaderboardQueryDto) {
    return this.leaderboardService.getLeaderboard(query);
  }

  // R117 (B-100 / B-052): the Competition tab. Same guard as the board itself.
  @Get('competitions')
  @UseGuards(JwtAuthGuard)
  async competitions(@Query() query: CompetitionListQueryDto) {
    return this.leaderboardService.listCompetitions(query);
  }

  @Get('competition-results')
  @UseGuards(JwtAuthGuard)
  async competitionResults(@Query() query: CompetitionBoardQueryDto) {
    return this.leaderboardService.getCompetitionResults(query);
  }
}
