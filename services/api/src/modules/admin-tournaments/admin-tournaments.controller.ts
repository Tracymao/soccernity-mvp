import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { AdminJwtAuthGuard } from '../admin/guards/admin-jwt-auth.guard';
import { AdminRoles } from '../admin/guards/admin-roles.decorator';
import { AdminRolesGuard } from '../admin/guards/admin-roles.guard';
import { CurrentAdmin } from '../admin/guards/current-admin.decorator';
import { AdminAccessTokenPayload } from '../admin/token/admin-token.types';
import { ADMIN_ROLE, TOURNAMENT_COORDINATOR_ROLE } from '../admin-staff-roles/admin-staff-roles.constants';
import { AdminTournamentsService } from './admin-tournaments.service';
import {
  AddAreasDto,
  CreateStageDto,
  CreateTournamentDto,
  FinishTournamentDto,
  ListEntriesQueryDto,
  ListTournamentsQueryDto,
  RejectEntryDto,
  UpdateAreaDto,
  UpdateStageDto,
  UpdateTournamentDto,
} from './dto/tournament.dto';

// TRN-2A. Editor and superadmin manage; a moderator can only view (the same split as admin/competitions). Every
// route names its roles, because AdminRolesGuard lets through a route that names none. There is no route to move a
// tournament to running or finished: phases 4 and 5 own those.
const VIEWERS = ['editor', 'moderator', 'superadmin'] as const;
const MANAGERS = ['editor', 'superadmin'] as const;
// TRN-4A: the ONLY three existing routes the tournament coordinator may call, all read-only: the tournament list, one
// tournament, and its entries (team, area and status only; see AdminTournamentsService.forCoordinator).
// TRN-4F1 (founder-decided 2026-12-07): only an admin and a superadmin may press "Finish tournament". An editor, a moderator and a
// tournament coordinator get the role refusal. Named in full (not left to the admin's inheritance of a superadmin gate) so the
// list reads as the decision. A tournament never finishes automatically.
const FINISHERS = [ADMIN_ROLE, 'superadmin'] as const;
const COORDINATOR_VIEWERS = [...VIEWERS, TOURNAMENT_COORDINATOR_ROLE, ADMIN_ROLE] as const;

@Controller('admin/tournaments')
@UseGuards(AdminJwtAuthGuard, AdminRolesGuard)
export class AdminTournamentsController {
  constructor(private readonly service: AdminTournamentsService) {}

  @Get()
  @AdminRoles(...COORDINATOR_VIEWERS)
  list(@CurrentAdmin() admin: AdminAccessTokenPayload, @Query() query: ListTournamentsQueryDto) {
    return this.service.list(query, admin.role);
  }

  @Post()
  @AdminRoles(...MANAGERS)
  create(@CurrentAdmin() admin: AdminAccessTokenPayload, @Body() dto: CreateTournamentDto) {
    return this.service.create(admin.sub, dto);
  }

  @Get(':id')
  @AdminRoles(...COORDINATOR_VIEWERS)
  detail(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string) {
    return this.service.detail(id, admin.role);
  }

  @Patch(':id')
  @AdminRoles(...MANAGERS)
  update(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string, @Body() dto: UpdateTournamentDto) {
    return this.service.update(admin.sub, id, dto, admin.role);
  }

  // ---- areas ----

  @Post(':id/areas')
  @AdminRoles(...MANAGERS)
  addAreas(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string, @Body() dto: AddAreasDto) {
    return this.service.addAreas(admin.sub, id, dto);
  }

  @Patch(':id/areas/:areaId')
  @AdminRoles(...MANAGERS)
  updateArea(
    @CurrentAdmin() admin: AdminAccessTokenPayload,
    @Param('id') id: string,
    @Param('areaId') areaId: string,
    @Body() dto: UpdateAreaDto,
  ) {
    return this.service.updateArea(admin.sub, id, areaId, dto);
  }

  @Delete(':id/areas/:areaId')
  @AdminRoles(...MANAGERS)
  deleteArea(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string, @Param('areaId') areaId: string) {
    return this.service.deleteArea(admin.sub, id, areaId);
  }

  // ---- stages ----

  @Post(':id/stages')
  @AdminRoles(...MANAGERS)
  addStage(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string, @Body() dto: CreateStageDto) {
    return this.service.addStage(admin.sub, id, dto);
  }

  @Patch(':id/stages/:stageId')
  @AdminRoles(...MANAGERS)
  updateStage(
    @CurrentAdmin() admin: AdminAccessTokenPayload,
    @Param('id') id: string,
    @Param('stageId') stageId: string,
    @Body() dto: UpdateStageDto,
  ) {
    return this.service.updateStage(admin.sub, id, stageId, dto, admin.role);
  }

  @Delete(':id/stages/:stageId')
  @AdminRoles(...MANAGERS)
  deleteStage(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string, @Param('stageId') stageId: string) {
    return this.service.deleteStage(admin.sub, id, stageId);
  }

  // ---- status ----

  @Post(':id/open')
  @HttpCode(200)
  @AdminRoles(...MANAGERS)
  open(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string) {
    return this.service.open(admin.sub, id);
  }

  // TRN-4A follow-up: open to running. Editor and superadmin, like open and cancel; a coordinator cannot start a tournament.
  @Post(':id/start')
  @HttpCode(200)
  @AdminRoles(...MANAGERS)
  start(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string) {
    return this.service.start(admin.sub, id);
  }

  // TRN-4F1: what finishing would do, so the button can say so first. Changes nothing.
  @Get(':id/finish-check')
  @AdminRoles(...FINISHERS)
  finishCheck(@Param('id') id: string) {
    return this.service.finishCheck(id);
  }

  // TRN-4F1: running to finished. Admin and superadmin only; never called by anything else. The body may be empty.
  @Post(':id/finish')
  @HttpCode(200)
  @AdminRoles(...FINISHERS)
  finish(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string, @Body() dto: FinishTournamentDto) {
    return this.service.finish(admin.sub, id, dto);
  }

  @Post(':id/close-registration')
  @HttpCode(200)
  @AdminRoles(...MANAGERS)
  closeRegistration(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string) {
    return this.service.closeRegistration(admin.sub, id);
  }

  @Post(':id/reopen-registration')
  @HttpCode(200)
  @AdminRoles(...MANAGERS)
  reopenRegistration(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string) {
    return this.service.reopenRegistration(admin.sub, id);
  }

  // Cancelling a tournament is admin and superadmin only (the finish rule); an editor can still open, start and close it.
  @Post(':id/cancel')
  @HttpCode(200)
  @AdminRoles(...FINISHERS)
  cancel(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string) {
    return this.service.cancel(admin.sub, id);
  }

  // ---- entries ----

  @Get(':id/entries')
  @AdminRoles(...COORDINATOR_VIEWERS)
  entries(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string, @Query() query: ListEntriesQueryDto) {
    return this.service.listEntries(id, query, admin.role);
  }

  @Post(':id/entries/:entryId/approve')
  @HttpCode(200)
  @AdminRoles(...MANAGERS)
  approve(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string, @Param('entryId') entryId: string) {
    return this.service.approveEntry(admin.sub, id, entryId);
  }

  @Post(':id/entries/:entryId/reject')
  @HttpCode(200)
  @AdminRoles(...MANAGERS)
  reject(
    @CurrentAdmin() admin: AdminAccessTokenPayload,
    @Param('id') id: string,
    @Param('entryId') entryId: string,
    @Body() dto: RejectEntryDto,
  ) {
    return this.service.rejectEntry(admin.sub, id, entryId, dto.decisionNote);
  }
}
