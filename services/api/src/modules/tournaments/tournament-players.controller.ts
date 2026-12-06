import { Body, Controller, Delete, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { SkipGlobalWriteLimit } from '../../rate-limit/global-rate-limit.decorators';
import { GuardianWithdrawalRateLimit } from '../auth/guardian-consent/guardian-withdrawal-throttle';
import { CurrentUser } from '../auth/guards/current-user.decorator';
import { EmailVerifiedGuard } from '../auth/guards/email-verified.guard';
import { GuardianConsentGuard } from '../auth/guards/guardian-consent.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AccessTokenPayload } from '../auth/token/token.types';
import { AddTournamentPlayerDto } from './dto/tournament-player.dto';
import { TournamentPlayersService } from './tournament-players.service';

// TRN-3A. The organiser's player routes. Guards follow the pinned write-route rule (write-route-guards.spec.ts), the same
// as the roster routes: GuardianConsentGuard on every write (a restricted-pending account is blocked everywhere in this
// phase), EmailVerifiedGuard on the creating forms. The caller must also be the team's own organiser (service).
@Controller('teams/:teamId/tournament-entries/:entryId/players')
@UseGuards(JwtAuthGuard)
export class TournamentPlayersController {
  constructor(private readonly players: TournamentPlayersService) {}

  @Get()
  list(@CurrentUser() user: AccessTokenPayload, @Param('teamId') teamId: string, @Param('entryId') entryId: string) {
    return this.players.list(user.sub, teamId, entryId);
  }

  @Post()
  @UseGuards(GuardianConsentGuard, EmailVerifiedGuard)
  add(
    @CurrentUser() user: AccessTokenPayload,
    @Param('teamId') teamId: string,
    @Param('entryId') entryId: string,
    @Body() dto: AddTournamentPlayerDto,
  ) {
    return this.players.add(user.sub, teamId, entryId, dto);
  }

  @Delete(':playerId')
  @HttpCode(204)
  @UseGuards(GuardianConsentGuard)
  async remove(
    @CurrentUser() user: AccessTokenPayload,
    @Param('teamId') teamId: string,
    @Param('entryId') entryId: string,
    @Param('playerId') playerId: string,
  ): Promise<void> {
    await this.players.remove(user.sub, teamId, entryId, playerId);
  }

  // Asks the guardian again; the old link dies. Throttled like the roster's resend (5 per 15 minutes).
  @Post(':playerId/resend-consent')
  @HttpCode(200)
  @SkipGlobalWriteLimit()
  @GuardianWithdrawalRateLimit()
  @UseGuards(GuardianConsentGuard, EmailVerifiedGuard)
  resendConsent(
    @CurrentUser() user: AccessTokenPayload,
    @Param('teamId') teamId: string,
    @Param('entryId') entryId: string,
    @Param('playerId') playerId: string,
  ) {
    return this.players.resendConsent(user.sub, teamId, entryId, playerId);
  }
}
