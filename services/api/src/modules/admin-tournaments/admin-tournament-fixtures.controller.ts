import { Body, Controller, Get, HttpCode, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { AdminJwtAuthGuard } from '../admin/guards/admin-jwt-auth.guard';
import { AdminRoles } from '../admin/guards/admin-roles.decorator';
import { AdminRolesGuard } from '../admin/guards/admin-roles.guard';
import { CurrentAdmin } from '../admin/guards/current-admin.decorator';
import { AdminAccessTokenPayload } from '../admin/token/admin-token.types';
import { MATCH_STAFF_ROLES } from '../admin-staff-roles/admin-staff-roles.constants';
import {
  GenerateAllFixturesDto,
  GenerateFixturesDto,
  ProgressionDto,
  ScheduleMatchesDto,
  StandingOrderDto,
  StandingsQueryDto,
} from '../tournaments/dto/tournament-fixtures.dto';
import { AdminTournamentFixturesService } from './admin-tournament-fixtures.service';

// TRN-4B (Decision Log #805). Fixtures, scheduling, standings and progression for the tournament coordinator, the admin and the
// superadmin (the same people as the TRN-4A matches routes, and nobody else). The stage settings themselves are changed on the
// existing PATCH admin/tournaments/:id/stages/:stageId, where the service accepts them from a superadmin only. Every route is
// POST or PUT with a transaction behind it, except the one GET, which only reads. `preview: true` writes nothing.
//
// `matches/schedule` sits next to the TRN-4A matches routes, which have no POST with a single path parameter, so there is no clash.
@Controller('admin/tournaments/:id')
@UseGuards(AdminJwtAuthGuard, AdminRolesGuard)
@AdminRoles(...MATCH_STAFF_ROLES)
export class AdminTournamentFixturesController {
  constructor(private readonly service: AdminTournamentFixturesService) {}

  @Post('stages/:stageId/generate')
  @HttpCode(200)
  generate(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string, @Param('stageId') stageId: string, @Body() dto: GenerateFixturesDto) {
    return this.service.generate(admin.sub, id, stageId, dto);
  }

  @Post('stages/:stageId/generate-all')
  @HttpCode(200)
  generateAll(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string, @Param('stageId') stageId: string, @Body() dto: GenerateAllFixturesDto) {
    return this.service.generateAll(admin.sub, id, stageId, dto);
  }

  @Post('matches/schedule')
  @HttpCode(200)
  schedule(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string, @Body() dto: ScheduleMatchesDto) {
    return this.service.schedule(admin.sub, id, dto);
  }

  @Get('stages/:stageId/standings')
  standings(@Param('id') id: string, @Param('stageId') stageId: string, @Query() query: StandingsQueryDto) {
    return this.service.standingsFor(id, stageId, query);
  }

  // The lots are drawn on paper and typed here. Only a tie that really exists can be ordered.
  @Put('stages/:stageId/standings-order')
  setStandingsOrder(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string, @Param('stageId') stageId: string, @Body() dto: StandingOrderDto) {
    return this.service.setStandingsOrder(admin.sub, id, stageId, dto);
  }

  @Post('stages/:stageId/progression')
  @HttpCode(200)
  progression(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string, @Param('stageId') stageId: string, @Body() dto: ProgressionDto) {
    return this.service.progression(admin.sub, id, stageId, dto);
  }
}
