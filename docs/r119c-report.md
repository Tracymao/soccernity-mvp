# R119c report: web Competition results and Leaderboard Competition tab (B-100 / B-052)

Branch `dev/r119c-competition-web-results`, from `origin/main` at `d377cb9`, 2026-12-01. R117 (PR #1019), R119a (#1025) and R119b (#1026) are on main, with the leaderboard competition endpoints and `results` on the competition detail. `apps/web`, one Playwright spec, this report, its screenshots and the R119 register row. `services/api`, `apps/admin`, the Decision Log docx and legal drafts are untouched.

**The full test suites, the API tests and a full build were NOT run.** Only the commands in section 7 were run.

## 1. What was read

`docs/r117-report.md`; `docs/r119a-report.md`; `LeaderboardPage.tsx`, `LeaderboardPage.css`, `ClubSearch.tsx`, `leaderboardData.ts` and the existing Leaderboard tests; the competition detail page, its state, copy and styles; the leaderboard controller, service, DTOs and constants; `competition-results.query.ts`, the publish and re-rank code; `competition-player.service.ts` (results); the Decision Log #660 and #662 lines in `docs/project-status-log.md`; the e2e README, helpers and spec 71.

`ContestBoard.tsx` was not changed or re-read. The Decision Log docx was not opened.

## 2. What was built

- `api/competitions.ts`: result types, `listLeaderboardCompetitions`, `getLeaderboardCompetitionResults`.
- Leaderboard Competition tab on real data: `useCompetitionBoard.ts`, `CompetitionBoard.tsx`. Type dropdown, a COMPETITION picker (latest published of the type; a type change goes back to it), club filter, medals, "Show more", loading, empty and error states. Sample rows and the sample-data footnote are gone.
- Detail page: `CompetitionResultsSection.tsx` (own place, podium, ranked table, "Show more").
- `CompetitionResultsTable.tsx` and `Medal.tsx`, shared by both.
- The disabled "View results" button and `LIVE_ACTIONS` are removed: a published competition shows its results on the page. No `/competitions/:id/results` route.
- Overall and Contest tabs: no markup or call changes. `CompetitionBoard.test.tsx` and the existing tests check them.

## 3. Mismatches with the brief and the club decisions (API not changed)

1. **Minors' clubs on the detail page. Needs a decision or an API follow-up.** The founder decision (#662) is that a fan club is public for everyone. `GET /leaderboard/competition-results` does that. `GET /competitions/:id` still returns `club: null` for a minor, so the detail table shows "—" for them. Rows past the first 50 come from the leaderboard endpoint ("Show more"), which does include minors' clubs, so one long table treats minors in two ways. The fix is in `services/api` (`competition-player.service.ts`, `results()`, `showMinorClub`).
2. **SCOPE.** The brief says "Global or By club, kept per tab as today". Today on main it is Global or By region (#662), and the competition results API has no `region` parameter. On the Competition tab "By region" is now drawn disabled with "By region isn’t available for competitions yet." Before this change it filtered the sample rows. Follow-up: a `region` parameter in the API.
3. **`docs/r117-report.md` section 2 is out of date.** It says a minor's club is always null, a club filter renumbers ranks, and a club the caller has not joined gives nothing. The code after #662 shows minors' clubs on the leaderboard, keeps the overall ranks and accepts any club. That matches the founder decisions and was kept. A club filter therefore shows, for example, rank 4 first.
4. **Under-18 line under the board.** The existing footnote ("Restricted-pending accounts … and minors under review do not appear on this board") now also sits under real competition results. It was not changed or re-verified against the competition queries.

## 4. Design choices (for the Figma sync)

- Foundation tokens and the existing Leaderboard table and medal styles. No new colour.
- Detail order: hero, **Results** (own place, podium, table), How it works, Matches, Your entries.
- Own place: a green-tint panel with the medal or number, "You placed 2nd", accuracy or votes, and score. The own row is also tinted and tagged "You". Entered without a place: one line instead.
- Podium: three cards, 2nd / 1st / 3rd across (1st taller, elevation 2, green border); read in 1, 2, 3 order by a screen reader. Below 480px it is three rows, 1, 2, 3. "+500 / +300 / +150 points".
- Podium motion: a rise and fade, 0, 80 and 160ms apart, transform and opacity only, `animation: none` under reduced motion.
- Table: RANK, PLAYER, CLUB, ACCURACY or VOTES, SCORE. For Commentary the VOTES and SCORE figures are the same number. A competition scored by hand has no metric column.
- Mobile (820px and below, the Overall board's compact row): rank, player with club beneath, score with the metric beneath. The "You" tag moves under a long name in this table. The Overall table was not changed.
- Private leaderboard: own place only, plus "Placings for this competition aren’t public."
- Ranks 1 to 3 medals now carry the number as screen-reader text in the competition views.

Behaviour to know:
- The picker reads every page of `GET /leaderboard/competitions` (50 at a time, at most 20 pages), again each time the tab is opened. Unlisted competitions are left out by the server.
- The podium prints the fixed points by rank. It does not read the points ledger.

## 5. Strings added (all DRAFT COPY)

In `pages/competitions/competitionCopy.ts`, `COMPETITION_RESULTS_COPY`:

Rank · Player · Club · Score · Accuracy · Votes · You · Results · Top three · You placed {nth} · You entered but didn’t place. · No placings in this competition. · Placings for this competition aren’t public. · +{n} points · Show more · Couldn’t load more. Please try again. · Loading… · COMPETITION · Competition · Loading the results… · Couldn’t load competition results. Please try again. · Retry · No published Prediction competitions yet. · No published Commentary competitions yet. · No placings from this club in this competition. · By region isn’t available for competitions yet. · Competition board, published results

Removed: "View results", "Competition board shows sample data for now", the sample-data footnote, "No entries from this club yet." and "No entries from this region yet." (Competition tab).

## 6. Screenshots

`docs/r119c-screens/`, each as `-desktop.png` (1280px) and `-mobile.png` (390px), mocked API with invented data, reduced motion, so the entrance motion is not pictured. No page errors and no horizontal overflow were reported.

`leaderboard-` prediction, commentary, older-picked, club-search, club-filtered, club-empty, no-placings, none-published, loading, error, show-more. `detail-` placed, did-not-place, not-entered, commentary, custom, show-more, no-placings, private.

## 7. Tests

From `apps/web`, each file as `npx vitest run <file> --no-file-parallelism`:

| File (under `src/`) | Passed |
|---|---|
| `pages/leaderboard/CompetitionBoard.test.tsx` (new) | 14 |
| `pages/competitions/CompetitionResultsSection.test.tsx` (new) | 13 |
| `pages/LeaderboardPage.test.tsx` (edited: sample-data tests removed) | 22 |
| `pages/competitions/CompetitionDetailPage.test.tsx` (edited) | 31 |
| `pages/competitions/CompetitionsPage.test.tsx` (edited: fixture shape) | 10 |
| `pages/LeaderboardPage.b053.test.tsx` (not edited, run as a check) | 12 |
| `pages/leaderboard/rankChange.test.ts` (not edited, run as a check) | 7 |
| `noDeveloperNotes.test.ts` (not edited, run as a check) | 3 |

8 files, 112 tests, all passed. Also `npx tsc --noEmit -p tsconfig.json` (no errors) and `npx eslint src/api/competitions.ts src/pages/competitions src/pages/leaderboard src/pages/LeaderboardPage*.tsx` (no errors).

Playwright, from `e2e`: `npx playwright test 72` (new `tests/72-r119c-competition-results.spec.ts`), against the real API, Postgres and Redis on this machine: **1 passed**. It publishes through the admin endpoint, checks the picker and rows, the detail results, and that a private competition is not offered. Its first run failed because the seeded Prediction competitions had no fixture, so the API placed nobody; the spec now seeds one finished match. The `e2e` TypeScript check printed nothing for this file; `e2e` was not linted. No other spec was run.

**The full web suite, the API tests, the other Playwright specs and a production build were not run.**

## 8. Not done

- `docs/project-status-log.md` was not updated (the brief limits docs to this report and the R119 row). It needs a line for R119a, b and c.
