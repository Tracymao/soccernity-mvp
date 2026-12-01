# R117 report: Competition umbrella, part 3 (B-100 / B-052)

Branch `dev/r117-competition-scoring`, from `origin/main` after R116 merged (PR #1018), 2026-12-01. `services/api`, three label lines in `apps/admin` (audit-log copy), this report and the R117 register row. `apps/web`, the Decision Log docx and legal drafts are untouched.

**The full API suite and the full e2e suite were NOT run.** Only the files in section 10 were run. Nothing was checked in a browser or against a shared database.

## 1. What was built

- Scheduler (`modules/competition-scheduler`), every minute: close at `closesAt`; send the "opens" notice; void fixtures and score accuracy Predictions; judge community votes at `votingClosesAt`; send any result notice a crash left unsent.
- Scoring and ranking as pure functions (`competition-ranking.util.ts`), the database half in `competition-results.util.ts`, and `CompetitionResultsService` (score, judge, custom scores, mark ready, publish, notices).
- Removal and restore after the lock (`competition-removal.util.ts`).
- Four admin endpoints, two leaderboard endpoints, `results` on `GET /competitions/:id`, three notification types.
- Migration `20261206090000_add_competition_results`: four nullable columns. **Not applied to any shared database.**

**Schema fields not in Build Plan Section 3 (Decision Log candidate, docx not edited):** `Competition.opensNotifiedAt`, `Competition.resultsNotifiedAt`, `CompetitionEntry.accuracy`, `CompetitionEntry.tieReachedAt`. The first two make "send once" and crash recovery possible. The last two freeze the tally: anonymisation deletes votes, so a later recount would not match what was published.

## 2. Endpoints for R118b and R119

> **Correction, 2026-12-01 (Decision Log #662 and #664). Where this note and the text below differ, this note is right.**
> - A minor's club is shown. `club` is the represented club for everyone, on `GET /leaderboard/competition-results`, `GET /competitions/:id` and the admin results preview.
> - A club filter keeps the overall ranks: `rank` equals `overallRank`, and nothing is counted within the club.
> - Any club is accepted, joined or not. An unknown club gives an empty list.
> - `GET /leaderboard/competition-results` takes `region` (one of the six continents), combines with `clubId`, and keeps the overall ranks. No continent or country field is returned.

Admin. Viewers: editor, moderator, superadmin. Managers: editor, superadmin.

| Method and path | Roles | Body or query | Returns |
|---|---|---|---|
| `GET /admin/competitions/:id/results` | viewers | `cursor`, `limit` (20, max 50) | `{competitionId, status, mechanism, metric, items, nextCursor}` |
| `PUT /admin/competitions/:id/scores` | managers | `{scores: [{entryId, score}]}`, 1 to 200, score 0 to 1,000,000 | `{competitionId, changed}` |
| `POST /admin/competitions/:id/mark-ready` | managers | none | the competition detail |
| `POST /admin/competitions/:id/publish` | managers | none | the competition detail |

- A result item: `{entryId, userId, publicName, club, rank, overallRank, score, accuracy, votes, medal, submittedAt, placementPoints}`. Placed entries come first; `rank: null` means the entry does not place (a player's second entry, no votes, an ineligible account). Removed entries are not listed.
- `results` works for `scored`, `judged`, `published`, and for a **`closed` custom** competition, which is how the screen lists entries before scoring them. Otherwise 409 `competition_results_not_ready`.
- Scores: custom mechanism and status `closed` only (409 `competition_wrong_mechanism`, `competition_not_scorable`). An entry not in the competition is 400 `competition_entry_not_found`. A partial list is allowed.
- Mark ready: Closed to Scored (Prediction) or Judged (Commentary). 409 `competition_scores_missing` (with `missing`) until every live entry has a score. Repeating it changes nothing.
- Publish: from `scored` or `judged`. Repeating it changes nothing and pays nothing.
- Audit actions: `competition.scores_set` (count only), `competition.marked_ready`, `competition.published`. The scheduler writes none.
- Close, cancel and the other R115 routes are unchanged. There is no manual "score" or "judge" route.

Player (`JwtAuthGuard`, as `GET /leaderboard`):

| Method and path | Query | Returns |
|---|---|---|
| `GET /leaderboard/competitions` | `cursor`, `limit` | published and `leaderboardVisible`, newest first: `{id, name, type, publishedAt, metric}` |
| `GET /leaderboard/competition-results` | `competitionId` (default: latest published), `clubId`, `cursor` (last rank), `limit` | `{competition, items, nextCursor}` |
| `GET /competitions/:id` | as R116 | now also `results` (null until published): `{metric, items (first 50), hasMore, mine}` |

- `metric` is `accuracy`, `votes`, or null (custom: show SCORE only).
- A minor's `club` is always null, and a club filter never matches a minor.
- With `clubId`, `rank` counts within the club (Decision Log #660) and `overallRank` keeps the real place. A club the caller has not joined gives an empty list, as the Contest tab does. `medal` follows the `rank` shown.
- With `leaderboardVisible` false the competition is not listed, is 404 on the leaderboard, and `results.items` is empty; `mine` is still returned.

## 3. Which leaderboard periods include the points

Ledger rows: source `competition_result`, `refId` the competition id, `occurredAt` the publish time, club = the player's represented club at award time. The rollup sums every unrevoked ledger row whatever its source (`leaderboard-rollup.service.ts:92`), so they appear on:

- the **weekly** (ISO week, UTC) board of the week of publication, global and club;
- the **all-time** board, global and club.

Those are the only periods that exist. The e2e checks both and the club board. Two limits of the existing rollup apply equally to Contest points: it recomputes only the current and previous week, so a revocation older than that changes all-time but not that week's stored board; and it never deletes a row, so someone whose every point is revoked keeps their old row until something else updates it.

## 4. Void fixtures and provider statuses

- `MatchData.status` is one of `scheduled`, `live`, `finished`, `postponed`, `cancelled` (`sports.constants.ts:28`). It is derived from the provider's free-text `state.description` (`sports-data-client.ts:35`) by `derivePhase` (`sports.service.ts:441`).
- **There is no "abandoned" status.** An unrecognised description falls through to `live`. The raw text is kept in `statusDetail`, so a fixture is void when status is `postponed` or `cancelled`, or `statusDetail` contains "abandon" (any case).
- The provider types do not enumerate descriptions, and no live response was available. **That the provider actually says "Abandoned" is unverified.**
- Not voided, because the brief names three cases: "Suspended", "Interrupted", "Awarded" and any other unknown text. These read as `live`, so the competition stays Closed until the match finishes or an admin cancels. Founder to say whether any should void.
- A fixture is voided as soon as it is seen, in Open as well as Closed competitions, so a postponed match cannot return to `scheduled` and take predictions again (R116 report, section 8).
- Scoring needs every non-void match `finished` with both scores. It uses the stored final score. For a match decided in extra time or on penalties, whether that score includes extra time is **unverified**.
- Matches are re-read through `SportsService.refreshDateForKickoffWatch` (`sports.service.ts:663`): at most one provider call per date per 6 hours, so **scoring can lag the final whistle by up to 6 hours**. A match moved to another date may never update under its old date; the competition then waits, and an admin can cancel it.

## 5. Notification placeholders

All in `modules/competition/competition-notification.copy.ts`. None is approved wording.

| Type | When | To | Placeholder |
|---|---|---|---|
| `competition_opens` | `opensAt` passed, status Open | every account that could enter (active, verified email, not restricted, has a username) | `[COPY PENDING] {name} is open.` |
| `competition_results` | publish | every eligible account with an entry | `[COPY PENDING] Results are out for {name}.` |
| `competition_placed` | publish, or first-time promotion after a removal | ranks 1 to 3 | `[COPY PENDING] You placed in {name}.` |

`GET /notifications` returns `data: {competition: {id, name}, message, link: "/competitions/<id>"}`. Dedupe key `<type>|<competitionId>|-|<userId>`. No preference filters them (`notification-policy.constants.ts:5` suppresses only like, comment, follow). No closing reminder.

**Until R119, `apps/web` shows each as "You have a new notification" with no link** (`NotificationCentrePage.tsx`, unknown types). Do not open a competition to real users before then. As with Contest notices, the web-push sweep (`push-sweep.service.ts:63`) also sends its generic push for these rows to anyone subscribed, although the brief calls them in-app.

## 6. Rules mirrored from the Contest

| Rule | Source | Here |
|---|---|---|
| Every step a function of data and clock; late tick same result; one failure does not starve the rest | `contest-lifecycle.service.ts:112` | scheduler `runOnce` |
| Status claim inside the transaction doing the work | `contest-lifecycle.service.ts:233` | lifecycle row lock plus `work` callback |
| Vote ranking and tie-break (count, reached first, earlier submission, id; no Phase 1 step) | `contest-ranking.util.ts:186` | `placeEntries` |
| Who counts, judged when the tally is taken | `contest-eligibility.ts:17`, `contest-derivation.ts:70` | voters and entry authors |
| Entry rankable only with approved media and post not removed | `contest-derivation.ts` | Commentary places |
| Derive, then reconcile; removal in the same transaction as the moderation action | `contest-entry-removal.util.ts:90` | `competition-removal.util.ts` |
| Ledger plan: revoke, never delete; first-time winners only | `contest-removal.rules.ts:150` (`planPlacementPoints`, reused) | `reconcileCompetitionPoints` |
| Baseline like and comment points on a removed entry's post revoked and restored (#495 a) | `engagement-points.util.ts` (reused) | removal hook, every state |
| Notice dedupe: unique key and `skipDuplicates`, id-ordered pages of 1,000 | `contest-notification-sweep.service.ts:31, 136` | `competition-notification.util.ts` |
| Club filter | `contest.service.ts:85` | leaderboard endpoint |
| `awardPoints` snapshots the club | `points.util.ts:56` | same |

## 7. Disagreements between the brief, code and decisions

1. **"Redis locks" in the Contest scheduler.** The Contest lifecycle has none: it uses an in-process flag and database status claims. Built with the same claims plus one Redis `SET NX` lock around the tick, released only by its owner, and **failing open** if Redis is down.
2. **Placement points.** #385 and contest-spec 9d let an admin override them per competition; #661 item 5 and the brief fix them. `DEFAULT_WEEKLY_PLACEMENT_POINTS` is a per-contest default, so a fixed `COMPETITION_PLACEMENT_POINTS` was added. #385 is still not marked superseded for competitions.
3. **contest-spec section 2** says contest rules apply to competitions only where a section says so; #661 and the brief say removal and voting are "as in the Contest". The brief was followed.
4. **Removal re-checks everyone's eligibility**, as the Contest does. So a recompute triggered by one removal also drops, and revokes the points of, any other winner who has since been deactivated, suspended or anonymised. This is in tension with "published results are never recomputed except by the removal rule": nothing else triggers it, but it is wider than the removed entry.
5. **An author deleting their own post** is not a moderation removal: the entry goes, ranks keep a gap, points stay. Anonymisation likewise (R116 report, section 6).

## 8. ASSUMED (all veto-able)

1. Every right outcome includes the exact score. Accuracy is a whole percentage, half up.
2. A Prediction entry with no predictions scores 0 and **can still place and be paid** if fewer than three players did better. The brief has no minimum.
3. An ineligible account (deactivated, suspended, unverified, restricted minor) does not place, in any type. Its entry is still scored.
4. Publish re-derives the places from the frozen scores before paying, so the preview can differ if an account or entry changed in between.
5. After scoring or judging but before publish, a removal or restore re-ranks and pays nothing.
6. A custom entry that was removed while scores were entered has no score, so it does not place if restored after mark-ready.
7. A Commentary entry restored after voting closed does not get its freed votes back (#495 d, default).
8. "Opens" is not sent if the competition closed first (for example after a long outage). An account that becomes eligible later does not get it.
9. The results and "you placed" notices skip accounts that are ineligible when sent.
10. A winner gets both the results notice and the personal one.
11. If the API is down from before `closesAt` until after `votingClosesAt`, the competition closes and is judged on no votes.
12. Custom scores are 0 to 1,000,000, at most 200 per request. No score can be cleared, only changed.
13. The link path `/competitions/<id>` is a guess at R119's route.
14. The data export is unchanged: it carries score and rank once published, not the new accuracy.

## 9. What was read

| Subject | Where |
|---|---|
| Reports | `docs/r115-report.md`, `docs/r116-report.md`, in full |
| Spec | `docs/contest-spec.md` lines 36 to 45 and 128 to 195 |
| Decisions | Build Plan docx rows #385, #488, #495, #661 (#495 text read up to clause (g)); #660 through `leaderboardData.ts` and `docs/project-status-log.md:10668` |
| Contest | `contest-lifecycle.service.ts:112, 233`; `contest-ranking.util.ts:90-274`; `contest-removal.rules.ts`; `contest-entry-removal.util.ts`; `contest-derivation.ts`; `contest-eligibility.ts:17` |
| Competition | `competition-lifecycle.service.ts`, `competition-removal.util.ts`, the player and voting services, `admin-competitions` |
| Points and leaderboard | `points.constants.ts:88`, `points.util.ts:56`, leaderboard service, controller, both rollups |
| Notifications | B-122 sweep service; `notifications.service.ts`; `notification-policy.util.ts` |
| Sports | `sports.constants.ts:28`, `sports-data-client.ts:35`, `sports.service.ts:441, 663`, `match-kickoff.service.ts`, `sports-refresh-lock.ts` |
| Web, read only | `leaderboardData.ts:54`, `LeaderboardPage.tsx`, `NotificationCentrePage.tsx` |

## 10. Tests

From `services/api`, one command over 44 files:

```
npx jest --runInBand --runTestsByPath <the 44 files below>
```

**44 files, 1,110 tests, all passed.** (new) marks a new file.

| Under `src/` | Passed |
|---|---|
| `modules/competition/`: `competition-ranking.util` (new) 26, `competition-removal.util` 10, `competition-lifecycle.service` 71, `competition.rules` 21, `competition-visibility.filters` 3 | 131 |
| `modules/competition-scheduler/competition-scheduler.service.spec.ts` (new) | 10 |
| `modules/competition-player/`: controller http 58, rules 28, service 44, voting 20 | 150 |
| `modules/admin-competitions/`: controller http 97, service 29 | 126 |
| `modules/leaderboard/` (all 8 spec files) | 102 |
| `modules/notifications/` (all 6) | 121 |
| `modules/points/` (all 6) | 58 |
| `modules/admin-action-log/` (all 4) | 55 |
| `modules/moderation/`: `content-removal.util` 19, `moderation.content-removal` 20, `moderation.service` 130, `moderation.staff-appeal` 22 | 191 |
| `modules/sports/match-kickoff.service` 13, `match-kickoff.started` 9 | 22 |
| `modules/account-deletion/anonymized-row-purge.references` 64, `modules/data-export/data-export-file.builder` 13 | 77 |
| `write-route-guards` 61, `rate-limit/global-rate-limit.coverage` 12 | 73 |

`npx jest --findRelatedTests` on the changed source files lists 109 spec files, mostly through the audit-log and points constants, which only gained entries. They were not all run.

E2E against throwaway Postgres 16 and Redis 7 containers, each as `npx jest --config test/jest-e2e.config.js --runInBand --forceExit --runTestsByPath test/<file>`:

| File | Passed |
|---|---|
| `competition-scoring.e2e-spec.ts` (new) | 5 |
| `competition.e2e-spec.ts` | 4 |
| `competition-player.e2e-spec.ts` | 2 |
| `content-removal.e2e-spec.ts` | 15 |
| `leaderboard.e2e-spec.ts` | 20 |
| `leaderboard-periods.e2e-spec.ts` | 15 |
| `admin-action-log-read.e2e-spec.ts` | 39 |

The scheduler unit tests use a fake table; the e2e runs close, opens, score and judge twice each on real rows. Publish idempotence, notice dedupe, and removal and restore after the lock are proved in the e2e.

From `apps/admin`: `npx vitest run --no-file-parallelism src/api/actionLogKinds.test.ts src/pages/activity/auditLog.test.tsx`, 2 files, 41 passed.

Also: `npx tsc --noEmit -p tsconfig.json` in `services/api` and `apps/admin`, no errors; `npx eslint` on the touched `services/api` module folders, `app.module.ts` and `adminActionLog.ts`, no errors; `npx prisma migrate diff` from the migrated test database to `schema.prisma`, empty.

**The full API suite and the full e2e suite were not run.** They are left to QA (R113).

## 11. Not done

- `docs/project-status-log.md` was not updated: the brief limits docs to this report and the R117 row. It needs a line for R117 (and R116's is also missing).
- The Decision Log has no entry for the four new columns or the choices in section 8.
- No UI (R118b admin screens, R119 player pages).
