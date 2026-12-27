import { Controller, Get, Param, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { SkipGlobalWriteLimit } from '../../rate-limit/global-rate-limit.decorators';
import { CurrentUser } from '../auth/guards/current-user.decorator';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import { AuthRateLimit } from '../auth/rate-limit/auth-rate-limit.decorator';
import { AccessTokenPayload } from '../auth/token/token.types';
import { PublicAreaTeamsQueryDto, PublicTournamentsQueryDto } from './dto/public-tournaments-query.dto';
import { setPublicCache, setSignInDependentCache } from './public-tournament-cache';
import { PublicTournamentsService } from './public-tournaments.service';
import { PUBLIC_TOURNAMENT_RATE_LIMIT } from './tournament.constants';

// TRN-2A. No sign-in is required (the one route that names players only reads the caller if there is one): public to the whole internet, so every rule about what may appear lives in the service. GET
// only. Its own limit is 60 per 60 s per client IP, on top of the global limit (the public-talents shape).
@Controller('public/tournaments')
export class PublicTournamentsController {
  constructor(private readonly tournaments: PublicTournamentsService) {}

  // Every read below sets the public cache policy once the answer is built (see public-tournament-cache.ts).
  @SkipGlobalWriteLimit()
  @AuthRateLimit(PUBLIC_TOURNAMENT_RATE_LIMIT)
  @Get()
  async list(@Query() query: PublicTournamentsQueryDto, @Res({ passthrough: true }) res: Response) {
    const out = await this.tournaments.list(query);
    setPublicCache(res);
    return out;
  }

  @SkipGlobalWriteLimit()
  @AuthRateLimit(PUBLIC_TOURNAMENT_RATE_LIMIT)
  @Get(':id')
  async detail(@Param('id') id: string, @Res({ passthrough: true }) res: Response) {
    const out = await this.tournaments.detail(id);
    setPublicCache(res);
    return out;
  }

  @SkipGlobalWriteLimit()
  @AuthRateLimit(PUBLIC_TOURNAMENT_RATE_LIMIT)
  @Get(':id/areas/:areaId/teams')
  async areaTeams(
    @Param('id') id: string,
    @Param('areaId') areaId: string,
    @Query() query: PublicAreaTeamsQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const out = await this.tournaments.areaTeams(id, areaId, query);
    setPublicCache(res);
    return out;
  }

  // TRN-3A: a team's cleared players by public name, only when the tournament shows player names AND the caller is signed in.
  // OptionalJwtAuthGuard never rejects: a signed-out caller gets the same empty list a switched-off tournament gives. The
  // answer depends on who asks, so it says `Vary: Authorization`, and a signed-in answer is never kept by a shared cache.
  @SkipGlobalWriteLimit()
  @AuthRateLimit(PUBLIC_TOURNAMENT_RATE_LIMIT)
  @UseGuards(OptionalJwtAuthGuard)
  @Get(':id/teams/:teamId/players')
  async teamPlayers(
    @Param('id') id: string,
    @Param('teamId') teamId: string,
    @CurrentUser() user: AccessTokenPayload | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const out = await this.tournaments.teamPlayers(id, teamId, user?.sub);
    setSignInDependentCache(res, user !== undefined);
    return out;
  }
}
