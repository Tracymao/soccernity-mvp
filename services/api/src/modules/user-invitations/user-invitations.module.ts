import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../../prisma/prisma.module';
import { AdminActionLogModule } from '../admin-action-log/admin-action-log.module';
import { AdminAuthFoundationModule } from '../admin/admin-auth-foundation.module';
import { AuthRateLimitModule } from '../auth/rate-limit/rate-limit.module';
import { RegistrationEmailService } from '../auth/registration/email/registration-email.service';
import { UserInvitationAcceptanceService } from './user-invitation-acceptance.service';
import { UserInvitationsRetentionService } from './user-invitations-retention.service';
import { UserInvitationsAdminController } from './user-invitations.admin.controller';
import { UserInvitationsPublicController } from './user-invitations.public.controller';
import { UserInvitationsService } from './user-invitations.service';

// sprint-6/user-invitations (Decision Log #865): invite people by email. RegistrationEmailService is provided here directly,
// the way every module outside auth/registration does it. The acceptance step (called by the registration flow after email
// verification) lives in UserInvitationAcceptanceModule, a leaf with no email dependency, so the registration module can
// import it without a cycle. ScheduleModule.forRoot() is registered once, globally, in app.module.ts.
@Module({
  imports: [PrismaModule, ConfigModule, AdminAuthFoundationModule, AdminActionLogModule, AuthRateLimitModule],
  controllers: [UserInvitationsAdminController, UserInvitationsPublicController],
  providers: [UserInvitationsService, UserInvitationsRetentionService, RegistrationEmailService],
})
export class UserInvitationsModule {}
