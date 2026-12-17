# Admin tournaments (the admin side of `modules/tournaments`)

The admin controllers and services for tournaments: the shell (`admin/tournaments`), entries, players and age proofs, the coordinator's matches (`admin/tournaments/:id/matches`), and fixtures, standings and progression. **The rules, statuses and who may do what are in `../tournaments/README.md`**, which covers both modules; this page only lists what is easiest to miss from this side.

## Status changes (all in `admin-tournaments.service.ts`, each one transaction under the tournament lock, each audited)

| From to | Route | Roles | Audit action |
|---|---|---|---|
| draft to open | `POST :id/open` | editor, admin, superadmin | `tournament.opened` |
| open to running | `POST :id/start` | editor, admin, superadmin | `tournament.started` |
| running to finished | `POST :id/finish` (body `{ acknowledgeOpenMatches?: boolean }`) | **admin, superadmin** | `tournament.finished` |
| draft, open or running to cancelled | `POST :id/cancel` | **admin, superadmin** (an editor can open, start and close registration but not cancel) | `tournament.cancelled` |

`GET :id/finish-check` (admin, superadmin) tells the button what a finish would do and changes nothing. A tournament never finishes by itself: `finish` is called by the controller route and nothing else, and `tournament-finished-only-one-writer.spec.ts` (in `../tournaments`) fails if any other code writes `status: 'finished'` on a tournament. Finishing releases every player's emergency contact (DEFAULT, TRN-4F1) and refuses every later match write with "This tournament is finished."; the match reopen is the one exception. Details: "Finishing a tournament" in `../tournaments/README.md` and `docs/trn-4f1-report.md`.

## Specs

`admin-tournament-finish.service.spec.ts` (every status, each blocker, the acknowledgement, stages, audit note, release, the check), `admin-tournament-finish.controller.http.spec.ts` (each role), `admin-tournament-finished-writes.spec.ts` (every write refused after a finish, the reopen exception, reads, the contact reveal), and the role matrix in `../admin-staff-roles/admin-role-matrix.spec.ts`.
