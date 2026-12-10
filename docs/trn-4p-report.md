# TRN-4P report: superadmin password recovery

Branch `sprint-trn/superadmin-password-recovery`. Decision Log #882, register B-468, Section 422. Not merged.

## Command

`npm run send-superadmin-password-reset -- --email <address> [--print-link] [--dry-run] [--yes]` (`services/api/src/scripts/send-superadmin-password-reset.ts`, `package.json` script, `node dist/scripts/send-superadmin-password-reset.js`).

Written like `create-first-superadmin`: `runCli(io, deps)` returning an exit code, root `.env` loaded by path, `DATABASE_URL` identified (host and database name shown, never credentials) and the database name typed to confirm unless `--yes`; a run with no terminal and no `--yes` is refused. It also needs `REDIS_URL` (the token must land in the Redis the API reads) and a usable `ADMIN_APP_BASE_URL`, and refuses before making anything otherwise.

- Works only for an existing, active account with role `superadmin`. Refuses (plain message, nothing made) for an unknown address, a removed account, a deactivated one, and any other role (message points to Admin, Settings, Roles). Never creates an account, changes a role or sets a password; `--password...` is refused.
- Uses `AdminResetTokenStore` and `sendStaffPasswordResetEmail` unchanged; a new token replaces an earlier unused one. The Admin route's per-hour rate limits are not applied: the operator already holds the server credentials.
- Email failure: the token is withdrawn, plain message, exit 1.
- `--print-link`: no email; the link is written once to standard output only. Help text says it is for the operator holding the server and database credentials, is never saved to a log file or the action log, and that without the flag it is never printed.

## How it records itself

`create-first-superadmin` writes no action-log row at all (it only prints), so there was no system-action convention to follow. `AdminActionLog.adminId` is a required foreign key and the schema is a fixed spec, so the row uses the superadmin whose link it was as both actor and target (the same shape as `admin.staff_password_reset_completed`): action `admin.superadmin_password_reset_command`, targetType `admin_user`, notes `server_command` or `server_command_print_link`. No address, link or token. The row is written once the link exists; if the write fails the token is withdrawn (an emailed link stops working) and the command fails. Label "Superadmin password reset (server command)" added to `apps/admin/src/api/adminActionLog.ts`; README row added to the action-log module README.

Decision for the founder, not made here: because the actor is the account holder, the action log cannot tell this row from an action by that person except by the `server_command` note. A real "system" actor would need a schema change (nullable `adminId` or a system admin row).

## Specs run

- `services/api`: `npx jest src/scripts/send-superadmin-password-reset.spec.ts` (22 pass) and `src/scripts/create-first-superadmin.spec.ts` (still passes, 33 across both files); `npx tsc --noEmit`.
- `apps/admin`: `npx vitest run src/api/actionLogKinds.test.ts` (8 pass).
- Cases: refuses non-superadmin, unknown address, removed and deactivated accounts; the token the command makes is accepted once by `verifyAndConsume` (the call the public reset route makes) and refused the second time; a second run replaces the first token; with no flag no link or token reaches stdout or stderr; with `--print-link` exactly one link is printed, nothing is emailed, `console` is never called and the only write is the audit row (no token); email failure (false and thrown) leaves no usable token and no audit row; audit failure withdraws the token; `--dry-run` makes nothing.
- Not run: a real Postgres or Redis, a real email send, the e2e suites.

## Runbook

`docs/superadmin-password-recovery.md`, opening with "Keep at least two active superadmin accounts". Linked from `docs/first-superadmin.md` and `docs/admin-two-factor-recovery.md`.
