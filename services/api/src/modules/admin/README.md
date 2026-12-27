# admin module

## Status

**Sprint 2 / `sprint-2/admin-console-account-entity` (Decision Log #54) —
Admin Console account/auth/profile slice is now built.** This closes the
"Admin Profile" gap `sprint-2/admin-panel-shell-unification` flagged (an
Admin Profile screen implying an admin-account data model that didn't
have the fields or auth path to back it) and resolves Decision Log #54.

**Sprint 5's moderation-queue endpoints are now built too — in a
separate module, not this one.** `sprint-5/admin-moderation-queue-backend`
(backend-api, 2026-09-15) builds Build Plan Section 4.8's
`GET`/`PATCH /admin/moderation/reports*` plus the two spec-gap user-facing
routes Section 8.4's workflow text assumes exist (`POST /reports`,
`POST /reports/:id/appeal`) in a new top-level `modules/moderation/`
module — deliberately NOT folded into `AdminModule`, since its two
user-facing routes are `JwtAuthGuard`-gated, a different auth domain than
this module's own admin-only routes. Decision Log #138 ("a second
admin/moderator reviews an appeal") is now hard-enforced in code, not
just documented. This module (`AdminModule`) still covers ONLY
account/auth/profile, unchanged — see `modules/moderation/README.md` for
the full moderation-queue writeup, including this codebase's first
role-gated admin route (`AdminRolesGuard`, now provided/exported from
`AdminAuthFoundationModule` alongside `AdminJwtAuthGuard` for any future
admin module to reuse).

## A real finding, not assumed: `AdminUser` already existed

Decision Log #54 was originally framed as "an admin-account data model
that doesn't exist in Section 3/4." That framing was not quite
accurate — `AdminUser` already existed in `prisma/schema.prisma` as one
of Section 3's original 20 entities (Admin & Operations Console pillar,
`Article.authorAdmin`'s target), but only carried `{ id, email, role,
articles }` — enough to attribute an `Article`, nowhere near enough to
log an admin in or back a real "Full name / Email / Role / Phone" profile
screen. The real gap this PR closes is that `AdminUser` was never fleshed
out or given its own auth path, not that no entity existed at all.

**Decision: extend `AdminUser` in place, do not introduce a second,
competing `AdminAccount` model.** `Article.authorAdmin` already points at
this model by name, and Section 3 already spec'd this entity under this
name — renaming it would be unrelated churn to an existing spec'd entity
that this PR's brief didn't ask for. New fields added: `passwordHash`,
`fullName`, `phone`, `accountStatus` (`"active"` | `"deactivated"` —
mirrors `User.accountStatus`'s existing string-enum convention; no
self-service deactivate/reactivate endpoint exists for `AdminUser` in
this PR, this field exists for a future superadmin-facing "suspend this
admin/moderator" action or a manual DB flip), `createdAt`, `updatedAt`.
Migration: `20260904175008_extend_admin_user_for_admin_console`. `role`
(`editor | moderator | superadmin`) is unchanged from Section 3's
original definition — no new roles invented.

## Why a genuinely separate login/session path, not a reuse of `AuthService`/`TokenService`

This was the task's own hard requirement, not a stylistic preference. The
full reasoning lives in `token/admin-token.service.ts`'s header comment —
short version:

- **`AdminTokenService`/`AdminRefreshTokenStore`/`AdminJwtAuthGuard`
  are separate classes**, mirroring `TokenService`/`RefreshTokenStore`/
  `JwtAuthGuard`'s shape and Build Plan Section 5.7 security posture
  closely (none of that spec is User-specific), but never sharing an
  instance, a signing secret, or a Redis key namespace with the
  User-facing versions.
- **Two independent signing secrets**: `AdminAuthFoundationModule`
  registers its own `JwtModule.registerAsync()` from `ADMIN_JWT_SECRET`,
  never `JWT_SECRET`. A token signed by one `JwtService` instance fails
  signature verification outright against the other's secret — this is
  the actual cryptographic proof of isolation.
- **A second, defense-in-depth layer on top of that**:
  `AdminAccessTokenPayload` carries an `aud: "admin-console"`
  discriminator claim, checked explicitly by
  `AdminTokenService.verifyAccessToken()`, in case the two secrets were
  ever accidentally set to the same value in some future misconfigured
  environment.
- **Two disjoint Redis key namespaces**: every key
  `AdminRefreshTokenStore` touches is prefixed `admin:refresh:*`, never
  `auth:refresh:*` — so an admin session and a User session can never
  collide or be confused for one another even at the storage layer.
- **A real, motivating reason this matters, not a hypothetical**:
  `schema.prisma`'s own comment on `User.role` has always listed
  `"admin"` as a theoretically possible value (`fan | player | admin`),
  even though no endpoint in this codebase has ever set it (confirmed by
  grep). If `AdminTokenService` reused the User-facing `TokenService`'s
  signing secret, a future bug that ever let a `User.role` be set to the
  literal string `"admin"` would let that User's ordinary access token
  forge a valid-looking admin session purely by having a matching role
  string, with nothing structurally preventing it. The separate secret
  closes that off completely, regardless of what `User.role` ever
  contains.

**What IS reused**, because both are pure, generic, stateless utility
classes with zero User-specific assumptions — reusing the class
definition is safe; reusing an instance or its underlying store would not
be:

- `PasswordService` (argon2id wrapper, no dependencies) — registered as
  its own separate provider instance in `AdminAuthFoundationModule`.
- `InvalidRefreshTokenError` / `RefreshTokenReuseDetectedError` (plain
  `Error` subclasses) and the `RefreshTokenRedisClient` interface (a
  narrow Redis client contract) — imported directly from
  `modules/auth/token/`.
- `RedisModule` and `AuthRateLimitModule` — both already-generic, already
  multiply-imported infrastructure modules in this codebase (see
  `admin-auth-foundation.module.ts`'s and `admin.module.ts`'s own
  comments for the exact precedents).
- `LoginDto` / `RefreshDto` / `LogoutDto` / `ChangePasswordDto` — pure
  request-shape validators with zero User-specific typing, re-exported
  under `Admin*` names in `dto/` for discoverability.

**Proven, not just argued**: `test/admin-auth-isolation.e2e-spec.ts`
boots the real, unmocked `AppModule` and confirms, against real
Postgres/Redis: a real User access token is rejected by every
`AdminJwtAuthGuard`-protected route; a real admin access token is
rejected by `JwtAuthGuard`-protected User routes; a real User refresh
token is rejected at `/admin/auth/refresh`; and a real admin refresh
token is rejected at `/auth/refresh`.

## Endpoints

| Method | Path | Guard | Purpose |
|---|---|---|---|
| POST | `/admin/auth/login` | none (`@AuthRateLimit()`) | Admin/moderator login. Same non-enumeration / constant-time-dummy-hash posture as `POST /auth/login`. |
| POST | `/admin/auth/refresh` | none | Rotates a refresh token, Section 5.7-style. |
| POST | `/admin/auth/logout` | none (optional bearer header for `allSessions`) | Single-session logout; `allSessions: true` + a valid access token revokes every session. |
| POST | `/admin/auth/change-password` | `AdminJwtAuthGuard` | Requires current password; revokes every session on success and answers `200` with a fresh pair for the caller (B-310; `204` when two-factor enrolment is required and missing). |
| POST | `/admin/auth/reset-password` | none (public; per-IP limit 10 per 15 minutes) | TRN-4O1. Uses the one-time link a superadmin sent (`POST /admin/staff/:id/password-reset`): body `{ token, newPassword }`, same password rule as change-password; sets it, uses the token up and revokes every session and refresh token of that account. Two-factor is untouched. Every bad, used or expired token gets the one `401 reset_link_unusable` answer. See `admin-staff-roles/README.md`. |
| GET | `/admin/profile` | `AdminJwtAuthGuard` | Own profile — Full name, Email, Role, Phone, accountStatus, createdAt, updatedAt. |
| PATCH | `/admin/profile` | `AdminJwtAuthGuard` | Edits `fullName`/`phone` only — `role`/`email`/`accountStatus` are never self-editable (rejected outright by the global `ValidationPipe`'s `forbidNonWhitelisted`). |

**Two-factor routes** (`/admin/auth/two-factor/*`, `/admin/auth/login/two-factor*`) are documented in `../two-factor/README.md`. Two additive details for the console: `GET /admin/auth/two-factor/status` returns `{ enabled, backupCodesRemaining, enforced }` (`enforced` is true only when `ADMIN_2FA_ENFORCED` is exactly `"true"`, so Turn off can be hidden when it would be refused), and the two-factor 401s carry a stable `code` (`two_factor_invalid_code`, `two_factor_invalid_challenge`, `two_factor_incorrect_password`) next to the unchanged message. `GET /admin/staff` (superadmin only, `../admin-staff-roles`) adds `twoFactorEnabled` to each item.

`@AuthRateLimit()` on `/admin/auth/login` is reused as-is from the
User-facing auth module (see `admin-auth.controller.ts`'s own comment) —
it's generic, IP-based rate-limiting infrastructure with zero User-typed
internals, and it gets its own independent per-route counter (keyed by
controller class + handler + throttler name + IP) even though it shares
the same `'auth'` named-throttler config/limits as `/auth/login`.

## Decision Log candidates this PR surfaces (not resolved here)

1. **`AdminUser` field-list correction to Decision Log #54** — see "A real
   finding, not assumed" above. #54 should be updated to reflect that a
   minimal `AdminUser` already existed; this PR extended it rather than
   building a net-new entity.
2. **[Superseded: the login now also has a per-account limit, see "Status update -- fresh role and status, account limit" below.] No dedicated rate-limiting was added for `/admin/auth/login` beyond
   reusing the shared `'auth'` bucket** — reusing `@AuthRateLimit()`
   (see above) was judged sufficient and safe for this PR, but a
   stricter, admin-specific limit (lower max attempts, given admin
   accounts are a smaller, higher-value target set) was considered and
   deliberately not built, to keep this PR's verification scope to
   schema + auth-isolation + CRUD. A real follow-up candidate, not a
   permanent decision.
3. **No self-service admin registration endpoint exists, by design.**
   Admin/moderator accounts must currently be provisioned via direct
   database insert (see `test/admin-auth-isolation.e2e-spec.ts`'s own
   `seedAdmin()` helpers for the exact shape). A "create admin" endpoint
   raises its own access-control question — who is allowed to call it,
   a real bootstrapping problem for the very first admin account — that
   is out of this PR's scope. A future superadmin-only "invite
   admin/moderator" endpoint, or a one-off seed script, is a real,
   named follow-up candidate.
4. **Email is treated as read-only via `PATCH /admin/profile`** — a
   judgment call, not a literal spec requirement (Section 4.8 has no
   pre-existing spec line for this endpoint at all; it's a genuine
   addition). Mirrors `UpdateUserDto`'s own precedent of excluding email
   from self-edit. Whether admin email should ever be self-service
   editable (and what re-verification that would need) is left open.
5. **`AdminUser.accountStatus` has no endpoint that writes it in this
   PR** — it exists so a future superadmin-facing "suspend this
   admin/moderator" action can instantly block login, but nothing here
   builds that action. A real, named follow-up for whenever
   admin-management (as opposed to self-service profile) endpoints are
   built.

## Testing

Mocked unit/HTTP-wiring suite (`src/modules/admin/**/*.spec.ts`) covers
ordinary logic — `AdminTokenService`/`AdminRefreshTokenStore` token
issuance/rotation/revocation/isolation, `AdminJwtAuthGuard` bearer-token
handling, `AdminAuthService`/`AdminProfileService` business logic, and
both controllers' HTTP-layer/DTO-validation behavior — per
`test/README.md`'s own "mocked unit tests stay the fast, primary layer"
principle. A real e2e spec
(`test/admin-auth-isolation.e2e-spec.ts`) was added specifically for the
one thing a mock cannot prove: that the two independently-configured
`JwtService`/refresh-token-store registrations in the real, single
`AppModule` DI graph cannot validate/consume each other's tokens — see
that file's own header comment for the full reasoning, matching
`test/README.md`'s "add a real e2e test when a security property depends
on the whole, really-bootstrapped app" spirit (a genuinely novel Prisma
model extension, `AdminUser`'s new unique-email-backed columns, is also
exercised against real Postgres for the first time here).

## Status update -- admin session-revocation marker (`backend/b305-session-revocation-marker`, B-305, Decision Log #500)

`AdminTokenService.revokeAllSessionsForAdmin` now also writes a marker, key `admin:revoked-at:admin:<adminId>` (the
`admin:*` namespace, never `auth:*`), value = the revocation time in whole seconds, TTL = `ADMIN_JWT_ACCESS_TTL_SECONDS`
(default 900) plus 60 seconds, after the refresh tokens are deleted. `AdminTokenService.verifyActiveAccessToken` verifies
the admin token as before (signature, expiry, `aud`) and then refuses it (`401 Invalid or expired admin access token`)
when its `iat` is strictly less than the marker. `AdminJwtAuthGuard` calls it; `canActivate` is now async. Redis
unreadable: the token is accepted, one warning is logged and Sentry gets an event tagged `session_revocation=admin`
(at most once a minute); nothing throws. No claim was added to the admin token. The same one-second edge applies (a
token issued in the same second just before the revocation is not refused) and is documented in the auth README, which
also holds the full description.

Callers covered by the change in the revoke method: admin change-password, `logout` with all sessions, the
two-factor enrolment refresh gate (`assertEnrolledWhenEnforced`), `admin-staff-roles` deactivation (the "remove
account" action) and the superadmin two-factor reset. A removed or reset admin's earlier access token is now a 401
immediately, not after up to 15 minutes. `POST /admin/auth/change-password` used to return `204` with no new pair.
**[Superseded by B-310 (2026-11-13): it now answers `200` with a fresh pair for the caller, issued after the revoke, with the
admin's "session cookie" lifetime kept (`AdminRefreshTokenStore.peekPersistent`, read from `sn_admin_rt` in cookie mode before
the revoke) and no admin summary in the body. The one exception: with `ADMIN_2FA_ENFORCED` on and no two-factor on the
account, the password is saved, every session is revoked, nothing is issued, and the answer is `204` with no body, so the
password change cannot be used to sidestep the enrolment gate; the admin app clears its local session and shows the existing
"two-factor is now required" notice.]**

## Status update -- fresh role and status, account limit, admin-only origin list (`admin-session-handling`)

**What an admin can do is what the database says right now.**
- `AdminJwtAuthGuard` calls `AdminTokenService.verifyActiveAccessToken` on every request. After the signature, `aud` and the
  session-revocation marker, it reads the admin row by id (one indexed query) and refuses the request with the same
  `401 Invalid or expired admin access token` when the account is missing, not `active` or removed. The role it puts on
  `request.admin.role` is the stored role, not the role the token was signed with, so `AdminRolesGuard` (unchanged: it still
  only reads `request.admin.role`, and the `admin` role still passes a gate that names `superadmin` unless the route is
  `@SuperadminOnly()`) judges the current role. A database error here fails the request (it is never treated as "allowed").
- `AdminTokenService.rotateRefreshToken` reads the same row. A missing, deactivated or removed admin ends that refresh chain
  and every other session of the admin and gets exactly the answer an invalid refresh token gets. A refresh issues its new
  access token with the stored role.
- A refresh chain also has a 30-day absolute maximum age. The start time is stored in the refresh record
  (`chainStartedAt`, epoch milliseconds), is carried unchanged through every rotation, and a rotation after the 30 days ends
  the chain with the invalid-refresh-token answer. A record written before this field existed has no start time: it stays
  valid until its own expiry, and rotating it starts a chain (with its 30 days) from that moment.

**Login limits.** The per-IP limit is unchanged (5 per 15 minutes). A per-account counter (`AdminLoginAccountLimiter`, keyed
on the lower-cased email, hashed in Redis, built on `AuthLimitsStore`) allows 10 wrong passwords in 15 minutes; from then
until the window ends every attempt for that email gets the ordinary `401 Invalid credentials` without the stored hash being
checked (a dummy hash is still computed, so the time does not show it). A correct password clears the counter. If Redis is
down the counter falls back to the process's memory.

**Cookie origin.** `/admin/auth/refresh`, `/logout` and `/change-password` in cookie mode check `assertAllowedAdminCookieOrigin`
(`session-cookie/session-cookie.ts`): only the admin app's origin (taken from `ADMIN_APP_BASE_URL`), plus localhost outside
production. Anything else is `403 Origin not allowed`. The user auth controller keeps the shared list.

**Passwords.** A staff password is 12 characters or more (`ADMIN_PASSWORD_MIN_LENGTH`, `admin-password.constants.ts`) wherever
it is set: change-password, the reset-link password, a new account's temporary password and the first-superadmin script. The
user-facing password rule (8) is unchanged.
