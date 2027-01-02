import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ServerClient } from 'postmark';
import { emailLogoUrl, renderEmailButton, renderEmailLayout } from '../../registration/email/email-layout';
import { expiryText } from '../../registration/email/expiry-text';
import { buildWebAppLink } from '../../registration/email/web-app-link.util';
import { addressRef, safeErrorMessage } from '../../../../logging/log-safety';

// Decision Log #17 (Build Plan Section 9): Postmark is the chosen
// transactional email provider — same pattern as
// registration/email/registration-email.service.ts and
// src/instrument.ts's Sentry DSN (PR #8): wired to activate
// automatically the instant a real value replaces .env.example's
// EMAIL_PROVIDER_API_KEY placeholder. Creating the actual Postmark
// account and swapping in a real key is a human action (billing,
// domain/DKIM verification), out of this PR's scope; until then,
// `isLive` stays false and this service logs the would-be send instead
// of calling Postmark.
//
// W1-B: no branch logs the address, the link or the token. A line carries a short salted reference for the
// recipient (`ref:1a2b3c4d`), send success/failure and Postmark's MessageID. The not-live branch used to print the
// full reset link for local testing; it no longer does (render the message with `npm run email:preview` instead).
// CH-H18: the same branded layout as every other email. Exported for the preview script and the specs.
export function renderPasswordResetHtml(
  subject: string,
  resetLink: string,
  webAppBaseUrl: string | undefined,
  expiryMinutes: number,
): string {
  return renderEmailLayout({
    title: subject,
    bodyHtml:
      `<p>We received a request to reset your Soccernity password.</p>` +
      renderEmailButton('Reset your password', resetLink) +
      `<p>The link works once and expires in ${expiryText(expiryMinutes)}.</p>` +
      `<p>If you did not request this, you can safely ignore this email.</p>`,
    logoUrl: emailLogoUrl(webAppBaseUrl),
  });
}

@Injectable()
export class PasswordResetEmailService {
  private readonly logger = new Logger(PasswordResetEmailService.name);
  private readonly isLive: boolean;
  private readonly postmarkClient?: ServerClient;
  private readonly fromEmail?: string;

  constructor(private readonly config: ConfigService) {
    const apiKey = this.config.get<string>('EMAIL_PROVIDER_API_KEY')?.trim();
    this.isLive = Boolean(apiKey) && apiKey !== 'replace-me';
    if (this.isLive) {
      this.postmarkClient = new ServerClient(apiKey!);
      this.fromEmail = this.config.get<string>('POSTMARK_FROM_EMAIL')?.trim();
    }
  }

  // `expiryMinutes` is the lifetime the token was actually issued with, so the email never states another figure.
  async sendPasswordResetEmail(email: string, resetToken: string, expiryMinutes: number): Promise<void> {
    // B-115 (Decision Log #468). The reset link is the whole point of this
    // email, so when WEB_APP_BASE_URL is unusable NOTHING is sent -- the same
    // rule, through the same helper, as the registration, guardian-consent and
    // withdrawal emails (B-016). The caller (PasswordResetService.forgotPassword)
    // returns the same generic answer either way, so the response never shows
    // that a mail was or was not sent. The error names the variable only: no
    // address and no token.
    // The link carries the code after the #, as the guardian links do.
    const resetLink = buildWebAppLink(this.config.get<string>('WEB_APP_BASE_URL'), '/reset-password', {}, {
      token: resetToken,
    });
    if (!resetLink) {
      this.logger.error(
        `[email] WEB_APP_BASE_URL is missing, a placeholder, or not https -- NOT sending "password-reset" ` +
          `because it would contain no usable link. Set WEB_APP_BASE_URL (docs/deployment.md).`,
      );
      return;
    }

    if (!this.isLive) {
      // Graceful no-op, matching src/instrument.ts's Sentry pattern: log that the send was simulated rather than
      // silently dropping it or throwing. Neither the link nor the token is written, in any branch.
      this.logger.log(
        `[email:not-live] EMAIL_PROVIDER_API_KEY not set — password-reset email to ${addressRef(email)} was NOT actually sent.`,
      );
      return;
    }

    // Never let a Postmark failure (network error, invalid/bounced
    // address, etc.) propagate — PasswordResetService already treats
    // this whole call as fire-and-forget-with-logging (see its own
    // .catch() call site), so the failure is caught and logged here, as
    // close to the actual API call as possible, rather than bubbling up
    // and failing the reset flow itself.
    try {
      const subject = 'Reset your Soccernity password';
      const result = await this.postmarkClient!.sendEmail({
        From: this.fromEmail ?? '',
        To: email,
        Subject: subject,
        HtmlBody: renderPasswordResetHtml(subject, resetLink, this.config.get<string>('WEB_APP_BASE_URL'), expiryMinutes),
        TextBody: `We received a request to reset your Soccernity password.\n\n${resetLink}\n\nThe link works once and expires in ${expiryText(expiryMinutes)}.\n\nIf you did not request this, you can safely ignore this email.`,
        MessageStream: 'outbound',
      });
      this.logger.log(`[email] sent password-reset email to ${addressRef(email)} (MessageID=${result.MessageID})`);
    } catch (err) {
      this.logger.error(`[email] failed to send password-reset email to ${addressRef(email)}: ${safeErrorMessage(err)}`);
    }
  }
}
