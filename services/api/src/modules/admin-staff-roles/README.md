# admin-staff-roles module

Build target: **feat/admin-role-management** (backend-api) — the
`AdminUser.role` (`editor | moderator | superadmin`, and since TRN-4A `tournament_coordinator` and `admin`) role-management
endpoints the apps/admin Settings/Roles screens
(`SettingsRolesPage.tsx`/`RoleFormPages.tsx`) were built as a disclosed
stub for, per those files' own header comments:

> `// STUB: there is NO admin role-management endpoint. AdminUser.role
> is a fixed enum ... with no self-service way to change it`

`admin-action-log.constants.ts` had already reserved
`ADMIN_ACTION_LOG_ACTIONS.ADMIN_ROLE_CHANGED` (`admin_user.role_changed`)
for exactly this — see that module's own README's "Admin-user 'block'
vs. 'role-change'" section, which confirmed (by grep across
`src/modules` and by checking for a remote branch/PR at the time) that
no role-change endpoint or call site existed anywhere in this codebase.
This module is that endpoint.

Zero `schema.prisma` diff, zero new migration — `AdminUser.role` already
existed (a plain Postgres `String`, not a Prisma/Postgres enum).

---

## Endpoints

| Method & path | Guards | Purpose |
|---|---|---|
| `GET /admin/staff` | `AdminJwtAuthGuard` + `AdminRolesGuard('superadmin')` | List every `AdminUser` (id, email, fullName, role, accountStatus, createdAt, vetting fields, **`twoFactorEnabled`**). Keyset-paginated, optional exact-match `role` filter. `twoFactorEnabled` is derived from `totpEnabledAt` in the same single `findMany` (no per-row query, no secret or backup-code read) and is on every item this controller returns (list, create, role, status). Like the rest of this controller it is superadmin-only. |
| `GET /admin/staff/:id` | `AdminJwtAuthGuard` + `AdminRolesGuard('superadmin')` | One staff member's display name: `{ id, displayName }` (the email where no name is set). Any account status; `404` for an unknown id. Used for "Recorded ... by name" on the vetting card. |
| `PATCH /admin/staff/:id/role` | `AdminJwtAuthGuard` + `AdminRolesGuard('superadmin')` | Reassign the TARGET `AdminUser`'s `role` to one of `editor`/`moderator`/`superadmin`/`tournament_coordinator`. |
| `PATCH /admin/staff/:id/status` | `AdminJwtAuthGuard` + `AdminRolesGuard('superadmin')` | Set the TARGET `AdminUser`'s `accountStatus` to `active`/`deactivated` (Decision Log #193). |

| `DELETE /admin/staff/:id` | `AdminJwtAuthGuard` + `AdminRolesGuard('superadmin')` | Remove a staff account and keep its history (Decision Log #864). See "Removing a staff account" below. |
| `POST /admin/staff` | `AdminJwtAuthGuard` + `AdminRolesGuard('superadmin')` | Provision a new `AdminUser` (Decision Log #191). Body: `email`, `fullName`, `role`, optional `temporaryPassword`. |

---

## Who may view — a deliberate divergence from the rest of Section 4.8

Every other Section 4.8 module that gates GET at all admits a second
role alongside `superadmin`: `ModerationModule`/`AdminUsersModule` admit
`moderator`; `AdminContentModule`/`MediaModule` admit `editor`. This
module admits **neither** — `GET /admin/staff` is `superadmin`-only, the
same shape `AdminStaffVettingModule`'s own `PATCH
/admin/users/:id/child-safety-vetting` already uses (that module has no
GET at all, but its own reasoning for superadmin-only access is the
direct precedent this module follows for both its routes).

**Reasoning**: an editor or a moderator has a real, ordinary task
elsewhere in the Admin Console that depends on visibility into *their
own job's* resource — a moderator needs `GET /admin/users` (platform
Users) to actually moderate; an editor needs `GET /admin/articles` to
actually edit. Neither role has any task anywhere in this codebase that
depends on seeing the full roster of admin/moderator/superadmin staff
accounts and their exact role assignments. Deciding who else gets
visibility into (and, separately, write access over) who holds what
level of trust on this platform is a step above ordinary
moderation/editorial access — the same category `AdminStaffVettingModule`'s
own README already argues for child-safety vetting: "Deciding who is
trusted with child-safety vetting is a step above ordinary
report-moderation access; only a superadmin may record it." Deciding
*who is trusted with what role at all* sits at least as high.

---

## Naming: a dedicated `admin/staff` prefix, not a third meaning for `admin/users`

`AdminUsersController` already uses `admin/users` for platform `User`
management, and `AdminStaffVettingController` already reuses the same
prefix — disclosed as a deliberate overlap — for `AdminUser` child-safety
vetting. That controller's own header comment explicitly warns: "a
future reader should not assume both routes act on the same model just
because they share a prefix." Reusing the same prefix a THIRD time, for
a third distinct concern (role assignment) on the same `AdminUser`
resource the vetting module already overlaps onto, would compound
exactly the confusion that comment exists to flag rather than resolve
it. This module instead uses its own, unambiguous prefix — `admin/staff`
— naming the resource (AdminUser staff accounts) directly. No route
collision risk either way: `admin/staff` is a completely distinct path
segment from `admin/users`.

**Why a dedicated module, not folded into `AdminStaffVettingModule`**:
despite being the same `AdminUser` resource, role assignment and
child-safety vetting are different concerns with different guard
histories and different write shapes — the same "one module per
Section 4.8 sub-resource" precedent `admin-users/README.md` and
`admin-staff-vetting/README.md` both already state for why
Moderation/AdminContent/AdminUsers/AdminStaffVetting are four separate
modules despite all being Section 4.8 admin surfaces.

---

## Write shape: role-only, no self-role-change restriction, one safety guard

`UpdateAdminRoleDto` accepts a single required `role` field. This
endpoint writes **only** `AdminUser.role` — `fullName`/`email`/`phone`
already have `PATCH /admin/profile` (self-service only);
`childSafetyVetted`/`vettedAt`/`vettedByAdminId` already have `PATCH
/admin/users/:id/child-safety-vetting`; `accountStatus` now has its own
dedicated `PATCH /admin/staff/:id/status` (see below, Decision Log #193)
and this
endpoint does not add one.

**No self-role-change restriction is imposed** — mirrors
`AdminStaffVettingService.setChildSafetyVetting`'s own "nothing in the
task brief asked for this to be blocked" precedent. A superadmin may
change their own role, including demoting themselves.

**The one safety guard this module adds beyond the literal task ask,
disclosed rather than silently built in**: demoting the LAST remaining
active superadmin is rejected with a `409`. There is no self-service
admin/moderator registration endpoint (Decision Log #191) and — until
this module existed — no way to promote anyone to superadmin at all
short of a direct DB write. If every active superadmin account ever
demoted itself (or each other), this endpoint itself would become
permanently unreachable, and recovering would require exactly the same
direct-DB-insert Decision Log #191 already requires for account
creation. A single `COUNT` query — checked ONLY when the target's
*current* role is `superadmin` and the *new* role is not — closes that
one irreversible failure mode:

```ts
if (target.role === 'superadmin' && dto.role !== 'superadmin') {
  const remainingActiveSuperadmins = await this.prisma.adminUser.count({
    where: { role: 'superadmin', accountStatus: 'active', id: { not: targetAdminId } },
  });
  if (remainingActiveSuperadmins === 0) throw new ConflictException(...);
}
```

- Promotions (`editor`/`moderator` → anything, or anything →
  `superadmin`) never trigger the count query at all.
- A superadmin re-assigning themselves to `superadmin` (a no-op write)
  never trips the guard — the target's *current* role and the requested
  role are the same, so the `dto.role !== 'superadmin'` half of the
  condition is false.
- The count deliberately excludes the target itself (`id: { not:
  targetAdminId } }`) — so a genuinely sole superadmin cannot demote
  themselves either, the same as they could not be demoted by anyone
  else.
- **Deactivated superadmin accounts do not count as "remaining"** —
  `AdminUser.accountStatus` already exists (`active`/`deactivated`,
  mirrors `User.accountStatus`'s convention) and a deactivated admin
  cannot authenticate (`AdminAuthService.login()` already checks it), so
  counting a deactivated superadmin as a safety net would be a false
  sense of security.

This is a real, disclosed judgment call beyond the task's literal
"build endpoints to view and assign role" ask — flagged here rather
than silently added, matching this codebase's own "state the reasoning,
flag if uncertain" convention.

---

## `PATCH /admin/staff/:id/status` — resolving Decision Log #193

`AdminUser.accountStatus` (`active`/`deactivated`) existed from
`sprint-2/admin-console-account-entity` onward and `AdminAuthService.login()`
already checked it, but nothing ever wrote it — Decision Log #193's own
text: "it exists so a future superadmin-facing 'suspend this
admin/moderator' action can instantly block login... but nothing here
builds that action." `feat/admin-staff-status` is that action.

`UpdateAdminStatusDto` accepts a single required `status` field, one of
`active`/`deactivated` — a narrower value set than `UpdateUserStatusDto`'s
own `active`/`suspended`/`deleted` (`admin-users` module), since there is
no admin-side `pending_deletion`/hard-delete concept here at all; this
endpoint only ever suspends or restores login access, never removes the
row (removing an `AdminUser` would orphan `Article.authorAdmin`/
`Report.reviewedByAdminId` attribution history — out of scope, not asked
for).

**No restriction on moving ANY admin into `active` or `deactivated` from
whatever their current status is** — mirrors
`AdminUsersService.updateUserStatus`'s own "this is a moderation action"
reasoning; there is no self-service `accountStatus` write for `AdminUser`
at all (unlike `User`'s deactivate/reactivate pair) for this to collide
with.

**The one safety guard this endpoint adds, mirroring `PATCH
/admin/staff/:id/role`'s own last-active-superadmin guard exactly**:
deactivating the LAST remaining active superadmin is rejected with a
`409`, for the identical reason a demotion is — a deactivated admin
cannot authenticate, so deactivating the sole active superadmin would
make this very endpoint permanently unreachable. Both guards now share
one private helper (`assertNotLastActiveSuperadmin`) rather than two
copies of the same `COUNT` query; the query's shape and every existing
`updateAdminRole` test's assertion on it are unchanged.

**A deactivation additionally revokes every existing session for the
TARGET admin** (`AdminTokenService.revokeAllSessionsForAdmin`, already
exported by `AdminAuthFoundationModule` — no new module wiring needed) —
the same "blocking future logins is meaningless if current tokens keep
working" reasoning `AuthService.deactivateAccount` and
`AdminUsersService.updateUserStatus`'s own `suspended` branch already
apply for their resources. Reactivating does not re-issue anything; the
admin simply logs in again.

Audited as `admin_user.status_updated` (`ADMIN_ACCOUNT_STATUS_UPDATED`,
`admin-action-log.constants.ts` — mirrors `USER_STATUS_UPDATED`'s naming
for the `User`-side equivalent), detail `status=<active|deactivated>`,
CALLER as `adminId`, TARGET admin as `targetId` — same convention as
every other call site in this module.

---

## Response shape: an explicit allowlist, never a spread of the raw row

`ADMIN_STAFF_SELECT` (`id`, `email`, `fullName`, `role`, `accountStatus`,
`createdAt`, plus `childSafetyVetted`/`vettedAt`/`vettedByAdminId` — see
below) is a Prisma `select` clause, not `{ ...adminUser }` — the
same "never leak `passwordHash`" discipline
`admin-response.mapper.ts`'s `toAdminSummary`,
`admin-users.service.ts`'s `USER_LIST_SELECT`, and
`admin-staff-vetting.service.ts`'s `ADMIN_STAFF_VETTING_SELECT` already
apply for their own resources. `accountStatus`/`createdAt` are included
on the list/write response even though this module never writes either
— the real conversion of `SettingsRolesPage.tsx` (see below) shows
whether a listed admin account is still active.

**`childSafetyVetted`/`vettedAt`/`vettedByAdminId` were added to this
select afterwards** (`apps/admin` frontend-conversion follow-up, not a
new endpoint or a schema change — all three columns already existed on
`AdminUser`, added by `schema/report-severity-escalation-admin-vetting-application`).
Reasoning: `AdminStaffVettingModule`'s own `PATCH
/admin/users/:id/child-safety-vetting` is PATCH-only — there is no GET
anywhere that exposes another admin's current vetting status — so once
`RoleFormPages.tsx`'s `EditRolePage` needed to render a real
vetted/not-vetted toggle for a specific admin, it had nothing to read
that state from. Rather than add a second GET endpoint duplicating
`GET /admin/staff`'s own per-admin lookup shape, this module's existing
select was widened to also carry the three columns — `GET /admin/staff`
and `PATCH /admin/staff/:id/role` are otherwise completely unchanged
(same guards, same DTOs, same write behaviour), and `PATCH
/admin/users/:id/child-safety-vetting` itself was NOT touched. This
module still never *writes* any of the three fields — `updateAdminRole`
only ever sets `role`; an existing vetting record survives a role
change untouched, and its own select was already this same constant.

---

## Matching the existing frontend stub — now converted

`SettingsRolesPage.tsx`'s roles table and `RoleFormPages.tsx`'s
`EditRolePage` (frontend follow-up, `feat/admin-roles-vetting-wiring`)
are wired to `GET /admin/staff` (the list) and `PATCH
/admin/staff/:id/role` (the Edit form's role reassignment), plus the
new child-safety-vetting toggle described above, wired to
`AdminStaffVettingModule`'s own `PATCH
/admin/users/:id/child-safety-vetting`, plus (this PR,
`feat/admin-staff-status`) an "Active" / "Deactivated" status control on
the same `EditRolePage`, wired to `PATCH /admin/staff/:id/status`, and an
account-status pill on each `SettingsRolesPage.tsx` roster row (using the
`accountStatus` this module's own list select already carried). There is
no `GET
/admin/staff/:id` — `EditRolePage` is reached from the roles list's own
"Edit" link, which passes the row's already-fetched `AdminStaffListItem`
via router `state` (the same `ReportDetailPage.tsx`/`MediaPreviewPage.tsx`
precedent); a direct visit or refresh falls back to
`apps/admin/src/api/adminStaff.ts`'s `findStaffById`, which re-lists
(bounded to a few pages) and searches client-side, same shape as
`findReportById`/`findMediaById`.

**`AddRolePage`/`DeleteRolePage` remain correctly out of scope and
correctly still stubs** — per Decision Log #191, there is still no
self-service admin/moderator account creation or deletion endpoint
anywhere in this codebase; "Add a New Role" is really "create an
admin/moderator account" (RoleFormPages.tsx's own header comment), which
this module's own task brief explicitly did NOT ask for ("view and
assign role", not "create or delete an account"). Building account
creation/deletion here would be real, unscoped new architecture (its
own password-provisioning/email-verification concerns) well beyond this
module's literal brief.

---

## Testing

**Mocked suite only** (`admin-staff-roles.service.spec.ts`,
`admin-staff-roles.controller.http.spec.ts`) — no e2e spec added.
`updateAdminRole`/`updateAdminStatus` are both plain
`prisma.adminUser.update()` writes to an existing `String` column, with
a shared plain `count()` read as their one guard, and
`updateAdminStatus`'s one extra step (`AdminTokenService.
revokeAllSessionsForAdmin`) is itself already covered by
`admin-token.service.spec.ts`'s own tests — no raw SQL, no transaction,
and no new relation/constraint (neither `role` nor `accountStatus` is an
FK, and neither carries a unique/check constraint). None of
`test/README.md`'s three e2e-add triggers apply, the same conclusion
`admin-action-log/README.md` and `admin-content/README.md` already
reached for their own analogous plain-write/plain-read modules. Real
`AdminUser` row behaviour (a genuinely persisted `role`/`accountStatus`
write against Postgres) is exercised indirectly by every other e2e spec
that already seeds `AdminUser` rows with a specific role/status and
asserts on `AdminRolesGuard`/`AdminAuthService.login()` behaviour (e.g.
`test/admin-staff-vetting.e2e-spec.ts`; `admin-auth.service.spec.ts`'s
own **mocked** — not e2e — "rejects login for a deactivated admin
account with the same generic message" test, which already proves
`AdminAuthService.login()` rejects whatever this endpoint writes); none
of those specs assert on this module's own three routes, since this
module didn't exist (or, for `/status`, this route didn't exist) when
they were written.

Covers: role-gating (editor AND moderator both 403 on ALL THREE routes —
distinct from every other role-gated module in this codebase except
`AdminStaffVettingModule`, which all admit moderator on GET, superadmin
admitted on all three); `GET /admin/staff`'s cursor/role-filter/pagination
logic (mirrors `admin-users.service.spec.ts`'s own shape); DTO
validation (missing/invalid `role`/`status`, `status: 'suspended'`
rejected — that's a `User`-only value, not a real `AdminUser` one, an
unrecognised extra field under `whitelist: true, forbidNonWhitelisted:
true`); the shared last-active-superadmin guard (rejects when zero OTHER
active superadmins remain on EITHER a demotion or a deactivation, allows
when at least one does, never trips on a promotion, a same-role no-op
write, a status no-op re-confirmation, or an already-deactivated target,
excludes the target itself from the count so a sole superadmin cannot
self-demote or self-deactivate); `updateAdminStatus` revoking every
session ONLY on the `deactivated` branch (never on `active`); that the
response never leaks `passwordHash`; and the `AdminActionLogService.record()`
wiring for both routes (called only on a successful write, with the
CALLING superadmin as `adminId` and the TARGET admin as `targetId`,
actions `admin_user.role_changed`/`admin_user.status_updated` — never
called on a 404 or 409 rejection path).

**Verification, all re-measured directly.** See this PR's own commit
message / PR description for the exact before/after suite counts.
`npx tsc --noEmit`, `npm run lint`, and `nest build` are all clean.

---

## Not built (flagged, not silently decided either way)

- **No `POST /admin/staff` (create an admin/moderator account) or
  `DELETE /admin/staff/:id`.** Per Decision Log #191, there is still no
  self-service admin/moderator registration — accounts are provisioned
  by direct DB insert. This PR's own task brief scoped strictly to
  "view and assign role," not account lifecycle; `AddRolePage`/
  `DeleteRolePage` in `RoleFormPages.tsx` correctly remain stubs.
- **No whole-row single-admin lookup.** `GET /admin/staff/:id` answers the
  display name only. `EditRolePage`'s
  own "no dedicated GET, use router state + a bounded fallback listing"
  workaround is disclosed above, matching the same real gap
  `api/moderation.ts`'s `findReportById` and `api/adminMedia.ts`'s
  `findMediaById` already carry for their own resources. A real one
  would remove that workaround entirely.
- **No append-only role-/status-change HISTORY on `AdminUser` itself** —
  only the current `role`/`accountStatus` value is stored, same "this
  model only tracks the MOST RECENT state of an admin-recorded decision"
  limitation `admin-staff-vetting/README.md` already discloses for
  `vettedAt`/`vettedByAdminId`. A full history now exists in
  `AdminActionLog` (`admin_user.role_changed`/`admin_user.status_updated`
  rows), even though `AdminUser.role`/`.accountStatus` themselves don't
  carry it.
- **No must-reauthenticate-to-deactivate / no confirmation step** on
  `PATCH /admin/staff/:id/status` — unlike `User`'s own self-service
  `deactivateAccount`/`deleteAccount` (which both require the caller to
  re-enter their own password), this is an ADMIN acting on a DIFFERENT
  admin's account, already behind a real superadmin session — the same
  "already authenticated, no re-auth step" posture `PATCH
  /admin/users/:id`/`PATCH /admin/staff/:id/role` both already have for
  their own admin-on-someone-else actions.
- **No rate limiting beyond the shared admin-console session/guard
  posture.** Every write here already requires a real superadmin
  session; no additional `@AuthRateLimit()`-style throttle was added,
  matching `AdminStaffVettingController`'s own precedent (that route
  also carries none).

---

## Files

```
admin-staff-roles.module.ts                       — wires AdminAuthFoundationModule + AdminActionLogModule
admin-staff-roles.service.ts                       — AdminStaffRolesService, all business logic
admin-staff-roles.controller.ts                    — GET /admin/staff, PATCH /admin/staff/:id/role, PATCH /admin/staff/:id/status, POST /admin/staff
admin-staff-roles.constants.ts                     — ADMIN_USER_ROLES, ADMIN_STAFF_ACCOUNT_STATUSES, page-size defaults
cursor.util.ts                                     — (createdAt, id) keyset cursor, this module's own copy
dto/list-staff-query.dto.ts
dto/update-admin-role.dto.ts
dto/update-admin-status.dto.ts
dto/create-admin-staff.dto.ts
../admin-action-log/                               — AdminActionLogService.record(...) (own module, own README)
```


---

## POST /admin/staff � creating admin accounts (Decision Log #191)

Previously `AdminUser` rows could only be provisioned by direct DB insert.
`POST /admin/staff` (superadmin-only, same guards as the rest of this
controller) creates one from `email`, `fullName`, `role` and an optional
`temporaryPassword`.

- **Password convention.** No existing one to reuse:
  `PasswordResetService` is `User`-only, and nothing else creates an
  `AdminUser`. So: an admin-set password (min 12, `ADMIN_PASSWORD_MIN_LENGTH`; the same rule as the admin change-password), or � if omitted � a random 16-char one returned
  **once** in the response as `temporaryPassword`. The new admin replaces
  it via the existing `POST /admin/auth/change-password`. The password is
  hashed with the shared `PasswordService` (argon2id), never logged, never
  written to the action log, never returned when admin-supplied.
- **Not built:** no must-change-on-first-login flag (no such `AdminUser`
  column; would be a schema change), no invite email, no admin
  set-password/reset flow. The first superadmin is still bootstrapped by
  direct DB insert.
- Email is trimmed + lower-cased (matching `AdminAuthService.login`);
  duplicates are a 409 (pre-check plus a `P2002` race backstop). Response
  is the same allowlist as the rest of this module (no `passwordHash`).
- Audited as `admin_user.created` (detail `role=<role>`).

## The tournament coordinator role (TRN-4A, Decision Log #798)

`tournament_coordinator` is a fourth role (and `admin`, a fifth, separate from `superadmin`: founder-decided 2026-12-06, Decision Log #798 line 18, widened by line 19 and limited by #803): the temporary staff who enter and correct match results and manage fixtures for tournaments. The DTOs derive from `ADMIN_USER_ROLES`, so the create, invite, change-role and list routes accept and show it with no further change; an admin or a superadmin manages it (an admin manages editor, moderator and coordinator accounts, not admin or superadmin accounts: see below). Its email wording is `ADMIN_ROLE_EMAIL_DETAILS.tournament_coordinator` (label "tournament coordinator", one sentence; a default the founder can veto). A change of role is audited as `admin_user.role_changed` with the new role in the notes, as before, and takes effect at once: the target's sessions are ended after the change commits (see "Fresh caller, one transaction, audit with the write" below).

**Access is deny by default.** `AdminRolesGuard` lets a route that names no role through to every admin, so the routes that named none (action-log read, dashboard, search, contest admin) now name `editor`, `moderator` and `superadmin` explicitly, and the role matrix spec (`admin-role-matrix.spec.ts`) walks every controller and fails if a route lets the coordinator in unexpectedly. The coordinator has the same two-factor, password and session rules as any admin. The one place it reaches a person's contact detail is the logged emergency-contact reveal on a match (see `tournaments/README.md`). See `tournaments/README.md` for the exact routes it can reach.

## The `admin` role (TRN-4A follow-up, founder-decided 2026-12-06)

The `admin` role ranks next to `superadmin` and above every other role. `AdminRolesGuard` and the admin search use one rule, `roleMeetsGate` (`modules/admin/guards/admin-role-access.ts`): an admin passes every gate that names `superadmin`, unless the route or controller is marked `@SuperadminOnly()` (only the child-safety vetting route today). So every route above that says `AdminRolesGuard('superadmin')` is open to an admin as well.

An admin manages `editor`, `moderator` and `tournament_coordinator` accounts, and **never an `admin` or a `superadmin` account** (TRN-4A2, Decision Log #803, founder-decided 2026-12-06 late: an admin and a superadmin are equals, so only a superadmin manages them). For a caller who is not a superadmin, each of these is a 403 with code `superadmin_only`:

- creating an account whose requested role is `admin` or `superadmin`;
- changing the role of an account whose current role is `admin` or `superadmin`, or changing any account to `admin` or `superadmin` (so an admin cannot promote an editor to admin, nor themselves, nor change their own role);
- deactivating or reactivating an `admin` or `superadmin` account (`PATCH :id/status`);
- resetting the two-factor of an `admin` or `superadmin` account (`POST :id/two-factor/reset`; nobody resets their own through this route, as before).

The one rule is `admin-staff-roles.rules.ts` (pure, no database); `AdminStaffRolesService.assertMayManage` applies it. The target's role is read **fresh from the database inside the transaction that writes**, never from the request body or the token: the role and status writes are a compare-and-swap on the role just read (a role that moved in between is a 409 and nothing is written), and the two-factor reset re-reads the role inside the reset transaction (a refusal rolls the clearing back). The check runs before the last-active-superadmin and "two-factor not enabled" 409s, so the route order never changes the answer. A superadmin is unchanged. The child-safety vetting route (`PATCH admin/users/:id/child-safety-vetting`) is the only other route that acts on another staff account, and it stays `@SuperadminOnly()`. An admin's own password, profile and two-factor settings (the self routes) are unchanged.

**`actionsAllowed` on each list row.** `GET /admin/staff` still returns admin and superadmin rows to an admin, so the screen can show them, and each row carries `actionsAllowed: { changeRole, assignableRoles, deactivate, resetTwoFactor }` for the CALLER (`deactivate` covers reactivate, one route does both; `assignableRoles` is the roles the caller may change that row to, empty when `changeRole` is false). It is a hint of the role rule only, so the Console does not have to guess; the server enforces every rule again on the request and also applies the state guards the hint does not model (the last active superadmin, a reset of an account with no two-factor). The create, role and status responses do not carry it. `admin-role-matrix.spec.ts` asserts the rank rule across every controller, and `admin-staff-roles.admin-rule.spec.ts` checks the rule for every route and role pair and the hint against a real attempt.

---

## Removing a staff account (sprint-6/admin-remove-staff-account, Decision Log #864)

`DELETE /admin/staff/:id`, superadmin only. A role cannot be deleted (the roles are a fixed list); this removes a staff
**member** and keeps what they did. The row is **not** deleted: every `AdminUser` reference is `onDelete: Restrict`
(Report x5 FKs, AccountHold x2, ContactEnquiry, Article, Tournament x2, TournamentEntry, TournamentPlayer, TournamentMatch x2,
Competition, GuardianNoticeWithhold, AdminActionLog, plus plain-string columns such as `revokedByAdminId` and
`setAsideByAdminId`, and the self-relation `vettedByAdminId`). In one transaction:

- `accountStatus` becomes `removed`; `removedAt` and `removedByAdminId` (plain columns, migration `20261214090000`) are set.
- `fullName` becomes `Former staff member` (so every place that shows a name, including the Blog byline, the Articles list,
  Activity and moderation history, shows that); `email` becomes `removed-<id>@removed.invalid` (unique, never deliverable,
  and the real address can be added as a new staff account later); `phone` is cleared; `passwordHash` becomes an unusable
  value; the two-factor secret fields are cleared and every `AdminBackupCode` row is deleted.
- Kept: the vetting fact and date (`childSafetyVetted`, `vettedAt`, `vettedByAdminId`), a safeguarding record. `AdminUser`
  holds no personal vetting notes.
- One `admin_user.staff_removed` audit row (actor, target id, notes `staff_removed`; no personal data of the target).
- After the commit every access and refresh token of the target is revoked.

Refused with no side effect: yourself (409), an account already removed (409), the last active superadmin (409), an unknown or
removed id on every other staff route (404). `GET /admin/staff` and the admin search exclude removed accounts; `PATCH
role/status` and the two-factor reset treat a removed account as not found, so it cannot be reactivated. No email is sent.
The schema has no moderation claim, review assignment or coordinator assignment keyed to an admin, so there is nothing to release.

## Staff password recovery (TRN-4O1, Decision Log #871; founder-approved 2026-12-10)

A staff member who forgets their password used to be locked out: the only staff reset was two-factor, and a temporary password could only be set at creation. Now a superadmin can send them a one-time "set a new password" link. Nobody sees a password or a link except the person who receives the email.

| Route | Who | Codes |
|---|---|---|
| `POST /admin/staff/:id/password-reset` | superadmin, any role; `admin` only for editor, moderator and tournament coordinator targets (same `assertMayManage` rule, Decision Log #803) | `200 { "sent": true }` and nothing else. `403 superadmin_only`; `409 cannot_reset_own_password` (use Change password); `404` unknown or removed account; `409 staff_account_not_active` (deactivated); `429` too many requests; `503 staff_reset_email_failed` ("We couldn't send the email. Try again later.") |
| `POST /admin/auth/reset-password` | public; the one-time token in the body is the credential | `200` password changed. `401 reset_link_unusable` ("This link can't be used. It may have expired or been used already.") for every bad token, never saying which. `400` for a new password under 12 characters (same rule as change-password; the token is not used up). `429` per IP |

- **Token.** The user password reset's own scheme (`ResetTokenStore`: 32 random bytes, only a SHA-256 hash stored, constant-time compare, single use, one outstanding token per owner so a new request replaces the old, expiry `RESET_TOKEN_TTL_MINUTES`, default 60), under its own Redis namespace `admin:password-reset` (`AdminResetTokenStore`), so a user token never opens a staff reset or the other way round. Redis only, like the user reset: no migration, no new table.
- **Email.** `sendStaffPasswordResetEmail`, template `staff-password-reset`, to the staff member's own address; link `ADMIN_APP_BASE_URL` + `/reset-password?token=...`. It carries no password and no legal-review tag. The send result is now returned (`dispatch` resolves true only when the provider accepted the mail); if the provider is missing, `ADMIN_APP_BASE_URL` is unusable or the send fails, the token is withdrawn again and the route answers 503. The template is on the quiet list: no recipient, link or token is written to a log.
- **Using the link.** Sets the password with the same rule as change-password, marks the token used, and ends every session and refresh token of the account. Two-factor is not touched: the person still needs their authenticator or a backup code to sign in (a lost one is the existing `POST /admin/staff/:id/two-factor/reset`). A link for an account that was deactivated or removed after it was sent gets the same unusable answer.
- **Limits** (fixed numbers in `auth-limits.constants.ts`, charged only after the authority, self, removed and deactivated checks pass): 3 links per target per hour, 10 per superadmin per hour; the public route 10 per client IP per 15 minutes (replaces the global write limit on that route, as `forgot-password` does).
- **Audit.** `admin.staff_password_reset_requested` (actor = sender, target = staff id, no notes; written inside the transaction that checked the caller and the target, so before the token, the limits and the email: a request that passed the checks is on the trail even if the email then fails) and `admin.staff_password_reset_completed` (actor and target = the staff member, no notes). Neither holds an address, token or password. Read like every other row: a superadmin and an admin read the whole log, any other role only its own rows (so a staff member sees their own "completed" row). The role matrix spec stays default-deny; the one new public route `POST admin/auth/reset-password` is listed beside the other pre-sign-in admin routes.
- **List hint.** Each row of `GET /admin/staff` carries `actionsAllowed.sendPasswordReset`: true when the caller may manage that role, it is not the caller's own row and the account is active.
- **Not built.** No screens (TRN-4O3). No self-service "Forgot password" on the admin sign-in page (a separate decision). `docs/first-superadmin.md` covers creating the first superadmin only and says it is not a password reset, so a sole superadmin who forgets their password has no documented recovery yet.

## Fresh caller, one transaction, audit with the write (`admin-session-handling`)

- **The caller is read from the database inside the transaction** that makes the change: create staff, role change, status change, two-factor reset, password-reset link, removal and child-safety vetting. The role and status the token or the request carries are not used for the decision. A caller who is missing, deactivated or removed gets the same `401 Invalid or expired admin access token` as an invalid token; a caller whose current role no longer reaches the route gets the existing `403 superadmin_only` (removal and vetting stay with the `superadmin` role alone; the `admin` role does not pass them).
- **Last active superadmin, race-safe.** The transaction starts with one `SELECT ... FOR UPDATE` over the caller's row and every active superadmin row, in id order, and only then counts the other active superadmins. Two simultaneous changes that would each leave one superadmin queue on that lock and the second is refused (409). A row lock was chosen over serializable isolation with a retry because it is deterministic: no retry loop and no spurious failure to explain. The two-factor reset reads the caller without the lock (the reset has already locked the target; a second lock order could deadlock) and does not touch the last-superadmin count.
- **The audit row is part of the write.** `AdminActionLogService.record(..., tx)` takes the transaction client; every staff write above passes it, so the change and its row commit or roll back together. Email stays after the commit (the account-created email, the reset link).
- **Sessions end on a role change and on a deactivation.** After the commit, every session of the target is revoked. A role change ends them only when the role really changed. If the session store (Redis) cannot be reached the change stays committed and the response says so: `sessionsEnded: false` plus `warning` ("The change was saved, but the sessions could not be ended right now. They stop working at their next request.") (the account is still blocked at its next request by the per-request database read). `sessionsEnded: true` otherwise; the field is absent when nothing needed ending (an unchanged role, a reactivation). Removal and the two-factor reset still fail the request if the revocation fails, as before.
- **Vetting is cleared with the change.** A deactivation, or a role change that really changes the role, sets `childSafetyVetted=false` and clears `vettedAt` and `vettedByAdminId` in the same update; the audit note gains `;vetting_cleared` when the account was vetted. A reactivation does not restore it. Removal keeps the vetting fact, as before.
