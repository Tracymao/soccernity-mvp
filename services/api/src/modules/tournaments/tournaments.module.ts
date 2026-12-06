import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MediaUploadsModule } from '../../media-uploads/media-uploads.module';
import { PrismaModule } from '../../prisma/prisma.module';
import { RedisModule } from '../../redis/redis.module';
import { StorageModule } from '../../storage/storage.module';
import { AuthFoundationModule } from '../auth/auth-foundation.module';
import { AuthRateLimitModule } from '../auth/rate-limit/rate-limit.module';
import { RegistrationEmailService } from '../auth/registration/email/registration-email.service';
import { MyTournamentPlayersController } from './my-tournament-players.controller';
import { MyTournamentPlayersService } from './my-tournament-players.service';
import { PublicTournamentConsentController } from './public-tournament-consent.controller';
import { PublicTournamentsController } from './public-tournaments.controller';
import { PublicTournamentsService } from './public-tournaments.service';
import { MyTournamentEntriesController, TeamTournamentEntriesController } from './tournament-entries.controller';
import { TournamentEntriesService } from './tournament-entries.service';
import { TournamentEntryLimiter } from './tournament-entry.limiter';
import { TournamentConsentService } from './tournament-consent.service';
import { TournamentPlayerClearanceService } from './tournament-player-clearance.service';
import { TournamentPlayersController } from './tournament-players.controller';
import { TournamentPlayersService } from './tournament-players.service';

// TRN-2A. The organiser's routes and the public reads. The admin routes are in AdminTournamentsModule. APP_CLOCK is
// global. TRN-3A adds the players, their consent and the clearance decision (exported, so the admin module and
// phase 4 ask the same service). See README.md.
@Module({
  imports: [PrismaModule, ConfigModule, RedisModule, AuthRateLimitModule, AuthFoundationModule, StorageModule, MediaUploadsModule],
  controllers: [
    TeamTournamentEntriesController,
    MyTournamentEntriesController,
    PublicTournamentsController,
    TournamentPlayersController,
    MyTournamentPlayersController,
    PublicTournamentConsentController,
  ],
  providers: [
    TournamentEntriesService,
    TournamentEntryLimiter,
    PublicTournamentsService,
    TournamentPlayerClearanceService,
    TournamentPlayersService,
    TournamentConsentService,
    MyTournamentPlayersService,
    RegistrationEmailService,
  ],
  exports: [TournamentPlayerClearanceService],
})
export class TournamentsModule {}
