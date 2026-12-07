# TRN-4A2 report: the admin role manages staff, but not other admins or superadmins (API only)

Branch `trn-4a2-admin-role-staff-rule`, from `main` `1c32a4b` (TRN-4A merged). Decision Log #803, register B-415, Section 340. The numbers are the next free ones at the time of writing. They were first taken as #799 and Section 336; when `main` moved (A8-E took #802 and Section 339, and the TRN-4A code already cites #799 and #800) they were renumbered, and `main` was merged into this branch. API only: no web, no Figma, no migration, no schema change. The pull request is not merged.

## What the founder decided (2026-12-06, late)

- The `admin` role stays. It was missed from the whole Admin system at the start and is kept as a general role, ranking next to the superadmin and above every other role.
- An admin must NOT create or manage other admins: an admin and a superadmin are equals. Only a superadmin creates, promotes to, changes, deactivates, reactivates or resets the two-factor of an `admin` or a `superadmin` account.
- The TRN-4A defaults that stand: only a superadmin can mark someone child-safety vetted (`@SuperadminOnly()`); an admin reads the whole action log.

## What changed

1. **One rule, `admin-staff-roles.rules.ts`** (pure, no database). `mayActOnStaffRole(callerRole, targetRole)`: a superadmin may act on every role; anyone else only on a role that is not `admin` or `superadmin`. `mayAssignStaffRole` is the same rule applied to the role being given. The staff service (`assertMayManage`) and the list hint both call it, so the hint cannot drift from the enforcement. It replaces the old `assertMayTouchSuperadmin`, which covered `superadmin` only.
2. **Where it is enforced**, always as the same coded 403 `superadmin_only`, for a caller who is not a superadmin:

   | Route | Refused when |
   |---|---|
   | `POST admin/staff` (create; there is no separate invite route) | the requested role is `admin` or `superadmin` (before anything is read) |
   | `PATCH admin/staff/:id/role` | the target's current role is `admin` or `superadmin`, or the new role is (so: an admin cannot promote an editor to admin, cannot promote themselves, cannot change their own role at all) |
   | `PATCH admin/staff/:id/status` | the target's current role is `admin` or `superadmin` (deactivate and reactivate alike) |
   | `POST admin/staff/:id/two-factor/reset` | the target's current role is `admin` or `superadmin`; resetting your own is still the separate 403 `cannot_reset_own_two_factor` |

   An admin keeps full management of `editor`, `moderator` and `tournament_coordinator` accounts. A superadmin is unchanged.
3. **Other staff routes that act on another staff account** (searched with `adminUser.update/create/delete`, the controllers under `admin/staff` and `admin/users`, and the two-factor repository): the only one besides the four above is `PATCH admin/users/:id/child-safety-vetting`, already `@SuperadminOnly()`. The writes in `admin-profile.service.ts`, `admin-auth.service.ts` (change password) and the two-factor enrol/disable/regenerate routes act on the caller's own account from the token. `scripts/create-first-superadmin.ts` is an operator script, not a route. Nothing else needed the rule.
4. **Fresh read in the same transaction.** The role and status writes now run in `$transaction`: the target is read inside it, the rule is applied to that stored role (never the request body or the token), and the write is a compare-and-swap on the role just read (`where: { id, role }`). If the role moved in between, nothing is written and the answer is 409 ("changed by someone else, reload"). The last-active-superadmin guard reads inside the same transaction. The two-factor reset reads the role once before starting (so the 403 comes before the "not enabled" 409) and again inside the reset transaction (a refusal there rolls the clearing back). The role check runs before the last-active-superadmin 409 and the "not enabled" 409, so the route order never changes the answer.
5. **`actionsAllowed` on each `GET admin/staff` row** (the existing list; no new endpoint, and there is no detail route): `{ changeRole, assignableRoles, deactivate, resetTwoFactor }` for the caller. `deactivate` covers reactivate (one status route does both). `assignableRoles` lists the roles the caller may change the row to, so the Console need not offer "admin" to an admin; it is empty when `changeRole` is false. An admin's own row has every action off. The hint models the role rule only; the server enforces everything again and also applies the state guards the hint does not model (the last active superadmin, resetting an account with no two-factor). The create, role and status responses do not carry it. `listStaff` now takes the caller (`{ id, role }`), which the controller passes from the token.
6. **Self-service is unchanged.** An admin changes their own password, profile and two-factor settings through `admin/auth/*` and `admin/profile`, which name no role and take the account from the token (`admin-role-matrix.spec.ts` pins them as open to every admin). An admin may not change their own role (point 2).
7. **Wording.** `ADMIN_ROLE_EMAIL_DETAILS.admin` now reads "...and manage editor, moderator and tournament coordinator accounts." (it no longer promises more); the super admin sentence says it manages staff accounts and roles "including admins and other super admins". The header comments in `admin-staff-roles.constants.ts`, the `admin-staff-roles` README (endpoint rules, the `admin` section, the coordinator section) and the `tournaments` README now say the same. In `docs/trn-4a-report.md` the admin sentence, the limit (1) and question 2 carry a dated pointer to this change instead of being rewritten.

## Tests

- New `admin-staff-roles.admin-rule.spec.ts` (77 tests): for change-role, deactivate, reactivate and reset-two-factor, an admin gets 403 `superadmin_only` on an `admin` and on a `superadmin` target (and nothing is written, revoked or logged) and succeeds on `editor`, `moderator` and `tournament_coordinator` targets, a superadmin succeeds on all five; for create, the same with the requested role; an admin cannot promote an editor to `admin` or `superadmin`, cannot promote themselves, cannot change their own role or status; the stored role wins over the request body; 403 comes before the last-superadmin and "not enabled" 409s; a concurrent role change gives 409 on role and status, and a target promoted between the first read and the reset write is refused inside the reset transaction; own-account two-factor reset stays a separate 403; and a **table-driven spec that, for every caller role (superadmin, admin) and every target role (plus the caller's own row), checks `actionsAllowed` against a real attempt** of each route, including every possible new role. The `listStaff` test checks an admin still sees admin and superadmin rows, each with its hint.
- Existing `admin-staff-roles.service.spec.ts` (mock now supports `$transaction`; the two `update` expectations carry the role guard; the old "admin role" block, which asserted an admin could create an admin, was replaced by the new file) and `admin-staff-roles.controller.http.spec.ts` (list passes the caller; an admin reads the list).
- `test/tournament-matches.e2e-spec.ts`: the staff test used to assert that an admin creates an admin (201); it now asserts 403 on create, promote, change, deactivate and reset for an admin and a superadmin target, the hints on the list, and that a superadmin still can. **Edited but not run** (needs a real Postgres).

## Checked

- `npx jest src/modules/admin-staff-roles` (4 suites) passes, as do the guard specs (`src/modules/admin/guards`) and the three other specs that import the staff service or its role wording (`admin-search.service.spec.ts`, `registration-email.account-emails.spec.ts`, `account-emails.send-points.spec.ts`): all 9 suites pass.
- `npx tsc --noEmit -p tsconfig.json` in `services/api` is clean; a temporary config that also included all of `src/**` (specs) and `test/tournament-matches.e2e-spec.ts` is clean too.
- Docs: the Build Plan docx reopened with python-docx (663 rows in the Decision Log table, no duplicate numbers, #803 present) and converted to PDF with LibreOffice.

## Not run

- Any e2e file, including the edited `tournament-matches.e2e-spec.ts` (no database here). `two-factor.e2e-spec.ts`, `transactional-emails.e2e-spec.ts` and `session-revocation.e2e-spec.ts` call the staff routes with a superadmin caller and are not expected to change, but were not run.
- The full unit suite, lint, and `prisma validate` (no schema or migration change).
- No live API, and no `apps/admin` build: the response only gains a field.

## Records

Decision Log #803 (docx row added after #798 by editing `word/document.xml` as TRN-3D1 did, plus an append-only pointer in #798's Status cell), register row B-415 (size 390 to 391, W8 82 to 83, Waves total 386 to 387, Section 3 W8 list, Section 7 row and heading "#746-#799", dated pointers on B-413 and the #798 Section 7 row), Section 340, a status log bullet, READMEs, and this report. `CLAUDE.md` needs no edit (its "where things stand" points at the status log). The docx still lacks #789 to #797, as before; not added here.

## Open, for the founder or the next task

- **Console screen (TRN-4D):** read `actionsAllowed` per row and offer only `assignableRoles` in the role picker.
- **A caller's own role comes from the access token**, like every other gate, and a role change takes effect at the next sign-in (existing behaviour, stated in the coordinator section of the README). So a superadmin who is demoted to admin keeps superadmin rights until their token is replaced. This task read the TARGET's role fresh as asked; reading the caller's role fresh, or ending a demoted account's sessions on a role change, is a separate change.
- **The two rows B-413 and B-414 have 13 cells, the header has 12** (an existing extra cell, not touched here); B-415 follows the 12-cell header.
- **Default to veto:** the field name and shape of `actionsAllowed`.
