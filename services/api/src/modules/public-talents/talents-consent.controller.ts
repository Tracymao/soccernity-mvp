import { Body, Controller, Get, Headers, HttpCode, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { SkipGlobalWriteLimit } from '../../rate-limit/global-rate-limit.decorators';
import { CurrentUser } from '../auth/guards/current-user.decorator';
import { EmailVerifiedGuard } from '../auth/guards/email-verified.guard';
import { GuardianConsentGuard } from '../auth/guards/guardian-consent.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthRateLimit } from '../auth/rate-limit/auth-rate-limit.decorator';
import { AccessTokenPayload } from '../auth/token/token.types';
import { GUARDIAN_LINK_TOKEN_HEADER, guardianLinkToken } from '../guardian-consent-history/link-token.util';
import { GuardianFeatureDecisionDto, SetFeatureOnHomeDto } from './dto/talents.dto';
import { TalentsConsentService } from './talents-consent.service';
import { NoStore } from '../../http-cache/no-store.interceptor';

export const GUARDIAN_FEATURE_RATE_LIMIT = { limit: 20, windowMs: 60_000 };

// The author's opt-in (Decision Log #649). Turning it ON needs an active, verified
// account; turning it OFF needs only a sign-in, so it can always be withdrawn.
@Controller('posts/:postId/feature-on-home')
export class FeatureOnHomeController {
  constructor(private readonly consent: TalentsConsentService) {}

  @Get()
  @UseGuards(JwtAuthGuard)
  state(@CurrentUser() user: AccessTokenPayload, @Param('postId') postId: string) {
    return this.consent.state(user.sub, postId);
  }

  @Put()
  @UseGuards(JwtAuthGuard, GuardianConsentGuard, EmailVerifiedGuard)
  enable(@CurrentUser() user: AccessTokenPayload, @Param('postId') postId: string, @Body() body: SetFeatureOnHomeDto) {
    return this.consent.set(user.sub, postId, body.enabled);
  }

  @Post('withdraw')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  withdraw(@CurrentUser() user: AccessTokenPayload, @Param('postId') postId: string) {
    return this.consent.set(user.sub, postId, false);
  }
}

// The guardian's link. No account: the single-purpose token is the authority.
@Controller('public/talents/guardian-feature')
export class GuardianFeatureController {
  constructor(private readonly consent: TalentsConsentService) {}

  @SkipGlobalWriteLimit()
  @AuthRateLimit(GUARDIAN_FEATURE_RATE_LIMIT)
  @Get()
  // W1-C: the answer names the child and the clip for whoever holds the link; no browser, proxy or CDN may keep it.
  @NoStore()
  view(@Headers(GUARDIAN_LINK_TOKEN_HEADER) header: string | undefined, @Query('token') token: string) {
    return this.consent.guardianView(guardianLinkToken(header, token));
  }

  @SkipGlobalWriteLimit()
  @AuthRateLimit(GUARDIAN_FEATURE_RATE_LIMIT)
  @Post()
  @HttpCode(200)
  decide(@Body() body: GuardianFeatureDecisionDto) {
    return this.consent.guardianDecide(body.token, body.decision);
  }
}
