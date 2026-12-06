# Grassroots pages

Pages under `/grassroots`. The Grassroots landing page, team pages and the My teams area live in
`apps/web/src/pages/GrassrootsPage.tsx` and its neighbours; this folder holds the pages that have their own sub-folder.

## Tournaments (TRN-2C)

`tournaments/` is the tournament shell: a tournament is a container with areas, stages and team entries, built on the
TRN-2A API (`services/api/src/modules/tournaments/README.md`) and drawn in the Figma section `TOURNAMENT (phase 2)`
(TRN-2B, `docs/figma-tournament-shell-report.md`). No clearance, fixtures, results or `running` / `finished` routes exist
yet; the pages read those statuses but nothing in phase 2 writes them.

| Route | Page | Who |
|---|---|---|
| `/grassroots/tournaments` | `TournamentsListPage` | public |
| `/grassroots/tournaments/:id` | `TournamentPage` | public |
| `/grassroots/tournaments/:id/areas/:areaId` | `TournamentAreaPage` | public; "Enter your team" only for a signed-in visitor while registration is open |
| `/grassroots/tournaments/:id/enter` | `EnterTeamPage` | signed-in adult organiser |
| My entries (a section of `/grassroots`, id `my-entries`) | `MyEntriesSection` | signed-in organiser |

Rules these pages keep:

- **Nothing is hard-coded to a place, a count or a format.** The word for an area ("Area", "County", "Local
  government") is the tournament's own `areaLabel`, one string. The API stores no plural, so no copy may need one;
  running text uses the label in lower case. Area counts, stage names, the age limit and the start date all come from
  the API. The specs run a tournament of 3 areas and one of 20 (`testData.ts`), and one of 30 covers the
  search box (it appears above `SEARCH_ABOVE` = 24 areas).
- **No person is shown.** A team is its name and city. The only person field the API returns anywhere on these
  pages is the organiser's own entries; no organiser, member, age or user id is rendered, and the client types do not
  declare any.
- **The server's refusals are shown as it words them.** Entering a team answers every "you may not enter" case with
  one plain 403; the page never rewrites it.
- Public reads send no token (`src/api/tournaments.ts`). The three organiser calls send the signed-in bearer token.
- Each page uses the local `LoadState` pattern (`loading`, `loaded`, `error`, `not-found`) and the `grassroots-*`
  classes and `--sn-*` tokens. No new colour, no animation, 44px targets, 12px minimum text.
- The static segment `grassroots/tournaments` outranks `grassroots/:teamId` in the router, so a team id can never
  shadow it.

The Admin Console side (a top-level Tournaments tab) is in `apps/admin/src/pages/tournaments/`.
