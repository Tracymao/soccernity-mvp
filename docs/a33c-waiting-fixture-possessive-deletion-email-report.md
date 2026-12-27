# A33-C: waiting fixture buttons, "the organiser of {team}", deletion-requested email

Counts: **fixes done 3 of 3; files touched 12 changed or added (5 web, 4 api, 3 docs) plus 7 in `docs/screens/a33c/`; tests added 5 (4 web, 1 api; 3 existing tests updated or rewritten); tests run: `GrassrootsFixturePage`, `GrassrootsTeamPage` (50 tests, pass), `email-text-bodies`, `email-html-escaping`, `registration-email.account-emails`, `registration-email.service` (408 tests, pass).**

Files touched: `apps/web/src/pages/GrassrootsFixturePage.tsx`, `GrassrootsFixturePage.test.tsx`, `GrassrootsTeamPage.tsx`, `GrassrootsTeamPage.test.tsx`, `InactiveAccountPage.tsx` (comment only), `services/api/src/modules/auth/registration/email/registration-email.service.ts`, `registration-email.account-emails.spec.ts`, `__snapshots__/email-text-bodies.spec.ts.snap`, `services/api/src/modules/account-deletion/README.md` (one pointer), `docs/build-register.md`, `docs/project-status-log.md`, this report, `docs/screens/a33c/` (6 PNGs and `INDEX.md`).

## Fix 1: no "Start match" or "Log the result" under a waiting fixture

- `GrassrootsFixturePage.tsx`: while `waitingForAcceptance` is true (a registered opponent that has not accepted), the two buttons are not rendered, and the lede reads "This fixture is waiting for the organiser of {team} to accept it. You can start it once they have." The heading stays "Match day". The score view is also guarded, so it cannot open for a waiting fixture. `waitingForAcceptance` moved up the file so both places share it.
- Withdraw (creating organiser) and its confirm are unchanged. Cancel stays hidden while waiting. An accepted fixture, a live fixture and a fixture with no `teamBId` render as before. The "Only a team organiser can…" note for non-organisers is unchanged. The new lede shows to everyone who opens a waiting fixture, including the other team's organiser, and always names team B.

## Fix 2: "the organiser of {team}"

- Decline confirm (`GrassrootsTeamPage.tsx`) and withdraw confirm (`GrassrootsFixturePage.tsx`) now read "…and the organiser of {team} is told." Both existing tests were updated to the new strings. The withdraw fallback for a missing name is "the organiser of the other team".
- "the other team's organiser" in the cancel confirm is untouched, as asked.

### Every other "'s organiser" found in `apps/web/src`

Searched for straight and curly apostrophes, `\u2019`, `&rsquo;` and a line break before "organiser". None of these follow a team name, so none were changed:

| File, line | Text | Action |
| --- | --- | --- |
| `GrassrootsFixturePage.tsx` 683 to 684 | "the other team&rsquo;s organiser is told" (cancel confirm) | left, as the brief says |
| `GrassrootsTeamPage.tsx` 499 | "…as soon as the team's organiser adds them." | left, "the team" not a name |
| `GrassrootsRegisterTeamPage.tsx` 113 | "You’re now this team’s organiser" | left, generic |
| `grassroots/tournaments/EnterTeamPage.tsx` 114 | "Only a team&rsquo;s organiser can enter it." | left, generic |
| `grassroots/tournaments/AddTournamentPlayersPage.tsx` 204 | "Only a team’s organiser can add its players." | left, generic |
| Comments in `api/grassroots.ts`, `api/notifications.ts`, `NotificationCentrePage.tsx`, `GrassrootsScheduleFixturePage.tsx` | code comments | left |
| Test titles and one regex in `GrassrootsRegisterTeamPage.test.tsx`, `GrassrootsTeamPage.test.tsx`, `GrassrootsFixturePage.test.tsx` | "the team's organiser" in titles | left |

## Fix 3: deletion-requested email

- `registration-email.service.ts`: the one sentence, text and HTML, is now "Your account is now closed and you have been signed out everywhere. If you change your mind, sign back in with your password within {graceDays} days and the deletion is cancelled." The number comes from `graceDays` (escaped in the HTML), not a typed 30. The rest of the email is as it was. The comment above `sendAccountDeletionRequestedEmail` is updated.
- The snapshot changed by that one line. The spec now checks the exact sentence in both bodies, that "can no longer sign in" is gone, no "only way", no date, no two-factor, and (new test) that `graceDays` 14 gives "14 days" in both places and no "30 days". The old assertions that the email must not say "sign back in" or "cancel" were removed, since they contradicted the founder's wording.

### Other text that says a deletion-wait account cannot sign in

| File, line | Text | Action |
| --- | --- | --- |
| `apps/web/src/pages/InactiveAccountPage.tsx` 32 | code comment: "the account can no longer log in OR reactivate until the grace window runs out" | **changed** (comment only; sign-in now cancels the wait) |
| `services/api/src/modules/account-deletion/README.md` 132 | "Both block login identically" for `pending_deletion` and `deleted` | **changed**: added a one-line pointer to the #944 status update at the end of the file |
| `services/api/src/modules/account-deletion/README.md` 284 to 285 | "never cleared (there is no reactivation path from pending_deletion)" | left. About `pendingDeletionAt`, and the status update at line 586 covers it. Founder may want it reworded |
| `apps/web/src/pages/account/accountLifecycle.test.tsx` 10 | header comment "account can no longer log in", and its mocked login rejection | left. A mocked walk of the deactivate flow; changing it means changing the test's mock |
| `docs/legal-copy-draft-tos-privacy-policy.md` 523 and 1049 | "…grace period, during which you cannot log in. The request is not currently reversible through the product" | **left, for the founder and counsel.** Legal draft copy, now wrong |
| `docs/figma-w8-emails.md` 58, `docs/figma-w8-admin-sports-emails.md` 89 | Figma docs quoting the old email and saying a pending-deletion account cannot sign in | left. Not editing Figma docs |
| `apps/web/src/pages/guardian-consent/GuardianWithdrawalPage.tsx` 224 (and its test, line 154) | "The account is closed and the person can no longer sign in." | left. Guardian and child copy |
| `e2e/tests/06-login-routing.spec.ts` 360 | "a deleted-by-decline-3 style account cannot log in (pending_deletion)" | left. A child whose guardian declined; the sign-in cancel does not apply |
| `docs/figma-pass-k5-report.md` 40, `docs/w0-figma-pass-d-report.md` 71 | guardian withdrawal wording | left. Guardian copy and Figma docs |
| `docs/a33-wording-deletion-cancelled-fixture-withdraw-report.md` 38 and the A33-A status bullet | "still says the person can no longer sign in" | left. A dated record; this report closes it |
| Suspension and staff-removal wording (admin dialogs, suspended email, e2e 37 and 53) | "can no longer sign in" | left. True for suspended and deactivated accounts |

## Checks

- `eslint` on the touched files in `apps/web` and `services/api`: clean. `tsc --noEmit` for `apps/web` and `services/api`: clean (for the API, after `prisma generate`, which writes into ignored `node_modules`).
- Targeted tests only, one process, single worker. No full suite, build or e2e.
- Dependencies were not installed in this container, so I ran `npm ci` for the web, api and shared workspaces only (no lockfile change, no dependency added).
- **Not run against a real database, a real mail provider, Safari, Firefox or a real phone.** The screenshots use headless Chromium with every call mocked.

## Screenshots

`docs/screens/a33c/`: waiting fixture, withdraw confirm and decline confirm, at 1280 and 390, with `INDEX.md`. All six were opened at full size. The A33-A shots are kept.

## Found, not changed

- The legal copy lines above (`legal-copy-draft-tos-privacy-policy.md` 523 and 1049) say a deletion-wait account cannot log in and that the request is not reversible. They need counsel.
- The A33-A INDEX note and shots still show the old behaviour (buttons under a waiting fixture, "Rangers's"). They were left as asked.
- The web fixture page cannot tell team B's organiser from anyone else, so the waiting lede shows the same text to them ("waiting for the organiser of {their own team}"). The server still decides who may accept.
