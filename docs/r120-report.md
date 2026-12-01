# R120: Competition API follow-ups from the R116 to R119 reports

Branch `dev/r120-competition-api-followups`, from `origin/main` at `8f427ee` (PR #1030), 2026-12-01. `services/api` and docs only. No schema migration (`prisma migrate diff` from the migrated test database to `schema.prisma` is empty). `apps/web`, `apps/admin`, the Decision Log docx and the legal drafts were not touched. Every response change is additive.

**Not run: the full API suite, the full e2e suite, any build, any browser.** Counts and commands are in section 7.

**Label clash.** "R120" was already used by the leaderboard sync (PR #1029, register section 233, `docs/r120-leaderboard-sync-report.md`), and the register's B-364 says "R120: QA pass". This PR is R120 as the brief names it. The register rows are B-365 (this PR) and B-366 (R121), with section 235. Rename if you prefer.

## 1. What was read

| Subject | Where |
|---|---|
| Reports | `docs/r116-report.md` sections 4, 5, 8; `r117-report.md` sections 2, 4 to 8; `r119a` section 3; `r119b` section 3; `r119c` section 3; `r118-report.md` section 5; `r120-leaderboard-sync-report.md` (to find what was already done) |
| Competition code | player service, controller, rules, eligibility, module; lifecycle; ranking, results util and service, results query, removal util, notification util; scheduler; admin results service |
| Contest | `contest.service.ts` `submitEntry` and its constants; `contest-entry-removal.util.ts`; `current-contest-query.dto.ts` |
| Media | `post-media.service.ts` `deleteOwnUpload` (the Contest block at line 430); `feed.service.ts` view links and `mediaSensitive` |
| Sports | `sports.service.ts` (`upsertMatch`, `getMatchById`, `refreshDateForKickoffWatch`), `sports-refresh-lock.ts`, `sports-data-budget.service.ts`, `highlightly-client.service.ts` (10-second timeout, budget guard), `.env.example`, `render.yaml` |
| Web, read only | `NotificationCentrePage.tsx`, `api/notifications.ts`, `api/competitions.ts`, `router.tsx`, `CompetitionsPage.tsx` |

## 2. What each item did

| # | Result |
|---|---|
| 1 | **List.** Each item gains `entryBrief`, `maxEntriesPerUser` and `topThree` (`[{rank, publicName, medal}]`). `topThree` is read in one query per page, ranks 1 to 3 only, with the results table's filters (removed entries and inactive accounts left out, so ranks can skip). It is `[]` for a private leaderboard or anything not Published. **New section `closed`:** Scored, Judged, or Closed with no voting still to come (a Prediction, a custom competition, or past `votingClosesAt`). Order is `open`, `voting`, `closed`, `past`. `?section=closed` is accepted. Old fields and old section keys are unchanged. |
| 2 | **`GET /competitions/my-posts`** (declared before `:id`). Guards as `POST /contest/entries`. Paged (`cursor`, `limit`, 20/50). Each item: `postId, contentText, createdAt, mediaUrls, media [{id, kind, viewUrl?}], mediaKinds, mediaSensitive, mediaState ready \| checking \| rejected, inCompetition`. Left out: posts a moderator removed and Contest entries (neither can ever be entered). |
| 3 | **Entry list.** Each item gains `media`, `mediaKinds` and `mediaSensitive`; `post` keeps exactly its old keys. `viewUrl` is signed only for the caller's own files, by the same function the feed now uses (`own-media-view-urls.util.ts`; the feed's private method was moved there, feed specs unchanged and green). `mediaSensitive` is the author's setting on a post that has media, as `toFeedPost` computes it, for every viewer. |
| 4 | **Minors' clubs: already on main.** `showMinorClub` is gone (#664, `3c23159`). Rule before: `GET /competitions/:id` results and the admin preview returned `club: null` for an under-18 account (the leaderboard endpoint had been changed by #662). Now the represented club shows for everyone. Verified by `competition-results.query.spec.ts` and the new e2e (an under-18 first place shows their club). No code change. |
| 5 | **`region`: already on main** (#664). Same DTO validation as the Contest (`@IsIn(CONTINENTS)`, so an unknown value is the same 400), filtered with `usersInContinent` in the database, keyset on the stored rank. Verified by the existing HTTP spec (`Antarctica`, `africa` and empty are 400) and the new e2e (Africa, Europe, `Atlantis` 400). No code change. |
| 6 | **Zero picks.** Rule before (R117 ASSUMED 2): a Prediction entry with no picks scored 0 and could place and be paid if fewer than three players did better. Now `placeEntries` skips an entry whose `picks` is 0 (`null` = Commentary, unaffected); `rerankCompetition` supplies the saved-pick count. A pickless entry also does not take the player's one place. **Preview:** each item gains `eligibleToPlace` and `cannotPlaceReason` (`account_not_eligible`, `media_not_approved`, `no_picks`, `all_matches_void`, `no_score`, `no_votes`, `not_best_entry`, `not_ranked`). Pure function `cannotPlaceReason`, 11 cases. |
| 7 | **Both directions.** `POST /contest/entries` now answers 409 `contest_post_in_competition`. `POST /competitions/:id/entries` already refused a Contest entry (`competition_post_not_eligible`, since R116); its code is unchanged. Both now take `SELECT ... FROM "Post" ... FOR NO KEY UPDATE` before checking the other table, so two simultaneous requests for one post serialise (likes and comments are not blocked). **Posts already in both:** nothing in the schema forbids it (`ContestEntry.postId` and `CompetitionEntry.postId` are each unique, with no cross-constraint), so it was possible only by entering a Commentary post and then submitting it to the Contest. I cannot query production. Check with: `SELECT p."id" FROM "Post" p JOIN "ContestEntry" c ON c."postId"=p."id" JOIN "CompetitionEntry" e ON e."postId"=p."id";` Any such post stays in both: removal runs both hooks (baseline points revoke is `updateMany ... revokedAt: null`, so twice is safe). No clean-up was written. |
| 8 | **(a) already built in R117.** `competition-removal.util.ts` calls `revokeEngagementPointsForRemoval` and `restoreEngagementPointsForRemoval` in every state, as `contest-entry-removal.util.ts:120` does; `content-removal.util.ts` calls it. Covered by `competition-removal.util.spec.ts` (10) and the e2e that likes a winning post, removes it and restores it (`competition-scoring`, passed). No code change. **(b) new.** `deleteOwnUpload` refuses a file of any competition entry with 409 `media_in_competition_entry` ("A competition entry's file can't be removed."). A moderator-removed entry keeps its row, so it is refused too. ASSUMED: refused in every competition status, as the Contest is. |
| 9 | See section 3. |
| 10 | See section 5. |
| 11 | Cancelling now marks the competition's unread `competition_opens` notices read, in the cancel transaction. The notifications module has no recall, only `read`, so the rows stay in the list; the web row still links to a page that says it is not available. A notice written while a cancel lands (the send is paged) is marked read at the end of `sendOpensNotifications`. `GET /competitions/:id` still 404s for a cancelled competition. |
| 12 | Not changed: points amounts, lifecycle rules, eligibility, vote-count hiding, anonymisation. |

## 3. Item 9: pick-lock freshness and the provider quota

**What was built.**

- `FixtureRefreshService` (`modules/sports`): refreshes one match with `getMatchById`, one provider call. Never throws.
- **Submit path** (`setPrediction`, before the transaction, so no call is made under a lock): when the stored match is still `scheduled` and kicks off within the next 3 hours, it is refreshed first. Timeout 3 seconds; on a failed, recent or budget-blocked refresh the stored row decides.
- **15-minute job** (`@Cron('*/15 * * * *')` on `CompetitionSchedulerService`, `refreshUpcomingFixtures`): when any non-void fixture of an Open or Closed Prediction competition kicks off within 24 hours, every unfinished, future, non-void fixture of that competition is refreshed, nearest kickoff first. A failed call does not stop the next.
- **Freshness is a Redis marker, 14 minutes**, not `MatchData.updatedAt`. `updatedAt` also moves when statistics, lineups or events are cached, none of which re-read the kickoff, so it would call a stale row fresh. 14 minutes, not 15, so a job on a 15-minute cron finds the previous marker expired. The submit path and the job share the marker, so they never both call for one match in a window.

**Quota arithmetic.** The configured budget is **100 requests a day** (`HIGHLIGHTLY_DAILY_REQUEST_BUDGET=100` in `.env.example` and `render.yaml`), shared by the whole Sports Hub.

- Uncapped, the job costs 4 calls an hour per match, so **96 a day per match**. For **10 attached matches: 960 calls a day**, about ten times the whole budget.
- So the service refuses to spend below a reserve of the day's budget: the job stops when 50% or less is left, a pick being saved when 10% or less is left. With 100 a day, **competitions can add at most 90 calls a day (the job at most 50 of them)**, and nothing if the Sports Hub has already used that much. Nearest kickoff goes first, so the budget goes where the lock matters most. The reserve scales with `HIGHLIGHTLY_DAILY_REQUEST_BUDGET`.
- Consequence: **on the free tier the 15-minute freshness cannot be honoured for 10 matches.** Either buy a plan (set `HIGHLIGHTLY_DAILY_REQUEST_BUDGET`) or attach fewer matches. Founder decision. The submit path alone is bounded by the marker at about 12 calls per match in its 3-hour window.
- The submit path is rate-bounded for strangers too: a refresh needs a real fixture of an open competition, and the marker allows one call per match per 14 minutes.

**Limits, said plainly.**

- A match moved forward from more than 24 hours away is not seen by the job until it is within 24 hours, and not by the submit path until it is within 3 hours of the *stored* kickoff.
- If a refresh is already in flight, a second submit within the window uses the stored row.
- A match moved later than its stored kickoff stays locked until the stored time passes and the job re-reads it.
- **A postponement is now noticed within about 15 minutes, and a postponed fixture is voided on the next minute's scheduler tick (R117 rule), permanently.** So a match postponed and re-dated within hours can be voided before it returns to `scheduled`. A match that returns to `scheduled` with a new date *before* anything saw it postponed is not voided: picks survive and the new kickoff applies (unit test, and e2e: the row moves to a new date and both picks are still there, and the pick can be changed up to the new kickoff).
- Not verified against the live provider: the e2e fakes `SportsDataClient`. The single-match call is the one `GET /sports/matches/:id` already uses.

## 4. Mismatches between the brief and the code

1. Items 4, 5 and 8 (a) were already done (#664 and R117). Verified, not rebuilt.
2. Item 7: "a new error code" went on the Contest side only; the Competition side keeps `competition_post_not_eligible`, so the current web's text for it still works.
3. The brief's `showMinorClub` in `competition-player.service.ts` no longer exists.

## 5. Item 10: notification link and types (apps/web read only)

No mismatch. `NotificationCentrePage.tsx` builds the link itself as `/competitions/<encoded id>` from `data.competition.id`, which matches `competitions/:id` in `router.tsx` and the API's `link`. The three types `competition_opens`, `competition_results`, `competition_placed` are the same in `api/notifications.ts`, `NotificationCentrePage.tsx` and the API. Two non-bugs worth knowing: the web ignores the API's `link` and `message` (the API text is `[COPY PENDING]`; the web has its own wording in `competitionCopy.ts`), and the web-push sweep still sends its generic push for these rows.

## 6. Constants that apps keep copies of (apps not edited)

- `apps/web/src/api/competitions.ts`: `CompetitionSection` is `"open" | "voting" | "past"`. The API now also returns `closed`; the web reads only its three keys (`CompetitionsPage.tsx:27, 155, 197`), so nothing breaks. R121 adds it.
- `apps/web/src/pages/competitions/competitionCopy.ts`: its code table has no `contest_post_in_competition` or `media_in_competition_entry`. `apps/web/src/api/postMedia.ts:30` lists `media_in_contest_entry` only. Both new codes fall to the generic message until R121.
- `apps/admin/src/api/competitions.ts` `CompetitionResultItem` lacks `eligibleToPlace` and `cannotPlaceReason`. Additive; the admin page ignores them until R121.

## 7. Tests

**Not run: the full API suite and the full e2e suite.**

Unit and HTTP, one file at a time, from `services/api`: `node ../../node_modules/jest/bin/jest.js --runInBand --runTestsByPath src/modules/<file>.spec.ts`. **25 files, 822 tests, all passed.** (new) marks a new file.

| File under `src/modules/` | Passed |
|---|---|
| `competition/`: `competition-ranking.util` 30 (4 new, zero picks), `competition-lifecycle.service` 73 (2 new, cancel notice), `competition-results.query` 6, `competition-preview` (new) 11, `competition-removal.util` 10 | 130 |
| `competition-scheduler/competition-scheduler.service` (3 new: query, failing provider, cron) | 13 |
| `competition-player/`: `competition-player.service` 44, `competition-followups` (new, 16: list fields and sections, topThree, own posts, entry fields, refresh with failing provider, postponed and back), `competition-player.controller.http` 67 (9 new: my-posts guards across 7 caller kinds, `section=closed`, routing and paging), `competition-voting.service` 20 | 147 |
| `admin-competitions/`: controller http 97, service 29 | 126 |
| `sports/fixture-refresh.service` (new) 7 (marker window, budget floors, timeout, never throws) | 7 |
| `contest/contest-competition-post` (new) 2; `contest/contest.controller.http` 23 | 25 |
| `post-media/post-media.service` (1 case extended) 9 | 9 |
| `feed/`: `feed.service` 154, `feed.service.media-sensitive` 10, `feed.service.content-removal` 5 (the moved view-link code) | 169 |
| `sports/`: `sports.service` 36, `sports.controller.http` 28 | 64 |
| `leaderboard/leaderboard.controller.http` 26; `notifications/notifications.service` 40 | 66 |
| `src/write-route-guards` 61; `src/sports-data/sports-data-budget.service` 5 | 66 |

E2E against throwaway Postgres 16 and Redis 7 containers (new, port-mapped, removed afterwards; the machine's dev containers were not touched), from `services/api`, with `DATABASE_URL`, `DIRECT_URL`, `REDIS_URL`, `JWT_SECRET`, `ADMIN_JWT_SECRET` and `DOB_ENCRYPTION_KEY` set in the environment: `node ../../node_modules/jest/bin/jest.js --config test/jest-e2e.config.js --runInBand --forceExit --runTestsByPath <files>`.

| File | Passed |
|---|---|
| `competition-followups.e2e-spec.ts` (new) | 4 |
| `competition-scoring`, `competition-player`, `competition`, `contest`, `content-removal` (one run) | 35 |

The new file covers: the `closed` section and its absence from the others; `topThree` after publish; a pickless entry not placing, not being paid and being explained in the preview; an under-18 first place with a visible club; `region=Africa` and `Europe` with kept ranks and `region=Atlantis` 400; own posts (state, signed link, flag, paging); entry-list fields; refusal both ways (Contest after Competition `contest_post_in_competition`, Competition after Contest `competition_post_not_eligible`); the entry's file kept (`media_in_competition_entry`); a brought-forward match locked by the submit refresh; a provider failure falling back; the 15-minute job moving a kickoff with picks kept; the cancel notice marked read. The object store and the sports provider are fakes.

Also: `tsc --noEmit -p tsconfig.json` in `services/api`, no errors; `eslint` on the touched `services/api` folders (`competition`, `competition-player`, `competition-scheduler`, `admin-competitions`, `sports`, `contest`, `post-media`, `feed`, `sports-data`), no errors (the e2e file is outside the project's lint scope, `src/**`); `prisma migrate diff` empty.

## 8. ASSUMED (all veto-able)

1. `GET /competitions/my-posts` as the path; its item shape; Contest entries and moderator-removed posts left out; a post with a rejected file listed and marked. `createEntry` accepts any own post, Banter Room posts included, so the list does too.
2. The `closed` section orders by `closesAt`, newest first.
3. `topThree` is ranks 1 to 3 only, named by `publicName`, so a deactivated second place leaves a gap.
4. Entry-list `media`, `mediaKinds` and `mediaSensitive` sit on the item, not inside `post`.
5. A saved pick on a void match counts as a saved pick (the rule is "at least one saved pick", not "one that scores"). The rule applies to every Prediction mechanism, custom included.
6. A removal-triggered re-rank of a competition already Published also applies the zero-pick rule, so a pickless winner would drop and have their points revoked then (the R117 report section 7 item 4 behaviour, now wider by one rule). Nothing else triggers it.
7. `media_in_competition_entry` in every competition status, a cancelled or published one included.
8. Marker 14 minutes; reserves 50% (job) and 10% (submit); submit window 3 hours; job window 24 hours; submit timeout 3 seconds. Constants in `fixture-refresh.service.ts` and `competition-scheduler.service.ts`.
9. The job refreshes all unfinished future fixtures of a competition once any one is within 24 hours, to catch a match moved forward.
10. Cancelling marks notices read rather than deleting them.
11. `contest_post_in_competition` as the new code.

## 9. Not done

- `docs/project-status-log.md` was not updated (brief limits docs to this report and the register).
- No Decision Log entry; the register notes the open founder decision (provider plan).
- R121 (web) is a register row only.
