import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { AdminActionLogModule } from '../admin-action-log/admin-action-log.module';
import { AdminAuthFoundationModule } from '../admin/admin-auth-foundation.module';
import { AdminClubsController } from './admin-clubs.controller';
import { AdminClubsService } from './admin-clubs.service';

// R131: the staff side of the club catalogue (list, create, edit). The public GET /clubs stays in ClubsModule.
@Module({
  imports: [PrismaModule, AdminAuthFoundationModule, AdminActionLogModule],
  controllers: [AdminClubsController],
  providers: [AdminClubsService],
})
export class AdminClubsModule {}
