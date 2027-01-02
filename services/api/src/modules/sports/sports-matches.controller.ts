import { Controller, Delete, Get, Param, Put, Query, Res, UseGuards, UseInterceptors } from '@nestjs/common';
import { Response } from 'express';
import { CurrentUser } from '../auth/guards/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import { AccessTokenPayload } from '../auth/token/token.types';
import { AnonymousIpLimit, AnonymousIpLimitGuard } from '../../rate-limit/anonymous-ip-limit';
import { SportsCallerContextInterceptor } from '../../sports-data/sports-caller-context';
import { MatchHighlightsParamDto, MatchIdParamDto } from './dto/match-id-param.dto';
import { SPORTS_ANONYMOUS_IP_LIMIT } from './sports.constants';
import { ListFixturesQueryDto } from './dto/list-fixtures-query.dto';
import { ListLiveScoresQueryDto } from './dto/list-live-scores-query.dto';
import { ListRecentResultsQueryDto } from './dto/list-recent-results-query.dto';
import { ListTeamRecentMatchesQueryDto, TeamIdParamDto } from './dto/team-recent-matches.dto';
import { MatchKickoffService } from './match-kickoff.service';
import { SportsService } from './sports.service';

// Build Plan Section 4.6 — the Sports Hub / Highlightly integration. NO GUARD on this controller at
// all — every route here is genuinely public, matching this codebase's already-shipped
// SportsHubPage.tsx (no login gate) and the identical no-guard-at-all precedent blog's
// ArticlesController already established for public content (Build Plan Section 4's own "no auth
// required" line applies the same way here — nothing in Section 4.6 names an auth requirement, and
// live scores/fixtures are exactly the kind of content a logged-out visitor should be able to see).
//
// B-070 (Decision Log #472): THREE reads (live-scores, fixtures, matches/:id) are enriched for a signed-in
// caller with a per-caller `kickoffAlert` flag, via OptionalJwtAuthGuard (the Decision Log #153 / POST
// /posts/:id/view pattern): it never rejects, a missing or invalid token is simply "logged out". Those
// responses therefore differ by caller, so each sets `Vary: Authorization` (res.vary APPENDS, so the CORS
// middleware's Vary: Origin is kept). Checked: there is no response-caching layer in this API (no
// CacheInterceptor or CacheModule, no Cache-Control set by sports), and the Redis keys here are refresh
// locks that gate upstream calls, never cached response bodies. So today one person's flag cannot reach
// another; the Vary header is the safeguard for the day a shared HTTP cache (the planned Cloudflare proxy,
// B-251) sits in front.
//
// W2-D. Every route here that a visitor with no sign-in can reach is limited per client address (SPORTS_ANONYMOUS_IP_LIMIT;
// a signed-in caller is not counted), and SportsCallerContextInterceptor tells the budget guard whether the caller is
// signed in, so that after ANONYMOUS_DAILY_CALL_SHARE of the daily budget is spent only signed-in callers and the app's own
// jobs spend the rest. OptionalJwtAuthGuard never rejects. Every id, date and league reaching a lookup is checked in a DTO
// first (dto/sports-params.ts).
@Controller('sports')
@UseGuards(OptionalJwtAuthGuard, AnonymousIpLimitGuard)
@AnonymousIpLimit(SPORTS_ANONYMOUS_IP_LIMIT)
@UseInterceptors(SportsCallerContextInterceptor)
export class SportsMatchesController {
  constructor(
    private readonly sportsService: SportsService,
    private readonly matchKickoffService: MatchKickoffService,
  ) {}

  @Get('live-scores')
  @UseGuards(OptionalJwtAuthGuard)
  async liveScores(
    @Query() query: ListLiveScoresQueryDto,
    @CurrentUser() user: AccessTokenPayload | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.vary('Authorization');
    return this.sportsService.listLiveScores(query, user?.sub);
  }

  @Get('fixtures')
  @UseGuards(OptionalJwtAuthGuard)
  async fixtures(
    @Query() query: ListFixturesQueryDto,
    @CurrentUser() user: AccessTokenPayload | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.vary('Authorization');
    return this.sportsService.listFixtures(query, user?.sub);
  }

  // Finished matches of the most recent day with any (look back 7 days), DB only. Static path segment, so
  // no clash with ':id'. Same optional-auth shape as the siblings (the kickoff-alert flag is per caller).
  @Get('results/recent')
  @UseGuards(OptionalJwtAuthGuard)
  async recentResults(
    @Query() query: ListRecentResultsQueryDto,
    @CurrentUser() user: AccessTokenPayload | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.vary('Authorization');
    return this.sportsService.listRecentResults(query, user?.sub);
  }

  // Distinct leagues in cached match data with country, logo and rank. No per-caller data, so it is
  // public and cacheable for a few minutes.
  @Get('leagues')
  async leagues(@Res({ passthrough: true }) res: Response) {
    res.setHeader('Cache-Control', 'public, max-age=300');
    return this.sportsService.listLeagues();
  }

  // Deliberately AFTER 'live-scores'/'fixtures' above but that's irrelevant here — those are
  // different static path segments from ':id', so there's no route-ordering hazard the way a
  // literal 'mine'/'search' segment sharing the SAME position as ':id' would create (see e.g.
  // banter.controller.ts's own comment on that exact hazard).
  @Get('matches/:id')
  @UseGuards(OptionalJwtAuthGuard)
  async getById(
    @Param() { id }: MatchIdParamDto,
    @CurrentUser() user: AccessTokenPayload | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.vary('Authorization');
    return this.sportsService.getMatchById(id, user?.sub);
  }

  @Get('matches/:id/stats')
  async getStats(@Param() { id }: MatchIdParamDto) {
    return this.sportsService.getMatchStatistics(id);
  }

  // Per-player box score (Highlightly GET /box-score/{matchId}). Called only from the Match Centre's
  // Statistics tab, so it is never spent on a list view — see sports.service.ts's getMatchBoxScore.
  @Get('matches/:id/box-score')
  async getBoxScore(@Param() { id }: MatchIdParamDto) {
    return this.sportsService.getMatchBoxScore(id);
  }

  @Get('matches/:id/lineups')
  async getLineups(@Param() { id }: MatchIdParamDto) {
    return this.sportsService.getMatchLineups(id);
  }

  @Get('matches/:id/h2h')
  async getH2h(@Param() { id }: MatchIdParamDto) {
    return this.sportsService.getHeadToHead(id);
  }

  // CH-H27: a team's older finished matches, for the H2H tab's "See more". Public, no per-caller data.
  @Get('teams/:teamId/recent-matches')
  async getTeamRecentMatches(@Param() params: TeamIdParamDto, @Query() query: ListTeamRecentMatchesQueryDto) {
    return this.sportsService.getTeamRecentMatches(params.teamId, query);
  }

  // NOT in Section 4.6's own literal endpoint list — a Decision Log candidate flagged in
  // modules/sports/README.md, built to match what the figma-screen-builder "Highlightly data
  // redesign" pass designed (Match Momentum, desktop + mobile).
  @Get('matches/:id/momentum')
  async getMomentum(@Param() { id }: MatchIdParamDto) {
    return this.sportsService.getMatchMomentum(id);
  }

  // Also NOT in Section 4.6's own literal endpoint list — same Decision Log candidate as momentum
  // above. Backs the Figma design's "Live Commentary" section (an automated event feed, explicitly
  // NOT editorial commentary — see that design's own on-screen disclosure, mirrored in this route's
  // own response, never narrated prose).
  @Get('matches/:id/events')
  async getEvents(@Param() { id }: MatchIdParamDto) {
    return this.sportsService.getMatchEvents(id);
  }

  // Section 4.6's own literal path — GET /sports/highlights/:matchId, a top-level segment, not
  // nested under matches/:id.
  @Get('highlights/:matchId')
  async getHighlights(@Param() { matchId }: MatchHighlightsParamDto) {
    return this.sportsService.getHighlights(matchId);
  }

  // sprint-4/match-kickoff-alerts (Decision Log #336 item 2). The one route in this controller that
  // requires a session: a subscription is per-user state, so it can't be served anonymously. JwtAuthGuard
  // ONLY, no GuardianConsentGuard or Under16RestrictionGuard. Founder-confirmed: a subscription
  // produces no visible content, so a restricted-pending minor may subscribe.
  @Put('matches/:id/subscription')
  @UseGuards(JwtAuthGuard)
  async subscribe(@Param() { id }: MatchIdParamDto, @CurrentUser() user: AccessTokenPayload) {
    await this.matchKickoffService.subscribe(user.sub, id);
    return { subscribed: true };
  }

  @Delete('matches/:id/subscription')
  @UseGuards(JwtAuthGuard)
  async unsubscribe(@Param() { id }: MatchIdParamDto, @CurrentUser() user: AccessTokenPayload) {
    await this.matchKickoffService.unsubscribe(user.sub, id);
    return { subscribed: false };
  }
}
