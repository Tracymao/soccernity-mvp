import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { AuthRateLimitModule } from '../auth/rate-limit/rate-limit.module';
import { PublicTalentsController } from './public-talents.controller';
import { PublicTalentsService } from './public-talents.service';

// DobEncryptionService (CryptoModule) and APP_CLOCK (ClockModule) are global.
@Module({
  imports: [PrismaModule, AuthRateLimitModule],
  controllers: [PublicTalentsController],
  providers: [PublicTalentsService],
})
export class PublicTalentsModule {}
