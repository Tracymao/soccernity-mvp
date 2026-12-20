import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/guards/current-user.decorator';
import { GuardianConsentGuard } from '../auth/guards/guardian-consent.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AccessTokenPayload } from '../auth/token/token.types';
import { CreateFixtureDto } from './dto/create-fixture.dto';
import { ListFixturesQueryDto } from './dto/list-fixtures-query.dto';
import { LogResultDto } from './dto/log-result.dto';
import { UpdateFixtureStatusDto } from './dto/update-fixture-status.dto';
import { GrassrootsService } from './grassroots.service';
import { EmailVerifiedGuard } from '../auth/guards/email-verified.guard';

// Build Plan Section 4.5 (Grassroots Records Service) — the /fixtures
// routes, including PATCH /fixtures/:id/status (Decision Log #254) and the
// "first write is final" POST /fixtures/:id/result (Decision Log #255).
// See grassroots/README.md for the permission matrix and status machine.
@Controller('fixtures')
export class GrassrootsFixturesController {
  constructor(private readonly grassroots: GrassrootsService) {}

  // POST /fixtures. JwtAuthGuard + GuardianConsentGuard (same "posting"-
  // class reasoning as POST /teams). Authz: the caller must be the
  // creator of teamA -> else 403. Team existence (404) is settled before
  // the authz check.
  @Post()
  @UseGuards(JwtAuthGuard, GuardianConsentGuard, EmailVerifiedGuard)
  async create(@CurrentUser() user: AccessTokenPayload, @Body() dto: CreateFixtureDto) {
    return this.grassroots.createFixture(user.sub, dto);
  }

  // GET /fixtures/waiting. The fixtures waiting for the caller to accept (the second team is one they organise).
  // JwtAuthGuard only, like the other reads. Declared before GET /fixtures/:id so "waiting" is not read as an id.
  // Never a 403 or 404: a caller with nothing waiting gets an empty page.
  @Get('waiting')
  @UseGuards(JwtAuthGuard)
  async listWaiting(@CurrentUser() user: AccessTokenPayload, @Query() query: ListFixturesQueryDto) {
    return this.grassroots.listFixturesWaitingForMe(user.sub, query);
  }

  // GET /fixtures/:id. JwtAuthGuard only. 404 for a non-existent id.
  // Includes status, both teams (minimal shape), and result if present.
  @Get(':id')
  @UseGuards(JwtAuthGuard)
  async getById(@Param('id') id: string) {
    return this.grassroots.getFixtureById(id);
  }

  // POST /fixtures/:id/accept. The organiser of the fixture's registered opponent (teamB) accepts it; until then the
  // fixture cannot be started or have a result logged, and is not listed on that team's page. Same guards as the
  // other fixture writes. Authz: the creator of teamB -> else 403.
  @Post(':id/accept')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard, GuardianConsentGuard, EmailVerifiedGuard)
  async accept(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string) {
    return this.grassroots.acceptFixture(user.sub, id);
  }

  // POST /fixtures/:id/cancel. Either team's organiser opts out of an accepted fixture that has not started; the
  // status becomes `cancelled` and the other organiser is told. Same guards as the other fixture writes. Authz: the
  // creator of either team -> else 403. Already cancelled is a harmless 200; waiting, live or full_time is a 409 (a waiting
  // fixture is declined by the opposing organiser or withdrawn by the creating one, see below).
  @Post(':id/cancel')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard, GuardianConsentGuard, EmailVerifiedGuard)
  async cancel(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string) {
    return this.grassroots.cancelFixture(user.sub, id);
  }

  // POST /fixtures/:id/decline. The organiser of the fixture's registered opponent (teamB) turns down a fixture that
  // is still waiting for them; it is removed for both teams. Same guards and the same refusals as accept; 409 once the
  // fixture is accepted, started or finished. 204 with no body on success.
  @Post(':id/decline')
  @HttpCode(204)
  @UseGuards(JwtAuthGuard, GuardianConsentGuard, EmailVerifiedGuard)
  async decline(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string): Promise<void> {
    await this.grassroots.declineFixture(user.sub, id);
  }

  // POST /fixtures/:id/withdraw. The organiser of the CREATING team (teamA) takes back a fixture that is still waiting for the
  // registered opponent to accept it; it is removed for both teams and the opposing organiser is told. Same guards as
  // decline; 404 missing, 403 not teamA's organiser, 409 once the fixture is accepted, started or finished, or when it has no
  // registered opponent (the existing cancel applies then). 204 with no body on success.
  @Post(':id/withdraw')
  @HttpCode(204)
  @UseGuards(JwtAuthGuard, GuardianConsentGuard, EmailVerifiedGuard)
  async withdraw(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string): Promise<void> {
    await this.grassroots.withdrawFixture(user.sub, id);
  }

  // POST /fixtures/:id/result. JwtAuthGuard + GuardianConsentGuard.
  // Authz: the caller must be the creator of EITHER team -> else 403.
  // Accepted only while the fixture is "scheduled" or "live" (else 409).
  // "First write is final": a second submission for the same fixture is a
  // 409, never an overwrite — enforced inside an interactive transaction
  // and backed by Result.fixtureId @unique (P2002 -> the same 409). On
  // success the fixture moves to "full_time".
  //
  // HttpCode(200): the response is the updated fixture (with its new
  // result), not a bare "created" — matching the 200-with-resulting-state
  // convention like/join/leave use rather than a 201.
  @Post(':id/result')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard, GuardianConsentGuard, EmailVerifiedGuard)
  async logResult(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') id: string,
    @Body() dto: LogResultDto,
  ) {
    return this.grassroots.logResult(user.sub, id, dto);
  }

  // PATCH /fixtures/:id/status — Decision Log #254. JwtAuthGuard +
  // GuardianConsentGuard. Authz: either team's creator -> else 403. Body
  // `{ status: 'live' | 'full_time' }`. The legal machine (scheduled ->
  // live, live -> full_time; everything else 409) is enforced server-side
  // in GrassrootsService.updateFixtureStatus. Returns the updated fixture.
  @Patch(':id/status')
  @UseGuards(JwtAuthGuard, GuardianConsentGuard, EmailVerifiedGuard)
  async updateStatus(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') id: string,
    @Body() dto: UpdateFixtureStatusDto,
  ) {
    return this.grassroots.updateFixtureStatus(user.sub, id, dto);
  }
}
