import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ConfigService } from '@nestjs/config';
import { RegistrationEmailService } from '../auth/registration/email/registration-email.service';

// TRN-3D1, stage 5. The guardian's email and the page must use the SAME word for the button that says no. The page's
// button reads "Decline"; the email used to say "I do not approve". Same meaning, one word. There is no adult-player
// consent email (the adult answers on their own signed-in screen), and the guardian's confirmation and withdrawal
// emails name no button of the page's, so there is nothing to compare there beyond the words below.

const mockSendEmail = jest.fn();
jest.mock('postmark', () => ({ ServerClient: jest.fn().mockImplementation(() => ({ sendEmail: mockSendEmail })) }));
const values: Record<string, string> = {
  EMAIL_PROVIDER_API_KEY: 'test-key',
  POSTMARK_FROM_EMAIL: 'no-reply@soccernity.com',
  WEB_APP_BASE_URL: 'https://app.soccernity.com',
};
const config = { get: (key: string) => values[key] } as unknown as ConfigService;
const mail = { childName: '@kid_one', tournamentName: 'Youth Cup', teamName: 'Invented FC' };

const PAGE = readFileSync(join(__dirname, '..', '..', '..', '..', '..', 'apps', 'web', 'src', 'pages', 'grassroots', 'tournaments', 'GuardianTournamentConsentPage.tsx'), 'utf8');

describe('the guardian consent email and page say the same thing for "no"', () => {
  beforeEach(() => mockSendEmail.mockReset().mockResolvedValue({ MessageID: 'm' }));

  it('the email tells the guardian to choose "Decline" (text and HTML), and the page button is labelled Decline', async () => {
    await new RegistrationEmailService(config).sendTournamentGuardianConsentEmail('p@example.test', 'player.secret', mail);
    const sent = mockSendEmail.mock.calls[0][0];
    expect(sent.TextBody).toContain('choose "Decline" on the page');
    expect(sent.HtmlBody).toContain('choose "Decline" on the page');
    for (const body of [sent.TextBody, sent.HtmlBody]) expect(body).not.toMatch(/I do not approve/i);
    // The page's own button (the web string is a literal in the component, not a shared constant).
    expect(PAGE).toMatch(/>\s*Decline\s*</);
  });

  it('the rest of the sentence is unchanged: the link works 14 days, nothing changes unless the guardian approves', async () => {
    await new RegistrationEmailService(config).sendTournamentGuardianConsentEmail('p@example.test', 'player.secret', mail);
    expect(mockSendEmail.mock.calls[0][0].TextBody).toContain(
      'The link works for 14 days. Nothing changes unless you approve. If you did not expect this, choose "Decline" on the page, or ignore this email.',
    );
  });

  it('the confirmation and withdrawal emails never use the old wording either', async () => {
    const service = new RegistrationEmailService(config);
    await service.sendTournamentConsentGivenEmail('p@example.test', 'player.secret', mail);
    await service.sendTournamentConsentWithdrawnEmail('p@example.test', mail);
    for (const [msg] of mockSendEmail.mock.calls) {
      expect(msg.TextBody).not.toMatch(/I do not approve/i);
      expect(msg.HtmlBody).not.toMatch(/I do not approve/i);
    }
  });
});
