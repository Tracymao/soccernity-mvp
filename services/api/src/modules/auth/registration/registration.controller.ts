import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthRateLimit } from '../rate-limit/auth-rate-limit.decorator';
import { AuthLimit } from '../rate-limit/auth-limits/auth-limits.interceptor';
import { RegisterDto } from './dto/register.dto';
import { ResendVerificationDto } from './dto/resend-verification.dto';
import { VerifyEmailDto } from './dto/verify-email.dto';
import {
  RESEND_VERIFICATION_GENERIC_MESSAGE,
  ResendVerificationService,
} from './email-verification/resend-verification.service';
import { RegistrationService } from './registration.service';
import { SkipGlobalWriteLimit } from '../../../rate-limit/global-rate-limit.decorators';

// Build Plan Section 4.1 (Auth Service): POST /auth/register and
// POST /auth/verify-email. POST /auth/guardian-consent (also listed in
// Section 4.1) is a distinct, guardian-facing endpoint — out of this PR's
// scope; the Guardian row and its consentToken this controller creates
// are consumed by that endpoint, built in PR B5 — see
// ../guardian-consent/guardian-consent.controller.ts.
//
// ValidationPipe is applied at the controller level (not globally in
// main.ts) so this PR doesn't contend with B3/B4/B6's parallel auth PRs
// over a shared main.ts edit — see this PR's report for the same
// reasoning CLAUDE.md/the task brief applies to app.module.ts.
// The one answer to POST /auth/register once the request is valid.
export const REGISTER_ACCEPTED_MESSAGE = 'Check your email to finish creating your account.';

@Controller('auth')
@UsePipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }))
export class RegistrationController {
  constructor(
    private readonly registrationService: RegistrationService,
    private readonly resendVerificationService: ResendVerificationService,
  ) {}

  // security/auth-limits-shared-networks: 30 per 10 minutes per IP (a class signing up together), replacing
  // the shared 5-per-60s auth throttler on this route only; resend-verification-email below keeps it.
  //
  // W2-A: asking to sign up does not create an account and does not sign anyone in. The answer is the same 202 and
  // the same words whether or not the address already has an account; the email (a confirmation link, or a notice that
  // an account exists) is sent after this response has been written. The account is created when the link is used
  // (POST /auth/verify-email).
  @Post('register')
  @SkipGlobalWriteLimit()
  @AuthLimit('signup')
  @HttpCode(HttpStatus.ACCEPTED)
  async register(@Body() dto: RegisterDto, @Req() req: Request): Promise<{ message: string }> {
    // req.ip is read here and passed on for one transient GeoLite2 lookup. It
    // is deliberately not stored or logged anywhere (B-024, Decision Log #368).
    await this.registrationService.register(dto, req.ip);
    return { message: REGISTER_ACCEPTED_MESSAGE };
  }

  // Decision Log #38: `guardianConsentStatus` is additive alongside the
  // pre-existing `verified`/`userId` fields, not a replacement for either
  // — see RegistrationService.VerifyEmailResult's own comment for the
  // full shape/value reasoning. This lets a minor's own frontend
  // (VerifyEmailPage.tsx) tell a fully-verified user apart from a
  // verified-but-still-restricted-pending one without a second
  // round-trip to GET /auth/guardian-consent/status.
  //
  // W2-A: a link from a sign-up confirmation email creates the account (already verified) and answers
  // { verified: true, nextStep: 'sign_in' } with no tokens and no user id: the person signs in next. An unknown, used or
  // expired link, and one whose address got an account in the meantime, all answer the same 400. A link for an
  // existing, not yet verified account (older sign-ups) still marks it verified as before.
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  async verifyEmail(@Body() dto: VerifyEmailDto) {
    const confirmed = await this.registrationService.confirmSignup(dto.token);
    if (confirmed) {
      // CH-H58: `clubUnavailable` is true when the club picked at sign-up was disabled before the link was opened (the
      // account was made without it); the page then says so. A boolean only.
      return { verified: true, nextStep: 'sign_in' as const, clubUnavailable: confirmed.clubUnavailable };
    }
    const { userId, guardianConsentStatus } = await this.registrationService.verifyEmail(dto.token);
    return { verified: true, userId, guardianConsentStatus };
  }

  // B-128 (Decision Log #406 item 3, #37): send a fresh verification link.
  // Unauthenticated, keyed by email, per-IP throttled by @AuthRateLimit() and
  // per-account capped inside the service. ONE response for every outcome (no
  // such account, already verified, closed account, over the cap), so the route
  // cannot be used to find out which addresses are registered.
  @Post('resend-verification-email')
  @SkipGlobalWriteLimit()
  @AuthRateLimit()
  @HttpCode(HttpStatus.OK)
  async resendVerificationEmail(@Body() dto: ResendVerificationDto): Promise<{ message: string }> {
    await this.resendVerificationService.resend(dto.email);
    return { message: RESEND_VERIFICATION_GENERIC_MESSAGE };
  }
}
