import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { AdminAuthFoundationModule } from '../admin/admin-auth-foundation.module';
import { AdminTournamentsController } from './admin-tournaments.controller';
import { AdminTournamentsService } from './admin-tournaments.service';

// TRN-2A. APP_CLOCK is global (ClockModule). The audit row is written with the change, in one transaction, so
// AdminActionLogModule is not needed.
@Module({
  imports: [PrismaModule, AdminAuthFoundationModule],
  controllers: [AdminTournamentsController],
  providers: [AdminTournamentsService],
})
export class AdminTournamentsModule {}
