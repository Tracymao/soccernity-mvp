import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { AuthFoundationModule } from '../auth/auth-foundation.module';
import { CompetitionPlayerController } from './competition-player.controller';
import { CompetitionPlayerService } from './competition-player.service';
import { CompetitionVotingService } from './competition-voting.service';

// R116 (B-100 / B-052): the player API. The lifecycle is modules/competition, the admin API
// modules/admin-competitions.
@Module({
  imports: [PrismaModule, AuthFoundationModule],
  controllers: [CompetitionPlayerController],
  providers: [CompetitionPlayerService, CompetitionVotingService],
})
export class CompetitionPlayerModule {}
