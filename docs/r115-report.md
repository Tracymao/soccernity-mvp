# R115 report: Competition umbrella, part 1 (B-100 / B-052)

Branch `dev/r115-competition-backend`, 2026-11-30. Backend only, apart from nine label lines in `apps/admin` (section 8). Built against the founder decisions in the brief, since recorded as Decision Log #661 (merged while this was being built, and matching the brief).

## 1. What was built

- Six tables and one migration, `20261205090000_add_competition`. It only creates; it alters and drops nothing. It has not been applied to any shared database.
- `modules/competition`: constants, pure rules, `CompetitionLifecycleService`.
- `modules/admin-competitions`: the admin API.

| Method and path | Roles | Purpose |
|---|---|---|
| `GET /admin/competitions?status=&type=&cursor=&limit=` | editor, moderator, superadmin | List, newest first, `{items, nextCursor}` |
| `GET /admin/competitions/:id` | editor, moderator, superadmin | Detail with fixtures and entry count |
| `POST /admin/competitions` | editor, superadmin | Create a draft |
| `PATCH /admin/competitions/:id` | editor, superadmin | Any field while draft; later closing dates after open |
| `POST /admin/competitions/:id/fixtures` `{matchIds}` | editor, superadmin | Attach while draft |
| `DELETE /admin/competitions/:id/fixtures/:matchId` | editor, superadmin | Detach while draft |
| `POST /admin/competitions/:id/open`, `/close`, `/cancel` | editor, superadmin | Transitions |

`matchId` is the Sports Hub's public match id (`MatchData.externalRef`). Every write that changes something adds an audit row (target type `competition`). A repeated open, close or cancel changes nothing and writes none. Score, judge and publish exist as service methods with no endpoint (R117).

These endpoints and tables are not in Build Plan Sections 3 and 4. The authority for them is #661; the Build Plan document was not edited.

Not built: player endpoints, scoring, points, notifications, schedulers, UI. None of them was needed.

### onDelete clauses in the generated SQL

| Foreign key | ON DELETE |
|---|---|
| `Competition.createdByAdminId` to `AdminUser` | **RESTRICT** |
| `CompetitionFixture.competitionId` | CASCADE |
| `CompetitionFixture.matchExternalRef` to `MatchData.externalRef` | **RESTRICT** |
| `CompetitionEntry.competitionId` | CASCADE |
| `CompetitionEntry.userId` | CASCADE |
| `CompetitionEntry.postId` | CASCADE |
| `CompetitionPrediction.entryId` | CASCADE |
| `CompetitionPrediction.fixtureId` | CASCADE |
| `CompetitionVote.competitionId` | CASCADE |
| `CompetitionVote.voterId` | CASCADE |
| `CompetitionVote.entryId` | CASCADE |

Both User foreign keys cascade. The two RESTRICTs are not User keys: an admin who created a competition, and a match a competition scores against, must not disappear underneath it.

## 2. What was read

| Subject | Where |
|---|---|
| Contest spec | `docs/contest-spec.md` sections 5 to 10 (voting at lines 117 to 126) |
| Entry | `contest.service.ts:261`; guards `contest.controller.ts:87-98` |
| Eligibility | `contest-eligibility.ts:17-21` |
| Voting | `contest-voting.service.ts:51, 113, 165, 192, 210` |
| Ranking and tie-break | `contest-ranking.util.ts:102, 186, 272` |
| Removal and restore | `contest-removal.rules.ts:22, 58, 74, 150`; `contest-entry-removal.util.ts:150, 233, 248, 320` |
| Removed entries decisions | #488 and #495 |
| Points ledger | `points.constants.ts:50-57`; `points.util.ts:56`; `schema.prisma:2787` (`@@unique([source, refId, userId])`); refId is the round id weekly and the cycle id monthly (`contest-lifecycle.service.ts:264, 398`) |
| Fixtures | `MatchData`, `schema.prisma:2265`; kickoff `kickoffTime`; status `finished`, `postponed`, `cancelled` (`sports.constants.ts:28`) |
| Admin roles | `admin-roles.guard.ts:40` (a route naming no role is let through, so every route here names its roles) |
| Admin stubs | `CreateCompetitionPage.tsx`, `CompetitionCreatedPage.tsx` |
| Account deletion | `account-deletion-sweep.service.ts:252, 324, 329, 438`; `anonymized-row-purge.references.ts`; #44, #341 |
| Decisions | #44, #72, #73, #385, #392, #488, #495, #661 |

## 3. Contest rules to reuse in R116 and R117

- **Who may vote and count.** `{accountStatus: 'active', verificationStatus: 'verified', OR: [{isMinor: false}, {guardian: {is: {consentStatus: 'confirmed'}}}]}`. Evaluated when a tally is taken, not when the vote is cast. Spec section 8: "ACCOUNTS WITH RESTRICTIONS CANNOT VOTE". Vote routes carry `JwtAuthGuard, GuardianConsentGuard, EmailVerifiedGuard`; removing a vote drops `EmailVerifiedGuard`.
- **Who may enter.** Entry routes also carry `ProfileCompleteGuard`. The post must be the caller's own and not removed.
- **One vote.** "One vote per user per round. Entrants have one vote too and MAY vote for themselves." A second vote for the same entry is a no-op; for another entry it is 409 `contest_already_voted`.
- **Retract.** There is no separate retract window: a vote can be cast or removed at any time while voting is open, and not after. The row is deleted and a `retract` event is kept.
- **Tie-break.** Vote count, then whoever reached that count first (time of the Nth current vote), then Phase 1 rank, then earlier submission, then entry id. Competition has no Phase 1, so that step drops out.
- **Minimum tally and "No winner".** Both belong to the week-4 final only. The minimum tally is an engagement total (likes and comments) that the admin sets; "No winner this month" is what happens when nobody reaches it. **Recommendation: apply neither to Commentary voting.** #661 and the brief give no field for a minimum, and the weekly Contest vote, which is the closest match, has none. With no votes at all, rank by earlier submission would still pay 500 points, so R117 should require at least one vote to place (a new rule: founder to confirm).
- **Too few entries.** The weekly Contest forfeits a week with fewer than 3 entries. #661 states no such rule for competitions. Not assumed; founder to say.
- **Removal.** A removed entry is one whose post has `removedByModerationAt`. It leaves the ranking and the tally. While voting is open its votes are freed, and come back on a restore only if the voter has not used the slot since (`votesToRestore`). After the lock, votes are not changed: ranks and placement points are recomputed, the next entry is promoted, and a restore reverses it. Ledger rows are revoked, never deleted. Only a first-time winner is notified.
- **Removed entry and the limit.** It keeps its slot. `nextEntrySequence` counts it.

## 4. Where code and decisions disagree

1. **Account deletion (needs a founder answer before R116).** #661 item 7 says deletion cascades to entries. The product does not delete the User row: it anonymises it and keeps posts and contest entries (#341). The cascade key is in place, but the anonymiser was not changed, so competition entries and votes survive anonymisation exactly as Contest ones do, and block the later purge. If entries must go, the anonymiser has to delete them, and R117 has to say what happens to published ranks.
2. **One ledger row, several entries (needs a founder answer before R117).** The ledger is unique on source, refId and user. With refId = competition id, a player whose two entries rank 1st and 2nd can be paid only once. Either a player places once (best entry only), or refId includes the rank.
3. **Vote uniqueness.** The brief says "one vote per voter per entry as in the Contest". `ContestVote` is unique per voter per round (`@@unique([roundId, voterId])`). Built as one vote per voter per competition, following the code and "reuses the Contest voting rules exactly".
4. **"Removed state as in the Contest".** The Contest has no removed column; removal is read from the post. So `CompetitionEntry` has none. A Prediction entry has no post, so nothing can remove one today.
5. **A table the brief did not list.** `CompetitionVoteEvent` was added: restoring a removed entry's freed votes needs the event log, as in the Contest.
6. **Placement points.** #385 and contest-spec 9d say 500 / 300 / 150 are defaults an admin can override per competition (#393). #661 item 5 and the brief say fixed, no override. Built as fixed; neither earlier text is marked superseded.
7. **"Fixture".** The Prisma model `Fixture` is the grassroots one. Competition fixtures reference `MatchData`.
8. **Admin stubs.** Their banner still says competitions cannot be created. Their dates have no time of day; the API needs a time and an offset. They have no field for voting close, which Commentary needs.
9. **Data export.** It includes no Contest entries or votes, and so none for competitions. R116 should decide whether predictions, which are the player's own input, go in the export.

## 5. ASSUMED and defaults (all veto-able)

- **Type and mechanism.** The stub shows "Competition type" (a select, showing Prediction) and, in a "Scoring mechanism" section, "Mechanism" (a select, showing Accuracy-scored) plus "Custom scoring method". Built as: Prediction takes accuracy (default) or custom; Commentary takes community_vote (default) or custom. Accuracy on Commentary and community vote on Prediction are refused.
- Only a community-voted competition has `votingClosesAt`; a custom Commentary one has none.
- The default voting close is 72 hours after `closesAt`, so its London clock time moves by an hour across a clock change. A default value follows `closesAt` while draft; a chosen one stays.
- Only a Prediction competition has fixtures, and it needs 1 to 10 to open, custom mechanism included.
- Postponed, abandoned or cancelled fixtures are voided for everyone (R117 sets `voidedAt`; nothing does yet). The match statuses have no "abandoned" value, so R117 must check what the provider sends.
- Close is allowed before `closesAt`, as an explicit admin action. It does not rewrite `closesAt`; `closedAt` records when. R116 must refuse entries on status, not only on the date.
- Open is allowed before `opensAt`, and refused once `closesAt` has passed. Fixture kickoffs are checked against `opensAt` at attach and at draft edits, not again at open.
- `votingClosesAt` can be extended while open or closed, until voting ends.
- Cancel works from draft, open, closed, scored and judged. Nothing deletes a competition.
- Name at most 80 characters; brief and custom text at most 2,000.
- `leaderboardVisible` defaults to true, as the stub shows Public.
- Extra timestamps `openedAt`, `closedAt`, `resultsReadyAt`. `createdBy` is stored as `createdByAdminId`.
- Entry count excludes entries whose post a moderator removed.
- The audit row is written after the change, not in the same transaction, as the Contest admin does.
- Rows B-362 to B-364 (R118 to R120): the brief does not say what these PRs contain.

## 6. For later PRs

- **Commentary entry:** no reason found to differ from a Contest entry. A post goes through the existing upload, moderation and Checking pipeline (video limit 120 seconds, `post-media.config.ts:13`), then is submitted by id. R116 must decide whether competition posts are hidden from the normal feed, as Contest posts are during their month.
- **Predictions hidden until kickoff:** nothing exposes them yet.
- **Under-18s and predictions** are a counsel item (#661 item 4). R116 should not open predictions to them without an answer.
- **Report retention:** deleting a removed post cascades to its competition entry. R117 should check the retention sweep treats it as it treats a Contest entry.
- **Publish and points:** `publish()` changes status only. R117 must write points in the same transaction as the status change.

## 7. Tests

The full API suite and the full e2e suite were **not** run. They are left to QA (R113). Each file was run on its own, from `services/api`:

| Command | Passed |
|---|---|
| `npx jest --runInBand src/modules/competition/competition.rules.spec.ts` | 21 / 21 |
| `npx jest --runInBand src/modules/competition/competition-lifecycle.service.spec.ts` | 71 / 71 |
| `npx jest --runInBand src/modules/admin-competitions/admin-competitions.service.spec.ts` | 29 / 29 |
| `npx jest --runInBand src/modules/admin-competitions/admin-competitions.controller.http.spec.ts` | 68 / 68 |
| `npx jest --runInBand src/modules/account-deletion/anonymized-row-purge.references.spec.ts` | 64 / 64 |
| `npx jest --runInBand src/modules/account-deletion/anonymized-row-purge.service.spec.ts` | 81 / 81 |
| `npx jest --runInBand src/modules/admin-action-log/admin-action-log-read.controller.http.spec.ts` | 7 / 7 |
| `npx jest --runInBand src/modules/admin-action-log/admin-action-log-read.query.spec.ts` | 32 / 32 |
| `npx jest --runInBand src/modules/admin-action-log/admin-action-log-read.service.spec.ts` | 13 / 13 |
| `npx jest --runInBand src/modules/admin-action-log/admin-action-log.service.spec.ts` | 3 / 3 |
| `npx jest --config test/jest-e2e.config.js --runInBand --forceExit test/competition.e2e-spec.ts` | 4 / 4 |

The last one ran against throwaway Postgres 16 and Redis 7 containers. It replays the migration over seeded rows, checks the onDelete rules and unique keys, and drives the admin API on the real database.

Also:

- `npx tsc --noEmit -p tsconfig.json`: no errors.
- `npx eslint` on the two new module folders and the four changed source files: no errors. The whole-package lint was not run.
- `npx prisma migrate diff --from-url <test database> --to-schema-datamodel prisma/schema.prisma`: empty.

An earlier combined run was cut off when the session ended and its result was never recorded; the table above replaces it. `write-route-guards.spec.ts` was not rerun: it skips controllers whose file or folder is named `admin`, as these are.

## 8. Fix after the first CI run

CI failed on two tests in `apps/admin/src/api/actionLogKinds.test.ts`: the admin app keeps its own copy of the audit-log action keys, which must match the backend's, and the eight new `competition.*` keys were missing. This was not caught because only `services/api` tests were looked for.

The brief said not to touch `apps/admin`; the founder approved this one edit on 2026-11-30. `apps/admin/src/api/adminActionLog.ts` gains eight action labels and the target type label "Competition". A competition target is plain text in the audit log, as there is no competition screen yet.

Run from `apps/admin`, one file at a time:

| Command | Passed |
|---|---|
| `npx vitest run --no-file-parallelism src/api/actionLogKinds.test.ts` | 5 / 5 |
| `npx vitest run --no-file-parallelism src/pages/activity/auditLog.test.tsx` | 36 / 36 |

`npx tsc --noEmit -p tsconfig.json` and `npx eslint src/api/adminActionLog.ts`: no errors. The full admin suite was not run locally.

