import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../../prisma/prisma.service';
import { GuardianSecurityNoticeService } from '../../../guardian-security-notice/guardian-security-notice.service';
import { DEFAULT_RESET_TOKEN_TTL_MINUTES } from '../../password-reset/reset-token.constants';
import { LockoutLinkKind, ResetTokenStore } from '../../password-reset/reset-token.store';
import { RegistrationEmailService } from '../../registration/email/registration-email.service';
import { AuthLimitsStore, lockoutClaimKeyFor } from './auth-limits.store';

// The lock that just happened: which budget was spent, and how long that lock lasts (the spent counter's remaining
// time, in whole seconds).
export interface LockEvent {
  kind: LockoutLinkKind;
  windowSeconds: number;
}

// The lockout email. When an account becomes locked (an account-and-IP pair spends its failed-login budget, or the
// account-wide ceiling is spent) the account's registered address gets ONE plain email: the account is temporarily
// locked, here is a link to set a new password. Rules (all deliberate):
//
// - The link is a password reset link (ResetTokenStore.issueLockoutLink): single use, valid for the whole lock window
//   (and never shorter than a normal reset link, so an owner who reads the email late still has it), NOT counted
//   against the 3-per-hour forgot-password cap (it is issued here, not through that route), and kept out of the pool of
//   three forgot-password links, so an anonymous forgot-password request can neither replace nor push it out. Using it
//   to set a new password also clears the failed-attempt counters and the lock (PasswordResetService.resetPassword).
// - Only if an account exists for that email. An unknown address does nothing, so the feature cannot be used
//   to probe which addresses are registered (and the lookup runs in the background for real and unknown
//   addresses alike, so the login response and its timing are identical either way).
// - Fire-and-forget. notifyInBackground() returns immediately; the lookup, the claim, the link and the send all happen
//   after the response is on its way, and any failure is logged, never raised.
// - ONCE per lock: an atomic Redis SET NX (claim()) per account and kind of lock, held for as long as the link lives, so
//   a second lock event while a link is live issues nothing and nobody can replace the live link. A claim is given
//   back, and the link withdrawn, if nothing could be sent (no usable web-app link, provider refused), so a later lock
//   can try again.
// - The email says nothing about the guesser: no IP, no times, no count.
// - For a minor's account the email goes to the account's OWN address only. The confirmed guardian is told separately
//   (GuardianSecurityNoticeService, event login_locked, its own one-per-24-hours throttle), and that notice carries no link.
@Injectable()
export class LoginLockoutNotifier {
  private readonly logger = new Logger(LoginLockoutNotifier.name);
  private readonly resetTokenTtlSeconds: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly store: AuthLimitsStore,
    private readonly email: RegistrationEmailService,
    private readonly guardianNotices: GuardianSecurityNoticeService,
    private readonly resetTokens: ResetTokenStore,
    @Inject(ConfigService) config: ConfigService,
  ) {
    this.resetTokenTtlSeconds =
      (Number(config.get('RESET_TOKEN_TTL_MINUTES')) || DEFAULT_RESET_TOKEN_TTL_MINUTES) * 60;
  }

  // `normalisedEmail` must already be trimmed and lower-cased (the login lookup key).
  notifyInBackground(normalisedEmail: string, lock: LockEvent): void {
    void this.notify(normalisedEmail, lock).catch((err) => {
      this.logger.warn(`Login lockout notice failed: ${(err as Error)?.message ?? err}`);
    });
  }

  async notify(normalisedEmail: string, lock: LockEvent): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { email: normalisedEmail },
      select: { id: true, email: true, accountStatus: true },
    });
    // No account, or an anonymised one whose address is a placeholder nobody can read.
    if (!user || user.accountStatus === 'deleted') return;

    // B-275 (Decision Log #456): a minor's CONFIRMED guardian is told too, independently of the account's own
    // email below (own throttle: one per account per 24 hours, skipped if Redis is down). Runs in the background and
    // never throws, so it can neither delay nor block the account's own email.
    this.guardianNotices.notifyInBackground(user.id, 'login_locked');

    // The link outlives the lock window, never the other way round.
    const linkSeconds = Math.max(Math.ceil(lock.windowSeconds), this.resetTokenTtlSeconds);
    const claimKey = lockoutClaimKeyFor(lock.kind, normalisedEmail);
    const claimed = await this.store.claim(claimKey, linkSeconds);
    if (claimed !== true) return;

    let sent = false;
    try {
      const issued = await this.resetTokens.issueLockoutLink(user.id, lock.kind, linkSeconds);
      sent = await this.email.sendLoginLockoutNoticeEmail(user.email, issued.token);
    } finally {
      if (!sent) {
        await this.store.clear(claimKey);
        await this.resetTokens.revokeLockoutLink(user.id, lock.kind).catch(() => undefined);
      }
    }
  }
}
