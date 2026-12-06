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
- **Both public lists page with "Show more"** (TRN-2D3, Decision Log #762). The Tournaments list asks for 24 and an
  area's team list for 50 (`TOURNAMENTS_PAGE_SIZE`, `AREA_TEAMS_PAGE_SIZE`: display choices, not rules) and reads on
  with the `nextCursor` the API answered. Rows stay on screen while the next page loads or fails; the end line shows
  only after at least one Show more. The area page's count is the tournament page's approved count while more
  remain, because the teams route has no total.
- Public reads send no token (`src/api/tournaments.ts`). The three organiser calls send the signed-in bearer token.
- Each page uses the local `LoadState` pattern (`loading`, `loaded`, `error`, `not-found`) and the `grassroots-*`
  classes and `--sn-*` tokens. No new colour, no animation, 44px targets, 12px minimum text.
- The static segment `grassroots/tournaments` outranks `grassroots/:teamId` in the router, so a team id can never
  shadow it.

The Admin Console side (a top-level Tournaments tab, with the Areas and Stages panels and the Organiser column added in
TRN-2D3) is in `apps/admin/src/pages/tournaments/`. The Organiser column is admin-only; nothing on these web pages shows
a person other than the signed-in organiser's own name.

## Tournament players and clearance (TRN-3C)

Built on the TRN-3A API (`services/api/src/modules/tournaments/README.md`) and drawn in the Figma section
`TOURNAMENT (phase 3)` (TRN-3B, `docs/figma-tournament-player-clearance-report.md`). The client is
`src/api/tournamentPlayers.ts`; the pages are in `tournaments/`.

| Route | Page | Who |
|---|---|---|
| Under each approved entry in My entries | `TournamentPlayersPanel` | signed-in organiser |
| `/grassroots/tournaments/entries/:entryId/players/add` | `AddTournamentPlayersPage` | signed-in organiser |
| `/grassroots/my-tournaments` | `MyTournamentsPage` | signed-in player |
| `/grassroots/my-tournaments/:playerId/age-proof` | `AgeProofPage` | signed-in player |
| `/grassroots/my-tournaments/:playerId/consent` | `AdultConsentPage` | signed-in adult player |
| `/guardian-consent/tournament?token=` | `GuardianTournamentConsentPage` | public (no sign-in) |
| `/guardian-consent/tournament/withdraw?token=` | `GuardianTournamentWithdrawPage` | public (no sign-in) |
| Show squad on an area team row | `TournamentAreaPage` (`TeamRow`) | public, only when the API says `playersShown` |

Rules these pages keep:

- **No age and no eligibility date is computed in the browser.** "Born on or after" is the API's `bornOnOrAfter`, formatted
  as a day. The manager is never told who is a minor; the optional guardian phone is on every roster row, the same on
  each, and the API ignores it for an adult. Nothing is hard-coded to a place, a count, a maximum age or "Under-18".
- **Clients copy only the fields they name** (`tournamentPlayers.ts`, `getPublicAreaTeams`), so an unexpected person
  field in a response is never rendered. The squad draws usernames only.
- **The server's refusals are shown as it words them** (the one 403 on Add, the rate limit on resend, the 409 on a
  finished tournament). A refusal on a child or guardian screen is drawn with the pending-copy tag after it.
- **Opening a guardian link changes nothing.** The approve page reads the request on open; only a button POSTs. The
  withdraw page also reads on open (TRN-3D3: `GET /public/tournament-consent/withdraw?token=`, `cache: "no-store"`, no
  Authorization header) to name the tournament, the team and the child's username; only the "Withdraw approval" button
  POSTs. The read cannot say "already withdrawn" (the link is dead once used), so an unknown, used or replaced link on open
  is the one "can't be used" state, and "Consent was already withdrawn." appears only when a press is answered 404 after a
  good read. The token is never put in storage, analytics, the page title or the page text (Decision Log #793).
- **The age-proof document is never kept.** The upload page holds the file in memory until it is sent or removed: no
  preview, no object URL, no storage of any kind. Its hint says any legal document that shows the player's name and date
  of birth is accepted (a passport, a birth certificate or a school ID), as decided on 2026-12-06 (#794); there is no
  document-type picker. A guardian has no upload page, so there is no second hint.
- **No draft-copy tag.** The tag `[COPY PENDING LEGAL REVIEW]` was cleared from every phase 3 string by founder decision
  (TRN-3D1); the legal drafts and the per-country counsel check for a new tournament country are tracked separately in
  the build register. The API's own consent statements and rejection sentences are drawn as the server words them.
- Where the API differs from a frame the page follows the API: no Decline for an adult (no route), no "Added" status.
  Decision Log #766 to #771. The Withdraw page now names the child through the TRN-3D1 read route (#793).

