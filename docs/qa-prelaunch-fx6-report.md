# Pre-launch QA, FX6: the second counting run

Date: 2026-12-24. Branch `qa/fx6-counting-run`. Measured commit: `origin/main` at **`3d4ef59623c02461de4180025f9d68cbaa7ede8b`**.
No application code and no spec was changed. Every run below was made on `main` at that commit, one at a time, through the
"E2E Playwright (on demand)" workflow.

## Result

The whole suite ran to the end: **1923 passed, 2 failed, 0 flaky, 12 skipped** (1,937 tests in 151 files).
**It is not clean**, so launch gate step 6.10 stays open. Both failures are specs out of date (class b). No product defect and no
environment failure was found. All 43 earlier failures pass.

## Handshake

The five fix pull requests are merged into `main` (git log): FX1 #1401 (`fix/fx1-tournaments`), FX2 #1403
(`fix/fx2-search-and-inactive`), FX3 #1404 (`fix/fx3-web`), FX4 #1406 (`fix/fx4-admin`), FX5 #1407 (`fix/fx5-specs`).

## CI on the same commit

[CI run 51531130952](https://github.com/Tracymao/soccernity-mvp/actions/runs/51531130952) (push to `main`, sha `3d4ef59`): **success**.

| Job or step | Result |
|---|---|
| Lint | success |
| Unit tests | success. admin: 112 files, 1,944 passed. web: 281 files passed and 1 skipped; 5,219 passed, 28 skipped. api: 517 suites passed and 1 skipped; 11,666 passed, 12 skipped |
| API e2e | success: 117 suites, 1,916 passed |
| Build | success |
| Dependency audit | success (the production gate, High and above, passed) |

## Runs

| Run | Inputs | Link | Passed | Failed | Flaky | Skipped | Minutes |
|---|---|---|---|---|---|---|---|
| (a) whole suite | all empty or off | [51531460275](https://github.com/Tracymao/soccernity-mvp/actions/runs/51531460275) | 1923 | 2 | 0 | 12 | 279.9 |
| (b) spec 16 alone | `spec_filter=16-fc8-final-week`, `test_clock_iso=2026-11-26T10:00:00Z` | [51577507814](https://github.com/Tracymao/soccernity-mvp/actions/runs/51577507814) | 9 | 0 | 0 | 0 | 1.1 |
| (c) spec 24 alone | `spec_filter=24-b271-admin-two-factor`, `admin_2fa_enforced=true` | [51578096770](https://github.com/Tracymao/soccernity-mvp/actions/runs/51578096770) | 6 | 0 | 0 | 1 | 0.8 |

Minutes are Playwright's own test time, not the job's. Artifacts are named `e2e-playwright-<run id>` and are kept for 14 days.

**Time limit.** Run (a) was not cut off, but its test step took about 280 of the 300 minutes allowed. Q7's run took 249.4.
133 of the 150 files both runs share were more than 5% slower, about 12% more test time in total, so the growth is not in one
spec. The cause was not established. The next whole run could be cut off.

## Comparison with Q7

| | Q7 (`dc0f4c7`) | FX6 (`3d4ef59`) |
|---|---|---|
| Tests (files) | 1,926 (150) | 1,937 (151; `93-h-dismiss-reason` is new) |
| Passed | 1870 | 1923 |
| Failed | 43 | 2 |
| Flaky | 0 | 0 |
| Skipped | 13 | 12 |
| Minutes | 249.4 | 279.9 |

### Skips in run (a)

All are by design.

| Skips | Spec | Why |
|---|---|---|
| 1 | 15 | needs a fresh API process |
| 8 | 16 | the final week is live only from day 25. All of spec 16 passed in run (b) |
| 2 | 17 | single-phase tests |
| 1 | 24 | needs two-factor enforced. It ran and passed in run (c), where the test that turns two-factor off skips by design |

Spec 69's mobile test, which skipped in Q7, ran and passed.

## Failures

Classes: **a** product defect, **b** spec out of date or flaky, **c** environment. Screenshots are under `artifacts/` in artifact
`e2e-playwright-51531460275`. Nothing was fixed.

| Spec:line | Class | Error | Code | Alone | Screenshot |
|---|---|---|---|---|---|
| `70-r118-competition-admin.spec.ts:133` (assertion at `:163`) | b | `getByRole('heading', { name: 'You can’t create competitions' })`: element(s) not found | `apps/admin/src/auth/routeAccess.ts` (`/competitions/new` takes `CONTENT_GATE`), `apps/admin/src/auth/RequireRoleAccess.tsx` | fails, [51578637649](https://github.com/Tracymao/soccernity-mvp/actions/runs/51578637649) (1 passed, 1 failed) | `70-r118-competition-admin--a95ba-pages-with-no-write-control/test-failed-3.png` |
| `89-a-1-admin-list-and-create.spec.ts:658` (assertion at `:662`), A22-moderator | b | `getByRole('heading', { name: 'Create tournament', level: 1 })`: element(s) not found | `apps/admin/src/auth/routeAccess.ts` (`/tournaments/new` takes `TOURNAMENT_MANAGER_GATE`), `RequireRoleAccess.tsx` | fails, [51579079146](https://github.com/Tracymao/soccernity-mvp/actions/runs/51579079146) (30 passed, 1 failed) | `89-a-1-admin-list-and-crea-87678-ments-new-for-the-moderator/test-failed-1.png` |

**Why both are class b.** Each opens a create page as a moderator. Both screenshots show the "No access" page with "You don’t
have access to this page." and no "Try again". That is what the founder decided on 2026-12-23 and what FX4 built. The two tests
still expect the earlier per-page refusal cards. FX4's browser runs did not include these two files.

Seen and not changed: those earlier cards (`CreateCompetitionPage.tsx:46`, `CreateTournamentPage.tsx:81`) now appear to be
unreachable through the router, because the roles they were written for get the no-access page first (read from the code).

## The 43 earlier failures

The result in run (a). "Changed by" names the FX report item. Q7's short spec names are kept; spec files are in `e2e/tests/`.

| # | Spec:line in Q7 | Line now | Q7 class | What failed in Q7 | Changed by | Now |
|---|---|---|---|---|---|---|
| 1 | `66:197` | 197 | - | not described in Q7 | FX5 item 1 | passed |
| 2 | `69:91` | 91 | a | A click low on the progress bar does not seek (`Expected: > 0.6, Received: 0.117`) | FX3 item 1 | passed |
| 3 | `89-a-2:758` | 758 | a | Saving a changed stage format shows "Unexpected Application Error!" | FX1 item 2 | passed |
| 4 | `89-a-2:1035` | 1035 | a | An editor is offered "Cancel tournament" on a draft (`Expected: 0, Received: 1`) | FX1 item 1 | passed |
| 5 | `89-a-3:796` | 796 | a | A signed-in visitor sees no usernames in the squad list | FX1 item 4 | passed |
| 6 | `89-e-2:587` | 587 | a | "Saved." never appears after saving stage settings | FX1 item 2 | passed |
| 7 | `89-e-3:278` | 278 | a | Same cause on the match page: the Scorers section lacks the expected names | FX1 item 4 | passed |
| 8 | `89-e-3:701` | 701 | a | Shirt number 0 is accepted (`Expected: 400, Received: 200`); decided range is 1 to 99, unless since re-decided | FX1 item 6 | passed |
| 9 | `89-e:850` | 850 | a | Empty note on a dispute shows the generic error, not "Write what you decided first." | FX1 item 3 | passed |
| 10 | `89-f:1113` | 1192 | a | An adult asked again for consent is refused (403, "This can’t be done right now.") | FX1 item 5 | passed |
| 11 | `89-f:1928` | 2007 | a | Same: "editor is not offered Cancel" | FX1 item 1 | passed |
| 12 | `89-f:1944` | 2023 | a | No Cancel control on a running tournament (element not found) | FX1 item 1 | passed |
| 13 | `89-g:1806` | 1818 | a | Same, in the role matrix (list of drawn controls differs) | FX1 item 1 | passed |
| 14 | `91-a:430` | 430 | - | not described in Q7 | FX2 report | passed |
| 15 | `91-a:605` | 607 | a | Edit Profile panel: focus does not move in, Escape and focus return fail | FX2 item 4 | passed |
| 16 | `91-b:785` | 785 | a | "Request a new link" stays on "This link can’t be used" | FX3 item 7 | passed |
| 17 | `91-f:384` | 384 | a | Data export page offers no way to type the two-factor code | FX3 item 6 | passed |
| 18 | `91-m:418` | 418 | b | Flaky. A press just below the 24 px switch did not turn it off (`Expected: "false", Received: "true"`). Passed when the file ran alone; cause not established | FX5 item 2 | passed |
| 19 | `92-e:1385` | 1385 | a | Vote button is 40 px high at 390 px, under the 44 px minimum | FX3 item 3 | passed |
| 20 | `92-f:703` | 703 | a | "See the month" link: hit area under 44 px | FX3 item 3 | passed |
| 21 | `92-g:392` | 392 | a | No "Try again" after a failed match read | FX3 item 5 | passed |
| 22 | `92-h:351` | 351 | a | No "Try again" after a failed events read | FX3 item 5 | passed |
| 23 | `92-i:583` | 583 | a | League tab strip is 605 px wide at 390 px | FX3 item 4 | passed |
| 24 | `92-i:836` | 836 | a | A long one-word headline makes the story block 855 px wide at 390 px | FX3 item 4 | passed |
| 25 | `92-k:203` | 203 | a | No "Try again" on the profile load error | FX3 item 5 | passed |
| 26 | `92-k:458` | 458 | a | Block dialog opens without moving focus into it | FX3 item 2 | passed |
| 27 | `92-l:107` | 107 | - | not described in Q7 | FX2 report | passed |
| 28 | `92-l:130` | 130 | - | not described in Q7 | FX2 report | passed |
| 29 | `92-l:138` | 138 | a | No "Try again" on the search error | FX2 item 3 | passed |
| 30 | `93-a:301` | 307 | a | Cut off or scrolling sideways at 390 px. The first screen reported differs: dashboard posts table (520 px in 306 px) in the whole run, users table (528 px in 350 px) alone | FX4 item 1 | passed |
| 31 | `93-b:162` | 162 | a | Categories table cut off at 390 px | FX4 item 1 | passed |
| 32 | `93-b:343` | 343 | a | Articles table cut off at 390 px (passed once during Q6) | FX4 item 1 | passed |
| 33 | `93-b:390` | 390 | a | No "Try again" on the media preview load error | FX4 item 2 | passed |
| 34 | `93-b:498` | 498 | a | Dashboard "Latest posts" cut off at 390 px | FX4 item 1 | passed |
| 35 | `93-b:541` | 546 | b | Flaky. The row count was read before the table had loaded (`Expected: 0, Received: 21`) | FX5 item 3 | passed |
| 36 | `93-c:293` | 293 | a | No "Try again" on the contest edit load error | FX4 item 2 | passed |
| 37 | `93-d:416` | 416 | a | Talents dialogs do not take keyboard focus | FX4 item 3 | passed |
| 38 | `93-d:460` | 460 | a | Talents week page scrolls sideways at 390 px (32 px): a long username runs past the edge (see screenshot). Depends on the name: it passed alone here, and once during Q6 | FX4 item 1 | passed |
| 39 | `93-e:436` | 436 | b | Depends on the data in a whole run. "Recorded … by name" lacks the name: it is looked up in the newest 250 staff only, and the whole run very likely holds more (inferred, not counted) | FX4 item 5 | passed |
| 40 | `93-e:568` | 568 | a | Point caps confirmation does not take keyboard focus | FX4 item 3 | passed |
| 41 | `93-e:602` | 602 | a | No "Try again" on the point caps load error | FX4 item 2 | passed |
| 42 | `93-f:239` | 239 | a | No "Try again" on the corrections list load error | FX4 item 2 | passed |
| 43 | `93-f:267` | 267 | a | Date-of-birth corrections table cut off at 390 px | FX4 item 1 | passed |

**43 of 43 passed.**

- `66:197`: FX5 retitled the test.
- `92-f:703`: Q7 classed it a product defect. FX3 found the test did not scroll the link into view; FX3 changed both the test
  (founder agreed) and the link's hit area.
- `91-m:418`: it was flaky. One pass does not prove that an occasional failure is gone (FX5 report).
- `89-f` and `89-g`, `91-a`, `93-a`, `93-b`: some line numbers moved because the fixes added lines.

No result is held for the founder from this run.

## For the UI/UX session (Figma)

Copied from the FX1 to FX4 reports. No Figma change was made by those passes or by this one.

### From FX1 (`docs/fx1-tournaments-report.md`)

**Admin Console:**

- Tournament details: "Cancel tournament" is shown to admin and superadmin only (not editor), and now also on a running tournament.
- Stage settings: "Saved." appears under the form after a save and goes when a value changes.
- Dispute, "Correct the result": saving with no decision shows "Write what you decided first." in the form.
- Match page, team sheets: "Emergency contact" is shown only beside cleared players. No button for a withdrawn or otherwise uncleared player, or on a cancelled match, or when the tournament is not open or running.
- Activity log: new "Action kind" entry "Tournament player emergency contact not shown". Row action text "Emergency contact not shown (reason)", where the reason is one of: player not on the team sheet, player not cleared, match not found or cancelled, tournament not found, tournament not open or running, no contact held. Notes show the stored text, as the "shown" rows do.

**Web:**

- Squad list, scorers and team sheets: a signed-in visitor sees usernames when the tournament shows player names.
- My tournaments: an adult asked again sees the consent step ("Say yes") again instead of "You said yes".
- Team sheet: out-of-range shirt numbers show "Shirt numbers must be different whole numbers from 1 to 99.".

### From FX2 (`docs/fx2-search-and-inactive-report.md`)

- **Login page (desktop and mobile), new state:** the notice "Sign in again to reactivate your account." between the
  subtitle and the Email field, in the same box style as the form error. It shows after a reload or a direct visit to
  the inactive-account page.
- **Search page (desktop and mobile), error state:** a new centred "Try again" button under the error line, pill
  shape, 44px high.
- **Edit Profile window:** opens with the keyboard focus ring on the close button (when opened by keyboard), and
  closes on Escape. No layout or wording change.
- **Inactive Account page:** no visual change. A reload now leaves it for the Login page.
- **Search, New message:** no layout or wording change. Results follow the signed-in rules.
- **Team roster invite:** no layout or wording change. Results list adults only.

### From FX3 (`docs/fx3-web-report.md`)

| Screen | Change |
| --- | --- |
| Block dialog | Cancel shows the focus ring when the dialog opens. |
| Vote button, phone | 44px high (was 40px). Desktop unchanged. |
| Homepage, phone and tablet | Long words break inside the story block. League tabs scroll in their row. "More" stays at the right end of the row. |
| Match Centre | "Try again" button under the error, for the match and for the Summary events. |
| Another person's profile | "Try again" text button under the load error. |
| Download my data | New "Two-factor code" field, with the hint "Enter the 6-digit code from your authenticator app, or a backup code." The API's errors show under it: "A two-factor code is required." and "That code did not work. Check it and try again." |
| Reinstate (dead link) | "Request a new link" now opens the existing request form. |
| Create Profile | New "Sign out" text button, top right of the form column. |
| Sign in, account that cannot cancel by signing in | The note reads: "Your account is scheduled for deletion in 30 days." |
| Inactive Account, confirm step before delete (everyone) | "Sign back in within 30 days to cancel and keep your account." is removed. It now reads: "Deleting starts a 30-day grace period. After 30 days, your account and everything in it are permanently deleted and can't be recovered." |
| Inactive Account, after delete, can cancel | Message unchanged. The sign-in page that follows now shows the full note. |
| Inactive Account, after delete, cannot cancel | The message reads only: "Your account is scheduled for deletion in 30 days." ("Taking you to the login page…" is gone too.) |
| Deletion email, cannot cancel | The sentence "If you change your mind, sign back in with your password within 30 days and the deletion is cancelled." is left out. |
| Delete account, child awaiting a guardian | The cancel sentence reads: "Your guardian has not approved your account yet, so you can only cancel by signing back in if they approve it within those 30 days." The confirmation after the request ends: "You can only cancel by signing in if your guardian approves your account before then." |
| Sign in, account that can cancel | New note after a delete request: "Your account is scheduled for deletion in 30 days. Sign in before then to cancel it." |
| Register your team, under 18 | Heading, then "Teams can only be created by someone aged 18 or over" in a callout, then "Back". No form. |
| Change guardian email | Notice title: "Sending a new email asks the new guardian to approve. Earlier declines still count." |

### From FX4 (`docs/fx4-admin-report.md`)

- **Sidebar:** differs by role, as in the table under item 4.
- **No-access page:** the sentence is now "You don’t have access to this page." and it appears on every screen a role cannot open. It has no "Try again".
- **Tournament detail (not changed here):** editors and moderators still see the Matches and Standings tabs, which now lead to the no-access page.
- **Tables below 1024px:** each scrolls sideways inside its card; the page does not. Moderation tabs wrap to a second line. Long Talents usernames wrap.
- **Date of birth corrections at 720px and below:** stacked cards with "User:", "Age group:", "Asked by:", "Asked:", "Closes:" and "Reason:" labels; 44px buttons and links.
- **"Try again" button:** new outline button on media preview, contest edit, point caps and date of birth corrections. Media preview's load fault shows "Couldn’t load this file. Please try again from the library." without a "File not found" heading.
- **Dialogs:** a visible focus on Cancel (or the publish checkbox) when a Talents or point caps dialog opens.
- **Report page:** new "Reason (optional)" text box above the action buttons, with the line "Saved only when you dismiss the report." The same box is on the Contact Us report view.
- **Action log:** a dismissal with a reason reads "Dismissed. Reason: …".
