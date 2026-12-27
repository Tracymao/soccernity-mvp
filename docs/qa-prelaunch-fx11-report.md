# Pre-launch QA, FX11: the final pre-launch counting run

Date: 2026-12-25. Branch `qa/fx11-counting-run`. Measured commit: `origin/main` at **`c9c28c2ca008e81b61ea8d4f0713dfb03add9ddc`**.
No application code and no spec was changed. Every run below was made on `main` at that commit, one at a time, through the
"E2E Playwright (on demand)" workflow.

## Result

The whole suite ran to the end in three parts: **1934 passed, 3 failed, 0 flaky, 7 skipped** (1,944 tests in 152 files).
**It is not clean**, so launch gate step 6.10 stays open. All three failures are in the specs or their support code
(class b). No product defect and no environment failure caused a failure. The two FX6 failures now pass.

## Handshake

The four pull requests are merged into `main` (git log): #1409 (the two spec updates after FX6, with the tournament tab
follow-up), FX8 #1412 (`fix/fx8-search-and-web`), FX9 #1411 (`fix/fx9-admin-leftovers`) and FX10 #1413
(`ci/fx10-playwright-shards`).

## CI on the same commit

[CI run 51788950859](https://github.com/Tracymao/soccernity-mvp/actions/runs/51788950859) (push to `main`, sha `c9c28c2`): **success**.

| Job or step | Result |
|---|---|
| Lint | success |
| Unit tests | success. admin: 112 files, 1,966 passed. web: 281 files passed and 1 skipped; 5,226 passed, 28 skipped. api: 517 suites passed and 1 skipped; 11,668 passed, 12 skipped |
| API e2e | success: 117 suites, 1,916 passed |
| Build | success |
| Dependency audit | success (the production gate, High and above, passed) |

## Runs

| Run | Inputs | Link | Passed | Failed | Flaky | Skipped | Test minutes |
|---|---|---|---|---|---|---|---|
| (a) whole suite, combined | all empty or off | [51789893549](https://github.com/Tracymao/soccernity-mvp/actions/runs/51789893549) | 1934 | 3 | 0 | 7 | 248.2 |
| (a) part 1 of 3 | | | 605 | 1 | 0 | 7 | 85.6 |
| (a) part 2 of 3 | | | 275 | 2 | 0 | 0 | 86.9 |
| (a) part 3 of 3 | | | 1054 | 0 | 0 | 0 | 75.7 |
| (b) spec 16 alone | `spec_filter=16-fc8-final-week`, `test_clock_iso=2026-11-26T10:00:00Z` | [51804710905](https://github.com/Tracymao/soccernity-mvp/actions/runs/51804710905) | 9 | 0 | 0 | 0 | 1.1 |
| (c) spec 24 alone | `spec_filter=24-b271-admin-two-factor`, `admin_2fa_enforced=true` | [51807331722](https://github.com/Tracymao/soccernity-mvp/actions/runs/51807331722) | 6 | 0 | 0 | 1 | 0.8 |

Minutes are Playwright's own test time, not the job's. Run (a)'s combined row is what its `combined total` job wrote.
Artifacts are named `e2e-playwright-<run id>-part-N-of-M` and are kept for 14 days.

**Time.** Run (a) took 2 h 18 min from dispatch to the combined total. Part 2's `actions/checkout` step took 49 minutes
(almost all of it in `git fetch`, on that GitHub runner), so its tests started at 13:58 rather than about 13:09. Its
tests then took 86.9 of the 150 minutes the step allows. No limit was reached and no result was affected.

## Comparison with FX6

| | FX6 (`3d4ef59`) | FX11 (`c9c28c2`) |
|---|---|---|
| Tests (files) | 1,937 (151) | 1,944 (152; `93-i-activity-log-narrow` is new) |
| Passed | 1923 | 1934 |
| Failed | 2 | 3 |
| Flaky | 0 | 0 |
| Skipped | 12 | 7 |
| Test minutes | 279.9 (one job) | 248.2 (three parts) |

**Both FX6 failures pass:** `70-r118-competition-admin.spec.ts:133` (part 1) and `89-a-1-admin-list-and-create.spec.ts:658`
(part 2, for the moderator, the editor and the admin).

### Skips

| Run | Skips | Spec | Why |
|---|---|---|---|
| (a) | 1 | 15 | by design: needs a fresh API process |
| (a) | 2 | 17 | by design: single-phase tests |
| (a) | 1 | 24 | by design: needs two-factor enforced. It ran and passed in run (c) |
| (a) | 3 | 49 (`:209`, `:230`, `:239`) | **not by design**: the file runs in order, so they did not run after the failure at `:198` |
| (c) | 1 | 24 (`:317`) | by design: the test that turns two-factor off |

Spec 16's eight live tests did **not** skip in run (a). The run was on day 25, so the final week was live on the real
clock, and all nine tests of spec 16 passed there as well as in run (b).

## Failures

Classes: **a** product defect, **b** spec out of date or flaky, **c** environment. Screenshots are under `artifacts/` in
artifact `e2e-playwright-51789893549-part-N-of-3`. Nothing was fixed.

| Spec:line | Part | Class | Error | Code | Alone | Screenshot |
|---|---|---|---|---|---|---|
| `49-b060-public-profile.spec.ts:198` (assertion at `:206`) | 1 | b (out of date) | `getByRole('menuitem')` `toHaveText`: received a fourth item, `Report user` | `apps/web/src/pages/OtherProfilePage.tsx:459-461`; the expected list is at spec `:206` | **fails**, [51807762562](https://github.com/Tracymao/soccernity-mvp/actions/runs/51807762562) (9 passed, 1 failed, 3 not run) | `49-b060-public-profile-Pub-2a422--the-owner-turns-it-back-on/test-failed-4.png` |
| `89-a-2-admin-detail-setup.spec.ts:677` (A40, assertion at `:744`) | 2 | b (flaky) | stage names read from the API were `["Group round", "Finals"]`, without `"Third place"` | spec `:743-744`; `apps/admin/src/pages/tournaments/TournamentStagesPanel.tsx` (`saveNew`) | passes, [51808341801](https://github.com/Tracymao/soccernity-mvp/actions/runs/51808341801) (31 passed) | `89-a-2-admin-detail-setup--f3bba-tion-add-reorder-and-delete/test-failed-1.png` |
| `89-b-entry-and-players.spec.ts:1038` (B21, setup at `:1041`) | 2 | b (test helper) | `POST /teams` answered 422 `sensitive_content_review_required`, field `name`, category `biometric_genetic`; expected 201 | `e2e/support/q2-tournaments.ts:38` (name suffix) and `:180`; `services/api/src/modules/sensitive-content/sensitive-content.util.ts:72` | passes, [51808916778](https://github.com/Tracymao/soccernity-mvp/actions/runs/51808916778) (44 passed) | none: it failed in API setup, before a page was open (`error-context.md` and `trace.zip` in `89-b-entry-and-players-add-a3f4f-her-team-nothing-is-created/`) |

**Why each is class b.**

- **49-b060.** FX8 added "Report user" to the public profile menu (founder accepted default, 2026-12-24). The screenshot
  shows the menu as built. FX8 updated the same list in spec 92-k but not here, and its browser run did not include this file.
- **89-a-2 A40.** A race in the spec. `toHaveValue('Third place')` at `:743` is satisfied by the text the test has just
  typed, so it does not wait for the save. In the trace the `POST .../stages` was sent at 15:10:33.475 and took 29.5 ms
  to answer 201; the `toHaveValue` check returned at 15:10:33.488, and the stored names were read straight after it. The
  screenshot shows the third stage saved ("3 of 20 added").
- **89-b B21.** The helper bug FX10 described. `qn()` ends each name with three letters from a call counter, and one of
  those endings is a word the sensitive-content check screens for. The check behaved as built. Which test draws that
  ending depends on the files that ran before it in the same worker: in FX10 it was `89-a-3` A62, here it was B21.
  It will keep turning up in whole runs until the helper changes.

### The three tests that did not run

`49-b060` `:209`, `:230` and `:239` were then dispatched by line number, which needs no spec change: [51809702074](https://github.com/Tracymao/soccernity-mvp/actions/runs/51809702074), **3 passed**. They are the failed-save banner, the
Settings row at 390 px, and the under-18 case. This run is extra and is not counted in the totals above.

## Also seen

- FX10's two failures passed here: `89-a-3` A62 (the helper bug moved to another test, above) and `89-d-2` E2 (a probable
  timing race, not changed since).

No result is held for the founder from this run.

## For the UI/UX session (Figma)

Copied from the FX8 and FX9 reports. No Figma change was made by those passes or by this one.

Since FX6, #1409 also changed one screen: on a tournament, editors and moderators no longer see the Matches and Standings
tabs, which closes the FX4 note in the FX6 report.

### From FX8 (`docs/fx8-search-and-web-report.md`)

- **Public profile "…" menu:** new item "Report user" between "Mute {name}" and "Block {name}". It opens the existing
  "Report this user" dialog. On a phone each menu item is at least 44px tall.
- **Followers and Following lists on your own profile:** each name is now a link (same text colour, underline on hover,
  navy focus ring). Rows are 44px tall.
- **Sign-in page:** 20px between the deletion note (or the reactivate note) and the "Email" label.
- **Search and New message, adult viewer:** under-18s no longer appear in people results. The existing empty states show
  instead. No new wording.

### From FX9 (`docs/fx9-admin-leftovers-report.md`)

- **Activity log below 1024px:** each row is a card. Labels down the left: "Time", "Actor" (audit log only), "Action", "Target type", "Target", "Notes". A thin rule between cards, no heading row. Target links are 44px tall.
- **Activity log from 1024px:** same columns, tighter spacing (12px gaps, 16px sides); scrolls sideways inside its card when narrow. At 1024px the Notes column is off to the right until scrolled, so a row with a long note is taller than what is in view.
- **Activity log notes:** the sentences in the tables under items 3 and 4 of `docs/fx9-admin-leftovers-report.md`.
- **Report page, under the action buttons:** two paragraphs where there was one. First the unchanged content sentence ("Remove Content hides it from everyone but you and the other moderators; the original is kept as evidence." or "Recording an action does not by itself remove content."). Then who is told. For a post reported by an account holder: "The person who reported is emailed the outcome and gets a notice in the app. The reported person gets a notice in the app that does not say what was decided, even when the report is dismissed. When Suspend User suspends their account, they are also emailed. If they are under 18, their guardian is emailed about every decision except a dismissal, unless guardian notices are switched off for the account." Without an account the first sentence reads "The person who reported has no account and is emailed the outcome." A Banter Room report adds "Deactivating the room sends them no email." and has no Suspend User sentence; neither do team and fixture reports.
- **New article:** hint reads "No active categories exist yet. Add one first."
- **Moderation queue, note above the list:** "Appeals are reviewed by a **different** admin or moderator than the one who made the original decision. The reported person is emailed the outcome of an appeal and gets a notice in the app. If they are under 18, their guardian is emailed too, unless guardian notices are switched off for the account. The person who reported is not told."
- **Moderation queue, callout below the list,** now four paragraphs:
  1. "Remove Content hides the reported post, comment or message from everyone but the moderators. Suspend User suspends the account behind a user, post, comment or message report, after you confirm. Warn User and Dismiss Report only record the decision."
  2. "The person who reported is emailed the outcome and gets a notice in the app. Deactivating a room sends them no email, and someone who reported without an account gets only the email."
  3. "The reported person gets a notice in the app that does not say what was decided, even when the report is dismissed. When Suspend User suspends their account, they are also emailed. If they are under 18, their guardian is emailed about every decision except a dismissal, unless guardian notices are switched off for the account."
  4. "Reports made from Contact enquiries tell nobody."
