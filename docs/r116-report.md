# R116 report: Competition umbrella, part 2, the player API (B-100 / B-052)

Branch `dev/r116-competition-player-api`, 2026-12-01. `services/api` only, plus this report and the R116 row of the build register. No schema change, no migration. Points, scoring, notifications, schedulers and UI are not built (R117, R119).

**The full API suite and the full e2e suite were NOT run.** Only the files in section 7 were run.

## 1. Endpoints

All are new. None is in Build Plan Section 4; the authority is Decision Log #661 and the founder's R116 brief.

| Method and path | Guards (after `JwtAuthGuard`) | Notes |
|---|---|---|
| `GET /competitions?section=&cursor=&limit=` | none | `open`, `voting`, `past`, each `{items, nextCursor}`. A cursor needs its `section`. Default page 20, maximum 50 |
| `GET /competitions/:id` | none | Brief, mechanism, fixtures, own entries and predictions, `canEnter`, `cannotEnterReason`, `notEligibleBecause`, `callerVote` |
| `GET /competitions/:id/entries` | none | Commentary only (404 for Prediction). Paged, oldest first |
| `POST /competitions/:id/entries` | consent, verified email, complete profile | 201. Prediction: empty body. Commentary: `{postId}` |
| `PUT /competitions/:id/entries/:entryId/predictions/:matchId` | consent, verified email, complete profile | `{homeGoals, awayGoals}`, integers 0 to 99 |
| `POST /competitions/:id/votes` `{entryId}` | consent, verified email | 200 |
| `DELETE /competitions/:id/votes/:entryId` | consent | Idempotent |

Guards were copied route type for route type from `contest.controller.ts` (reads, entry, vote, un-vote). `write-route-guards.spec.ts` now pins the four write routes.

**Limits.** The Contest controller sets no route-level rate limit, so none is set here. The global limits apply: 120 requests a minute per user, and 30 writes a minute.

**Eligibility.** `competition-player/competition-eligibility.ts`. The service checks it again for entries and predictions (including `accountStatus`). The age rule is `competitionAgeAllows()` in that file and returns true for both types.

**`cannotEnterReason`**: `not_eligible` (with `notEligibleBecause`: `account_restricted`, `guardian_consent_pending`, `email_not_verified`, `profile_incomplete`, `age`), then `not_open_yet`, `closed`, `limit_reached`.

**Error codes**: `competition_not_found`, `competition_not_open_yet`, `competition_entries_closed`, `competition_entry_limit_reached`, `competition_not_eligible`, `competition_post_required`, `competition_post_not_allowed`, `competition_post_not_found`, `competition_post_not_yours`, `competition_post_already_entered`, `competition_post_not_eligible`, `competition_entry_not_found`, `competition_not_a_prediction`, `competition_fixture_not_found`, `competition_fixture_voided`, `competition_prediction_locked`, `competition_predictions_closed`, `competition_voting_not_available`, `competition_voting_not_open`, `competition_voting_closed`, `competition_already_voted`, `competition_entry_not_votable`, `competition_entries_not_available`, `competition_cursor_needs_section`.

**Hidden predictions.** No endpoint returns another player's prediction. Every prediction read goes through an entry filtered by the caller's id. Someone else's entry id is a 404.

## 2. Feed visibility: what was mirrored

The Contest holds a post out of the Community feed with `Post.communityFeedFrom`, a timestamp set when the post is made and applied only by `GET /posts/feed` (`feed.service.ts`, `inCommunityFeed`).

A competition has no known release time: publication and cancellation happen when an admin does them, and dates can be extended. So the same gate now also holds back a post that is a competition entry unless the competition is `published` or `cancelled`. It is derived from the status at read time (`competition/competition-visibility.filters.ts`), with no stored column to keep in step.

As with the Contest, only the Community feed (and the public Talents page, which also holds Contest entries back) omits it. The post is still visible on the author's profile, in search, in a club or Bants room feed if posted there, and by direct link.

**This depends on R117.** There is no publish endpoint yet. A Commentary entry stays out of the feed until R117 ships publishing, or the competition is cancelled.

## 3. Read first: where things are

| Subject | Where |
|---|---|
| R115 report | `docs/r115-report.md`, all sections |
| Decisions | #661, #660, #488, #495, #44, #341 |
| Contest entry | `contest.service.ts:261` (`submitEntry`), guards `contest.controller.ts` |
| Contest entry list | `contest.service.ts:415` (`listRoundEntries`) |
| Contest voting | `contest-voting.service.ts:51` (cast), `:113` (retract) |
| Contest removal | `contest-entry-removal.util.ts:90`, `:233` (release), `:248` (restore); `contest-removal.rules.ts:58`, `:74` |
| Feed visibility | `contest.service.ts:377-378`; `feed.service.ts:189`, `:206` |
| Private profiles | `users/profile-visibility.util.ts` |
| Anonymiser | `account-deletion-sweep.service.ts:438`; `anonymized-row-purge.references.ts` |
| Data export | `data-export-file.builder.ts` |

## 4. Where code and decisions disagree

1. **Contest feed hiding.** The brief says Contest posts are hidden during their month. In the code only the week-4 final entry is. Weekly entries are ordinary feed posts. Built as the brief says.
2. **Vote counts.** The brief asks that counts are not revealed while voting is open, "as the Contest does". The Contest does reveal them: its entry list and vote responses carry `voteCount`. Built as the brief says: no response carries a count.
3. **Video.** #661 item 3 says the video is optional. A text-only post is accepted; the 120-second limit is the existing pipeline's.
4. **Three sections leave a gap.** A competition that is Closed with no voting (every Prediction), past `votingClosesAt`, Scored or Judged is in none of `open`, `voting` or `past`. It is still readable by id. R119 needs a way to find it, most of all because predictions can still be edited then (section 5, item 1). Founder to say whether to add a section.
5. **A removed entry keeps its slot, until its author deletes the post.** From reading the code, not tested: `DELETE /posts/:id` also deletes a moderator-removed post (`feed.service.ts:1398`), which cascades the entry and returns the slot. The Contest has the same gap.
6. **Entry files.** The Contest refuses removal of an entry's media file (`post-media.service.ts:432`). Competition entries have no such block. Not in the brief; recommended for a later PR.
7. **Baseline points on removal.** The Contest revokes the like and comment points of a removed entry's post (`contest-entry-removal.util.ts:120`). Not done for competition entries, since points are R117.
8. **The Contest does not refuse a competition entry.** Here a Contest entry is refused. `POST /contest/entries` was not changed, so the same post can be entered the other way round.

## 5. ASSUMED (all veto-able)

1. A prediction can be created or changed until its kickoff even after entries have closed (status Open or Closed). New entries cannot be made. If closing should also freeze predictions, it is one line: `predictionsAcceptedInStatus`.
2. "Earlier submission wins" uses the entry's last real prediction change: `CompetitionEntry.submittedAt` moves with it. Sending the same score again moves nothing. R117 can read `submittedAt` directly.
3. **Privacy.** A competition entry's post is exempt from the "Public profile" toggle, as a Contest entry and a Bants post are. Without this, a private adult's entry could not be seen or voted on by non-followers. Under-18 profiles are already effectively public.
4. A post stays out of the feed after voting ends and while Judged, until publication.
5. An unpublished entry is also kept off the public Talents page.
6. Any of the player's own posts can be entered, however old, including one whose media is still being checked. A post with a rejected file is refused.
7. The Commentary entry list is available in every player-visible status, including while Open, as the Contest shows entries in Phase 1.
8. Ranks and scores are returned only once Published. With the leaderboard set to private, a player sees only their own rank.
9. `myEntryCount` counts every slot used, a removed entry included. `entryCount` excludes removed ones.
10. Section order: open by closing date, voting by voting close, past newest first.
11. Vote history rows by an anonymised user are deleted with the votes (otherwise they would block the later purge).
12. A report-held account that is minimised, not anonymised, keeps its entries and votes.
13. The export carries score and rank only when Published. Votes are not exported (the brief lists none). The export format version stays 1: the new key is an addition.
14. As in the Contest, a block does not stop a vote by entry id, and who counts is decided at the tally (R117).

## 6. What a viewer sees after an account is anonymised

On a Published competition:

- The entry is gone from the entry list, and `entryCount` is one lower.
- Other ranks are not recomputed, so there is a gap (for example 2 and 3 with no 1).
- Predictions and votes by that person are gone. Votes others cast on their entry are gone too, so a live recount would no longer match the published order. R117 should show stored ranks.
- The post survives as "[deleted user]" with its uploaded media removed, as every post does (#341). Once its entry is gone it is an ordinary post.
- Points ledger rows stay.

## 7. Tests

From `services/api`. Unit and HTTP files, each as `npx jest --runInBand --runTestsByPath <file>`:

| File (under `src/`) | Passed |
|---|---|
| `modules/competition-player/competition-player.rules.spec.ts` (new) | 28 |
| `modules/competition-player/competition-player.service.spec.ts` (new) | 44 |
| `modules/competition-player/competition-voting.service.spec.ts` (new) | 20 |
| `modules/competition-player/competition-player.controller.http.spec.ts` (new) | 58 |
| `modules/competition/competition-removal.util.spec.ts` (new) | 8 |
| `modules/competition/competition-visibility.filters.spec.ts` (new) | 3 |
| `modules/competition/competition.rules.spec.ts` | 21 |
| `modules/competition/competition-lifecycle.service.spec.ts` | 71 |
| `modules/admin-competitions/admin-competitions.service.spec.ts` | 29 |
| `modules/admin-competitions/admin-competitions.controller.http.spec.ts` | 68 |
| `write-route-guards.spec.ts` | 61 |
| `rate-limit/global-rate-limit.coverage.spec.ts` | 12 |
| `modules/feed/feed.service.spec.ts` | 154 |
| `modules/feed/feed.controller.http.spec.ts` | 51 |
| `modules/feed/feed.service.content-removal.spec.ts` | 5 |
| `modules/feed/feed.service.media-sensitive.spec.ts` | 10 |
| `modules/feed/saved-posts.controller.http.spec.ts` | 4 |
| `modules/users/profile-visibility.util.spec.ts` | 10 |
| `modules/users/users.service.profile-visibility.spec.ts` | 22 |
| `modules/public-talents/public-talents.service.spec.ts` | 22 |
| `modules/moderation/content-removal.util.spec.ts` | 19 |
| `modules/moderation/moderation.content-removal.spec.ts` | 20 |
| `modules/moderation/moderation.service.spec.ts` | 130 |
| `modules/moderation/moderation-guardian-notice.spec.ts` | 14 |
| `modules/moderation/moderation.staff-appeal.spec.ts` | 22 |
| `modules/moderation/admin-moderation.controller.http.spec.ts` | 28 |
| `modules/account-deletion/account-deletion-sweep.service.spec.ts` | 58 |
| `modules/account-deletion/anonymized-row-purge.references.spec.ts` | 64 |
| `modules/account-deletion/anonymized-row-purge.service.spec.ts` | 81 |
| `modules/data-export/data-export-file.builder.spec.ts` | 13 |
| `modules/data-export/data-export.service.spec.ts` | 23 |
| `modules/data-export/data-export.controller.http.spec.ts` | 9 |
| `modules/data-export/data-export-sweep.service.spec.ts` | 7 |

33 files, 1,189 tests, all passed.

E2E, against throwaway Postgres 16 and Redis 7 containers, each as `npx jest --config test/jest-e2e.config.js --runInBand --forceExit test/<file>`:

| File (under `test/`) | Passed |
|---|---|
| `competition-player.e2e-spec.ts` (new) | 2 |
| `competition.e2e-spec.ts` | 4 |
| `account-deletion-sweep.e2e-spec.ts` | 28 |
| `anonymized-row-purge.e2e-spec.ts` | 25 |
| `data-export.e2e-spec.ts` | 16 |
| `content-removal.e2e-spec.ts` | 15 |
| `feed-pagination-ordering.e2e-spec.ts` | 5 |
| `profile-visibility.e2e-spec.ts` | 33 |

Also: `npx tsc --noEmit -p tsconfig.json`, no errors. `npx eslint` on the touched module folders, `app.module.ts` and `write-route-guards.spec.ts`, no errors (one existing warning in `modules/users/test-username-policy.ts`). Nothing under `apps/` was edited. The e2e moderator removal calls `applyContentRemoval` and `restoreContentRemoval` directly, not the admin HTTP route, and publication calls the lifecycle service, which has no endpoint.

**The full API suite and the full e2e suite were not run.** They are left to QA (R113).

## 8. For later PRs

- **R117, stale match data.** The lock reads `MatchData.kickoffTime` and `status`, which are only as fresh as the last sports refresh. If a match is brought forward and the row is not refreshed, a prediction could be accepted after the real kickoff.
- **R117, voiding.** Nothing sets `voidedAt` yet. A postponed match is refused by its status; if it returns to `scheduled` with a new date and was not voided, predictions open again.
- **R117, closing.** There is no scheduler, so a competition past `closesAt` stays Open (entries refused) and voting does not start until an admin closes it.
- **R117, removal after voting closes.** Votes freed during voting and not restored in time stay released. Recompute is not built.
- **R119.** `apps/web` was not changed. Any text there describing what "Download my data" contains should now mention competition entries.
- `docs/project-status-log.md` was not updated: the brief limited the docs change to the R116 register row.
