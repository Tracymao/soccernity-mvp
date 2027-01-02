import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ADMIN_ROLE_EMAIL_DETAILS } from '../../../admin-staff-roles/admin-staff-roles.constants';
import { RegistrationEmailService } from './registration-email.service';

// CH-H18: these specs assert each template's OWN content, so the shared outer layout is stubbed to hand that content
// straight back. The layout itself (and what it adds around every template) is covered by email-layout.spec.ts.
jest.mock('./email-layout', () => ({
  ...jest.requireActual('./email-layout'),
  renderEmailLayout: ({ bodyHtml, footer }: { bodyHtml: string; footer?: string }) =>
    footer ? `${bodyHtml}<p>${footer}</p>` : bodyHtml,
}));

// backend/b069-transactional-emails (B-069). The five plain account templates, rendered through the real Postmark
// code path with the client mocked (the pattern registration-email.service.spec.ts uses). A separate file so the
// existing spec stays unchanged.
const mockSendEmail = jest.fn();

jest.mock('postmark', () => ({
  ServerClient: jest.fn().mockImplementation(() => ({ sendEmail: mockSendEmail })),
}));

function buildConfig(values: Record<string, string | undefined>): ConfigService {
  return { get: (key: string) => values[key] } as unknown as ConfigService;
}

const LIVE = {
  EMAIL_PROVIDER_API_KEY: 'a-real-key',
  POSTMARK_FROM_EMAIL: 'no-reply@soccernity.com',
  WEB_APP_BASE_URL: 'https://app.soccernity.com',
};

function sent(): { Subject: string; To: string; HtmlBody: string; TextBody: string } {
  return mockSendEmail.mock.calls[0][0];
}

describe('RegistrationEmailService, B-069 account emails', () => {
  beforeEach(() => {
    mockSendEmail.mockResolvedValue({ MessageID: 'm-1' });
  });
  afterEach(() => jest.clearAllMocks());

  describe('password changed (signed in; Figma 1380:2318)', () => {
    it('renders the subject, greeting and support line, with no link and no unsubscribe', async () => {
      await new RegistrationEmailService(buildConfig(LIVE)).sendPasswordChangedEmail('a@b.com', 'Ada');
      const m = sent();
      expect(m.To).toBe('a@b.com');
      expect(m.Subject).toBe('Your Soccernity password was changed');
      for (const body of [m.TextBody, m.HtmlBody]) {
        expect(body).toContain('Hi Ada,');
        expect(body).toContain('support@soccernity.com');
        expect(body).not.toMatch(/unsubscribe/i);
        expect(body).not.toMatch(/https?:\/\//);
      }
    });
  });

  describe('password reset completed (emailed link; Figma 1380:2297)', () => {
    it('renders the forgot-password button link and never claims anything was detected', async () => {
      const ok = await new RegistrationEmailService(buildConfig(LIVE)).sendPasswordResetCompletedEmail('a@b.com', 'Ada');
      expect(ok).toBe(true);
      const m = sent();
      expect(m.Subject).toBe('Your Soccernity password was reset');
      expect(m.HtmlBody).toContain('href="https://app.soccernity.com/forgot-password"');
      expect(m.TextBody).toContain('https://app.soccernity.com/forgot-password');
      for (const body of [m.TextBody, m.HtmlBody]) {
        expect(body).not.toMatch(/unsubscribe/i);
        expect(body).not.toMatch(/noticed|unusual/i);
      }
    });

    it('sends nothing, and logs one error, when WEB_APP_BASE_URL is unusable', async () => {
      const error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
      const ok = await new RegistrationEmailService(buildConfig({ ...LIVE, WEB_APP_BASE_URL: 'replace-me' })).sendPasswordResetCompletedEmail('a@b.com', 'Ada');
      expect(ok).toBe(false);
      expect(mockSendEmail).not.toHaveBeenCalled();
      expect(error).toHaveBeenCalledTimes(1);
      error.mockRestore();
    });
  });

  describe('welcome (Figma 1380:2274)', () => {
    it('renders a sign-in link and DROPS the frame\'s unsubscribe line', async () => {
      const ok = await new RegistrationEmailService(buildConfig(LIVE)).sendWelcomeEmail('a@b.com', 'Ada');
      expect(ok).toBe(true);
      const m = sent();
      expect(m.Subject).toBe('Welcome to Soccernity');
      expect(m.HtmlBody).toContain('href="https://app.soccernity.com/login"');
      expect(m.TextBody).toContain('https://app.soccernity.com/login');
      for (const body of [m.TextBody, m.HtmlBody]) {
        expect(body).toContain('Hi Ada,');
        expect(body).not.toMatch(/unsubscribe/i);
      }
    });

    it('sends nothing when WEB_APP_BASE_URL is unusable', async () => {
      const error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
      const ok = await new RegistrationEmailService(buildConfig({ ...LIVE, WEB_APP_BASE_URL: undefined })).sendWelcomeEmail('a@b.com', 'Ada');
      expect(ok).toBe(false);
      expect(mockSendEmail).not.toHaveBeenCalled();
      error.mockRestore();
    });
  });

  describe('staff account created (Figma 1661:2741 and 1661:2724)', () => {
    it.each(Object.keys(ADMIN_ROLE_EMAIL_DETAILS) as (keyof typeof ADMIN_ROLE_EMAIL_DETAILS)[])(
      'names the %s role, its one-line description and the admin sign-in link, and carries NO password',
      async (role) => {
        const details = ADMIN_ROLE_EMAIL_DETAILS[role];
        await new RegistrationEmailService(buildConfig(LIVE)).sendStaffAccountCreatedEmail(
          'new@soccernity.com',
          'Sam',
          details.label,
          details.sentence,
          'https://admin.soccernity.com/login',
          false,
        );
        const m = sent();
        expect(m.To).toBe('new@soccernity.com');
        expect(m.Subject).toBe(`Your Soccernity ${details.label} account`);
        const article = { editor: 'An', moderator: 'A', superadmin: 'A', admin: 'An', tournament_coordinator: 'A' }[role];
        for (const body of [m.TextBody, m.HtmlBody]) {
          expect(body).toContain(`${article} ${details.label} account has been created for you on Soccernity.`);
          expect(body).toContain('Hi Sam,');
          expect(body).toContain(details.sentence);
          expect(body).toContain('https://admin.soccernity.com/login');
          expect(body).toContain('does not contain a password');
          expect(body).not.toMatch(/temporary password:/i);
          expect(body).not.toMatch(/forgot password/i);
          expect(body).not.toMatch(/unsubscribe/i);
        }
      },
    );

    it('mentions two-factor set-up only when it is enforced', async () => {
      const svc = new RegistrationEmailService(buildConfig(LIVE));
      await svc.sendStaffAccountCreatedEmail('a@b.com', 'Sam', 'editor', 'x.', null, true);
      expect(sent().TextBody).toContain('two-factor authentication with an authenticator app');
      mockSendEmail.mockClear();
      await svc.sendStaffAccountCreatedEmail('a@b.com', 'Sam', 'editor', 'x.', null, false);
      expect(sent().TextBody).not.toMatch(/two-factor/i);
    });

    it('is still sent, without a link, when the admin base URL is unusable', async () => {
      await new RegistrationEmailService(buildConfig(LIVE)).sendStaffAccountCreatedEmail('a@b.com', 'Sam', 'editor', 'x.', null, false);
      expect(mockSendEmail).toHaveBeenCalledTimes(1);
      expect(sent().TextBody).not.toMatch(/https?:\/\//);
    });

    it('has a description for every shipped role', () => {
      expect(Object.keys(ADMIN_ROLE_EMAIL_DETAILS).sort()).toEqual(['admin', 'editor', 'moderator', 'superadmin', 'tournament_coordinator']);
    });
  });

  describe('account deletion requested (Figma 5439:7074)', () => {
    it('says what the code does: closed and signed out, signing back in within the wait cancels it, and the frame\'s erasure claim is not repeated', async () => {
      await new RegistrationEmailService(buildConfig(LIVE)).sendAccountDeletionRequestedEmail('a@b.com', 'Ada', 30, true);
      const m = sent();
      expect(m.Subject).toBe('Your Soccernity account deletion request');
      for (const body of [m.TextBody, m.HtmlBody]) {
        expect(body).toContain('Hi Ada,');
        expect(body).toContain(
          'Your account is now closed and you have been signed out everywhere. If you change your mind, sign back in with your password within 30 days and the deletion is cancelled.',
        );
        expect(body).toContain('After 30 days');
        expect(body).toContain('[deleted user]');
        // A33-A: signing in during the wait cancels the deletion, so the email no longer says the person cannot sign in.
        expect(body).not.toContain('can no longer sign in');
        // It does not say signing in is the only way to cancel, name a date or mention two-factor.
        expect(body).not.toMatch(/only way/i);
        expect(body).not.toMatch(/\b(on|by|until)\s+\d{1,2}\s+[A-Z][a-z]+/);
        expect(body).not.toMatch(/two-factor|2fa/i);
        expect(body).not.toMatch(/permanently/i);
        expect(body).not.toMatch(/unsubscribe/i);
        expect(body).not.toMatch(/https?:\/\//);
      }
    });

    it('takes the number of days from graceDays in both places, not a fixed 30', async () => {
      await new RegistrationEmailService(buildConfig(LIVE)).sendAccountDeletionRequestedEmail('a@b.com', 'Ada', 14, true);
      const m = sent();
      for (const body of [m.TextBody, m.HtmlBody]) {
        expect(body).toContain('sign back in with your password within 14 days and the deletion is cancelled.');
        expect(body).toContain('After 14 days');
        expect(body).not.toContain('30 days');
      }
    });
  });

  describe('account deletion requested by someone who cannot cancel by signing in', () => {
    it('leaves the sign-in line out and adds nothing in its place', async () => {
      const service = new RegistrationEmailService(buildConfig(LIVE));
      await service.sendAccountDeletionRequestedEmail('a@b.com', 'Ada', 30, false);
      const m = sent();
      for (const body of [m.TextBody, m.HtmlBody]) {
        expect(body).not.toMatch(/change your mind|sign back in|cancel/i);
        expect(body).toContain('After 30 days');
      }
      expect(m.TextBody).toContain('you have been signed out everywhere.\n\nAfter 30 days your account is anonymised.');
    });
  });

  describe('account deletion cancelled (A33-A)', () => {
    it('says the deletion is cancelled, carries the forgot-password link and only the first name', async () => {
      await new RegistrationEmailService(buildConfig(LIVE)).sendAccountDeletionCancelledEmail('a@b.com', 'Ada');
      expect(mockSendEmail).toHaveBeenCalledTimes(1);
      const m = sent();
      expect(m.To).toBe('a@b.com');
      expect(m.Subject).toBe('Your Soccernity account deletion was cancelled');
      for (const body of [m.TextBody, m.HtmlBody]) {
        expect(body).toContain('Hi Ada,');
        expect(body).toContain(
          'You signed in to your Soccernity account while it was waiting to be deleted, so the deletion is cancelled. Your account and everything in it are as you left them.',
        );
        expect(body).toContain("If this wasn't you, reset your password now");
        expect(body).toContain('https://app.soccernity.com/forgot-password');
        expect(body).toContain('support@soccernity.com');
        expect(body).not.toMatch(/token/i);
        expect(body).not.toMatch(/unsubscribe/i);
      }
      // The only address in either body is the forgot-password page: no sign-in link, no account id, no address of the person.
      expect((m.TextBody.match(/https:\/\/\S+/g) ?? [])).toEqual(['https://app.soccernity.com/forgot-password']);
      expect(m.TextBody).not.toContain('a@b.com');
      expect(m.HtmlBody).not.toContain('a@b.com');
    });

    it('escapes the name in the HTML body', async () => {
      await new RegistrationEmailService(buildConfig(LIVE)).sendAccountDeletionCancelledEmail('a@b.com', '<b>Ada</b>');
      expect(sent().HtmlBody).toContain('Hi &lt;b&gt;Ada&lt;/b&gt;,');
    });

    it('sends nothing, and logs an error, when the web address is not usable (no email with a dead link)', async () => {
      const error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
      await new RegistrationEmailService(buildConfig({ ...LIVE, WEB_APP_BASE_URL: undefined })).sendAccountDeletionCancelledEmail('a@b.com', 'Ada');
      expect(mockSendEmail).not.toHaveBeenCalled();
      expect(error).toHaveBeenCalled();
      error.mockRestore();
    });

    it('does not throw when the provider fails, and writes no address or name to the log', async () => {
      mockSendEmail.mockRejectedValueOnce(new Error('postmark down'));
      const error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
      const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
      const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
      await expect(
        new RegistrationEmailService(buildConfig(LIVE)).sendAccountDeletionCancelledEmail('secret.person@b.com', 'Zed'),
      ).resolves.toBeUndefined();
      const lines = [...error.mock.calls, ...log.mock.calls, ...warn.mock.calls].map((c) => String(c[0]));
      expect(lines.join(' ')).not.toMatch(/secret\.person|Zed/);
      error.mockRestore();
      log.mockRestore();
      warn.mockRestore();
    });
  });

  it('account deactivated (#1064): says how to come back, carries the forgot-password link and logs nothing personal', async () => {
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    await new RegistrationEmailService(buildConfig(LIVE)).sendAccountDeactivatedEmail('a@b.com', 'Ada');
    const m = sent();
    expect(m.To).toBe('a@b.com');
    expect(m.Subject).toBe('Your Soccernity account was deactivated');
    for (const body of [m.TextBody, m.HtmlBody]) {
      expect(body).toContain('Hi Ada,');
      expect(body).toContain('choose Activate account');
      expect(body).toContain('/forgot-password');
    }
    expect(log.mock.calls.map((c) => String(c[0])).join(' ')).not.toMatch(/a@b\.com|Ada/);
    log.mockRestore();
  });

  it('escapes a name in the HTML body', async () => {
    await new RegistrationEmailService(buildConfig(LIVE)).sendPasswordChangedEmail('a@b.com', '<b>Ada</b>');
    expect(sent().HtmlBody).toContain('Hi &lt;b&gt;Ada&lt;/b&gt;,');
  });

  it('does not throw when the provider fails (fire-and-log)', async () => {
    mockSendEmail.mockRejectedValueOnce(new Error('postmark down'));
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    await expect(new RegistrationEmailService(buildConfig(LIVE)).sendPasswordChangedEmail('a@b.com', 'Ada')).resolves.toBeUndefined();
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});
