import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { CompetitionLifecycleService } from './competition-lifecycle.service';

// R115 (B-100): the lifecycle only. The admin API is modules/admin-competitions; R116's player
// endpoints and R117's scheduler import this module.
@Module({
  imports: [PrismaModule],
  providers: [CompetitionLifecycleService],
  exports: [CompetitionLifecycleService],
})
export class CompetitionModule {}
