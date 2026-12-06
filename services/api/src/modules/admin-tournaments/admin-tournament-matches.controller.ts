import { Body, Controller, Get, HttpCode, Param, Patch, Post, Put, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { AdminJwtAuthGuard } from '../admin/guards/admin-jwt-auth.guard';
import { AdminRoles } from '../admin/guards/admin-roles.decorator';
import { AdminRolesGuard } from '../admin/guards/admin-roles.guard';
import { CurrentAdmin } from '../admin/guards/current-admin.decorator';
import { AdminAccessTokenPayload } from '../admin/token/admin-token.types';
import { COORDINATOR_AND_SUPERADMIN } from '../admin-staff-roles/admin-staff-roles.constants';
import {
  CancelMatchDto,
  CreateMatchDto,
  ListMatchesQueryDto,
  MatchResultDto,
  PublishStageMatchesDto,
  RescheduleMatchDto,
  ResolveDisputeDto,
  RevealContactDto,
  TeamSheetDto,
  UpdateMatchDto,
} from '../tournaments/dto/tournament-match.dto';
import { AdminTournamentMatchContactService } from './admin-tournament-match-contact.service';
import { AdminTournamentMatchesService } from './admin-tournament-matches.service';

// TRN-4A, stage 4 and stage 6 (Decision Log #791 to #801). The coordinator's routes. ONLY a tournament coordinator and
// a superadmin may call any of them; an editor and a moderator are refused (a moderator is refused here even though a
// moderator may VIEW tournaments, because a result is not theirs to enter). `reopen` is the superadmin alone, and the
// state machine says so a second time. A match is its own record: these routes never touch the grassroots Fixture.
//
// The paths have no clash: `publish` (the whole stage) is a fixed segment next to `:matchId`, and is declared first.
@Controller('admin/tournaments/:id/matches')
@UseGuards(AdminJwtAuthGuard, AdminRolesGuard)
@AdminRoles(...COORDINATOR_AND_SUPERADMIN)
export class AdminTournamentMatchesController {
  constructor(
    private readonly service: AdminTournamentMatchesService,
    private readonly contact: AdminTournamentMatchContactService,
  ) {}

  @Post()
  create(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string, @Body() dto: CreateMatchDto) {
    return this.service.create(admin.sub, id, dto);
  }

  @Get()
  list(@Param('id') id: string, @Query() query: ListMatchesQueryDto) {
    return this.service.list(id, query);
  }

  // Publish every unpublished match of one stage (and, if given, one area of it) at once.
  @Post('publish')
  @HttpCode(200)
  publishStage(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string, @Body() dto: PublishStageMatchesDto) {
    return this.service.publishStage(admin.sub, id, dto);
  }

  @Get(':matchId')
  detail(@Param('id') id: string, @Param('matchId') matchId: string) {
    return this.service.detail(id, matchId);
  }

  @Patch(':matchId')
  update(
    @CurrentAdmin() admin: AdminAccessTokenPayload,
    @Param('id') id: string,
    @Param('matchId') matchId: string,
    @Body() dto: UpdateMatchDto,
  ) {
    return this.service.update(admin.sub, id, matchId, dto);
  }

  @Post(':matchId/postpone')
  @HttpCode(200)
  postpone(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string, @Param('matchId') matchId: string) {
    return this.service.postpone(admin.sub, admin.role, id, matchId);
  }

  @Post(':matchId/cancel')
  @HttpCode(200)
  cancel(
    @CurrentAdmin() admin: AdminAccessTokenPayload,
    @Param('id') id: string,
    @Param('matchId') matchId: string,
    @Body() dto: CancelMatchDto,
  ) {
    return this.service.cancel(admin.sub, admin.role, id, matchId, dto);
  }

  @Post(':matchId/reschedule')
  @HttpCode(200)
  reschedule(
    @CurrentAdmin() admin: AdminAccessTokenPayload,
    @Param('id') id: string,
    @Param('matchId') matchId: string,
    @Body() dto: RescheduleMatchDto,
  ) {
    return this.service.reschedule(admin.sub, admin.role, id, matchId, dto);
  }

  // The one route that enters a result or corrects one.
  @Post(':matchId/result')
  @HttpCode(200)
  result(
    @CurrentAdmin() admin: AdminAccessTokenPayload,
    @Param('id') id: string,
    @Param('matchId') matchId: string,
    @Body() dto: MatchResultDto,
  ) {
    return this.service.enterResult(admin.sub, admin.role, id, matchId, dto);
  }

  @Post(':matchId/confirm')
  @HttpCode(200)
  confirm(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string, @Param('matchId') matchId: string) {
    return this.service.confirm(admin.sub, admin.role, id, matchId);
  }

  @Post(':matchId/resolve-dispute')
  @HttpCode(200)
  resolveDispute(
    @CurrentAdmin() admin: AdminAccessTokenPayload,
    @Param('id') id: string,
    @Param('matchId') matchId: string,
    @Body() dto: ResolveDisputeDto,
  ) {
    return this.service.resolveDispute(admin.sub, admin.role, id, matchId, dto);
  }

  @Post(':matchId/publish')
  @HttpCode(200)
  publish(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string, @Param('matchId') matchId: string) {
    return this.service.publish(admin.sub, id, matchId);
  }

  @Post(':matchId/unpublish')
  @HttpCode(200)
  unpublish(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string, @Param('matchId') matchId: string) {
    return this.service.unpublish(admin.sub, id, matchId);
  }

  // Superadmin only: confirmed -> result_entered, cancelled -> scheduled. Audited.
  @Post(':matchId/reopen')
  @HttpCode(200)
  @AdminRoles('superadmin')
  reopen(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string, @Param('matchId') matchId: string) {
    return this.service.reopen(admin.sub, admin.role, id, matchId);
  }

  // Stage 6: the paper process may hand the coordinator the team sheets too. Same rules as the manager's, except that the
  // closing time does not apply. Usernames only.
  @Put(':matchId/team-sheet/:entryId')
  setTeamSheet(
    @CurrentAdmin() admin: AdminAccessTokenPayload,
    @Param('id') id: string,
    @Param('matchId') matchId: string,
    @Param('entryId') entryId: string,
    @Body() dto: TeamSheetDto,
  ) {
    return this.service.setTeamSheet(admin.sub, id, matchId, entryId, dto);
  }

  // Match-day injury (founder-decided 2026-12-06): the emergency contact of a player named on THIS match's team sheet, for
  // a coordinator or superadmin, with a required reason that is logged before anything is shown. Never cached.
  @Post(':matchId/players/:playerId/emergency-contact')
  @HttpCode(200)
  async revealContact(
    @CurrentAdmin() admin: AdminAccessTokenPayload,
    @Param('id') id: string,
    @Param('matchId') matchId: string,
    @Param('playerId') playerId: string,
    @Body() dto: RevealContactDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Cache-Control', 'no-store');
    return this.contact.reveal(admin.sub, id, matchId, playerId, dto.reason);
  }
}
