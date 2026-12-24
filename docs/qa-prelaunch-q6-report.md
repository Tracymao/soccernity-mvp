# Pre-launch QA, Q6: the rest of the Admin Console

Branch `qa/q6-admin-console`, made from `origin/main` at `5ecf86994e36f004fcc9578ac11547a8540a3b12`. Report written 2026-12-22.
Specs: `e2e/tests/93-a` to `93-g` (136 tests). Support file: `e2e/support/q6-admin.ts` (the only support file touched; no existing file in `e2e/support/`, `e2e/playwright.config.ts`, `e2e/README.md` or any existing spec was changed, and no application code was changed).
Neither `test_clock_iso` nor `admin_2fa_enforced` was used in any run.

## 1. Result in one table

Last result of each spec file (the run that tested its final text is named):

| File | Area | Passed | Failed | Run |
|---|---|---|---|---|
| `93-a-admin-role-sweep` | six roles: sign-in, sidebar, API gates, every route, 390px menu, cut-off sweep | 26 | 1 | 51165462353 |
| `93-b-admin-content-media-dashboard-clubs` | categories, articles, media preview, dashboard, clubs Refresh | 21 | 4 | 51168410183 |
| `93-c-contest-edit` | `/contest/cycles/:id/edit` | 12 | 1 | 51165462353 |
| `93-d-talents` | `/talents`, `/talents/:weekStart` | 16 | 2 | 51168410183 |
| `93-e-staff-reset-removal-caps-vetting` | staff reset, staff removal, points caps, vetting card | 21 | 2 | 51165462353 |
| `93-f-dob-correction-requests` | `/users/dob-correction-requests` | 10 | 2 | 51165462353 |
| `93-g-invitations` | `/users/invite`, `/users/invitations` | 18 | 0 | 51165462353 |
| Total | | 124 | 12 | |

All 12 failing tests are failing on purpose: each one is written to the founder decision or the stated rule, the code does something else, and the test was left failing (section 4). Every other failure seen along the way was a mistake in a test and was fixed in the test.

## 2. Coverage

Viewports: D = 1280x900, M = 390x844. Roles: ed = editor, mod = moderator (not vetted), vet = moderator who is child-safety vetted, co = tournament coordinator, adm = admin, su = super admin. "Try again" means the load error carries that button and pressing it loads the screen once the fault is gone.

| Route / screen | States covered | Roles | Viewports | Emails | Spec:test |
|---|---|---|---|---|---|
| Every admin route except tournaments (about 44 routes) | the page; the server's refusal drawn on the page; the coordinator's "You don't have access to this page" with "Go to Tournaments"; `/` and `/dashboard` going to Tournaments for the coordinator; "Page not found"; signed-out redirect to the sign-in form (and `/reset-password` not redirected); 401 with no token or a bad token | ed, mod, vet, co, adm, su (each signs in once through the real form; sidebar and role label recorded) | D, M (Menu panel, controls at least 44px, for ed, mod, co, su) | none | 93-a:145, 174, 196, 251, 259, 276, 319 |
| Every admin screen a super admin can open: tables not cut off, page not scrolling sideways | all list screens with the data the run made | su | D (passes), M (fails, see 4.1) | none | 93-a:301 (both widths) |
| `/categories/new` and the categories list | form; Submit off while blank; success; duplicate name (409 words); 500 keeps the typed name and can be sent again; Deactivate and Activate; empty tab; list load error with Try again | ed allowed; mod can open, refused on save; su | D, M | none | 93-b:46, 75, 93, 110, 134, 162 |
| Articles with inline images | two uploaded images; missing alt text; image not placed; marker twice; marker with no image; Move up/down; Save as Draft stays private (public read 404); Publish and Unpublish in the list (public read has the images); failed toggle error; non-image upload refused with Try again and Dismiss; empty tab; list load error with Try again | su | D, M (fails, 4.1) | none | 93-b:185, 264, 304, 323, 343 |
| `/media/preview/:id` | file shown with name, date, size, type; back link; unknown id "File not found"; server fault; moderator refused | ed, su allowed; mod refused | D, M | none | 93-b:361, 379, 390, 405 |
| Dashboard | the four tiles carry the API numbers; empty system (0, empty chart, "No posts yet"); a stat the server leaves out shows a dash; both load errors with Try again; Latest posts columns | su | D, M (fails, 4.1) | none | 93-b:432, 452, 469, 479, 498 |
| Clubs Refresh | "Refreshing…", busy, second press ignored, rows kept, "Updated."; failed Refresh keeps rows; first load error with Try again; Add club visibility | ed, mod, su | D, M | none | 93-b:520, 541, 556, 569, 585 |
| `/contest/cycles/:id/edit` | before launch (all but month editable); started (title, tally, points, started weeks locked; note shown); month over (everything locked); Save, Saved, reload; Cancel and Back change nothing; blank title refused; locked field refused by the server (409, "Some of these fields can no longer be edited.") even when the form is bypassed; unchanged locked value is not a change; unknown id; load error; save error keeps typing | ed allowed; co no-access page and API 403; su | D, M | none | 93-c:129, 149, 183, 210, 220, 239, 264, 272, 283, 293, 306, 320, 339 |
| `/talents` | rotation (Community/Contest), status, slots, Open, "← Talents"; load error with Try again | ed, mod, su; co no-access | D, M | none | 93-d:93, 119, 150, 404 |
| `/talents/:weekStart` | empty draft; shortlist; Add needs a headline; edit, move, remove, Sponsored off in 1 to 3; API refusals in words; past week ended; publish needs a clip and the checked box; Discard draft; publish the current week (public Home reads it); Pull clip; add to a live week asks "I have checked this clip"; End week; week load error with Try again; unknown week start | ed, su edit; mod can pull and end, no editing; co no-access | D, M | none | 93-d:132, 164, 202, 240, 265, 275, 287, 308, 344, 364, 385, 416, 436, 460 |
| Roles list `/settings` | rows, links, load error with Try again | su | D, M | none | 93-e:76, 90 |
| Staff reset: Send dialog and `/reset-password` | dialog keyboard (focus on Cancel, Tab stays inside, Escape, Cancel, Close send nothing, focus returns); Send link; the "Set a new password" form (short, mismatch, success); old password stops, new works; audit rows; link used then refused; link replaced by a newer one; link expired; made-up token; missing token; save fault keeps the link usable; refusals (own account 409, deactivated 409, unknown 404, admin to su 403, editor 403); deactivated account message | su sends; adm may send to an editor | D, M | `staff-password-reset`: who, first name, "1 hour", link to `/reset-password?token=`, never a password (see 3.3) | 93-e:114, 141, 170, 216, 245, 262, 276, 301 |
| Remove a staff account `/settings/roles/delete/:id` and the old path | Edit → Remove account → "Remove this staff account?" (body says what happens); Cancel; Remove; account anonymised; sessions dead; audit row; repeat is 409; old path goes to the Roles list; unknown id; load error; failed removal with Try again; own account refused; refused for adm, ed, mod | su; adm, ed, mod refused | D | none | 93-e:320, 353, 366, 389, 420 |
| Child safety vetting card | "Mark as vetted" dialog (focus in, Escape and Cancel change nothing, focus returns); "Clear vetting record" acts at once (see 3.4); admin sees no card and the API refuses; PATCH fault shows the message | su; adm | D | none | 93-e:436, 479 |
| `/settings/points-caps` | defaults; invalid numbers; no change; Cancel; "Change the daily caps?" → Confirm → "Caps saved"; API holds the values; audit row; Confirm fault; load error | adm, su allowed; ed, mod refused | D, M | none | 93-e:511, 544, 568, 587, 602, 615 |
| `/users/dob-correction-requests` and the correction form | 17 to adult waits for a second approver; one open request per account (409); "Waiting for a second approver"; asker sees "You" and Withdraw only; asker cannot approve (same person: "A different admin must approve this correction."; moderator: "Only a superadmin can approve this correction."); Decline; Approve applies the change; unvetted admin gets the "Needs child-safety vetting" card and a 403; empty list; load error; failed Approve keeps the row | vet asker, vetted su approver, second vetted mod, unvetted mod and su, ed, co | D, M | `guardian-safety-notice` sent once on Approve, none on Decline | 93-f:56, 76, 98, 124, 147, 167, 190, 212, 229, 239, 254, 267 |
| `/users/invite` | tabs; Send off until an address and the box are there; one person (row, audit `user_invitations.sent`, summary); pasted list (ready, unusable, repeated, existing account, asked not to be invited, already invited; CSV of failed and skipped rows); Try again sends only the failed; `.csv`, `.xlsx`; macros, old Excel and other types refused; 5,000-row note; more than 500 stops; exactly 500; API caps (unattested 400, 501 is 400, 1,000 in 24 hours is 429, other admin not blocked) | mod, su; ed, co refused | D, M | none testable (3.2) | 93-g:62, 86, 111, 163, 187, 200, 212, 231, 247, 266, 274, 282, 306, 441 |
| `/users/invitations` | rows; Resend off for 24 hours with the reason; Cancel confirm with "Keep it"; API 429 and 409 words; empty; load error with Try again; Load more past 50; ed alert; co no-access | mod, su; ed, co | D, M | none | 93-g:342, 373, 389, 426, 441 |

## 3. What could not be tested, and what differs from the brief

3.1 Playwright was never run in this container, as instructed. Only `tsc` ran locally (`npx tsc -p e2e --noEmit` stops with TS5107 on the existing `e2e/tsconfig.json` under the installed TypeScript, which is not mine to change; the same project with `ignoreDeprecations` set passes clean). There is no eslint configuration for `e2e/` (only `apps/admin`, `apps/web`, `services/api` have one), so eslint could not be run on the changed files.

3.2 Invitation emails. The batch path does not go through the harness's mail capture and the harness has no mail provider, so every invited address comes back "Could not be sent". The invitee's email (wording, sign-up link, opt-out link, link working once) cannot be read and is not tested. The Resend success path cannot be tested for the same reason; only that Resend is on or off, and the server's refusals, are.

3.3 Staff password reset email. The harness API has no mail provider, so the real "Send link" answers 503 "We couldn't send the email. Try again later." and (by the product's own rule) withdraws the token again. The tests check exactly that, and read the email that would have gone out from the harness's capture (`emails.log`): template `staff-password-reset`, the person's first name, "1 hour", a link to `/reset-password?token=`, no password; the captured link is dead because the token was withdrawn. The harness capture holds the template, address and data only, so email subjects are not checked anywhere. The behaviour of the link itself (opens "Set a new password", works once, stops after use, expired, replaced by a newer one, made-up, missing) is tested with tokens made in `q6-admin.ts` the way the API's own store makes them (Redis, namespace `admin:password-reset`, one live link per account). So "link works once" is tested on a minted token, not on the token in an email that was delivered.

3.4 "Clear vetting record" has no confirmation by design (Decision Log #948 / B-490); only "Mark as vetted" asks first. The brief expected a confirmation on both. The test checks the decision as written: Mark asks (with keyboard checks), Clear acts at once.

3.5 Contest cycles. "After launch" and "month over" are seeded cycles for the current and a past month (`createContestCycle`); no test clock was used. If the server's own date ever put the current month before launch, the three tests that need a running month skip themselves (none skipped in the last runs).

3.6 Not covered because they belong to other areas or were outside the brief: the tournament admin pages (Q2); the content of Users, Moderation, Activity, Media library, Competitions, Username reviews and the other lists beyond "opens for the right roles, shows the refusal, not cut off at 1280 and 390" (the sweep); "Try again" on those screens' own load errors; keyboard checks on dialogs outside the ones named above; tap-target size outside the 390px bar (the code sets 44px only there).

3.7 The Console runs on a Vite dev server with `React.StrictMode`, which runs every screen's load twice. A fault that fires once is answered by the second load before the error shows. `failLoads` in `q6-admin.ts` therefore fails every matching GET until stopped. Other QA specs that fault a load once may see the same.

## 4. Product defects (tests left failing)

All widths are 390px. "Cut off" means: content wider than its frame, frame is `overflow: hidden`, so the rest cannot be reached.

4.1 Tables cut off, or the page scrolls sideways, at 390px
- Categories list. `div.ac-table`, 448px of content in 350px. `93-b:162` (assertion :169). `apps/admin/src/pages/content/content.css:114` (`.ac-table { overflow: hidden }`, fixed-column grid).
- Articles list. `div.ac-table`, about 512px in 350px. `93-b:343` (:352), same CSS. It passed once, in run 51155458208, and failed in every other run (51149104133, 51159898415, 51162415779, 51163372161, 51165462353, 51168410183); a second dispatch of the file alone gave the same failure as the first.
- Dashboard "Latest posts". `div.admin-dashboard__posts-frame`, 520px in 306px. `93-b:498` (:510). `apps/admin/src/pages/DashboardPage.css:163`.
- Users list. `div.us-table`, 528px in 350px. `93-a:301` (:314). `apps/admin/src/pages/users/users.css:134`.
- Date-of-birth corrections list. `div.us-table`, 567px in 350px. `93-f:267` (:273). Same CSS.
- Moderation page scrolls sideways by 8px. `93-a:301` (:314).
- Talents week page scrolls sideways by 39px. `93-d:460` (:463). Suspected: the slot row `.tl-slot` (`apps/admin/src/pages/talents/talents.css:42`, `display: flex`, no wrap); not verified. It passed once (run 51165462353) and failed in the other four runs that included it (51155458208, 51158970192, 51159898415, 51168410183).
- At 1280px the same sweep passes for every screen.

4.2 A load error with no "Try again" (the brief: every admin load error offers it)
- Media preview. Page shows the heading "File not found" and "Couldn't load this file. Please try again from the library." with only "Back to Media". The heading is also wrong for a server fault. `93-b:390`. `apps/admin/src/pages/media/MediaPreviewPage.tsx`.
- Contest edit form. Shows the message as an alert and nothing else. `93-c:293`. `apps/admin/src/pages/contest/ContestFormPage.tsx`.
- Daily point caps. Alert with no button. `93-e:602`. `apps/admin/src/pages/settings/PointsCapsPage.tsx`.
- Pending date-of-birth corrections. Alert, the table headings and no rows, no button. `93-f:239`. `apps/admin/src/pages/users/DobCorrectionRequestsPage.tsx`.
- Error text on all four: the server's own message; the tests stop at "the load error offers a Try again button" (`expect(...).toBeVisible()` failed, 5s).

4.3 Dialogs that do not take the keyboard focus
- Talents week page: the Publish week, Discard draft, End week and Pull clip dialogs (`Modal` in `apps/admin/src/pages/talents/TalentWeekPage.tsx:47`). Opening End week by keyboard does not move focus into the dialog. `93-d:416` (:424, "focus moved into the dialog", expected true, received false). The remaining steps (Tab stays inside, Escape changes nothing, focus returns) did not run because this assertion stopped the test, so they are unverified, not passing.
- Daily point caps "Change the daily caps?" confirmation (`role="alertdialog"`, `PointsCapsPage.tsx:171`): focus does not move into it. `93-e:568` (:579). Same remark about the later steps.
- For comparison the staff reset dialog and the "Mark as vetted" dialog do move focus, trap Tab, close on Escape and Cancel and give focus back (tests pass: 93-e:114, 436).

## 5. Things the code does that the brief did not say (tests follow the code)

- A password reset link is checked only when the new password is sent: opening a dead link shows the "Set a new password" form first; pressing "Update password" then gives "This link can't be used." (only a missing token shows it at once).
- "End week" leaves the clips on the homepage until the next week is published (the dialog says so). "Discard draft" returns to the Talents list.
- The invitation form removes repeated addresses before sending, so the result summary has no "Repeated addresses removed" line for them; the preview does say "1 repeated, removed". A file's header row counts as one of the 5,000 rows read, so a 5,100-row file gives 4,999 ready addresses.
- Child-safety vetting gates the suspected-illegal and incorrect-details screens for every role, an unvetted admin or super admin included; the sweep expects only the vetted moderator through.
- The Dashboard's empty chart draws no bars; "No data yet." appears only when the statistics did not arrive at all. The visits tile moves as the Console is used (it counts its own visit), so the test checks it against the API read before and after.
- A moderator may open `/categories/new` and `/articles/new` (they load nothing) and is refused when saving.

## 6. Every dispatch

Workflow "E2E Playwright (on demand)", branch `qa/q6-admin-console`, one at a time. The workflow's concurrency group is shared by all QA branches, so a newer pending run replaces an older pending one; the first dispatch was lost that way, and for over two hours a full-suite run from another branch held the slot.

| # | Run | Filter | Commit | Result | Playwright time |
|---|---|---|---|---|---|
| 1 | [50850454766](https://github.com/Tracymao/soccernity-mvp/actions/runs/50850454766) | `93-b` | earlier commit | cancelled before it started (replaced in the shared queue) | none |
| 2 | [51147554855](https://github.com/Tracymao/soccernity-mvp/actions/runs/51147554855) | `93-` | `c2d2310` | 16 passed, 7 failed, 110 skipped (the files ran in serial mode, so one failure skipped the rest of its file) | 2.0 min |
| 3 | [51149104133](https://github.com/Tracymao/soccernity-mvp/actions/runs/51149104133) | `93-` | `8586881` | 98 passed, 35 failed | 23.3 min |
| 4 | [51155458208](https://github.com/Tracymao/soccernity-mvp/actions/runs/51155458208) | `93-` | `1639d0c` | 117 passed, 17 failed | 12.3 min |
| 5 | [51158970192](https://github.com/Tracymao/soccernity-mvp/actions/runs/51158970192) | `93-d 93-e` | `8a49183` | 37 passed, 4 failed | 1.6 min |
| 6 | [51159898415](https://github.com/Tracymao/soccernity-mvp/actions/runs/51159898415) | `93-` | `8a49183` | 123 passed, 11 failed | 9.2 min |
| 7 | [51162415779](https://github.com/Tracymao/soccernity-mvp/actions/runs/51162415779) | `93-b` (second run of the file, because `93-b:343` had changed result) | `8a49183` | 20 passed, 5 failed (the 5th, the dashboard tile check, was a test mistake, later fixed) | 1.8 min |
| 8 | [51163372161](https://github.com/Tracymao/soccernity-mvp/actions/runs/51163372161) | `93-a 93-b` | `6b723b7` | 47 passed, 5 failed (the new cut-off sweep at 390px found 4.1; the tile check passed) | 7.4 min |
| 9 | [51165462353](https://github.com/Tracymao/soccernity-mvp/actions/runs/51165462353) | `93-` | `ff71a42` | 124 passed, 12 failed (11 defects, 1 tile check that was a test mistake, later fixed) | 11.0 min |
| 10 | [51168410183](https://github.com/Tracymao/soccernity-mvp/actions/runs/51168410183) | `93-b 93-d` | `7d5a76c` | 37 passed, 6 failed (all six are defects in section 4) | 2.0 min |

Between runs the test mistakes found were fixed in the tests only (for example: an item-add answers 201, the Roles load error needed `failLoads`, the reset link is checked on submit, End week keeps clips public, the visits tile). The specs have not changed since run 10 (`7d5a76c`); this report is the only change after it.

Flaky: `93-b:343` (Articles list at 390px) passed once and failed in six runs; `93-d:460` (Talents week page at 390px) passed once and failed in four. Both are recorded in 4.1 with every run; both files were dispatched alone again (runs 7 and 10) and failed again.
