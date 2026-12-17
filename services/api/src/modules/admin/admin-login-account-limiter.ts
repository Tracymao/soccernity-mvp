import { Injectable } from '@nestjs/common';
import { AuthLimitsStore, limitKey, normaliseEmail } from '../auth/rate-limit/auth-limits/auth-limits.store';
import { ADMIN_LOGIN_ACCOUNT_MAX, ADMIN_LOGIN_ACCOUNT_WINDOW_MS } from './admin-login-rate-limit';

// What a login attempt must hand back to the limiter once it knows the outcome. `key` is null when the store could not
// count the attempt at all (Redis AND the in-memory fallback failed): the attempt is then neither limited nor counted.
export interface AdminLoginAccountTicket {
  key: string | null;
  /** True when this account has already spent its budget in the current window: do NOT check the password. */
  locked: boolean;
}

// Per-ACCOUNT limit for POST /admin/auth/login: 10 wrong passwords per 15 minutes per email address (trimmed and
// lower-cased, then hashed into the key: no address is stored). Counts attempts for an address that has no account the
// same as for one that has, so the answer never tells the two apart.
//
// A slot is RESERVED before the password is checked (INCR), the way AuthLimitsService.beginLogin does for users, so N
// parallel guesses cannot all slip under the limit before the first one has failed. A correct password clears the counter.
// Redis down: AuthLimitsStore falls back to a per-process in-memory count (and reports the outage); only if that fails too
// does it fail open.
@Injectable()
export class AdminLoginAccountLimiter {
  constructor(private readonly store: AuthLimitsStore) {}

  async begin(email: string): Promise<AdminLoginAccountTicket> {
    const key = limitKey('admin-login-account', normaliseEmail(email));
    const hit = await this.store.hit(key, Math.ceil(ADMIN_LOGIN_ACCOUNT_WINDOW_MS / 1000));
    if (hit === null) return { key: null, locked: false };
    if (hit.count > ADMIN_LOGIN_ACCOUNT_MAX) {
      // Refused without being evaluated: give the slot back so the counter stays at the budget (the window is fixed by the TTL).
      await this.store.release(key);
      return { key, locked: true };
    }
    return { key, locked: false };
  }

  // The password was right: this account's counter starts again.
  async reset(ticket: AdminLoginAccountTicket): Promise<void> {
    if (ticket.key !== null) await this.store.clear(ticket.key);
  }
}
