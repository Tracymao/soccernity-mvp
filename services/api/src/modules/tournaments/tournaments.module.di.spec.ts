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
import { TournamentAgeProofSweepService } from './tournament-age-proof-sweep.service';
import { AdminTournamentsService } from '../admin-tournaments/admin-tournaments.service';
import { DataExportModule } from '../data-export/data-export.module';
import { DataExportService } from '../data-export/data-export.service';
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
  expect(mod.get(TournamentAgeProofSweepService, { strict: false })).toBeDefined();
  // The age-limit check reads dates of birth, so the admin service must really be given the decryption service.
  expect((mod.get(AdminTournamentsService, { strict: false }) as unknown as { dobEncryption?: unknown }).dobEncryption).toBeDefined();
});

// The data export now asks the sign-in failed-attempt limiter and the two-factor service: both must resolve.
it('the data export module wires', async () => {
  process.env.DOB_ENCRYPTION_KEY = process.env.DOB_ENCRYPTION_KEY ?? 'a'.repeat(64);
  const mod = await Test.createTestingModule({
    imports: [ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }), ClockModule, CryptoModule, DataExportModule],
  })
    .overrideProvider(PrismaService).useValue({})
    .overrideProvider(RedisService).useValue({})
    .compile();
  expect(mod.get(DataExportService, { strict: false })).toBeDefined();
});
