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
  is no service worker. A type other than JPEG, PNG, WebP or PDF is not shown.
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
