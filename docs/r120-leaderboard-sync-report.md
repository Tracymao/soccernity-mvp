# R120: Leaderboard sync, code half (B-053, B-052, B-100)

Branch `dev/r120-leaderboard-sync`, from `origin/main` at `ed83d02` (PR #1027), 2026-12-01. Decision Log #664, register section 233. `services/api`, `apps/web` and docs. No schema migration. No Figma change on this branch.

**Not run:** full suites, builds, e2e (real database) specs, Playwright specs.

## 1. What was built

| Item | Change |
|---|---|
| A. Mobile club search | At 820px and below `ClubSearch` is a button that opens a bottom sheet: full width, 16px top corners, 80% maximum height, scrim, "CLUB" title with a 44px close button, 44px search field, 44px rows. Esc, backdrop tap and the close button close it. Focus goes to the field and returns to the CLUB control. Page scroll is locked. Slides in over 200ms (transform and opacity), no animation under reduced motion. Desktop popover unchanged. Same options, groups, loading, empty and failed states. |
| B. Footnote | "Accounts that aren’t active don’t appear on this board." under all three tabs, marked DRAFT COPY. It was only in `LeaderboardPage.tsx`; no test asserted it. |
| C. Minors' clubs | `showMinorClub` removed. `GET /competitions/:id` results, the leaderboard results and the admin results preview all return the represented club. |
| D. Region on competition results | `region` on `GET /leaderboard/competition-results`, validated as on `GET /leaderboard`, filtered with `usersInContinent` in the database, keyset on the stored rank, ranks not renumbered, combines with `clubId`. No continent or country field. "By region" works on the Competition tab; its hint and `regionUnavailable` are gone. Empty states: region "No entries from this region yet.", club and region "Nobody matches these filters yet.", club only unchanged. |
| E. Club boards | The rollup writes main-board rows only. See section 2. |
| G. Docs | Correction note on `r117-report.md` section 2, B-053 / B-052 / B-100 rows, Section 233, Decision Log #664 with forward pointers on #662 and #128, leaderboard README, status log. |

No test asserted a null club for a minor, so none had to change; new tests assert the club is returned.

## 2. Club rows: what reads them

Searched `services`, `apps`, `packages`, `scripts` and `e2e`.

- No endpoint, admin page or script reads a row with a non-empty `clubId`. `GET /leaderboard` reads `clubId = ''` only.
- The 7-day baseline job (`leaderboard-history-rollup.service.ts`) updated club rows. That is a write of the same rollup, so it stopped too. Its update is now limited to `clubId = ''`; without that limit it would have blanked `rankSevenDaysAgo` on stored club rows.
- The anonymised-account purge counts any `LeaderboardEntry` of a user as a reason to keep the row. A person with a club row also has a main-board row for the same period, so nothing changes.
- Stored club rows are not deleted and are now frozen. `PointsLedgerEntry.clubId` is still recorded when points are awarded.

## 3. What the boards really exclude (founder to check)

The footnote was applied as written. It is not the whole truth on two tabs.

- **Overall:** accurate. Only accounts whose status is not active are left out (rollup and read).
- **Competition:** the read leaves out inactive accounts. Ranking, done earlier, also gives no place to: an unverified email, a minor without confirmed guardian consent, an entry whose post a moderator removed, a Commentary post whose media is not all approved or with no votes, and a player's second entry.
- **Contest:** weekly winners, monthly standings, finalists and the final ranking are **not** filtered by account status. A winner who later deactivates stays on that tab, so "don't appear" can be false there. What is left out there: people whose guardian withdrew consent, removed or unapproved entries, and (with a region filter) inactive accounts.

Suggested follow-up: either filter the Contest lists by account status, or show the footnote on Overall and Competition only.

**Correction 2026-12-01 (Decision Log #666):** the founder chose the first option. The Contest lists (weekly winners, monthly standings, finalists, final ranking) now leave out anyone whose account is not active, so the Contest bullet above no longer holds and the footnote is true on all three tabs. The Competition footnote is unchanged.

## 4. Watch items (no change made)

- **Club search speed.** `GET /clubs?q=` scans the club table. Adding an index needs a migration. Revisit when the table passes a few thousand rows.
- **Aliases.** There is no short-name or alias column. Needs a migration and a nickname list. Revisit when the founder supplies the list.

## 5. Not checked (needs a built app, a database or a device)

- The sheet on a real phone: on-screen keyboard over an 80% sheet, iOS scroll lock (`overflow: hidden` on `body` does not always hold there), safe-area padding (`index.html` has no `viewport-fit=cover`, so the inset reads 0), the slide itself, dark mode, 390px layout. The Android back button does not close the sheet.
- The region filter and its paging against Postgres. Unit tests check the `where` clause and run its country rules over made-up people.
- The changed 7-day baseline SQL against Postgres. Only its text is checked.
- `leaderboard.e2e-spec.ts`, `leaderboard-periods.e2e-spec.ts`, `competition-scoring.e2e-spec.ts`, `points-engine.e2e-spec.ts`, `contest-entry-retention.e2e-spec.ts` and Playwright specs 37 and 72.

## 6. Figma

The Figma half merged separately (PR #1028, Decision Log #665, `figma-leaderboard-sync-report.md`). The three differences it lists against the code (Competition "By region", the mobile sheet, the footnote) are closed by this branch. The sheet was built from the written description; the frames were not opened.

## 7. Tests

| Command | Result |
|---|---|
| API: `jest` on the `leaderboard`, `competition`, `competition-player` and `admin-competitions` modules | 20 suites, 531 tests passed |
| API: `tsc --noEmit`; `eslint` on `leaderboard` and `competition` | no errors |
| Web: `ClubSearch.sheet.test.tsx` (new) | 9 passed |
| Web: `CompetitionBoard.test.tsx` | 15 passed |
| Web: `LeaderboardPage.test.tsx` / `LeaderboardPage.b053.test.tsx` | 22 / 12 passed |
| Web: `CompetitionResultsSection.test.tsx` / `CompetitionDetailPage.test.tsx` | 13 / 31 passed |
| Web: `noDeveloperNotes.test.ts` | 3 passed |
| Web: `tsc --noEmit`; `eslint` on the touched folders | no errors |
