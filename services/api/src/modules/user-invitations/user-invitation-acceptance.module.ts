import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { UserInvitationAcceptanceService } from './user-invitation-acceptance.service';

// The leaf module the registration flow imports: marks an invitation accepted once the invited address is verified.
@Module({
  imports: [PrismaModule],
  providers: [UserInvitationAcceptanceService],
  exports: [UserInvitationAcceptanceService],
})
export class UserInvitationAcceptanceModule {}
