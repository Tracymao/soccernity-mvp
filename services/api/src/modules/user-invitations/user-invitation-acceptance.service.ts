import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

// sprint-6/user-invitations (Decision Log #865). Called after an account's email verification succeeds: a PENDING invitation
// for the same (normalised) address becomes accepted. It never touches a sign-up rule, never fails the verification (the
// caller fires and logs), and matches on the address only, so a person who changed the email on the form is simply not matched.
@Injectable()
export class UserInvitationAcceptanceService {
  private readonly logger = new Logger(UserInvitationAcceptanceService.name);

  constructor(private readonly prisma: PrismaService) {}

  async markAcceptedForVerifiedUser(userId: string, now: Date = new Date()): Promise<number> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
    if (!user) return 0;
    const result = await this.prisma.userInvitation.updateMany({
      where: { email: user.email.trim().toLowerCase(), status: 'pending', expiresAt: { gt: now } },
      data: { status: 'accepted', acceptedAt: now, acceptedUserId: userId },
    });
    return result.count;
  }

  markAcceptedInBackground(userId: string): void {
    void this.markAcceptedForVerifiedUser(userId).catch((err: Error) =>
      this.logger.warn(`Could not mark an invitation accepted for a verified account: ${err.message}`),
    );
  }
}
