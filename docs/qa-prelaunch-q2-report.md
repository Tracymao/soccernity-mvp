# Pre-launch QA, Q2: tournaments (web, admin console and guardian pages)

Branch `qa/q2-tournaments`, cut from `origin/main` at `5ecf869`. Spec prefix `89-`. Support file `e2e/support/q2-tournaments.ts`.
No application code, no existing spec and no existing file in `e2e/support/` was changed.

## 1. Result in one paragraph

345 tests in 13 spec files. Every file was run on GitHub ("E2E Playwright (on demand)", `--ref qa/q2-tournaments`) until it passed or failed
only for a product defect. Final state: **334 pass, 11 fail, and all 11 are reported product defects** (section 5). Nothing is flaky: every run
reported `flaky: 0`, so no re-dispatch of a single file was needed to separate flakiness. One result is held for the founder.

The failing tests are left failing on purpose. They are written to the founder decisions or to the code's own wording, and not bent to pass.

## 2. How this was checked, and what the container did not do

- In the container only `npx tsc -p e2e --noEmit` ran, with `--ignoreDeprecations 6.0` (the container's TypeScript 6 refuses the existing
  `moduleResolution` setting otherwise; `e2e/tsconfig.json` was not edited). It is clean.
- There is no ESLint configuration for `e2e/`, so "eslint on changed files" had nothing to run.
- No Playwright, root `npm test`, full Jest/Vitest suite or build ran in the container. Every browser and API run was a workflow dispatch.
- `test_clock_iso` was never used (the real clock was enough). The workflow has no `admin_2fa_enforced` input.
- Synthetic data only, from the harness fakes (fake S3, fake Rekognition, captured email). No real vendor was called.
- Wording that was checked comes from the code. Behaviour was checked against the founder decisions (Decision Log #798, #805, #825, the
  2026-12-06 and 2026-12-07 rules in the module READMEs).

## 3. Coverage

Test ids are per file (the age-proof review file and the draw/match files both use `E`, and the age-proof access file and the
reveal/withdrawal file both use `F`): they are written `file:id`. File short names: A1 `89-a-1-admin-list-and-create`, A2
`89-a-2-admin-detail-setup`, A3 `89-a-3-public-pages-names-and-age-band`, B `89-b-entry-and-players`, C `89-c-guardian-consent`, D1
`89-d-1-age-proof-web`, D2 `89-d-2-age-proof-review-admin`, D3 `89-d-3-age-proof-access-and-set-aside`, E1 `89-e-draw-schedule-matches`, E2
`89-e-2-results-standings-progression`, E3 `89-e-3-public-manager`, F `89-f-contact-reveal-withdrawal-finish`, G
`89-g-coordinator-and-role-matrix`.

"Desktop" is 1280, "phone" is 390. "States" means loading, empty, error with Try again, success, every validation and refusal, and the
404 or "not available" page where the screen has one. "Roles" lists who was exercised, with the refusals of everyone else.

### 3.1 Journey 1: set-up (areas and stages as data, age band, player names)

| Route or screen | States | Roles | Viewports | Emails | Spec:test |
|---|---|---|---|---|---|
| Admin `/tournaments` (list) | loading, error + Try again, API refusal wording, empty (creator and non-creator), filtered-empty, status pills, paging with a failed Load more | superadmin, admin, editor, moderator, coordinator, signed out (401) | desktop, phone | none | A1:A1–A11 |
| Admin `/tournaments/new` | every field and default, every required message and bound, areas and stages typed (nothing assumed), Paste many (dialog by keyboard, limits), order arrows, start-date rules in the tournament's zone, failed create keeps the form, API refusals and nothing stored | superadmin; editor, moderator and admin by role | desktop, phone | none | A1:A12–A25 |
| Admin `/tournaments/:id` (detail) | loading, "Tournament not found", error, Open blocked reasons, start date, Open / Close / Reopen registration / Start (dialog by keyboard), Cancel, areas and stages cards per status, area rename/delete/limits (200 areas, 20 stages), stages locked once open, PATCH rules, age limit locked by a registered player, "Show player names" (confirm, Cancel, Escape, cancelled refused) | superadmin, admin, editor, moderator, coordinator | desktop, phone | none | A2:A26–A51 (A40 stages card, A40b format change) |
| Public `/grassroots/tournaments` and tournament, area pages | loading, error + Try again, empty, Show more, API paging and bad cursor, each status, draft/cancelled/unknown = "Tournament not found", tab bar, search box above 24 areas, "Enter your team" rules | signed out, signed in | desktop, phone, 320 for the tab bar | none | A3:A52–A69 |
| Player names setting, as seen by visitors | off by default (nobody named, signed in or out), on (signed-out sees "No players to show"; signed-in API lists cleared players only), off again, cancelled tournament names nobody | signed out, signed in | desktop, phone | none | A3:A70–A76 (A73 defect) |
| Age band | refused over the limit ("You can't add this player."), the limit is the tournament's own, counted on the start date, "born on or after" date on My tournaments, never a date of birth or age | adult, under-18 | desktop | none | A3:A77–A82 |

### 3.2 Journey 2: entry and players

| Route or screen | States | Roles | Viewports | Emails | Spec:test |
|---|---|---|---|---|---|
| Web `/grassroots/tournaments/:id/enter` | signed out, loading, load error + Try again, not found, closed/running, no team, submit, already entered, rejected can't re-enter, foreign team, rate limit (21st in an hour), guardian-consent message for a restricted-pending minor | signed out, adult manager, under-18 confirmed, restricted-pending minor | desktop, phone | none | B:B1–B12 |
| Web `/grassroots` "My entries" | signed out, loading, empty, load error, every entry status (with and without note), withdraw (confirm by keyboard, Keep/Escape change nothing), refused once running or in a fixture | manager, other manager | desktop, phone | none | B:B13–B17 |
| Web `/grassroots/tournaments/entries/:entryId/players/add` | signed out, loading, error + Try again, empty roster, Show more, add adult and under-18, phone rules, "can't add this player", guardian said no recently, daily guardian cap, guardian can't be asked, closed once running | manager, other users | desktop, phone | `guardian-tournament-consent` (sent, or not sent where the code says) | B:B18–B28 |
| Web Players panel on My entries | loading, error, empty, every clearance chip, remove (confirm), "Send the guardian link again" (old link dies, new works, stranger refused) | manager | desktop, phone | `guardian-tournament-consent` | B:B29–B32 |
| Admin `/tournaments/:id/entries` and `/entries/:entryId/players` | table columns, filters (County, Status), Load more, error + Try again, stale decisions, Approve, Reject (dialog by keyboard, note limit), players tiles, role matrix, no personal field | superadmin, admin, editor, moderator, coordinator | desktop, phone | none | B:B33–B44 |

### 3.3 Journey 3: guardian consent per minor, by emailed link

| Route or screen | States | Roles | Viewports | Emails | Spec:test |
|---|---|---|---|---|---|
| `/guardian-consent/tournament` | statements, token kept out of address bar and storage, approve by keyboard, decline, validation, slow / unreachable / failing server, unknown, malformed, expired, replaced, removed-player and cancelled-tournament links all give the same page | guardian via link | desktop, phone | `guardian-tournament-consent`, `guardian-tournament-consent-given`, `guardian-tournament-consent-withdrawn`, `guardian-tournament-withdraw-link`, `guardian-roster-request` | C:C1–C5, C9, C10a–C10c, C12, C16 |
| `/guardian-consent/tournament/withdraw` | opening changes nothing, withdraw (contact and phone deleted, player no longer cleared), loading/failure/used-between states, withdraw after a proof was waiting, "Send me a new withdraw link" | guardian via link | desktop, phone | `guardian-tournament-withdraw-link`, `guardian-tournament-consent-withdrawn` | C:C6–C8, C7b |
| Adult consent page `/grassroots/my-tournaments/:playerId/consent` | statements, no Decline button, validation, saved, withdraw by keyboard (Escape/Keep change nothing), signed out, someone else's or removed registration | adult player, under-18 (refused), signed out | desktop, phone | none | C:C11, C13–C15 |
| Effects on entry and player | decline releases waiting proof, 30-day "said no recently", guardian address replaced kills old links | — | — | as above | C:C3, C4, C10b |

### 3.4 Journey 4: age proofs

| Route or screen | States | Roles | Viewports | Emails | Spec:test |
|---|---|---|---|---|---|
| Web `/grassroots/my-tournaments` | signed out, loading, error + Try again, empty, every clearance wording (adult and under-18), reject reasons as fixed sentences (never the reviewer note) | signed out, adult, under-18 | desktop, phone | none | D1:D1–D4, D10 |
| Web `/grassroots/my-tournaments/:playerId/age-proof` | chooser, upload, replace (old file deleted), JPEG/WebP/PNG accepted, PDF / too large / non-photo refused before sending, server refusals (text named .png, damaged PNG, 413, 500, lost connection), accepted proof offers no uploader (409), page left open across a decision, other person's or missing registration, the upload route's every refusal, closed routes, restricted-pending minor refused, document never kept in browser (no storage, no object URL, no object-store request) | adult, under-18 confirmed, restricted-pending minor | desktop, phone | none | D1:D5–D9, D11–D18 |
| Admin `/tournaments/age-proofs` | loading, rows oldest first, tabs, empty, error + Try again, tournament filter, paging, API status filters | vetted reviewer (moderator, admin, superadmin) | desktop, phone | none | D2:E1–E3, E15 |
| Admin `/tournaments/age-proofs/:playerId` (Review) | the document shown, checks against the account, audit rows, Approve needs the document displayed and the tick box ("I have looked at the document. The name and date of birth on it match this player."), Approve (under-18 whose guardian already said yes becomes cleared), Reject (reason list, note limit, blank note, the player re-uploads), Cancel/Escape change nothing, not waiting / missing, another reviewer first, vetting removed mid-page, a legacy PDF cannot be approved | vetted reviewer | desktop, phone | none | D2:E4–E14 |
| Access | not vetted (coded 403 `child_safety_vetting_required` and the full-page message), wrong role, vetted moderator/admin/superadmin allowed, decisions logged against the person, action log hides age-proof rows from a non-vetted reader | moderator vetted/not vetted, admin, superadmin, editor, coordinator | desktop | none | D3:F1–F5, F9 |
| Set aside as suspected illegal imagery | dialog (words, limits, keyboard), the record, the file kept, the player told only the generic rejection; someone decided first / no longer waiting / vetting removed / server failure; route needs reason 1–500 characters, one record per file | child-safety-vetted moderator, superadmin, admin; not-vetted refused | desktop | none | D3:F6–F8 |

### 3.5 Journey 5: draw, schedule, matches, results, tables, progression

| Route or screen | States | Roles | Viewports | Emails | Spec:test |
|---|---|---|---|---|---|
| Admin `/tournaments/:id/generate` | preview writes nothing, generate (unpublished, untimed, one audit row per area), same seed same draw, seed bounds, every refusal, Replace dialog by keyboard, a result blocks Replace, four formats previewed, manual pairings and their refusals | coordinator, admin, superadmin; editor and moderator gated | desktop, phone | none | E1:E1–E7, E20, E21, E23 |
| Admin `/schedule` | preview writes nothing, Apply off until a preview, a change drops the preview, stored as UTC, time zones, team clash, bounds, nothing to place | same | desktop, phone | none | E1:E8–E11, E21, E23 |
| Admin `/matches`, `/matches/new`, `/matches/:id`, `/matches/:id/edit` | empty, filtered-empty, loading, error + Try again, 27-match Load more, disputed badge and filter, add (every validation), edit (teams lock after a result), postpone / reschedule / cancel / reopen / confirm / publish (five dialogs by keyboard), dispute resolve, History words, 404s, stale-page 409 with Reload | coordinator, admin, superadmin; editor, moderator refused | desktop, phone, 820 | none | E1:E12–E19, E22 |
| Results and scorers | every refusal on ordinary and must-win matches, nothing changes after a refusal, scorers (sheet gate, own goal), two-legged ties, penalties, walkover, correction | coordinator, admin, superadmin | desktop | none | E2:E30–E32 |
| Standings, bracket, progression | league table computed in the test from the README rules and compared with API and screen, points and tie-breaks set in the console, withdrawn and excluded teams, tie chip and Set order dialog, knockout and groups-then-knockout journeys (fills the next round only on confirm), progression blocked/preview/apply once only | coordinator, admin, superadmin | desktop, phone | none | E2:E33–E40, E35b |
| In-app notices | both organisers told on enter and correct, nobody else, nothing on refusal or confirm | organisers | — | none (in-app) | E2:E41 |
| Public Fixtures, Results, match, Tables, Bracket | published matches only, public words, times in the tournament's zone, loading, empty, error + Try again, Show more, filters, penalties, walkover, postponed, names rule for scorers/sheets, ties share a position, wrong-stage sentence, 404s, cache header | signed out, signed in | desktop, phone | none | E3:E50–E56 |
| Manager Fixtures, Team sheet, Report a problem | loading, error, empty, own side first, links, cleared players only, shirt checks (page and API), cap, closing time (closed for the manager, not the coordinator), result locks the sheet, report (counter, 300 limit, Cancel sends nothing, once only, window rules) | manager, stranger (404), signed out (401), coordinator | desktop, phone | none | E3:E60–E63, E61b |

### 3.6 Journeys 6 to 8: emergency contact, withdrawal and finish, coordinator role

| Route or screen | States | Roles | Viewports | Emails | Spec:test |
|---|---|---|---|---|---|
| Emergency contact reveal (API and match page) | reason required (5–300 characters, trimmed), logged before anything is shown, no cap, a minor shows the guardian-given contact and never the guardian phone or address, not on the sheet / not cleared / cancelled match / draft tournament / finished tournament all refused plainly, 60-second countdown, Hide, Escape and Cancel log nothing, server refusal shown, nothing in URL, title or storage, cleared on leaving the page, Activity log entry (label, match, actor, notes, never the contact) | coordinator, admin, superadmin allowed; editor, moderator, vetted moderator, signed out, a player's token refused | desktop, phone | none | F:F1–F16, F20–F24, G:G7, G15 |
| Release on withdrawal | remove a player, adult withdraws, guardian withdraws by link, entry withdrawn, pending and rejected entries, re-entry restores nothing | manager, player, guardian | desktop, phone | `guardian-tournament-consent-withdrawn` | F:F30–F36 (F35 defect) |
| Cancel | admin or superadmin only (API), cancel open, running, draft, twice, finished refused, public pages 404, every later change 409, dialog by keyboard, running tournament cancel control | all roles | desktop, phone | none | F:F40–F49 (F47, F48 defects), A2:A33–A34 |
| Finish | admin and superadmin only, only from running, unconfirmed matches need an explicit yes, a dispute blocks, releases contacts and proofs (keeps consent and decided proofs), a second unfinished tournament untouched, reading still works, only match reopen still writes, panel by keyboard, phone | admin, superadmin; others refused | desktop, phone | none | F:F50–F58, F60–F66 |
| Coordinator role | shell (rows, role chip, Log Out, no search), home goes to Tournaments, every other path is the no-access page, what it may open and change, what the API refuses (every admin route outside its list), fields it never reads, its steps are logged under its own account, account tools refused, editor/moderator/admin matrices, who creates which staff accounts | tournament_coordinator, editor, moderator (vetted or not), admin, superadmin | desktop, phone | none | G:G1–G23c (G21 defect) |

## 4. What was not tested, and why

- **Email subject and body.** The harness records only `template`, `to` and `data` of each email. Every email's existence, recipient, template and
  link token were checked; the words inside the message were not.
- **429 answers on the rate-limited routes** (withdraw-link resend 5 per 15 minutes per address; public consent routes 20 per minute; public
  reads 60 per minute). The shared run budget would be spent. The 21st entry attempt in an hour and the guardian daily cap were tested.
- **Races inside one transaction** (two reviewers at the same instant). The "someone decided first" refusals were tested by deciding first.
- **Scheduler `team_clash` "not placed" outcome**: it needs about 200 matches in the diary. The refusals around it are covered.
- **Messages the browser cannot produce** ("That is not a real date and time." from a `datetime-local` input).
- **"Player withdrawn" on a manager's saved team sheet**: no clean way to un-clear a player after the sheet is saved without repeating the proof flows.
- **Two-legged `tie_level` and `bestRunnersUp` after progression**: not built; entering leg 2 already demands penalties when the legs are level.
- **Real clock windows**: dispute windows were back-dated through the database; the team-sheet closing time uses a kick-off 30 minutes away.
- **Emails to a real inbox, real object storage, a real face check**: harness fakes only, by rule.

## 5. Product defects

Each test is written to the decision or to the code's own wording and is left failing. Line numbers are in the spec as pushed.

| # | Spec:line | What is wrong | Error text from the run | Suspected code |
|---|---|---|---|---|
| 1 | `89-a-2-admin-detail-setup.spec.ts:1035` (A47-editor), `89-f-contact-reveal-withdrawal-finish.spec.ts:1928` (F47), `89-g-coordinator-and-role-matrix.spec.ts:1806` (G21) | The console draws "Cancel tournament" on a draft or open tournament for an editor. The API cancel is for admin and superadmin only (founder rule 2026-12-07), so the editor sees a button that is refused. | `Cancel tournament on a draft … Expected: 0, Received: 1`; G21: `editor: Cancel tournament is drawn, the API refuses it` | `apps/admin/src/pages/tournaments/TournamentDetailPage.tsx:173` draws it for `canManage` (editor, admin, superadmin) |
| 2 | `89-f-contact-reveal-withdrawal-finish.spec.ts:1944` (F48) | No Cancel control on a running tournament, though the API allows cancel from any state but finished. | `the Cancel control on a running tournament … Expected: visible` | same line, same file |
| 3 | `89-a-2-admin-detail-setup.spec.ts:758` (A40b) | Saving a changed stage format on a draft (for example Round robin to Groups then knockout) stores it, then the admin page crashes to the application error page. | `Unexpected Application Error!` (`Cannot read properties of undefined (reading 'trim')`) | `apps/admin/src/pages/tournaments/matches/StageSettingsPanel.tsx:73`: `StageForm` builds its `nums` state once from `fieldsFor(stage)` and then reads `nums[k]` for fields the new format adds |
| 4 | `89-a-3-public-pages-names-and-age-band.spec.ts:796` (A73), `89-e-3-public-manager.spec.ts:278` (E53) | With "Show player names" on, a signed-in visitor in the browser never sees usernames: the squad list, the scorers and the team sheets stay empty. The API returns them when the sign-in is sent (A71 and E53's API steps pass). | A73: `locator('.tp-squad__list li') … Expected 2 items, Received: []`; E53: `Scorers` section not found | `apps/web/src/api/tournamentPlayers.ts` `getPublicSquad` and `apps/web/src/api/tournamentMatches.ts:296` (`getPublicMatch`) call `call(path, null)`: no token |
| 5 | `89-f-contact-reveal-withdrawal-finish.spec.ts:1113` (F35) | A team that is withdrawn and enters again: the player's details are gone and clearance is `awaiting_player_consent`, but an adult who is asked again is refused (403 "This can't be done right now."), so they cannot give the details again. README line 135 says they must be able to. | `an adult who is asked again can answer: {"message":"This can't be done right now.","error":"Forbidden","statusCode":403}` | `tournament-consent.service.ts` `selfConsent` refuses when the row still says consent was given by the player; `my-tournament-players.service.ts` list `consentNeeded` |
| 6 | `89-e-3-public-manager.spec.ts:701` (E61b) | Shirt number 0 is accepted. Decision #798 and the module README say shirt numbers run from 1 to 99. (The founder may have re-decided; if so the README is stale.) | `shirt number 0 is outside the decided range 1 to 99 … Expected: 400, Received: 200` | `tournament-team-sheet.service.ts:99` (`n < 0`), `TeamSheetPlayerDto` `@Min(0)`, message "from 0 to 99" |
| 7 | `89-e-draw-schedule-matches.spec.ts:850` (E15) | Resolving a dispute by "Correct the result" with the note empty shows "Something went wrong. Please try again." instead of "Write what you decided first." Nothing is saved and the dispute stays open. | `the form says what is missing … Expected substring: "Write what you decided first."` | `MatchPage.tsx:220` throws a plain `Error`; `matchShared.tsx:70` `refusalText()` only passes `AdminApiError` messages through |
| 8 | `89-e-2-results-standings-progression.spec.ts:587` (E35b) | Saving the stage match settings never shows "Saved." The setting is stored, but the confirmation is lost. | `getByRole('status') … Expected: "Saved."` | `StageSettingsPanel.tsx:179`: the form's `key` includes the stage settings, so a save remounts the form before `setOk(true)` runs |

## 6. Observations that are not failures

- **Reject is not gated on the document having displayed.** The brief said "Approve and Reject"; Decision #825 gates only Approve (Reject and set-aside are never held back, so a reviewer can always refuse what they cannot see). The tests follow the decision (D2:E5).
- Postpone dialog says the match "loses its time", the API keeps `scheduledAt` (E1:E18).
- Saving a correction starts from an empty scorer list and silently replaces the recorded scorers (E1:E19).
- The Schedule page offers Area "All" for a per-area stage, which the API refuses with `stage_area_required`; the not-placed reason is shown as a raw code.
- With an unknown `?area=` in the enter link the Area select shows the first area as chosen while Submit entry stays off (B:B9).
- The admin age-proof queue has no status or Team filter in the screen (the API has them).
- A manager sees "Send the guardian link again" only once clearance is `awaiting_guardian` (after the proof is approved).
- Web withdraw and remove confirmations are inline, with no focus management.
- A second Cancel on a cancelled tournament is a no-op 200.
- The coordinator's navigation shows Tournaments and Clubs; the docs say Tournaments alone.
- An admin may manage editor, moderator and coordinator accounts.
- The set-aside dialog line mentions a guardian notice the code does not send.
- Rejecting an entry that has players cannot be reached through product routes (the release-on-reject branch is dormant).
- Public reads are cached by the browser: a browser that loaded an open tournament keeps showing it for a few minutes after it is cancelled (F:F44 uses a fresh browser for the "not found" check).
- The in-app result notice carries the match as it stands when read, so two notices for one match both show the latest score (E2:E41).
- The status pill is drawn in capitals by the stylesheet ("OPEN" for "Open").
- Shirt number 100 is stopped by the request validation (a list of messages, no code), not by the team-sheet service.

## 7. Test-writing notes for Q1 and later passes

- The dev server renders twice on first load, so "fail the first request" routes do not work; routes that fail until told otherwise do.
- `getByLabel('X', { exact: true })` does not match a `<label>` that wraps a `<select>` (the label text includes the options). Use
  `getByRole('combobox', { name: 'X' })`.
- `page.goto` to the URL the page is already on (hash only) does not reload.
- A default parameter turns an explicit `undefined` into the default body; helpers that need "no body" take a rest argument.

## 8. Dispatches

All runs were dispatched with `gh workflow run e2e-playwright.yml --ref qa/q2-tournaments -f spec_filter="<files>"` and watched until done. One run at a time. Minutes are the Playwright duration reported in `results.json` (queue time not included). "Pass/fail" counts tests.

| # | Run | Filter | Pass / fail | Minutes | Notes |
|---|---|---|---|---|---|
| 1 | 50848209656 | smoke | cancelled | none | A newer pending run from another QA session replaced it in the shared concurrency group; re-dispatched |
| 2 | 50848340524 | `89-z-smoke` | 1 / 0 | 0.4 | Harness check; the smoke spec was deleted afterwards |
| 3 | 50851629983 | `89-c-guardian-consent` | 19 / 0 | 6.2 | Queued from 16:55Z to 19:35Z behind another session's run that did not finish (it ran on after its 100-minute job limit) |
| 4 | 50947797955 | `89-a-1-admin-list-and-create 89-a-2-admin-detail-setup 89-b-entry-and-players` | 95 / 10 | 10.0 | First runs of these files |
| 5 | 50950053891 | `89-a-2 … 89-b … 89-d-1 89-d-2 89-d-3` (full names) | 109 / 8 | 13.4 | First runs of the D files |
| 6 | 50952771230 | `89-b … 89-d-1 89-d-2 89-d-3 89-g` | 125 / 6 | 18.9 | First run of G; B, D1, D3 pass |
| 7 | 50956248252 | `89-d-2 89-g 89-f` | 105 / 9 | 8.2 | First run of F; D2 passes |
| 8 | 50958181183 | `89-f 89-g` | 94 / 5 | 7.1 | |
| 9 | 50959652861 | `89-a-3-public-pages-names-and-age-band` | 25 / 3 (+3 skipped) | 2.5 | First run of A3, alone because of the public-read limit |
| 10 | 50960592654 | `89-a-3 89-f 89-e-draw-schedule-matches` | 102 / 6 | 8.6 | First run of E1 |
| 11 | 50962514555 | `89-e-draw-schedule-matches 89-e-2-results-standings-progression` | 30 / 5 | 3.9 | First run of E2 |
| 12 | 50963618433 | `89-e-2 89-e-3` | 16 / 8 | 4.6 | First run of E3 |
| 13 | 50965005814 | `89-e-2 89-e-3` | 21 / 3 | 3.3 | |
| 14 | 50965951016 | `89-e-3-public-manager` | 9 / 3 | 2.5 | |
| 15 | 50966769236 | `89-e-3-public-manager` | 9 / 3 | 3.6 | |
| 16 | 50967753714 | `89-e-3-public-manager` | 10 / 2 | 3.3 | Last run of E3 |

Last run of each file: A1 #4, A2 #5, A3 #10, B #6, C #3, D1 #6, D2 #7, D3 #6, E1 #11, E2 #13, E3 #16, F #10, G #8. Every failure in those last runs is one of the 11 tests in section 5.

Failures that were test mistakes in the first runs, all corrected in the specs (none touched application code): rounding of 44px tap targets, wrapped-label selects, "fail the first request" routes, a default-parameter body, `page.evaluate` returning `window`, wrong Prisma filters for two tables, an exact heading match, a wrong response shape for a match detail, an error wording for network failures, and a stage-lock code. In every case the code's own wording or the decision was kept.

## 9. Held for the founder

One result is held for the founder.
