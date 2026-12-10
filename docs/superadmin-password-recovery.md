# Superadmin password recovery

For the founder or whoever holds the server and database credentials. Written for TRN-4P (Decision Log #882, register B-468).

## Keep at least two active superadmin accounts

Do this first, and keep doing it. With two or more active superadmins, a lost password is never an emergency: the other one sends a reset link from the Admin Console (Settings > Roles) in a minute, and nothing in this document is needed.

- Each superadmin has their **own email address**, controlled by a **different person**, or held in a **different password-manager entry** that the first one cannot lose together with their own. Two addresses that forward to the same inbox count as one.
- Each one has **two-factor set up** (and has saved their backup codes), so the normal route works for them and for the person they would reset.
- Check it now and then: Admin Console, Settings > Roles, and count the superadmins whose status is active. If there is only one, create a second before doing anything else.

The command below exists only for the case where this was not done and the only superadmin is locked out.

## Which route to use

| Situation | Use |
|---|---|
| Another active superadmin can sign in (the normal case) | **The Admin route.** Settings > Roles, the "Send password reset link" action on the row of the person who is locked out. Staff of any other role are always reset this way. |
| The **only** superadmin cannot sign in | **The command**, below. |
| The person also lost their two-factor device and backup codes | A password reset does not touch two-factor. See `docs/admin-two-factor-recovery.md` after the password is set. |

`npm run create-first-superadmin` (`docs/first-superadmin.md`) is not a password reset and refuses when any superadmin exists.

## The command

`npm run send-superadmin-password-reset -- --email <address>`

It makes the same one-time link as the Admin route (same token, same email, same `/reset-password` page; the link works once and expires after `RESET_TOKEN_TTL_MINUTES`, 60 by default) and replaces any earlier unused link for that account. It works **only** for an existing, **active** account whose role is `superadmin`. It never creates an account, changes a role, sets a password or reopens a removed or deactivated account, and it does not touch two-factor.

### What the operator needs

- A computer with this repository, installed and built once (`cd services/api`, `npm run build`), the same as `docs/first-superadmin.md`.
- The `DATABASE_URL` and `REDIS_URL` of the **right environment** (staging or production), and its `ADMIN_APP_BASE_URL`. Redis must be the one the API reads, or the link will not open. Set them for this window only, or let the root `.env` supply them. The command prints the database name and host before it does anything and asks you to type the database name to go on (`--yes` skips the question). Read that line.
- One of: the email provider settings (`EMAIL_PROVIDER_API_KEY` and `POSTMARK_FROM_EMAIL`) so the link can be emailed, or the `--print-link` flag (below).

### Steps

1. Check first (nothing is made or sent):

   ```powershell
   npm run send-superadmin-password-reset -- --email you@yourdomain.com --dry-run
   ```

2. Run it for real. The link goes to the account holder's own address:

   ```powershell
   npm run send-superadmin-password-reset -- --email you@yourdomain.com
   ```

   If the email cannot be sent the command says so, withdraws the link so nothing usable is left behind, and exits with an error. Fix the provider settings and run it again.

3. **Email provider down: `--print-link`.** Only for the operator who already holds the server and database credentials, and only when the email cannot be sent:

   ```powershell
   npm run send-superadmin-password-reset -- --email you@yourdomain.com --print-link
   ```

   The link is printed **once**, to the terminal, and sent nowhere. It is a password-reset credential: treat it like a password. The command never writes it to a log file or to the action log, and a run without `--print-link` never prints it. Give it to the account holder over a channel you trust (they are usually you), do not paste it into chat or a ticket, and clear the terminal afterwards. It works once.

### What the person does next

Opens the link, which is the existing `/reset-password` page on the Admin Console, chooses a new password (at least 8 characters) and signs in with it and their usual two-factor code. Every earlier session of that account is ended when the password is set. If the link was used or has expired, run the command again; the new link replaces the old one.

### What is recorded

One row in the Admin Console action log, action `admin.superadmin_password_reset_command` ("Superadmin password reset (server command)"). The action log needs an admin id and a command has no signed-in admin, so the superadmin whose link it was is both the actor and the target (as in `admin.staff_password_reset_completed`); the note says `server_command` (emailed) or `server_command_print_link` (printed). The row never holds an email address, a link or a token. If the row cannot be written the link is withdrawn and the run fails. When the person then sets the password, the normal `admin.staff_password_reset_completed` row is written as well.

### If they have also lost their two-factor device

A new password does not clear two-factor, so they can set the password but not finish signing in. With no other superadmin, follow `docs/admin-two-factor-recovery.md` (a database step by the person who owns the database), then sign in. Afterwards, create a second superadmin (see the first section).
