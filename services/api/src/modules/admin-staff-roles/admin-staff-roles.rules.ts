import { ADMIN_USER_ROLES, AdminUserRole } from './admin-staff-roles.constants';

// TRN-4A2 (Decision Log #803, founder-decided 2026-12-06 late): THE ONE RULE for which staff accounts a caller may create,
// change, deactivate or reset. The `admin` role is a general role ranked next to the superadmin, so an admin and a superadmin are
// equals: neither may be managed by anyone but a superadmin. An admin keeps full management of editor, moderator and
// tournament_coordinator accounts. This file is pure (no database): the staff service calls it with the target's role read fresh
// inside the same transaction as the change, and the list route calls it to build each row's `actionsAllowed` hint, so the hint
// and the enforcement can never drift apart.

/** The roles only a superadmin may create, promote to, change, deactivate, reactivate or reset the two-factor of. */
export const SUPERADMIN_MANAGED_ROLES: readonly string[] = ['admin', 'superadmin'];

export const isSuperadminManagedRole = (role: string | undefined | null): boolean =>
  role !== undefined && role !== null && SUPERADMIN_MANAGED_ROLES.includes(role);

/**
 * May `callerRole` act on an account whose CURRENT role is `targetRole`? Only a superadmin may act on an admin or a superadmin
 * account. Anyone else (the admin; no other role reaches the staff routes) may act on the rest.
 */
export function mayActOnStaffRole(callerRole: string, targetRole: string): boolean {
  if (callerRole === 'superadmin') return true;
  return !isSuperadminManagedRole(targetRole);
}

/** May `callerRole` give an account the role `newRole` (create one with it, or change one to it)? Same rule, on the new role. */
export function mayAssignStaffRole(callerRole: string, newRole: string): boolean {
  return mayActOnStaffRole(callerRole, newRole);
}

/**
 * What the Console may offer the caller on one staff row. A hint only: the server enforces every rule again on the request
 * and also applies the state guards this hint does not model (the last active superadmin cannot be demoted or deactivated;
 * resetting an account with no two-factor is a 409).
 *  - changeRole:      may the caller change this row's role at all (never their own, unless a superadmin).
 *  - assignableRoles: the roles the caller may change this row TO (empty when changeRole is false).
 *  - deactivate:      may the caller deactivate OR reactivate this row (the status route does both).
 *  - resetTwoFactor:  may the caller reset this row's two-factor (never their own: that is a separate refusal).
 *  - sendPasswordReset: may the caller send this row a "set a new password" link (TRN-4O1). False for the caller's own row,
 *                     and for an account that is not active (the server refuses those with a plain sentence).
 */
export interface StaffActionsAllowed {
  changeRole: boolean;
  assignableRoles: AdminUserRole[];
  deactivate: boolean;
  resetTwoFactor: boolean;
  sendPasswordReset: boolean;
}

export function staffActionsAllowed(
  caller: { id: string; role: string },
  target: { id: string; role: string; accountStatus?: string },
): StaffActionsAllowed {
  const mayAct = mayActOnStaffRole(caller.role, target.role);
  const isSelf = caller.id === target.id;
  // A caller who is not a superadmin may not change their own role: their own role is admin, which is a managed role.
  const changeRole = mayAct;
  return {
    changeRole,
    assignableRoles: changeRole ? ADMIN_USER_ROLES.filter((role) => mayAssignStaffRole(caller.role, role)) : [],
    deactivate: mayAct,
    resetTwoFactor: mayAct && !isSelf,
    sendPasswordReset: mayAct && !isSelf && (target.accountStatus === undefined || target.accountStatus === 'active'),
  };
}
