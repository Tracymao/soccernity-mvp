# FX1: tournament fixes before launch

Branch `fix/fx1-tournaments`, from `origin/main` at `e7cd5ce19d0bca99330b73ebcd3de08588b06cc6`. Pull request [#1401](https://github.com/Tracymao/soccernity-mvp/pull/1401) into `main`. Synthetic data only.

Each item was confirmed in the code before it was changed.

## 1. Cancel controls

- **Was:** `TournamentDetailPage` drew "Cancel tournament" for anyone who could manage (an editor included) and only on draft and open.
- **Changed:** new `can.cancelTournament` in `apps/admin/src/auth/adminRoles.ts` (admin, superadmin). `TournamentDetailPage.tsx` offers the button to them on draft, open and running, with the same dialog.
- **Tests:** `DetailAndEntries.test.tsx` (each role and state; cancel on a running tournament), `tournamentControlsByRole.test.tsx`.
- **Specs:** 89-a-2, 89-f, 89-g.

## 2. Stage settings

- **Was:** the form was keyed on the stored settings, so a save remounted it and "Saved." was lost. A change of format kept the old boxes and the next save failed on a field that did not exist.
- **Changed:** `matches/StageSettingsPanel.tsx`. The form is keyed on stage, status, format and scope, and refreshes its boxes when the stored settings change. Reordering or removing a tie-break also clears "Saved.".
- **Tests:** `SettingsPanels.test.tsx` (save and "Saved." for each format; a format change).
- **Specs:** 89-a-2, 89-e-2.

## 3. Dispute note

- **Was:** the empty note threw a plain error, which `refusalText` replaced with the generic message.
- **Changed:** `FormProblem` in `matches/matchShared.tsx`, shown as written; used in `matches/MatchPage.tsx`.
- **Tests:** `MatchPage.test.tsx` (message shown, nothing sent).
- **Specs:** 89-e.

## 4. Player names for signed-in visitors

- **Was:** `getPublicSquad` and `getPublicMatch` sent no session.
- **Changed:** `apps/web/src/api/tournamentPlayers.ts` and `tournamentMatches.ts` send the signed-in session when there is one. Signed out is unchanged.
- **Tests:** `tournamentPlayers.test.ts`, `tournamentMatches.test.ts` (with and without a session).
- **Specs:** 89-a-3, 89-e-3.

## 5. An adult asked again for consent

- **Was:** after the details were deleted, the stored "given by self" still counted as consent: `selfConsent` refused and the My tournaments list did not offer the form.
- **Changed:** `hasContactOnFile` in `tournament-player-clearance.service.ts`, used by `evaluateClearance`, `TournamentConsentService.selfConsent` and `MyTournamentPlayersService.list`. A finished tournament holds no contact by design and does not ask again. A guardian's consent is unchanged.
- **Tests:** `tournament-consent.service.spec.ts` (leave and re-enter; finished), `my-tournament-players.service.spec.ts`.
- **Specs:** 89-f.

## 6. Shirt numbers 1 to 99

- **Was:** 0 was accepted and the message said "0 to 99".
- **Changed:** `MIN_SHIRT_NUMBER` in `tournament-match.constants.ts`, used by `TournamentTeamSheetService.replace` and `TeamSheetPlayerDto`; the web `TeamSheetEditor.tsx` uses the same sentence. The module README already said 1 to 99.
- **Tests:** `tournament-team-sheet.shirt-numbers.spec.ts` (service and request validation), `TeamSheetAndDispute.test.tsx`.
- **Specs:** 89-e-3.

## 7(a). Reveal button only where the reveal serves

- **Was:** a button for every player on a sheet, whatever their clearance or the match's state.
- **Changed:** `matches/MatchPage.tsx` draws it only for a cleared player, in a match that is not cancelled, in an open or running tournament.
- **Tests:** `MatchPage.test.tsx`; new 89-f test F17.

## 7(b). Refused attempts are logged

- **Was:** a refused reveal wrote nothing.
- **Changed:**
  - `AdminTournamentMatchContactService.reveal` writes `tournament.match_contact_refused` before each of its refusals: who, when, match, player id, refusal code and the reason typed. Never the contact or a name. A successful reveal is unchanged.
  - `AdminTournamentMatchesService.detail` leaves these rows out of the match history, as it does the "shown" rows, because they hold the typed reason.
  - Admin: `api/adminActionLog.ts` adds the "Action kind" entry and `rowActionText`; `AuditLogPage.tsx` uses it.
- **Codes:** the ones the answer carries, plus `tournament_match_player_not_cleared` in the log only, for a player who is on the sheet but not cleared (the answer is still `tournament_match_player_not_found`), so the row's wording is true.
- **Scope (founder, 2026-12-23):** attempts stopped before the reveal (role not allowed, signed out, reason outside 5 to 300 characters) are not logged. A tournament id that does not exist is logged.
- **Tests:** `admin-tournament-match-contact.service.spec.ts` (new), `admin-tournament-match-history.spec.ts`, `admin-tournament-finish.service.spec.ts`, `admin-tournament-finished-writes.spec.ts`, `auditLogByRole.test.tsx`; new 89-f tests F18 and F25.

## Browser specs changed (founder approved, 2026-12-23)

- 89-f F10: expects 3 reveal buttons, not 5.
- 89-f F13: used a withdrawn player's button. It now takes a cleared player off the sheet after the page has loaded, so a server refusal is still shown in the form.
- 89-g G17: its "nothing is written" count leaves out `tournament.match_contact_refused` only.
- 89-a-2 A31: a running tournament now expects `['Cancel tournament']`.
- `e2e/support/q2-tournaments.ts` `qn()`: the name suffix is three letters, not two, so names do not repeat within a run.

The titles and messages of F6 and F24 still say a refusal writes no row. Their counts are of "shown" rows, so they pass; they were left as they are.

## Checks run here

Jest (`--runInBand`) on the changed and neighbouring API spec files, Vitest one file at a time on the admin and web tournament, activity-log and auth files, `tsc --noEmit` in `services/api`, `apps/admin`, `apps/web` and `e2e`, and eslint on the changed source files. All pass.

## Dispatches

Filter for every dispatch: `89-a-2-admin-detail-setup 89-a-3-public-pages-names-and-age-band 89-e-draw-schedule-matches 89-e-2-results-standings-progression 89-e-3-public-manager 89-f-contact-reveal-withdrawal-finish 89-g-coordinator-and-role-matrix`.

| Run | Commit | Result |
|---|---|---|
| [51313425860](https://github.com/Tracymao/soccernity-mvp/actions/runs/51313425860) | `f1dff41` | Cancelled by me after about 9 minutes: the approved spec changes were not in it. No totals. |
| [51315095731](https://github.com/Tracymao/soccernity-mvp/actions/runs/51315095731) | `58a6910` | 210 passed, 2 failed, 0 skipped, 0 flaky; job 17m31s. Failures: 89-a-2 A31 and 89-f F54 (a repeated team name), both fixed by the two spec changes above. |
| [51321076820](https://github.com/Tracymao/soccernity-mvp/actions/runs/51321076820) | `a32f8a3` | **212 passed, 0 failed, 0 skipped, 0 flaky**; job 14m15s. |

The last run is the one that shows every item's specs passing:

| Spec file | Passed |
|---|---|
| 89-a-2-admin-detail-setup | 31 |
| 89-a-3-public-pages-names-and-age-band | 31 |
| 89-e-draw-schedule-matches | 23 |
| 89-e-2-results-standings-progression | 13 |
| 89-e-3-public-manager | 12 |
| 89-f-contact-reveal-withdrawal-finish | 57 |
| 89-g-coordinator-and-role-matrix | 45 |

## Not run

No full Jest or Vitest suite, root `npm test`, build or Playwright suite in the container (shared rules). Other Playwright spec files were not dispatched.

## For the UI/UX session (Figma)

Admin Console:

- Tournament details: "Cancel tournament" is shown to admin and superadmin only (not editor), and now also on a running tournament.
- Stage settings: "Saved." appears under the form after a save and goes when a value changes.
- Dispute, "Correct the result": saving with no decision shows "Write what you decided first." in the form.
- Match page, team sheets: "Emergency contact" is shown only beside cleared players. No button for a withdrawn or otherwise uncleared player, or on a cancelled match, or when the tournament is not open or running.
- Activity log: new "Action kind" entry "Tournament player emergency contact not shown". Row action text "Emergency contact not shown (reason)", where the reason is one of: player not on the team sheet, player not cleared, match not found or cancelled, tournament not found, tournament not open or running, no contact held. Notes show the stored text, as the "shown" rows do.

Web:

- Squad list, scorers and team sheets: a signed-in visitor sees usernames when the tournament shows player names.
- My tournaments: an adult asked again sees the consent step ("Say yes") again instead of "You said yes".
- Team sheet: out-of-range shirt numbers show "Shirt numbers must be different whole numbers from 1 to 99.".
