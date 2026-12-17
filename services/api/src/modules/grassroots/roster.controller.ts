import { Body, Controller, Delete, Get, Headers, HttpCode, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { SkipGlobalWriteLimit } from '../../rate-limit/global-rate-limit.decorators';
import { GuardianWithdrawalRateLimit } from '../auth/guardian-consent/guardian-withdrawal-throttle';
import { CurrentUser } from '../auth/guards/current-user.decorator';
import { EmailVerifiedGuard } from '../auth/guards/email-verified.guard';
import { GuardianConsentGuard } from '../auth/guards/guardian-consent.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthRateLimit } from '../auth/rate-limit/auth-rate-limit.decorator';
import { AccessTokenPayload } from '../auth/token/token.types';
import { GUARDIAN_LINK_TOKEN_HEADER, guardianLinkToken } from '../guardian-consent-history/link-token.util';
import { GuardianRosterDecisionDto, InviteMemberDto, ListMembersQueryDto, SetPositionDto } from './dto/roster.dto';
import { GUARDIAN_ROSTER_RATE_LIMIT } from './roster.constants';
import { RosterService } from './roster.service';
import { NoStore } from '../../http-cache/no-store.interceptor';

// CH-H35. Guards follow the pinned write-route rule (write-route-guards.spec.ts): GuardianConsentGuard on every
// write, EmailVerifiedGuard on the creating forms. NOT ProfileCompleteGuard, the same as the other "join" writes
// (clubs, Community Groups, Bants rooms).
@Controller('teams')
@UseGuards(JwtAuthGuard)
export class RosterController {
  constructor(private readonly roster: RosterService) {}

  @Get(':id/members')
  list(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string, @Query() query: ListMembersQueryDto) {
    return this.roster.listMembers(user.sub, id, query.cursor);
  }

  @Get(':id/members/pending')
  pending(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string) {
    return this.roster.listPending(user.sub, id);
  }

  @Get(':id/members/me')
  mine(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string) {
    return this.roster.myMembership(user.sub, id);
  }

  @Post(':id/join-requests')
  @UseGuards(GuardianConsentGuard, EmailVerifiedGuard)
  requestToJoin(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string) {
    return this.roster.requestToJoin(user.sub, id);
  }

  // Asks the guardian again. Throttled like the guardian withdrawal request (5 per 15 minutes).
  @Post(':id/join-requests/guardian-link')
  @HttpCode(200)
  @SkipGlobalWriteLimit()
  @GuardianWithdrawalRateLimit()
  @UseGuards(GuardianConsentGuard, EmailVerifiedGuard)
  resendGuardianLink(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string) {
    return this.roster.resendGuardianLink(user.sub, id);
  }

  @Post(':id/invitations')
  @UseGuards(GuardianConsentGuard, EmailVerifiedGuard)
  invite(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string, @Body() dto: InviteMemberDto) {
    return this.roster.invite(user.sub, id, dto.username);
  }

  @Post(':id/invitations/:invitationId/accept')
  @HttpCode(200)
  @UseGuards(GuardianConsentGuard, EmailVerifiedGuard)
  accept(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') id: string,
    @Param('invitationId') invitationId: string,
  ) {
    return this.roster.acceptInvitation(user.sub, id, invitationId);
  }

  @Post(':id/invitations/:invitationId/decline')
  @HttpCode(204)
  @UseGuards(GuardianConsentGuard)
  async declineInvitation(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') id: string,
    @Param('invitationId') invitationId: string,
  ): Promise<void> {
    await this.roster.declineInvitation(user.sub, id, invitationId);
  }

  @Post(':id/members/:userId/approve')
  @HttpCode(200)
  @UseGuards(GuardianConsentGuard, EmailVerifiedGuard)
  approve(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string, @Param('userId') userId: string) {
    return this.roster.approveRequest(user.sub, id, userId);
  }

  @Post(':id/members/:userId/decline')
  @HttpCode(204)
  @UseGuards(GuardianConsentGuard)
  async decline(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') id: string,
    @Param('userId') userId: string,
  ): Promise<void> {
    await this.roster.declineRequest(user.sub, id, userId);
  }

  @Patch(':id/members/me')
  @UseGuards(GuardianConsentGuard, EmailVerifiedGuard)
  setPosition(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string, @Body() dto: SetPositionDto) {
    return this.roster.setMyPosition(user.sub, id, dto.position);
  }

  @Delete(':id/members/:userId')
  @HttpCode(204)
  @UseGuards(GuardianConsentGuard)
  async remove(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') id: string,
    @Param('userId') userId: string,
  ): Promise<void> {
    await this.roster.removeMember(user.sub, id, userId);
  }
}

@Controller('users/me/teams')
export class MyTeamsController {
  constructor(private readonly roster: RosterService) {}

  @Get()
  @UseGuards(JwtAuthGuard)
  mine(@CurrentUser() user: AccessTokenPayload) {
    return this.roster.myTeams(user.sub);
  }
}

// The guardian's link. No account and no sign-in: the single-use token is the authority (the same trust model as
// the other guardian email links). One answer for every token that does not work.
@Controller('public/grassroots/membership-approval')
export class GuardianRosterController {
  constructor(private readonly roster: RosterService) {}

  @SkipGlobalWriteLimit()
  @AuthRateLimit(GUARDIAN_ROSTER_RATE_LIMIT)
  @Get()
  // W1-C: the answer names the child and the team for whoever holds the link; no browser, proxy or CDN may keep it.
  @NoStore()
  view(@Headers(GUARDIAN_LINK_TOKEN_HEADER) header: string | undefined, @Query('token') token: string) {
    return this.roster.guardianView(guardianLinkToken(header, token));
  }

  @SkipGlobalWriteLimit()
  @AuthRateLimit(GUARDIAN_ROSTER_RATE_LIMIT)
  @Post()
  @HttpCode(200)
  decide(@Body() dto: GuardianRosterDecisionDto) {
    return this.roster.guardianDecide(dto.token, dto.decision);
  }
}
