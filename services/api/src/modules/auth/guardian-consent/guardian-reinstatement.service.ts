import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { DobEncryptionService } from '../../../crypto/dob-encryption.service';
import { PrismaService } from '../../../prisma/prisma.service';
import { isGuardianNoticeWithheld } from '../../guardian-security-notice/guardian-notice-withhold.util';
import { RegistrationEmailService } from '../registration/email/registration-email.service';
import { computeWithdrawalTokenExpiresAt } from './consent-token.constants';
import { isReinstatable, isStillUnder18, reinstatementDeadline } from './reinstatement.util';

// CH-H34: the guardian asks for a reinstatement link, and the page checks the one they opened. Giving consent
// again is NOT here: it goes through the same summary, card and confirm routes as the first consent, which
// accept the reinstatement token (GuardianConsentService.confirmConsent).

export type ReinstatementLinkState = 'ready' | 'expired' | 'window_closed';

const MINOR_SELECT = {
  id: true,
  displayName: true,
  accountStatus: true,
  pendingDeletionAt: true,
  isMinor: true,
  dateOfBirth: true,
} as const;

@Injectable()
export class GuardianReinstatementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly emailService: RegistrationEmailService,
    private readonly dobEncryption: DobEncryptionService,
  ) {}

  // Takes the MINOR's email, like requestWithdrawal, and returns nothing either way. The link only ever goes to
  // the guardian address on record.
  async requestLink(email: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
      select: MINOR_SELECT,
    });
    if (!user) return;
    const guardian = await this.prisma.guardian.findUnique({ where: { minorUserId: user.id } });
    const now = new Date();
    if (!guardian || !(await this.eligible(guardian, user, now))) return;
    // A card charge still awaiting its refund must keep its record (CardRefundRetrySweepService finds it by
    // these columns). It settles within the hour and the guardian can ask again.
    if (guardian.cardVerifiedAt && !guardian.cardRefundedAt) return;

    // One live link per guardian: this overwrites any earlier one. It never outlives the deletion date.
    const token = randomUUID();
    const expiresAt = new Date(
      Math.min(
        computeWithdrawalTokenExpiresAt(this.config).getTime(),
        reinstatementDeadline(user.pendingDeletionAt!).getTime(),
      ),
    );
    const issued = await this.prisma.guardian.updateMany({
      where: { id: guardian.id, consentStatus: 'declined', refusalDeletionAt: guardian.refusalDeletionAt },
      data: {
        reinstatementToken: token,
        reinstatementTokenExpiresAt: expiresAt,
        // Consent is given again with the same checks, so any card step starts afresh.
        stripePaymentIntentId: null,
        cardVerifiedAt: null,
        cardRefundedAt: null,
      },
    });
    if (issued.count !== 1) return;
    await this.emailService.sendGuardianReinstatementLinkEmail(guardian.email, token, user.displayName);
  }

  // For the page that the emailed link opens. An unknown, used or replaced token reads as 'expired'; so does one
  // whose account has since been deleted (its Guardian row is gone).
  async checkLink(token: string): Promise<{ state: ReinstatementLinkState }> {
    const guardian = await this.prisma.guardian.findUnique({ where: { reinstatementToken: token } });
    if (!guardian || !guardian.reinstatementTokenExpiresAt) return { state: 'expired' };
    const user = await this.prisma.user.findUnique({ where: { id: guardian.minorUserId }, select: MINOR_SELECT });
    const now = new Date();
    if (!user || !(await this.eligible(guardian, user, now))) return { state: 'window_closed' };
    if (guardian.reinstatementTokenExpiresAt.getTime() < now.getTime()) return { state: 'expired' };
    return { state: 'ready' };
  }

  private async eligible(
    guardian: Parameters<typeof isReinstatable>[0],
    user: { id: string; accountStatus: string; pendingDeletionAt: Date | null; isMinor: boolean; dateOfBirth: string | null },
    now: Date,
  ): Promise<boolean> {
    return (
      isReinstatable(guardian, user, now) &&
      isStillUnder18(user.dateOfBirth, (v) => this.dobEncryption.decrypt(v), now) &&
      // B-280: an admin has stopped notices to this guardian; do not hand them a way back in.
      !(await isGuardianNoticeWithheld(this.prisma, user.id))
    );
  }
}
