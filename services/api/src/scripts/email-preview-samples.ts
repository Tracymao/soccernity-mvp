// Sample data for every email template, used by `npm run email:preview` and by the email specs. The Record type
// makes the compiler refuse a template union member with no sample, so a new template cannot ship unrendered.
// Invented people and addresses only; nothing here is sent anywhere.
import type { RegistrationEmailTemplate } from '../modules/auth/registration/email/registration-email.service';

export interface EmailSample {
  subject: string;
  data: Record<string, string>;
}

export function emailSamples(base: string): Record<RegistrationEmailTemplate, EmailSample> {
  const link = (path: string) => `${base}${path}`;
  const minor = { minorDisplayName: 'Sam Obi' };
  const notice = { summary: 'Two-factor was turned off on this account.', when: '1 November 2026, 14:32 UTC' };
  const twoFactorRemoved = 'Two-factor was removed from your Soccernity account';
  return {
    'verify-email': { subject: 'Verify your Soccernity email', data: { link: link('/verify-email#token=sample') } },
    'guardian-consent': {
      subject: 'Consent requested for a Soccernity account',
      data: {
        ...minor,
        link: link('/guardian-consent/confirm?token=sample'),
        withdrawalPageLink: link('/guardian-consent/withdraw'),
      },
    },
    'guardian-consent-withdrawal-request': {
      subject: "Confirm withdrawing consent for Sam Obi's Soccernity account",
      data: { ...minor, link: link('/guardian-consent/withdraw?token=sample'), withdrawalToken: 'sample-code' },
    },
    'guardian-approved-minor': {
      subject: 'Your guardian approved your Soccernity account',
      data: { ...minor, link: link('/login') },
    },
    'guardian-consent-declined': { subject: 'Your Soccernity account has been closed', data: { ...minor, graceDays: '30', reinstateLink: link('/guardian-consent/reinstate') } },
    'guardian-reinstatement-link': {
      subject: "Reinstate Sam Obi's Soccernity account",
      data: { ...minor, link: link('/guardian-consent/reinstate?token=sample') },
    },
    'guardian-reinstatement-confirmed': {
      subject: "Sam Obi's Soccernity account has been reinstated",
      data: { ...minor, withdrawalPageLink: link('/guardian-consent/withdraw') },
    },
    'account-reinstated-by-guardian': {
      subject: 'Your guardian has reinstated your Soccernity account',
      data: { ...minor, link: link('/login') },
    },
    'guardian-consent-withdrawn': {
      subject: 'Guardian consent for your Soccernity account has been withdrawn',
      data: { ...minor, graceDays: '30', reinstateLink: link('/guardian-consent/reinstate') },
    },
    'guardian-consent-reminder': {
      subject: 'Your Soccernity account is still waiting for guardian approval',
      data: { ...minor, guardianEmail: 'guardian@example.com' },
    },
    'guardian-consent-decline-lapse-reminder': {
      subject: 'Your Soccernity account still needs guardian approval',
      data: { ...minor, guardianEmail: 'guardian@example.com' },
    },
    'guardian-consent-expired': {
      subject: 'Your Soccernity account was not approved in time',
      data: { ...minor, graceDays: '30', reinstateLink: link('/guardian-consent/reinstate') },
    },
    'guardian-minor-turned-18': {
      subject: "An update on Sam Obi's Soccernity account",
      data: { ...minor, guardianFirstName: 'Ada' },
    },
    'guardian-email-replaced': {
      subject: 'The Soccernity approval request for Sam Obi was withdrawn',
      data: { ...minor },
    },
    'guardian-security-notice': { subject: 'A security change on the account you look after', data: { ...notice } },
    'guardian-safety-notice': {
      subject: 'A safety action on the account you look after',
      data: { ...notice, contactLink: link('/contact') },
    },
    'guardian-roster-request': {
      subject: 'Can @sample_player join a team on Soccernity?',
      data: {
        minorDisplayName: '@sample_player',
        teamName: 'Sample Rovers',
        teamCity: 'Sample City',
        organiserName: '@sample_organiser',
        link: link('/guardian-consent/team?token=sample'),
      },
    },
    'guardian-tournament-consent': {
      subject: 'Can @sample_player play in Sample Cup?',
      data: {
        childName: '@sample_player',
        tournamentName: 'Sample Cup',
        teamName: 'Sample Rovers',
        link: link('/guardian-consent/tournament?token=sample'),
      },
    },
    'guardian-tournament-consent-given': {
      subject: 'You approved @sample_player playing in Sample Cup',
      data: {
        childName: '@sample_player',
        tournamentName: 'Sample Cup',
        teamName: 'Sample Rovers',
        link: link('/guardian-consent/tournament/withdraw?token=sample'),
      },
    },
    'guardian-tournament-withdraw-link': {
      subject: 'Your new withdraw link for @sample_player in Sample Cup',
      data: {
        childName: '@sample_player',
        tournamentName: 'Sample Cup',
        teamName: 'Sample Rovers',
        link: link('/guardian-consent/tournament/withdraw#token=sample'),
      },
    },
    'guardian-tournament-consent-withdrawn': {
      subject: 'You withdrew @sample_player from Sample Cup',
      data: { childName: '@sample_player', tournamentName: 'Sample Cup', teamName: 'Sample Rovers' },
    },
    'guardian-feature-request': {
      subject: "Can Ade's clip appear on the Soccernity homepage?",
      data: { minorDisplayName: 'Ade', link: link('/guardian-consent/feature?token=sample') },
    },
    'two-factor-recovery-link': {
      subject: 'Remove two-factor from your Soccernity account?',
      data: { link: link('/two-factor/recovery/confirm?token=sample') },
    },
    'two-factor-recovery-guardian-link': {
      subject: 'Sam Obi asked to remove two-factor from their Soccernity account',
      data: { ...minor, link: link('/two-factor/recovery/guardian?token=sample') },
    },
    'two-factor-recovery-minor-notice': {
      subject: 'We asked your guardian about removing two-factor',
      data: { ...minor },
    },
    'two-factor-recovery-waiting': {
      subject: 'Two-factor will be removed from your Soccernity account',
      data: { link: link('/two-factor/recovery/cancel?token=sample'), executeAtText: '2 November 2026, 14:32 UTC' },
    },
    'two-factor-recovery-completed': { subject: twoFactorRemoved, data: {} },
    'two-factor-recovery-approved': { subject: twoFactorRemoved, data: { ...minor } },
    'two-factor-recovery-declined': { subject: 'Your guardian did not expect the two-factor request', data: { ...minor } },
    'public-report-acknowledgement': { subject: 'We received your report', data: {} },
    'report-actioned': {
      subject: 'An update on your Soccernity report',
      data: {
        outcomeLabel: 'Content removed',
        outcomeReason: "The content you reported was found to break Soccernity's community guidelines and has been removed.",
      },
    },
    'appeal-decision': { subject: 'Your appeal has been reviewed', data: { decision: 'upheld' } },
    'username-revoked': {
      subject: 'Your Soccernity username was removed',
      data: { displayName: 'Ada', lastDayToAsk: '3 December 2026' },
    },
    'login-lockout-notice': {
      subject: 'Your Soccernity account is temporarily locked',
      data: { link: link('/reset-password#token=sample') },
    },
    'contact-enquiry-notification': {
      subject: 'New Contact Us enquiry: General',
      data: { categoryLabel: 'General', link: link('/admin/enquiries') },
    },
    'email-change-verify': {
      subject: 'Confirm your new Soccernity email address',
      data: { link: link('/email-change/confirm#token=sample'), hours: '24' },
    },
    'email-change-notice': { subject: 'A request to change the email on your Soccernity account', data: {} },
    'email-change-unavailable': { subject: 'A request to use your email address on Soccernity', data: {} },
    'signup-confirm': {
      subject: 'Confirm your email to finish creating your Soccernity account',
      data: { link: link('/verify-email#token=sample') },
    },
    'signup-existing-account': {
      subject: 'You already have a Soccernity account',
      data: { signInLink: link('/login'), resetLink: link('/forgot-password') },
    },
    'password-changed': { subject: 'Your Soccernity password was changed', data: { firstName: 'Ada' } },
    'password-reset-completed': {
      subject: 'Your Soccernity password was reset',
      data: { firstName: 'Ada', link: link('/forgot-password') },
    },
    welcome: { subject: 'Welcome to Soccernity', data: { firstName: 'Ada', link: link('/login') } },
    'member-invitation': {
      subject: "You're invited to join Soccernity",
      data: { link: link('/signup#invite=sample-token'), optOutLink: link('/invitations/opt-out#token=sample-token') },
    },
    'staff-account-created': {
      subject: 'Your Soccernity moderator account',
      data: {
        firstName: 'Ada',
        roleLabel: 'moderator',
        roleSentence: 'You can review reports and act on content.',
        email: 'ada@example.com',
        link: link('/admin/login'),
        twoFactorRequired: 'yes',
      },
    },
    'staff-password-reset': {
      subject: 'Set a new password for your Soccernity account',
      data: { firstName: 'Ada', link: link('/reset-password#token=sample-token'), expiryText: '1 hour' },
    },
    'account-deletion-requested': {
      subject: 'Your Soccernity account deletion request',
      data: { firstName: 'Ada', graceDays: '30', cancelBySignIn: 'yes' },
    },
    'account-deletion-cancelled': {
      subject: 'Your Soccernity account deletion was cancelled',
      data: { firstName: 'Ada', resetLink: link('/forgot-password') },
    },
    'account-deactivated': {
      subject: 'Your Soccernity account was deactivated',
      data: { firstName: 'Ada', resetLink: link('/forgot-password') },
    },
    'account-suspended': {
      subject: 'Your Soccernity account has been suspended',
      data: { reasonLine: 'breaching our community rules', contactLink: link('/contact') },
    },
    'account-reinstated': { subject: 'Your Soccernity account has been reinstated', data: {} },
  };
}
