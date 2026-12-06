import { Controller, Get, Param, Query } from '@nestjs/common';
import { SkipGlobalWriteLimit } from '../../rate-limit/global-rate-limit.decorators';
import { AuthRateLimit } from '../auth/rate-limit/auth-rate-limit.decorator';
import { PublicAreaTeamsQueryDto, PublicTournamentsQueryDto } from './dto/public-tournaments-query.dto';
import { PublicTournamentsService } from './public-tournaments.service';
import { PUBLIC_TOURNAMENT_RATE_LIMIT } from './tournament.constants';

// TRN-2A. NO auth guard: public to the whole internet, so every rule about what may appear lives in the service. GET
// only. Its own limit is 60 per 60 s per client IP, on top of the global limit (the public-talents shape).
@Controller('public/tournaments')
export class PublicTournamentsController {
  constructor(private readonly tournaments: PublicTournamentsService) {}

  @SkipGlobalWriteLimit()
  @AuthRateLimit(PUBLIC_TOURNAMENT_RATE_LIMIT)
  @Get()
  list(@Query() query: PublicTournamentsQueryDto) {
    return this.tournaments.list(query);
  }

  @SkipGlobalWriteLimit()
  @AuthRateLimit(PUBLIC_TOURNAMENT_RATE_LIMIT)
  @Get(':id')
  detail(@Param('id') id: string) {
    return this.tournaments.detail(id);
  }

  @SkipGlobalWriteLimit()
  @AuthRateLimit(PUBLIC_TOURNAMENT_RATE_LIMIT)
  @Get(':id/areas/:areaId/teams')
  areaTeams(@Param('id') id: string, @Param('areaId') areaId: string, @Query() query: PublicAreaTeamsQueryDto) {
    return this.tournaments.areaTeams(id, areaId, query);
  }

  // TRN-3A: a team's cleared players by public name, only when the tournament shows player names.
  @SkipGlobalWriteLimit()
  @AuthRateLimit(PUBLIC_TOURNAMENT_RATE_LIMIT)
  @Get(':id/teams/:teamId/players')
  teamPlayers(@Param('id') id: string, @Param('teamId') teamId: string) {
    return this.tournaments.teamPlayers(id, teamId);
  }
}
