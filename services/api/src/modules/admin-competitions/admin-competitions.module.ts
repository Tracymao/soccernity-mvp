import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { AdminActionLogModule } from '../admin-action-log/admin-action-log.module';
import { AdminAuthFoundationModule } from '../admin/admin-auth-foundation.module';
import { CompetitionModule } from '../competition/competition.module';
import { AdminCompetitionsController } from './admin-competitions.controller';
import { AdminCompetitionsService } from './admin-competitions.service';

@Module({
  imports: [PrismaModule, AdminAuthFoundationModule, AdminActionLogModule, CompetitionModule],
  controllers: [AdminCompetitionsController],
  providers: [AdminCompetitionsService],
})
export class AdminCompetitionsModule {}
