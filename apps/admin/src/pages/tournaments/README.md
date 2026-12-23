# Tournaments (Admin Console)

Pages under `/tournaments`, built on the TRN-2A and TRN-3A admin APIs (`services/api/src/modules/tournaments/README.md`).
A top-level Tournaments tab in the shell; the Age proofs tab is a tab row inside this content, so the shell is untouched.

| Route | Page | Roles |
|---|---|---|
| `/tournaments` | `TournamentListPage` | editor, moderator, superadmin (an editor or superadmin also creates) |
| `/tournaments/new` | `CreateTournamentPage` | editor, superadmin |
| `/tournaments/:id` | `TournamentDetailPage` (Areas, Stages, and for a superadmin `ShowPlayerNamesPanel`) | all three; editor and superadmin act |
| `/tournaments/:id/entries` | `TournamentEntriesPage` | all three; editor and superadmin decide |
| `/tournaments/:id/entries/:entryId/players` | `EntryPlayersPage` (TRN-3C) | editor, moderator, superadmin (read only) |
| `/tournaments/age-proofs` | `AgeProofsQueuePage` (TRN-3C) | moderator, superadmin |
| `/tournaments/age-proofs/:playerId` | `AgeProofReviewPage` (TRN-3C) | moderator, superadmin |

TRN-3C rules:

- **Who sees what.** An editor has no Age proofs tab and no route to the queue or Review: both pages show the same
  "not allowed" card the other role-gated pages show (`AddRolePage`), and make no request. Only a superadmin sees the Show
  player names panel; for anyone else it is not drawn. Hidden controls are not drawn, not disabled.
- **The document.** Review loads it through `GET /admin/tournaments/age-proofs/:playerId/file` with the bearer header
  (`adminFetchBlob`, `cache: "no-store"`), never from a stored URL. It is shown from an object URL that the page revokes
  on leaving, when the player changes and before a retry. Nothing goes to `localStorage` or `sessionStorage`, and there
  is no service worker. Photos only (JPEG, PNG, WebP; TRN-4N): no frame is ever rendered. A proof stored as a PDF before TRN-4N is not fetched or opened; the page says it cannot be approved and Reject stays on.
- **People.** The account's date of birth is shown beside the document on Review and nowhere else. Review also shows a
  "Name on the account" row (the name as the account holder typed it, with the hint "Check it matches the document.").
  It comes from `accountName` on the detail route only (TRN-3D1); a list never carries it. The name is drawn in that
  one row and goes nowhere else: not a log line, a URL, the page title, an error message or any browser storage. Players
  on an entry shows a username and a status and nothing else. Every parser copies only the fields it names.
- **Report suspected illegal imagery (TRN-3D3, Decision Log #791).** A secondary button on Review opens the media-review
  `SetAsideDialog` (shared, not copied: it takes optional props for the title, effect lines, reason bounds and how a
  refusal reads, and its defaults leave the media-review page unchanged). The reason is required, 1 to 500 characters.
  `POST /admin/tournaments/age-proofs/:id/suspected-illegal` sets the file aside; on success the page revokes the object
  URL, hides the decision buttons, and links to the suspected-illegal record. A 409 ("already decided") and a 403 end the
  dialog (Confirm stays off); other errors keep the reason for a retry. Nothing is reported to a receiving body from here.
- **Not vetted (Decision Log #792).** The queue, the detail and the file routes answer 403 with the code
  `child_safety_vetting_required` for an admin who is not child-safety vetted. The pages read that code (never the role)
  and draw the one full-page message with no rows, no filters and no retry. A 403 without the code is an ordinary error.
- **Record and action log.** A suspected-illegal record of kind `tournament_age_proof` shows its own kind label, no post
  link, and the Tournament and Team rows only when the response carries them (the shipped detail does not yet). The
  action log labels the `tournament` and `tournament_player` targets; age-proof actions are child-safety rows that only a
  vetted admin sees, so no page assumes they are always listed.
- **Differences from the frames, where the API wins:** no Team filter on the queue (the API filters by tournament), no
  "Added" status or standing "Removed" tile on Players on an entry (the API has seven clearance values), the Submitted
  column is a date and time. Decision Log #770.
- Nothing is hard-coded to a place, a count or a maximum age; the specs use a maximum age of 17 and of 30, a 3-area and
  a 20-area tournament, and responses that carry unexpected person fields.

## Matches, standings and the coordinator (TRN-4D, Decision Log #807)

- **One role helper.** `auth/adminRoles.ts` mirrors the API's `roleMeetsGate`, `mayActOnStaffRole` and `mayAssignStaffRole`. A screen
  asks `can.<thing>(role)` (or `useCan`) and never compares a role to a word. Admin passes any gate that names `superadmin`, except
  the vetting route (`@SuperadminOnly()`); the coordinator passes only a gate that names it. It is a display rule: the API answers
  every route with its own 403, and where the two differ the API wins and this file changes.
- **The coordinator.** The shell shows the Tournaments row alone. `auth/coordinatorFence.ts` lists what a coordinator may open (the
  tournament list, one tournament, its entries, its matches, fixtures, schedule, standings, progression, and `/profile`); `/` and
  `/dashboard` send them to `/tournaments`; any other path shows `NoAccessPage`. The coordinator never sees Settings, Start,
  Reopen, the match settings, the player-names switch, the Organiser and decision-note columns, or the entry Players link.
- **Where each thing lives.** `matches/` holds the Matches tab, Generate fixtures, Schedule, Add or edit a match, the match page
  (result entry and correction are inline there, with confirm, dispute resolution and reopen), Standings with the tied-group order
  dialog, Progression, the stage settings and the three tournament settings, and the emergency-contact reveal.
- **Times** are typed and shown in the tournament's own zone (`zonedTime.ts`, `Intl.DateTimeFormat`), never the browser's. A match
  time goes to the API as UTC; the scheduler takes a wall time with no offset and the API reads it in the same zone.
- **The result form** checks only what the API checks (whole numbers in range, penalties only when the score is level on a match that
  needs a winner, scorers no more than the score). A two-legged tie's aggregate is only known to the API, so the form leaves it to
  the API; every refusal (409, 403, `match_result_*`) is shown as it comes.
- **The emergency-contact reveal** keeps the value in component state only: never in the URL, the page title, any browser storage,
  analytics, an error message or a log line. It is cleared on Hide, after 60 seconds, on a route change and on unmount. The button is
  drawn only for a cleared player on the team sheet, in a match that is not cancelled, in an open or running tournament.
- **Tabs.** The frames' Stages and Areas tabs are the existing panels on Details; the tab bar is Details, Entries, Matches and
  Standings, and Progression is a page reached from Standings.
- **Specs** are named for what they cover: `*ByRole.test.tsx` run the same screen as each of the five roles; `navByRole` and
  `coordinatorFence` fail if a nav item or route is reachable by a coordinator that the API would refuse.

## Finish tournament and the narrow shell (TRN-4F3, Decision Log #814)

- **Finish tournament** (`matches/FinishTournament.tsx`) is on the Matches tab header. It is offered by `can.finishTournament` (admin and
  super admin only, the API's `FINISHERS`) and only while the tournament is running. It never runs by itself: opening the panel calls
  `GET finish-check`, and only the button inside the panel calls `POST finish`. Open matches need the box ticked; a disputed match blocks
  the button; a refusal is shown as the API says it and the counts are read again. Nothing is stored in the browser.
- **After a finish** the match write controls are disabled everywhere in the Console: `WritesClosed` (a disabled fieldset around a form
  body), `WriteLink` (a link that becomes a disabled button) and `isTournamentFinished` in `matches/matchShared.tsx`; the Standings page
  does not draw Set order or Progression. The match reopen is the one write that stays (admin and super admin). The API still refuses
  every other write with "This tournament is finished."
- **Narrow shell.** Below 1024 wide (`layout/useNarrowShell.ts`, `max-width: 1023px`) the sidebar becomes a Menu button in a top bar and
  the search box is not drawn (a DEFAULT the founder may veto, #814 line 3). Where `matchMedia` does not exist the full shell is drawn.
  At that width the Matches table is a card per match and the Standings table drops Form (below 1024) and GF and GA (700 and under).
- **Not matched to the frames**: see `docs/trn-4f3-report.md`.

