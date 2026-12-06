import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { StorageModule } from '../../storage/storage.module';
import { SuspectedIllegalMediaModule } from '../suspected-illegal-media/suspected-illegal-media.module';
import { TournamentsModule } from '../tournaments/tournaments.module';
import { AdminAuthFoundationModule } from '../admin/admin-auth-foundation.module';
import { AdminTournamentAgeProofsController } from './admin-tournament-age-proofs.controller';
import { AdminTournamentAgeProofsService } from './admin-tournament-age-proofs.service';
import { AdminTournamentPlayersController } from './admin-tournament-players.controller';
import { AdminTournamentPlayersService } from './admin-tournament-players.service';
import { AdminTournamentsController } from './admin-tournaments.controller';
import { AdminTournamentsService } from './admin-tournaments.service';

// TRN-2A. APP_CLOCK is global (ClockModule). The audit row is written with the change, in one transaction, so
// AdminActionLogModule is not needed.
@Module({
  imports: [PrismaModule, AdminAuthFoundationModule, StorageModule, TournamentsModule, SuspectedIllegalMediaModule],
  // TRN-3A: the age-proof controller is first, so its fixed "age-proofs" path is matched before "admin/tournaments/:id".
  controllers: [AdminTournamentAgeProofsController, AdminTournamentPlayersController, AdminTournamentsController],
  providers: [AdminTournamentsService, AdminTournamentAgeProofsService, AdminTournamentPlayersService],
})
export class AdminTournamentsModule {}
