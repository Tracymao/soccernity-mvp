# TRN-4A report: Tournament Coordinator role, matches, team sheets and results (API only)

Branch `trn-4a-tournament-matches-coordinator-backend`, from `main` `ddf628a`. Decision Log #798, register B-413 (this) and B-414 (TRN-4B, planned), Section 335. The numbers are the next free ones at the time of writing; renumber on merge if `main` moves. API, schema and migration only: no web, no Figma. The pull request is not merged.

## The 7 defaults to veto (read these first)

Each is also a numbered line of Decision Log #798, marked DEFAULT.

1. **Coordinators see all tournaments.** There is no per-tournament assignment. Every coordinator can see and edit the matches of every tournament. Built that way; the README says it is not built.
2. **Coordinators cannot read emergency contacts, except through a logged reveal for a match-day injury (built after review, founder-decided).** Coordinator, admin or superadmin, a player on that match's team sheet who is cleared now, a required reason logged before anything is shown, the emergency contact only. No rate limit and no notice to the guardian (founder: not needed).
3. **A coordinator may confirm a result at once.** A manager may dispute only inside a window a superadmin sets (`disputeWindowHours`). With no window set, managers cannot dispute. A manager may dispute once. The other team's organiser is not told of a dispute.
4. **Scorers are optional.** A result is valid with a score only. If scorers are named, their count cannot exceed the score.
5. **A walkover is a first-class result.** It names the winning side and stores the scores as null.
6. **Team sheets are optional,** name only `cleared` players (computed when read), and have an optional maximum (`teamSheetMax`) and an optional closing time (`teamSheetClosesMinutesBefore`, which stops the manager saving; a coordinator can still save).
7. **Public sheets and scorers appear only when the tournament shows player names** (`showPlayerNames`, #746 and #752), and only once the match has a result. A scorer who is no longer cleared is left out of the public list; the goal still counts.

Smaller defaults, also in #798: the score typo guard is 0 to 99; goal minute 0 to 200; shirt numbers 1 to 99; notes up to 300 characters; the three settings have bounds (sheet 1 to 99, closing 0 to 10,080 minutes, window 1 to 720 hours); a team in any match cannot be deleted and an entry in a live match cannot be withdrawn.

## What changed

- **Role** (`admin-staff-roles.constants.ts`): `tournament_coordinator` in `ADMIN_USER_ROLES`; wording in `ADMIN_ROLE_EMAIL_DETAILS` (label "tournament coordinator"; "As a tournament coordinator you can enter and correct match results and manage fixtures for tournaments."). The staff DTOs derive from the list, so invite, create, change-role and list accept and show it with no further edit. The role change is already audited as `admin_user.role_changed` with `role=<new>` in the notes.
- **Default deny.** `AdminRolesGuard` lets a route with no named role through to every admin. 10 admin routes named no role (action-log read 1, dashboard 2, search 1, contest admin 6). They now name `editor`, `moderator` and `superadmin`, so existing admins have identical access. The self-service routes (own password, profile, two-factor) stay open to every admin, with the same rules for everyone.
- **Schema.** `TournamentMatch`, `TournamentMatchPlayer`, `TournamentMatchGoal`, plus `Tournament.teamSheetMax`, `teamSheetClosesMinutesBefore`, `disputeWindowHours` (nullable ints). String columns, no Postgres enums, no backfill. Tournament delete is Cascade; every other new key is Restrict. Two hand-added CHECKs: the two sides of a match differ, and a score is not negative.
- **State machine** (`tournament-match-state.ts`) and **result rule** (`tournament-match-result.ts`): pure modules with spec tables.
- **Coordinator and superadmin routes** (`admin/tournaments/:id/matches`): create, list (with a disputed count), publish a whole stage, detail, edit, postpone, cancel, reschedule, result (enter or correct), confirm, resolve-dispute, publish, unpublish, reopen (superadmin only) and `PUT :matchId/team-sheet/:entryId`. 15 routes, plus `POST admin/tournaments/:id/start` on the tournaments controller (open to running; editor and superadmin only, never a coordinator; one `tournament.started` audit row, added after review). Audit actions `tournament.match_created | updated | postponed | cancelled | result_entered | result_corrected | confirmed | dispute_resolved | published | reopened | team_sheet_set`, target type `tournament_match`, each in the same transaction as the change. Labels added to `apps/admin` (labels only, so the parity test passes).
- **Manager routes** (`teams/:teamId/tournament-entries/:entryId/matches`): list, `GET` and `PUT :matchId/team-sheet`, `POST :matchId/dispute`.
- **Public routes:** `GET /public/tournaments/:id/matches` and `/:matchId`, with the same rate limit as the other public reads.
- **Notices:** an in-app notice (`tournament_match_result`) to both organisers when a result is entered or corrected; scores and penalties only.
- **RESTRICT-key guards:** deleting a team that is in any match is refused (409); an entry in a live match cannot be withdrawn and is left alone on reclaim; anonymising an account deletes its team sheet rows and unlinks its goals (the goal keeps its row with no player, so the score does not change).
- **Existing admin tournament routes the coordinator was added to** (exactly three, all read-only): `GET /admin/tournaments`, `GET /admin/tournaments/:id`, `GET /admin/tournaments/:id/entries`. For a coordinator these omit the organiser's name and username, the creating admin and the decision note. Nothing else was touched; `PATCH admin/tournaments/:id` stays editor and superadmin, and the three new settings need a superadmin.

## Role matrix result

`src/modules/admin-staff-roles/admin-role-matrix.spec.ts` loads every `*.controller.ts` under `src/modules`, reads the real guard and role metadata of every route behind `AdminJwtAuthGuard` (over 100 routes), and asserts that the coordinator can reach **exactly** these, and that the real `AdminRolesGuard` throws 403 on every other one. The admin (a role added after review) is checked by a different rule, below:

- Self-service (8): `POST admin/auth/change-password`, `GET` and `PATCH admin/profile`, `GET admin/auth/two-factor/status`, `POST admin/auth/two-factor/enrol/start`, `enrol/confirm`, `backup-codes/regenerate`, `disable`.
- Read-only tournament (3): `GET admin/tournaments`, `GET admin/tournaments/:id`, `GET admin/tournaments/:id/entries`.
- Matches (15): every route under `admin/tournaments/:id/matches` except `reopen`, including the logged emergency-contact reveal.

It also asserts: the only routes that name no role are the 8 self-service ones; a superadmin passes every gate; an editor and a moderator are refused on every matches route; the staff routes are superadmin only for everyone except the admin (see below); the coordinator is refused every age-proof, user, guardian, media-review, report, moderation, contact-enquiry, search, contest, dashboard and action-log route (the sensitive set is over 40 routes); on the 6 age-proof routes the coordinator gets the role 403, the same status an unvetted moderator gets from the vetting check; and the matches service never reads a date of birth, age proof, emergency contact, guardian phone or display name.

**The admin rank (founder-decided 2026-12-06, after the first review):** the admin ranks next to the superadmin and above every other role. One rule, `roleMeetsGate` in `modules/admin/guards/admin-role-access.ts`, lets an admin through every gate that names `superadmin`, except a route or controller marked `@SuperadminOnly()`. So the admin can manage staff (editor, moderator and coordinator accounts only: see TRN-4A2 below), set the three tournament settings, start a tournament, reopen a match, and reach users, age proofs, media review, moderation and every other superadmin route. The matrix spec asserts exactly that: the admin passes every superadmin gate except the `@SuperadminOnly()` ones, and the list of those is asserted too (today: the child-safety vetting route only). Three limits stay in force: (1) an admin cannot create, promote to, change, deactivate or reset the two-factor of an **admin or superadmin** account (403 `superadmin_only`, enforced in the staff service; the admin part was added by TRN-4A2, Decision Log #803, `docs/trn-4a2-report.md`); (2) the child-safety vetting check is per person, not per role, so an admin who is not vetted is still refused an age proof; (3) only a superadmin can mark someone as vetted.

The real-Postgres e2e adds the same over real tokens (a coordinator and a superadmin are in; an editor, a moderator and a user token are out; a coordinator is refused the user, age-proof, media-review, report and guardian routes; an admin does the match work and the contact reveal, sets the settings, starts a tournament, reopens a match, and reaches staff, users, age proofs and media review; an unvetted admin is refused an age proof; an admin cannot create or touch a superadmin or use the vetting route) and checks that the tournament read routes hide the organiser and the decision note from a coordinator but not from an admin.

## Migration

`services/api/prisma/migrations/20261209090000_add_tournament_matches/migration.sql`, additive, with a header comment and a rollback. It applied cleanly:

- on an empty database (and as part of the whole 103-migration chain in the e2e global setup);
- on a populated database (an admin, a tournament, an area, a stage, two teams, two entries and an editor pre-inserted): the existing rows were intact afterwards and the three new `Tournament` columns read null;
- the CHECKs reject equal sides and a score of -1, the unique `(stageId, matchNumber)` rejects a duplicate, and `prisma migrate status` reports up to date.

The populated-database check was done by hand against a scratch database; it is not an automated spec.

## Decisions with numbers

| Number | What |
|---|---|
| #798 | One entry, 18 numbered lines (FD founder-decided, BR task brief, DEFAULT): role, default deny, coordinator reach, matches as own records (FD), the paper process (FD), state machine, result rule, the three settings, dispute, scorers, walkover, team sheets, public names (follows #746 and #752), coordinator scope and no contact reveal, purge guards. |
| B-413 | This work (built). |
| B-414 | TRN-4B: fixtures, standings, progression (planned). |
| Section 335 | The "Updates" section. |

Register size 388 to 390, W8 80 to 82, Waves total 384 to 386. Forward pointers added to B-411's note and B-412's spec status. #798 supersedes no earlier entry. The Build Plan docx has a #798 row added by editing `word/document.xml` (same method as TRN-3D1); it re-reads with python-docx and converts to PDF. The docx has no #789 or #790 row, because TRN-3D2 and TRN-4C did not add them; this pass did not add them either.

## Files changed

50 files (3,778 lines added). New: the migration, `tournament-match.constants.ts`, `tournament-match-state.ts`, `tournament-match-result.ts`, `tournament-match.query.ts`, `tournament-match.shape.ts`, `tournament-match-detach.ts`, `tournament-problem.ts`, `tournament-team-sheet.service.ts`, `tournament-matches.service.ts` and `.controller.ts`, `public-tournament-matches.service.ts` and `.controller.ts`, `dto/tournament-match.dto.ts`, `admin-tournament-matches.service.ts` and `.controller.ts`, and the specs `tournament-match-state.spec.ts`, `tournament-match-result.spec.ts`, `admin-role-matrix.spec.ts` and `test/tournament-matches.e2e-spec.ts`. Changed: `schema.prisma`, the role constants, four admin controllers (roles only), the admin tournaments controller, service, DTO and module, the action-log constants, `apps/admin/src/api/adminActionLog.ts` (labels), notifications, tournament cursor, constants, notice, entries service and team lifecycle, the account anonymiser, the in-memory tournament test database, and seven existing specs whose mocks or expectations the new tables or the role touched (account deletion, grassroots, roster, dashboard, action-log controller, admin tournaments controller, staff email, write-route guards). Docs: `tournaments/README.md`, `admin-staff-roles/README.md`, `docs/build-register.md`, `docs/project-status-log.md`, the Build Plan docx, and this report.

## What was run and what was not

Run and passing:

- `prisma validate`; `tsc --noEmit` for `services/api`; `npm run lint` for `services/api`.
- `npx jest` for the whole `services/api` unit suite.
- `apps/admin` `actionLogKinds.test.ts` (label parity).
- Real-Postgres e2e: the new `tournament-matches.e2e-spec.ts` (16 tests), plus `account-deletion-sweep`, `anonymized-row-purge`, `admin-action-log-read` and `admin-search` (136 tests across those four), and the admin-staff, admin-search and action-log files re-run for the rank change (127 tests across six files).
- The migration on an empty and on a populated database (by hand).

Not run:

- The rest of the e2e suite (about 100 other files).
- Any live API, any web or admin build, any deployed environment, the Figma file (untouched).
- A load or rate-limit test of the new public routes (they reuse the existing limiter).
- An automated populated-database migration spec.
- Mail: nothing sends email for a match, so there is nothing to run.

## Not in this phase

Fixture generation, standings, tie-breaks and progression (TRN-4B); web and admin screens (TRN-4D); a rate limit and a guardian notice for the contact reveal; per-tournament assignment; a route that sets a tournament `finished`; email for match notices.

## Decided by the founder after review (2026-12-06)

- **Cancel note:** stays in `resolutionNote` (staff only). No separate column.
- **`running`:** added. `POST admin/tournaments/:id/start` moves an open tournament to running. Editor, admin and superadmin only (a coordinator cannot start a tournament), audited as `tournament.started`, 409 for any other status. Registration closes with the status itself and matches stay writable. Cancel still works on a running tournament as before. Nothing sets `finished` yet.

- **A fifth staff role, `admin`** (separate from `superadmin`; line 18 of #798, widened by line 19): the founder had forgotten it in the Admin section. First built as a coordinator-equivalent; the founder then said the admin ranks next to the superadmin and outranks every other role, so it now does everything a superadmin does **except** the superadmin-only items: it cannot create, promote to, change, deactivate or reset the two-factor of a superadmin account, and it cannot use the child-safety vetting route. It manages staff (**superseded by TRN-4A2, Decision Log #803, `docs/trn-4a2-report.md`: it manages editor, moderator and coordinator accounts only, never another admin or a superadmin**), sets the three tournament settings, starts a tournament, reopens a match, and reaches users, age proofs, media review, moderation and the rest. It sees the full tournament shape (organiser, creator, decision note), unlike a coordinator. Default wording (`ADMIN_ROLE_EMAIL_DETAILS`): "As an admin you can do everything an editor and a moderator can, run tournaments (including results, fixtures and a player’s emergency contact on match day), and manage editor, moderator and tournament coordinator accounts." (TRN-4A2 changed this sentence; the first wording said "other than super admins")
- **Per-tournament assignment:** not built, accepted. Every coordinator sees every tournament.
- **Dispute notice:** no notice to the other organiser (default accepted).
- **Contact reveal (new):** `POST admin/tournaments/:id/matches/:matchId/players/:playerId/emergency-contact` with a required reason (5 to 300 characters). Coordinator, admin and superadmin only (an editor and a moderator are refused). The player must be on that match's team sheet and cleared now; the match not cancelled; the tournament open or running (else the same plain 404, or 409). It returns the player's username and the emergency contact's name, relationship and phone, and nothing else; never cached. The reason is logged as `tournament.match_contact_revealed` before anything is shown. DEFAULT (veto-able): sheet-only. A rate limit and a guardian notice were considered and are not wanted (founder). The role matrix spec now lists this route and checks that only its file reads an emergency field.

## Questions for the founder (still open)

1. **Should an admin be able to mark someone child-safety vetted?** Today only a superadmin can (the vetting route is the one `@SuperadminOnly()` route). The vetting flag decides who may see children's age proofs and reports, so I kept it with the superadmin. Say if the admin should have it too: it is one line.
2. **Should an admin be able to create and manage other admins?** Answered by the founder on 2026-12-06 (late): no. Only a superadmin makes or manages an admin (TRN-4A2, Decision Log #803). The text of this question, as first written: "Today yes (everything except a superadmin account)."
3. **The admin reads the whole action log** (every admin's entries), as a superadmin does. A coordinator, editor and moderator see only their own. Say if that is wrong.

Dropped after your reply of 2026-12-06: the rate limit and guardian notice for the contact reveal (not needed), and the two checks on the staff wording and the three read-only routes (no action needed).
