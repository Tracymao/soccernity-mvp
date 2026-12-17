// The shortest password a STAFF (AdminUser) account may be given: 12 characters. It applies wherever a staff password is
// set: a temporary password when an account is created (POST /admin/staff), change-password, reset-password (the emailed
// link) and the first-superadmin command. It is stricter than the 8 a platform user (fan, player, guardian) needs, which
// is unchanged (modules/auth/dto). Passwords already stored are not touched: the minimum is checked only when a new one is set.
export const ADMIN_PASSWORD_MIN_LENGTH = 12;
