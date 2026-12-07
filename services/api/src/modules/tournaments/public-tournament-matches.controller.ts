import { Controller, Get, Param, Query } from '@nestjs/common';
import { SkipGlobalWriteLimit } from '../../rate-limit/global-rate-limit.decorators';
import { AuthRateLimit } from '../auth/rate-limit/auth-rate-limit.decorator';
import { PublicMatchesQueryDto } from './dto/public-tournaments-query.dto';
import { PublicTournamentMatchesService } from './public-tournament-matches.service';
import { PUBLIC_TOURNAMENT_RATE_LIMIT } from './tournament.constants';

// TRN-4A, stage 7. NO auth guard: public to the whole internet, so every rule about what may appear lives in the service.
// GET only, with the same limit as the other public tournament reads (60 per 60 s per client IP).
@Controller('public/tournaments/:id/matches')
export class PublicTournamentMatchesController {
  constructor(private readonly matches: PublicTournamentMatchesService) {}

  @SkipGlobalWriteLimit()
  @AuthRateLimit(PUBLIC_TOURNAMENT_RATE_LIMIT)
  @Get()
  list(@Param('id') id: string, @Query() query: PublicMatchesQueryDto) {
    return this.matches.list(id, query);
  }

  @SkipGlobalWriteLimit()
  @AuthRateLimit(PUBLIC_TOURNAMENT_RATE_LIMIT)
  @Get(':matchId')
  detail(@Param('id') id: string, @Param('matchId') matchId: string) {
    return this.matches.detail(id, matchId);
  }
}
