import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../../prisma/prisma.service';
import { InvalidRefreshTokenError } from '../../auth/token/token.errors';
import { AdminRefreshTokenStore, ConsumedAdminRefreshToken } from './admin-refresh-token.store';
import {
  ADMIN_REFRESH_CHAIN_MAX_AGE_MS,
  ADMIN_TOKEN_AUDIENCE,
  DEFAULT_ADMIN_ACCESS_TOKEN_TTL_SECONDS,
  DEFAULT_ADMIN_REFRESH_TOKEN_TTL_DAYS,
} from './admin-token.constants';
import { AdminAccessTokenPayload, AdminAccessTokenResult, AdminTokenPair } from './admin-token.types';
import { ADMIN_JWT_SIGN_OPTIONS, ADMIN_TOKEN_ISSUER, JWT_VERIFY_OPTIONS, claimsMatch } from '../../auth/token/jwt-claims';
import {
  isIssuedBeforeRevocation,
  parseRevocationMarker,
  reportRevocationCheckFailure,
  revocationMarkerTtlMs,
  wholeSecondsNow,
} from '../../../session-revocation/session-revocation';

// ---------------------------------------------------------------------
// Decision Log #54 (Build Plan Section 9): the Admin Console needed its
// own, genuinely separate login/session path, NOT a reuse of
// services/api/src/modules/auth/token/token.service.ts's TokenService.
// This class mirrors TokenService's shape and behavior closely
// (short-lived JWT access token + rotating, revocable opaque refresh
// token, per Build Plan Section 5.7's spec — the same spec applies to
// both subject types, nothing about it is User-specific) but is a
// deliberately distinct implementation, injected with its OWN JwtService
// instance (see admin-auth-foundation.module.ts's own
// JwtModule.registerAsync, configured from ADMIN_JWT_SECRET, never
// JWT_SECRET) and its OWN AdminRefreshTokenStore (see that file's header
// comment for why the Redis-layer separation matters too).
//
// WHY GENUINELY SEPARATE, NOT A SHARED/PARAMETERIZED GENERIC:
// TokenService.verifyAccessToken() is one of this codebase's
// non-negotiables (Build Plan Section 5.7 / CLAUDE.md) — it must only
// ever accept a User-issued access token, decode it, and hand back
// { sub, role } that every JwtAuthGuard-protected route then trusts as
// "this is a real, currently-valid User." If AdminTokenService reused
// the SAME JwtService/signing secret as TokenService, then any bug that
// let a User's own `role` field ever be set to the literal string
// "admin" (schema.prisma's own comment on User.role already lists
// "admin" as a theoretically possible value, even though no endpoint in
// this codebase ever sets it — confirmed by grep) would let that User's
// perfectly ordinary access token forge a valid admin session purely by
// having a matching role string, with nothing structurally preventing
// it. Two independent, deliberate layers close that off completely:
//
// 1. ADMIN_JWT_SECRET is a wholly separate signing secret from
//    JWT_SECRET (see .env.example's own comment). A token signed by one
//    JwtService instance fails signature verification outright against
//    the other's secret — this is the actual cryptographic proof of
//    isolation, not a convention that relies on every future caller
//    remembering to check a claim correctly.
// 2. AdminAccessTokenPayload carries an `aud: "admin-console"`
//    discriminator claim (admin-token.constants.ts), checked explicitly
//    below, as a second, defense-in-depth layer on top of #1 — e.g. in
//    case ADMIN_JWT_SECRET and JWT_SECRET were ever accidentally set to
//    the same value in some future misconfigured environment.
//
// This is proven, not just argued, in
// admin-auth-isolation.e2e-spec.ts — see services/api/test/README.md's
// matching entry: a real User access token is confirmed to fail
// AdminJwtAuthGuard, and a real admin access token is confirmed to fail
// the User-facing JwtAuthGuard, against a genuinely bootstrapped app with
// both real JwtService instances wired in side by side.
// ---------------------------------------------------------------------
@Injectable()
export class AdminTokenService {
  private readonly accessTokenTtlSeconds: number;
  private readonly refreshTokenTtlSeconds: number;

  constructor(
    private readonly jwtService: JwtService,
    private readonly refreshTokenStore: AdminRefreshTokenStore,
    @Inject(ConfigService) configService: ConfigService,
    // The admin's CURRENT role and status are read from here on every refresh and on every authenticated request;
    // nothing about either is trusted from a token or a stored refresh record.
    private readonly prisma: PrismaService,
  ) {
    this.accessTokenTtlSeconds =
      Number(configService.get('ADMIN_JWT_ACCESS_TTL_SECONDS')) ||
      DEFAULT_ADMIN_ACCESS_TOKEN_TTL_SECONDS;
    const refreshTtlDays =
      Number(configService.get('ADMIN_JWT_REFRESH_TTL_DAYS')) ||
      DEFAULT_ADMIN_REFRESH_TOKEN_TTL_DAYS;
    this.refreshTokenTtlSeconds = refreshTtlDays * 24 * 60 * 60;
  }

  // Issues a brand-new session (e.g. on admin login) — starts a new
  // refresh-token family.
  async issueTokenPair(adminId: string, role: string, persistent = false): Promise<AdminTokenPair> {
    const accessToken = this.signAccessToken(adminId, role);
    const refreshToken = await this.refreshTokenStore.issue(
      adminId,
      role,
      this.refreshTokenTtlSeconds,
      undefined,
      persistent,
    );
    return { accessToken, refreshToken, persistent };
  }

  // Consumes a refresh token and issues a replacement pair in the same
  // family — the "rotated on every use" half of Section 5.7.
  //
  // The replacement is signed with the admin's role AS IT IS IN THE DATABASE NOW, not the role stored in the refresh
  // record. If the admin row is missing, is not `active` (deactivated or removed), the chain ends and so does every other
  // session of that admin, and the caller gets the same InvalidRefreshTokenError (the same 401 and message) as for a
  // refresh token that was never valid. A chain also ends once it is older than ADMIN_REFRESH_CHAIN_MAX_AGE_MS (30 days)
  // counted from the sign-in that started it: the start is carried unchanged through every rotation. A record written
  // before that field existed is valid until its own normal expiry; rotating it starts a bounded chain from that moment.
  async rotateRefreshToken(rawRefreshToken: string): Promise<AdminTokenPair> {
    const consumed = await this.refreshTokenStore.verifyAndConsume(rawRefreshToken);

    const now = Date.now();
    const chainStartedAt = consumed.chainStartedAt ?? now;
    if (now >= chainStartedAt + ADMIN_REFRESH_CHAIN_MAX_AGE_MS) {
      await this.refreshTokenStore.revokeFamily(consumed.familyId);
      throw new InvalidRefreshTokenError('Refresh chain reached its maximum age');
    }

    const current = await this.loadCurrentActiveAdmin(consumed.adminId);
    if (!current) {
      await this.endChainAndSessions(consumed);
      throw new InvalidRefreshTokenError('Admin account is not active');
    }

    const accessToken = this.signAccessToken(consumed.adminId, current.role);
    const refreshToken = await this.refreshTokenStore.issue(
      consumed.adminId,
      current.role,
      this.refreshTokenTtlSeconds,
      consumed.familyId,
      consumed.persistent,
      chainStartedAt,
    );
    return { accessToken, refreshToken, persistent: consumed.persistent };
  }

  private async endChainAndSessions(consumed: ConsumedAdminRefreshToken): Promise<void> {
    await this.refreshTokenStore.revokeFamily(consumed.familyId);
    await this.revokeAllSessionsForAdmin(consumed.adminId);
  }

  // The admin's current role, or null when there is no such admin or the account is not active (deactivated, removed).
  // One indexed query by primary key. A database error propagates (the caller fails closed: nothing is issued or allowed).
  private async loadCurrentActiveAdmin(adminId: string): Promise<{ role: string } | null> {
    const admin = await this.prisma.adminUser.findUnique({
      where: { id: adminId },
      select: { role: true, accountStatus: true, removedAt: true },
    });
    if (!admin || admin.accountStatus !== 'active' || admin.removedAt != null) return null;
    return { role: admin.role };
  }

  // Verifies an admin access token's signature, expiry, AND audience
  // claim (see this class's header comment for why both checks matter).
  // Deliberately returns only { sub, role, aud } — nothing
  // safety/state-sensitive (e.g. accountStatus) is ever put in the token
  // itself; every safety-sensitive check must re-read Postgres. The `role`
  // returned here is only the token's own claim: it is NOT what a request is
  // authorised with. verifyActiveAccessToken (used by AdminJwtAuthGuard) swaps
  // in the role read from the database.
  verifyAccessToken(token: string): AdminAccessTokenPayload {
    return this.verifyWithIssuedAt(token).payload;
  }

  // What AdminJwtAuthGuard calls, on every request. Verifies as verifyAccessToken does, THEN:
  //  1. B-305 (Decision Log #500): refuses the token when this admin's sessions were revoked after it was issued (Redis
  //     marker written by revokeAllSessionsForAdmin, compared with the token's standard `iat`). Redis unreadable: accept
  //     this step (fail open), log and report to Sentry (tag session_revocation=admin), never throw.
  //  2. Reads the admin's CURRENT role and account status from Postgres (one query by id). A missing, deactivated or
  //     removed admin is refused, and the role returned is the database's, NOT the one inside the token: a demoted or
  //     deactivated admin loses access on their very next request. A database error propagates (fail closed).
  // Every refusal is the same 401 as an invalid token.
  async verifyActiveAccessToken(token: string): Promise<AdminAccessTokenPayload> {
    const { payload, issuedAt } = this.verifyWithIssuedAt(token);
    try {
      const marker = parseRevocationMarker(await this.refreshTokenStore.getSessionsRevokedAt(payload.sub));
      if (isIssuedBeforeRevocation(issuedAt, marker)) {
        throw new UnauthorizedException('Invalid or expired admin access token');
      }
    } catch (err) {
      if (err instanceof UnauthorizedException) throw err;
      reportRevocationCheckFailure('admin', err);
    }
    const current = await this.loadCurrentActiveAdmin(payload.sub);
    if (!current) throw new UnauthorizedException('Invalid or expired admin access token');
    return { sub: payload.sub, role: current.role, aud: ADMIN_TOKEN_AUDIENCE };
  }

  private verifyWithIssuedAt(token: string): { payload: AdminAccessTokenPayload; issuedAt: number | undefined } {
    try {
      // W1-B: HS256 only. `aud` was always required here; `iss` is new, so a WRONG issuer is refused and an ABSENT one is
      // accepted until the date in auth/token/jwt-claims.ts.
      const decoded = this.jwtService.verify<AdminAccessTokenPayload & { iat?: number; iss?: unknown }>(token, JWT_VERIFY_OPTIONS);
      if (decoded.aud !== ADMIN_TOKEN_AUDIENCE) {
        throw new Error('Token is not an admin-console token');
      }
      if (!claimsMatch(decoded, { issuer: ADMIN_TOKEN_ISSUER })) {
        throw new Error('Token was not issued by the admin console');
      }
      return {
        payload: { sub: decoded.sub, role: decoded.role, aud: ADMIN_TOKEN_AUDIENCE },
        issuedAt: decoded.iat,
      };
    } catch {
      throw new UnauthorizedException('Invalid or expired admin access token');
    }
  }

  // B-310: see TokenService.isRefreshTokenPersistent. Call BEFORE revokeAllSessionsForAdmin.
  async isRefreshTokenPersistent(rawRefreshToken: string | undefined, adminId: string): Promise<boolean> {
    if (!rawRefreshToken) return false;
    return this.refreshTokenStore.peekPersistent(rawRefreshToken, adminId);
  }

  async revokeRefreshToken(rawRefreshToken: string): Promise<void> {
    await this.refreshTokenStore.revokeToken(rawRefreshToken);
  }

  // Logout-everywhere for one admin (e.g. on change-password).
  // B-305: also stops admin access tokens already issued -- see verifyActiveAccessToken.
  async revokeAllSessionsForAdmin(adminId: string): Promise<void> {
    await this.refreshTokenStore.revokeAllForAdmin(adminId);
    await this.refreshTokenStore.markSessionsRevoked(
      adminId,
      wholeSecondsNow(),
      revocationMarkerTtlMs(this.accessTokenTtlSeconds),
    );
  }

  private signAccessToken(adminId: string, role: string): AdminAccessTokenResult {
    const payload: AdminAccessTokenPayload = { sub: adminId, role, aud: ADMIN_TOKEN_AUDIENCE };
    const token = this.jwtService.sign(payload, { ...ADMIN_JWT_SIGN_OPTIONS, expiresIn: this.accessTokenTtlSeconds });
    return { token, expiresIn: this.accessTokenTtlSeconds };
  }
}
