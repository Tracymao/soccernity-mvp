import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { StorageModule } from '../../storage/storage.module';
import { SuspectedIllegalMediaModule } from '../suspected-illegal-media/suspected-illegal-media.module';
import { TournamentsModule } from '../tournaments/tournaments.module';
import { AdminAuthFoundationModule } from '../admin/admin-auth-foundation.module';
import { AdminTournamentAgeProofsController } from './admin-tournament-age-proofs.controller';
import { AdminTournamentAgeProofsService } from './admin-tournament-age-proofs.service';
import { AdminTournamentFixturesController } from './admin-tournament-fixtures.controller';
import { AdminTournamentFixturesService } from './admin-tournament-fixtures.service';
import { AdminTournamentMatchContactService } from './admin-tournament-match-contact.service';
import { AdminTournamentMatchesController } from './admin-tournament-matches.controller';
import { AdminTournamentMatchesService } from './admin-tournament-matches.service';
import { AdminTournamentPlayersController } from './admin-tournament-players.controller';
import { AdminTournamentPlayersService } from './admin-tournament-players.service';
import { AdminTournamentsController } from './admin-tournaments.controller';
import { AdminTournamentsService } from './admin-tournaments.service';

// TRN-2A. APP_CLOCK is global (ClockModule). The audit row is written with the change, in one transaction, so
// AdminActionLogModule is not needed.
@Module({
  imports: [PrismaModule, AdminAuthFoundationModule, StorageModule, TournamentsModule, SuspectedIllegalMediaModule],
  // TRN-3A: the age-proof controller is first, so its fixed "age-proofs" path is matched before "admin/tournaments/:id".
  // TRN-4A: the matches controller (`admin/tournaments/:id/matches`) has a longer path than the tournament routes, so order does not matter.
  controllers: [AdminTournamentAgeProofsController, AdminTournamentPlayersController, AdminTournamentMatchesController, AdminTournamentFixturesController, AdminTournamentsController],
  providers: [AdminTournamentsService, AdminTournamentAgeProofsService, AdminTournamentPlayersService, AdminTournamentMatchesService, AdminTournamentMatchContactService, AdminTournamentFixturesService],
})
export class AdminTournamentsModule {}
