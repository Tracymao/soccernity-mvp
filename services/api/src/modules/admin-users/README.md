# admin-users module

Build target: **Sprint 5** — Section 4.8 (Admin Service), the
platform-user management half. Built by
`sprint-5/admin-users-dashboard-backend` (backend-api, 2026-09-15),
alongside the Dashboard module (`modules/admin-dashboard/`) — sequenced
together per the task brief, since two of the Dashboard's three real
stats are User-table reads this module already touches.

Backs `apps/admin/src/pages/users/UsersPage.tsx` — previously a
self-documented STUB ("GET /admin/users and PATCH /admin/users/:id are
not built"). This PR converts it to real data
(`sprint-5/admin-users-dashboard-frontend` is the second half of this
same branch, not a separate PR). `UsersPage.tsx` is the platform-user
list (Username/Date Joined/Status, Block/Delete row actions) — **not**
admin-role management (Decision Log #142 already corrected this misread
once; this module does not repeat it).

`User.accountStatus` gains a fourth real value, `"suspended"` — a plain
comment update on an already-`String` column, **no migration**. See
"The 'suspended' Decision Log candidate" below for the full reasoning.

---

## Endpoints

| Method & path | Guards | Purpose |
|---|---|---|
| `GET /admin/users` | `AdminJwtAuthGuard` + `AdminRolesGuard('moderator', 'superadmin')` | The platform-user list, keyset-paginated, optional `?status=` filter (any of the four real `accountStatus` values). |
| `GET /admin/users/held-investigations` | same | Accounts held past their grace period for more than `?olderThanDays=` (default 90). Each item: `userId`, `displayName`, `email`, `heldSince`, `daysHeld`, `holdType` (strongest reason), `isAdminHold`, and (backend/b045-held-list-hold-ids) **`holdId` + `reportId`** -- the ids of the admin hold `holdType` comes from (legal before bad faith if there are several), which `PATCH /admin/moderation/holds/:holdId/lift` needs. Both are `null` when the strongest hold is derived from a report (`isAdminHold: false`; nothing to lift); `reportId` can also be `null` for an admin hold not placed against a report. Additive: no other field, order or behaviour changed. |
| `PATCH /admin/users/:id` | same | Exactly one action per call: `active`, `suspended`, or `deleted`. **`deleted` is refused with `409 account_hold_active` (body carries `holdType`) while the user has an active `legal_hold` or `bad_faith` hold (B-044, Decision Log #376; veto-able default). A report-based hold does not block it. It is also refused with `409 account_safety_business_open` (body carries `reasons`: `suspected_illegal_item` and/or `minor_report`) while the person has a set-aside suspected-illegal item, or an open or escalated report that concerns a child (flagged so, or about a child's own account) and is not yet closed; the message tells the admin to resolve those first. Every other delete rule is unchanged.** |

Both routes are **not** literal Section 4.8 lines — the section names
`GET`/`PATCH /admin/users` only in passing, with no defined query/body
shape. Built anyway (see the Decision Log candidates below), per the
task brief's own explicit instruction to state back the two real
decisions this module required before building.

---

## Decision Log candidate #1: "suspended" — a new, ADMIN-only `accountStatus` value

**Stated back before building, per the task brief's own instruction.**
`User.accountStatus` had three values before this PR: `"active"`,
`"deactivated"` (self-service, reversible via
`POST /auth/reactivate-account`), `"pending_deletion"` (self-service, no
self-service undo). None of the three fit "an admin blocks a user" —
reusing `"deactivated"` was explicitly considered and rejected:
`"deactivated"` is **self-service-reversible by design**
(`AuthService.reactivateAccount` exists specifically to undo it), and an
admin-imposed block must **not** be undoable by the blocked user
themselves. Recommendation, implemented: a genuinely new value,
`"suspended"`, written only by `PATCH /admin/users/:id`, and — this is
the load-bearing part — **never** treated as reversible by any
self-service `AuthService` path. See `schema.prisma`'s own comment on
`User.accountStatus` for the same reasoning recorded at the field
itself, the same "document the reasoning in the guard/service code, not
just assumed" discipline `AdminRolesGuard`'s own trust-model comment
(Decision Log #295/moderation's own precedent) already established for
an analogous judgment call.

**Two real, confirmed gaps this introduction would otherwise have left
open — found by tracing every `accountStatus` branch in `AuthService`
against the new value, not assumed safe by default:**

1. `AuthService.reactivateAccount` only ever checked for
   `"pending_deletion"` up front, and further down only ever
   special-cased `"deactivated"` → `"active"`. A `"suspended"` user would
   have fallen through **both** checks unchanged and still been issued a
   working token pair — silently undoing an admin-imposed suspension
   through the self-service reactivation endpoint. **Fixed**: the same
   generic-message exclusion `"pending_deletion"` already gets is now
   also applied to `"suspended"`.
2. `AuthService.deactivateAccount`/`deleteAccount` had no
   `accountStatus` check on the caller at all. A suspended user holding a
   still-valid (not-yet-expired) access token — from before this
   module's own session-revocation call takes effect — could call
   `deactivateAccount()` within that brief window, flip their own status
   to `"deactivated"`, and **later self-reactivate** via the now-fixed
   `reactivateAccount()` (which *does* allow reactivating a
   `"deactivated"` account) — a two-step escape from suspension. **Fixed**:
   both methods now reject a `"suspended"` caller with the same generic
   `"Invalid credentials"` message, checked after password verification
   (matching `login()`'s own ordering).

`AuthService.login()` needed **no code change** — its existing
`accountStatus !== 'active'` generic-message branch already covers any
future non-`'active'` value, `"suspended"` included. Extended in comment
only, to state explicitly that this was checked, not assumed.

**Why `"suspended"` gets the same generic `"Invalid credentials"`
message as `"pending_deletion"`, not a distinct one like
`"deactivated"`'s**: the established precedent in this codebase (see
`login()`'s own comment) is that a distinct message is only useful when
it points at a real, actionable next step — `"deactivated"` gets one
because `POST /auth/reactivate-account` exists. `"suspended"` has no
self-service next step by design (only `PATCH /admin/users/:id` can move
it back to `"active"`), so revealing it would tell an attacker who
already has the correct password something they can't act on anyway —
generic, same as `"pending_deletion"`.

**Not resolved here, a real open question**: whether a suspended user
should ever see a *different, informative* message (e.g. "contact
support") once a support/appeals channel exists. Out of scope — no such
channel exists in this codebase yet.

---

## Decision Log candidate #2: admin-triggered delete skips the 30-day grace period

**Stated back before building, per the task brief's own instruction.**
Two real options existed: (a) reuse the self-service
`accountStatus = 'pending_deletion'` flow as-is, letting an
admin-triggered delete sit through the same 30-day grace period a
self-service request does, or (b) delete immediately, reusing the
underlying hard-delete mechanism directly but skipping the grace period
entirely. **Recommendation, implemented: (b)** — an admin-triggered
delete is a moderation action, not a self-service request, and there is
no product reason a platform-safety removal should sit in a reversible
limbo waiting for tomorrow's 3am sweep.

**Reuses `AccountDeletionSweepService.hardDeleteUser` directly** — made
`public` by this PR (was `private`; see that file's own updated
comment) specifically for this second caller, rather than
re-implementing the Guardian-snapshot + `ConsentAuditRecord` + cascade
sequence a second time. One real deletion primitive, two entry points:
the scheduled sweep (30-days-past-due `pending_deletion` rows only,
unchanged) and this module (immediate, on demand). `sweepPendingDeletions`/
`runDailySweep` themselves are **untouched** — the admin path never goes
through either, it calls `hardDeleteUser` directly. Sessions are
revoked first (`TokenService.revokeAllSessionsForUser`, the same
mechanism `AuthService.deactivateAccount`/`deleteAccount` already use),
so a still-live access token stops working immediately rather than
lingering until natural expiry.

**The DTO value is `"deleted"`, deliberately NOT `"pending_deletion"`**
— using the existing self-service value here would misleadingly imply a
30-day window that doesn't apply, and there is no resting
`accountStatus` value for this action at all (the row is gone, not
transitioned through an intermediate state first).

---

## Who may act: role-gating (mirrors Moderation, not Articles/Categories)

`AdminRolesGuard('moderator', 'superadmin')` on the **entire** controller
— GET included, no view-vs-mutate split, mirroring
`AdminModerationController`'s exact shape rather than
`AdminArticlesController`/`AdminCategoriesController`'s
(`'editor', 'superadmin'`). Blocking/suspending/deleting a platform user
is moderation-adjacent work — `AdminUser`'s own schema comment already
frames the job split as "authors Articles; actions Reports," and
managing platform users sits squarely on the "actions Reports" side, not
the editorial one. Reuses the exact `AdminRolesGuard`/`@AdminRoles(...)`
infrastructure `modules/admin/guards/` already exports — no new guard
class.

---

## No per-status-machine restriction beyond the two real write values

An admin may move **any** user into `active` or `suspended` from
**whatever** their current `accountStatus` is — including
`deactivated` or `pending_deletion` — not just from `active`. This is a
deliberate, disclosed choice: it is a moderation action, not bound by
the self-service state machine those two states belong to. One concrete
consequence: an admin can undo an accidental (or coerced) self-deletion
request within the grace window by setting `active`, which also clears
a stale `pendingDeletionAt` in the same write so
`AccountDeletionSweepService`'s own query (`accountStatus =
'pending_deletion'`) can never pick that row up again — data hygiene,
not a functional requirement (the sweep already wouldn't match on
`accountStatus` alone).

---

## Testing

**Mocked suite** (`admin-users.service.spec.ts`,
`admin-users.controller.http.spec.ts`) covers the branching/guard logic
a mock can prove: keyset pagination + status filter, both write branches
(`active`/`suspended` — session revocation only on suspend, not on
reactivation; the stale-`pendingDeletionAt`-clearing case), the
`deleted` branch (revoke-then-`hardDeleteUser`, never a plain
`accountStatus` update), 404 for a non-existent user, and role-gating +
DTO validation at the HTTP layer (an `editor` gets 403; `deactivated`/
`pending_deletion` are rejected 400 by `UpdateUserStatusDto`'s own
allow-list, since this route can never write either).

`auth.service.spec.ts` gained a new describe block proving the two real
gaps above are closed: a suspended account cannot log in (generic
message), cannot be reactivated via `reactivateAccount()` even with
correct credentials, and cannot self-deactivate or self-delete via
`deactivateAccount()`/`deleteAccount()`.

**A real e2e spec was added** (`test/admin-users.e2e-spec.ts`) — this
hits `test/README.md`'s fourth e2e trigger
(`admin-auth-isolation.e2e-spec.ts`'s own precedent): proving a security
property that depends on the whole, really-bootstrapped app, not one
class in isolation. Specifically: a real `PATCH /admin/users/:id`
suspend really revokes a real, previously-issued refresh token (proven
via a real `POST /auth/refresh` call, not just trusting the response
body); a real admin-triggered delete really removes the `User` row from
real Postgres immediately (`findUnique` returns `null`, no
`pending_deletion` limbo); and — the two tests this file exists for —
a real `POST /auth/login` and a real `POST /auth/reactivate-account`
both genuinely reject a suspended account end to end. Both of those two
routes carry `@AuthRateLimit()` (a shared 5-requests/60s `'auth'`
bucket) — this file makes exactly two real calls to those two routes
combined, well under the limit, so one shared app instance suffices (no
need for `account-lifecycle.e2e-spec.ts`'s own two-describe-block
split). Also covers role-gating (editor → 403) and list filtering
against real seeded rows.

**Verification, all re-measured directly**: mocked suite **67 suites /
949 tests, 0 failures → 72 suites / 982 tests, 0 failures** (5 new
suites — 2 for this module, 2 for `admin-dashboard`, 1 for
`month.util.ts` — plus 4 new tests added to the existing
`auth.service.spec.ts`). e2e suite (real Postgres/Redis via
docker-compose) **17 suites / 161 tests, 0 failures → 18 suites / 170
tests, 0 failures** (1 new suite, 9 new tests — every pre-existing e2e
suite re-run and still green alongside the new file, not just the new
file in isolation). `nest build` + `npm run lint` both clean.

---

## What this PR does NOT do

- **Does not wire `PATCH /admin/moderation/reports/:id`'s
  `user_suspended` action to this module.** That action already existed
  (Decision Log — see `moderation/README.md`'s own disclosed limitation:
  "recording `user_suspended` does not itself touch `User.accountStatus`").
  This PR makes the underlying mechanism real and callable
  (`PATCH /admin/users/:id { status: 'suspended' }`), but does **not**
  automatically call it from `ModerationService.actionReport` — that is a
  separate, cross-module decision (should actioning a report as
  `user_suspended` *automatically* suspend the target user, or should a
  moderator do both explicitly?) deliberately left for a follow-up, not
  decided unilaterally here. Noted explicitly so a future pass has
  something concrete to wire, per the task brief's own instruction.
- **No `Add Member` endpoint.** Section 4.8 defines no
  admin-user-creation route, and users self-register on this platform by
  design. `UsersPage.tsx`'s "Add Member" button stays disabled with a
  disclosed note — flagged as a Decision Log candidate for the founder to
  decide if an admin-initiated registration path is ever actually
  needed, not built speculatively.
- ~~**No audit trail** of who suspended/deleted a user beyond application
  logs~~ — **resolved by `feat/admin-action-log`**: `updateUserStatus` now
  also writes a genuinely append-only `AdminActionLog` row
  (`user.status_updated`, `notes: status=<active|suspended|deleted>`) on
  every successful write, both the plain accountStatus branch and the
  immediate-delete branch. The `Logger.log` calls themselves are
  unchanged/still present — this is additive, not a replacement. See
  `modules/admin-action-log/README.md`.

---

## Files

```
admin-users.module.ts       — wires AdminAuthFoundationModule + AuthFoundationModule + AccountDeletionModule + AdminActionLogModule
admin-users.service.ts      — AdminUsersService, all business logic
admin-users.constants.ts    — ADMIN_USER_WRITE_STATUSES, ADMIN_USER_ACTIONS, ADMIN_USER_FILTER_STATUSES, page sizes
cursor.util.ts              — this module's own (createdAt, id) keyset cursor
admin-users.controller.ts   — GET/PATCH /admin/users*
dto/list-users-query.dto.ts
dto/update-user-status.dto.ts
../admin-action-log/        — AdminActionLogService.record(...) (own module, own README)
```

## B-109 single-user read and B-103 DOB correction (`backend/w3b-decline-cap-dob-correction`)

Both sit on the existing `AdminUsersController`, so both inherit its class-level
`AdminJwtAuthGuard` + `AdminRolesGuard('moderator', 'superadmin')`.

| Route | Service | Notes |
|---|---|---|
| `GET /admin/users/:id` | `AdminUserDetailService` | user, age tier, safeguarding country, guardian summary; DOB decrypted server-side only |
| `POST /admin/users/:id/dob-correction` | `AdminUserDobCorrectionService` | body `dateOfBirth`, `reason` (10-500 chars), optional `guardian` |

`GET :id` is declared after the literal-path GETs so it cannot shadow them.

**Guardian details.** Every response that shows a guardian's details (the summary and the full read for a person who has a guardian and
a vetted viewer, and each guardian listed in the incorrect-details queue) writes one `guardian.details_viewed` row per person shown
(no notes), before the response. Nothing is written when the details are withheld from an unvetted admin.

**B-109 audit rule.** Every response that contains a date of birth writes one
`user.dob_viewed` row (admin, target, no notes), repeat reads included. The DOB is
decrypted first, the audit row second, the response last: if the audit write fails
the request fails and no DOB leaves the server. An anonymized account holds no DOB
and writes no row. The payload is an explicit `select`: no password hash, no
consent or withdrawal token, no Stripe reference, no decline counter.

**B-103 rules** (one transaction, audit row inside it):
- the corrected date goes through `isPlausibleDateOfBirth` (the registration check);
  `isMinor` / `isUnder16` are recomputed with the registration functions and move
  at once; the card-verification policy is re-run against the DERIVED country;
- if the age tier (under 13 / under 16 / under 18 / adult) changes: moving to an
  adult cancels an open request (token replaced and expired, row and history kept);
  moving to a minor tier restarts it (fresh token and expiry, status `pending`, decline
  counter reset, card progress wiped, consent email sent); an adult account that
  becomes a minor needs `guardian` in the body (nobody to ask otherwise) and gets a
  new Guardian row;
- the guardian's incorrect-details flag is cleared on every correction;
- the audit row `user.dob_corrected` holds admin, target, reason, old tier, new tier,
  timestamp and what happened to the request, never a DOB. Do not type either date
  into the reason field.

Adopted defaults (veto-able): confirmed consent is kept on a minor-to-minor
correction unless the account was an adult or the corrected age newly needs the card
step; an account on the deletion path has its DOB fixed but no request restarted;
moderators may correct and read a DOB (the register left the role open).


## B-129 User Detail without the date of birth (`backend/w3d-decline-lapse-resend-summary`)

| Route | Service | Notes |
|---|---|---|
| `GET /admin/users/:id/summary` | `AdminUserDetailService.getUserSummary` | the User Detail read WITHOUT the date of birth and the age tier |

Same class-level guards as the rest of the controller. The DOB column is never
selected, so there is nothing to decrypt and **no `user.dob_viewed` row is written**.
`GET /admin/users/:id` is unchanged and stays for the correction form (audited).

**Reason check.** `POST /admin/users/:id/dob-correction` now rejects a `reason` that
contains a date-shaped string with `400 { code: "reason_contains_date" }`, before any
database work (`reason-date-check.util.ts`). It catches numeric dates with separators
(2010-03-04, 04/03/2010, 4.3.10), eight-digit dates, and month names beside a day or a
year. It does NOT catch a bare year, a date spelled out in words, or an obfuscated one:
free text cannot be proven free of every date form, so it errs towards false positives
(a version number such as 1.2.34 is rejected).

## A child's private details are for vetted staff; corrections across an age line need a second approver

Child-safety vetting is `AdminUser.childSafetyVetted`, read fresh on every call, whatever the role (the shared
`child-safety-vetting.util.ts`). Staff without it keep every ability not listed here.

**What an admin who is not vetted no longer sees.** For a minor's account, `GET /admin/users/:id` and `.../summary` leave out the
date of birth, the age band (`ageTier`) and the whole guardian record, and carry `childDetailsRestricted: true`. No
`user.dob_viewed` row is written because no date is read. The incorrect-details routes (`GET .../incorrect-details-reports`
and its resolve route) show guardian names, emails and consent state of children, so they answer the coded 403
`child_safety_vetting_required` instead. The user list and user search results carry no date of birth, age or guardian
field, for anyone (pinned by specs). `isMinor` and `isUnder16` stay visible: they say whether the account is a minor's, not
how old the child is.

**Date-of-birth correction.** `POST /admin/users/:id/dob-correction` compares the age band before and after (under 13, under 16,
under 18, adult). A correction that stays in the same band is applied at once by a moderator or superadmin; on a child's
account it also needs a child-safety-vetted admin (coded 403 otherwise, nothing changed), on an adult's no vetting is needed. One that crosses a band
(a child to an adult, an adult to a child, or across 13, 16 or 18) is not applied: it needs a vetted admin to ask (coded 403
otherwise) and a second approver, so the answer is `200 { status: 'approval_required', requestId, expiresAt, approverRole }`
and a `DobCorrectionRequest` row waits (the proposed date is stored encrypted and removed when the request closes).

| Route | Notes |
|---|---|
| `GET /admin/users/dob-correction-requests` | open, unexpired requests, newest first, keyset-paginated (default 20, max 50). Vetted admins only. No date of birth |
| `POST /admin/users/dob-correction-requests/:requestId/approve` | the second approver applies the correction in one transaction and the guardian is told through `GuardianSecurityNoticeService` (`date_of_birth_corrected`). Order of refusals: not vetted, role does not pass `DOB_CORRECTION_APPROVER_ROLES` (superadmin, so the Default superadmin and the `admin` role), approver is the admin who asked (403 `dob_correction_second_approver_required`), then 404, then 409 closed or expired |
| `POST /admin/users/dob-correction-requests/:requestId/decline` | the asker may withdraw; anyone else must be a vetted approver. Audit row `user.dob_correction_declined` |

Defaults adopted (veto-able): requests last 7 days; one open request per user (409 `dob_correction_request_pending`); the
approver must also be vetted. Who may correct a child's date of birth (founder decision 2026-12-19): any correction on a
child, in the same band or across a line, needs a vetted admin, whatever the role. Left alone: the "already the date on
file" 400 can still tell an unvetted admin whether a guessed date matches.

## Guardian notices: the withhold flag (B-280; Decision Log #458)

`GET|POST /admin/users/:id/guardian-notices[...]`, `AdminGuardianNoticesController`. A child-safety-vetted admin can
withhold the guardian security/safety notices (B-275, B-279) and guardian-assisted two-factor recovery (B-276) for ONE
minor's account, with a written reason. Consent mechanics are never touched (see
`../guardian-security-notice/README.md` for the full sender table).

**Guards, in order:** `AdminJwtAuthGuard`, `AdminRolesGuard('moderator', 'superadmin')`, then
`AdminChildSafetyVettedGuard`. The vetting check is a **guard**, so it runs before the validation pipe, before the route
parameter is used and before any account is loaded: it reads `AdminUser.childSafetyVetted` fresh from Postgres on every
request (the shared `assertAdminChildSafetyVetted`, whatever the role: an unvetted superadmin gets it too) and an
unvetted admin gets the **same coded 403** (`child_safety_vetting_required`) for a real minor, an adult and an id that
does not exist. Tests prove the bodies are identical.

| Route | Body | Result |
|---|---|---|
| `GET .../guardian-notices` | | `{ withheld: false }` or `{ withheld: true, setAt, setBy: { id, displayName }, reason, lastReviewedAt, lastReviewNote, reviewDueAt, reviewDue }` |
| `POST .../withhold` | `{ reason }` | the new state (200) |
| `POST .../clear` | `{ reason }` | `{ withheld: false }` |
| `POST .../review` | `{ note }` | the new state |

Errors: `404` unknown user; `409 guardian_notices_not_applicable` (not a minor, or anonymised); `409
guardian_notices_already_withheld`; `409 guardian_notices_not_withheld`; `400 guardian_notices_text_invalid` (missing,
or not 10 to 1000 characters after trimming). Codes are in `../guardian-security-notice/guardian-notice-withhold.constants.ts`.

**Storage:** table `GuardianNoticeWithhold` (one row per account while ON; deleted on clear; unique `userId`), NOT columns
on `User`, so no existing `User` select or serialiser can leak it. Cascades with the user; the anonymiser
(`anonymizeUser`, and therefore the admin immediate delete) deletes it in the same transaction; a report-held account
(`minimiseHeldUser`) keeps it.

**Audit:** each of withhold, clear and review writes one `AdminActionLog` row (`user.guardian_notices_withheld`,
`_cleared`, `_reviewed`; target type `user`) **inside the same transaction** as the change (`tx.adminActionLog.create`,
as the username revoke does), with the reason or note in the entry. The row keeps only the latest review; history is the
log. **`GET /admin/action-log` now lists it** (`backend/admin-action-log-read`, Decision Log #464: a superadmin reads every
row, any other admin only their own) and it hides these three actions, and every other guardian-notice and
date-of-birth action, from admins who are not child-safety vetted; see `../admin-action-log/README.md`.

**Review marker:** `reviewDueAt` = 30 days after the later of `setAt` and `lastReviewedAt`; `reviewDue` compares it to
`APP_CLOCK`. Nothing happens automatically when it is due (no expiry, no email).

**Visibility (checked and tested):** nothing a minor, a guardian or a non-vetted admin can call carries the flag or its
reason. The user routes, `GET /admin/users`, `GET /admin/users/:id`, `GET /admin/users/:id/summary` and the login payload
do not select the relation (Prisma returns relations only when selected), and an e2e test asserts it. The admin's own
vetting state is now exposed to the admin about **themselves**: `AdminSummary.childSafetyVetted` on `GET /admin/profile`
and the admin login response (it was not there before), so the console knows whether to show the section.

**Defaults I chose (founder can veto):** reason and note trimmed, 10 to 1000 characters; the admin who set the flag may
also review it; the review basis is the later of set time and last review; when the minor turns 18 the flag is inert
and the row stays until anonymisation (clear still works); only the latest review is returned; the flag may be set on a
minor with no confirmed guardian (no effect until one is confirmed).

## Suspension needs a reason category; shared suspend path (B-291, Decision Log #485)

`PATCH /admin/users/:id { status: 'suspended' }` now REQUIRES `reasonCategory` (one of `REPORT_REASON_CATEGORIES`):
missing is `400 suspension_reason_category_required`. A `reasonCategory` sent with any other status is rejected with
`400 suspension_reason_category_not_applicable` (rejected rather than ignored, so a client mistake is visible). The
category is recorded in the existing audit-log detail string (`status=suspended; reasonCategory=<key>`, notes are
passed through by the action-log reader unchanged) and picks the fixed reason line in the suspension email.

Suspend and reinstate now run through the shared `AccountSuspensionService` (also used when a moderator records
`user_suspended` on a report), so session revocation, points revocation, the guardian notice and the two emails are
one code path. Every suspension emails the person; a reinstatement from suspended emails them too. The user page
never sets `suspendedByReportId`; a manual reinstatement clears it. The `deleted` route is unchanged.

---

## Status update -- accounts that are waiting to be deleted (Decision Log #944, 2026-12-18)

`PATCH /admin/users/:id` with `status: "active"`:

- **A `pending_deletion` account is refused.** 409, code `account_deletion_pending`, message "This account is waiting to be deleted. The
  person can cancel by signing in. For a child whose guardian refused consent, the guardian's reinstatement link is the way back."
  Nothing is written and no audit row is made. It applies to `moderator` and `superadmin` alike, for an adult and for a child. The
  check is in `AccountSuspensionService.applyReinstatementInTx` (the manual branch, no option), so every caller of that branch gets
  it: `AdminUsersService.updateUserStatus` (this route) and `AccountSuspensionService.reinstate()` (no other caller today).
  Setting a `deactivated` or `suspended` account to `active` is unchanged, and so are suspending an account that is waiting for
  deletion (it keeps `pendingDeletionAt`), the immediate delete (`status: "deleted"`) and its checks, and the guardian's
  reinstatement route.
- **A suspended account that was also waiting for deletion goes back to waiting.** A `suspended` account that still carries
  `pendingDeletionAt` becomes `pending_deletion` (not `active`), with the original date left exactly as it is (the 30 days are not
  restarted), and `suspendedByReportId` is cleared. The same rule applies when an appeal on a `user_suspended` report is overturned
  (`onlyIfSuspendedByReportId`). The outcome is `reinstated_pending_deletion`: no "reinstated" email and no `account_reinstated`
  guardian notice is sent, because the account is not live (default, veto-able). The admin response still returns the user, now with
  `accountStatus: "pending_deletion"`. The audit note records the status the account ended in: `status=active; resultingStatus=pending_deletion`,
  written in the same transaction. A suspended account with no `pendingDeletionAt` still goes to `active` with the email and the
  guardian notice, as before.
- The old statement in this file's earlier sections that an admin can undo an accidental self-deletion by setting `active` no longer
  holds; the person cancels by signing in (`auth/README.md`).
- Admin web: the user list's "Unblock" is the only control that sends `active`, and it is offered only for a `suspended` account, so
  no control for a `pending_deletion` account exists to hide. A refusal that does arrive (for example after a race) is shown by the
  row's existing error line with the sentence above.

Specs: `admin-users.account-deletion-wait.http.spec.ts` (both roles, through the real guards), `admin-users.service.spec.ts`,
`account-suspension/account-suspension.service.spec.ts`; real database: `test/admin-users.e2e-spec.ts`.
