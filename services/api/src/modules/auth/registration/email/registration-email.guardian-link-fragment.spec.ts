import type { ConfigService } from '@nestjs/config';
import { RegistrationEmailService } from './registration-email.service';

// The four guardian links for a team, a tournament and a featured clip carry their token after "#" (the URL fragment), the
// same as the account-level guardian links: a fragment is never sent to a server, so it cannot reach a request log or a
// Referer header. The pages read it from the fragment, or from ?token= for links already sent.

const mockSendEmail = jest.fn();
jest.mock('postmark', () => ({ ServerClient: jest.fn().mockImplementation(() => ({ sendEmail: mockSendEmail })) }));
const values: Record<string, string> = {
  EMAIL_PROVIDER_API_KEY: 'test-key',
  POSTMARK_FROM_EMAIL: 'no-reply@soccernity.com',
  WEB_APP_BASE_URL: 'https://app.soccernity.com',
};
const config = { get: (key: string) => values[key] } as unknown as ConfigService;
const service = () => new RegistrationEmailService(config);
const tournament = { childName: '@kid_one', tournamentName: 'Youth Cup', teamName: 'Invented FC' };

describe('guardian links in emails put the token in the fragment', () => {
  beforeEach(() => mockSendEmail.mockReset().mockResolvedValue({ MessageID: 'm' }));

  const sent = () => mockSendEmail.mock.calls[0][0] as { TextBody: string; HtmlBody: string };
  const links: Array<[string, string, () => Promise<void>]> = [
    ['the tournament consent request', 'https://app.soccernity.com/guardian-consent/tournament#token=player.secret', () => service().sendTournamentGuardianConsentEmail('p@example.test', 'player.secret', tournament)],
    ['the tournament withdraw link', 'https://app.soccernity.com/guardian-consent/tournament/withdraw#token=player.secret', () => service().sendTournamentConsentGivenEmail('p@example.test', 'player.secret', tournament)],
    ['the tournament withdraw link, sent again', 'https://app.soccernity.com/guardian-consent/tournament/withdraw#token=player.secret', () => service().sendTournamentWithdrawLinkEmail('p@example.test', 'player.secret', tournament).then(() => undefined)],
    ['the roster request', 'https://app.soccernity.com/guardian-consent/team#token=row.secret', () => service().sendGuardianRosterRequestEmail('p@example.test', 'row.secret', { minorDisplayName: '@kid_one', teamName: 'Invented FC', teamCity: 'Sample City', organiserName: '@org' })],
    ['the featured clip request', 'https://app.soccernity.com/guardian-consent/feature#token=post.secret', () => service().sendGuardianFeatureRequestEmail('p@example.test', '@kid_one', 'post.secret')],
  ];

  it.each(links)('%s', async (_name, link, send) => {
    await send();
    for (const body of [sent().TextBody, sent().HtmlBody]) {
      expect(body).toContain(link);
      expect(body).not.toContain('?token=');
    }
  });
});
