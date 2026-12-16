import { Injectable } from '@nestjs/common';
import { ResetTokenStore } from '../auth/password-reset/reset-token.store';

// TRN-4O1 (Decision Log, staff password recovery). The staff "set a new password" token uses EXACTLY the user password
// reset's scheme (ResetTokenStore: 32 random bytes, only a SHA-256 hash stored, constant-time compare, single use, one
// outstanding token per owner, a new one replacing the old, expiry by Redis TTL) with ONE difference: its own Redis
// namespace. A user's reset token therefore never opens a staff reset and a staff token never opens a user's. The owner
// id stored is the AdminUser id. No migration: like the user reset, the token lives in Redis only.
export const ADMIN_RESET_NAMESPACE = 'admin:password-reset';

@Injectable()
export class AdminResetTokenStore extends ResetTokenStore {
  protected override get namespace(): string {
    return ADMIN_RESET_NAMESPACE;
  }

  // W1-D (M2) gave a USER three live links; the staff reset keeps its rule: one outstanding token, a new one replaces the old.
  protected override get maxLiveLinks(): number {
    return 1;
  }
}
