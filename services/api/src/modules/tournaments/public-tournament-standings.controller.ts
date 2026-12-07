import { Controller, Get, Param, Query } from '@nestjs/common';
import { SkipGlobalWriteLimit } from '../../rate-limit/global-rate-limit.decorators';
import { AuthRateLimit } from '../auth/rate-limit/auth-rate-limit.decorator';
import { BracketQueryDto, StandingsQueryDto } from './dto/tournament-fixtures.dto';
import { PublicTournamentStandingsService } from './public-tournament-standings.service';
import { PUBLIC_TOURNAMENT_RATE_LIMIT } from './tournament.constants';

// TRN-4B. NO auth guard: public to the whole internet, so every rule about what may appear lives in the service. GET only, with the
// same limit as the other public tournament reads.
@Controller('public/tournaments/:id/stages/:stageId')
export class PublicTournamentStandingsController {
  constructor(private readonly service: PublicTournamentStandingsService) {}

  @SkipGlobalWriteLimit()
  @AuthRateLimit(PUBLIC_TOURNAMENT_RATE_LIMIT)
  @Get('standings')
  standings(@Param('id') id: string, @Param('stageId') stageId: string, @Query() query: StandingsQueryDto) {
    return this.service.standingsFor(id, stageId, query);
  }

  @SkipGlobalWriteLimit()
  @AuthRateLimit(PUBLIC_TOURNAMENT_RATE_LIMIT)
  @Get('bracket')
  bracket(@Param('id') id: string, @Param('stageId') stageId: string, @Query() query: BracketQueryDto) {
    return this.service.bracket(id, stageId, query);
  }
}
