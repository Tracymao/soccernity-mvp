import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PrismaModule } from '../../prisma/prisma.module';
import { RedisModule } from '../../redis/redis.module';
import { GuardianConsentGuard } from './guards/guardian-consent.guard';
import { Under16RestrictionGuard } from './guards/under-16-restriction.guard';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from './guards/optional-jwt-auth.guard';
import { PasswordService } from './password/password.service';
import { AuthRateLimitModule } from './rate-limit/rate-limit.module';
import { AuthLimitsModule } from './rate-limit/auth-limits/auth-limits.module';
import { JWT_VERIFY_OPTIONS, USER_JWT_SIGN_OPTIONS } from './token/jwt-claims';
import { AccountStatusGate } from './token/account-status.gate';
import { RefreshTokenStore } from './token/refresh-token.store';
import { TokenService } from './token/token.service';

// Sprint 1 / PR B1 — auth infrastructure only (Build Plan Section 5.7).
// No controllers here on purpose: /auth/register, /auth/login, /auth/
// refresh, /auth/logout etc. (Section 4.1) are separate follow-up PRs
// (B2-B4). Import AuthFoundationModule into the AuthModule those PRs
// build, and inject PasswordService / TokenService into its controllers;
// apply @AuthRateLimit() (rate-limit/auth-rate-limit.decorator.ts) to the
// login and register handlers specifically.
//
// JWT_SECRET must be a real generated value before any deployment, not
// the .env.example placeholder (Section 5.7) — that's an ops/deploy-time
// concern (also gated on Decision Log #9, hosting), not something this
// module can enforce at build time.
//
// Sprint 1 / PR B6 (users/profile) added JwtAuthGuard here — the shared
// "must have a valid access token" guard every future protected route
// (B5's guardian-consent endpoints, B7's enforcement pass, Sprints 2+)
// should reuse. See guards/jwt-auth.guard.ts for the full usage pattern.
// Any module that needs to protect a route imports AuthFoundationModule
// to get it, the same way UsersModule does.
//
// Sprint 1 / PR B7 (restricted-pending enforcement) added
// GuardianConsentGuard here on the same precedent, plus PrismaService
// as its own dependency (no other provider in this module needed
// Prisma before now) — see guards/guardian-consent.guard.ts.
//
// sprint-4/post-view-tracking added OptionalJwtAuthGuard here on the
// same precedent — a guard that never rejects a request but attaches
// request.user when a valid token IS present, for routes (POST
// /posts/:id/view) that must stay reachable by anonymous callers. See
// guards/optional-jwt-auth.guard.ts.
@Module({
  imports: [
    PrismaModule,
    ConfigModule,
    RedisModule,
    AuthRateLimitModule,
    AuthLimitsModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET'),
        // Per-token expiresIn is set explicitly by TokenService on every
        // sign() call (access vs refresh-adjacent use), so no default
        // signOptions.expiresIn here.
        // W1-B: HS256 pinned for signing and verifying, plus the user-token issuer and audience (token/jwt-claims.ts).
        signOptions: USER_JWT_SIGN_OPTIONS,
        verifyOptions: JWT_VERIFY_OPTIONS,
      }),
    }),
  ],
  providers: [PasswordService, TokenService, RefreshTokenStore, AccountStatusGate, JwtAuthGuard, OptionalJwtAuthGuard, GuardianConsentGuard, Under16RestrictionGuard],
  exports: [AuthLimitsModule, PrismaModule, PasswordService, TokenService, RefreshTokenStore, AccountStatusGate, JwtAuthGuard, OptionalJwtAuthGuard, GuardianConsentGuard, Under16RestrictionGuard],
})
export class AuthFoundationModule {}
