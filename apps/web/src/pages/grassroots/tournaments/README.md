# Grassroots tournaments, web pages

Pages for the tournament feature in `apps/web`. The older pages (list, one tournament, enter a team, entries, players, guardian
and player consent) are described in the headers of their own files and in `services/api/src/modules/tournaments/README.md`.
This note covers the TRN-4D additions: fixtures, results, tables, the bracket, one match, and the manager's fixtures,
team sheet and result report. Frames: section "TOURNAMENT (phase 4)" in Soccernity-MVP, TRN-4C items 13 to 18.

## Routes (all in `app/router.tsx`)

| Route | Page | Who |
| --- | --- | --- |
| `/grassroots/tournaments/:id/fixtures` | `TournamentMatchesPage mode="fixtures"` | public |
| `/grassroots/tournaments/:id/results` | `TournamentMatchesPage mode="results"` (asks for `status=finished`) | public |
| `/grassroots/tournaments/:id/tables` | `TournamentStagePage kind="tables"` | public |
| `/grassroots/tournaments/:id/bracket` | `TournamentStagePage kind="bracket"` | public |
| `/grassroots/tournaments/:id/matches/:matchId` | `TournamentMatchPage` | public |

The manager screens are not routes. `MyEntriesSection` mounts `EntryMatchesPanel` under each approved entry: tabs
**Players** (the TRN-3C panel, unchanged and first), **Fixtures** and **Team sheet**. A fixture with a result opens
`ResultReport`; one without opens `TeamSheetEditor`.

## API used (`src/api/tournamentMatches.ts`)

Public, no token: `GET /public/tournaments/:id/matches`, `.../matches/:matchId`, `.../stages/:stageId/standings`,
`.../stages/:stageId/bracket`. Manager, bearer token: `GET /teams/:teamId/tournament-entries/:entryId/matches`, `GET` and `PUT`
`.../matches/:matchId/team-sheet`, `POST .../matches/:matchId/dispute`.

Every parser copies only the fields it names, so a person field the API might add later never reaches a page.

## Rules the pages follow

- **Times** are shown in the tournament's own IANA zone (`matchTime.ts`, `Intl.DateTimeFormat` with an explicit `timeZone`),
  never the browser's. Days are grouped in that zone.
- **Names.** A match is two teams and a place. Scorers and team sheets are drawn only when the match response carries them
  (the API does that only when the tournament shows player names and the match has a result), as usernames. With names off
  nothing is drawn for them, not even an empty card.
- **Status words** are the public four: scheduled, postponed, cancelled, finished (shown "Result in"). "Disputed" and
  "confirmed" never reach these pages.
- **The browser computes nothing**: no pairing, no bye, no winner, no table position, no points. Standings and the bracket are
  drawn as sent; the points line under the tables is the stage's own `pointsWin`, `pointsDraw` and `pointsLoss`.
- **Refusals** (a closed team sheet, a 409 on a report, a stage with no table) are the server's own sentences.
- **Nothing is kept in browser storage.** A report's note lives in component state until it is sent.

## API gap: the public tournament read has no stage ids

`GET /public/tournaments/:id` returns each stage as `{ name, status }`. Standings and bracket are read by stage id, so the
**Tables** and **Bracket** tabs are not drawn (`stagesWithId` in `TournamentTabs.tsx` is empty), and those two URLs say the
page is not available. The components, the pages and their specs are built and tested with fixtures. The fix is one line in
`services/api/src/modules/tournaments/public-tournaments.service.ts`: add `id: true` to the stage `select` and `id: s.id` to
the mapping in `shape()`. The tabs then appear with no change in the web app (`api/tournaments.ts` already takes an optional
`stages[].id`).

## Differences from the frames (the API does not return the data)

The main ones: no "of N allowed" on the team sheet (no maximum is returned,
so the count reads "N picked" and the over-limit state is the server's refusal); no time-left or reported-at on a report;
"Result in" for every finished match, never "Final"; no shirt numbers or "Scorer not recorded" on public pages; no "Bye" card
or "goes through" shading.

## Specs

`TeamSheetAndDispute.test.tsx`, `PublicMatchPages.test.tsx`, `BracketAndStandings.test.tsx` and `../../../api/tournamentMatches.test.ts`;
fixtures in `matchTestData.ts` (invented teams, zones and counts; fields of 4, 5, 8, 13; tables of 3, 8, 20 teams; 2 and 6
groups; points 3/1/0 and 2/1/0).
