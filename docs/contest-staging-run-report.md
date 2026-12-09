# CH-Q2: Contest month QA run (staging for today's date, the full shortened month locally)

Run 9 December 2026 by a Claude Code QA session, branch `qa-contest-staging-run` from `origin/main` (`73aa4b33`). No application code, test of the app, schema or staging configuration was changed. Two new Playwright specs were added under `e2e/tests/` (listed at the end). Screenshots are kept outside the repository.

## Verdict: pass with issues

- **Part B (the whole month, local, real API, Postgres, Redis, real Chrome for spec 17):** everything run passed (spec 16: 9 of 9; spec 17: 12 passed, 2 skipped by design; new spec 50: 8 of 8). One real fault in the harness, not the product: **spec 17 as committed fails at its first month scene** (finding 1) and skips the other 11 tests. It passes once the joiner's entry is seeded (copy: spec 51).
- **Part A (staging, today's real date only):** only the admin half could be run. Staging has no contest at all, so the closed and open Contest tab states and the Entries list could not be seen. The banners cannot appear on 9 December.

## Blockers

By design, not to be fixed on staging (founder decision, this session):

1. **The staging clock cannot be moved.** The clock is read only from `TEST_CLOCK_ISO`, `TEST_CLOCK_ADVANCE` and `E2E_TEST_CLOCK` (`services/api/src/clock/clock.ts`, `buildAppClock`; wired in `clock.module.ts`). Render sets `NODE_ENV=production` on staging (`render.yaml` line 29), where `buildAppClock` throws if any of the three is set, and `docs/launch-gate-runbook.md` 3.6 says never to set them. There is no HTTP way to move it, on purpose.
2. **No verified test accounts can be made on staging.** Registration needs the emailed token, and only that marks an account verified (`registration.service.ts`). Postmark is at its monthly limit, and the admin user page has no "confirm account" action (`docs/trn-4i-staging-report.md`, line 71).

## Needs the founder

- A player login on staging (any existing verified account, signed in in Chrome) if you want the Entries list and the closed/open Contest tab states looked at on staging today. I had no player session and did not type a password.
- A decision whether a staging Contest should be created for January 2027. I did not submit the Create form, because the brief said not to change staging.

## How staging was reached

Hosts, from `docs/deployment.md` lines 434 to 435 and `docs/trn-4i-staging-report.md`: `staging.soccernity.com`, `admin.staging.soccernity.com`, API `api.staging.soccernity.com`. Production was never opened. The founder signed in as superadmin in the Chrome tab; I typed no password.

## What the code says (cited)

| Question | Answer |
|---|---|
| How the clock moves | Environment only: `buildAppClock` in `services/api/src/clock/clock.ts`. Refused under `NODE_ENV=production`. The local harness restarts the API on the instant it needs (`e2e/support/api-process.ts`, `restartApi({ iso, advance })`). |
| Lifecycle cadence | `ContestLifecycleService.handleCron`, every minute (`contest-lifecycle.service.ts` line 96). `ContestNotificationSweepService.handleCron`, every five minutes (`contest-notification-sweep.service.ts` line 58). Exposure and view-qualification are request-driven (`ContestExposureService`, `ViewQualificationService.heartbeat`). |
| Admin creation form | `apps/admin/src/pages/contest/ContestFormPage.tsx`, route `/contest/cycles/new`. |
| Admin warnings | `contest-admin-warnings.util.ts`: `reminderTargetMonth` (from day 20 of the London month, or day 1 before 08:00), `computeAdminContestWarnings` (sweep stale after 10 minutes, only while the current month has a contest). |
| Entry rules | `ContestService.submitEntry` (`contest.service.ts` line 304): video only, made inside this week's window, not already an entry, one per round. |

## Part A: staging, 9 December 2026

| Step | Expected | Actual | Result | Note |
|---|---|---|---|---|
| A1 Admin signed in; dashboard | Loads | Loads (4394 visits, 17 community users, latest posts listed) | Pass | |
| A2 Admin Contest page, no contest | "No contest yet" with a Create button | "No contest yet ... No contest has ever been created ... it runs itself from 08:00 on day 1." Buttons: Create a contest, Cycle history | Pass | Screenshot `C:\Users\temit\AppData\Local\Temp\claude-chrome-screenshots-rufwlK\screenshot-1796836099349-0.jpg` shows the empty state. |
| A3 Create form fields | Title, month, description, minimum tally, placement points, per-week task and watch limit 3 to 120 s, final task, followers-excluded, exposure tolerance, views per viewer per day | All present (read from the page text) | Pass | Defaults prefilled: weekly 500/300/150, monthly 2,000/1,200/600. |
| A4 A month that has started cannot be created | December absent from the month list | Month list starts at January 2027 and runs to December 2027; text "A month that has started cannot be created." | Pass | |
| A5 Create blocked until required fields are set | A message naming them | "Create is blocked until these are set: contest title, minimum tally, week 1 task, week 1 watch limit, ..." | Pass | The form was not submitted. |
| A6 Next-month banner (day 20 on) and its clearing | Shown from day 20 of the month; clears when created | Not observable: today is day 9 and staging has no contest | Not run | Covered by `contest.test.tsx` and `contest-admin-warnings.util.spec.ts` only. |
| A7 Missed-sweep banner | Shown when no sweep for 10 minutes while the month has a contest | Not observable: no contest exists | Not run | Staging cannot be made to miss a sweep without a contest and a stopped API. |
| A8 Entries list; closed and open Contest tab states | Seen as a player | `staging.soccernity.com/leaderboard` answers "Log in to see the Leaderboard." No player session | Not run | See Needs the founder. |

## Part B: the full shortened month, local

Setup: Docker Desktop started by me, `docker compose up -d` (Postgres 16 and Redis 7, both healthy), harness per `e2e/README.md`, API on `:3100`, web `:5273`, admin `:5274`, scratch database `soccernity_qa` recreated by each run. The first spec 16 attempt failed in global setup because the API did not report healthy within 120 seconds on a cold machine (Docker Desktop had just started; the API takes about 30 seconds to boot warm). Rerun warm: no further problem. Tracked screenshots under `docs/` that the suite rewrites were restored with `git checkout -- docs/` afterwards.

Existing specs reused:

| Spec | Run | Result |
|---|---|---|
| 16 `fc8-final-week`, `QA_TEST_CLOCK_ISO=2026-11-26T10:00:00Z QA_TEST_CLOCK_ADVANCE=1` | Final-week carousel, impressions, pinned entry, rounded leaderboard points | 9 passed |
| 17 `contest-phases-test-clock`, as committed | Whole month, one scene at a time | 1 failed, 2 skipped (the failed test is serial, so 11 did not run); see finding 1 |
| 51 (copy of 17, joiner's entry seeded) | The same month | 12 passed, 2 skipped by design (the two single-phase tests) |
| 50 (new) | Steps 2, 3 and 7 and the calendar edges | 8 passed |

### Step results

| Step | Expected | Actual | Result | Note |
|---|---|---|---|---|
| 1 Setup, clock, accounts | Test clock at an exact instant; 12-ish members, restricted, minor, moderator, admin | Eight adults, one restricted-pending minor (guardian never confirms), one consented minor, the harness admin, all created through the real registration API | Pass | Email verification works locally because the harness reads the logged email (provider unconfigured on purpose). |
| 1 Admin creation | Next month's contest created in the admin | Not run in the local admin. Cycles were created through the harness's `createContestCycle`, shaped like `POST /admin/contest/cycles` | Not run | The admin form was only read on staging (A3 to A5). |
| 2 Video entry works | 201 | Five entries created, 201 each | Pass | |
| 2 Photo refused | Refused | 409 `contest_entry_not_video` | Pass | |
| 2 Old post refused | Refused | 409 `contest_entry_post_not_new` | Pass | A post made 3 hours before the week opened. |
| 2 Second entry refused | Refused | 409 `contest_already_entered` | Pass | |
| 2 Someone else's post; restricted account | Refused | 403; restricted refused (401 or 403, the test accepts either) | Pass | Exact restricted status not pinned. |
| 2 Entries list: public names only, no counts, no club | Names only | The API list (`/contest/rounds/:id/entries`) returned 200. Its items carry `entrant.publicName` and `post.likeCount`, `post.commentCount`, and `voteCount` (null before Phase 2) (`contest.types.ts` line 185) | Not verified in the page | The page's "Entries so far" list was not looked at in a browser. Finding 2. |
| 2 Short-video trap | A client claiming a short video cannot qualify a view early | Stored length 60 s, week 1 limit 10 s, client claimed 5 s: after 6 s no view row; after 14 s one view row | Pass | `ContestEngagement` rows counted. |
| 2 Own-entry view | Earns nothing | 0 engagement rows for the author | Pass | |
| 2 Like | Counts | 1 like row | Pass | |
| 2 Comment screening | Blocked word posts but earns nothing; a normal word containing a blocked string counts | "this is shit": no engagement row, 0 points. "Scunthorpe assist, class": 1 engagement row, 1 point row | Pass | Both comments were accepted (200 or 201). |
| 2 End of day 4, top 10 qualify | Top ten qualify | Phase 1 closed and the round reached `voting` with five entries (below ten, all qualify). The ten-cutoff itself was not driven | Partly run | Spec 17 covers eight entries; none exceeded ten. |
| 2 Fewer than 3 entries: forfeit and pop-up | Forfeited, pop-up on every load | Spec 17's first scene (the forfeited month) passed in spec 51 | Pass | Reused. |
| 3 Voting: one vote, toggle, self-vote | One vote; toggle off and on; self-vote allowed | Self-vote 200; second vote 409; DELETE 200; new vote 200 | Pass | |
| 3 Restricted account | Refused | Refused (401 or 403) | Pass | |
| 3 Minor account | Can vote (spec line 123) | 200 | Pass | |
| 3 Lock at 20:00 on day 7; podium by votes | Winners in vote order | Round reached `judged`; positions 1 to 3 = entries with 3, 2, 1 votes | Pass | Clock set one hour after the lock. |
| 3 Points 500 / 300 / 150 | As specified | 500, 300, 150 live `contest_weekly_win` rows (quarter-point units divided by 4); the two zero-vote entries earned none | Pass | |
| 3 Idempotency | No double award | A second API start one tick later and a 70-second wait: still three winners, still 500 for the first | Pass | The restart was after the lock, not during it. |
| 3 Between Weeks state | `between_weeks`, next opening | `{"kind":"between_weeks","afterWeek":1,"nextWeek":2,"nextOpensAt":"2026-09-08T07:00:00.000Z","result":"winners"}` | Pass | Also looked at in a browser in spec 51. |
| 3 Winner notifications | Podium only | Each of the three winners got one `contest_win`; the two zero-vote entrants none | Pass | Waited up to 400 s for the five-minute sweep. |
| 3 No-vote rule, week with two voted entries | Two places, 500 and 300 only | Two winners (the two voted entries), ledger 2,000 and 1,200 quarter-points (500 and 300) | Pass | |
| 3 No-vote rule, week with no votes | No winners, nothing awarded | 0 winners, no ledger row for that round | Pass | The absence of a notification for that week was not asserted. |
| 3 Leaderboard Contest tab and Contest page results | Shown | Contest page result checked by spec 51; the Leaderboard Contest tab was not looked at | Partly run | |
| 4 Weeks 2 and 3 | One lighter run each | Spec 51 runs both weeks' entry and voting scenes with nine entries; week 2 and 3 in spec 50 run the no-vote cases | Pass | Skipped: entry through the browser and voting through the browser in weeks 2 and 3. |
| 5 Finalists upload days 22 to 24, hidden until the reveal | Hidden until 00:00 on day 25 | Spec 51 week-4 scene passed: a finalist uploads a real video, a non-finalist cannot | Pass | |
| 5 "FINALISTS ONLY" for a non-finalist days 22 to 24 | Banner | Present in `FinalWeekPanel.tsx` ("WEEK 4 FINAL · FINALISTS ONLY"); the browser scene for a non-finalist is spec 17's | Pass | Reused. |
| 5 Closed tab from day 25 | "CONTEST ENTRIES CLOSED" if CH-H52 is merged | The text is in `FinalWeekPanel.tsx` line 58, and CH-H52 is merged (register Section 399) | Pass | The wording was read in code, not seen in the browser by me. |
| 5 Final week carousel and pinned entry | Three tiles a page, not on the Contest page | Spec 16 (9 passed) and spec 51 reveal scene (nine finalists, three pages of three) | Pass | |
| 5 Exposure rule: tolerance, per-viewer cap, followers-excluded switch | As specified | Not driven. Only the one-second impression and the carousel order are covered by spec 16 | Not run | |
| 5 Final ranking by likes and comments; minimum tally; "No winner this month"; points 2,000 / 1,200 / 600 | As specified | Spec 51 crowned scene passed (likes decide, top three crowned, pins off). I did not check the points amounts or the minimum tally | Partly run | |
| 6 BST/GMT edges | Opening 08:00 and closing 00:00 London in every month | September 2026: opens 07:00Z, ends 23:00Z on 30 Sep. October 2026 (BST to GMT on 25 Oct): opens 07:00Z, ends 00:00Z on 1 Nov. March 2027 (GMT to BST on 28 Mar): opens 08:00Z, ends 23:00Z on 31 Mar. Every weekly lock is 20:00 London | Pass | Checked on the real `buildContestSchedule`, not by running the API across the edge. |
| 6 Roll to next contest, notification sweeps | Next contest opens; sweeps say what they should | Between Weeks shows the next opening; `contest_win` arrived from the sweep. The text and timing of the other sweeps (week opens, votes closing, reveal) were not read | Partly run | |
| 7 Moderator removes a winning entry | Podium re-derives; points reverse | After a report and `content_removed` by the harness admin: the podium became position 1 = the old second, position 2 = the old third (no third, since only voted entries place); the removed winner has 0 live win rows | Pass | The re-award of 500 to the new first was not asserted. |
| 8 Clean up | Per the staging docs | Nothing was created on staging, so nothing to clean. Local scratch database and Redis DB 5 are recreated each run | Pass | |

## Findings

### 1. Spec 17 fails at its first month scene and hides eleven tests

- **What I saw:** `17-contest-phases-test-clock.spec.ts:167` (week 1 Phase 1): the joiner types a caption, clicks "Submit entry", and no `ContestEntry` appears. The page shows "Your post was published, but only a video can be entered in the Contest." (screenshot kept in `e2e/.run/artifacts`, not committed). The spec is serial, so the other 11 tests are skipped.
- **Where:** the product is right. `ContestService.submitEntry` (`contest.service.ts` line 304) has refused anything that is not a video since CH-H51. The spec predates that rule and enters a text post. It also later posts "second try" as text, which only tests the wrong refusal.
- **Suggested fix:** in the spec, upload a video (as spec 18 does) or seed the joiner's entry with `seedWeeklyEntry`, and keep a check that the text post is refused with the page's sentence. `51-ch-q2-spec17-with-seeded-joiner.spec.ts` is that change as a copy.

### 2. To verify: whether the "Entries so far" list shows counts

- **What I saw:** `GET /contest/rounds/:roundId/entries` returns `post.likeCount` and `post.commentCount` for each entry, and `voteCount` once voting opens (`ContestEntryView`, `contest.types.ts` line 185). The brief says the list on the Contest page shows public names only, no counts, no club.
- **What I did not do:** look at the page. The list may use a trimmed copy of the data or hide the numbers. If it renders them, that is a defect against the spec.
- **Suggested check:** open `/contest` during week 1 Phase 1 as a member (spec 17's `week1-phase1-contest` snapshot is the right moment) and search the list for numbers.

### 3. Harness: a cold start can exceed the API health wait

- `waitForApiHealth` (`e2e/support/api-process.ts` line 156) gives the API 120 seconds. On a machine that had just started Docker Desktop, the first run failed there. A rerun passed. Suggested fix: raise the limit to 240 seconds or print the API log tail when it times out (the log held only the Sentry line).

### Run in CH-Q3 (9 December 2026)

- Finding 1: spec 17 repaired (12 passed, 2 skipped by design); spec 51 deleted.
- Finding 2: the "Entries so far" list shows no numbers (checked in the browser); the Phase 1 response no longer carries like or comment counts.
- Finding 3: the health wait is 240 seconds and a timeout prints the redacted API log tail.
- The checks listed under "What was not run" for the cutoff, window edges, week 4 settings, restart at the lock, notification texts and re-award now run in specs 74 to 77. See `docs/contest-q3-report.md`.

## What was not run, and why

- Creating a contest on staging (not to change staging); the next-month and missed-sweep banners and the staging Entries list and Contest tab states (no contest on staging, no player session; the banner window is day 20 onward).
- The ten-entry Phase 1 cutoff and tie rule; entry on day 1 before 08:00 (entry window edge, only the old-post case was run).
- The exposure tolerance and per-viewer cap, the followers-excluded switch, the minimum tally and "No winner this month", and the 2,000 / 1,200 / 600 amounts.
- A restart in the middle of the lock (the restart was after it). The text and timing of the sweeps other than the winner notification.
- Weeks 2 and 3 entry and voting through the browser; the Leaderboard Contest tab; the Entries list in a browser.
- The BST/GMT edge was checked on the schedule function, not by running the live lifecycle across 25 October or 28 March.

## Files added

- `e2e/tests/50-ch-q2-contest-month-gaps.spec.ts`: eight tests, month 2026-09 (steps 2, 3 and 7 and the calendar edges). It restarts the API on the instants it needs and leaves it on the real clock afterwards.
- `e2e/tests/51-ch-q2-spec17-with-seeded-joiner.spec.ts`: spec 17 with one change (the joiner's entry is seeded after the page refuses the text post). Delete it when spec 17 itself is repaired.
- This report, one register row, one status log bullet.
