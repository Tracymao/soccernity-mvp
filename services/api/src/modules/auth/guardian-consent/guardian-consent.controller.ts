import { Body, Controller, Get, Headers, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { classifyDeviceType } from './device-type.util';
import { CurrentUser } from '../guards/current-user.decorator';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { AccessTokenPayload } from '../token/token.types';
import { AuthRateLimit } from '../rate-limit/auth-rate-limit.decorator';
import { CardVerificationDto } from './dto/card-verification.dto';
import { ChangeGuardianEmailDto } from './dto/change-guardian-email.dto';
import { GuardianCardVerificationService } from './guardian-card-verification.service';
import { DeclineGuardianConsentDto } from './dto/decline-guardian-consent.dto';
import { GuardianConsentDto } from './dto/guardian-consent.dto';
import { ReportIncorrectDetailsDto } from './dto/report-incorrect-details.dto';
import { RequestConsentWithdrawalDto } from './dto/request-consent-withdrawal.dto';
import { ResendGuardianConsentDto } from './dto/resend-guardian-consent.dto';
import { WithdrawGuardianConsentDto } from './dto/withdraw-guardian-consent.dto';
import { buildStoredGuardianRelationship } from '../registration/constants/guardian-relationship.util';
import { GuardianConsentService, GuardianConsentStatusResponse } from './guardian-consent.service';
import { GuardianEmailChangeLimiter } from './guardian-email-change.limiter';
import { GuardianWithdrawalRateLimit } from './guardian-withdrawal-throttle';
import { SkipGlobalWriteLimit } from '../../../rate-limit/global-rate-limit.decorators';
import { NoStore } from '../../../http-cache/no-store.interceptor';
import { runInBackground } from './run-in-background.util';

// Build Plan Section 4.1 (Auth Service): POST /auth/guardian-consent.
// No JwtAuthGuard here (unlike /users/* — see users/README.md) — the
// guardian confirming consent is not a Soccernity account holder at
// all; Guardian.consentToken (a server-issued, unguessable UUID) is
// itself the credential, the same trust model /auth/reset-password
// uses for its own token.
//
// Out of scope for this PR: the guardian-facing web page (Section 8.3
// step 4's "plain-language explanation of data collected, with an
// 'I consent' action") that would actually call this endpoint. That's
// a frontend concern for a separate PR — this endpoint is the API
// contract it will call, mirroring how registration.controller.ts
// flagged this same endpoint as out of scope for PR B2.
//
// sprint-1/guardian-consent-decline-withdraw-expiry added the decline and
// two-step withdrawal routes below under exactly the same scoping: API
// contract only. No guardian-facing page for "I do not consent" or
// "withdraw my consent" is built here either — and note that
// apps/web's GuardianConsentConfirmPage.tsx currently models the Figma
// frame's "I do not consent" button as "take no action, with an
// acknowledgement message", precisely BECAUSE no decline endpoint
// existed. That page can now be wired to a real action; doing so is the
// separate frontend ticket.
// W1-C: every route here carries or changes a child's consent state, so none of it may be cached (@NoStore()).
@NoStore()
@Controller('auth')
export class GuardianConsentController {
  constructor(
    private readonly guardianConsentService: GuardianConsentService,
    private readonly cardVerification: GuardianCardVerificationService,
    private readonly emailChangeLimiter: GuardianEmailChangeLimiter,
  ) {}

  @Post('guardian-consent')
  @HttpCode(HttpStatus.OK)
  async confirm(
    @Body() dto: GuardianConsentDto,
    @Headers('user-agent') userAgent?: string,
  ): Promise<{ message: string }> {
    await this.guardianConsentService.confirmConsent(dto.consentToken, classifyDeviceType(userAgent));
    return { message: 'Guardian consent confirmed.' };
  }

  // sprint-1/coppa-card-verification -- three token-credentialed routes
  // (same trust model as confirm()) for the under-13 US card step. None
  // accept card data: the browser talks to Stripe directly.
  @SkipGlobalWriteLimit()
  @AuthRateLimit()
  @Post('guardian-consent/verification')
  @HttpCode(HttpStatus.OK)
  verification(@Body() dto: CardVerificationDto) {
    return this.cardVerification.getRequirements(dto.consentToken);
  }

  @SkipGlobalWriteLimit()
  @AuthRateLimit()
  @Post('guardian-consent/card/intent')
  @HttpCode(HttpStatus.OK)
  cardIntent(@Body() dto: CardVerificationDto) {
    return this.cardVerification.createIntent(dto.consentToken);
  }

  @SkipGlobalWriteLimit()
  @AuthRateLimit()
  @Post('guardian-consent/card/complete')
  @HttpCode(HttpStatus.OK)
  cardComplete(@Body() dto: CardVerificationDto) {
    return this.cardVerification.complete(dto.consentToken);
  }

  // DPIA finding R5's re-send path. Rate-limited — an unlimited resend
  // endpoint targeting an arbitrary email address is a spam vector
  // against a guardian's inbox, same class of concern
  // password-reset/password-reset.controller.ts's forgotPassword()
  // already rate-limits. Always the same generic response regardless of
  // whether the email matched a real, pending-consent minor account —
  // see resendConsent()'s own comment for the full non-enumeration
  // reasoning.
  @SkipGlobalWriteLimit()
  @AuthRateLimit()
  @Post('guardian-consent/resend')
  @HttpCode(HttpStatus.OK)
  // W1-C: ANONYMOUS, so it only ever acts on a request that is still pending, never replaces a live link and is
  // limited in how many emails it can cause (GuardianLinkBudget). It answers BEFORE doing anything (runInBackground),
  // so the status, the body and the time are the same whoever the email belongs to and whatever state they are in.
  async resend(@Body() dto: ResendGuardianConsentDto): Promise<{ message: string }> {
    const email = dto.email;
    runInBackground('guardian-consent-resend', () => this.guardianConsentService.resendConsent(email));
    return { message: 'If that account has a guardian consent request pending, a new email has been sent.' };
  }

  // CH-H58: the signed-in minor's "Resend approval request". Always sends a fresh link to the guardian email on file
  // for a request that is still pending (the old link stops working); the anonymous resend above stays silent by
  // design and is untouched. JwtAuthGuard ONLY (a restricted-pending minor is exactly who this is for), caller = the
  // JWT's `sub`, no body. 404 no guardian flow, 409 not pending, 429 over the per-address email budget.
  @SkipGlobalWriteLimit()
  @AuthRateLimit()
  @UseGuards(JwtAuthGuard)
  @Post('guardian-consent/resend-request')
  @HttpCode(HttpStatus.OK)
  async resendRequest(@CurrentUser() user: AccessTokenPayload): Promise<{ message: string }> {
    await this.guardianConsentService.resendConsentForMinor(user.sub);
    return { message: 'A fresh approval request has been emailed to your guardian.' };
  }

  // W1-C: reopening a request the guardian DECLINED (decline 1 or 2) needs the signed-in minor. The anonymous resend
  // above no longer does it, because the minor's email alone is not proof of being the minor. JwtAuthGuard ONLY, like
  // change-guardian-email: a restricted-pending minor is exactly who this is for. The caller is the JWT's `sub`; there
  // is no body.
  @SkipGlobalWriteLimit()
  @AuthRateLimit()
  @UseGuards(JwtAuthGuard)
  @Post('guardian-consent/reopen')
  @HttpCode(HttpStatus.OK)
  async reopen(@CurrentUser() user: AccessTokenPayload): Promise<{ message: string }> {
    await this.guardianConsentService.reopenConsent(user.sub);
    return { message: 'Your request has been reopened and a new email has been sent to your guardian.' };
  }

  // safeguarding/guardian-email-change-endpoint (Decision Log #60/#365) —
  // the MINOR corrects the guardian's email while consent is pending, which
  // restarts the consent flow against the new address. JwtAuthGuard ONLY,
  // NOT GuardianConsentGuard, for the same reason GET .../status is: a
  // restricted-pending minor is exactly who this is for. Rate-limited
  // because it makes the platform send email to an address the caller
  // chooses (the same spam-vector class resend() carries). That per-IP
  // throttle is backed by a per-MINOR cap (GuardianEmailChangeLimiter) on how
  // many changes may succeed per 24h, since an IP is a poor proxy for "one
  // account".
  @SkipGlobalWriteLimit()
  @AuthRateLimit()
  @UseGuards(JwtAuthGuard)
  @Post('guardian-consent/change-guardian-email')
  @HttpCode(HttpStatus.OK)
  async changeGuardianEmail(
    @CurrentUser() user: AccessTokenPayload,
    @Body() dto: ChangeGuardianEmailDto,
  ): Promise<{ message: string }> {
    await this.emailChangeLimiter.run(user.sub, () =>
      this.guardianConsentService.changeGuardianEmail(user.sub, {
        name: dto.name,
        email: dto.email,
        // CH-H41: `Other: <text>` when the minor typed their own relationship.
        relationship: buildStoredGuardianRelationship(dto.relationship, dto.relationshipOther),
      }),
    );
    return { message: 'Guardian email updated. A new consent request has been sent to the new address.' };
  }

  // sprint-1/guardian-consent-decline-withdraw-expiry — the guardian says
  // NO. No guard, same trust model as confirm() above: the consent token
  // is the credential. Rate-limited even though confirm() is not, and
  // deliberately so — brute-forcing a v4 UUID is infeasible either way,
  // but the CONSEQUENCE here is destructive (the minor's account is
  // closed and scheduled for deletion), so this gets the same throttle
  // every other destructive/credential-adjacent auth route in this
  // codebase carries. A real guardian clicking a link once is nowhere
  // near the limit.
  @SkipGlobalWriteLimit()
  @AuthRateLimit()
  @Post('guardian-consent/decline')
  @HttpCode(HttpStatus.OK)
  async decline(@Body() dto: DeclineGuardianConsentDto): Promise<{ message: string }> {
    await this.guardianConsentService.declineConsent(dto.consentToken);
    return { message: 'Guardian consent declined.' };
  }

  // B-029 (Decision Log #372) -- "Report incorrect details". No guard, same
  // trust model as confirm()/decline(): the consent token is the credential.
  // Rate-limited because it writes a flag that holds the minor's approval, so
  // it must not be spammable by someone who only guessed at tokens.
  @SkipGlobalWriteLimit()
  @AuthRateLimit()
  @Post('guardian-consent/report-incorrect-details')
  @HttpCode(HttpStatus.OK)
  async reportIncorrectDetails(@Body() dto: ReportIncorrectDetailsDto): Promise<{ message: string }> {
    await this.guardianConsentService.reportIncorrectDetails(dto.consentToken);
    return { message: 'Thank you. Support will review the details and contact you.' };
  }

  // sprint-1/guardian-consent-decline-withdraw-expiry — step 1 of 2 for a
  // guardian TAKING BACK consent they previously gave. Structurally a
  // twin of resend() above: same minor's-email input, same rate limit,
  // same deliberately generic response whether or not anything matched,
  // and for the same non-enumeration reasons. The withdrawal link itself
  // only ever goes to Guardian.email, so this endpoint reveals nothing
  // and grants nothing to a caller who guessed an address.
  //
  // B-112 (Decision Log #414 item 1): the response is ONE fixed message for every
  // outcome -- unknown address, a user with no guardian, a pending or declined
  // request, a confirmed one -- and a throttled caller gets the equally fixed
  // 'Too many attempts'. Throttle: 5 per 15 minutes, held in configuration
  // (guardian-withdrawal-throttle.ts); it replaces the shared @AuthRateLimit().
  @SkipGlobalWriteLimit()
  @GuardianWithdrawalRateLimit()
  @Post('guardian-consent/withdraw/request')
  @HttpCode(HttpStatus.OK)
  async requestWithdrawal(@Body() dto: RequestConsentWithdrawalDto): Promise<{ message: string }> {
    // W1-C: answered before any lookup or send, so nothing about the account can show in the response or its timing.
    const email = dto.email;
    runInBackground('guardian-withdrawal-request', () => this.guardianConsentService.requestWithdrawal(email));
    return {
      message:
        'If that account has confirmed guardian consent, a withdrawal link has been sent to the guardian.',
    };
  }

  // sprint-1/guardian-consent-decline-withdraw-expiry — step 2 of 2.
  // Consumes the single-use Guardian.withdrawalToken from that email and
  // closes the account. Same destructive-consequence reasoning as
  // decline() for the rate limit. B-112: same dedicated 5-per-15-minutes throttle
  // as the request route above (counted separately per route).
  @SkipGlobalWriteLimit()
  @GuardianWithdrawalRateLimit()
  @Post('guardian-consent/withdraw')
  @HttpCode(HttpStatus.OK)
  async withdraw(@Body() dto: WithdrawGuardianConsentDto): Promise<{ message: string }> {
    await this.guardianConsentService.withdrawConsent(dto.withdrawalToken);
    return { message: 'Guardian consent withdrawn.' };
  }

  // Sprint 1 / sprint-1/f5-f6-missing-endpoints — GET /auth/guardian-consent/status.
  // JwtAuthGuard ONLY, deliberately NOT GuardianConsentGuard — this is the
  // route a restricted-pending minor uses to check WHY they're
  // restricted, so it cannot itself be gated behind the guard that
  // enforces the restriction (see guardian-consent.service.ts's
  // getConsentStatus() and auth/README.md for the full reasoning).
  // `:sub` (the caller's own id, off the verified JWT) is always what's
  // looked up — there is no path param, so this can never be used to read
  // another user's guardian-consent state.
  @UseGuards(JwtAuthGuard)
  @Get('guardian-consent/status')
  async status(@CurrentUser() user: AccessTokenPayload): Promise<GuardianConsentStatusResponse> {
    return this.guardianConsentService.getConsentStatus(user.sub);
  }
}
