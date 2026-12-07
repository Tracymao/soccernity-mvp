import { Body, Controller, Get, HttpCode, Param, Post, Put, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/guards/current-user.decorator';
import { GuardianConsentGuard } from '../auth/guards/guardian-consent.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AccessTokenPayload } from '../auth/token/token.types';
import { DisputeResultDto, TeamSheetDto } from './dto/tournament-match.dto';
import { TournamentMatchesService } from './tournament-matches.service';

// TRN-4A, stage 5. The organiser's match routes. Guards follow the pinned write-route rule (write-route-guards.spec.ts):
// GuardianConsentGuard on every write. The caller must also be the team's own adult organiser (service); the same plain
// 404 answers every other case. Writes also fall under the global write rate limit, like the other manager routes.
@Controller('teams/:teamId/tournament-entries/:entryId/matches')
@UseGuards(JwtAuthGuard)
export class TournamentMatchesController {
  constructor(private readonly matches: TournamentMatchesService) {}

  @Get()
  list(@CurrentUser() user: AccessTokenPayload, @Param('teamId') teamId: string, @Param('entryId') entryId: string) {
    return this.matches.list(user.sub, teamId, entryId);
  }

  @Get(':matchId/team-sheet')
  getSheet(
    @CurrentUser() user: AccessTokenPayload,
    @Param('teamId') teamId: string,
    @Param('entryId') entryId: string,
    @Param('matchId') matchId: string,
  ) {
    return this.matches.getSheet(user.sub, teamId, entryId, matchId);
  }

  @Put(':matchId/team-sheet')
  @UseGuards(GuardianConsentGuard)
  setSheet(
    @CurrentUser() user: AccessTokenPayload,
    @Param('teamId') teamId: string,
    @Param('entryId') entryId: string,
    @Param('matchId') matchId: string,
    @Body() dto: TeamSheetDto,
  ) {
    return this.matches.setSheet(user.sub, teamId, entryId, matchId, dto);
  }

  @Post(':matchId/dispute')
  @HttpCode(200)
  @UseGuards(GuardianConsentGuard)
  dispute(
    @CurrentUser() user: AccessTokenPayload,
    @Param('teamId') teamId: string,
    @Param('entryId') entryId: string,
    @Param('matchId') matchId: string,
    @Body() dto: DisputeResultDto,
  ) {
    return this.matches.dispute(user.sub, teamId, entryId, matchId, dto);
  }
}
