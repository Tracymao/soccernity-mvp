import { SetMetadata } from '@nestjs/common';

// TRN-4A follow-up (Decision Log #791 line 19, founder-decided 2026-12-06): THE ONE RULE for whether an admin role passes a
// role gate. Every place that asks "may this role open this route" (AdminRolesGuard, the admin search groups) calls it.
//
// The `admin` role sits next to `superadmin` and above every other role: it passes every gate that names `superadmin`, which
// is every gate a superadmin passes, EXCEPT a route marked @SuperadminOnly() (the few things that stay with the superadmin
// alone). Anything it may not do to a superadmin ACCOUNT (create one, change one, deactivate one, reset its two-factor) is
// refused by the staff service, not here. A tournament coordinator is not given this reach: it passes only a gate that names it.
export const ADMIN_ROLE_NAME = 'admin';
export const SUPERADMIN_ROLE_NAME = 'superadmin';

export const SUPERADMIN_ONLY_KEY = 'adminSuperadminOnly';
/** Marks a route (or controller) that the `admin` role does NOT inherit from `superadmin`. */
export const SuperadminOnly = () => SetMetadata(SUPERADMIN_ONLY_KEY, true);

/** Does `role` pass a gate that names `required`? No named roles means any admin. */
export function roleMeetsGate(role: string | undefined, required: readonly string[] | undefined, superadminOnly = false): boolean {
  if (!required || required.length === 0) return true;
  if (!role) return false;
  if (required.includes(role)) return true;
  return role === ADMIN_ROLE_NAME && !superadminOnly && required.includes(SUPERADMIN_ROLE_NAME);
}

/** True for the two roles whose rank is "superadmin or above the rest": used where code (not a gate) compares to superadmin. */
export const hasSuperadminRank = (role: string | undefined): boolean => role === SUPERADMIN_ROLE_NAME || role === ADMIN_ROLE_NAME;
