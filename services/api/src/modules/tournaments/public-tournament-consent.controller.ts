import { Body, Controller, Get, Headers, HttpCode, Post, Query } from '@nestjs/common';
import { NoStore } from '../../http-cache/no-store.interceptor';
import { SkipGlobalWriteLimit } from '../../rate-limit/global-rate-limit.decorators';
import { AuthRateLimit } from '../auth/rate-limit/auth-rate-limit.decorator';
import { GUARDIAN_LINK_TOKEN_HEADER, guardianLinkToken } from '../guardian-consent-history/link-token.util';
import { ConsentTokenDto, GuardianApproveDto } from './dto/tournament-player.dto';
import { TournamentConsentService } from './tournament-consent.service';
import { TOURNAMENT_CONSENT_RATE_LIMIT } from './tournament-player.constants';

// TRN-3A. The guardian's pages. NO account and NO sign-in: the single-use token emailed to the guardian is the authority
// (the same trust model as the roster link, GuardianRosterController). Limited to 20 per minute per client IP. Every
// token that does not work gets the same 404. Opening the link (GET) changes nothing; only a POST does. The two reads take
// the token in the X-Consent-Token header (the page reads it from the link's fragment) and still accept ?token= for links
// already sent.
@Controller('public/tournament-consent')
export class PublicTournamentConsentController {
  constructor(private readonly consent: TournamentConsentService) {}

  @SkipGlobalWriteLimit()
  @AuthRateLimit(TOURNAMENT_CONSENT_RATE_LIMIT)
  @Get()
  // TRN-4G: never cached. The answer names the child's username, the team and the tournament for whoever holds the link, and the
  // link's token is in the URL, so no browser, proxy or service worker may keep either (same as the withdraw read below).
  // W1-C: the shared @NoStore() sets it on EVERY outcome, a 404 included (the old @Header only applied on success).
  @NoStore()
  view(@Headers(GUARDIAN_LINK_TOKEN_HEADER) header: string | undefined, @Query('token') token: string) {
    return this.consent.guardianView(guardianLinkToken(header, token));
  }

  @SkipGlobalWriteLimit()
  @AuthRateLimit(TOURNAMENT_CONSENT_RATE_LIMIT)
  @Post('approve')
  @HttpCode(200)
  approve(@Body() dto: GuardianApproveDto) {
    return this.consent.guardianApprove(dto);
  }

  @SkipGlobalWriteLimit()
  @AuthRateLimit(TOURNAMENT_CONSENT_RATE_LIMIT)
  @Post('decline')
  @HttpCode(200)
  decline(@Body() dto: ConsentTokenDto) {
    return this.consent.guardianDecline(dto.token);
  }

  // TRN-3D1: opening the persistent withdraw link. Reads only: names the child and the tournament so the page can say
  // what is being withdrawn. Never cached.
  @SkipGlobalWriteLimit()
  @AuthRateLimit(TOURNAMENT_CONSENT_RATE_LIMIT)
  @Get('withdraw')
  @NoStore()
  viewWithdraw(@Headers(GUARDIAN_LINK_TOKEN_HEADER) header: string | undefined, @Query('token') token: string) {
    return this.consent.guardianWithdrawView(guardianLinkToken(header, token));
  }

  // The guardian's separate, persistent link: withdraws an approval that was given.
  @SkipGlobalWriteLimit()
  @AuthRateLimit(TOURNAMENT_CONSENT_RATE_LIMIT)
  @Post('withdraw')
  @HttpCode(200)
  withdraw(@Body() dto: ConsentTokenDto) {
    return this.consent.guardianWithdraw(dto.token);
  }
}
