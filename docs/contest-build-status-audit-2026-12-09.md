# Contest build-status audit against `docs/contest-spec.md` (CH-Q1, read-only)

Date: 2026-12-09. Branch `qa-contest-build-status-audit`, base `origin/main` at `c5dd1c51`. Reviewer role: QA, read-only. No code, test, schema or Figma file was changed.

Path shorthand used in the tables: `BE/` = `services/api/src/modules/`, `WEB/` = `apps/web/src/`, `ADM/` = `apps/admin/src/`, `contest/` = `BE/contest/`.

## 1. Summary and verdict

**Verdict: Built except: the items in "Gaps" below. Nothing found in code that blocks a live month by itself, but the clock-driven jobs have never been observed running in this audit (see section 4), so a staging month on a shortened calendar is still needed before launch.**

The contest backend, admin console, web pages, notifications, exposure engine and removal handling all exist and follow the spec and Decision Log #399 to #406 (plus #419, #488, #493, #662 where they touch the contest). The old judged model (`ContestJudgeWeekPage`, `ContestCrownWinnersPage`, `ContestOpenFinalPage`, the `/results`, `/final/open`, `/crown` endpoints) is gone from the repo. No "Level 1" wording remains in code.

Counts (matrix rows in section 3): 170 rows: BUILT 149; BUILT, DIFFERS 4; PARTIAL 5; NOT BUILT 2; SUPERSEDED 6; NOT VERIFIABLE FROM CODE 4.

How this was checked. I read the spec in full, then the code named in the brief. Every status below cites a file or symbol. **No test was run:** `node_modules` is not installed in this container and the brief rules out starting a database, so every "Test" cell names a spec file that exists, not a result. The `contest.e2e-spec.ts` family needs Postgres and Redis and was not run either. The orientation reports (`docs/backend-w7-contest-report.md` and the W3c report) are stale: they say views, the exposure engine and B-094 are "not built", and all three are built now.

### Gaps (non-BUILT rows that matter for a live month), most important first

1. **Comment content screening is a seam that always returns true** (`contest/contest-engagement.util.ts` `commentCountsForContest`). Spec 9a, 9b and 14 item 9 say a comment counts only if it passes screening, for contest tallies and for baseline points. No comment screening exists anywhere to call. NOT BUILT (rows 9a.6, 9b.8).
2. **View qualification trusts a client-claimed video length** (`BE/view-qualification/view-thresholds.util.ts` `contestRequiredSeconds`, `baselineRequiredSeconds`, floor `MIN_REQUIRED_SECONDS = 1`; video detection is a file-extension guess). The watch clock is the server's, but a client can claim a tiny length and qualify a "view" in about one second. Phase 1 ranks on views, so this is a manipulation route. PARTIAL (rows 9c.3, 13.3).
3. **No Phase 1 "Entries" page in the web app.** `GET /contest/rounds/:id/entries` serves the open-round list, but `WEB/pages/ContestVotingPage.tsx` only calls it in the voting state and `ContestPage.tsx` shows no list in the entries state. Spec section 12 lists the Entries frame (2072:5584 / 5802:8655). PARTIAL (row 12.2).
4. **Weekly podium rules the spec does not cover.** `deriveWeeklyPodium` crowns the top 3 of the 10 qualified entries even when they have zero or very few votes, and breaks ties by Phase 1 rank. A 3-entry week where nobody votes still pays 500/300/150. Needs a founder decision (row 8.8, item OPEN-1 in section 6).
5. **Entry-side validation and tab states.** The server accepts any of the caller's own posts as a weekly entry (no video check, no "new post" check; only the composer limits it to video), and after the day-24 deadline the Contest tab disappears instead of showing a closed state (rows 6.9, 12.11).

Smaller: the author's own view of their own entry is never sent (`WEB/pages/community/PostCard.tsx:330`), so a self-view never counts although spec 9a says self-engagement counts in contest tallies; the baseline daily caps are an environment setting (`POINTS_DAILY_CAP_GIVEN/RECEIVED`), not an admin setting; the past-months endpoint `GET /contest/cycles/:id` has no web consumer.

## 2. How to read the matrix

Status is exactly one of `BUILT`, `BUILT, DIFFERS`, `PARTIAL`, `NOT BUILT`, `SUPERSEDED`, `NOT VERIFIABLE FROM CODE`. "Test" names the spec file that covers the row (`—` = no test found). Notes for non-BUILT rows say what a fix would involve.

## 3. Matrix

### Section 4 and 4a: admin creation and locking

| ID | Requirement | Status | Evidence | Test | Note |
|---|---|---|---|---|---|
| 4.1 | Required title, max 80, not auto-generated | BUILT | `contest/dto/create-cycle.dto.ts` `title` (`MinLength(1)`, `CONTEST_TITLE_MAX_LENGTH = 80`); `ADM/pages/contest/ContestFormPage.tsx` title field | `contest-admin.service.spec.ts`, `ADM/pages/contest/contest.test.tsx` | |
| 4.2 | Description; "task for this week" populated from admin | BUILT | `create-cycle.dto.ts` `description` (5000), `ContestWeekInputDto.task`; `WEB/pages/ContestPage.tsx` renders `cycle.description` and the week task | `WEB/pages/contest/ContestFlow.test.tsx` | |
| 4.3 | Mechanism is free text per week, no option list | BUILT | `ContestWeekInputDto.task` (1 to 2000 chars) | `contest-admin.service.spec.ts` | |
| 4.4 | Minimum tally required, no default, admin-only | BUILT | `CreateCycleDto.minimumTally` `@Min(1)` required; schema `ContestCycle.minimumTally`; public read model ranks with `minimumTally: 0` and the field exists only on admin types (`contest/contest.types.ts`) | `contest-admin.service.spec.ts`, `contest-ranking.util.spec.ts` | |
| 4.5 | Placement points 1st/2nd/3rd, weekly and monthly, spec defaults | BUILT | `PlacementPointsDto`; schema defaults 500/300/150 and 2000/1200/600 | `contest-admin.service.spec.ts` | |
| 4.6 | Per-week watch limit, required, 3 to 120 s | BUILT | `ContestWeekInputDto.viewWatchLimitSeconds` `@Min(3) @Max(120)`; `ContestRound.viewWatchLimitSeconds` | `contest-admin.service.spec.ts` | |
| 4.7 | Followers-excluded switch for week 4 only | BUILT | `followersExcludedWeek4` on the cycle, no per-week field; form has one switch | `contest.e2e-spec.ts` (not run) | |
| 4.8 | Final task text, optional at creation | BUILT | `CreateCycleDto.finalTask`; stored on the week-4 `ContestRound.task` | `contest-admin.service.spec.ts` | |
| 4.9 | Tolerance 1 to 50 and per-viewer cap 1 to 50, week 4 only, defaults 10 / 3 | BUILT | `EXPOSURE_RANGE_MIN/MAX`; schema defaults `exposureTolerancePercent 10`, `exposureViewerDailyCap 3` | `contest-admin.service.spec.ts` | |
| 4.10 | Dates are derived and never editable | BUILT | `CreateCycleDto` takes `month` only; `UpdateCycleDto` has no month; global whitelist validation per the DTO header comment | `contest-admin.controller.http.spec.ts` | Reliance on `forbidNonWhitelisted` is stated in comments; I did not open `main.ts`. |
| 4.11 | Cannot create a contest once week 1 has opened | BUILT | `contest-admin.service.ts` `createCycle` 409 when `now >= weeks[0].opensAt`; one contest per month (`monthKey @unique`) | `contest.e2e-spec.ts` (not run), `contest-admin.service.spec.ts` | Extra to the spec. |
| 4a.1 | After week 1 starts: minimum tally and placement points locked | BUILT | `contest-editability.util.ts` `minimumTally`, `placementPoints` = `beforeLaunch` | `contest-editability.util.spec.ts` | |
| 4a.2 | Watch limit locked once that week has started | BUILT | `watchLimitByWeek[w] = notStarted` | `contest-editability.util.spec.ts` | |
| 4a.3 | Switch, tolerance, cap lock when week 4 starts (day 22), not week 1 (#402) | BUILT | `followersExcludedWeek4`, `exposureTolerancePercent`, `exposureViewerDailyCap` = `!week4Started` | `contest-editability.util.spec.ts` | |
| 4a.4 | Description and future-week task text stay editable | BUILT | `description: !over`, `taskByWeek` | `contest-editability.util.spec.ts` | |
| 4a.5 | Title | BUILT, DIFFERS | Locked at launch (`title: beforeLaunch`). The spec's "still editable" list omits it, so this is a reading, not a conflict | `contest-editability.util.spec.ts` | Not a gap. |
| 4a.6 | Locks enforced server-side | BUILT | `contest-admin.service.ts` `updateCycle` refuses locked fields (409); form disables from the `editable` map | `contest.e2e-spec.ts` (not run), `contest-admin.service.spec.ts` | |

### Section 5: calendar

| ID | Requirement | Status | Evidence | Test | Note |
|---|---|---|---|---|---|
| 5.1 | Weeks open 08:00 on days 1, 8, 15, 22 | BUILT | `BE/contest-notifications/contest-calendar.util.ts` `buildContestMonthCalendar.weekOpensAt`; used by `contest/contest-schedule.util.ts` | `contest-schedule.util.spec.ts`, `contest-calendar.util.spec.ts` | |
| 5.2 | Phase 1 ends end of day 4 / 11 / 18; Phase 2 days 5 to 7 | BUILT | `phase1EndsAt` = 00:00 day 5/12/19; `isWithinEntryWindow`, `isWithinVotingWindow` (end instants exclusive) | `contest-schedule.util.spec.ts` | |
| 5.3 | Votes lock 20:00 on days 7, 14, 21 | BUILT | `votesLockAt`; vote path refuses at or after it | `contest-schedule.util.spec.ts`, `contest-voting.service.spec.ts` | Job timing: see section 4. |
| 5.4 | Upload window days 22 to 24, deadline 23:59:59 on day 24 | BUILT | `isWithinFinalUploadWindow` (08:00 day 22 to 00:00 day 25 exclusive) | `contest-schedule.util.spec.ts` | |
| 5.5 | Reveal 00:00 on day 25 | BUILT | `final.revealAt`; visibility is the clock (`Post.visibleFrom`, `BE/feed/feed.service.ts:180-192`) | `contest-schedule.util.spec.ts`, `contest.e2e-spec.ts` (not run) | |
| 5.6 | Engagement window day 25 to month end; February is 4 days | BUILT | `isWithinFinalEngagementWindow`; `monthEndAt` is 00:00 on the 1st | `contest-schedule.util.spec.ts` ("28-day February (2027)") | |
| 5.7 | All boundaries in Europe/London including BST/GMT | BUILT | `londonWallTimeToUtc` uses `Intl` with a two-pass offset correction, no 24-hour arithmetic | `contest-schedule.util.spec.ts` (October 2026, "day 25 is a 25-hour day"), `contest-calendar.util.spec.ts` | Real-clock behaviour: NOT VERIFIABLE (section 7). |
| 5.8 | Between Weeks state from lock to next opening, with result and next-open time | BUILT | `deriveCalendarState` `between_weeks`; `WEB/pages/ContestPage.tsx` `between_weeks` case; `ContestBoard.tsx` banner | `ContestFlow.test.tsx` | |
| 5.9 | 00:00 to 08:00 on day 1 shows Between Weeks "Week 1 opens at 08:00" (#404 item 13) | BUILT | state `upcoming`; `ContestPage.tsx` shows "Week 1 opens at 08:00". Resolves the spec's own OPEN. It is its own section, not the Between Weeks block, so Figma frame parity (6716:27347) is unchecked | `ContestFlow.test.tsx` | |

### Section 6: entry

| ID | Requirement | Status | Evidence | Test | Note |
|---|---|---|---|---|---|
| 6.1 | Entry via Create Post > Contest tab | BUILT | `WEB/pages/community/PostComposer.tsx` (tab row, `submitContestEntry`); `POST /contest/entries` (`contest.controller.ts`) | `PostComposer.finalPanel.test.tsx`, `ContestFlow.test.tsx` | |
| 6.2 | One entry per user per week | BUILT | `ContestEntry @@unique([roundId, userId])`; P2002 mapped to 409 `contest_already_entered` | `contest.e2e-spec.ts` (not run) | |
| 6.3 | Auto-pin with a "Contest" label | SUPERSEDED | #400 E10 / #404 items 9, 15 / #406 item 5: pin is on the profile until 00:00 on the 1st, label is "Contest post". `contest.service.ts` `submitEntry` sets `pinnedUntil`; `getPinnedEntry`; `WEB/pages/community/PinnedEntry.tsx`; label `BE/feed/feed.service.ts:131,165`, `PostCard.tsx:358` | `PinnedEntry.test.tsx`, `PostCard.test.tsx` | Code follows the later decisions. |
| 6.4 | Minors can enter | BUILT | Route guards `GuardianConsentGuard` + `EmailVerifiedGuard` + `ProfileCompleteGuard`; a minor with confirmed consent passes | `contest.controller.http.spec.ts` | |
| 6.5 | Restricted accounts blocked | BUILT | Same guards (uniform write block, #370); `CONTEST_ELIGIBLE_USER` also drops them from ranking | `contest.controller.http.spec.ts` | |
| 6.6 | Entries only in Phase 1 | BUILT | `submitEntry` uses `isWithinEntryWindow`; round row `FOR SHARE` lock vs. the end-of-Phase-1 claim | `contest.e2e-spec.ts` (not run) | |
| 6.7 | Past winners can re-enter; no sit-out | BUILT | No rule blocks it; uniqueness is per round and user only | — | By absence of a rule. |
| 6.8 | One fixed challenge per week | BUILT | `ContestRound.task` per week | `contest-admin.service.spec.ts` | |
| 6.9 | Weekly entry is a video-skill entry | PARTIAL | Composer limits the tab to video (`PostComposer.tsx` `only: "video"`); `submitEntry` accepts any of the caller's own posts, old or new, with any media. Backend report item 6 and 8 said the same | — | Fix: in `submitEntry`, check the post has one approved video and was created inside the window. **Fixed in CH-H51 (2026-12-09): entry validation: video, made while the week is open, one entry per round.** |

### Section 7: Phase 1

| ID | Requirement | Status | Evidence | Test | Note |
|---|---|---|---|---|---|
| 7.1 | Rank by views + likes + comments | BUILT | `contest-ranking.util.ts` `rankPhase1` (kinds like, comment, view) | `contest-ranking.util.spec.ts` | |
| 7.2 | Top 10 qualify; fewer than 10 all qualify | BUILT | `PHASE_ONE_QUALIFIER_COUNT = 10`, `qualified: i < 10` | `contest-ranking.util.spec.ts` | |
| 7.3 | Fewer than 3 entries forfeits the week, no points, reason recorded | BUILT | `contest-lifecycle.service.ts` `closePhase1` + `weekHasTooFewEntries`; `forfeitReason` | `contest-removal.rules.spec.ts`, `contest.e2e-spec.ts` (not run) | |
| 7.4 | Forfeit reason shown to users | BUILT | `FORFEIT_REASON_TOO_FEW_ENTRIES`; `forfeitedWeeks` in `contest-read-model.service.ts:137` | `ForfeitPopups.test.tsx` | |
| 7.5 | Pop-up on Contest details and Voting pages only, every load, oldest first, nothing remembered (#403 item 9, #404 item 4) | BUILT | `WEB/pages/contest/ForfeitPopups.tsx` used by `ContestPage.tsx` and `ContestVotingPage.tsx`, not by `ContestBoard.tsx`; no storage | `ForfeitPopups.test.tsx` | |
| 7.6 | Leaderboard shows "Forfeited" in place of the three names | BUILT | `WEB/pages/leaderboard/ContestBoard.tsx` `WeeklyTable` | `ContestFlow.test.tsx` | |
| 7.7 | 10th-place tie: one user, earliest-reached total, then earlier submission | BUILT | `rankPhase1` sort: total, `reachedAt`, `submittedAt`, id | `contest-ranking.util.spec.ts` | |
| 7.8 | Engagement counted from the entry's submission to the end of day 4 | BUILT | `contest-engagement.util.ts` `countingWindowFor` (from `submittedAt` to `phase1EndsAt`) | `contest-engagement.util.spec.ts` | |
| 7.9 | Ineligible or removed entries leave the ranking and the "fewer than 3" count | BUILT | `contest-derivation.ts` `rankableEntryWhere` (eligible author, approved media, `POST_NOT_REMOVED`) | `contest-removal.rules.spec.ts` | Beyond the spec (B-300, #419). |

### Section 8: Phase 2

| ID | Requirement | Status | Evidence | Test | Note |
|---|---|---|---|---|---|
| 8.1 | Votes alone decide the top 3 | BUILT | `contest-derivation.ts` `deriveWeeklyPodium` + `rankVotes` | `contest-ranking.util.spec.ts` | See 8.8. |
| 8.2 | One vote per user per round | BUILT | `ContestVote @@unique([roundId, voterId])` | `contest-voting.service.spec.ts` | |
| 8.3 | Entrants may vote for themselves | BUILT | No self-vote check in `castVote` | `contest-voting.service.spec.ts` | |
| 8.4 | One toggle (vote / un-vote); changing = un-vote then vote (#401) | BUILT | `PUT` and `DELETE /contest/entries/:id/vote`; 409 `contest_already_voted` on switching; `WEB/pages/contest/VoteToggle.tsx` | `contest-voting.service.spec.ts`, `ContestFlow.test.tsx` | |
| 8.5 | A retracted vote reduces the tally | BUILT | Retract deletes the row; `ContestVoteEvent` keeps history | `contest-voting.service.spec.ts` | |
| 8.6 | Restricted accounts cannot vote | BUILT | `GuardianConsentGuard` + `EmailVerifiedGuard` on the vote route; tally filters `voter: CONTEST_ELIGIBLE_USER` | `contest-voting.service.spec.ts` | |
| 8.7 | Minors can vote | BUILT | Consent-confirmed minors pass the guards and the eligibility filter | `contest-voting.service.spec.ts` | |
| 8.8 | Tie-break earliest vote reached | BUILT, DIFFERS | `rankVotes`: count, time of the Nth vote, then Phase 1 rank, then submission. The extra fallback covers zero-vote and same-millisecond ties the spec cannot answer. Zero-vote entries can still take places 1 to 3 | `contest-ranking.util.spec.ts` | Needs a founder decision (OPEN-1). **Fixed in CH-H51 (2026-12-09): no-vote podium rule (zero-vote entries never place); tie-break itself unchanged.** |
| 8.9 | At 20:00 the tally freezes and the result is calculated | BUILT | `deriveWeeklyPodium` counts votes with `createdAt < votesLockAt`; `lockWeek` | `contest-voting.service.spec.ts`, `contest.e2e-spec.ts` (not run) | Job trigger: NOT VERIFIABLE (row 8.10). |
| 8.10 | The lock actually runs at 20:00 | NOT VERIFIABLE FROM CODE | `ContestLifecycleService.handleCron`, every minute | `contest.e2e-spec.ts` "a sweep that never ran until a month later" (not run) | Run a staging month on a shortened calendar. |
| 8.11 | Voting page adopts the Already Voted design; Already Voted screens archived (#403 item 7) | SUPERSEDED | `WEB/pages/ContestVotingPage.tsx` is the one page; no Already Voted route in `WEB/app/router.tsx` | `ContestFlow.test.tsx` | |
| 8.12 | Vote count updates live by one, no banner (#404 item 5) | BUILT | `ContestVotingPage.tsx` `toggle` uses the server's `voteCount` | `ContestFlow.test.tsx` | |
| 8.13 | Vote lock moved to 20:00 (#400 E6) over 23:59:59 (#393) | SUPERSEDED | Code uses 20:00 only | `contest-schedule.util.spec.ts` | |

### Section 9a to 9e: counting, baseline points, view qualification, placement points

| ID | Requirement | Status | Evidence | Test | Note |
|---|---|---|---|---|---|
| 9a.1 | Only views, likes, comments earn; follows and posts earn nothing | BUILT | `EngagementKind`; `BE/points/points.constants.ts` has no follow or post source; grep finds no `engagement_follow` / `engagement_post` outside specs | `points-engine.e2e-spec.ts` (not run) | B-094 done. |
| 9a.2 | One per account per item per kind | BUILT | `tallyEngagement` keeps the earliest per (user, kind); `ContestEngagement @@unique([entryId, userId, kind])` | `contest-ranking.util.spec.ts` | |
| 9a.3 | No flat cap; up to 3 in Phase 1, 2 in the final | BUILT | `rankPhase1` three kinds, `rankFinal` two | `contest-ranking.util.spec.ts` | |
| 9a.4 | Self-engagement counts in contest tallies | BUILT, DIFFERS | Server counts it (`recordEntryEngagement`, `ViewQualificationService` `contestApplies` has no self check). Web never sends heartbeats for the viewer's own post (`WEB/pages/community/PostCard.tsx:330` `!isOwnPost`), so a self-view is never recorded; self-likes and comments work | `view-qualification.service.spec.ts` | Fix: send heartbeats for own contest entries. One count at most. **Fixed in CH-H51 (2026-12-09): the poster's own views on their own contest entry now send heartbeats.** |
| 9a.5 | Restricted and unverified accounts never count | BUILT | `contest-eligibility.ts` `CONTEST_ELIGIBLE_USER`, applied when a tally is taken | `contest/contest-engagement.util.spec.ts` | Evaluated at tally time, as the spec implies. |
| 9a.6 | A comment counts only if it passes content screening | NOT BUILT | `commentCountsForContest` always returns true (`contest-engagement.util.ts`); searched `screen`, `commentScreen`, `sensitive-content` (Grassroots only) | — | Fix: implement a comment screen and call it in that one function; `feed.service.ts:1116,1414` already use it. **Fixed in CH-H51 (2026-12-09): comment screening v1.** |
| 9b.1 | Giver 1 point, creator 0.25 per unique account per post | BUILT | `GIVER_QUARTERS_PER_ENGAGEMENT = 4`, `RECEIVER_QUARTERS_PER_ENGAGEMENT = 1`; `engagement-points.util.ts` `receivedRefId` | `engagement-points.util.spec.ts` | |
| 9b.2 | 0.25 never touches contest tallies | BUILT | Contest tallies read `ContestEngagement`, not the ledger | `engagement-points.util.spec.ts` | |
| 9b.3 | Self-engagement exempt from baseline points | BUILT | Outcome `'self'` | `engagement-points.util.spec.ts` | |
| 9b.4 | Revocation on removal; also frees the day's cap; restored earns once | BUILT | Cap sums `revokedAt: null` rows; restore clears the mark | `engagement-points.removal.spec.ts`, `engagement-points.util.spec.ts` | |
| 9b.5 | Quarter-unit storage, rounded display, rank on exact value | BUILT | `quarter-points.util.ts`; rollup sums `quarterPoints`; `WEB/lib/points.ts` `roundPoints` (half up) | `quarter-points.util.spec.ts`, `leaderboard-rollup.service.spec.ts` | |
| 9b.6 | Daily caps 40 given / 20 received, London day, admin-configurable | BUILT, DIFFERS | Caps read from `POINTS_DAILY_CAP_GIVEN` / `_RECEIVED` per use (`BE/points/points-config.service.ts`), London day via `londonDayBounds`. No admin screen; a change is an environment change | `points-config.service.spec.ts`, `engagement-points.util.spec.ts` | Fix only if the founder wants an admin screen. Fixed in CH-H53 (Decision Log #862, 2026-12-09). |
| 9b.7 | Verified email required, restricted never earn, same for minors | BUILT | Outcome `'ineligible'` via `CONTEST_ELIGIBLE_USER` | `engagement-points.util.spec.ts` | |
| 9b.8 | A comment earns baseline points only if it passes screening | NOT BUILT | Same seam as 9a.6 (`feed.service.ts:1116-1125`) | — | Same fix as 9a.6. **Fixed in CH-H51 (2026-12-09): comment screening v1, also for baseline points.** |
| 9c.1 | Baseline: photo 3 s, text 3 s, video min(length, 60) | BUILT | `view-thresholds.util.ts` `baselineRequiredSeconds` | `view-thresholds.util.spec.ts` | |
| 9c.2 | Active playback and foreground; muted autoplay counts; skip-ahead earns nothing; a loop counts once | BUILT | `view-session.util.ts` (rewind or loop and skip-ahead credit nothing); `WEB/lib/useViewHeartbeat.ts` reports active only when playing and in view | `view-session.util.spec.ts` | |
| 9c.3 | Server-validated viewing | PARTIAL | Watch time is the server's clock; the video length is client-claimed (`dto.durationSeconds`); media kind is a URL-extension guess (`classifyPostMedia`) | `view-qualification.service.spec.ts` | Fix: read duration and type from the stored media record. Gap 2. **Fixed in CH-H51 (2026-12-09): the stored video length and kind set the threshold.** |
| 9c.4 | Contest video: min(length, L); photo 5 s | BUILT | `contestRequiredSeconds`, `CONTEST_IMAGE_SECONDS = 5` | `view-thresholds.util.spec.ts` | |
| 9c.5 | Views not counted in the final | BUILT | `recordQualifiedView` returns on week 4; `rankFinal` kinds like and comment | `contest-engagement.util.spec.ts` | |
| 9c.6 | Creator's 0.25 for a view uses the same qualification | BUILT | Baseline award fires from the same session | `view-qualification.service.spec.ts` | |
| 9d.1 | Weekly placement 500/300/150, admin-set per contest | BUILT | Cycle columns; `lockWeek` awards `quarterPoints` for each podium place | `contest.e2e-spec.ts` (not run) | |
| 9d.2 | Monthly final 2,000/1,200/600 on crowning | BUILT | `complete()` awards `contest_monthly_crown` | `contest.e2e-spec.ts` (not run) | |
| 9d.3 | Other competitions default to 500/300/150 | BUILT | `COMPETITION_PLACEMENT_POINTS`, used by `BE/competition/competition-results.service.ts` | — | Admin override at creation not traced (outside contest). |
| 9d.4 | Weekly points at confirmation; monthly on crowning; forfeits and "No winner" award nothing | BUILT | `lockWeek` runs only on `voting` rounds; `complete()` awards only the podium | `contest.e2e-spec.ts` (not run) | |
| 9d.5 | Points go to the represented club and the period awarded | BUILT | `BE/points/points.util.ts` `awardPoints` snapshots `representedClubId`; `occurredAt` = the lock or crown instant | `points.util.spec.ts` | |
| 9d.6 | Idempotent awards | BUILT | `PointsLedgerEntry @@unique([source, refId, userId])`, `createMany(skipDuplicates)` | `points.util.spec.ts` | |
| 9e.1 | "Minimum tally" and "placement points" are separate | BUILT | Separate columns and form fields | `contest-admin.service.spec.ts` | |

### Section 10 and 10b: week-4 final and exposure

| ID | Requirement | Status | Evidence | Test | Note |
|---|---|---|---|---|---|
| 10.1 | Finalists = distinct weekly winners; none means no final | BUILT | `contest-lifecycle.service.ts` `selectFinalists`; `deriveCalendarState` `no_final` | `contest.e2e-spec.ts` (not run) | |
| 10.2 | Only finalists upload, only in the window | BUILT | `contest.service.ts` `submitFinalEntry` (403 `contest_not_finalist`, 409 `contest_final_upload_closed`) | `contest.e2e-spec.ts` (not run) | |
| 10.3 | Final entry is a NEW video, flagged by the server, no hashtag parsing | BUILT | Week-4 `ContestRound`; `createPost(... singleVideoOnly: true)` | `contest.e2e-spec.ts` (not run) | Backend report item 11 (hashtags of a hidden entry feeding trending counts) could not be re-checked. |
| 10.4 | Finalist videos hidden from everyone but the owner until the reveal | BUILT | `Post.visibleFrom = revealAt`; `visibleToViewer`; round entry list uses it | `contest-exposure.service.spec.ts`, `contest.e2e-spec.ts` (not run) | |
| 10.5 | Only post-reveal engagement counts; before the reveal it is refused and not recorded | BUILT | `assertFinalEntryUnlocked` at `feed.service.ts:973` (like) and `:1106` (comment); `countingWindowFor` | `contest-engagement.util.spec.ts` | |
| 10.6 | Leaderboard ranks only final entries, live from the reveal | BUILT | `contest-read-model.service.ts` `finalRanking`; `ContestBoard.tsx` `FinalRankingTable` | `ContestFlow.test.tsx` | Live ranking is computed on read. |
| 10.7 | Ranking = likes + comments; views not counted | BUILT | `rankFinal` | `contest-ranking.util.spec.ts` | |
| 10.8 | Finalist who does not upload scores 0 and cannot place; portal closes at deadline | BUILT | No entry means no ranked row; minimum tally at least 1; upload window ends at the reveal | `contest.e2e-spec.ts` (not run) | |
| 10.9 | Minimum tally; "No winner this month" | BUILT | `pickMonthlyPodium`; `noWinner` flag; tally never in a user response | `contest-ranking.util.spec.ts`, `contest.e2e-spec.ts` (not run) | |
| 10.10 | Tie-break: total, comments, earliest upload | BUILT | `rankFinal` | `contest-ranking.util.spec.ts` | |
| 10.11 | Followers-excluded switch (week 4) with follow status frozen at engagement | BUILT | `ContestEngagement.followedAtEngagement` written once; `excludeFollowers` | `contest-ranking.util.spec.ts`, `contest.e2e-spec.ts` (not run) | |
| 10.12 | Self-engagement counts in both modes | BUILT | `recordEntryEngagement`: `followed = false` for the author | `contest-engagement.util.spec.ts` | |
| 10.13 | Non-finalist tab: visible with the closed frame (#403 item 1 over #400 E8 "hidden") | SUPERSEDED | `PostComposer.tsx` shows the tab to everyone in `final_upload`; `WEB/pages/community/FinalWeekPanel.tsx` non-finalist branch ("FINALISTS ONLY") | `PostComposer.finalPanel.test.tsx` | |
| 10.14 | Final entries not on the Contest page; pinned on the finalist's profile, locked before the reveal | BUILT | `PinnedEntry.tsx` (locked while `final_upload`); `getPinnedEntry` | `PinnedEntry.test.tsx` | |
| 10.15 | Final task text at the bottom of the leaderboard, uploading and live states only (#403 item 10) | BUILT | `contest-read-model.service.ts:195-200`; `ContestBoard.tsx` `finalTask` | `ContestFlow.test.tsx` | |
| 10.16 | Pin removed and entry becomes an ordinary post at 00:00 London on the 1st (#405 item 1, #406 item 5) | BUILT | `complete()` sets `pinRemovedAt`, clears `visibleFrom` / `communityFeedFrom`; display also gated by clock (`pinnedUntil`) | `contest.e2e-spec.ts` (not run) | Stamp is the tick time if late; visibility is by clock. |
| 10.17 | Finalist names open the profile; carousel tiles open the entry (#404 item 15) | BUILT | `ContestBoard.tsx` `Link to /users/:id`; `FinalWeekCarousel.tsx:61` `to=/posts/:id` | `FinalWeekCarousel.test.tsx` | |
| 10b.1 | Audience: all logged-in non-restricted accounts, minors included | BUILT | `contest-exposure.service.ts` `getCarousel` (`isRestricted` returns `live: false`) | `contest-exposure.service.spec.ts` | |
| 10b.2 | Community-feed "Final week" carousel, final week only (#403 item 11) | BUILT | `WEB/pages/CommunityPage.tsx:251` `FinalWeekCarousel`; API `live: false` outside reveal to month end | `FinalWeekCarousel.test.tsx` | |
| 10b.3 | Never ordered by engagement, rank, followers or recency; per-viewer per-day shuffle | BUILT | `contest-exposure.util.ts` `orderByBalancedRotation`, `seededShuffle` seeded `viewer:cycle:day` | `contest-exposure.util.spec.ts` | |
| 10b.4 | Balanced rotation: fewest impressions first within a tolerance of the mean | BUILT | `toleranceWidth`, band logic | `contest-exposure.util.spec.ts` | |
| 10b.5 | Per-viewer, per-video daily cap | BUILT | `recordImpression` counts per (viewer, entry, `dayKey`) against `viewerDailyCap`; carousel hides tiles at the cap | `contest-exposure.service.spec.ts` | |
| 10b.6 | Tolerance 10% and cap 3 as admin settings, week 4 only | BUILT | Cycle columns; admin form | `contest-admin.service.spec.ts` | |
| 10b.7 | Impression = at least 50% in view for one continuous second; re-entry counts again | BUILT | `WEB/lib/useQualifiedImpression.ts`; DTO `@Min(0.5)`, `@Min(1000)` | `FinalWeekCarousel.test.tsx` | The server can only check the client's claim, not the pixels. |
| 10b.8 | Followers get no extra push; unchanged by the followers switch | BUILT | Ordering inputs are impression counts and a seed only | `contest-exposure.util.spec.ts` | |
| 10b.9 | Transparency copy on the Contest page | SUPERSEDED | #400 E10 displaced the Contest-page copy | — | |
| 10b.10 | Admin view of the impression distribution, flags outliers | BUILT | `GET /admin/contest/cycles/:id/exposure`; `ADM/pages/contest/ContestImpressionsPage.tsx` | `contest-exposure.service.spec.ts`, `ADM/pages/contest/contest.test.tsx` | |
| 10b.11 | Fewer than 9 finalists: same rule | BUILT | Mean over live finalist videos | `contest-exposure.util.spec.ts` | |
| 10b.12 | Impression counts never shown to users | BUILT | Carousel response carries no counts | `contest-exposure.service.spec.ts` | |

### Section 11: weekly leaderboard fill

| ID | Requirement | Status | Evidence | Test | Note |
|---|---|---|---|---|---|
| 11.1 | Tab vacant only in week 1 Phase 1 | BUILT | `ContestBoard.tsx` fallback branch ("The first weekly round is running now") | `ContestFlow.test.tsx` | |
| 11.2 | 3 / 6 / 9 winners fill | BUILT | `WeeklyTable` over `weeklyWinners` | `ContestFlow.test.tsx` | |
| 11.3 | Between Weeks shows result and next opening | BUILT | `bannerFor` `between_weeks` | `ContestFlow.test.tsx` | |
| 11.4 | Week 4: finalists list, live ranking, crowned medals, "No winner this month" | BUILT | `ContestBoard.tsx` branches; medals via `Medal` classes. "No winner" shows as a banner over the weekly table, not a dedicated frame | `ContestFlow.test.tsx` | Frame parity (6659:26636) not checked. |

### Section 12: screens and states (detail in section 5 of this report)

| ID | Requirement | Status | Evidence | Test | Note |
|---|---|---|---|---|---|
| 12.1 | Contest Details | BUILT | `WEB/pages/ContestPage.tsx`, route `contest` (`WEB/app/router.tsx`) | `ContestFlow.test.tsx` | |
| 12.2 | Entries (Phase 1 list) | PARTIAL | API `listRoundEntries` open-round branch exists; no web page calls it in the entries state | — | Fix: an entries list page or section fed by that endpoint. Gap 3. **Fixed in CH-H51 (2026-12-09): Phase 1 "Entries so far" list on the Contest page.** |
| 12.3 | Voting | BUILT | `ContestVotingPage.tsx`, route `contest/voting` | `ContestFlow.test.tsx` | "Your fans right now" cards deliberately not built (no data). |
| 12.4 | Already Voted | SUPERSEDED | #403 item 7, archived | — | |
| 12.5 | Between Weeks | BUILT | `ContestPage.tsx` `between_weeks` | `ContestFlow.test.tsx` | |
| 12.6 | Weekly "Forfeited" slot | BUILT | `ContestBoard.tsx` | `ContestFlow.test.tsx` | |
| 12.7 | "No winner this month" | BUILT | `ContestBoard.tsx` banner and text; `ContestPage.tsx` completed copy | `ContestFlow.test.tsx` | |
| 12.8 | Week-4 "uploading" state | BUILT | `ContestBoard.tsx` `final_upload` finalists list | `ContestFlow.test.tsx` | |
| 12.9 | Finalist upload tab and non-finalist closed state | BUILT | `FinalWeekPanel.tsx` | `PostComposer.finalPanel.test.tsx` | |
| 12.10 | Final week module | BUILT | `FinalWeekCarousel.tsx` | `FinalWeekCarousel.test.tsx` | |
| 12.11 | Closed state after the deadline | PARTIAL | `PostComposer.tsx`: tab row shows only when `isAcceptingEntries`; from 00:00 on day 25 the tab disappears, there is no closed frame | `PostComposer.finalPanel.test.tsx` | Fix: show a closed state on the tab, or record the founder's choice that "No Active Contest" means no tab (#148). Gap 5. **Fixed in CH-H51 (2026-12-09): closed Contest tab after the deadline.** |
| 12.12 | Retract-vote interaction | BUILT | `VoteToggle.tsx` | `ContestFlow.test.tsx` | |
| 12.13 | Contest-vs-leaderboard handoffs | BUILT | `ContestPage.tsx` links `/leaderboard?tab=contest`; `ContestBoard.tsx` links `/contest` | `ContestFlow.test.tsx` | |
| 12.14 | Admin Contest tab redesign | BUILT | `ADM/pages/contest/ContestFormPage.tsx`, `ContestConsolePage.tsx`, `ContestCycleDetailPage.tsx`, `ContestHistoryPage.tsx` | `ADM/pages/contest/contest.test.tsx` | |
| 12.15 | Admin impression-distribution view | BUILT | `ContestImpressionsPage.tsx`, route `contest/impressions` | `ADM/pages/contest/contest.test.tsx` | |
| 12.16 | Rename "Level 1" frames | NOT VERIFIABLE FROM CODE | Figma only. No "Level 1" text in `apps/*/src` or `services/api/src` contest code | — | Check in Figma (build register B-096). |
| 12.17 | Mobile frames (5801:8635, 5802:8655 ...) | NOT VERIFIABLE FROM CODE | The web app is one responsive build; frame parity needs a visual check | — | Compare shipped pages to frames at phone width. |
| 12.18 | Pinned entry on profile before and after the reveal | BUILT | `PinnedEntry.tsx` in `ProfilePage.tsx:336` and `OtherProfilePage.tsx:459` | `PinnedEntry.test.tsx` | |

### Section 13: backend implications

| ID | Requirement | Status | Evidence | Test | Note |
|---|---|---|---|---|---|
| 13.1 | Vote log with timestamps; restricted accounts cannot vote | BUILT | `ContestVote`, `ContestVoteEvent` | `contest-voting.service.spec.ts` | |
| 13.2 | Engagement counters under the platform rule | BUILT | `ContestEngagement` | `contest-engagement.util.spec.ts` | |
| 13.3 | Server-validated playback and dwell heartbeats | PARTIAL | `BE/view-qualification/*` (Redis session, server-clock credit, rate limit 240/min); length and type are client-claimed | `view-qualification.service.spec.ts` | Same as 9c.3. **Fixed in CH-H51 (2026-12-09): the stored video length and kind set the threshold.** |
| 13.4 | Baseline points ledger with caps, revocation, exemptions | BUILT | `BE/points/engagement-points.util.ts` | `engagement-points.util.spec.ts` | |
| 13.5 | Quarter-unit storage | BUILT | `quarterPoints` on the ledger | `quarter-points.util.spec.ts` | |
| 13.6 | Placement awards | BUILT | `lockWeek`, `complete` | `contest.e2e-spec.ts` (not run) | |
| 13.7 | Final-entry flag, hidden-until-reveal, reveal scheduler | BUILT | Week-4 round, `Post.visibleFrom`, cron | `contest.e2e-spec.ts` (not run) | |
| 13.8 | Minimum tally, forfeit, no-winner states | BUILT | `noWinner`, `forfeited` | `contest.e2e-spec.ts` (not run) | |
| 13.9 | Admin endpoints replace the judging endpoints | BUILT | `contest-admin.controller.ts` has create, update and reads only; admin roles guard | `contest-admin.controller.http.spec.ts` | |
| 13.10 | Follow-status snapshot | BUILT | `followedAtEngagement` | `contest-engagement.util.spec.ts` | |
| 13.11 | Impression tracking, balanced serving, configurable tolerance and cap | BUILT | `ContestImpression`, `contest-exposure.service.ts` | `contest-exposure.service.spec.ts` | |
| 13.12 | Phase scheduling in London incl. 20:00 lock, 08:00 openings, result at the lock | BUILT | Section 4 | `contest-schedule.util.spec.ts` | Real timing: NOT VERIFIABLE. |
| 13.13 | Edit-locking and range validation | BUILT | See 4.x and 4a.x | `contest-editability.util.spec.ts` | |
| 13.14 | Engagement on a final entry refused before the reveal | BUILT | See 10.5 | `contest-engagement.util.spec.ts` | |
| 13.15 | Retracted vote leaves the tally | BUILT | See 8.5 | `contest-voting.service.spec.ts` | |
| 13.16 | No follow or post point awards | BUILT | See 9a.1 | `points-engine.e2e-spec.ts` (not run) | |
| 13.17 | Retire the admin-judged screens and endpoints (spec 3) | BUILT | Repo-wide search for `ContestJudgeWeek`, `ContestCrownWinners`, `ContestOpenFinal` finds nothing | — | |

### Section 14 to 14g: confirmed decisions

Items 14.1 to 14.14 map to the rows above (1 → 8.6; 2 → 9a.4, 10.12; 3 → 9a.1; 4 → 10b.6; 5 → 5.4, 5.5, 10.4; 6 → 9b.1, 9b.5; 7 → 9b.6; 8 → 9b.4; 9 → 9a.6, 9b.8 (NOT BUILT); 10 → 9c.*; 11 → 4.6, 9c.4; 12 → 9d.*; 13 → 13.17; 14 → competition module, out of this audit). Item 14.15 (guardian decline cap, DOB tool, EU hosting) is not contest and was not audited. Decisions #399 to #406 are covered in rows 4.x, 5.x, 6.3, 7.5, 8.4, 8.11, 8.12, 10.13 to 10.17, 10b.2, 10b.7 and the notification rows below. The OPEN and ASSUMED items are in section 6.

### Contest notifications (14e item 16, 14f items 2 to 4, #404, #405)

| ID | Requirement | Status | Evidence | Test | Note |
|---|---|---|---|---|---|
| N.a | Week opens, 08:00 on days 1, 8, 15, 22, to every eligible account | BUILT | `BE/contest-notifications/contest-notification-plan.ts` `week_opens`; week 4 only when finalists are known | `contest-notification-plan.spec.ts` | |
| N.b | Votes-closing reminder 19:00 days 7, 14, 21, to those who have not voted | BUILT | `votes_closing`, audience `not_voted`, expires at the lock | `contest-notification-plan.spec.ts` | |
| N.c | Week result at the lock: everyone, plus a personal notice to each winner; forfeit sends none | BUILT | `week_result` planned only when `winnerUserIds.length > 0`; personal `contest_win` row written inside `lockWeek` | `contest-notification-plan.spec.ts`, `contest-notification-sweep.service.spec.ts` | |
| N.d | Final qualification to finalists at the week-3 result (ASSUMED) | BUILT | `finalist` fires at the later of the lock and `judgedAt` | `contest-notification-plan.spec.ts` | |
| N.e | Reveal notice 00:00 day 25, everyone | BUILT | `reveal` | `contest-notification-plan.spec.ts` | |
| N.f | Final result at month end (ASSUMED), winners or "No winner" | BUILT | `final_result` fires at the later of `crownedAt` and month end | `contest-notification-plan.spec.ts` | |
| N.g | Forfeit sends no extra notification | BUILT | See N.c | `contest-notification-plan.spec.ts` | |
| N.h | Finalist upload reminder 12:00 day 24 for finalists with no upload | BUILT | `upload_reminder`, audience `users_without_final_entry`, expires at the deadline | `contest-notification-plan.spec.ts`, `contest-notification-sweep.service.spec.ts` | |
| N.i | Unverified or restricted accounts get none | BUILT | `ELIGIBLE_RECIPIENT` in `contest-notification-sweep.service.ts` (a copy of the contest eligibility literal) | `contest-notification-sweep.service.spec.ts` | Two copies of one filter; a spec is said to pin them. |
| N.j | One per account per event per cycle; a re-run never duplicates | BUILT | `Notification.dedupeKey @unique`, `createMany(skipDuplicates)` | `contest-notification-sweep.service.spec.ts` | |
| N.k | Destinations as drawn in J2 (#405 item 2); none opens a profile | BUILT | `WEB/pages/NotificationCentrePage.tsx:139-152` | `WEB/pages/NotificationCentrePage.test.tsx` | |
| N.l | Centre renders each new type; in-app only, push and email deferred | BUILT | `BE/notifications/notifications.service.ts:115-121` and `:657-666`; no contest type in `BE/push` | `notifications.service.spec.ts` | |

### Contest removal and entry retention (B-300 #488, B-307 #493/#495)

| ID | Requirement | Status | Evidence | Test | Note |
|---|---|---|---|---|---|
| R.1 | A moderator removal takes the entry out of ranking, the forfeit count, votes, podium and points | BUILT | `contest/contest-entry-removal.util.ts`, `contest-removal.rules.ts`; same loaders as the lifecycle (`contest-derivation.ts`) | `contest-removal.rules.spec.ts`, `contest-removal.e2e-spec.ts` (not run) | |
| R.2 | An overturned appeal restores it, once and only where still allowed | BUILT | `onContestEntryPostRestored`, `votesToRestore` | `contest-removal.rules.spec.ts` | |
| R.3 | Finalist set frozen when week 4 opens | BUILT | `contest-finalists.util.ts` `freezeFinalistsIfDue`, also called from `submitFinalEntry` | `contest.e2e-spec.ts` (not run) | |
| R.4 | Vote and removal cannot race | BUILT | Round row `FOR SHARE` in votes, `FOR UPDATE` in the reconcile (see `docs/qa-contest-removal-vote-race-report.md`) | `contest-removal-race.e2e-spec.ts` (not run) | |
| R.5 | The retention sweep may delete a removed entry's post only when nothing counts | BUILT | `BE/moderation/contest-entry-retention.util.ts` `contestEntryStillCounts` | `contest-entry-retention.e2e-spec.ts` (not run) | |
| R.6 | The release-timestamp report | NOT VERIFIABLE FROM CODE | Not separately audited | — | |

## 4. Timing mechanisms

All jobs are `@nestjs/schedule` crons inside the API process, using an injectable clock (`APP_CLOCK`). `ContestLifecycleService.handleCron` runs every minute; `ContestNotificationSweepService` every five. A per-process `running` flag stops overlap; across processes the guard is a status claim (`updateMany` guarded on the current status inside the work transaction).

| Moment | Mechanism | Idempotent? | Late or twice | BST/GMT |
|---|---|---|---|---|
| Week opens (08:00) | No job. A pure function of the clock (`deriveCalendarState`, `isWithinEntryWindow`); round rows exist from contest creation | n/a | Cannot be late | Handled (`Intl`) |
| End of Phase 1: rank, top 10, forfeit (00:00 day 5/12/19) | Cron `closePhase1`; plus an on-read fallback `ensurePhase1Closed` when the first vote arrives | Yes: claim `open → voting` | Late: engagement is bounded by the instant, so the same result. Twice: the second claim matches nothing. **The forfeit flag is stored by the job**, so until a tick runs the calendar still reads "voting" with no entries | Handled |
| 20:00 lock: freeze tally, top 3, weekly points, winner notice | Cron `lockWeek` | Yes: claim `voting → judged`; ledger unique on (source, refId, user) | Late: votes are counted by `createdAt < lock`, ledger `occurredAt` = the lock instant; a vote after 20:00 is refused by the clock and the status. Twice: no-op | Handled |
| Finalist selection | Cron `selectFinalists`; the set is frozen at week-4 opening by the cron, a final upload or a removal, whichever comes first | Yes | Deterministic stamp (latest decision instant) | Handled |
| Reveal (00:00 day 25) | Visibility and the carousel are the clock (`Post.visibleFrom`, `resolveLiveFinal`). The cycle's `status → final` flip is a cron | Yes | A late tick never delays viewers | Day 25 is a 25-hour day in October; tested |
| Live final ranking | Computed on every read of `GET /contest/current`; nothing stored until the crown | n/a | n/a | Handled |
| Crown, monthly points, pin removal, impression fold-in (00:00 on the 1st) | One cron transaction `complete()` | Yes: claim `active/final → completed`, ledger unique | Late: ranking bounded by month end; `crownedAt` and `pinsRemovedAt` hold the tick time; pins and release are also gated by the clock, so viewers see the right state | Month end is 00:00 London, so GMT/BST month ends are correct |
| Notifications | Cron every five minutes; planner is a pure function of the calendar and round state | Yes: unique `dedupeKey` | Catch-up windows: 12 h (opens, reveal), 24 h (result, finalist, final result). Past the window the notice is skipped for good | Handled |

Says plainly: no contest decision depends on someone opening a page, except the first-vote fallback above, which only brings the same job forward. But **every decision depends on the API process cron running**. The audit found no alerting on a failed or missing sweep (errors are logged only). There is also no automatic creation of the month's contest: if an admin has not created it before 08:00 on day 1, that month does not run (spec 4 allows this; nothing reminds the admin).

## 5. Surfaces

| Screen or state | Component | Reachable via | Data behind it | Verdict |
|---|---|---|---|---|
| Contest details (all calendar states) | `ContestPage.tsx` | `/contest`; links from the leaderboard footer, notification rows, composer; no primary-nav item found | `GET /contest/current` | Reachable. I found no persistent menu entry point; could not verify the app header. |
| Voting | `ContestVotingPage.tsx` | `/contest/voting` from "Vote now" and the votes-closing notice | current + round entries | Reachable, data present |
| Phase 1 Entries list | none | — | `listRoundEntries` open branch | **Data with no screen** |
| Already Voted | none | — | — | Archived by #403 |
| Leaderboard Contest tab (all weekly and week-4 states) | `ContestBoard.tsx` in `LeaderboardPage.tsx` | `/leaderboard?tab=contest` | current | Reachable |
| Forfeit pop-up | `ForfeitPopups.tsx` | Contest and Voting pages | `forfeitedWeeks` | Reachable |
| Create Post Contest tab, weekly | `PostComposer.tsx` | `/community`, `?compose=contest` | `isAcceptingEntries` | Reachable in Phase 1 only |
| Create Post Contest tab, finalist and non-finalist | `FinalWeekPanel.tsx` | Same, days 22 to 24 | `callerIsFinalist` | Reachable; gone after the deadline (12.11) |
| Final week carousel | `FinalWeekCarousel.tsx` | `/community` | `GET /contest/final-week/carousel` | Reachable, final week only |
| Pinned entry | `PinnedEntry.tsx` | Both profile pages | `GET /contest/users/:id/pinned-entry` | Reachable |
| Notification rows | `NotificationCentrePage.tsx` | Notification centre | `Notification` | Reachable |
| Past months | none | — | `GET /contest/cycles/:id` | **Data with no screen** Fixed in CH-H53 (Decision Log #862, 2026-12-09). |
| Admin console, form, detail, history, impressions | `ADM/pages/contest/*` | `/contest`, `/contest/cycles/new`, `/contest/cycles/:id`, `/contest/history`, `/contest/impressions` | admin endpoints | Reachable from `ContestConsolePage.tsx` links |

No screen exists in code that cannot be reached. No reachable screen was found with no backing data.

## 6. OPEN and ASSUMED items in the spec

| Item | Resolution in code |
|---|---|
| (a) vote tie-break from the non-retracted log | Resolved, built (`rankVotes`); extra Phase 1 fallback added (OPEN-1) |
| (b) watch limit as a required numeric field | Resolved, built |
| (c) other competitions default 500/300/150 | Resolved, constant used by `competition-results.service.ts` |
| (d) revocation reduces the cap counter | Resolved, built |
| (e) early-poster advantage | Observation only; code ranks by engagement total, so the advantage exists as the founder accepted |
| (f) follow and post points | Resolved, removed (B-094) |
| (g) conflicts with #128 to #130 | Resolved by the spec; code follows it |
| (h) 1 to 6 (entry window, 10th tie, lock, reset, photo 5 s, restored earns once) | Resolved, built |
| (h) 7 counsel review of minors' baseline points; (h) 8 counsel review of heartbeat processing | **Still open.** Code cannot resolve it. A draft exists: `docs/dpia-addendum-contest-view-data-draft.md` |
| 14c day-1 tab content | Resolved by #404 item 13, built (5.9) |
| 14c Final-week module and rotation | Resolved by #403 item 11, built |
| 14c Already Voted page | Resolved by #403 item 7, built (8.11) |
| 10 closed copy for non-finalists revealing uploads | Built conservatively: copy says "finalists only" and reveals nothing (`FinalWeekPanel.tsx`) |
| 10b how others reach a finalist's entry | Resolved by #404 item 15: names open the profile, tiles open the entry |
| 14e unverified email notifications | Resolved by #405 item 4, built (N.i) |
| 14e (d), (f) ASSUMED timings | Built as assumed (N.d, N.f) |
| 14f pin-removal time | Resolved by #406 item 5, built (10.16) |
| 14f/g impression threshold, continuity, re-entry | Resolved, built (10b.7) |
| **OPEN-1 (new, found here)** | What the weekly podium does when entries have zero or few votes; and the vote tie fallback to Phase 1 rank. The spec is silent; code pays places 1 to 3 regardless |
| OPEN-2 (new) | Whether a self-view of one's own contest entry should count (spec 9a says self-engagement counts; web does not send it) |

## 7. Could not verify, and what would verify it

| Not verified | What would verify it |
|---|---|
| Any unit or e2e result: no `node_modules`, no database allowed | Run `npm test` in `services/api` and `npm run test:e2e` against a throwaway database in CI |
| The crons really fire on time, once, with several API replicas, and survive a restart | Run a staging month on a shortened calendar (the clock is injectable); check job logs and ledger counts |
| BST/GMT in a live run (October 2026 passed the spec, but that is arithmetic) | Staging run across a clock change, or an e2e with the injected clock set to 25 Oct 2027 |
| Whether production runs the API with scheduling enabled and alerting on a failed sweep | Check the deployment config and monitoring (hosting is Decision Log #9) |
| Figma frame parity for each state, mobile and desktop, and the "Level 1" frame renames | Visual comparison of the shipped pages with the frames; Figma check (B-096) |
| Whether the app header or menu links to `/contest` | Open the running web app |
| Hashtags of a hidden final entry feeding trending counts (backend report item 11) | Read the hashtag path in `feed.service.ts` `createPost` with a final entry |
| Global `forbidNonWhitelisted` pipe (4.10) | Read `services/api/src/main.ts` or run the controller HTTP spec |
| Admin override of competition placement points at creation (9d.3) | Read `BE/competition` create path |

## Update 2026-12-09 (CH-H51)

Rows 6.9, 8.8, 9a.4, 9a.6, 9b.8, 9c.3, 12.2, 12.11 and 13.3 carry a "Fixed in CH-H51" note; the original findings above are unchanged. Figma follow-up: CH-F22 draws the Entries section, the closed Contest tab, the empty podium places and the admin banners.

## Update 2026-12-09 (CH-H53)

Row 9b.6 (daily caps admin-configurable) and the "Past months" row carry a "Fixed in CH-H53" note; the original findings above are unchanged. Past months: `GET /contest/cycles` and the web pages `/contest/past` and `/contest/past/:cycleId`. Caps: Settings > Daily point caps (`GET`/`PUT /admin/settings/points-caps`). Figma follow-up: CH-F23 draws the Past contests pages and the admin caps screen.
