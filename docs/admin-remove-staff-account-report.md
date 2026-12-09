# Remove a staff account (was "Delete role"): report

Branch `sprint-6/admin-remove-staff-account`. Decision Log #864, register Section 402 (main was at #863 and Section 401, confirmed). The pull request is not merged.

## What was built

- `DELETE /admin/staff/:id`, superadmin only. `AdminRolesGuard('superadmin')` also lets the `admin` role through (it is ranked next to superadmin), so the service refuses any caller that is not a superadmin with 403 `superadmin_only`. The controller http spec cannot see that rule (the service is mocked); the service spec covers it.
- Refused with no side effect (409): yourself, an account already removed, the last active superadmin (the existing `assertNotLastActiveSuperadmin`). 404 for an unknown id. A removed account is "not found" on the role, status and two-factor-reset routes, so it cannot be reactivated by them.
- One transaction: row anonymised, backup codes deleted, one audit row. After commit every access and refresh token is revoked (`revokeAllSessionsForAdmin`, what the deactivate endpoint does).
- Visibility: `GET /admin/staff` and the admin search exclude removed accounts. Every place that shows a staff name reads `AdminUser.fullName`, which is now "Former staff member", so the Blog byline (`blog.service.ts`: `author: row.authorAdmin.fullName`), Activity (`admin-action-log-read.service.ts`), moderation history, report details and guardian-notice rows show it with no per-place change. The placeholder email is never selected by those.
- `GET /admin/staff` rows carry a new `removeBlockedReason` (`self`, `last_superadmin` or null) so the Edit role page can hide the button and say why. One extra COUNT, only when the page holds an active superadmin.

## Values set on removal

| Field | Value |
|---|---|
| `accountStatus` | `removed` (new string value; `PATCH .../status` still only accepts `active` / `deactivated`) |
| `removedAt`, `removedByAdminId` | new plain columns, migration `20261214090000_admin_remove_staff_account` (additive, nullable) |
| `fullName` | `Former staff member` |
| `email` | `removed-<id>@removed.invalid` (unique; the real address can become a new staff account) |
| `phone` | null |
| `passwordHash` | `!removed` (not an argon2 string; `PasswordService.verify` returns false for it) |
| `totpSecretEncrypted`, `totpEnabledAt`, `totpLastUsedStep` | null; every `AdminBackupCode` row deleted |
| Kept | `childSafetyVetted`, `vettedAt`, `vettedByAdminId` (a safeguarding record). `AdminUser` has no vetting notes column, so there was nothing personal to clear. |
| Audit | one `admin_user.staff_removed` row: actor, target id, notes `staff_removed` |

## Every relation to AdminUser (all onDelete Restrict, so the row is kept)

Report (escalatedBy, reviewedBy, appealReviewedBy, appealRecordedBy), AccountHold (placedBy, liftedBy), ContactEnquiry.handledBy, Article.authorAdmin, Competition (createdBy), GuardianNoticeWithhold.setByAdmin, Tournament (createdBy, finishedBy), TournamentEntry.decidedBy, TournamentPlayer.ageProofDecidedBy, TournamentMatch (resultEnteredBy, confirmedBy), AdminActionLog.admin, the self-relation `vettedByAdminId`, and AdminBackupCode (Cascade, deleted on purpose). Plain string columns with no FK that keep the id: `revokedByAdminId`, `setAsideByAdminId`, `decidedByAdminId`, `updatedByAdminId`, `createdByAdminId`.

**Released assignments: none.** The schema has no moderation claim, review assignment or tournament-coordinator assignment keyed to an AdminUser (grepped `schema.prisma` for claim and assign fields), so there was nothing to return to a queue. If a later feature adds one, `removeStaff` must release it.

## Admin screens

- `/settings/roles/delete/:id` is the real screen: "Remove this staff account?", the copy from the brief, "Remove account" (navy) and "Cancel". `StubShell`, `StubBanner`, `StubButton` are gone from `RoleFormPages.tsx`; `components/stub/AdminStub.tsx` is untouched. `/settings/roles/delete` redirects to `/settings`. The Roles list's "Delete" link now goes to the screen for that person.
- Edit role has a "Remove account" card (superadmin only; own account and last active superadmin show one line instead).
- Success returns to the Roles list with "Account removed." (a `status` line). Errors show the API's message in the existing `.rl-error` callout with "Try again".
- No new CSS: the screens reuse `settings.css` classes. Text is navy; the error callout keeps the existing red left bar (the file's alert-bar convention, text stays navy).
- Measured in headless Chrome (1280, reduced motion): both buttons 40px high, 14px type. Remove account: white on navy `#282E65`. Cancel and the outline button: navy on white, 12.58:1 (computed). Body text is `#282E65` at 70% on white (the file's secondary text, 13px).

## States and screenshots (`docs/screens/admin-remove-staff-account/`)

All eight read at full size, none only on a contact sheet.

| File | State |
|---|---|
| `before-delete-role-stub-1280.png` | BEFORE, from main: the "Not available yet" stub |
| `edit-role-remove-button-1280.png` | Edit role with the Remove account card |
| `edit-role-own-account-1280.png` | Edit role on your own row: the one-line reason |
| `confirm-1280.png` | the confirm screen |
| `removing-1280.png` | the button while it runs |
| `error-1280.png` | the error with Try again |
| `roles-list-after-removal-1280.png` | the Roles list after removal, "Account removed." |

The brief also asked for a screenshot of an article by a removed author in the Articles list. **Not taken:** the admin Articles list shows no author name at all (`api/adminContent.ts` only carries `authorAdminId`), so there is nothing to show there. The author name appears on the public Blog byline, which reads `fullName` (covered by a unit assertion of the constant, not a screenshot).

## Tests run (single worker, one file at a time)

- API (jest): `admin-staff-remove.service.spec.ts` 11 passed; `admin-staff-roles.service.spec.ts` 39 passed (two list expectations updated for the new "not removed" condition); `admin-staff-roles.controller.http.spec.ts` 38 passed; `admin-staff-roles.admin-rule.spec.ts` 77 passed; `admin-role-matrix.spec.ts` 30 passed. API `tsc --noEmit` clean. The brief says "no API tests" in one place and names API specs in another; I ran only these five files.
- Admin (vitest): `removeStaff.test.tsx`, `settingsRoles.test.tsx`, `removeAccount.test.tsx`, 50 passed (the two older files had assertions about the stub and the old delete path, updated). Admin `tsc --noEmit` clean.
- The migration was **not run** against any database. `prisma generate` was run to typecheck. No lint of apps/web was run (no web file changed).
- The area CSS test the brief asks for: the area adds no CSS, so `removeStaff.test.tsx` asserts no sub-12px size in the sheet the screens use and that the stub parts are gone, rather than copying a sheet test. `settings.css` has no `:focus-visible` rule and no transitions; not added here.

## Code only (not in any Figma frame)

- Edit role "Remove account" card, own-account note (`edit-role-own-account-1280.png`) and last-superadmin note (no screenshot, one line of text).
- Confirm screen, removing state, error state, "Account removed." line (the files above).
- The not-found / load-error card on the delete screen (no screenshot).

## Not checked

Real phone, Firefox, Safari, screen reader, keyboard-only, forced colours, real API responses (the API was mocked with `page.route`), real data volumes, a real database run of the migration, a real sign-in as the removed account, Redis session revocation against a live Redis.

## Noted but left out

- The Roles list still has the older "Remove account" button that deactivates (Decision Log #472, reversible). It now sits beside a "Delete" link that really removes. Two controls with near-identical names; the founder may want the older one renamed or retired.
- Decision Log #472 said "Delete Role is a SOFT remove"; #864 supersedes it for the Delete link. The Word Decision Log was not edited; the entry is in build-register Section 402 and the status log.
- The new `removeBlockedReason` is a list-row hint only; the server enforces every rule again.
- `AdminStaffRolesService.createStaff` rejects an existing email, so re-adding a removed person's address works only because the placeholder email replaced it.
