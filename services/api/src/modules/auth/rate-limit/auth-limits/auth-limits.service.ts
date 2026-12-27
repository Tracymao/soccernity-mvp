import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ThrottlerException } from '@nestjs/throttler';
import { AuthLimitNumbers, readAuthLimitNumbers } from './auth-limits.config';
import { AUTH_LIMIT_DEFAULTS as D } from './auth-limits.constants';
import { AuthLimitsStore, generationKeyFor, limitKey, lockoutClaimKeyFor, normaliseEmail } from './auth-limits.store';
import { LoginLockoutNotifier } from './login-lockout.notifier';

// Thrown when a budget is spent. Same status and body as every other throttled route
// ({ statusCode: 429, message: 'ThrottlerException: Too Many Requests' }); the interceptor adds Retry-After.
export class AuthLimitExceeded extends ThrottlerException {
  constructor(readonly retryAfterSeconds: number) {
    super();
  }
}

// What login must give back once the handler has run: the slots it reserved on the (account, IP) pair's
// failed-attempt counter and on the account-wide ceiling, or null for a slot that was not taken (no usable
// email in the body, or the store was unavailable). `pairCount` is the pair counter's value after this
// attempt's own increment; it tells endLogin whether this failed attempt spent the pair's budget.
export interface LoginTicket {
  email: string | null;
  pairKey: string | null;
  pairCount: number;
  accountKey: string | null;
  // The account-wide counter's value after this attempt's own increment (0 when no slot was taken); it tells endLogin
  // whether this failed attempt spent the account ceiling.
  accountCount: number;
}

export type LoginOutcome = 'failed-credentials' | 'success' | 'other';

const seconds = (ms: number) => Math.max(1, Math.ceil(ms / 1000));

// The login keys. Both are derived from the request alone, never from whether the account exists.
// `generation` is 0 until an owner clears the account's locks with a lockout recovery link (see clearLoginLocks); at 0
// the key is exactly what it always was, so a deploy does not strand a live counter.
const pairKeyFor = (email: string, ip: string, generation: number) =>
  limitKey('login-failed', generation > 0 ? `${email}
${ip}
${generation}` : `${email}
${ip}`);
export const accountCeilingKeyFor = (email: string) => limitKey('login-account', email);

// The rules, in one place. Nothing here looks at whether an account EXISTS: every key is derived from the
// request alone (IP, submitted email), so an unknown address burns the same budget and gets the same
// response as a real one -- a 429 cannot be used to tell registered addresses from unregistered ones.
@Injectable()
export class AuthLimitsService {
  private readonly numbers: AuthLimitNumbers;

  constructor(
    private readonly store: AuthLimitsStore,
    private readonly notifier: LoginLockoutNotifier,
    @Inject(ConfigService) config: ConfigService,
  ) {
    this.numbers = readAuthLimitNumbers({ get: (k) => config.get<string>(k) });
  }

  // POST /auth/register: N attempts per window per client IP. Every attempt counts (a rejected sign-up is
  // still work: argon2, an email send).
  async enforceSignup(ip: string): Promise<void> {
    const n = this.numbers;
    await this.charge(limitKey('signup-ip', ip), seconds(n.signupWindowMs), n.signupMax);
  }

  // POST /auth/forgot-password: a per-IP ceiling, then N requests per window per EMAIL. Every request counts
  // against the email, existing account or not, so the answer never depends on the account.
  async enforceForgotPassword(ip: string, email: string | undefined): Promise<void> {
    const n = this.numbers;
    await this.charge(limitKey('forgot-ip', ip), seconds(n.ipCeilingWindowMs), n.ipCeilingMax);
    if (email === undefined) return;
    await this.charge(limitKey('forgot-email', normaliseEmail(email)), seconds(n.forgotEmailWindowMs), n.forgotEmailMax);
  }

  // TRN-4O1. POST /admin/staff/:id/password-reset: N links per target per window, and N per sending superadmin per window.
  async enforceStaffPasswordResetRequest(callerAdminId: string, targetAdminId: string): Promise<void> {
    const w = seconds(D.staffResetWindowMs);
    await this.charge(limitKey('staff-reset-target', targetAdminId), w, D.staffResetTargetMax);
    await this.charge(limitKey('staff-reset-caller', callerAdminId), w, D.staffResetCallerMax);
  }

  // TRN-4O1. POST /admin/auth/reset-password (public): per client IP. Every request counts, valid token or not.
  async enforceAdminResetUse(ip: string): Promise<void> {
    await this.charge(limitKey('admin-reset-ip', ip), seconds(D.adminResetUseWindowMs), D.adminResetUseMax);
  }

  // POST /auth/login, before the handler: the per-IP ceiling (every attempt), then a slot on the (account, IP)
  // pair's failed-attempt counter, then a slot on the account-wide ceiling. Slots are RESERVED up front (INCR)
  // rather than checked-then-counted-later, so N parallel guesses cannot all slip under a limit before the first
  // one has failed; endLogin() gives them back unless the attempt really was a failed credential check.
  //
  // The pair is checked first, so an attempt already refused for its own address never touches the
  // account-wide ceiling. A refused attempt gives back the slot it just took: it was never evaluated, so it
  // must not spend a budget (the TTL keeps the window fixed either way).
  async beginLogin(ip: string, rawEmail: string | undefined): Promise<LoginTicket> {
    const n = this.numbers;
    await this.charge(limitKey('login-ip', ip), seconds(n.ipCeilingWindowMs), n.ipCeilingMax);
    if (rawEmail === undefined) return { email: null, pairKey: null, pairCount: 0, accountKey: null, accountCount: 0 };
    const email = normaliseEmail(rawEmail);

    const pairKey = pairKeyFor(email, ip, await this.store.readCount(generationKeyFor(email)));
    const pair = await this.store.hit(pairKey, seconds(n.loginFailedWindowMs));
    if (pair !== null && pair.count > n.loginFailedMax) {
      const retry = await this.store.retryAfterSeconds(pairKey, pair.windowSeconds);
      await this.store.release(pairKey);
      throw new AuthLimitExceeded(retry);
    }

    const accountKey = accountCeilingKeyFor(email);
    const account = await this.store.hit(accountKey, seconds(n.accountCeilingWindowMs));
    if (account !== null && account.count > n.accountCeilingMax) {
      const retry = await this.store.retryAfterSeconds(accountKey, account.windowSeconds);
      await this.store.release(accountKey);
      if (pair !== null) await this.store.release(pairKey);
      throw new AuthLimitExceeded(retry);
    }

    return {
      email,
      pairKey: pair === null ? null : pairKey,
      pairCount: pair?.count ?? 0,
      accountKey: account === null ? null : accountKey,
      accountCount: account?.count ?? 0,
    };
  }

  // After the handler. A wrong password/unknown email (401) keeps both slots; a success, a validation error or
  // anything else gives them back, so only FAILED attempts consume either budget. The failed attempt that
  // takes the pair counter to its maximum spends the pair's budget; the one that takes the account counter to its
  // maximum spends the account ceiling. Either one locks, and triggers the lockout email with its reset link
  // (once per lock; fire-and-forget; see LoginLockoutNotifier). When one attempt spends both, only the ceiling's
  // email goes: its window is the longer one.
  async endLogin(ticket: LoginTicket, outcome: LoginOutcome): Promise<void> {
    if (outcome === 'failed-credentials') {
      if (ticket.email !== null) {
        if (ticket.accountKey !== null && ticket.accountCount === this.numbers.accountCeilingMax) {
          const windowSeconds = await this.store.retryAfterSeconds(ticket.accountKey, seconds(this.numbers.accountCeilingWindowMs));
          this.notifier.notifyInBackground(ticket.email, { kind: 'ceiling', windowSeconds });
        } else if (ticket.pairKey !== null && ticket.pairCount === this.numbers.loginFailedMax) {
          const windowSeconds = await this.store.retryAfterSeconds(ticket.pairKey, seconds(this.numbers.loginFailedWindowMs));
          this.notifier.notifyInBackground(ticket.email, { kind: 'pair', windowSeconds });
        }
      }
      return;
    }
    if (ticket.pairKey !== null) await this.store.release(ticket.pairKey);
    if (ticket.accountKey !== null) await this.store.release(ticket.accountKey);
  }

  // A completed password reset clears the account-wide ceiling for that address, so an owner who has reset is
  // not stuck behind failed guesses made by someone else. The per-pair counters expire on their own. Never
  // throws: the reset itself has already succeeded.
  async clearAccountCeiling(rawEmail: string): Promise<void> {
    await this.store.clear(accountCeilingKeyFor(normaliseEmail(rawEmail)));
  }

  // W1-D (M1, item d). Run after a password was set with the lockout recovery link: forgets every failed attempt
  // for the address and lifts the lock. The pair counters of all IPs go at once (their generation moves on), the
  // account-wide ceiling is deleted, and the two "email already sent" claims are given back, so a LATER lock gets its
  // own email. Never throws: the reset has already succeeded.
  async clearLoginLocks(rawEmail: string): Promise<void> {
    const email = normaliseEmail(rawEmail);
    const n = this.numbers;
    // The generation must outlive every counter that carries the old one.
    const ttl = seconds(Math.max(n.accountCeilingWindowMs, n.loginFailedWindowMs)) + 60 * 60;
    await this.store.bump(generationKeyFor(email), ttl);
    await this.store.clear(accountCeilingKeyFor(email));
    await this.store.clear(lockoutClaimKeyFor('pair', email));
    await this.store.clear(lockoutClaimKeyFor('ceiling', email));
  }

  private async charge(key: string, windowSeconds: number, max: number): Promise<void> {
    const hit = await this.store.hit(key, windowSeconds);
    if (hit !== null && hit.count > max) {
      throw new AuthLimitExceeded(await this.store.retryAfterSeconds(key, windowSeconds));
    }
  }
}
