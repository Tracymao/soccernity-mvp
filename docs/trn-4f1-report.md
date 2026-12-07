# TRN-4F1 report: "Finish tournament" (API, schema and migration; no web)

Decision Log **#809**, register **B-417**, Section **346**. Branch `claude/trn-4f1-finish-tournament-x3x96w` (the brief names `trn-4f1-finish-tournament-backend`; the session harness fixes the branch), from `main` `e8e74df` (TRN-4D merged), then `main` `aea633e` (TRN-4E merged) was merged in. TRN-4E (#1156) merged first and holds #808 and Section 345, so these are the next free numbers after it. The pull request is **not merged**.

## DEFAULT for the founder to veto (read this first)

**Release at finish (Decision Log #809 line 7, marked DEFAULT).** When a tournament is finished, every player of every entry is released in the same transaction exactly as TRN-3D1 does on a cancel: emergency name, relationship and phone, guardian phone, the consent and withdraw links and the age-proof key are cleared, a proof still waiting goes back to "none", the files are deleted after the commit (a B-206 set-aside hold is honoured), and the consent status and history stay. It is one `updateMany`, not a loop. Reason: guardians are told the emergency contact is "kept for this tournament only".

**To veto it:** delete the one call to `releaseTournamentPlayers` in `AdminTournamentsService.finish` (and the file deletion after the commit that follows it), and revert the one-line clearance change below. Nothing else depends on it.

Three DEFAULTs follow from it or sit beside it. The first one you should look at, because it is a change to the clearance rule that the release made necessary:

1. **Clearance does not ask for a contact on a finished tournament (#809 line 8).** Clearance (`evaluateClearance` and its database prefilter `clearedPlayerWhere`) requires an emergency contact on file. After the release there is none, so without a change every player of a finished tournament would drop off the **public squad, the public team sheets and the scorers** the moment it finished, and the public pages for a finished tournament would be emptied of people. So on a finished tournament the contact is no longer a condition. Everything else still has to hold: consent given and not withdrawn, an approved age proof, age on the start date, the roster place, an active account, and (for a minor) the guardian's consent bound to the current guardian address. I checked this the other way: with the one-line change reverted, three of the new specs fail (the squad, an adult and a minor).
2. **The reveal route after a finish (#809 line 9).** The emergency-contact reveal answers a plain 404 `tournament_match_contact_not_held` ("No emergency contact is held for this player."). It reads no contact field and writes no audit row. There was no existing "none held" answer to reuse (before this, a finished tournament got the generic 409 "isn't taking match changes", and a player without a contact got the "not on this match's team sheet" 404), so this is a new, explicit one.
3. **Open matches need an acknowledgement (#809 line 5).** A scheduled, postponed or result-entered match refuses the finish with a plain 409 unless the body says `acknowledgeOpenMatches: true`; those matches are then left exactly as they are. A disputed match always refuses.

## An open question I could not settle (your call)

**The reopen exception cannot, by itself, put a mistake right.** The brief says every match write refuses after a finish "except the existing match reopen by admin and superadmin, which stays allowed and audited, so a mistake can be put right". I built exactly that. But a reopened match goes back to `result_entered` (or `scheduled`), and the routes that would correct its result or confirm it again are refused on a finished tournament too. So after a reopen the match sits open, and the tournament is finished with an unconfirmed match in it. Two side effects of the same thing: the public table and bracket count a match only once it is confirmed, and reopening a confirmed knockout result sets its stage back to `running` (existing behaviour, `beforeReopen`) while the tournament stays `finished`. Options, smallest first:

- (a) Also allow `enter result (correct)`, `confirm` and `resolve-dispute` for an admin and a superadmin on a finished tournament, audited as they already are. Two more routes keep their current words for everyone else.
- (b) Allow nothing but the reopen, as now, and accept that a mistake is fixed by reopening the tournament, which is not built.
- (c) Refuse the reopen after a finish too, and say plainly that a finished tournament is final.

I did not choose. A spec pins the current behaviour (`admin-tournament-finished-writes.spec.ts`, "after a reopen, no other write works yet") so the day you choose (a) the spec says what to change.

## What was built

**Schema.** `Tournament.finishedAt` (nullable timestamp) and `Tournament.finishedByAdminId` (nullable, `AdminUser`, `Restrict`, the same as the other admin keys, with the back-relation on `AdminUser`: an admin is deactivated, never deleted). Nothing else. To give `Tournament` a second relation to `AdminUser`, the existing creator relation got a name (`TournamentCreatedBy`); that changes no column and no SQL. Migration `20261211090000_add_tournament_finished`: two nullable columns and one foreign key, additive, no enum, no backfill, rollback in its header.

**Check route.** `GET admin/tournaments/:id/finish-check`, `admin` and `superadmin`. Returns `{ canFinish, status, counts: { scheduled, postponed, resultEntered, disputed, confirmed, cancelled }, blockers, openMatches, needsAcknowledgement }`. `blockers` is the list of things that refuse the finish whatever is acknowledged (not running; disputed matches, with the count); `canFinish` is true when the finish would succeed if sent `acknowledgeOpenMatches: true`; `openMatches` and `needsAcknowledgement` are the two fields I added so the button can say "N matches have no confirmed result yet" and ask for the acknowledgement. It writes nothing (a spec asserts that no write method of any table is called). Check and finish use the same pure function (`assessFinish`), so the button and the action cannot disagree.

**Finish route.** `POST admin/tournaments/:id/finish`, body `{ acknowledgeOpenMatches?: boolean }` (may be empty; a string, number, null or any other field is a 400), `admin` and `superadmin`. One transaction under the tournament lock, with a guarded `updateMany` on `status = 'running'`:

| Case | Answer |
|---|---|
| draft, open, finished or cancelled | 409 `tournament_not_running`, nothing changes |
| any disputed match | 409 `tournament_disputed_matches`, the message and body name the count (even with the acknowledgement) |
| scheduled, postponed or result-entered matches, no acknowledgement | 409 `tournament_open_matches`, the three counts in the message and the body |
| the same, with `acknowledgeOpenMatches: true` | finishes; the matches are left exactly as they are |
| another request moved the status first | 409 `tournament_changed`, nothing released |
| otherwise | `status = finished`, `finishedAt`, `finishedByAdminId`, every stage not already finished set to finished, the release, one audit row |

Audit `tournament.finished`: `from=running scheduled=1 postponed=1 resultEntered=2 disputed=0 confirmed=3 cancelled=1 acknowledgedOpenMatches=true playersReleased=7`. Counts only. The admin console's action-log label for it was added (labels only, so its parity test with the API's list passes).

**Roles.** Both routes name exactly `admin` and `superadmin` (not left to the admin's inheritance of a superadmin gate). An editor, a moderator and a tournament coordinator get the role 403; a plain user token and a signed-out caller get 401. The role matrix spec has a new block that checks this with the real guard, that the routes are not on the coordinator's list, and that the reopen is still admin and superadmin only.

**Only one writer.** `tournament-finished-only-one-writer.spec.ts` reads every production file and fails if any write on the tournament table other than the guarded `updateMany` in `finish` mentions finished, if a write takes its status from a variable, if `finish` has any caller but the controller, if a job or event listener sits in the tournament modules, or if any code, script or migration runs `UPDATE "Tournament"`. I checked that it fails when a rogue writer is added.

**After a finish.** Every match write now answers a plain 409 with the message "This tournament is finished." (code `tournament_matches_closed`, the code these refusals always had, so nothing keyed on it changes; `tournamentStatus: 'finished'` says why) for every role. The routes covered: create, edit, postpone, cancel, reschedule, result (enter and correct), confirm, resolve-dispute, publish and unpublish (one match and a whole stage), the staff team sheet, the manager's team sheet and dispute, generate fixtures (the preview too), generate every area, schedule, progression and the standings order. The words live in one place (`tournaments/tournament-finished.ts`). The match reopen is the one write that passes `allowFinished` and still works (admin and superadmin, audited `tournament.match_reopened`); a coordinator is still refused it, and a cancelled tournament still refuses it. Read routes are unchanged (specs compare the staff match list and the standings before and after).

**Public pages.** They already included finished tournaments (`PUBLIC_TOURNAMENT_STATUSES`). Specs now show the list, the page (stages finished, registration closed, no `finishedAt` or admin id), the squad, the matches list and match page, the table and the bracket all answering for a finished tournament, and a draft or cancelled one still not public.

**Not built (as the brief says):** reopening a finished tournament, finishing automatically, a notice to organisers. They are named in `tournaments/README.md` ("Finishing a tournament") and in the new `admin-tournaments/README.md`. No web or admin button: the check route returns what it should show.

## Specs

New: `admin-tournament-finish.service.spec.ts` (44 tests: every status, disputed, open matches, the acknowledgement, stages, the audit note, the release including the hold and the one-`updateMany` bound, the check, the end-to-end "reveal works while running, answers none held after the finish"), `admin-tournament-finish.controller.http.spec.ts` (each role and the body rules), `admin-tournament-finished-writes.spec.ts` (every write after a finish for a coordinator, an admin and a superadmin, the manager's two, the reopen exception, reads, the reveal), `tournament-finished-public.spec.ts` (17), `tournament-finished-only-one-writer.spec.ts` (8). Changed: `admin-role-matrix.spec.ts` (a finish block), `admin-tournaments.controller.http.spec.ts` (its "no route finishes a tournament" check no longer lists `finish`), and the shared in-memory test database (the two new columns, a match's tournament, and the match-player key), which the older specs still pass with.

## What I ran, and what I did not

Ran: `prisma validate`; the migration replayed from empty on a local Postgres 16 and diffed against `schema.prisma` (an empty diff, so no drift); `tsc --noEmit` for `services/api` (clean); `eslint` on every changed and new `.ts` file (clean); the specs of `modules/tournaments`, `modules/admin-tournaments`, `modules/admin-staff-roles` and `modules/admin-action-log` (51 suites, 1,309 tests, all pass); the admin console's `actionLogKinds.test.ts` (8, pass); python-docx over the Build Plan (see below) and a LibreOffice PDF conversion of it (981 pages, the old file 979).

**CI found one thing I had not run:** the existing real-Postgres spec `test/tournament-matches.e2e-spec.ts` asserted a 409 for an emergency-contact reveal on a finished tournament. The DEFAULT (contacts are released at finish) makes that the plain "none held" 404, so the assertion now expects the 404, its code and message, and still no audit row. After the change that spec passes (16 of 16) against a local Postgres and Redis; the rest of the e2e suite passed in CI on the first head (1,827 of 1,828 tests, the one failure being this).

**Not run locally:** the whole unit suite; any end-to-end spec other than that one (no real-Postgres spec for the finish: the guarded `updateMany`, the advisory lock and the release were exercised against the in-memory stand-in only, and the migration was applied but no row was written); a live API; the web and admin type checks and the rest of the admin console's specs (only the label test); a browser.

## Records

README (`tournaments/README.md`, a new "Finishing a tournament" section and the Statuses, reveal and "not in this phase" lines; a new short `admin-tournaments/README.md`, the module had none), Decision Log #809, register row B-417 (size 392 to 393) and Section 346, the Section 7 row of #809 with append-only pointers on #798 and B-413, a status log bullet, and the Build Plan docx.

**Build Plan docx.** Row #809 was added after #808 by editing `word/document.xml`, copying the existing row structure (four cells, the same widths) as TRN-3D1 and TRN-4E did, plus an append-only pointer on the #798 row. TRN-4E (#1156) merged first and rewrote the same binary file, so the conflict was resolved by taking `main`'s docx and redoing exactly those two edits on top of it. python-docx afterwards: `main`'s table plus one row, no duplicate number, only the #798 row otherwise different, every paragraph identical. I left `docs/pending-copy-manifest.md` alone: the new strings are API messages, not shipped screen copy.

Other open items: the Waves table in the register's Section 1 still reads 388 (the last four passes only updated the size line); `CLAUDE.md` needs no edit (its "where things stand" points at the status log).
