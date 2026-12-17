import { Controller, Get, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import { AnonymousIpLimit, AnonymousIpLimitGuard } from '../../rate-limit/anonymous-ip-limit';
import { SportsCallerContextInterceptor } from '../../sports-data/sports-caller-context';
import { SPORTS_ANONYMOUS_IP_LIMIT } from './sports.constants';
import { GetStandingsQueryDto } from './dto/get-standings-query.dto';
import { SportsService } from './sports.service';

// A separate controller for the one remaining Section 4.6 route — standings is scoped by
// league(+season), not by a single match, so it doesn't naturally belong grouped with
// SportsMatchesController's match-centric routes (mirrors grassroots' own teams/fixtures
// controller split — one controller per literal "what is this resource fundamentally about"
// grouping, not one controller per URL prefix). NO GUARD, same public reasoning as
// SportsMatchesController's own header comment.
// W2-D: the same per-address limit and caller context as SportsMatchesController.
@Controller('sports')
@UseGuards(OptionalJwtAuthGuard, AnonymousIpLimitGuard)
@AnonymousIpLimit(SPORTS_ANONYMOUS_IP_LIMIT)
@UseInterceptors(SportsCallerContextInterceptor)
export class SportsStandingsController {
  constructor(private readonly sportsService: SportsService) {}

  @Get('standings')
  async getStandings(@Query() query: GetStandingsQueryDto) {
    return this.sportsService.getStandings(query);
  }

  // Lives here rather than on SportsMatchesController because top scorers are a per-league resource,
  // not a per-match one. Reuses GetStandingsQueryDto's league/season params verbatim.
  @Get('top-scorers')
  getTopScorers(@Query() query: GetStandingsQueryDto) {
    return this.sportsService.getTopScorers(query);
  }
}
