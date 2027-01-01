import { Injectable, Logger, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { AdminActionLogService } from '../admin-action-log/admin-action-log.service';
import { ADMIN_ACTION_LOG_ACTIONS, ADMIN_ACTION_LOG_TARGET_TYPES } from '../admin-action-log/admin-action-log.constants';
import { firstNameOf } from '../account-emails/account-email.service';
import { AdminTokenService } from '../admin/token/admin-token.service';
import { PasswordService } from '../auth/password/password.service';
import { AuthLimitsService } from '../auth/rate-limit/auth-limits/auth-limits.service';
import { DEFAULT_RESET_TOKEN_TTL_MINUTES } from '../auth/password-reset/reset-token.constants';
import { InvalidResetTokenError } from '../auth/password-reset/reset-token.errors';
import { RegistrationEmailService } from '../auth/registration/email/registration-email.service';
import { buildWebAppLink } from '../auth/registration/email/web-app-link.util';
import { AdminResetTokenStore } from './admin-reset-token.store';

// The ONE answer for a token that cannot be used, whatever the reason (unknown, malformed, wrong secret, used, expired).
export const STAFF_RESET_LINK_UNUSABLE_MESSAGE = "This link can't be used. It may have expired or been used already.";
export const STAFF_RESET_EMAIL_FAILED_MESSAGE = "We couldn't send the email. Try again later.";
export const STAFF_RESET_PATH = '/reset-password';

// TRN-4O1. Issues, sends and consumes the staff "set a new password" link. NOTHING here ever returns, logs or records the
// token, the link or a password: the token exists only in the email and in the Redis store as a hash.
@Injectable()
export class AdminPasswordResetService {
  private readonly logger = new Logger(AdminPasswordResetService.name);
  private readonly ttlMinutes: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly store: AdminResetTokenStore,
    private readonly passwordService: PasswordService,
    private readonly adminTokenService: AdminTokenService,
    private readonly emails: RegistrationEmailService,
    private readonly limits: AuthLimitsService,
    private readonly actionLog: AdminActionLogService,
    private readonly config: ConfigService,
  ) {
    // The same expiry as the user reset (RESET_TOKEN_TTL_MINUTES, default 60).
    this.ttlMinutes = Number(config.get('RESET_TOKEN_TTL_MINUTES')) || DEFAULT_RESET_TOKEN_TTL_MINUTES;
  }

  // Called by AdminStaffRolesService AFTER it has checked authority, self, removed and suspended. Charges the per-target and
  // per-caller limits, makes the token (replacing any earlier one) and emails it to the staff member's own address. The
  // audit row is written by the caller, inside its own transaction, before this runs. If the email cannot be sent the token
  // is withdrawn again and the caller gets a plain error.
  async sendLink(
    callerAdminId: string,
    target: { id: string; email: string; fullName: string },
  ): Promise<void> {
    await this.limits.enforceStaffPasswordResetRequest(callerAdminId, target.id);

    const link = buildWebAppLink(this.config.get<string>('ADMIN_APP_BASE_URL'), STAFF_RESET_PATH, {});
    // No usable admin app address: no link can be built, so make no token at all.
    if (!link) return this.failSend(target.id, false);

    const issued = await this.store.issue(target.id, this.ttlMinutes);
    let sent = false;
    try {
      // The link carries the code after the #, as the guardian links do.
      const fullLink = buildWebAppLink(this.config.get<string>('ADMIN_APP_BASE_URL'), STAFF_RESET_PATH, {}, { token: issued.token });
      sent = await this.emails.sendStaffPasswordResetEmail(target.email, firstNameOf(target.fullName), fullLink, this.ttlMinutes);
    } catch {
      // Never log the error object: it could carry the recipient or the link. The cause is logged by the email service.
      sent = false;
    }
    if (!sent) return this.failSend(target.id, true);

    this.logger.log(`Admin ${callerAdminId} sent a password-reset link to staff account ${target.id}.`);
  }

  private async failSend(targetId: string, tokenIssued: boolean): Promise<never> {
    if (tokenIssued) await this.store.revokeFor(targetId);
    throw new ServiceUnavailableException({
      statusCode: 503,
      error: 'Service Unavailable',
      code: 'staff_reset_email_failed',
      message: STAFF_RESET_EMAIL_FAILED_MESSAGE,
    });
  }

  // POST /admin/auth/reset-password. Public. Consumes the token (single use), sets the password, ends every session and refresh
  // token of that account. Two-factor is not touched. Every bad token gets the one identical answer.
  async completeReset(rawToken: string, newPassword: string): Promise<void> {
    let ownerId: string;
    try {
      ownerId = (await this.store.verifyAndConsume(rawToken)).userId;
    } catch (err) {
      if (err instanceof InvalidResetTokenError) throw this.unusable();
      throw err;
    }

    // The account must still be one that can sign in. A link issued before it was deactivated, removed or deleted cannot be
    // used: the same identical answer, so a probe learns nothing about the account.
    const admin = await this.prisma.adminUser.findUnique({ where: { id: ownerId }, select: { id: true, accountStatus: true } });
    if (!admin || admin.accountStatus !== 'active') throw this.unusable();

    const passwordHash = await this.passwordService.hash(newPassword);
    // The new password and its audit row are one transaction. Ending the sessions is in the token store (not the
    // database), so it follows the commit.
    await this.prisma.$transaction(async (tx) => {
      await tx.adminUser.update({ where: { id: ownerId }, data: { passwordHash } });
      await this.actionLog.record(
        ownerId,
        ADMIN_ACTION_LOG_ACTIONS.ADMIN_STAFF_PASSWORD_RESET_COMPLETED,
        ADMIN_ACTION_LOG_TARGET_TYPES.ADMIN_USER,
        ownerId,
        undefined,
        tx,
      );
    });
    await this.adminTokenService.revokeAllSessionsForAdmin(ownerId);
  }

  private unusable(): UnauthorizedException {
    return new UnauthorizedException({
      statusCode: 401,
      error: 'Unauthorized',
      code: 'reset_link_unusable',
      message: STAFF_RESET_LINK_UNUSABLE_MESSAGE,
    });
  }
}
