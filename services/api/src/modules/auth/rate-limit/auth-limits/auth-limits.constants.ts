// security/auth-limits-shared-networks (Decision Log "Auth limits that work on shared school and club
// networks", build register B-256 -- as found on origin/main; see CLAUDE.md's matching bullet).
//
// The old limit for register, login and forgot-password was the shared 'auth' throttler: 5 requests per
// 60 s per IP. A class of children behind one school address hit that in seconds. These replace it for
// those THREE routes only. Every other @AuthRateLimit() route (reactivate-account, delete-inactive-account,
// resend-verification-email, the guardian-consent routes) keeps the shared AUTH_RATE_LIMIT_* behaviour, and
// the admin login keeps its own 5 per 15 minutes (Decision Log #190).
export const AUTH_LIMIT_DEFAULTS = {
  // POST /auth/register: per client IP, every attempt counts.
  signupMax: 30,
  signupWindowMs: 10 * 60_000,
  // POST /auth/login: per ACCOUNT AND IP PAIR (normalised email + client IP, hashed together). Only FAILED
  // attempts consume this budget. A guesser therefore locks only their own address out of an account, never
  // the real owner on another address.
  loginFailedMax: 5,
  loginFailedWindowMs: 15 * 60_000,
  // POST /auth/login: a second, higher ceiling per ACCOUNT across all IPs (normalised email, hashed). Only
  // FAILED attempts count. When spent, every address is refused for that account until it expires or the
  // owner completes a password reset. This is the backstop against a distributed guess.
  accountCeilingMax: 20,
  accountCeilingWindowMs: 24 * 60 * 60_000,
  // Per-IP ceiling, a backstop against one address spraying many accounts. Applies to login and (as a
  // separate counter) to forgot-password.
  ipCeilingMax: 60,
  ipCeilingWindowMs: 10 * 60_000,
  // POST /auth/forgot-password: per email (hashed), every request counts, whether or not the account exists.
  forgotEmailMax: 3,
  forgotEmailWindowMs: 60 * 60_000,
  // TRN-4O1, POST /admin/staff/:id/password-reset: at most 3 links per TARGET staff account per hour and 10 per SUPERADMIN per
  // hour (every request that passes the authority checks counts, sent or not). Fixed numbers, not env settings: a
  // superadmin has no reason to need more, and nobody should be able to raise them by configuration.
  staffResetTargetMax: 3,
  staffResetCallerMax: 10,
  staffResetWindowMs: 60 * 60_000,
  // TRN-4O1, POST /admin/auth/reset-password (public): per client IP, 10 per 15 minutes (as the admin code check).
  adminResetUseMax: 10,
  adminResetUseWindowMs: 15 * 60_000,
} as const;

export type AuthLimitKind = 'signup' | 'login' | 'forgot-password' | 'admin-reset-password';
export const AUTH_LIMIT_KEY = 'authLimits:kind';

export const AUTH_LIMIT_KEY_PREFIX = 'auth-limit:';

// At most one lockout-notice email per account per this window (enforced with an atomic Redis SET NX).
export const LOCKOUT_NOTICE_WINDOW_SECONDS = 24 * 60 * 60;
