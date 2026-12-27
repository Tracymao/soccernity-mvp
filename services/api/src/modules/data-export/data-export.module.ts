import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { CryptoModule } from '../../crypto/crypto.module';
import { StorageModule } from '../../storage/storage.module';
import { AuthFoundationModule } from '../auth/auth-foundation.module';
import { TwoFactorModule } from '../two-factor/two-factor.module';
import { DataExportController } from './data-export.controller';
import { DataExportSweepService } from './data-export-sweep.service';
import { DataExportService } from './data-export.service';

// backend/b060-data-export (B-060; Decision Log #472 (g)). AuthFoundationModule: JwtAuthGuard and PasswordService.
// TwoFactorModule: the code check for an account that has two-factor on. StorageModule: the private file. CryptoModule: the date of birth is stored encrypted and decrypted for its owner.
// APP_CLOCK comes from the global ClockModule; ScheduleModule is registered once in app.module.ts.
@Module({
  imports: [PrismaModule, AuthFoundationModule, StorageModule, CryptoModule, TwoFactorModule],
  controllers: [DataExportController],
  providers: [DataExportService, DataExportSweepService],
})
export class DataExportModule {}
