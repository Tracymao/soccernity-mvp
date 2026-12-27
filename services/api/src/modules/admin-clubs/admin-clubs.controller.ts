import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { AdminJwtAuthGuard } from '../admin/guards/admin-jwt-auth.guard';
import { AdminRoles } from '../admin/guards/admin-roles.decorator';
import { AdminRolesGuard } from '../admin/guards/admin-roles.guard';
import { CurrentAdmin } from '../admin/guards/current-admin.decorator';
import { AdminAccessTokenPayload } from '../admin/token/admin-token.types';
import { ESTABLISHED_ADMIN_ROLES, TOURNAMENT_COORDINATOR_ROLE } from '../admin-staff-roles/admin-staff-roles.constants';
import { AdminClubsService } from './admin-clubs.service';
import { CreateClubDto } from './dto/create-club.dto';
import { ListAdminClubsQueryDto } from './dto/list-admin-clubs-query.dto';
import { UpdateClubDto } from './dto/update-club.dto';

// R131 (founder-decided 2026-12-08). Every route names its roles: a route that names none lets in any admin.
//  READ: editor, moderator, superadmin (and so admin) AND the tournament coordinator, who may only VIEW.
//  WRITE: editor and superadmin (and so admin, who passes any gate that names superadmin). A moderator and a
//  coordinator get 403. Nothing here is @SuperadminOnly(). There is no delete route, on purpose (see clubs/README.md).
const READ_ROLES = [...ESTABLISHED_ADMIN_ROLES, TOURNAMENT_COORDINATOR_ROLE] as const;

@Controller('admin/clubs')
@UseGuards(AdminJwtAuthGuard, AdminRolesGuard)
export class AdminClubsController {
  constructor(private readonly adminClubsService: AdminClubsService) {}

  @Get()
  @AdminRoles(...READ_ROLES)
  async list(@Query() query: ListAdminClubsQueryDto) {
    return this.adminClubsService.listClubs(query);
  }

  // The distinct countries and leagues for the screen's two selects. Same read gate as the list; no write.
  @Get('filters')
  @AdminRoles(...READ_ROLES)
  async filters() {
    return this.adminClubsService.getFilters();
  }

  @Post()
  @AdminRoles('editor', 'superadmin')
  async create(@CurrentAdmin() admin: AdminAccessTokenPayload, @Body() dto: CreateClubDto) {
    return this.adminClubsService.createClub(admin.sub, dto);
  }

  @Patch(':id')
  @AdminRoles('editor', 'superadmin')
  async update(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string, @Body() dto: UpdateClubDto) {
    return this.adminClubsService.updateClub(admin.sub, id, dto);
  }

  // CH-H57. Disable or enable a club (never a delete). The same write gate as create and update. Idempotent.
  @Patch(':id/disable')
  @AdminRoles('editor', 'superadmin')
  async disable(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string) {
    return this.adminClubsService.setClubDisabled(admin.sub, id, true);
  }

  @Patch(':id/enable')
  @AdminRoles('editor', 'superadmin')
  async enable(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string) {
    return this.adminClubsService.setClubDisabled(admin.sub, id, false);
  }
}
