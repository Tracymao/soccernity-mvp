import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { AdminJwtAuthGuard } from '../admin/guards/admin-jwt-auth.guard';
import { AdminRoles } from '../admin/guards/admin-roles.decorator';
import { AdminRolesGuard } from '../admin/guards/admin-roles.guard';
import { CurrentAdmin } from '../admin/guards/current-admin.decorator';
import { AdminAccessTokenPayload } from '../admin/token/admin-token.types';
import { AdminPlatformSettingsService } from './admin-platform-settings.service';
import { UpdatePointsCapsDto } from './dto/update-points-caps.dto';

// GET / PUT /admin/settings/points-caps (CH-H53, Decision Log #862). Superadmin only, the same guard as every other
// Settings endpoint today (GET included: the numbers are anti-abuse configuration, not public).
@Controller('admin/settings')
@UseGuards(AdminJwtAuthGuard, AdminRolesGuard)
@AdminRoles('superadmin')
export class AdminPlatformSettingsController {
  constructor(private readonly settings: AdminPlatformSettingsService) {}

  @Get('points-caps')
  async getPointsCaps() {
    return this.settings.getPointsCaps();
  }

  @Put('points-caps')
  async updatePointsCaps(@CurrentAdmin() admin: AdminAccessTokenPayload, @Body() dto: UpdatePointsCapsDto) {
    return this.settings.updatePointsCaps(admin.sub, dto);
  }
}
