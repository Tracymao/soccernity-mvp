# user-invitations module

Sprint 6, Decision Log #865, register Section 403. An admin invites people by email; each person gets a link to the normal
sign-up. **No account is created by an admin.** The age gate, guardian consent and email verification run exactly as today.

| Method and path | Who | Purpose |
|---|---|---|
| `POST /admin/user-invitations` | moderator, superadmin | Body `{ emails: string[], attested: true }` (1 to 500). One Postmark batch call. Returns per-address `sent`, `skipped_existing_user`, `skipped_already_invited`, `skipped_opted_out`, `invalid` or `failed`, the counts, the batch id and how many duplicates were removed. |
| `GET /admin/user-invitations` | same | Cursor-paged, optional `status`. A pending row past its time reads as expired. |
| `POST /admin/user-invitations/:id/resend` | same | New token, new 7 days, at most once per 24 hours per invitation. |
| `POST /admin/user-invitations/:id/cancel` | same | Pending only. Audited. |
| `GET /auth/invitations/preview` | public, rate-limited | Code in the `X-Invitation-Token` header (or `?token=`). `{ email }` for a valid pending token, else one generic 404. Never stored (`no-store`). |
| `GET /auth/invitations/opt-out` | public, rate-limited | Code sent as for preview. Never stored (`no-store`). Says whether the link is valid. Changes nothing (a mail scanner opening the link must not opt anyone out). |
| `POST /auth/invitations/opt-out` | public, rate-limited | Adds the address to `InvitationOptOut` and cancels its pending invitations. |

## The batch limit

Postmark's `POST /email/batch` takes at most 500 messages and 50 MB per call on every paid plan. `INVITATION_BATCH_MAX`
(default 500, never above 500) is our quota for one submission. More than that is refused with "That's more than 500 addresses.
Split it into files of up to 500." before anything is read or sent; nothing is cut silently. The monthly plan volume (shared with
every other email) is the real ceiling, and the account's plan is not visible to the code. `INVITATIONS_PER_ADMIN_PER_DAY`
(default 1000, confirmed by the founder, 2026-12-10; changeable by environment variable) caps one admin over a rolling 24 hours.

## Rules

- Tokens: 32 random bytes, base64url, shown once in the email link; only a SHA-256 hash is stored. 7-day expiry.
- One pending invitation per email, by a partial unique index in the migration. Re-inviting after expiry or cancellation is never blocked.
- An address with an account (stored email), a pending invitation or an opt-out is skipped and never emailed. Addresses are trimmed, lower-cased and de-duplicated first.
- The emailed links are `/signup#invite=<token>` and `/invitations/opt-out#token=<token>`.
- The opt-out link is not a stored token: it is the address plus an HMAC under `INVITATION_OPT_OUT_SECRET` (else `JWT_SECRET`), so it keeps working after a resend and after retention has deleted the row. The address is therefore visible in that link, in the invited person's own mailbox.
- Acceptance: when an account's email verification succeeds (`RegistrationService.verifyEmail`), a pending, unexpired invitation for the same address becomes accepted (`UserInvitationAcceptanceService`, fire-and-log). The sign-up request may carry `inviteToken`; no sign-up rule reads it.
- Retention (`UserInvitationsRetentionService`, daily 03:55): overdue pending rows become expired; pending, expired, cancelled and failed rows are deleted 90 days after expiry; accepted rows and the opt-out list stay.
- Audit: one `user_invitations.sent` entry per batch (counts and batch id, `attested=true`; never an address) and one `user_invitation.cancelled` per cancel.
- Attestation: the admin must tick "These people have asked to hear from Soccernity or are expecting this invitation."; the API refuses without `attested: true`. This is the control for email-marketing rules; it is not a counsel referral.
