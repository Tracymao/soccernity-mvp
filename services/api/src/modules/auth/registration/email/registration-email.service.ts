import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ServerClient } from 'postmark';
import {
  RECOVERY_CANCEL_PATH,
  RECOVERY_CONFIRM_PATH,
  RECOVERY_GUARDIAN_PATH,
} from '../../../two-factor/recovery/two-factor-recovery.constants';
import { DEFAULT_EMAIL_VERIFICATION_TTL_MS } from '../email-verification/email-verification-token.store';
import { emailLogoUrl, renderEmailButton, renderEmailFallback, renderEmailLayout, renderEmailList } from './email-layout';
import { sanitizeEmailName } from './email-name.util';
import { escapeHtml } from './escape-html';
import { indefiniteArticle } from './indefinite-article.util';
import { buildWebAppLink } from './web-app-link.util';
import { expiryText } from './expiry-text';
import { addressRef, safeErrorMessage } from '../../../../logging/log-safety';
import { GUARDIAN_APPROVAL_STATEMENTS } from '../../../tournaments/tournament-player.constants';

// sprint-1/guardian-consent-decline-withdraw-expiry added the five
// guardian-consent lifecycle templates below the original two. Four of
// them go to the MINOR (not the guardian) — Build Plan Section 8.3's flow
// only ever emailed the guardian, so a minor whose account was restricted
// had no way to learn what had happened to it. "Notify the minor plainly
// why" is a safeguarding requirement of that PR's brief, not a nicety.
// feat/public-report-submission added 'public-report-acknowledgement' —
// see RegistrationEmailService.sendPublicReportAcknowledgementEmail's
// own comment for why this generic email-service abstraction (built for
// the registration/guardian-consent flows) is the right place for a
// moderation-adjacent email too, rather than a new service.
export type RegistrationEmailTemplate =
  | 'verify-email'
  | 'guardian-consent'
  | 'guardian-consent-withdrawal-request'
  | 'guardian-approved-minor'
  | 'guardian-consent-declined'
  | 'guardian-reinstatement-link'
  | 'guardian-reinstatement-confirmed'
  | 'account-reinstated-by-guardian'
  | 'guardian-consent-withdrawn'
  | 'guardian-consent-reminder'
  | 'guardian-consent-decline-lapse-reminder'
  | 'guardian-consent-expired'
  | 'guardian-minor-turned-18'
  | 'guardian-email-replaced'
  | 'guardian-security-notice'
  | 'guardian-safety-notice'
  | 'guardian-feature-request'
  | 'guardian-roster-request'
  | 'guardian-tournament-consent'
  | 'guardian-tournament-consent-given'
  | 'guardian-tournament-withdraw-link'
  | 'guardian-tournament-consent-withdrawn'
  | 'two-factor-recovery-link'
  | 'two-factor-recovery-guardian-link'
  | 'two-factor-recovery-minor-notice'
  | 'two-factor-recovery-waiting'
  | 'two-factor-recovery-completed'
  | 'two-factor-recovery-approved'
  | 'two-factor-recovery-declined'
  | 'public-report-acknowledgement'
  | 'report-actioned'
  | 'appeal-decision'
  | 'username-revoked'
  | 'login-lockout-notice'
  | 'contact-enquiry-notification'
  | 'email-change-verify'
  | 'email-change-notice'
  | 'email-change-unavailable'
  | 'signup-confirm'
  | 'signup-existing-account'
  | 'password-changed'
  | 'password-reset-completed'
  | 'welcome'
  | 'staff-account-created'
  | 'staff-password-reset'
  | 'member-invitation'
  | 'account-deletion-requested'
  | 'account-deletion-cancelled'
  | 'account-deactivated'
  | 'account-suspended'
  | 'account-reinstated';

export const INVITATION_SUBJECT = "You're invited to join Soccernity";

export interface InvitationEmailItem {
  to: string;
  /** The sign-up link carrying the token (`/signup#invite=<token>`). */
  link: string;
  /** The public opt-out page link. */
  optOutLink: string;
}
export interface InvitationSendResult {
  to: string;
  ok: boolean;
  errorCode: string | null;
}

export interface OutboundRegistrationEmail {
  to: string;
  subject: string;
  template: RegistrationEmailTemplate;
  data: Record<string, string>;
}

// backend/b276-two-factor-recovery (B-276). The two-factor RECOVERY emails carry single-use links that remove a
// security control, and they go to a named person's mailbox. For these templates nothing identifying is written to
// the log (no recipient, no data, so no token and no link), live or not. The older templates keep their existing
// logging, which is deliberate for dev (see dispatch()).
const RECOVERY_TEMPLATES: ReadonlySet<RegistrationEmailTemplate> = new Set<RegistrationEmailTemplate>([
  // W1-D: the sign-in lock email now carries a single-use password reset link, so it is logged like the recovery emails.
  'login-lockout-notice',
  'two-factor-recovery-link',
  'two-factor-recovery-guardian-link',
  'two-factor-recovery-minor-notice',
  'two-factor-recovery-waiting',
  'two-factor-recovery-completed',
  'two-factor-recovery-approved',
  'two-factor-recovery-declined',
  // sprint-6/user-invitations (Decision Log #865): carries a single-use sign-up link and goes to an address that has NOT
  // asked to be on any list; no recipient, link or token reaches a log.
  'member-invitation',
  // backend/email-change: the verify email carries a single-use link that changes the account's address; the link
  // must not reach a log. The notice (to the OLD address) is quiet too: it names an account holder's mailbox.
  'email-change-verify',
  'email-change-notice',
  // Decision Log #476: goes to an address that belongs to SOMEONE ELSE, so it is quiet too.
  'email-change-unavailable',
  // W2-A: the sign-up confirmation carries a single-use link and both sign-up emails go to an address somebody else may
  // have typed; neither the recipient nor the link reaches a log.
  'signup-confirm',
  'signup-existing-account',
  // A33-A: tells a person their deletion wait was cancelled by a sign-in and carries a reset link; goes to a named
  // person's mailbox, so neither the recipient nor the link reaches a log.
  'account-deletion-cancelled',
  // Decision Log #1064: the same kind of email, when the person's account was switched off.
  'account-deactivated',
  // backend/b291-suspension-on-report (B-291): a safety action on a named person's account; the recipient and the
  // reason line are not written to a log, live or not.
  'account-suspended',
  'account-reinstated',
  // TRN-4O1: a single-use link that sets a staff member's password. Neither the link nor the recipient reaches a log.
  'staff-password-reset',
  // CH-H34: a single-use link that reopens a child's account must not reach a log.
  'guardian-reinstatement-link',
  // TRN-3A: a single-use consent link, a withdraw link and a notice about a child. Nothing identifying is logged.
  'guardian-tournament-consent',
  'guardian-tournament-consent-given',
  'guardian-tournament-withdraw-link',
  'guardian-tournament-consent-withdrawn',
]);

// Decision Log #17 (Build Plan Section 9): Postmark is the chosen
// transactional email provider. Wired to activate automatically the
// instant a real value replaces .env.example's EMAIL_PROVIDER_API_KEY
// placeholder ("replace-me") — exactly src/instrument.ts's existing
// Sentry-DSN pattern (PR #8). Creating the actual Postmark account and
// swapping in a real key is a human action (billing, domain/DKIM
// verification) outside this PR's scope; until that happens,
// `isConfigured` stays false and this service logs the would-be send
// instead of calling Postmark, so the existing test suite (and any
// dev/local run) never needs a live account or network access.
//
// No Postmark message templates exist yet (that's also account-side
// setup) — the live branch below builds a minimal inline HTML/text body
// per template rather than calling `sendEmailWithTemplate`. Also note:
// unlike the not-live branch (which deliberately logs the raw token for
// dev/manual testing), the live branch never logs email content or
// tokens — only send success/failure and Postmark's MessageID.
const capitalise = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);

@Injectable()
export class RegistrationEmailService {
  private readonly logger = new Logger(RegistrationEmailService.name);
  private readonly isConfigured: boolean;
  private readonly postmarkClient?: ServerClient;
  private readonly fromEmail?: string;
  // Optional separate Postmark message stream for bulk invitation sends only. Read once at start-up. Unset (or blank) means
  // invitations keep using the default `outbound` stream, exactly as before.
  private readonly broadcastStream: string;

  constructor(private readonly config: ConfigService) {
    this.broadcastStream = this.config.get<string>('POSTMARK_BROADCAST_STREAM')?.trim() || 'outbound';
    const apiKey = this.config.get<string>('EMAIL_PROVIDER_API_KEY')?.trim();
    this.isConfigured = Boolean(apiKey) && apiKey !== 'replace-me';
    if (this.isConfigured) {
      this.postmarkClient = new ServerClient(apiKey!);
      this.fromEmail = this.config.get<string>('POSTMARK_FROM_EMAIL')?.trim();
    }
  }

  // W2-A. To the address someone asked to sign up with, when that address has no account yet. The link opens apps/web's
  // /verify-email page with the token after `#` (never sent to a server). No name and nothing else the person typed
  // is in this email: the address may belong to somebody else.
  async sendSignupConfirmationEmail(to: string, token: string): Promise<void> {
    const link = this.linkFor('signup-confirm', '/verify-email', token, true);
    if (!link) return;
    await this.dispatch({
      to,
      subject: 'Confirm your email to finish creating your Soccernity account',
      template: 'signup-confirm',
      data: { link },
    });
  }

  // W2-A. To the address someone asked to sign up with, when that address already has an account. No link that creates or
  // changes anything: only where to sign in and where to reset a password. Nothing the requester typed is in it.
  async sendSignupExistingAccountEmail(to: string): Promise<void> {
    const base = this.config.get<string>('WEB_APP_BASE_URL');
    const signInLink = buildWebAppLink(base, '/login', {});
    const resetLink = buildWebAppLink(base, '/forgot-password', {});
    if (!signInLink || !resetLink) {
      this.logger.error(
        `[email] WEB_APP_BASE_URL is missing, a placeholder, or not https -- NOT sending "signup-existing-account" ` +
          `because it would contain no usable link. Set WEB_APP_BASE_URL (docs/deployment.md).`,
      );
      return;
    }
    await this.dispatch({
      to,
      subject: 'You already have a Soccernity account',
      template: 'signup-existing-account',
      data: { signInLink, resetLink },
    });
  }

  // B-016: carries a LINK to apps/web's /verify-email page (which reads the
  // token after `#`), not a bare code -- no screen accepts a typed code.
  async sendVerificationEmail(to: string, token: string): Promise<void> {
    const link = this.linkFor('verify-email', '/verify-email', token, true);
    if (!link) return;
    await this.dispatch({
      to,
      subject: 'Verify your Soccernity email',
      template: 'verify-email',
      data: { link },
    });
  }

  // Build Plan Section 8.3, step 3: "An email is sent to the guardian's
  // address with a unique, single-use consent link — no app install
  // required on the guardian's side." The link itself (a web page, per
  // step 4) is a frontend concern; this only queues the email carrying
  // the token.
  async sendGuardianConsentEmail(
    to: string,
    consentToken: string,
    minorDisplayName: string,
  ): Promise<void> {
    // W1-C: a name from a sign-up form is cleaned (60 characters, no line breaks or control characters) before it is
    // used in the subject or either body; the HTML body still escapes it.
    minorDisplayName = sanitizeEmailName(minorDisplayName);
    // B-016: the link opens apps/web's unauthenticated /guardian-consent/confirm
    // page (reads the token after `#`). No account, no app install, as step 3 requires.
    const link = this.linkFor('guardian-consent', '/guardian-consent/confirm', consentToken, true);
    if (!link) return;
    // B-112 / B-225 (Decision Log #414 item 1): a second link to the guardian
    // withdrawal REQUEST page, WITHOUT a token. The guardian keeps this email
    // after approving, and it is where they would look to take consent back
    // later. No token: a withdrawal token is only issued on request
    // (POST /auth/guardian-consent/withdraw/request, Decision Log #340), so the
    // page asks for the minor's email first. buildWebAppLink cannot return null
    // here because linkFor() above already accepted the same base URL.
    // The sentence that introduces this link, in both bodies below, is guardian-facing wording.
    // Cleared by the founder's review of 2026-11-22 (R108), no counsel review needed.
    const withdrawalPageLink = buildWebAppLink(
      this.config.get<string>('WEB_APP_BASE_URL'),
      '/guardian-consent/withdraw',
      {},
    );
    if (!withdrawalPageLink) return;
    await this.dispatch({
      to,
      // W2-A: the child's name is typed by the child and is not in the subject line, only in the body.
      subject: 'Consent requested for a Soccernity account',
      template: 'guardian-consent',
      data: { link, minorDisplayName, withdrawalPageLink },
    });
  }

  // ---------------------------------------------------------------
  // sprint-1/guardian-consent-decline-withdraw-expiry
  // ---------------------------------------------------------------

  // To the GUARDIAN. Carries the fresh, single-use withdrawal token
  // (Guardian.withdrawalToken) issued by
  // POST /auth/guardian-consent/withdraw/request. Deliberately the only
  // way that token ever reaches anyone: the request endpoint takes the
  // MINOR's email and always responds generically, so even a caller who
  // guessed a real minor's address learns nothing and the link itself
  // only ever lands in the guardian's own inbox.
  async sendGuardianWithdrawalRequestEmail(
    to: string,
    withdrawalToken: string,
    minorDisplayName: string,
  ): Promise<void> {
    // W1-C: a name from a sign-up form is cleaned (60 characters, no line breaks or control characters) before it is
    // used in the subject or either body; the HTML body still escapes it.
    minorDisplayName = sanitizeEmailName(minorDisplayName);
    // B-016 / B-112. The link carries the single-use token after `#` so the
    // page opens its Confirm step with the code pre-filled (Decision Log #414
    // item 1; the same route without a token is the request step). The code
    // stays in the body too: the designed confirm screen (Figma 6654:57) has a
    // "withdrawal code" input, so a guardian can paste it if the link fails.
    // The web page itself is FC6 (B-080); this path is the contract it adopts.
    const link = this.linkFor('guardian-consent-withdrawal-request', '/guardian-consent/withdraw', withdrawalToken, true);
    if (!link) return;
    await this.dispatch({
      to,
      subject: `Confirm withdrawing consent for ${minorDisplayName}'s Soccernity account`,
      template: 'guardian-consent-withdrawal-request',
      data: { link, withdrawalToken, minorDisplayName },
    });
  }

  // B-028 (Decision Log #373, #394 A5): To the MINOR, when their guardian
  // approves. Closes the audit's finding that confirmConsent sent nothing.
  // The wording is "approved, continue registration" -- NOT "everything is
  // switched on": approval is only the middle of the sign-up flow (#367), and
  // the account still has to complete its profile. Plain functional copy,
  // Cleared by the founder's review of 2026-11-22 (R108), no counsel review needed.
  //
  // The link goes to /login, deliberately and not to a Create Profile route:
  // the minor is usually logged out when this arrives, and the login response
  // tells the web app where to send them (`nextStep`, B-030), so /login is
  // correct before and after the Create Profile screen exists. It carries no
  // token, so unlike the other link emails there is nothing to protect in the
  // URL. As everywhere in this file, an unusable WEB_APP_BASE_URL means NO
  // email (a dead link is worse than none) -- see linkFor().
  async sendGuardianApprovedMinorEmail(to: string, minorDisplayName: string): Promise<void> {
    const link = buildWebAppLink(this.config.get<string>('WEB_APP_BASE_URL'), '/login', {});
    if (!link) {
      this.logger.error(
        `[email] WEB_APP_BASE_URL is missing, a placeholder, or not https -- NOT sending ` +
          `"guardian-approved-minor" because it would contain no usable link. ` +
          `Set WEB_APP_BASE_URL (docs/deployment.md).`,
      );
      return;
    }
    await this.dispatch({
      to,
      subject: 'Your guardian approved your Soccernity account',
      template: 'guardian-approved-minor',
      data: { minorDisplayName, link },
    });
  }

  // To the MINOR — the FINAL explicit decline. Since B-102 (Decision Log #389,
  // #395 B2) this is sent only for the THIRD decline of a consent request;
  // declines 1 and 2 send nothing (the minor sees the decline page inside the
  // account). The wording says the account is closed after the limit was
  // reached, without exposing a running count. Functional wording only.
  // Cleared by the founder's review of 2026-11-22 (R108), no counsel review needed.
  async sendConsentDeclinedEmail(to: string, minorDisplayName: string, graceDays: number, reinstatable = false): Promise<void> {
    await this.dispatch({
      to,
      subject: 'Your Soccernity account has been closed',
      template: 'guardian-consent-declined',
      data: { minorDisplayName, graceDays: String(graceDays), ...this.reinstateData(reinstatable) },
    });
  }

  // To the MINOR — their guardian withdrew consent that had previously
  // been given. Distinct copy from a plain decline: the account really
  // did work before, and saying "was not approved" would be false.
  async sendConsentWithdrawnEmail(to: string, minorDisplayName: string, graceDays: number, reinstatable = false): Promise<void> {
    await this.dispatch({
      to,
      subject: 'Guardian consent for your Soccernity account has been withdrawn',
      template: 'guardian-consent-withdrawn',
      data: { minorDisplayName, graceDays: String(graceDays), ...this.reinstateData(reinstatable) },
    });
  }

  // CH-H34. Covers the three emails below and the "your guardian can reinstate" paragraph added to the declined /
  // withdrawn / expired emails. Wording cleared by the founder (2026-12-03).
  private reinstateData(reinstatable: boolean): Record<string, string> {
    const reinstateLink = reinstatable
      ? buildWebAppLink(this.config.get<string>('WEB_APP_BASE_URL'), '/guardian-consent/reinstate', {})
      : null;
    return reinstateLink ? { reinstateLink } : {};
  }

  // To the GUARDIAN: the single-use reinstatement link.
  async sendGuardianReinstatementLinkEmail(to: string, token: string, minorDisplayName: string): Promise<void> {
    // W1-C: a name from a sign-up form is cleaned (60 characters, no line breaks or control characters) before it is
    // used in the subject or either body; the HTML body still escapes it.
    minorDisplayName = sanitizeEmailName(minorDisplayName);
    const link = this.linkFor('guardian-reinstatement-link', '/guardian-consent/reinstate', token, true);
    if (!link) return;
    await this.dispatch({
      to,
      subject: `Reinstate ${minorDisplayName}'s Soccernity account`,
      template: 'guardian-reinstatement-link',
      data: { link, minorDisplayName },
    });
  }

  // To the GUARDIAN, after reinstating. Sent even without a usable base URL (the link line is then left out).
  async sendGuardianReinstatementConfirmedEmail(to: string, minorDisplayName: string): Promise<void> {
    // W1-C: a name from a sign-up form is cleaned (60 characters, no line breaks or control characters) before it is
    // used in the subject or either body; the HTML body still escapes it.
    minorDisplayName = sanitizeEmailName(minorDisplayName);
    const link = buildWebAppLink(this.config.get<string>('WEB_APP_BASE_URL'), '/guardian-consent/withdraw', {});
    await this.dispatch({
      to,
      subject: `${minorDisplayName}'s Soccernity account has been reinstated`,
      template: 'guardian-reinstatement-confirmed',
      data: { minorDisplayName, ...(link ? { withdrawalPageLink: link } : {}) },
    });
  }

  // To the MINOR, at the minor's own address.
  async sendAccountReinstatedByGuardianMinorEmail(to: string, minorDisplayName: string): Promise<void> {
    const link = buildWebAppLink(this.config.get<string>('WEB_APP_BASE_URL'), '/login', {});
    await this.dispatch({
      to,
      subject: 'Your guardian has reinstated your Soccernity account',
      template: 'account-reinstated-by-guardian',
      data: { minorDisplayName, ...(link ? { link } : {}) },
    });
  }

  // To the MINOR — first expiry. Nobody has answered, and the platform has
  // just automatically re-sent the request. This is a nudge to go and ask
  // their guardian in person, and the one warning they get before the
  // second lapse becomes terminal, so it says so explicitly.
  async sendConsentReminderEmail(
    to: string,
    minorDisplayName: string,
    guardianEmail: string,
  ): Promise<void> {
    await this.dispatch({
      to,
      subject: 'Your Soccernity account is still waiting for guardian approval',
      template: 'guardian-consent-reminder',
      data: { minorDisplayName, guardianEmail },
    });
  }

  // B-126 (Decision Log #406 item 1). To the MINOR -- the platform's own chase of
  // a row that was declined at decline 1 or 2 and never reopened for
  // GUARDIAN_DECLINE_LAPSE_DAYS (default 14). It is NOT the 'guardian-consent-
  // reminder' above: that one says "the first request has now expired", which is
  // untrue here (the guardian answered; the minor did nothing). A new request
  // has gone to the guardian, and a second lapse of THAT request closes the
  // account, so this is the warning the unanswered-request path always gives
  // before closure. No decline count is mentioned (#395 B2).
  //
  // backend/b158-clear-guardian-email-tags (B-158, founder decision 2026-11-04): the founder has read this
  // wording and the accuracy check was done (the days come from GRACE_PERIOD_DAYS, the same constant the
  // deletion sweep uses; the lapse path is refuseConsentAndScheduleDeletion; the change-guardian-email screen
  // it points to exists). It is untagged and is not on the counsel
  // list.
  async sendConsentDeclineLapseReminderEmail(
    to: string,
    minorDisplayName: string,
    guardianEmail: string,
  ): Promise<void> {
    await this.dispatch({
      to,
      subject: 'Your Soccernity account still needs guardian approval',
      template: 'guardian-consent-decline-lapse-reminder',
      data: { minorDisplayName, guardianEmail },
    });
  }

  // To the MINOR — second expiry. The re-sent request also lapsed
  // unanswered, so it is treated as an implicit decline.
  // Wording fix (backend/w3e, Decision Log #407 follow-up): this email is also reached by a
  // request that was DECLINED once or twice, reopened by the stale-decline sweep
  // (B-126) and then not answered. The old text said "Your guardian did not
  // respond to either approval request", which is untrue for a guardian who did
  // respond (by declining). The wording now says only what is true on every
  // route here: the account was not approved in time. It names no history, no
  // decline count (#395 B2) and no guardian action.
  //
  // backend/b158-clear-guardian-email-tags (B-158, founder decision 2026-11-04): the founder has read this
  // wording and the accuracy check was done (graceDays comes from GRACE_PERIOD_DAYS, the same constant the
  // deletion sweep uses; "closed and scheduled for deletion" matches the second-lapse path through
  // refuseConsentAndScheduleDeletion). It is untagged and is not on
  // the counsel list.
  async sendConsentExpiredEmail(to: string, minorDisplayName: string, graceDays: number, reinstatable = false): Promise<void> {
    await this.dispatch({
      to,
      subject: 'Your Soccernity account was not approved in time',
      template: 'guardian-consent-expired',
      data: { minorDisplayName, graceDays: String(graceDays), ...this.reinstateData(reinstatable) },
    });
  }

  // sprint-1/age-reclassification-notifications: To the GUARDIAN, purely
  // informational -- the child turned 18 and the account is no longer
  // guardian-consent-gated. Asks nothing of them. Copy is founder-approved
  // verbatim. Guardian.name is a single full-name column (Decision Log
  // #63), so the greeting uses its first whitespace-delimited token.
  async sendGuardianMinorTurned18Email(
    to: string,
    minorDisplayName: string,
    guardianName: string,
  ): Promise<void> {
    // W1-C: a name from a sign-up form is cleaned (60 characters, no line breaks or control characters) before it is
    // used in the subject or either body; the HTML body still escapes it.
    minorDisplayName = sanitizeEmailName(minorDisplayName);
    guardianName = sanitizeEmailName(guardianName, '');
    await this.dispatch({
      to,
      subject: `An update on ${minorDisplayName}'s Soccernity account`,
      template: 'guardian-minor-turned-18',
      data: { minorDisplayName, guardianFirstName: guardianName.split(' ')[0] ?? '' },
    });
  }

  // safeguarding/guardian-email-change-endpoint (Decision Log #365): To the
  // PREVIOUS guardian address after a minor replaced it while consent was
  // pending. Tells the person who was originally asked that the request they
  // received no longer stands, so a minor cannot quietly swap a parent for
  // someone else with the parent none the wiser. Deliberately does NOT name
  // the new address (it may belong to a different person and the old holder
  // has no claim on it) and asks nothing of them beyond contacting support if
  // this is unexpected. Plain functional copy, NOT counsel-reviewed.
  async sendGuardianEmailReplacedEmail(to: string, minorDisplayName: string): Promise<void> {
    // W1-C: a name from a sign-up form is cleaned (60 characters, no line breaks or control characters) before it is
    // used in the subject or either body; the HTML body still escapes it.
    minorDisplayName = sanitizeEmailName(minorDisplayName);
    await this.dispatch({
      to,
      subject: `The Soccernity approval request for ${minorDisplayName} was withdrawn`,
      template: 'guardian-email-replaced',
      data: { minorDisplayName },
    });
  }

  // backend/b275-guardian-security-notices (B-275; Decision Log #456). To the CONFIRMED guardian of a minor, when a
  // security-related action happened on the minor's account (two-factor on/off, backup codes regenerated, password
  // changed or reset, sign-in locked). ONE template for every event: the caller (GuardianSecurityNoticeService)
  // passes the subject, the one-sentence summary and the time, all taken from the registry in
  // guardian-security-notice.constants.ts, so a new event needs no change here. The email says what happened and
  // when and NOTHING else: no IP address, device, location or other account data, no link.
  // Functional wording only. Cleared by the founder's review of 2026-11-22 (R108), no counsel review needed.
  async sendGuardianSecurityNoticeEmail(to: string, subject: string, summary: string, when: string): Promise<void> {
    await this.dispatch({
      to,
      subject,
      template: 'guardian-security-notice',
      data: { summary, when },
    });
  }

  // Talents (Decision Log #649). To the confirmed GUARDIAN of an under-16: may one
  // clip appear on the public homepage? The link is the only way to answer, so with
  // no usable link nothing is sent.
  async sendGuardianFeatureRequestEmail(to: string, minorDisplayName: string, token: string): Promise<void> {
    // W1-C: a name from a sign-up form is cleaned (60 characters, no line breaks or control characters) before it is
    // used in the subject or either body; the HTML body still escapes it.
    minorDisplayName = sanitizeEmailName(minorDisplayName);
    const link = this.linkFor('guardian-feature-request', '/guardian-consent/feature', token, true);
    if (!link) return;
    await this.dispatch({
      to,
      subject: `Can ${minorDisplayName}'s clip appear on the Soccernity homepage?`,
      template: 'guardian-feature-request',
      data: { minorDisplayName, link },
    });
  }

  // CH-H35: a guardian is asked whether their child may be listed as a player on a grassroots team. The link is the
  // only way to answer; with no usable link nothing is sent.
  async sendGuardianRosterRequestEmail(
    to: string,
    token: string,
    data: { minorDisplayName: string; teamName: string; teamCity: string; organiserName: string },
  ): Promise<void> {
    const link = this.linkFor('guardian-roster-request', '/guardian-consent/team', token, true);
    if (!link) return;
    // W1-C: the child's name is cleaned (60 characters, no line breaks or control characters) for the subject and bodies.
    const minorDisplayName = sanitizeEmailName(data.minorDisplayName);
    await this.dispatch({
      to,
      subject: `Can ${minorDisplayName} join a team on Soccernity?`,
      template: 'guardian-roster-request',
      data: { ...data, minorDisplayName, link },
    });
  }

  // TRN-3A: a guardian is asked whether their child may play for a team in a grassroots tournament. The link is the
  // only way to answer; with no usable link nothing is sent. The email lists the statements in
  // GUARDIAN_APPROVAL_STATEMENTS.
  async sendTournamentGuardianConsentEmail(
    to: string,
    token: string,
    data: { childName: string; tournamentName: string; teamName: string },
  ): Promise<void> {
    const link = this.linkFor('guardian-tournament-consent', '/guardian-consent/tournament', token, true);
    if (!link) return;
    await this.dispatch({
      to,
      subject: `Can ${data.childName} play in ${data.tournamentName}?`,
      template: 'guardian-tournament-consent',
      data: { ...data, link },
    });
  }

  // TRN-3A: sent when the guardian approves. It says what was approved and carries the separate withdraw link, which
  // has no expiry.
  async sendTournamentConsentGivenEmail(
    to: string,
    withdrawToken: string,
    data: { childName: string; tournamentName: string; teamName: string },
  ): Promise<void> {
    const link = this.linkFor('guardian-tournament-consent-given', '/guardian-consent/tournament/withdraw', withdrawToken, true);
    if (!link) return;
    await this.dispatch({
      to,
      subject: `You approved ${data.childName} playing in ${data.tournamentName}`,
      template: 'guardian-tournament-consent-given',
      data: { ...data, link },
    });
  }

  // Sent when a guardian whose approval stands asks for the withdraw link again. It carries a NEW link: the one before no
  // longer works. Resolves true only when the provider accepted the message.
  async sendTournamentWithdrawLinkEmail(
    to: string,
    withdrawToken: string,
    data: { childName: string; tournamentName: string; teamName: string },
  ): Promise<boolean> {
    const link = this.linkFor('guardian-tournament-withdraw-link', '/guardian-consent/tournament/withdraw', withdrawToken, true);
    if (!link) return false;
    return this.dispatch({
      to,
      subject: `Your new withdraw link for ${data.childName} in ${data.tournamentName}`,
      template: 'guardian-tournament-withdraw-link',
      data: { ...data, link },
    });
  }

  // TRN-3A: sent when the guardian (or, for an adult player, nobody: they are told in the app) withdraws.
  async sendTournamentConsentWithdrawnEmail(
    to: string,
    data: { childName: string; tournamentName: string; teamName: string },
  ): Promise<void> {
    await this.dispatch({
      to,
      subject: `You withdrew ${data.childName} from ${data.tournamentName}`,
      template: 'guardian-tournament-consent-withdrawn',
      data,
    });
  }

  // backend/b279-guardian-safety-notices (B-279; Decision Log #456 groups A and C). To the CONFIRMED guardian of a
  // minor when SOCCERNITY took a safety action on the minor's account or content. Same shape as the security
  // notice (subject, one-sentence summary, time, all from the registry in guardian-security-notice.constants.ts)
  // plus a pointer to the Contact Us page. The email says the KIND of action and when, and NOTHING else: never
  // the reason, the rule, a report, a reporter, a moderator or any content of a post. The Contact Us link is
  // built from WEB_APP_BASE_URL; when that is unusable the email is still sent, without the link, because the
  // notice itself matters more than its pointer (unlike a token email, nothing here depends on the link).
  // Functional wording only. Cleared by the founder's review of 2026-11-22 (R108), no counsel review needed.
  async sendGuardianSafetyNoticeEmail(to: string, subject: string, summary: string, when: string): Promise<void> {
    const contactLink = buildWebAppLink(this.config.get<string>('WEB_APP_BASE_URL'), '/contact', {}) ?? '';
    await this.dispatch({
      to,
      subject,
      template: 'guardian-safety-notice',
      data: { summary, when, contactLink },
    });
  }

  // ---------------------------------------------------------------
  // feat/public-report-submission
  // ---------------------------------------------------------------

  // To the non-authenticated REPORTER (a parent, a school, a member of
  // the public with no Soccernity account) who just filed a report via
  // POST /reports/public. This service already existed as this
  // codebase's one generic "queue a transactional email" abstraction
  // (registration + the whole guardian-consent lifecycle), so this
  // reuses it rather than standing up a second one for one moderation
  // email — the same reasoning age-reclassification-sweep.service.ts
  // already applied when it needed to send a guardian a plain
  // notification email outside the registration flow proper.
  //
  // Deliberately makes no promise about outcome or timeline beyond "a
  // moderator will review this" — the report itself may take any amount
  // of time to review, may be dismissed, or may be escalated (see
  // Report's own severity/escalation fields), and none of that is known
  // at submission time.
  async sendPublicReportAcknowledgementEmail(to: string): Promise<void> {
    await this.dispatch({
      to,
      subject: 'We received your report',
      template: 'public-report-acknowledgement',
      data: {},
    });
  }

  // ---------------------------------------------------------------
  // feat/moderation-outcome-appeal-emails
  // ---------------------------------------------------------------

  // To the REPORTER (a logged-in user or a public, non-authenticated
  // contact) once an admin/moderator has actioned their report. Only the
  // outcome and a short, generic reason are shared. Deliberately names
  // nothing about the reported party: the reporter is told what was done,
  // not who it was done to or what the evidence was, so this email can't
  // be used to learn about another account's moderation history.
  //
  // `action` is ModerationService's own ReportAction value. Mapped here
  // rather than in ModerationService so this email service owns all of
  // its own copy, and an unknown value fails loudly before any send.
  async sendReportActionedEmail(to: string, action: string): Promise<void> {
    const copy = reportOutcomeCopy(action);
    await this.dispatch({
      to,
      subject: 'An update on your Soccernity report',
      template: 'report-actioned',
      data: { outcomeLabel: copy.label, outcomeReason: copy.reason },
    });
  }

  // To the APPELLANT (the reported party who appealed) once a second
  // reviewer has decided the appeal. `decision` is ModerationService's own
  // AppealDecision value ('upheld' | 'overturned').
  //
  // The copy for 'overturned' is worded to what the system actually does,
  // not what a reader might assume: the report is reopened for a fresh
  // decision. It does NOT claim any enforced reversal, because
  // Report.actionTaken is a recorded decision, not an enforced one (see
  // moderation/README.md's disclosed-limitation section).
  async sendAppealDecisionEmail(to: string, decision: string): Promise<void> {
    if (decision !== 'upheld' && decision !== 'overturned') {
      throw new Error(`Unknown appeal decision for email: ${decision}`);
    }
    await this.dispatch({
      to,
      subject: 'Your appeal has been reviewed',
      template: 'appeal-decision',
      data: { decision },
    });
  }

  // backend/b291-suspension-on-report (B-291; Decision Log #485, founder decision of 2026-11-11). To the person whose
  // account was just suspended, at once, for EVERY suspension (a report's user_suspended action or the admin user
  // page). The reason is a fixed plain-words line chosen from the report category (suspensionReasonLine), never free
  // text, never who reported, never a duration. It says the person can appeal through the Contact Us page; the link is
  // built from WEB_APP_BASE_URL, and when that is unusable the email is still sent, naming the page without a link
  // (the notice matters more than its pointer, like the guardian safety notice).
  // Every new sentence in this email and in the reinstatement email below, and the reason lines in
  // suspensionReasonLine, were once tagged. Cleared by the founder's review of 2026-11-22 (R108), no counsel review needed.
  async sendAccountSuspendedEmail(to: string, reasonCategory: string | null): Promise<void> {
    const contactLink = buildWebAppLink(this.config.get<string>('WEB_APP_BASE_URL'), '/contact', {}) ?? '';
    await this.dispatch({
      to,
      subject: 'Your Soccernity account has been suspended',
      template: 'account-suspended',
      data: { reasonLine: suspensionReasonLine(reasonCategory), contactLink },
    });
  }

  // backend/b291-suspension-on-report (B-291): to the person whose suspension was lifted (a manual reinstatement from
  // the admin user page, or the overturn of the appeal against the suspending report). Short, with no reason and no
  // mention of any report. Cleared by the founder's review of 2026-11-22 (R108), no counsel review needed.
  async sendAccountReinstatedEmail(to: string): Promise<void> {
    await this.dispatch({
      to,
      subject: 'Your Soccernity account has been reinstated',
      template: 'account-reinstated',
      data: {},
    });
  }

  // B-033 (Decision Log #398 D3): to the user whose username an admin has just
  // revoked. Plain functional wording. Cleared by the founder's review of 2026-11-22 (R108), no
  // counsel review needed. It deliberately carries NO free-text from the admin's
  // reason (that is an internal note and can name other people or reports); it
  // states only the categories the username rules cover, what changes for the
  // account until a new name is chosen, and that the old name cannot be used
  // again. No link and no token: the next login routes the user to pick a new
  // username (nextStep = create_profile), so there is nothing to protect in a URL.
  //
  // backend/b139-username-review (B-139 part (c), Decision Log #467, as amended 2026-11-03): the email also says
  // the person can ASK FOR A REVIEW of the removal, and how (the "Ask for a review" button on the screen where
  // they choose a new username, when they next log in) and until which day. The founder reviews that added
  // paragraph himself: it is untagged and is not on the counsel list.
  // Every earlier sentence is unchanged. `lastDayToAsk` is computed by the caller from the same helper and the
  // same revokedAt the review route uses (username-review-window.util.ts), so the two cannot disagree.
  async sendUsernameRevokedEmail(to: string, displayName: string, lastDayToAsk: Date): Promise<void> {
    await this.dispatch({
      to,
      subject: 'Your Soccernity username was removed',
      template: 'username-revoked',
      data: { displayName, lastDayToAsk: formatLongDateUtc(lastDayToAsk) },
    });
  }

  // To the account's own address when repeated wrong passwords have locked sign-in for it (LoginLockoutNotifier).
  // W1-D: the email now carries a single-use password reset link (`resetToken`, issued by ResetTokenStore.
  // issueLockoutLink), so the owner can set a new password instead of waiting. Plain wording in the style of the
  // reset email: it says the account is temporarily locked and gives the link. It carries nothing about the guesser
  // (no IP, no times, no count) and makes no legal or safety promise, so it is untagged. Returns false (sending
  // nothing) when WEB_APP_BASE_URL is unusable, because the link is the point of the email, and false when the
  // provider did not accept the message, so the caller can withdraw the link and give its claim back.
  // Nothing identifying is logged (RECOVERY_TEMPLATES).
  async sendLoginLockoutNoticeEmail(to: string, resetToken: string): Promise<boolean> {
    const link = buildWebAppLink(this.config.get<string>('WEB_APP_BASE_URL'), '/reset-password', {}, { token: resetToken });
    if (!link) {
      this.logger.error(
        `[email] WEB_APP_BASE_URL is missing, a placeholder, or not https -- NOT sending ` +
          `"login-lockout-notice" because it would contain no usable link. ` +
          `Set WEB_APP_BASE_URL (docs/deployment.md).`,
      );
      return false;
    }
    return this.dispatch({
      to,
      subject: 'Your Soccernity account is temporarily locked',
      template: 'login-lockout-notice',
      data: { link },
    });
  }

  // backend/email-change (B-059; Decision Log #472 default (f)). To the NEW address: a single-use link that
  // completes the change. Returns false (sending nothing) when WEB_APP_BASE_URL is unusable, because the link is the
  // whole point of the email; the caller then discards the request. The link opens apps/web's
  // /email-change/confirm page with the token after `#`. Plain functional wording, no promise about safety, data
  // or who is told, so it is untagged.
  async sendEmailChangeVerifyEmail(to: string, token: string): Promise<boolean> {
    const link = this.linkFor('email-change-verify', '/email-change/confirm', token, true);
    if (!link) return false;
    await this.dispatch({
      to,
      subject: 'Confirm your new Soccernity email address',
      template: 'email-change-verify',
      data: { link, hours: String(Math.round(DEFAULT_EMAIL_VERIFICATION_TTL_MS / 3_600_000)) },
    });
    return true;
  }

  // backend/email-change (B-059). To the OLD (current) address, at request time (DEFAULT, founder-veto-able): a
  // request was made, and nothing changes until it is confirmed from the new address. Deliberately does NOT name the
  // new address. Plain functional wording.
  async sendEmailChangeNoticeEmail(to: string): Promise<void> {
    await this.dispatch({
      to,
      subject: 'A request to change the email on your Soccernity account',
      template: 'email-change-notice',
      data: {},
    });
  }

  // Decision Log #476. Whether WEB_APP_BASE_URL can build a link at all, so the email-change route can refuse with
  // a 503 on configuration alone, before any lookup that depends on the address. Logs nothing: the caller does.
  isWebAppBaseUrlUsable(): boolean {
    return buildWebAppLink(this.config.get<string>('WEB_APP_BASE_URL'), '/', {}) !== null;
  }

  // Decision Log #476. To an address somebody asked to use for an email change when that address already belongs to a
  // Soccernity account. NO link, nothing about the person who asked, nothing the owner has to do. Plain functional
  // wording with no promise about safety, data or who is told, so it is untagged.
  async sendEmailChangeUnavailableEmail(to: string): Promise<void> {
    await this.dispatch({
      to,
      subject: 'A request to use your email address on Soccernity',
      template: 'email-change-unavailable',
      data: {},
    });
  }

  // backend/b069-transactional-emails (B-069; Decision Log #472, adopted default (a)). Five plain account emails
  // that had a Figma frame but no template. The founder reviews the wording himself (not counsel), so none of it
  // is tagged; the PR body lists every sentence that states something about
  // retention, deletion, who is told or safety. Each is fire-and-log like every other send here: dispatch()
  // swallows a provider failure, and the callers never await these on the request path.
  //
  // To the account's own address after a password change made while SIGNED IN (Figma 1380:2318). It carries no
  // link: signed-in users know where they are, and there is nothing to click.
  async sendPasswordChangedEmail(to: string, firstName: string): Promise<void> {
    await this.dispatch({
      to,
      subject: 'Your Soccernity password was changed',
      template: 'password-changed',
      data: { firstName },
    });
  }

  // To the account's own address after a password change made through the EMAILED RESET LINK (Figma 1380:2297,
  // "Unusual password change"; adopted default (a)). The frame says Soccernity "noticed" an unusual change;
  // nothing detects that, so the wording says only what happened. The button opens the forgot-password page
  // (WEB_APP_BASE_URL), for the person who did not do this. Returns false (sending nothing) when that base URL is
  // unusable, because the button is the point of the email.
  async sendPasswordResetCompletedEmail(to: string, firstName: string): Promise<boolean> {
    const link = buildWebAppLink(this.config.get<string>('WEB_APP_BASE_URL'), '/forgot-password', {});
    if (!link) {
      this.logger.error(
        `[email] WEB_APP_BASE_URL is missing, a placeholder, or not https -- NOT sending ` +
          `"password-reset-completed" because it would contain no usable link. Set WEB_APP_BASE_URL (docs/deployment.md).`,
      );
      return false;
    }
    await this.dispatch({
      to,
      subject: 'Your Soccernity password was reset',
      template: 'password-reset-completed',
      data: { firstName, link },
    });
    return true;
  }

  // To the person when their account first becomes fully active (Figma 1380:2274): an adult once the email is
  // verified, a minor once the email is verified AND the guardian has approved. The frame's "Unsubscribe at any
  // time" line is deliberately NOT here: no unsubscribe exists for these emails. Returns false (sending
  // nothing) when WEB_APP_BASE_URL is unusable, because the sign-in button is the point.
  async sendWelcomeEmail(to: string, firstName: string): Promise<boolean> {
    const link = buildWebAppLink(this.config.get<string>('WEB_APP_BASE_URL'), '/login', {});
    if (!link) {
      this.logger.error(
        `[email] WEB_APP_BASE_URL is missing, a placeholder, or not https -- NOT sending "welcome" ` +
          `because it would contain no usable link. Set WEB_APP_BASE_URL (docs/deployment.md).`,
      );
      return false;
    }
    await this.dispatch({
      to,
      subject: 'Welcome to Soccernity',
      template: 'welcome',
      data: { firstName, link },
    });
    return true;
  }

  // To a new admin account when POST /admin/staff creates it (Figma 1661:2741 moderator, 1661:2724 admin; one
  // template for the shipped roles editor, moderator, super admin). It carries NO password: emailing one would be
  // a new security decision (adopted default, founder-veto-able). `roleLabel` and `roleSentence` come from the
  // caller (admin-staff-roles.constants.ts) so the wording of what a role can do lives next to the roles.
  // `twoFactorRequired` is true when ADMIN_2FA_ENFORCED is on, so the email never promises a set-up step the
  // sign-in does not ask for. `link` is the admin sign-in page (ADMIN_APP_BASE_URL); null when that is unusable,
  // in which case the email is still sent, without the link (the account exists either way).
  async sendStaffAccountCreatedEmail(
    to: string,
    firstName: string,
    roleLabel: string,
    roleSentence: string,
    link: string | null,
    twoFactorRequired: boolean,
  ): Promise<void> {
    await this.dispatch({
      to,
      subject: `Your Soccernity ${roleLabel} account`,
      template: 'staff-account-created',
      data: {
        firstName,
        roleLabel,
        roleSentence,
        email: to,
        link: link ?? '',
        twoFactorRequired: twoFactorRequired ? 'yes' : '',
      },
    });
  }

  // TRN-4O1 (Decision Log, TRN-4O1). To a staff member's OWN address when a superadmin sends them a
  // one-time "set a new password" link. The link carries the single-use token and goes to nobody else; this email
  // carries no password. Plain functional copy, no legal-review tag. Resolves true only when the provider accepted
  // the message: false when the provider is missing, the link base (ADMIN_APP_BASE_URL) is unusable, or the send failed,
  // so the caller can withdraw the token. Nothing identifying is logged (RECOVERY_TEMPLATES).
  async sendStaffPasswordResetEmail(to: string, firstName: string, link: string | null, expiryMinutes: number): Promise<boolean> {
    if (!link) {
      this.logger.error(
        `[email] ADMIN_APP_BASE_URL is missing, a placeholder, or not https -- NOT sending "staff-password-reset" ` +
          `because it would contain no usable link. Set ADMIN_APP_BASE_URL (docs/deployment.md).`,
      );
      return false;
    }
    return this.dispatch({
      to,
      subject: 'Set a new password for your Soccernity account',
      template: 'staff-password-reset',
      data: { firstName, link, expiryText: expiryText(expiryMinutes) },
    });
  }

  // To the person who asked to delete their account (Figma 5439:7074), self-service paths only (signed in, or
  // from the Inactive Account screen). It says only what the code does (auth.service.ts startPendingDeletion and
  // account-deletion/README.md): the account is closed at once and the person is signed out everywhere; signing back in
  // with the password during the grace period cancels the deletion (A33-A, AuthService.cancelDeletionWait), and the
  // email says so only to an account that can cancel that way (cancelBySignIn, AuthService.deletionMayBeCancelled); after the grace period it is anonymised IN PLACE, posts/comments/messages stay as "[deleted user]".
  // The frame's "all posts permanently removed" is false for the shipped behaviour and is not repeated. The email does not
  // say that signing in is the only way to cancel, does not name a date and does not mention two-factor.
  async sendAccountDeletionRequestedEmail(
    to: string,
    firstName: string,
    graceDays: number,
    cancelBySignIn: boolean,
  ): Promise<void> {
    await this.dispatch({
      to,
      subject: 'Your Soccernity account deletion request',
      template: 'account-deletion-requested',
      data: { firstName, graceDays: String(graceDays), cancelBySignIn: cancelBySignIn ? 'yes' : 'no' },
    });
  }

  // A33-A. To the account's own address when a sign-in cancelled the 30-day deletion wait (AuthService.cancelDeletionWait).
  // It carries only the first name and a link to the public forgot-password page, so that someone who did not sign in can
  // reset the password at once. Skipped, with an error logged, if WEB_APP_BASE_URL is unusable (as for the sign-up emails).
  async sendAccountDeletionCancelledEmail(to: string, firstName: string): Promise<void> {
    const resetLink = buildWebAppLink(this.config.get<string>('WEB_APP_BASE_URL'), '/forgot-password', {});
    if (!resetLink) {
      this.logger.error(
        `[email] WEB_APP_BASE_URL is missing, a placeholder, or not https -- NOT sending "account-deletion-cancelled" ` +
          `because it would contain no usable link. Set WEB_APP_BASE_URL (docs/deployment.md).`,
      );
      return;
    }
    await this.dispatch({
      to,
      subject: 'Your Soccernity account deletion was cancelled',
      template: 'account-deletion-cancelled',
      data: { firstName, resetLink },
    });
  }

  // Decision Log #1064. To the account's own address when it was deactivated from Settings (AuthService.deactivateAccount).
  // Like the email above it carries only the first name and the public forgot-password link, for someone who did not do it.
  async sendAccountDeactivatedEmail(to: string, firstName: string): Promise<void> {
    const resetLink = buildWebAppLink(this.config.get<string>('WEB_APP_BASE_URL'), '/forgot-password', {});
    if (!resetLink) {
      this.logger.error(
        `[email] WEB_APP_BASE_URL is missing, a placeholder, or not https -- NOT sending "account-deactivated" ` +
          `because it would contain no usable link. Set WEB_APP_BASE_URL (docs/deployment.md).`,
      );
      return;
    }
    await this.dispatch({
      to,
      subject: 'Your Soccernity account was deactivated',
      template: 'account-deactivated',
      data: { firstName, resetLink },
    });
  }

  // backend/w7-contact-us-enquiry (B-046). To the SUPPORT mailbox (not the sender), once per new Contact Us
  // enquiry. It says only that an enquiry arrived, its category, and where to read it: NEVER the sender's
  // name, email, subject or message (the message is read in the admin inbox, behind admin sign-in), so the
  // text never travels through the email provider or sits in a shared mailbox. `link` is null when
  // ADMIN_APP_BASE_URL is unusable; the email is still sent, because "there is a new enquiry" is the point.
  // No acknowledgement goes to the enquirer. Untagged: internal, staff-facing,
  // makes no promise to a user.
  async sendContactEnquiryNotificationEmail(to: string, categoryLabel: string, link: string | null): Promise<void> {
    await this.dispatch({
      to,
      subject: `New Contact Us enquiry: ${categoryLabel}`,
      template: 'contact-enquiry-notification',
      data: { categoryLabel, link: link ?? '' },
    });
  }

  // ---------------------------------------------------------------
  // backend/b276-two-factor-recovery (B-276; Decision Log #455, #456). A user who lost BOTH their authenticator
  // device and their backup codes. All seven are plain functional copy. Cleared by the founder's review of 2026-11-22 (R108), no counsel review needed. None logs a recipient or a token
  // (RECOVERY_TEMPLATES). Each link email is skipped, and an error logged, if WEB_APP_BASE_URL is unusable.
  // ---------------------------------------------------------------

  // To an ADULT account's own address: the link that lets them confirm the request. Opening it changes nothing.
  async sendTwoFactorRecoveryLinkEmail(to: string, token: string): Promise<void> {
    const link = this.linkFor('two-factor-recovery-link', RECOVERY_CONFIRM_PATH, token, true);
    if (!link) return;
    await this.dispatch({
      to,
      subject: 'Remove two-factor from your Soccernity account?',
      template: 'two-factor-recovery-link',
      data: { link },
    });
  }

  // To the GUARDIAN of a minor (confirmed consent). 72 hours. Names the minor the way the other guardian emails do.
  async sendTwoFactorRecoveryGuardianLinkEmail(to: string, token: string, minorDisplayName: string): Promise<void> {
    // W1-C: a name from a sign-up form is cleaned (60 characters, no line breaks or control characters) before it is
    // used in the subject or either body; the HTML body still escapes it.
    minorDisplayName = sanitizeEmailName(minorDisplayName);
    const link = this.linkFor('two-factor-recovery-guardian-link', RECOVERY_GUARDIAN_PATH, token, true);
    if (!link) return;
    await this.dispatch({
      to,
      subject: `${minorDisplayName} asked to remove two-factor from their Soccernity account`,
      template: 'two-factor-recovery-guardian-link',
      data: { link, minorDisplayName },
    });
  }

  // To the MINOR's own address, when the request went to their guardian instead.
  async sendTwoFactorRecoveryMinorNoticeEmail(to: string, minorDisplayName: string): Promise<void> {
    await this.dispatch({
      to,
      subject: 'We asked your guardian about removing two-factor',
      template: 'two-factor-recovery-minor-notice',
      data: { minorDisplayName },
    });
  }

  // To an adult account's address when they confirm: the wait has started, with the separate cancel link.
  async sendTwoFactorRecoveryWaitingEmail(to: string, cancelToken: string, executeAtText: string): Promise<void> {
    const link = this.linkFor('two-factor-recovery-waiting', RECOVERY_CANCEL_PATH, cancelToken, true);
    if (!link) return;
    await this.dispatch({
      to,
      subject: 'Two-factor will be removed from your Soccernity account',
      template: 'two-factor-recovery-waiting',
      data: { link, executeAtText },
    });
  }

  // To an adult account's address when the wait ends and two-factor has been removed.
  async sendTwoFactorRecoveryCompletedEmail(to: string): Promise<void> {
    await this.dispatch({
      to,
      subject: 'Two-factor was removed from your Soccernity account',
      template: 'two-factor-recovery-completed',
      data: {},
    });
  }

  // To the MINOR's own address when their guardian approves.
  async sendTwoFactorRecoveryApprovedEmail(to: string, minorDisplayName: string): Promise<void> {
    await this.dispatch({
      to,
      subject: 'Two-factor was removed from your Soccernity account',
      template: 'two-factor-recovery-approved',
      data: { minorDisplayName },
    });
  }

  // To the MINOR's own address when their guardian says they did not expect the request.
  async sendTwoFactorRecoveryDeclinedEmail(to: string, minorDisplayName: string): Promise<void> {
    await this.dispatch({
      to,
      subject: 'Your guardian did not expect the two-factor request',
      template: 'two-factor-recovery-declined',
      data: { minorDisplayName },
    });
  }

  // sprint-6/user-invitations (Decision Log #865). ONE Postmark POST /email/batch call for up to 500 invitations on the stream named by
  // POSTMARK_BROADCAST_STREAM when it is set, otherwise on the same `outbound` stream as the other transactional mail, then one result per message. Never throws: a message that could not be
  // sent comes back ok:false with a short code (Postmark's ErrorCode as `postmark_<n>`, or `email_not_configured`,
  // `send_error`). `items` must hold at most INVITATION_BATCH_MAX_CEILING (500) entries: the caller enforces it.
  async sendInvitationBatch(items: InvitationEmailItem[]): Promise<InvitationSendResult[]> {
    if (items.length === 0) return [];
    if (!this.isConfigured || !this.postmarkClient) {
      this.logger.log(`[email] EMAIL_PROVIDER_API_KEY not set: wired but inactive. Would send ${items.length} "member-invitation" emails.`);
      return items.map((i) => ({ to: i.to, ok: false, errorCode: 'email_not_configured' }));
    }
    const webBase = this.config.get<string>('WEB_APP_BASE_URL');
    try {
      const responses = await this.postmarkClient.sendEmailBatch(
        items.map((i) => {
          const email = { subject: INVITATION_SUBJECT, template: 'member-invitation' as const, data: { link: i.link, optOutLink: i.optOutLink } };
          return {
            From: this.fromEmail ?? '',
            To: i.to,
            Subject: email.subject,
            HtmlBody: renderEmailHtml(email, webBase),
            TextBody: renderTextBody(email.template, email.data),
            MessageStream: this.broadcastStream,
          };
        }),
      );
      this.logger.log(`[email] sent batch of ${items.length} "member-invitation" emails`);
      return items.map((i, idx) => {
        const r = responses[idx];
        if (!r) return { to: i.to, ok: false, errorCode: 'send_error' };
        return r.ErrorCode === 0 ? { to: i.to, ok: true, errorCode: null } : { to: i.to, ok: false, errorCode: `postmark_${r.ErrorCode}` };
      });
    } catch (err) {
      this.logger.error(`[email] failed to send a batch of ${items.length} "member-invitation" emails: ${safeErrorMessage(err)}`);
      return items.map((i) => ({ to: i.to, ok: false, errorCode: 'send_error' }));
    }
  }

  // B-016. Builds the apps/web link for a token email, or refuses. When
  // WEB_APP_BASE_URL is unset/placeholder the email's only call to action would
  // be a dead link, so NOTHING is sent and an error is logged (without the
  // token or the address). Callers are fire-and-forget, so the request that
  // triggered the email still succeeds; the minor can use "resend" once the
  // value is fixed. Fails safe: no email is better than a misleading one.
  //
  // W1-B: `inFragment` puts the token after `#` (`/path#token=...`) instead of in the query string. A fragment is never
  // sent to a server, so the token cannot reach a request log (the web host's or the API's) or a Referer header. The
  // two-factor recovery links use it, and (W1-C) so do the three account-level guardian links (consent, withdrawal,
  // reinstatement), and so do the four team, tournament and featured-clip guardian links (feature request, roster request,
  // tournament consent and the tournament withdraw link), and so do the sign-up confirmation, verification and
  // email-change links. The web pages read the token from the fragment or ?token=, so links already sent keep working.
  private linkFor(template: RegistrationEmailTemplate, path: string, token: string, inFragment = false): string | null {
    const link = inFragment
      ? buildWebAppLink(this.config.get<string>('WEB_APP_BASE_URL'), path, {}, { token })
      : buildWebAppLink(this.config.get<string>('WEB_APP_BASE_URL'), path, { token });
    if (!link) {
      this.logger.error(
        `[email] WEB_APP_BASE_URL is missing, a placeholder, or not https -- NOT sending "${template}" ` +
          `because it would contain no usable link. Set WEB_APP_BASE_URL (docs/deployment.md).`,
      );
    }
    return link;
  }

  // Resolves true only when the provider accepted the message. Every existing caller ignores the value (a failure is
  // logged here and never thrown); TRN-4O1's staff password reset reads it, because it must not leave a usable link behind
  // for an email that was never sent.
  private async dispatch(email: OutboundRegistrationEmail): Promise<boolean> {
    // W1-B. No branch writes an address, a name, a link, a token or the template's data. A line names the template and,
    // for the older templates, a short salted reference for the recipient (`ref:1a2b3c4d`, the same mailbox always gets
    // the same one) so two failures can be told apart; the RECOVERY_TEMPLATES leave even that out. A provider's error
    // text often quotes the address it refused, so it goes through safeErrorMessage before it is logged.
    const quiet = RECOVERY_TEMPLATES.has(email.template);
    const who = quiet ? '' : ` to ${addressRef(email.to)}`;
    if (!this.isConfigured) {
      this.logger.log(
        `[email] EMAIL_PROVIDER_API_KEY not set — wired but inactive. Would send "${email.template}"${who} ` +
          `(the address, links and content are never logged).`,
      );
      return false;
    }

    // Never let a Postmark failure (network error, invalid/bounced
    // address, etc.) propagate — RegistrationService already treats
    // this whole call as fire-and-forget-with-logging (see its own
    // .catch() call sites), so the failure is caught and logged here,
    // as close to the actual API call as possible, rather than bubbling
    // up and failing registration itself.
    try {
      const result = await this.postmarkClient!.sendEmail({
        From: this.fromEmail ?? '',
        To: email.to,
        Subject: email.subject,
        HtmlBody: renderEmailHtml(email, this.config.get<string>('WEB_APP_BASE_URL')),
        TextBody: renderTextBody(email.template, email.data),
        MessageStream: 'outbound',
      });
      this.logger.log(`[email] sent "${email.template}"${who} (MessageID=${result.MessageID})`);
      return true;
    } catch (err) {
      this.logger.error(`[email] failed to send "${email.template}"${who}: ${safeErrorMessage(err)}`);
      return false;
    }
  }
}

// Minimal, functional inline bodies — not final consent-flow copy.
// Section 8.3 step 4's actual guardian-facing language belongs to the
// safeguarding-drafter agent / legal review (CLAUDE.md non-negotiable
// #2), same as the DPIA and consent-screen copy; this is just enough
// content to make a real Postmark send meaningful, not a design
// deliverable.
function renderTextBody(template: RegistrationEmailTemplate, data: Record<string, string>): string {
  switch (template) {
    case 'password-changed':
      return (
        `Hi ${data.firstName},\n\n` +
        `This confirms that the password for your Soccernity account was changed. For your security, all your signed-in sessions have been ended, so you will need to sign in again.\n\n` +
        `If you did not make this change, contact us right away at support@soccernity.com so we can help secure your account.\n\n` +
        `Thanks,\nThe Soccernity Team`
      );
    case 'password-reset-completed':
      return (
        `Hi ${data.firstName},\n\n` +
        `The password for your Soccernity account was just changed using a password reset link sent to this email address. For your security, all your signed-in sessions have been ended, so you will need to sign in again.\n\n` +
        `If this was you, there is nothing more to do.\n\n` +
        `If it was not you, someone may have had access to your email. Reset your password again now: ${data.link}\n\n` +
        `Then contact us at support@soccernity.com so we can help secure your account.\n\n` +
        `Thanks,\nThe Soccernity Team`
      );
    case 'welcome':
      return (
        `Hi ${data.firstName},\n\n` +
        `Your email is verified and your account is ready. Welcome aboard.\n\n` +
        `Soccernity is where grassroots football lives: follow the clubs and communities you care about, and keep up with the game as it happens.\n\n` +
        `Sign in to Soccernity: ${data.link}\n\n` +
        `See you on the pitch,\nThe Soccernity Team\n\n` +
        `You are receiving this email because you have a Soccernity account.`
      );
    case 'member-invitation':
      return (
        `Hi,\n\n` +
        `A Soccernity team member has invited you to join Soccernity.\n\n` +
        `Join Soccernity: ${data.link}\n\n` +
        `This link works for 7 days.\n\n` +
        `We'll ask a few questions when you sign up, including your date of birth.\n\n` +
        `Not expecting this? Ignore this email. If you don't want invitations from us, opt out here: ${data.optOutLink}\n\n` +
        `The Soccernity Team`
      );
    case 'staff-account-created':
      return (
        `Hi ${data.firstName},\n\n` +
        `${capitalise(indefiniteArticle(data.roleLabel))} ${data.roleLabel} account has been created for you on Soccernity.\n\n` +
        `${data.roleSentence}\n\n` +
        `Your sign-in email: ${data.email}\n` +
        (data.link ? `Sign in here: ${data.link}\n` : '') +
        `\nThis email does not contain a password. The person who created your account will give you your password separately. Sign in and change it straight away.\n\n` +
        (data.twoFactorRequired
          ? `Every staff account needs two-factor authentication with an authenticator app. You will be asked to set it up the first time you sign in.\n\n`
          : '') +
        `Welcome to the team,\nThe Soccernity Team`
      );
    case 'staff-password-reset':
      return (
        `Hi ${data.firstName},\n\n` +
        `A super admin has sent you a link to set a new password for your Soccernity admin account.\n\n` +
        `Set a new password: ${data.link}\n\n` +
        `The link works once and expires in ${data.expiryText}. Nobody has your old password. After you set a new password you will need to sign in again.\n\n` +
        `If you were not expecting this, do not use the link and tell the super admin.\n\n` +
        `The Soccernity Team`
      );
    case 'account-suspended':
      return (
        `Hi,\n\n` +
        `Your Soccernity account has been suspended for ${data.reasonLine}.\n\n` +
        `You can't sign in while your account is suspended.\n\n` +
        `If you think this is a mistake, you can appeal by contacting us through the Contact Us page${data.contactLink ? `: ${data.contactLink}` : ' on Soccernity'}.`
      );
    case 'account-reinstated':
      return `Hi,\n\nThe suspension on your Soccernity account has been lifted. You can sign in again.`;
    case 'account-deletion-requested':
      return (
        `Hi ${data.firstName},\n\n` +
        `We have received your request to delete your Soccernity account. Your account is now closed and you have been signed out everywhere.` +
        (data.cancelBySignIn === 'yes'
          ? ` If you change your mind, sign back in with your password within ${data.graceDays} days and the deletion is cancelled.`
          : '') +
        `\n\n` +
        `After ${data.graceDays} days your account is anonymised. Your name, email address, phone number and profile details are removed or replaced, and the account can no longer be used. Posts, comments and messages you wrote are not deleted; they stay and are shown as "[deleted user]". Your likes, follows, saved posts, notifications and memberships of rooms, groups and clubs are removed.\n\n` +
        `In some cases we keep an account's data for longer, for example while a report involving it is still being looked at.\n\n` +
        `If you did not ask for this, contact us at support@soccernity.com as soon as you can.\n\n` +
        `The Soccernity Team`
      );
    case 'account-deletion-cancelled':
      return (
        `Hi ${data.firstName},\n\n` +
        `You signed in to your Soccernity account while it was waiting to be deleted, so the deletion is cancelled. Your account and everything in it are as you left them.\n\n` +
        `If this wasn't you, reset your password now: ${data.resetLink}\n\n` +
        `Then contact us at support@soccernity.com.`
      );
    case 'account-deactivated':
      return (
        `Hi ${data.firstName},\n\n` +
        `Your Soccernity account has been deactivated and you have been signed out everywhere. To use it again, sign in with your email and password and choose Activate account.\n\n` +
        `If this wasn't you, reset your password now: ${data.resetLink}\n\n` +
        `Then contact us at support@soccernity.com.`
      );
    case 'contact-enquiry-notification':
      return (
        `A new enquiry arrived through the Soccernity Contact Us form.

` +
        `Category: ${data.categoryLabel}

` +
        (data.link ? `Read it in the admin inbox: ${data.link}` : `Read it in the admin inbox.`)
      );
    case 'login-lockout-notice':
      return (
        `Hi,

` +
        `Your Soccernity account is temporarily locked because the wrong password was entered for it several times.

` +
        `To set a new password and unlock it, use this link. It can be used once:

` +
        `${data.link}

` +
        `If you remember your password, you can ignore this email and sign in again after a while.`
      );
    case 'username-revoked':
      return (
        `Hi ${data.displayName},

` +
        `A Soccernity moderator has removed your username because it did not follow our username rules. ` +
        `Usernames must not be offensive, must not pretend to be another person or organisation, and must not include personal details such as a real name, phone number or email address.

` +
        `What this means for your account:
` +
        `- Until you choose a new username, other people see you as "Soccernity member" and you can't post, comment or send messages.
` +
        `- The next time you log in you will be asked to choose a new username.
` +
        `- You can't use the removed username again, and nobody else can take it for 30 days.

` +
        `You can ask for a review of this decision. The next time you log in, the screen where you choose a new username has an "Ask for a review" button. You can ask until ${data.lastDayToAsk}.

` +
        `If you think this was a mistake, contact support@soccernity.com.`
      );
    case 'email-change-verify':
      return (
        `Someone asked to use this address for a Soccernity account. To confirm the change, open this link:

${data.link}

` +
        `The link works once and expires in ${data.hours} hours. If you did not ask for this, ignore this email and nothing changes.`
      );
    case 'email-change-notice':
      return (
        `A request was made to change the email address on your Soccernity account.

` +
        `Nothing changes until the request is confirmed from the new address. If this was not you, contact support@soccernity.com and change your password.`
      );
    case 'email-change-unavailable':
      return (
        `Someone asked to use this email address to change the email on a Soccernity account.

` +
        `It cannot be used for that change because it already belongs to a Soccernity account. Nothing has changed on your account and you do not need to do anything.`
      );
    case 'signup-confirm':
      return `Confirm your email address to finish creating your Soccernity account:\n\n${data.link}\n\nThe link works for 24 hours. If you did not ask for this, you can safely ignore this email and no account will be created.`;
    case 'signup-existing-account':
      return (
        `Someone asked to create a Soccernity account with this email address, but it already has one. Nothing has been created or changed.\n\n` +
        `To sign in: ${data.signInLink}\n\nIf you forgot your password: ${data.resetLink}\n\n` +
        `If this was not you, you can ignore this email.`
      );
    case 'verify-email':
      return `Verify your Soccernity email address by opening this link:\n\n${data.link}\n\nIf you did not request this, you can safely ignore this email.`;
    case 'guardian-consent':
      return (
        `${data.minorDisplayName} has registered for a Soccernity account and listed you as their guardian.\n\n` +
        `To review and respond to the request, open this link (no account needed):\n\n${data.link}\n\n` +
        `If you approve and later change your mind, you can withdraw your consent at any time:\n\n${data.withdrawalPageLink}\n\n` +
        `If you did not expect this email, you can safely ignore it.`
      );
    case 'guardian-consent-withdrawal-request':
      return (
        `You asked to withdraw your consent for ${data.minorDisplayName}'s Soccernity account.

` +
        `To confirm, open this link:

${data.link}

` +
        `Or enter this withdrawal code on the page: ${data.withdrawalToken}

` +
        `Confirming will close the account and schedule it for deletion.

` +
        `If you did not request this, you can ignore this email. Nothing changes unless the code above is used.`
      );
    case 'guardian-approved-minor':
      return (
        `Hi ${data.minorDisplayName},

` +
        `Your guardian has approved your Soccernity account.

` +
        `There are still a few steps to finish setting up. Log in to continue registration:

${data.link}

` +
        `If you did not create a Soccernity account, you can ignore this email.`
      );
    case 'guardian-consent-declined':
      return (
        `Hi ${data.minorDisplayName},

` +
        `Your guardian declined the approval request for your Soccernity account again, and the limit on declined requests has now been reached, so your account cannot be activated.

` +
        `Your account has been closed and is scheduled to be permanently deleted in ${data.graceDays} days.

` +
        `If you think this was a mistake, speak to your guardian before then.` +
        (data.reinstateLink
          ? `\n\nYour guardian can reinstate the account within ${data.graceDays} days of it being closed. They can ask for a link here: ${data.reinstateLink}\nThey will need the email address of your account.`
          : '')
      );
    case 'guardian-consent-withdrawn':
      return (
        `Hi ${data.minorDisplayName},

` +
        `Your guardian has withdrawn their consent for your Soccernity account, so it has been closed.

` +
        `It is scheduled to be permanently deleted in ${data.graceDays} days.

` +
        `If you think this was a mistake, speak to your guardian before then.` +
        (data.reinstateLink
          ? `\n\nYour guardian can reinstate the account within ${data.graceDays} days of it being closed. They can ask for a link here: ${data.reinstateLink}\nThey will need the email address of your account.`
          : '')
      );
    case 'guardian-reinstatement-link':
      return (
        `${data.minorDisplayName}'s Soccernity account was closed because guardian consent was declined, withdrawn or not given in time. It has not been deleted yet.\n\n` +
        `To give consent again and reinstate the account, open this link:\n\n${data.link}\n\n` +
        `The link can be used once and expires. An account that is not reinstated within 30 days of being closed is deleted.\n\n` +
        `If you did not expect this, you can ignore this email. Nothing changes unless consent is given again.`
      );
    case 'guardian-reinstatement-confirmed':
      return (
        `You gave consent again, and ${data.minorDisplayName}'s Soccernity account has been reinstated. They need to log in again.\n\n` +
        `Points the account had earned before it was closed are not restored.` +
        (data.withdrawalPageLink ? `\n\nYou can withdraw your consent at any time here: ${data.withdrawalPageLink}` : '') +
        `\n\nIf you did not do this, contact support@soccernity.com.`
      );
    case 'account-reinstated-by-guardian':
      return (
        `Hi ${data.minorDisplayName},\n\n` +
        `Your guardian has given consent again and your Soccernity account has been reinstated. It will no longer be deleted.\n\n` +
        `Points you earned before the account was closed are not restored. You start earning again from now.` +
        (data.link ? `\n\nPlease log in again: ${data.link}` : '\n\nPlease log in again.')
      );
    case 'guardian-consent-reminder':
      return (
        `Hi ${data.minorDisplayName},

` +
        `Your Soccernity account is still waiting for your guardian to approve it, and the first request has now expired.

` +
        `We have sent a new request to ${data.guardianEmail}. Please ask them to check their email, including their spam folder.

` +
        `If this second request is not answered either, your account will be closed and scheduled for deletion.`
      );
    case 'guardian-consent-decline-lapse-reminder':
      return (
        `Hi ${data.minorDisplayName},

` +
        `Your Soccernity account is still not approved, and nothing has changed on it for a while.

` +
        `We have sent a new approval request to ${data.guardianEmail}. Please ask them to check their email, including their spam folder. You can also change your guardian's email address from your account.

` +
        `If this new request is not answered, your account will be closed and scheduled for deletion.`
      );
    case 'guardian-consent-expired':
      return (
        `Hi ${data.minorDisplayName},

` +
        `Your Soccernity account was not approved in time, so it cannot be activated.

` +
        `Your account has been closed and is scheduled to be permanently deleted in ${data.graceDays} days.

` +
        `If you still want an account, talk to your guardian and sign up again.` +
        (data.reinstateLink
          ? `\n\nYour guardian can reinstate the account within ${data.graceDays} days of it being closed. They can ask for a link here: ${data.reinstateLink}\nThey will need the email address of your account.`
          : '')
      );
    case 'guardian-minor-turned-18':
      return (
        `Hi ${data.guardianFirstName},

` +
        `We're writing to let you know that ${data.minorDisplayName}'s Soccernity account has automatically moved from a minor's account to an adult account, now that they've turned 18.

` +
        `This means the guardian consent and oversight settings you originally set up no longer apply. ${data.minorDisplayName} now manages their own account the same way any adult user does. You don't need to do anything, and this isn't a request for action.

` +
        `If you have any questions about this change, or about the account generally, you can reach us at support@soccernity.com.

` +
        `Thanks for being part of ${data.minorDisplayName}'s Soccernity journey so far.

` +
        `The Soccernity team`
      );
    case 'guardian-email-replaced':
      return (
        `You were asked to approve a Soccernity account for ${data.minorDisplayName}.\n\n` +
        `The guardian email on that account has since been changed, so the approval link we sent you no longer works and nothing further is needed from you.\n\n` +
        `If you are ${data.minorDisplayName}'s guardian and did not expect this, please contact support@soccernity.com.`
      );
    case 'guardian-security-notice':
      return (
        `${data.summary}\n\n` +
        `When: ${data.when}\n\n` +
        `You are receiving this because you are the guardian on this account. If this was not expected, please contact support@soccernity.com.`
      );
    case 'guardian-safety-notice':
      return (
        `${data.summary}\n\n` +
        `When: ${data.when}\n\n` +
        `You are receiving this because you are the guardian on this account. If you have questions, you can contact support through the Contact Us page on Soccernity` +
        (data.contactLink ? `: ${data.contactLink}` : '.')
      );
    case 'guardian-roster-request':
      return (
        `Hi,\n\n` +
        `${data.minorDisplayName} has asked to join ${data.teamName} (${data.teamCity}), a grassroots team on Soccernity run by ${data.organiserName}. The organiser has said yes, and now it is up to you.\n\n` +
        `If you approve, the team's player list will show their username, profile picture and playing position if they add one. Anyone signed in to Soccernity can see that list. It never shows their age, real name, email address or your details.\n\n` +
        `Answer here: ${data.link}\n\n` +
        `The link works for 72 hours. Nothing changes unless you approve. If you did not expect this, choose "I didn't expect this" on the page, or ignore this email.`
      );
    case 'guardian-tournament-consent':
      return (
        `Hi,\n\n` +
        `${data.childName} has been put forward by their team, ${data.teamName}, to play in ${data.tournamentName}, a grassroots tournament on Soccernity. It is up to you to say yes.\n\n` +
        `If you approve:\n` +
        GUARDIAN_APPROVAL_STATEMENTS.map((line) => `- ${line}`).join('\n') +
        `\n\nYou will be asked for an emergency contact. We do not ask for medical details.\n\n` +
        `Answer here: ${data.link}\n\n` +
        `The link works for 14 days. Nothing changes unless you approve. If you did not expect this, choose "Decline" on the page, or ignore this email.`
      );
    case 'guardian-tournament-consent-given':
      return (
        `Hi,\n\n` +
        `You have approved ${data.childName} playing for ${data.teamName} in ${data.tournamentName}.\n\n` +
        `What you approved:\n` +
        GUARDIAN_APPROVAL_STATEMENTS.map((line) => `- ${line}`).join('\n') +
        `\n\nIf you change your mind, you can withdraw at any time with this link: ${data.link}\n\n` +
        `The link does not expire. Keep this email if you may need it.`
      );
    case 'guardian-tournament-withdraw-link':
      return (
        `Hi,\n\n` +
        `You asked for a new link to withdraw your approval of ${data.childName} playing for ${data.teamName} in ${data.tournamentName}.\n\n` +
        `Withdraw with this link: ${data.link}\n\n` +
        `An earlier link will no longer work. This link does not expire. Keep this email if you may need it.`
      );
    case 'guardian-tournament-consent-withdrawn':
      return (
        `Hi,\n\n` +
        `You have withdrawn ${data.childName} from ${data.tournamentName}, where they were playing for ${data.teamName}.\n\n` +
        `Their name has come down from the tournament pages, and the emergency contact you gave has been deleted. Results stay as "player withdrawn".\n\n` +
        `If you did not mean to do this, contact support@soccernity.com.`
      );
    case 'guardian-feature-request':
      return (
        `Hi,

` +
        `${data.minorDisplayName} would like one of their videos to be eligible for the Talents section of the Soccernity homepage. Anyone can see that page, including people who are not signed in.

` +
        `It would show the video, a headline written by our editors and their username. It never shows age, club, location or real name.

` +
        `Allow it, or not: ${data.link}

` +
        `The clip is not shown unless you allow it. You can use the same link later to withdraw your approval.`
      );
    case 'two-factor-recovery-link':
      return (
        `Hi,\n\n` +
        `Someone said they have lost both the device and the backup codes for two-factor on your Soccernity account, and asked us to remove it. If that was you, open this link to continue:\n\n${data.link}\n\n` +
        `Opening the link changes nothing yet. After you confirm, we wait 24 hours before removing two-factor, and we email you so you can stop it.\n\n` +
        `If this was not you, ignore this email and think about changing your password.`
      );
    case 'two-factor-recovery-guardian-link':
      return (
        `${data.minorDisplayName} has asked us to remove two-factor (a second sign-in step) from their Soccernity account, because they lost their device and their backup codes.\n\n` +
        `As their guardian you can approve this or say you did not expect it. No account is needed:\n\n${data.link}\n\n` +
        `The link works for 72 hours. Nothing changes unless you approve.\n\n` +
        `If you did not expect this, you can answer "I didn't expect this" on the page, or just ignore this email.`
      );
    case 'two-factor-recovery-minor-notice':
      return (
        `Hi ${data.minorDisplayName},\n\n` +
        `You asked to remove two-factor from your Soccernity account. Because you are under 18, we have sent the request to your guardian instead of your own inbox.\n\n` +
        `Nothing changes unless they approve it. Ask them to check their email, including their spam folder.\n\n` +
        `If you did not make this request, change your password.`
      );
    case 'two-factor-recovery-waiting':
      return (
        `Hi,\n\n` +
        `You confirmed a request to remove two-factor from your Soccernity account. It will be removed after ${data.executeAtText}.\n\n` +
        `If this was not you, stop it now:\n\n${data.link}\n\n` +
        `Signing in with your authenticator app or a backup code before then also stops it.`
      );
    case 'two-factor-recovery-completed':
      return (
        `Hi,\n\n` +
        `Two-factor has been removed from your Soccernity account, and you have been signed out everywhere. Sign in with your password. You can turn two-factor on again in your account settings.\n\n` +
        `If you did not ask for this, reset your password and contact support@soccernity.com.`
      );
    case 'two-factor-recovery-approved':
      return (
        `Hi ${data.minorDisplayName},\n\n` +
        `Your guardian approved your request. Two-factor has been removed from your Soccernity account, and you have been signed out everywhere. Sign in with your password. You can turn two-factor on again in your account settings.\n\n` +
        `If you did not ask for this, change your password and tell your guardian.`
      );
    case 'two-factor-recovery-declined':
      return (
        `Hi ${data.minorDisplayName},\n\n` +
        `Your guardian said they did not expect your request to remove two-factor, so nothing has changed on your Soccernity account.\n\n` +
        `If you did not make that request, change your password now.`
      );
    case 'public-report-acknowledgement':
      return (
        `Thank you for letting us know.\n\n` +
        `We've received your report and a moderator will review it. We won't be able to share the outcome or a timeline, but we take every report seriously.\n\n` +
        `If you have more information to add, you can reply to this email.`
      );
    case 'report-actioned':
      return (
        `Thank you for letting us know.

` +
        `We have reviewed your report.

` +
        `Outcome: ${data.outcomeLabel}

` +
        `${data.outcomeReason}

` +
        `For privacy reasons we can't share further details about any action taken on another account.`
      );
    case 'appeal-decision':
      return data.decision === 'overturned'
        ? `Hi,

` +
            `We have reviewed your appeal and overturned the original decision on this report.

` +
            `The report has been returned to our review queue so that it can be decided again.

` +
            `If you have more information to add, you can reply to this email.`
        : `Hi,

` +
            `We have reviewed your appeal. The original decision on this report has been upheld, so no change has been made.

` +
            `If you have more information to add, you can reply to this email.`;
    default:
      throw new Error(`Unknown registration email template: ${template as string}`);
  }
}

// The footer line under the divider, only for the templates that already ship one.
const EMAIL_FOOTERS: Partial<Record<RegistrationEmailTemplate, string>> = {
  welcome: 'You are receiving this email because you have a Soccernity account.',
};

// CH-H18: every outgoing HTML body is the template's own paragraphs inside the shared branded layout, with the
// subject line as the heading. Exported for the preview script and the specs.
export function renderEmailHtml(
  email: Pick<OutboundRegistrationEmail, 'subject' | 'template' | 'data'>,
  webAppBaseUrl: string | undefined,
): string {
  return renderEmailLayout({
    title: email.subject,
    bodyHtml: renderHtmlBody(email.template, email.data),
    footer: EMAIL_FOOTERS[email.template],
    logoUrl: emailLogoUrl(webAppBaseUrl),
  });
}

// CH-H19: EVERY value placed into this HTML goes through escapeHtml() (renderEmailButton escapes its own
// arguments). email-html-escaping.spec.ts fails on a bare ${data.x}. renderTextBody is never escaped.
function renderHtmlBody(template: RegistrationEmailTemplate, data: Record<string, string>): string {
  switch (template) {
    case 'password-changed':
      return (
        `<p>Hi ${escapeHtml(data.firstName)},</p>` +
        `<p>This confirms that the password for your Soccernity account was changed. For your security, all your signed-in sessions have been ended, so you will need to sign in again.</p>` +
        `<p>If you did not make this change, contact us right away at support@soccernity.com so we can help secure your account.</p>` +
        `<p>Thanks,<br>The Soccernity Team</p>`
      );
    case 'password-reset-completed':
      return (
        `<p>Hi ${escapeHtml(data.firstName)},</p>` +
        `<p>The password for your Soccernity account was just changed using a password reset link sent to this email address. For your security, all your signed-in sessions have been ended, so you will need to sign in again.</p>` +
        `<p>If this was you, there is nothing more to do.</p>` +
        `<p>If it was not you, someone may have had access to your email. Reset your password again now:</p>` +
        renderEmailButton('Reset your password', data.link) +
        renderEmailFallback('If the button does not work, copy this into your browser:', data.link) +
        `<p>Then contact us at support@soccernity.com so we can help secure your account.</p>` +
        `<p>Thanks,<br>The Soccernity Team</p>`
      );
    case 'welcome':
      return (
        `<p>Hi ${escapeHtml(data.firstName)},</p>` +
        `<p>Your email is verified and your account is ready. Welcome aboard.</p>` +
        `<p>Soccernity is where grassroots football lives: follow the clubs and communities you care about, and keep up with the game as it happens.</p>` +
        renderEmailButton('Sign in to Soccernity', data.link) +
        `<p>See you on the pitch,<br>The Soccernity Team</p>`
      );
    case 'member-invitation':
      return (
        `<p>Hi,</p>` +
        `<p>A Soccernity team member has invited you to join Soccernity.</p>` +
        renderEmailButton('Join Soccernity', data.link) +
        renderEmailFallback('If the button does not work, copy this into your browser:', data.link) +
        `<p>This link works for 7 days.</p>` +
        `<p>We'll ask a few questions when you sign up, including your date of birth.</p>` +
        `<p>Not expecting this? Ignore this email. If you don't want invitations from us, <a href="${escapeHtml(data.optOutLink)}">opt out here</a>.</p>` +
        `<p>The Soccernity Team</p>`
      );
    case 'staff-account-created':
      return (
        `<p>Hi ${escapeHtml(data.firstName)},</p>` +
        `<p>${capitalise(indefiniteArticle(data.roleLabel))} ${escapeHtml(data.roleLabel)} account has been created for you on Soccernity.</p>` +
        `<p>${escapeHtml(data.roleSentence)}</p>` +
        `<p>Your sign-in email: ${escapeHtml(data.email)}</p>` +
        (data.link ? renderEmailButton('Sign in to the admin console', data.link) : '') +
        `<p>This email does not contain a password. The person who created your account will give you your password separately. Sign in and change it straight away.</p>` +
        (data.twoFactorRequired
          ? `<p>Every staff account needs two-factor authentication with an authenticator app. You will be asked to set it up the first time you sign in.</p>`
          : '') +
        `<p>Welcome to the team,<br>The Soccernity Team</p>`
      );
    case 'staff-password-reset':
      return (
        `<p>Hi ${escapeHtml(data.firstName)},</p>` +
        `<p>A super admin has sent you a link to set a new password for your Soccernity admin account.</p>` +
        renderEmailButton('Set a new password', data.link) +
        renderEmailFallback('If the button does not work, copy this into your browser:', data.link) +
        `<p>The link works once and expires in ${escapeHtml(data.expiryText)}. Nobody has your old password. After you set a new password you will need to sign in again.</p>` +
        `<p>If you were not expecting this, do not use the link and tell the super admin.</p>` +
        `<p>The Soccernity Team</p>`
      );
    case 'account-suspended':
      return (
        `<p>Hi,</p>` +
        `<p>Your Soccernity account has been suspended for ${escapeHtml(data.reasonLine)}.</p>` +
        `<p>You can't sign in while your account is suspended.</p>` +
        `<p>If you think this is a mistake, you can appeal by contacting us through the ${
          data.contactLink ? `<a href="${escapeHtml(data.contactLink)}">Contact Us page</a>` : 'Contact Us page on Soccernity'
        }.</p>`
      );
    case 'account-reinstated':
      return `<p>Hi,</p><p>The suspension on your Soccernity account has been lifted. You can sign in again.</p>`;
    case 'account-deletion-requested':
      return (
        `<p>Hi ${escapeHtml(data.firstName)},</p>` +
        `<p>We have received your request to delete your Soccernity account. Your account is now closed and you have been signed out everywhere.` +
        (data.cancelBySignIn === 'yes'
          ? ` If you change your mind, sign back in with your password within ${escapeHtml(data.graceDays)} days and the deletion is cancelled.`
          : '') +
        `</p>` +
        `<p>After ${escapeHtml(data.graceDays)} days your account is anonymised. Your name, email address, phone number and profile details are removed or replaced, and the account can no longer be used. Posts, comments and messages you wrote are not deleted; they stay and are shown as "[deleted user]". Your likes, follows, saved posts, notifications and memberships of rooms, groups and clubs are removed.</p>` +
        `<p>In some cases we keep an account's data for longer, for example while a report involving it is still being looked at.</p>` +
        `<p>If you did not ask for this, contact us at support@soccernity.com as soon as you can.</p>` +
        `<p>The Soccernity Team</p>`
      );
    case 'account-deletion-cancelled':
      return (
        `<p>Hi ${escapeHtml(data.firstName)},</p>` +
        `<p>You signed in to your Soccernity account while it was waiting to be deleted, so the deletion is cancelled. Your account and everything in it are as you left them.</p>` +
        `<p>If this wasn't you, reset your password now and contact us at support@soccernity.com.</p>` +
        renderEmailButton('Reset my password', data.resetLink) +
        renderEmailFallback('If the button does not work, copy this link into your browser:', data.resetLink)
      );
    case 'account-deactivated':
      return (
        `<p>Hi ${escapeHtml(data.firstName)},</p>` +
        `<p>Your Soccernity account has been deactivated and you have been signed out everywhere. To use it again, sign in with your email and password and choose Activate account.</p>` +
        `<p>If this wasn't you, reset your password now and contact us at support@soccernity.com.</p>` +
        renderEmailButton('Reset my password', data.resetLink) +
        renderEmailFallback('If the button does not work, copy this link into your browser:', data.resetLink)
      );
    case 'contact-enquiry-notification':
      return (
        `<p>A new enquiry arrived through the Soccernity Contact Us form.</p>` +
        `<p>Category: ${escapeHtml(data.categoryLabel)}</p>` +
        (data.link
          ? `<p><a href="${escapeHtml(data.link)}">Read it in the admin inbox</a>.</p>`
          : `<p>Read it in the admin inbox.</p>`)
      );
    case 'login-lockout-notice':
      return (
        `<p>Hi,</p>` +
        `<p>Your Soccernity account is temporarily locked because the wrong password was entered for it several times.</p>` +
        `<p>To set a new password and unlock it, use the button below. The link can be used once.</p>` +
        renderEmailButton('Set a new password', data.link) +
        renderEmailFallback('If the button does not work, copy this into your browser:', data.link) +
        `<p>If you remember your password, you can ignore this email and sign in again after a while.</p>`
      );
    case 'username-revoked':
      return (
        `<p>Hi ${escapeHtml(data.displayName)},</p>` +
        `<p>A Soccernity moderator has removed your username because it did not follow our username rules. Usernames must not be offensive, must not pretend to be another person or organisation, and must not include personal details such as a real name, phone number or email address.</p>` +
        `<p>What this means for your account:</p>` +
        renderEmailList([
          `Until you choose a new username, other people see you as "Soccernity member" and you can't post, comment or send messages.`,
          `The next time you log in you will be asked to choose a new username.`,
          `You can't use the removed username again, and nobody else can take it for 30 days.`,
        ]) +
        `<p>You can ask for a review of this decision. The next time you log in, the screen where you choose a new username has an "Ask for a review" button. You can ask until ${escapeHtml(data.lastDayToAsk)}.</p>` +
        `<p>If you think this was a mistake, contact support@soccernity.com.</p>`
      );
    case 'email-change-verify':
      return (
        `<p>Someone asked to use this address for a Soccernity account. To confirm the change:</p>` +
        renderEmailButton('Confirm my new email', data.link) +
        renderEmailFallback('If the button does not work, copy this link into your browser:', data.link) +
        `<p>The link works once and expires in ${escapeHtml(data.hours)} hours. If you did not ask for this, ignore this email and nothing changes.</p>`
      );
    case 'email-change-notice':
      return (
        `<p>A request was made to change the email address on your Soccernity account.</p>` +
        `<p>Nothing changes until the request is confirmed from the new address. If this was not you, contact support@soccernity.com and change your password.</p>`
      );
    case 'email-change-unavailable':
      return (
        `<p>Someone asked to use this email address to change the email on a Soccernity account.</p>` +
        `<p>It cannot be used for that change because it already belongs to a Soccernity account. Nothing has changed on your account and you do not need to do anything.</p>`
      );
    case 'signup-confirm':
      return (
        `<p>Confirm your email address to finish creating your Soccernity account:</p>` +
        renderEmailButton('Confirm my email', data.link) +
        renderEmailFallback('If the button does not work, copy this link into your browser:', data.link) +
        `<p>The link works for 24 hours. If you did not ask for this, you can safely ignore this email and no account will be created.</p>`
      );
    case 'signup-existing-account':
      return (
        `<p>Someone asked to create a Soccernity account with this email address, but it already has one. Nothing has been created or changed.</p>` +
        renderEmailButton('Sign in', data.signInLink) +
        renderEmailFallback('If you forgot your password, you can reset it here:', data.resetLink) +
        `<p>If this was not you, you can ignore this email.</p>`
      );
    case 'verify-email':
      return (
        `<p>Verify your Soccernity email address:</p>` +
        renderEmailButton('Verify my email', data.link) +
        renderEmailFallback('If the button does not work, copy this link into your browser:', data.link) +
        `<p>If you did not request this, you can safely ignore this email.</p>`
      );
    case 'guardian-consent':
      return (
        `<p><strong>${escapeHtml(data.minorDisplayName)}</strong> has registered for a Soccernity account and listed you as their guardian.</p>` +
        `<p>To review and respond to the request (no account needed):</p>` +
        renderEmailButton('Review the request', data.link) +
        renderEmailFallback('If the button does not work, copy this link into your browser:', data.link) +
        `<p>If you approve and later change your mind, you can <a href="${escapeHtml(data.withdrawalPageLink)}">withdraw your consent</a> at any time.</p>` +
        `<p>If you did not expect this email, you can safely ignore it.</p>`
      );
    case 'guardian-consent-withdrawal-request':
      return (
        `<p>You asked to withdraw your consent for <strong>${escapeHtml(data.minorDisplayName)}</strong>'s Soccernity account.</p>` +
        renderEmailButton('Confirm withdrawing consent', data.link) +
        renderEmailFallback('If the button does not work, copy this link into your browser:', data.link) +
        `<p>Or enter this withdrawal code on the page: <strong>${escapeHtml(data.withdrawalToken)}</strong></p>` +
        `<p>Confirming will close the account and schedule it for deletion.</p>` +
        `<p>If you did not request this, you can ignore this email. Nothing changes unless the code above is used.</p>`
      );
    case 'guardian-approved-minor':
      return (
        `<p>Hi ${escapeHtml(data.minorDisplayName)},</p>` +
        `<p>Your guardian has approved your Soccernity account.</p>` +
        `<p>There are still a few steps to finish setting up.</p>` +
        renderEmailButton('Log in to continue registration', data.link) +
        renderEmailFallback('If the button does not work, copy this link into your browser:', data.link) +
        `<p>If you did not create a Soccernity account, you can ignore this email.</p>`
      );
    case 'guardian-consent-declined':
      return (
        `<p>Hi ${escapeHtml(data.minorDisplayName)},</p>` +
        `<p>Your guardian declined the approval request for your Soccernity account again, and the limit on declined requests has now been reached, so your account cannot be activated.</p>` +
        `<p>Your account has been closed and is scheduled to be permanently deleted in <strong>${escapeHtml(data.graceDays)} days</strong>.</p>` +
        `<p>If you think this was a mistake, speak to your guardian before then.</p>` +
        (data.reinstateLink
          ? `<p>Your guardian can reinstate the account within ${escapeHtml(data.graceDays)} days of it being closed.</p>` +
            renderEmailFallback('They can ask for a link here:', data.reinstateLink) +
            `<p>They will need the email address of your account.</p>`
          : '')
      );
    case 'guardian-consent-withdrawn':
      return (
        `<p>Hi ${escapeHtml(data.minorDisplayName)},</p>` +
        `<p>Your guardian has withdrawn their consent for your Soccernity account, so it has been closed.</p>` +
        `<p>It is scheduled to be permanently deleted in <strong>${escapeHtml(data.graceDays)} days</strong>.</p>` +
        `<p>If you think this was a mistake, speak to your guardian before then.</p>` +
        (data.reinstateLink
          ? `<p>Your guardian can reinstate the account within ${escapeHtml(data.graceDays)} days of it being closed.</p>` +
            renderEmailFallback('They can ask for a link here:', data.reinstateLink) +
            `<p>They will need the email address of your account.</p>`
          : '')
      );
    case 'guardian-reinstatement-link':
      return (
        `<p>${escapeHtml(data.minorDisplayName)}'s Soccernity account was closed because guardian consent was declined, withdrawn or not given in time. It has not been deleted yet.</p>` +
        renderEmailButton('Give consent again', data.link) +
        renderEmailFallback('If the button does not work, copy this link into your browser:', data.link) +
        `<p>The link can be used once and expires. An account that is not reinstated within 30 days of being closed is deleted.</p>` +
        `<p>If you did not expect this, you can ignore this email. Nothing changes unless consent is given again.</p>`
      );
    case 'guardian-reinstatement-confirmed':
      return (
        `<p>You gave consent again, and ${escapeHtml(data.minorDisplayName)}'s Soccernity account has been reinstated. They need to log in again.</p>` +
        `<p>Points the account had earned before it was closed are not restored.</p>` +
        (data.withdrawalPageLink
          ? renderEmailFallback('You can withdraw your consent at any time here:', data.withdrawalPageLink)
          : '') +
        `<p>If you did not do this, contact support@soccernity.com.</p>`
      );
    case 'account-reinstated-by-guardian':
      return (
        `<p>Hi ${escapeHtml(data.minorDisplayName)},</p>` +
        `<p>Your guardian has given consent again and your Soccernity account has been reinstated. It will no longer be deleted.</p>` +
        `<p>Points you earned before the account was closed are not restored. You start earning again from now.</p>` +
        (data.link ? renderEmailButton('Log in', data.link) : '<p>Please log in again.</p>')
      );
    case 'guardian-consent-reminder':
      return (
        `<p>Hi ${escapeHtml(data.minorDisplayName)},</p>` +
        `<p>Your Soccernity account is still waiting for your guardian to approve it, and the first request has now expired.</p>` +
        `<p>We have sent a new request to <strong>${escapeHtml(data.guardianEmail)}</strong>. Please ask them to check their email, including their spam folder.</p>` +
        `<p>If this second request is not answered either, your account will be closed and scheduled for deletion.</p>`
      );
    case 'guardian-consent-decline-lapse-reminder':
      return (
        `<p>Hi ${escapeHtml(data.minorDisplayName)},</p>` +
        `<p>Your Soccernity account is still not approved, and nothing has changed on it for a while.</p>` +
        `<p>We have sent a new approval request to <strong>${escapeHtml(data.guardianEmail)}</strong>. Please ask them to check their email, including their spam folder. You can also change your guardian's email address from your account.</p>` +
        `<p>If this new request is not answered, your account will be closed and scheduled for deletion.</p>`
      );
    case 'guardian-consent-expired':
      return (
        `<p>Hi ${escapeHtml(data.minorDisplayName)},</p>` +
        `<p>Your Soccernity account was not approved in time, so it cannot be activated.</p>` +
        `<p>Your account has been closed and is scheduled to be permanently deleted in <strong>${escapeHtml(data.graceDays)} days</strong>.</p>` +
        `<p>If you still want an account, talk to your guardian and sign up again.</p>` +
        (data.reinstateLink
          ? `<p>Your guardian can reinstate the account within ${escapeHtml(data.graceDays)} days of it being closed.</p>` +
            renderEmailFallback('They can ask for a link here:', data.reinstateLink) +
            `<p>They will need the email address of your account.</p>`
          : '')
      );
    case 'guardian-minor-turned-18':
      return (
        `<p>Hi ${escapeHtml(data.guardianFirstName)},</p>` +
        `<p>We're writing to let you know that ${escapeHtml(data.minorDisplayName)}'s Soccernity account has automatically moved from a minor's account to an adult account, now that they've turned 18.</p>` +
        `<p>This means the guardian consent and oversight settings you originally set up no longer apply. ${escapeHtml(data.minorDisplayName)} now manages their own account the same way any adult user does. You don't need to do anything, and this isn't a request for action.</p>` +
        `<p>If you have any questions about this change, or about the account generally, you can reach us at support@soccernity.com.</p>` +
        `<p>Thanks for being part of ${escapeHtml(data.minorDisplayName)}'s Soccernity journey so far.</p>` +
        `<p>The Soccernity team</p>`
      );
    case 'guardian-email-replaced':
      return (
        `<p>You were asked to approve a Soccernity account for ${escapeHtml(data.minorDisplayName)}.</p>` +
        `<p>The guardian email on that account has since been changed, so the approval link we sent you no longer works and nothing further is needed from you.</p>` +
        `<p>If you are ${escapeHtml(data.minorDisplayName)}'s guardian and did not expect this, please contact support@soccernity.com.</p>`
      );
    case 'guardian-security-notice':
      return (
        `<p>${escapeHtml(data.summary)}</p>` +
        `<p><strong>When:</strong> ${escapeHtml(data.when)}</p>` +
        `<p>You are receiving this because you are the guardian on this account. If this was not expected, please contact support@soccernity.com.</p>`
      );
    case 'guardian-safety-notice':
      return (
        `<p>${escapeHtml(data.summary)}</p>` +
        `<p><strong>When:</strong> ${escapeHtml(data.when)}</p>` +
        `<p>You are receiving this because you are the guardian on this account. If you have questions, you can contact support through the ` +
        (data.contactLink
          ? `<a href="${escapeHtml(data.contactLink)}">Contact Us page</a> on Soccernity.</p>`
          : `Contact Us page on Soccernity.</p>`)
      );
    case 'guardian-roster-request':
      return (
        `<p>Hi,</p>` +
        `<p>${escapeHtml(data.minorDisplayName)} has asked to join <strong>${escapeHtml(data.teamName)}</strong> (${escapeHtml(data.teamCity)}), a grassroots team on Soccernity run by ${escapeHtml(data.organiserName)}. The organiser has said yes, and now it is up to you.</p>` +
        `<p>If you approve, the team's player list will show their username, profile picture and playing position if they add one. Anyone signed in to Soccernity can see that list. It never shows their age, real name, email address or your details.</p>` +
        renderEmailButton('Review the request', data.link) +
        renderEmailFallback('If the button does not work, copy this into your browser:', data.link) +
        `<p>The link works for 72 hours. Nothing changes unless you approve. If you did not expect this, choose "I didn't expect this" on the page, or ignore this email.</p>`
      );
    case 'guardian-tournament-consent':
      return (
        `<p>Hi,</p>` +
        `<p>${escapeHtml(data.childName)} has been put forward by their team, <strong>${escapeHtml(data.teamName)}</strong>, to play in ${escapeHtml(data.tournamentName)}, a grassroots tournament on Soccernity. It is up to you to say yes.</p>` +
        `<p>If you approve:</p>` +
        renderEmailList(GUARDIAN_APPROVAL_STATEMENTS) +
        `<p>You will be asked for an emergency contact. We do not ask for medical details.</p>` +
        renderEmailButton('Review and answer', data.link) +
        renderEmailFallback('If the button does not work, copy this into your browser:', data.link) +
        `<p>The link works for 14 days. Nothing changes unless you approve. If you did not expect this, choose "Decline" on the page, or ignore this email.</p>`
      );
    case 'guardian-tournament-consent-given':
      return (
        `<p>Hi,</p>` +
        `<p>You have approved ${escapeHtml(data.childName)} playing for <strong>${escapeHtml(data.teamName)}</strong> in ${escapeHtml(data.tournamentName)}.</p>` +
        `<p>What you approved:</p>` +
        renderEmailList(GUARDIAN_APPROVAL_STATEMENTS) +
        `<p>If you change your mind, you can withdraw at any time.</p>` +
        renderEmailButton('Withdraw approval', data.link) +
        renderEmailFallback('If the button does not work, copy this into your browser:', data.link) +
        `<p>The link does not expire. Keep this email if you may need it.</p>`
      );
    case 'guardian-tournament-withdraw-link':
      return (
        `<p>Hi,</p>` +
        `<p>You asked for a new link to withdraw your approval of ${escapeHtml(data.childName)} playing for <strong>${escapeHtml(data.teamName)}</strong> in ${escapeHtml(data.tournamentName)}.</p>` +
        renderEmailButton('Withdraw approval', data.link) +
        renderEmailFallback('If the button does not work, copy this into your browser:', data.link) +
        `<p>An earlier link will no longer work. This link does not expire. Keep this email if you may need it.</p>`
      );
    case 'guardian-tournament-consent-withdrawn':
      return (
        `<p>Hi,</p>` +
        `<p>You have withdrawn ${escapeHtml(data.childName)} from ${escapeHtml(data.tournamentName)}, where they were playing for ${escapeHtml(data.teamName)}.</p>` +
        `<p>Their name has come down from the tournament pages, and the emergency contact you gave has been deleted. Results stay as "player withdrawn".</p>` +
        `<p>If you did not mean to do this, contact support@soccernity.com.</p>`
      );
    case 'guardian-feature-request':
      return (
        `<p>Hi,</p>` +
        `<p>${escapeHtml(data.minorDisplayName)} would like one of their videos to be eligible for the Talents section of the Soccernity homepage. Anyone can see that page, including people who are not signed in.</p>` +
        `<p>It would show the video, a headline written by our editors and their username. It never shows age, club, location or real name.</p>` +
        renderEmailButton('Review the request', data.link) +
        renderEmailFallback('If the button does not work, copy this into your browser:', data.link) +
        `<p>The clip is not shown unless you allow it. You can use the same link later to withdraw your approval.</p>`
      );
    case 'two-factor-recovery-link':
      return (
        `<p>Hi,</p>` +
        `<p>Someone said they have lost both the device and the backup codes for two-factor on your Soccernity account, and asked us to remove it. If that was you, <a href="${escapeHtml(data.link)}">open this link to continue</a>.</p>` +
        `<p>Opening the link changes nothing yet. After you confirm, we wait 24 hours before removing two-factor, and we email you so you can stop it.</p>` +
        renderEmailFallback('If the link does not work, copy this into your browser:', data.link) +
        `<p>If this was not you, ignore this email and think about changing your password.</p>`
      );
    case 'two-factor-recovery-guardian-link':
      return (
        `<p><strong>${escapeHtml(data.minorDisplayName)}</strong> has asked us to remove two-factor (a second sign-in step) from their Soccernity account, because they lost their device and their backup codes.</p>` +
        `<p>As their guardian you can approve this or say you did not expect it. No account is needed: <a href="${escapeHtml(data.link)}">review the request</a>.</p>` +
        `<p>The link works for 72 hours. Nothing changes unless you approve.</p>` +
        renderEmailFallback('If the link does not work, copy this into your browser:', data.link) +
        `<p>If you did not expect this, you can answer "I didn't expect this" on the page, or just ignore this email.</p>`
      );
    case 'two-factor-recovery-minor-notice':
      return (
        `<p>Hi ${escapeHtml(data.minorDisplayName)},</p>` +
        `<p>You asked to remove two-factor from your Soccernity account. Because you are under 18, we have sent the request to your guardian instead of your own inbox.</p>` +
        `<p>Nothing changes unless they approve it. Ask them to check their email, including their spam folder.</p>` +
        `<p>If you did not make this request, change your password.</p>`
      );
    case 'two-factor-recovery-waiting':
      return (
        `<p>Hi,</p>` +
        `<p>You confirmed a request to remove two-factor from your Soccernity account. It will be removed after ${escapeHtml(data.executeAtText)}.</p>` +
        `<p>If this was not you, <a href="${escapeHtml(data.link)}">stop it now</a>.</p>` +
        renderEmailFallback('If the link does not work, copy this into your browser:', data.link) +
        `<p>Signing in with your authenticator app or a backup code before then also stops it.</p>`
      );
    case 'two-factor-recovery-completed':
      return (
        `<p>Hi,</p>` +
        `<p>Two-factor has been removed from your Soccernity account, and you have been signed out everywhere. Sign in with your password. You can turn two-factor on again in your account settings.</p>` +
        `<p>If you did not ask for this, reset your password and contact support@soccernity.com.</p>`
      );
    case 'two-factor-recovery-approved':
      return (
        `<p>Hi ${escapeHtml(data.minorDisplayName)},</p>` +
        `<p>Your guardian approved your request. Two-factor has been removed from your Soccernity account, and you have been signed out everywhere. Sign in with your password. You can turn two-factor on again in your account settings.</p>` +
        `<p>If you did not ask for this, change your password and tell your guardian.</p>`
      );
    case 'two-factor-recovery-declined':
      return (
        `<p>Hi ${escapeHtml(data.minorDisplayName)},</p>` +
        `<p>Your guardian said they did not expect your request to remove two-factor, so nothing has changed on your Soccernity account.</p>` +
        `<p>If you did not make that request, change your password now.</p>`
      );
    case 'public-report-acknowledgement':
      return (
        `<p>Thank you for letting us know.</p>` +
        `<p>We've received your report and a moderator will review it. We won't be able to share the outcome or a timeline, but we take every report seriously.</p>` +
        `<p>If you have more information to add, you can reply to this email.</p>`
      );
    case 'report-actioned':
      return (
        `<p>Thank you for letting us know.</p>` +
        `<p>We have reviewed your report.</p>` +
        `<p><strong>Outcome:</strong> ${escapeHtml(data.outcomeLabel)}</p>` +
        `<p>${escapeHtml(data.outcomeReason)}</p>` +
        `<p>For privacy reasons we can't share further details about any action taken on another account.</p>`
      );
    case 'appeal-decision':
      return data.decision === 'overturned'
        ? `<p>Hi,</p>` +
            `<p>We have reviewed your appeal and overturned the original decision on this report.</p>` +
            `<p>The report has been returned to our review queue so that it can be decided again.</p>` +
            `<p>If you have more information to add, you can reply to this email.</p>`
        : `<p>Hi,</p>` +
            `<p>We have reviewed your appeal. The original decision on this report has been upheld, so no change has been made.</p>` +
            `<p>If you have more information to add, you can reply to this email.</p>`;
    default:
      throw new Error(`Unknown registration email template: ${template as string}`);
  }
}

// backend/b291-suspension-on-report (B-291; Decision Log #485). The ONE fixed map from a report reason category to
// the plain-words line in the suspension email ("Your Soccernity account has been suspended for <line>."). Fixed text
// only: never free text from a report, never who reported, never a duration. 'child_safety_concern', 'other', a
// missing category and any category this map does not know all use the generic line, so the email never names a
// child-safety matter. The lines are adopted defaults, veto-able. Cleared by the founder's review of 2026-11-22 (R108), no counsel review needed.
export const SUSPENSION_GENERIC_REASON_LINE = 'breaching our community rules';
const SUSPENSION_REASON_LINES: Readonly<Record<string, string>> = {
  harassment_or_bullying: 'harassing or bullying other people',
  hate_or_abusive_language: 'using hateful or abusive language',
  threats_or_violence: 'making threats or encouraging violence',
  sexual_or_inappropriate_content: 'sharing sexual or inappropriate content',
  impersonation_or_fake_account: 'pretending to be someone else or running a fake account',
  spam_or_scam: 'sending spam or running a scam',
  privacy_or_image_misuse: "sharing other people's private information or images without permission",
};

export function suspensionReasonLine(category: string | null | undefined): string {
  if (!category) return SUSPENSION_GENERIC_REASON_LINE;
  return Object.prototype.hasOwnProperty.call(SUSPENSION_REASON_LINES, category)
    ? SUSPENSION_REASON_LINES[category]
    : SUSPENSION_GENERIC_REASON_LINE;
}

// feat/moderation-outcome-appeal-emails — plain, functional copy for the
// reporter-facing outcome email, keyed by ModerationService's ReportAction
// values. Unknown actions throw here, before anything is queued. Copy is
// functional placeholder wording pending safeguarding review, like the
// rest of this file's bodies.
function reportOutcomeCopy(action: string): { label: string; reason: string } {
  switch (action) {
    case 'content_removed':
      return {
        label: 'Content removed',
        reason: "The content you reported was found to break Soccernity's community guidelines and has been removed.",
      };
    case 'warning_issued':
      return {
        label: 'Warning issued',
        reason: "The account involved was given a warning for breaking Soccernity's community guidelines.",
      };
    case 'user_suspended':
      return {
        label: 'Account suspended',
        reason: "The account involved was suspended for breaking Soccernity's community guidelines.",
      };
    case 'room_deactivated':
      return {
        label: 'Room deactivated',
        reason: "The room you reported was found to break Soccernity's community guidelines and has been deactivated.",
      };
    case 'dismissed':
      return {
        label: 'No action taken',
        reason: "We reviewed your report and found it did not breach Soccernity's community guidelines, so no action was taken.",
      };
    default:
      throw new Error(`Unknown report action for outcome email: ${action}`);
  }
}

// "3 December 2026", always read in UTC (the review window ends at the end of a UTC day, see
// username-review-window.util.ts). en-GB for day-month-year order.
function formatLongDateUtc(value: Date): string {
  return value.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}
