import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { ClockModule } from '../../clock/clock.module';
import { CryptoModule } from '../../crypto/crypto.module';
import { TournamentsModule } from './tournaments.module';
import { AdminTournamentsModule } from '../admin-tournaments/admin-tournaments.module';
import { GrassrootsModule } from '../grassroots/grassroots.module';
import { TournamentPlayersService } from './tournament-players.service';
import { AdminTournamentAgeProofsService } from '../admin-tournaments/admin-tournament-age-proofs.service';

// TRN-3A: the modules that hold the player services, the guardian emails, the private store and the admin age-proof review
// resolve every dependency (a mistake here is otherwise only found when the app starts).
it('the tournament, admin tournament and grassroots modules wire', async () => {
  process.env.DOB_ENCRYPTION_KEY = process.env.DOB_ENCRYPTION_KEY ?? 'a'.repeat(64);
  const mod = await Test.createTestingModule({
    imports: [ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }), ClockModule, CryptoModule, TournamentsModule, AdminTournamentsModule, GrassrootsModule],
  })
    .overrideProvider(PrismaService).useValue({})
    .overrideProvider(RedisService).useValue({})
    .compile();
  expect(mod.get(TournamentPlayersService)).toBeDefined();
  expect(mod.get(AdminTournamentAgeProofsService, { strict: false })).toBeDefined();
});
