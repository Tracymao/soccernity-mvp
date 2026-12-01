# R118b report: Competition umbrella, part 4b, admin results (B-100 / B-052)

Branch `dev/r118b-competition-admin-results`, 2026-12-01, from `origin/main` after PR #1029. `apps/admin`, one e2e spec and docs. `services/api`, `apps/web`, the Decision Log and the legal drafts are untouched.

**The full admin suite, the full e2e suite, the API tests and a full build were NOT run.**

## 1. For the founder: where the brief and the API differ

Every endpoint behaved as `docs/r117-report.md` section 2 says. Three things the brief asks for are not in that API, so they are not built:

1. **"Prediction entries need at least one pick to place" is not enforced.** An entry with no picks scores 0 and can still place and be paid if fewer than three players did better (`docs/r117-report.md` section 8, item 2; `competition-results.util.ts`, `placeableWhere`). The screens show the server's places and say nothing about picks. **This needs an API change before a Prediction competition is published for real, or a decision that the current behaviour is right.**
2. **Removed entries cannot be shown.** `GET /admin/competitions/:id/results` does not list them (r117 section 2), and no other admin route does. There is no struck-through row, no "Removed" tag and no test for one. They are never ranked because they never arrive. Showing them needs an API change.
3. **No post or picks summary in the score table.** The results response carries neither. An admin scoring a Custom competition sees player and club only, and has to find the entry elsewhere. **For a real Custom competition this is probably not usable; the response should carry the post (or picks) for each entry.**

## 2. What was read

- `docs/r117-report.md` (all), `docs/r118-report.md` (all), `docs/r119b-report.md` sections 3 and 6.
- API, read only: `admin-competitions` controller and DTOs; `competition-results.service.ts`, `.query.ts`, `.util.ts`; `competition-ranking.util.ts`; the lifecycle transitions; the global rate limits.
- Admin: the R118 manage page, API client, CSS and tests; Contest CSS and `useAsyncData`; `TwoFactorDialog`; the search skeleton.
- e2e: specs 70 to 72 and the helpers.

## 3. What was built

| Status | Editor and superadmin | Moderator |
|---|---|---|
| Closed, accuracy or community vote | "Waiting for scores" or "Voting is open until {London time}", entry count; Cancel as before | View |
| Closed, custom | Score table, Save scores, Mark results ready, Refresh, Cancel | Table as text, Refresh |
| Scored, Judged | Results preview, Publish results, Cancel, Refresh | Preview, Refresh |
| Published | Results and points paid | The same |
| Cancelled | Read-only, with the cancel time | The same |

Cancel is now offered on Scored and Judged, with "Nothing is paid and players are not notified of points."

## 4. Layout choices (for the Figma sync)

No Figma frames. R118's `ct-*` styles, tokens and dialog; new rules are `cp-` only, in `competitions.css`. No new colour, font or animation.

1. The new card sits between the summary card and Details.
2. Publish results (primary) joins Cancel competition (outline) in the title row, where R118 put Open and Close.
3. Mark results ready sits with Save scores under the score table.
4. Card head: title, "{n} of {m} scored" (score table), small Refresh.
5. Score table: Player, Club, Score. 50 rows to a page, Previous and Next. Typed values survive paging.
6. All entries are loaded before the count and Mark results ready are shown (50 a request).
7. Each batch has its own line under the table: "Saved" or the API's message. A failed batch keeps its typed values.
8. Results table: Rank, Player, Club, Accuracy or Votes (neither for Custom), Score, Eligible to place (preview only), Points or Points paid. The three placings have the green tint and bold "+500", "+300", "+150". Longer lists use "Load more".
9. "Eligible to place" is "No" when the API gives no rank. Published drops the column.
10. Loading skeleton: three static grey bars. Errors use the alert callout with "Retry".
11. Publish is disabled until the preview has loaded without error.
12. Publish and cancel confirms reuse the R118 dialog; Publish lists the winners as a numbered list.

## 5. Strings added

All inline in the components. No existing string was reworded.

- **Waiting:** "Waiting for scores" · "Voting is open until {time}" · "Entries: {n}. There is nothing to do here."
- **Scores:** "Scores" · "{n} of {m} scored" · "Refresh" · "Whole numbers from 0 to 1,000,000. A saved score can be changed, not cleared." · "Player" · "Club" · "Score" · "Score for {player}" · "Not scored" · "A score cannot be cleared." · "Whole number, 0 to 1,000,000." · "Previous" · "Next" · "Page {n} of {m}" · "Save scores" · "Saving…" · "{n} unsaved" · "Batch {n} ({k} scores): Saved" · "Batch {n} ({k} scores) not saved: {message}" · "Couldn’t save. Please try again." · "Mark results ready"
- **Results:** "Results preview" · "Results" · "Publishing works the places out again from the frozen scores, so they can differ from this preview if an account or entry has changed." · "Rank" · "Accuracy" · "Votes" · "Eligible to place" · "Points" · "Points paid" · "Yes" · "No" · "Nobody can place. Publishing pays no points." · "Nobody placed. No points were paid." · "Only {n} of 3 places can be filled." · "Only {n} of 3 places were filled." · "An entry without a rank takes no place. A player places once, with their best entry." · "Load more"
- **States:** "Loading entries" (screen reader) · "No entries" · "Retry" · "Couldn’t load the entries."
- **Dialogs:** "Mark results ready?" / "Scores become read-only. Nothing is published and no points are paid yet." · "Publish results?" / "This adds these points to their accounts and sends notifications to players. It cannot be undone." · with no winners: "Nobody can place, so no points are added. Notifications are still sent to players. It cannot be undone." · cancel on Scored or Judged adds "Nothing is paid and players are not notified of points." · "Winners" (list label)
- **Messages:** "Results marked ready." · "Published {time}." · "Publish results"

## 6. Choices made, open to veto

- A Custom competition with no entries can be marked ready (the API allows it); otherwise Cancel is the only way out.
- "Who was paid what" on Published is the rank and fixed points the results endpoint returns now, not a ledger read. A winner removed after publish is not listed.
- The waiting line does not refresh itself; a page reload shows the new status.
- Unsaved scores are lost without a warning if the admin leaves the page.

## 7. Tests

From `apps/admin`, one file at a time, `npx vitest run --no-file-parallelism <file>`:

| File | Passed |
|---|---|
| `src/pages/competitions/CompetitionResults.test.tsx` (new) | 16 / 16 |
| `src/pages/competitions/CompetitionManagePage.test.tsx` (edited) | 21 / 21 |
| `src/noDeveloperNotes.test.ts` | 2 / 2 |

In the edited file, the "read-only" case for Scored and Judged was removed (no longer true); the new file covers both.

- `npx tsc --noEmit -p tsconfig.json` in `apps/admin`: no errors.
- `npx eslint src/api/competitions.ts src/pages/competitions` in `apps/admin`: no errors.
- `npx tsc --noEmit -p tsconfig.json` in `e2e`: no errors in spec 73.

From `e2e`, against the local Docker Postgres (scratch database `soccernity_qa`) and Redis:

```
SPORTS_DATA_API_KEY= SPORTS_DATA_BASE_URL=http://127.0.0.1:9 npx playwright test 73-r118b
```

1 / 1 passed. The spec creates and opens a Custom Commentary competition, enters four players through the player API (their text posts are seeded rows), closes, scores, marks ready and publishes, checks the three ledger rows, and checks the moderator view at Closed, Judged and Published.

Spec 70 (R118) was not re-run.

## 8. Screenshots

`docs/r118b-screens/`, desktop 1440 wide, QA data only: score entry (01), moderator closed (02), mark-ready confirm (03), preview (04), moderator preview (05), cancel confirm (06), publish confirm (07), published (08), moderator published (09).

## 9. Not done

- `docs/project-status-log.md` was not updated (the brief limits docs to this report and the register). It needs a line for R118b.
- The Decision Log has no entry for the 2026-12-01 Cancel decision; the docx was not to be edited here.
