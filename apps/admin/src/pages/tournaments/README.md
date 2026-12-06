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
- **People.** The account's date of birth is shown beside the document on Review and nowhere else. The API's detail also
  carries `accountName`, the name as the account holder typed it, for the reviewer to compare with the document (it is on
  the detail route only, never in a list; TRN-3D1). `api/tournaments.ts` does not type or read it yet; the Review page
  adds it in TRN-3D3. Players on an entry
  shows a username and a status and nothing else. Every parser copies only the fields it names.
- **Differences from the frames, where the API wins:** no Team filter on the queue (the API filters by tournament), no
  "Added" status or standing "Removed" tile on Players on an entry (the API has seven clearance values), the Submitted
  column is a date and time. Decision Log #770.
- Nothing is hard-coded to a place, a count or a maximum age; the specs use a maximum age of 17 and of 30, a 3-area and
  a 20-area tournament, and responses that carry unexpected person fields.
