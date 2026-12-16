import type { JwtSignOptions, JwtVerifyOptions } from '@nestjs/jwt';

// W1-B. The claims every access token carries, and the rules for accepting one.
//
//  - ALGORITHM: HS256 only, for signing and for verifying. `verify` is given an explicit allow-list, so a token that names
//    another algorithm (HS384/HS512, or `none`) is refused instead of being checked against whatever it names.
//  - ISSUER: user tokens and admin tokens have DIFFERENT issuers, so one kind can never pass for the other even if a secret
//    were ever reused. (The two secrets are also required to differ at start-up: validate-runtime-env.ts.)
//  - AUDIENCE: user tokens now carry one, the way admin tokens always have (`admin-console`).
//
// ROLLOUT. Access tokens live 15 minutes and refresh tokens are opaque rows in Redis, not JWTs, so no one is signed out:
// a token minted before the deploy simply lacks `iss`/`aud`. Until the date below `readClaimsOrThrow` accepts a token with
// the claim ABSENT (and still refuses one with the WRONG value). After it, absent is refused too: delete the two
// `=== undefined` branches in `claimsMatch`. A client whose old token is then refused just refreshes, which issues a new one.
//
// TODO(2026-12-18): tighten. 24 hours after the rollout (set the real date when the deploy happens; the longest-lived old
// access token is 15 minutes, so 24 hours is already generous): require `iss` on both kinds of token and `aud` on user tokens,
// by removing the ABSENT branches in `claimsMatch` below, and delete the "accepts a token with no iss/aud" tests.
export const JWT_ALGORITHM = 'HS256' as const;
export const USER_TOKEN_ISSUER = 'soccernity-api:user' as const;
export const USER_TOKEN_AUDIENCE = 'soccernity-user' as const;
export const ADMIN_TOKEN_ISSUER = 'soccernity-api:admin' as const;

export const USER_JWT_SIGN_OPTIONS: Pick<JwtSignOptions, 'algorithm' | 'issuer' | 'audience'> = {
  algorithm: JWT_ALGORITHM,
  issuer: USER_TOKEN_ISSUER,
  audience: USER_TOKEN_AUDIENCE,
};
// The admin payload already carries `aud: 'admin-console'` (jsonwebtoken refuses an `audience` option when the payload has one).
export const ADMIN_JWT_SIGN_OPTIONS: Pick<JwtSignOptions, 'algorithm' | 'issuer'> = {
  algorithm: JWT_ALGORITHM,
  issuer: ADMIN_TOKEN_ISSUER,
};
export const JWT_VERIFY_OPTIONS: Pick<JwtVerifyOptions, 'algorithms'> = { algorithms: [JWT_ALGORITHM] };

function audiences(aud: unknown): string[] | undefined {
  if (aud === undefined) return undefined;
  if (typeof aud === 'string') return [aud];
  if (Array.isArray(aud) && aud.every((a) => typeof a === 'string')) return aud as string[];
  return [];
}

/**
 * True when the decoded claims are acceptable: `iss` equals the expected issuer (or is ABSENT, during the rollout window above),
 * and, when an audience is expected, `aud` contains it (or is ABSENT, during the window). A WRONG value is never accepted.
 */
export function claimsMatch(decoded: { iss?: unknown; aud?: unknown }, expected: { issuer: string; audience?: string }): boolean {
  if (decoded.iss !== undefined && decoded.iss !== expected.issuer) return false; // ABSENT branch: remove at the TODO date
  if (expected.audience !== undefined) {
    const got = audiences(decoded.aud);
    if (got !== undefined && !got.includes(expected.audience)) return false; // ABSENT branch: remove at the TODO date
  }
  return true;
}
