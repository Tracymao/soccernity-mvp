import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { CompetitionLifecycleService } from './competition-lifecycle.service';
import { CompetitionResultsService } from './competition-results.service';

// R115 (B-100): the lifecycle; R117: scoring, ranking, publish and notifications. The admin API is
// modules/admin-competitions, the scheduler modules/competition-scheduler.
@Module({
  imports: [PrismaModule],
  providers: [CompetitionLifecycleService, CompetitionResultsService],
  exports: [CompetitionLifecycleService, CompetitionResultsService],
})
export class CompetitionModule {}
