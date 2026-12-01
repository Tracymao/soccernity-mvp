import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { RedisModule } from '../../redis/redis.module';
import { CompetitionModule } from '../competition/competition.module';
import { SportsModule } from '../sports/sports.module';
import { CompetitionSchedulerService } from './competition-scheduler.service';

// R117 (B-100). No controller: it registers the @Cron job (ScheduleModule.forRoot() is global).
@Module({
  imports: [PrismaModule, RedisModule, CompetitionModule, SportsModule],
  providers: [CompetitionSchedulerService],
  exports: [CompetitionSchedulerService],
})
export class CompetitionSchedulerModule {}
