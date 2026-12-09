import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { AdminActionLogModule } from '../admin-action-log/admin-action-log.module';
import { AdminAuthFoundationModule } from '../admin/admin-auth-foundation.module';
import { PointsModule } from '../points/points.module';
import { AdminPlatformSettingsController } from './admin-platform-settings.controller';
import { AdminPlatformSettingsService } from './admin-platform-settings.service';

// CH-H53: admin-editable platform settings (today: the two daily point caps).
@Module({
  imports: [PrismaModule, AdminAuthFoundationModule, AdminActionLogModule, PointsModule],
  controllers: [AdminPlatformSettingsController],
  providers: [AdminPlatformSettingsService],
})
export class AdminPlatformSettingsModule {}
