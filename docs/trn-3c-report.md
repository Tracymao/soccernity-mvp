# TRN-3C report: tournament players and clearance in the web app and Admin Console (code)

Branch `trn-3c-tournament-player-clearance-web-admin`. Decision Log #766 to #771. Register row B-400 (built), Section 319 of `docs/build-register.md`. Web and admin code only: **no backend, schema, migration or route change; no file under `services/api` changed.** No colour was added (every colour is an existing `--sn-*` token).

**Update after the pull request was opened:** `main` gained CH-H47 (#1128), which took Decision Log #765, B-403 and Section 318. `main` was merged into this branch and this work was renumbered to #766 to #771 and Section 319. CodeQL flagged one incomplete-escaping alert in `TournamentPlayers.test.tsx` (a regex that did not escape a backslash); fixed.

**Branched from** `main` at `efaae06`, after TRN-3A (B-398), TRN-3B (#1129) and TRN-2D3 (#1127) had all merged. `main` had not moved when this was finished, so there was nothing to merge or renumber.

## Frames converted

The 17 frame groups of TRN-3B, section `TOURNAMENT (phase 3)` (`7820:169720`).

| Page | Frame ids | Where in code |
|---|---|---|
| Manager: Players section under an approved entry, every state | `7821:169849` to `7821:171391` (populated, empty, remove confirmation, link sent again, rate limit, guardian cannot be asked yet) | `apps/web/src/pages/grassroots/tournaments/TournamentPlayersPanel.tsx` |
| Manager: Add players from roster | `7821:172920` to `7821:174312` (roster list, refusal, success, tournament closed, nothing left to add) | `AddTournamentPlayersPage.tsx` |
| Player: My tournaments | `7822:171139` to `7822:171700` (populated, empty, awaiting guardian) | `MyTournamentsPage.tsx` |
| Player: age-proof upload, every state | `7823:171526` to `7823:173424` (empty, file chosen, uploading, submitted, approved, two rejections, too large, wrong type, error) | `AgeProofPage.tsx` |
| Player: adult consent and withdraw | `7824:172816`, `7824:172977`, `7824:173050`, `7824:173171`, `7824:173204`, `7824:173328`, `7824:173364`, `7824:173481` | `AdultConsentPage.tsx`, `EmergencyContactForm.tsx` |
| Guardian: approve, validation, error, loading, dead link, approved, declined | `7824:173510` to `7824:174031` | `GuardianTournamentConsentPage.tsx` |
| Guardian: withdraw, done, dead link | `7824:174049` to `7824:174142` | `GuardianTournamentWithdrawPage.tsx` |
| Public: squad under an area team | `7824:174160` to `7824:174809` (shown, empty, collapsed) and the note | `TournamentAreaPage.tsx` (`TeamRow`) |
| Admin: Age proofs queue (populated, filtered, empty, loading, error) and the tab row for a moderator and an editor | `7827:173898` to `7827:175217` | `apps/admin/src/pages/tournaments/AgeProofsQueuePage.tsx`, `tournamentShared.tsx` (`TournamentTabs`) |
| Admin: Review (opened, approving, rejecting, reason menu, already decided, file could not load) | `7828:174765` to `7828:175777` | `AgeProofReviewPage.tsx` |
| Admin: Players on an entry | `7828:175969`, `7828:176220` | `EntryPlayersPage.tsx` |
| Admin: Show player names switch (off, confirmation, on, hidden for a moderator) | `7828:176390` to `7828:177056` | `ShowPlayerNamesPanel.tsx` |

Notices: four tournament rows in `NotificationCentrePage.tsx`. Routes: `apps/web/src/app/router.tsx`, `apps/admin/src/app/routes.tsx`.

## Where the shipped API differs from a frame (the API was followed)

- **Guardian Withdraw** cannot name the child or the tournament: the API has no read route for the withdraw token. The page says "your child" and "this tournament", makes no request on open and posts only on the button.
- **Adult consent** has no Decline: the API has routes to consent and to withdraw, none to decline.
- **Queue** has no Team filter: the API filters by tournament only. The "waiting" count is the rows loaded, with "so far" while more remain. The Submitted column is a date and time, not a relative phrase.
- **Players on an entry** has no "Added" status and no standing "Removed" tile: the API has seven clearance values and returns no removed players in the counts. A removed player's queue row has no Review button.
- **409 and 404 on a decision**: the API's own words are shown; Approve and Reject switch off.

## Not matched

- Frames drawing a relative time ("2 days ago") are drawn with an absolute date.
- No browser, screenshot or Dark-mode comparison was made, so pixel-level agreement with the frames is unchecked.

## Unexpected person fields

Every client copies only the fields it names (`apps/web/src/api/tournamentPlayers.ts`, `getPublicAreaTeams`, `apps/admin/src/api/tournaments.ts`). The admin age-proof detail response carries `accountName` (a real display name): it is **not typed, read or rendered**. Specs feed responses carrying extra person fields (real name, email, date of birth, age) and assert none is drawn.

## Strings tagged `[COPY PENDING LEGAL REVIEW]`: 63

All have rows in `docs/pending-copy-manifest.md`: AdultConsentPage 13, AgeProofPage 12, GuardianTournamentConsentPage 15, GuardianTournamentWithdrawPage 8, MyTournamentsPage 8, EmergencyContactForm 3, NotificationCentrePage 4. The statements and rejection sentences the API sends are drawn with the tag appended. `check:pending-copy` therefore fails a release build until counsel clears them. Nothing here is approved wording.

## The age-proof document

Never cached or stored. Upload: held in memory only, no preview, no object URL. Admin Review: fetched from the API file route with the bearer header and `cache: "no-store"` (`adminFetchBlob`), shown from an object URL revoked on leaving, on a player change and before a retry. No `localStorage`, `sessionStorage` or service worker.

## Specs

- Web, new and changed: `TournamentPlayers.test.tsx`, `tournamentPlayers.test.ts` (9), `NotificationCentrePage.test.tsx`, the router spec and `pendingCopyManifest.test.ts`.
- Admin: `ClearanceAdmin.test.tsx` (32), `adminClient.test`, the shell spec.
- Coverage includes a maximum age of 17 and of 30 (with an adult player), a 3-area and a 20-area tournament, an editor refused (no tab, no route, not-allowed card, no request), a moderator and a superadmin allowed, and responses with unexpected person fields.
- `tsc` for `apps/web` and `apps/admin`, and eslint on touched files.

## Not run

Whole web and admin suites, the API suite, e2e, a production build, a browser or screenshots, Dark mode, and a real file upload against a running API.

## Open items for a human

- **Founder decision of 2026-12-03 (on `main` since this branch started):** only the Terms and Privacy pages go to counsel, and every other tag has been cleared by the founder. The TRN-3C brief required the 63 tags, so they are kept and `docs/pending-copy-manifest.md` is no longer empty. If the founder wants the same treatment here, the follow-up is to remove the tag from those strings and delete the 63 rows.

- Counsel review of the 63 strings.
- The consent email says "I do not approve" while the button says "Decline".
- The Build Plan docx has no #766 to #771 rows (`docs/` markdown only was edited).
