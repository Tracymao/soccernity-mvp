import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { AdminJwtAuthGuard } from '../admin/guards/admin-jwt-auth.guard';
import { AdminRoles } from '../admin/guards/admin-roles.decorator';
import { AdminRolesGuard } from '../admin/guards/admin-roles.guard';
import { CurrentAdmin } from '../admin/guards/current-admin.decorator';
import { AdminAccessTokenPayload } from '../admin/token/admin-token.types';
import { AdminCompetitionsService } from './admin-competitions.service';
import {
  AttachFixturesDto,
  CompetitionResultsQueryDto,
  CreateCompetitionDto,
  ListCompetitionsQueryDto,
  SetCustomScoresDto,
  UpdateCompetitionDto,
} from './dto/competition.dto';

// R115 (B-100): editor and superadmin create and manage; a moderator can only view. Every route names
// its roles (AdminRolesGuard lets through a route that names none).
const VIEWERS = ['editor', 'moderator', 'superadmin'] as const;
const MANAGERS = ['editor', 'superadmin'] as const;

@Controller('admin/competitions')
@UseGuards(AdminJwtAuthGuard, AdminRolesGuard)
export class AdminCompetitionsController {
  constructor(private readonly service: AdminCompetitionsService) {}

  @Get()
  @AdminRoles(...VIEWERS)
  list(@Query() query: ListCompetitionsQueryDto) {
    return this.service.list(query);
  }

  @Get(':id')
  @AdminRoles(...VIEWERS)
  detail(@Param('id') id: string) {
    return this.service.detail(id);
  }

  @Post()
  @AdminRoles(...MANAGERS)
  create(@CurrentAdmin() admin: AdminAccessTokenPayload, @Body() dto: CreateCompetitionDto) {
    return this.service.create(admin.sub, dto);
  }

  @Patch(':id')
  @AdminRoles(...MANAGERS)
  update(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string, @Body() dto: UpdateCompetitionDto) {
    return this.service.update(admin.sub, id, dto);
  }

  @Post(':id/fixtures')
  @AdminRoles(...MANAGERS)
  attachFixtures(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string, @Body() dto: AttachFixturesDto) {
    return this.service.attachFixtures(admin.sub, id, dto.matchIds);
  }

  @Delete(':id/fixtures/:matchId')
  @AdminRoles(...MANAGERS)
  detachFixture(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string, @Param('matchId') matchId: string) {
    return this.service.detachFixture(admin.sub, id, matchId);
  }

  @Post(':id/open')
  @HttpCode(200)
  @AdminRoles(...MANAGERS)
  open(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string) {
    return this.service.open(admin.sub, id);
  }

  @Post(':id/close')
  @HttpCode(200)
  @AdminRoles(...MANAGERS)
  close(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string) {
    return this.service.close(admin.sub, id);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @AdminRoles(...MANAGERS)
  cancel(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string) {
    return this.service.cancel(admin.sub, id);
  }

  @Get(':id/results')
  @AdminRoles(...VIEWERS)
  results(@Param('id') id: string, @Query() query: CompetitionResultsQueryDto) {
    return this.service.results(id, query);
  }

  @Put(':id/scores')
  @AdminRoles(...MANAGERS)
  setScores(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string, @Body() dto: SetCustomScoresDto) {
    return this.service.setScores(admin.sub, id, dto.scores);
  }

  @Post(':id/mark-ready')
  @HttpCode(200)
  @AdminRoles(...MANAGERS)
  markReady(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string) {
    return this.service.markReady(admin.sub, id);
  }

  @Post(':id/publish')
  @HttpCode(200)
  @AdminRoles(...MANAGERS)
  publish(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string) {
    return this.service.publish(admin.sub, id);
  }
}
