import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../../prisma/prisma.module';
import { AdminActionLogModule } from '../admin-action-log/admin-action-log.module';
import { AdminAuthFoundationModule } from '../admin/admin-auth-foundation.module';
import { AuthFoundationModule } from '../auth/auth-foundation.module';
import { AuthRateLimitModule } from '../auth/rate-limit/rate-limit.module';
import { RegistrationEmailService } from '../auth/registration/email/registration-email.service';
import { PublicTalentsController } from './public-talents.controller';
import { PublicTalentsService } from './public-talents.service';
import { TalentsAdminController } from './talents-admin.controller';
import { TalentsAdminService } from './talents-admin.service';
import { FeatureOnHomeController, GuardianFeatureController } from './talents-consent.controller';
import { TalentsConsentService } from './talents-consent.service';

// DobEncryptionService (CryptoModule) and APP_CLOCK (ClockModule) are global.
// PublicTalentsService is shared so that every takedown purges the one cache.
@Module({
  imports: [PrismaModule, ConfigModule, AuthRateLimitModule, AuthFoundationModule, AdminAuthFoundationModule, AdminActionLogModule],
  controllers: [PublicTalentsController, TalentsAdminController, FeatureOnHomeController, GuardianFeatureController],
  providers: [PublicTalentsService, TalentsAdminService, TalentsConsentService, RegistrationEmailService],
})
export class PublicTalentsModule {}
