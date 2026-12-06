import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../../prisma/prisma.module';
import { RedisModule } from '../../redis/redis.module';
import { AuthFoundationModule } from '../auth/auth-foundation.module';
import { AuthRateLimitModule } from '../auth/rate-limit/rate-limit.module';
import { PublicTournamentsController } from './public-tournaments.controller';
import { PublicTournamentsService } from './public-tournaments.service';
import { MyTournamentEntriesController, TeamTournamentEntriesController } from './tournament-entries.controller';
import { TournamentEntriesService } from './tournament-entries.service';
import { TournamentEntryLimiter } from './tournament-entry.limiter';

// TRN-2A. The organiser's routes and the public reads. The admin routes are in AdminTournamentsModule. APP_CLOCK is
// global. See README.md.
@Module({
  imports: [PrismaModule, ConfigModule, RedisModule, AuthRateLimitModule, AuthFoundationModule],
  controllers: [TeamTournamentEntriesController, MyTournamentEntriesController, PublicTournamentsController],
  providers: [TournamentEntriesService, TournamentEntryLimiter, PublicTournamentsService],
})
export class TournamentsModule {}
