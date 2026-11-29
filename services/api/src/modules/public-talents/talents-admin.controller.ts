import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, UseGuards } from '@nestjs/common';
import { AdminJwtAuthGuard } from '../admin/guards/admin-jwt-auth.guard';
import { AdminRoles } from '../admin/guards/admin-roles.decorator';
import { AdminRolesGuard } from '../admin/guards/admin-roles.guard';
import { CurrentAdmin } from '../admin/guards/current-admin.decorator';
import { AdminAccessTokenPayload } from '../admin/token/admin-token.types';
import { AddSlateItemDto, MoveSlateItemDto, PublishWeekDto, SetWeekSourceDto, UpdateSlateItemDto } from './dto/talents.dto';
import { TalentsAdminService } from './talents-admin.service';

// Admin Talents (Decision Log #649). Editors run the slate. A moderator may also
// look and take a clip off the homepage, because that is a safety action.
@Controller('admin/talents/weeks')
@UseGuards(AdminJwtAuthGuard, AdminRolesGuard)
export class TalentsAdminController {
  constructor(private readonly talents: TalentsAdminService) {}

  @Get()
  @AdminRoles('editor', 'moderator', 'superadmin')
  list() {
    return this.talents.listWeeks();
  }

  @Get(':weekStart')
  @AdminRoles('editor', 'moderator', 'superadmin')
  get(@Param('weekStart') weekStart: string) {
    return this.talents.getWeek(weekStart);
  }

  @Get(':weekStart/shortlist')
  @AdminRoles('editor', 'superadmin')
  shortlist(@Param('weekStart') weekStart: string) {
    return this.talents.shortlist(weekStart);
  }

  @Put(':weekStart/source')
  @AdminRoles('editor', 'superadmin')
  setSource(@Param('weekStart') weekStart: string, @Body() body: SetWeekSourceDto, @CurrentAdmin() admin: AdminAccessTokenPayload) {
    return this.talents.setSource(admin.sub, weekStart, body.source);
  }

  @Post(':weekStart/items')
  @AdminRoles('editor', 'superadmin')
  add(@Param('weekStart') weekStart: string, @Body() body: AddSlateItemDto, @CurrentAdmin() admin: AdminAccessTokenPayload) {
    return this.talents.addItem(admin.sub, weekStart, body);
  }

  @Patch(':weekStart/items/:itemId')
  @AdminRoles('editor', 'superadmin')
  update(
    @Param('weekStart') weekStart: string,
    @Param('itemId') itemId: string,
    @Body() body: UpdateSlateItemDto,
    @CurrentAdmin() admin: AdminAccessTokenPayload,
  ) {
    return this.talents.updateItem(admin.sub, weekStart, itemId, body);
  }

  @Post(':weekStart/items/:itemId/move')
  @HttpCode(200)
  @AdminRoles('editor', 'superadmin')
  move(
    @Param('weekStart') weekStart: string,
    @Param('itemId') itemId: string,
    @Body() body: MoveSlateItemDto,
    @CurrentAdmin() admin: AdminAccessTokenPayload,
  ) {
    return this.talents.moveItem(admin.sub, weekStart, itemId, body.direction);
  }

  @Delete(':weekStart/items/:itemId')
  @AdminRoles('editor', 'superadmin')
  remove(@Param('weekStart') weekStart: string, @Param('itemId') itemId: string, @CurrentAdmin() admin: AdminAccessTokenPayload) {
    return this.talents.removeItem(admin.sub, weekStart, itemId);
  }

  @Post(':weekStart/items/:itemId/pull')
  @HttpCode(200)
  @AdminRoles('editor', 'moderator', 'superadmin')
  pull(@Param('weekStart') weekStart: string, @Param('itemId') itemId: string, @CurrentAdmin() admin: AdminAccessTokenPayload) {
    return this.talents.pullItem(admin.sub, weekStart, itemId);
  }

  @Post(':weekStart/publish')
  @HttpCode(200)
  @AdminRoles('editor', 'superadmin')
  publish(@Param('weekStart') weekStart: string, @Body() body: PublishWeekDto, @CurrentAdmin() admin: AdminAccessTokenPayload) {
    return this.talents.publish(admin.sub, weekStart, body.checked);
  }

  @Post(':weekStart/end')
  @HttpCode(200)
  @AdminRoles('editor', 'moderator', 'superadmin')
  end(@Param('weekStart') weekStart: string, @CurrentAdmin() admin: AdminAccessTokenPayload) {
    return this.talents.endWeek(admin.sub, weekStart);
  }

  @Post(':weekStart/ask-permission')
  @HttpCode(200)
  @AdminRoles('editor', 'superadmin')
  ask(@Param('weekStart') weekStart: string, @CurrentAdmin() admin: AdminAccessTokenPayload) {
    return this.talents.askPermission(admin.sub, weekStart);
  }

  @Delete(':weekStart')
  @AdminRoles('editor', 'superadmin')
  discard(@Param('weekStart') weekStart: string, @CurrentAdmin() admin: AdminAccessTokenPayload) {
    return this.talents.discard(admin.sub, weekStart);
  }
}
