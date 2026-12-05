import { Body, Controller, Delete, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/guards/current-user.decorator';
import { EmailVerifiedGuard } from '../auth/guards/email-verified.guard';
import { GuardianConsentGuard } from '../auth/guards/guardian-consent.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AccessTokenPayload } from '../auth/token/token.types';
import { SubmitTournamentEntryDto } from './dto/tournament-entry.dto';
import { TournamentEntriesService } from './tournament-entries.service';

// TRN-2A. Guards follow the pinned write-route rule (write-route-guards.spec.ts), the same as the roster routes:
// GuardianConsentGuard on every write, EmailVerifiedGuard on the creating form. The submit route also refuses an
// under-18 caller itself (service), with the same plain refusal as every other case.
@Controller('teams/:teamId/tournament-entries')
@UseGuards(JwtAuthGuard)
export class TeamTournamentEntriesController {
  constructor(private readonly entries: TournamentEntriesService) {}

  @Post()
  @UseGuards(GuardianConsentGuard, EmailVerifiedGuard)
  submit(@CurrentUser() user: AccessTokenPayload, @Param('teamId') teamId: string, @Body() dto: SubmitTournamentEntryDto) {
    return this.entries.submit(user.sub, teamId, dto.tournamentId, dto.areaId);
  }

  @Delete(':entryId')
  @HttpCode(204)
  @UseGuards(GuardianConsentGuard)
  async withdraw(
    @CurrentUser() user: AccessTokenPayload,
    @Param('teamId') teamId: string,
    @Param('entryId') entryId: string,
  ): Promise<void> {
    await this.entries.withdraw(user.sub, teamId, entryId);
  }
}

@Controller('users/me/tournament-entries')
export class MyTournamentEntriesController {
  constructor(private readonly entries: TournamentEntriesService) {}

  @Get()
  @UseGuards(JwtAuthGuard)
  mine(@CurrentUser() user: AccessTokenPayload) {
    return this.entries.myEntries(user.sub);
  }
}
