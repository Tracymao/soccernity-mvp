import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/guards/current-user.decorator';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import { AccessTokenPayload } from '../auth/token/token.types';
import { TrendingQueryDto } from './dto/trending-query.dto';
import { TRENDING_DEFAULT_LIMIT, TRENDING_MAX_LIMIT } from './trending.constants';
import { TrendingService } from './trending.service';

// Build Plan Section 4.7 — GET /trending. Genuinely public, NO guard at
// all — same "no login gate for a basic query" precedent as
// SearchController / ArticlesController / Section 4.6's Sports Hub
// routes (see search.module.ts's own header comment). See
// search/README.md's "Trending topics" section for the full design.
@Controller('trending')
export class TrendingController {
  constructor(private readonly trendingService: TrendingService) {}

  // Still public. A valid token only tells the service the caller is signed in: a caller with no sign-in gets topics
  // counted from adults' posts only.
  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  async getTrending(@Query() query: TrendingQueryDto, @CurrentUser() user?: AccessTokenPayload) {
    const limit = Math.min(query.limit ?? TRENDING_DEFAULT_LIMIT, TRENDING_MAX_LIMIT);
    return this.trendingService.getTrending(limit, undefined, !user);
  }
}
