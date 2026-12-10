# TRN-4O1: staff password recovery, API (report)

Branch `claude/tender-edison-uqksmf`, from `origin/main` `14b4356`. Decision Log #871, register Section 413, B-462. Founder-approved 2026-12-10. The screens are TRN-4O3.

## Routes and codes

| Route | Success | Refusals |
|---|---|---|
| `POST /admin/staff/:id/password-reset` (admin-staff-roles, next to the two-factor reset) | `200 { sent: true }` | `403 superadmin_only` (an admin on an admin or superadmin target; editor, moderator and coordinator never reach it); `409 cannot_reset_own_password`; `404` unknown or removed; `409 staff_account_not_active` (deactivated); `429` limits; `503 staff_reset_email_failed` |
| `POST /admin/auth/reset-password` (public) | `200` | `401 reset_link_unusable` for every bad, used or expired token; `400` password under 8 characters (token not used up); `429` per IP |

Order of checks on the first route: yourself, then unknown or removed, then authority, then deactivated, then the limits are charged, then the token is made and sent. So an admin learns nothing about an admin target, and refused requests spend no limit.

## Migration

None. The user password reset keeps its token in Redis (`ResetTokenStore`), and the brief asked to reuse its approach. `ResetTokenStore` gained a protected namespace and `revokeFor(owner)`; `AdminResetTokenStore` uses the namespace `admin:password-reset`, so a user token never opens a staff reset or the other way round. Redis only means a Redis flush drops pending links (the superadmin sends another), the same as for users.

## Limits chosen

3 links per target per hour and 10 per superadmin per hour (fixed constants in `auth-limits.constants.ts`, `AuthLimitsService.enforceStaffPasswordResetRequest`); public route 10 per client IP per 15 minutes (new auth-limit kind `admin-reset-password`, which replaces the global write limit on that route, as the coverage spec requires for any `@AuthLimit` handler). Expiry is the user reset's `RESET_TOKEN_TTL_MINUTES`, default 60.

## Other changes

- `RegistrationEmailService.dispatch` now returns whether the provider accepted the mail (all 48 existing callers ignore the value). New `sendStaffPasswordResetEmail` returns that result; template `staff-password-reset` (plain voice, first name, expiry, "nobody has your old password", no password, no legal-review tag) is on the quiet-log list.
- Two audit actions: `admin.staff_password_reset_requested`, `admin.staff_password_reset_completed`, no notes. Readership is unchanged: superadmin and admin read the whole log, others their own rows. Added to the admin app's action labels (`actionLogKinds.test.ts` fails otherwise).
- `actionsAllowed.sendPasswordReset` on each row of `GET /admin/staff` (caller may manage the role, not their own row, account active).
- Role matrix spec: `POST admin/auth/reset-password` added to the list of pre-sign-in admin routes; the default-deny checks for the coordinator are unchanged and pass.

## First-superadmin recovery

`docs/first-superadmin.md` documents `npm run create-first-superadmin`, but it says it is not a password reset and refuses when any superadmin exists. `docs/admin-two-factor-recovery.md` is about two-factor. So a sole superadmin who forgets their password has no documented recovery; another superadmin can now send them a link. This is a gap to decide (for example a documented database step), not something this PR invents.

## Specs run

All pass: admin-staff-roles (service, admin-rule matrix, remove, controller http, role matrix, new `admin-password-reset.service`, `admin-staff-password-reset.route`, `admin-password-reset.controller.http`), auth/rate-limit (including new staff-reset limit cases), auth/password-reset, auth/registration/email (new send-result cases, text-body snapshot for the new template, html-escaping fallback count 20 to 21), admin-action-log, `rate-limit/global-rate-limit.coverage.spec.ts`; admin app `actionLogKinds.test.ts`; `tsc --noEmit`. A throwaway module-wiring check (deleted) confirmed `AdminStaffRolesModule` resolves its new providers. No database or e2e run.
