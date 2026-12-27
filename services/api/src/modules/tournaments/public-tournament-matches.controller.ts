import { Controller, Get, Param, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { SkipGlobalWriteLimit } from '../../rate-limit/global-rate-limit.decorators';
import { CurrentUser } from '../auth/guards/current-user.decorator';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import { AuthRateLimit } from '../auth/rate-limit/auth-rate-limit.decorator';
import { AccessTokenPayload } from '../auth/token/token.types';
import { PublicMatchesQueryDto } from './dto/public-tournaments-query.dto';
import { setPublicCache, setSignInDependentCache } from './public-tournament-cache';
import { PublicTournamentMatchesService } from './public-tournament-matches.service';
import { PUBLIC_TOURNAMENT_RATE_LIMIT } from './tournament.constants';

// TRN-4A, stage 7. No sign-in is required (the match page reads the caller if there is one, for player names): public to the
// whole internet, so every rule about what may appear lives in the service. GET only, with the same limit as the other public
// tournament reads (60 per 60 s per client IP).
@Controller('public/tournaments/:id/matches')
export class PublicTournamentMatchesController {
  constructor(private readonly matches: PublicTournamentMatchesService) {}

  @SkipGlobalWriteLimit()
  @AuthRateLimit(PUBLIC_TOURNAMENT_RATE_LIMIT)
  @Get()
  async list(@Param('id') id: string, @Query() query: PublicMatchesQueryDto, @Res({ passthrough: true }) res: Response) {
    const out = await this.matches.list(id, query);
    setPublicCache(res);
    return out;
  }

  // The team sheets and scorers carry player names, which are for signed-in visitors only: the answer depends on who asks.
  @SkipGlobalWriteLimit()
  @AuthRateLimit(PUBLIC_TOURNAMENT_RATE_LIMIT)
  @UseGuards(OptionalJwtAuthGuard)
  @Get(':matchId')
  async detail(
    @Param('id') id: string,
    @Param('matchId') matchId: string,
    @CurrentUser() user: AccessTokenPayload | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const out = await this.matches.detail(id, matchId, user?.sub);
    setSignInDependentCache(res, user !== undefined);
    return out;
  }
}
