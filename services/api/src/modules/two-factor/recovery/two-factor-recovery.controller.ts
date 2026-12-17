import { Body, Controller, Get, Header, HttpCode, HttpStatus, NotFoundException, Param, Post, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { SkipGlobalWriteLimit } from '../../../rate-limit/global-rate-limit.decorators';
import { AuthRateLimit } from '../../auth/rate-limit/auth-rate-limit.decorator';
import { AuthLimitExceeded } from '../../auth/rate-limit/auth-limits/auth-limits.service';
import { RecoveryCancelDto, RecoveryLinkTokenDto, RecoveryRequestDto } from './dto/recovery.dto';
import { buildWebAppLink } from '../../auth/registration/email/web-app-link.util';
import { RECOVERY_GUARDIAN_PATH, RECOVERY_CONFIRM_PATH, RECOVERY_IP_LIMIT } from './two-factor-recovery.constants';
import {
  ConfirmedRecovery,
  RecoveryLinkSummary,
  RecoveryRequestAnswer,
  TwoFactorRecoveryService,
} from './two-factor-recovery.service';

// backend/b276-two-factor-recovery (B-276; Decision Log #455, #456). USER two-factor recovery for someone who lost both
// the authenticator device and the backup codes. NO sign-in guard: the person cannot sign in, and a guardian has no
// account. Each route's credential is what it carries (email + password; a single-use link token). Open on purpose in
// write-route-guards.spec.ts, with the reason per route.
//
//   POST /auth/two-factor/recovery/request          { email, password }  -> 202 { audience: "account"|"guardian"|"no_guardian" }
//   POST /auth/two-factor/recovery/link             { token }            -> { state, kind, minor?, requestedAt? }   (no side effects)
//   GET  /auth/two-factor/recovery/link/:token                           -> 302 to the web page, token in the #fragment   (DEPRECATED, see below)
//   POST /auth/two-factor/recovery/confirm          { token }            -> { state: "waiting", executeAt, cancelToken }   (adult)
//   POST /auth/two-factor/recovery/cancel           { cancelToken }      -> { state: "cancelled" }                        (adult)
//   POST /auth/two-factor/recovery/guardian/approve { token }            -> { state: "done" }
//   POST /auth/two-factor/recovery/guardian/decline { token }            -> { state: "declined" }
//
// W1-B. A token in a URL PATH is written to every request log between the browser and this service, so no route takes one
// there any more. The emailed link opens a web page with the token in the URL fragment (`/two-factor-recovery/confirm#token=...`;
// a fragment is never sent to a server), and the page sends it in a POST body. The old GET stays for 14 days, because emails
// already sent carry links whose page (an older web bundle) still calls it: it now only redirects, to the page, with the
// token in the fragment, and never returns data.
//
// TODO(2026-12-30): delete `legacyLink` below, its test in two-factor-recovery.controller.http.spec.ts, the `GET .../link/:token`
// line in the table above and in ../README.md, and the `?token=` fallback in apps/web (pages/twoFactor/recovery/useRecoveryToken.ts). Fourteen days after the deploy that moved the
// emailed links into the fragment: the longest-lived emailed link (72 hours) is long expired by then.
//
// A rejected link action is 400 { code, state: "invalid"|"expired"|"used", message }. See ../README.md ("Recovery").
@Controller('auth/two-factor/recovery')
export class TwoFactorRecoveryController {
  constructor(
    private readonly recovery: TwoFactorRecoveryService,
    private readonly config: ConfigService,
  ) {}

  // The same answer (202, { audience: "account" }) for an unknown email, a wrong password, two-factor off and an
  // inactive account. Per-IP limit on top of the login limiter and the per-email budget the service charges.
  @SkipGlobalWriteLimit()
  @AuthRateLimit(RECOVERY_IP_LIMIT)
  @Post('request')
  @HttpCode(HttpStatus.ACCEPTED)
  async request(
    @Body() dto: RecoveryRequestDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<RecoveryRequestAnswer> {
    try {
      return await this.recovery.request(dto.email, dto.password, req.ip ?? 'unknown');
    } catch (err) {
      // Same 429 body as every throttled route, plus Retry-After (the interceptor the other limits use is not on this
      // route because the service calls the limiter itself, after the Redis check).
      if (err instanceof AuthLimitExceeded) res.header('Retry-After', String(err.retryAfterSeconds));
      throw err;
    }
  }

  // Reads a link's state. A POST, so the token travels in the body and not in any URL; it changes nothing (an email
  // scanner cannot reach it anyway: it would have to run the page's script). Not cacheable.
  @Post('link')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @Header('Referrer-Policy', 'no-referrer')
  link(@Body() dto: RecoveryLinkTokenDto): Promise<RecoveryLinkSummary> {
    return this.recovery.describeLink(dto.token);
  }

  // DEPRECATED (W1-B; remove on 2026-12-30, see the TODO above). Answers with a redirect to the web page with the token in
  // the fragment, so an old emailed link or an old cached web bundle ends up on the new flow. No data is returned, so a
  // scanner that GETs it learns nothing the page would not show. The token is still in the path of THIS request (nothing
  // can change that for a request already on its way), which is why the route is going.
  @Get('link/:token')
  async legacyLink(@Param('token') token: string, @Res() res: Response): Promise<void> {
    const summary = await this.recovery.describeLink(token);
    const path = summary.kind === 'guardian' ? RECOVERY_GUARDIAN_PATH : RECOVERY_CONFIRM_PATH;
    const target = buildWebAppLink(this.config.get<string>('WEB_APP_BASE_URL'), path, {}, { token });
    if (!target) throw new NotFoundException();
    // Set by hand: with a bare @Res() Nest does not apply @Header() decorators.
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.redirect(HttpStatus.FOUND, target);
  }

  @Post('confirm')
  @HttpCode(HttpStatus.OK)
  confirm(@Body() dto: RecoveryLinkTokenDto): Promise<ConfirmedRecovery> {
    return this.recovery.confirm(dto.token);
  }

  @Post('cancel')
  @HttpCode(HttpStatus.OK)
  cancel(@Body() dto: RecoveryCancelDto): Promise<{ state: 'cancelled' }> {
    return this.recovery.cancel(dto.cancelToken);
  }

  @Post('guardian/approve')
  @HttpCode(HttpStatus.OK)
  approve(@Body() dto: RecoveryLinkTokenDto): Promise<{ state: 'done' }> {
    return this.recovery.approve(dto.token);
  }

  @Post('guardian/decline')
  @HttpCode(HttpStatus.OK)
  decline(@Body() dto: RecoveryLinkTokenDto): Promise<{ state: 'declined' }> {
    return this.recovery.decline(dto.token);
  }
}
