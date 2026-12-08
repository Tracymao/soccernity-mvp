# CH-F16: fixture card and steppers on phone frames, missing public tournament states, My entries inside the Grassroots page (2026-12-08)

Branch `figma-f16-fixture-card-and-state-frames` from `origin/main` `8baf5c3a` (CH-H50 merged). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`, Light mode. Decision Log #826, register B-425, Section 363 (first numbered #825, B-424, Section 362; renumbered when TRN-4J1 took those). Figma and docs only: no application code, test, route or colour changed. Source of truth is the merged code (founder direction, Option C): `GrassrootsPage.css` (CH-H50), `GrassrootsFixturePage.tsx`, `TournamentMatchesPage.tsx`, `TournamentStagePage.tsx`, `tournamentShared.tsx`, `TournamentTabs.tsx`, `GrassrootsPage.tsx`, `MyEntriesSection.tsx`.

## 1. Standing hashes

| Check | Before | After |
|---|---|---|
| Admin, djb2-xor of the first 2028 ids without `7230:71662`, ids joined with no separator | 3527024778 | 3527024778 |
| Sports Hub, FNV-1a of the first 2057 ids joined by commas | 06d6918e | 06d6918e |
| Originals, FNV-1a of the first 3119 ids joined by commas | aa78acaa | aa78acaa |
| Top-level count | 3546 | 3583 (+37: 3 backups, 34 new frames) |

My own readings equal CH-F15's. The admin value matches only when the ids are joined with no separator (with commas it reads 295648682), so that is how the hash is taken here. All new frames were appended at the page end; no earlier id moved.

## 2. Fixture card and steppers on phones (task 1)

Only three 390px frames show the result card or the steppers (every top-level 390 frame starting `Grassroots` or `Tournament` was scanned by layer name; the Schedule fixture frames carry form cards, `Fixture Scheduled` shows the Success view). Each was backed up, then its visible `Page` was restacked to the CH-H50 CSS (frame heights follow the auto layout).

| Frame | Id | Backup | Change |
|---|---|---|---|
| 6 Fixture Manage (Scheduled) | `6377:17724` | `7950:194738` | Teams column, 12px gap: home side, centred "vs", away side (left-aligned, not pushed to the end); each name has the whole 220px row |
| 7 Log Result (Live) | `6378:17711` | `7950:194795` | Scorers column, 8px gap: home scorer, centred dash (no top padding), away scorer; steppers 160px (44 + 10 + 52 + 10 + 44), buttons 44 x 44 (they were drawn 30 x 44) |
| 8 Result Confirmed (Full Time) | `6378:17776` | `7950:194882` | Home side, centred "2 - 1" (28px), away side; names on their own row |

The card ids are `7936:191471` (manage) and `7936:191500` (result), the scorers frame is `7936:191531`. Desktop frames are unchanged (CH-H50 changed no desktop rule). The old stacked-column estimates (70px score, 14px dash) are CH-H50's; none was measured in a browser here either.

## 3. Missing states on the public tournament pages (task 2)

28 frames at y 669500 to 672100 (desktop row, mobile row below it), x from 6000. Wording is exactly as shipped; the apostrophe is the curly one the code prints.

Page-level, same body on all four pages because the code is shared (`usePublicTournament`): the page returns the back link and the block only, with no header or tabs. Cloned from the Enter-team not-found frames `7942:198585` / `7942:198814`.

| State | Wording | Fixtures | Results | Tables | Bracket |
|---|---|---|---|---|---|
| Not found (`← Tournaments`, `NotFound`) | Tournament not found / This tournament may not be open to the public, or the link may be wrong. | D `7951:194798` M `7951:195286` | D `7951:194920` M `7951:195321` | D `7951:195042` M `7951:195356` | D `7951:195164` M `7951:195391` |
| Tournament could not load | Couldn’t load this tournament. Please try again shortly. + Try again | D `7951:194808` M `7951:195296` | D `7951:194930` M `7951:195331` | D `7951:195052` M `7951:195366` | D `7951:195174` M `7951:195401` |

Section-level (the tournament loaded, the list or table did not), cloned from the page's loaded frame with the body removed, so header, tabs, pickers and active tab match. The meta line reads "Starts 14 March 2027" only: the zone suffix appears once a match read has returned, and on the stage pages never.

| Page | Wording | Desktop | Mobile |
|---|---|---|---|
| Fixtures | h2 "Fixtures", Couldn’t load the matches., Try again | `7951:195862` | `7951:197103` |
| Results | h2 "Results", Couldn’t load the matches., Try again | `7951:196013` | `7951:197165` |
| Tables | Couldn’t load the table., Try again | `7951:196211` | `7951:197265` |
| Bracket | Couldn’t load the bracket., Try again | `7951:196477` | `7951:197406` |

Not available yet (Tables and Bracket only; the Fixtures and Results pages have no such state): Tables, "Tables are not available for this tournament yet." D `7951:196657` M `7951:197533`; Bracket, "The bracket is not available for this tournament yet." D `7951:196923` M `7951:197674`. The tab bar is Overview, Fixtures, Results with none current, because `TournamentTabs` leaves the Tables and Bracket tabs out when no stage has an id.

Names follow the neighbours: `Tournaments / Public — <Page>, <state> / Desktop|Mobile`. Not drawn: none (all four pages can reach not found and both error kinds). The sentence in a section-level error is the code's fallback; when the API sends its own sentence that replaces it.

## 4. My entries inside the Grassroots page (task 3)

`GrassrootsPage.tsx` renders: header (Teams, lede, Register your team and Tournaments), `MyTeamsSection`, `MyEntriesSection`, the city search, the team list, Load more. Six frames at y 673300 (desktop) and y 675136 (mobile), x from 6000, 1520 and 470 apart:

| State | Desktop | Mobile |
|---|---|---|
| Populated | `7952:196444` | `7952:197082` |
| Withdraw confirmation | `7952:196669` | `7952:197209` |
| Empty | `7952:196893` | `7952:197335` |

Built by cloning the standalone frames (`7780:164592`, `7780:164850`, `7780:165106` and the mobile three), which already hold the header, "My teams and invitations" and "My entries" at the code's column width (760 desktop, 326 mobile), then adding what they lacked, in code order: the Tournaments button beside Register (10px gap, as `.grassroots-page__actions`), and after My entries the search field, team list and Load more cloned from the Browse page frames (`7597:134214`, `7597:134219`, `7597:134261`; mobile `7940:191592`, `7940:191597`, `7940:191630`) and widened to the column. The My entries section itself is the standalone frame's, not redrawn. The standalone originals are untouched.

The two Empty frames differ from their standalone twins on purpose: the standalone Empty frames draw a panel ("No entries yet / Open a tournament, pick an area and choose Enter your team…") that `MyEntriesSection.tsx` does not ship. The code prints one sentence, "You have not entered a team in a tournament yet. See tournaments", which CH-F15 already drew on mobile in `7940:191589`; the in-page Empty frames use that section (the standalone panel is kept in the clone, hidden, as `My entries (standalone empty state — hidden)`).

## 5. Backups and placement (task 4)

3 backups `ARCHIVED — <name> (before CH-F16)` at y 667000, x 6000, 6470, 6940 (below CH-F15's rows, whose lowest end was y 666372). New frames follow at y 669500, 670300, 671200, 672100, 673300 and 675136. No new top-level node is within 80px of another top-level node (checked against all 3583).

## 6. Checks

- Every touched or new frame: no visible text under 12px; no unbound solid fill outside instances; no new colour (new text binds `brand/navy` and `color/text/primary`); invented names only.
- Screenshots looked at (inline `node.screenshot()`): the redrawn result card (`7936:191500`) and Log Result frame, Fixture Manage `6377:17724`, a page-level error frame (mobile `7951:195296` and desktop `7951:194808`), a section-level error (`7951:197103`), two not-available frames (`7951:196657`, `7951:197674`), the My entries in-page frames `7952:196444` and `7952:197335`. A first pass left the score and "vs" at the start of the stacked card; fixed (card column now centres its children) before the final look.
- No `[COPY PENDING ...]` string found in any frame touched; none drawn.

## 7. Found, not changed, and not matched

- The public Fixtures empty frames (`7858:183063`, `7858:183855`) draw "No matches to show here yet. / Check back when the organisers publish the fixtures."; the code prints "No fixtures yet" and "Fixtures appear here once the organisers have published them." (and "No results yet" for Results). Not in this brief; left as drawn.
- Every older public tournament frame has a Fixtures, Results, Tables, Bracket tab bar with no Overview tab, and the loaded Fixtures frames carry the zone suffix on the meta line and no h2 "Fixtures" heading; the code draws an Overview tab and the h2. Only the new frames follow the code.
- The desktop My teams frames (`7597:134168`, `7597:134755`) are drawn in a 700px column and without the Tournaments button; the code column is 760px. The in-page frames use the 760px standalone base instead.
- Mobile navbar instances in the older tournament frames are 428px wide inside 390px frames (clipped); clones keep that.
- Not done: a real phone check, dark mode, tablet frames, admin frames, sign-in badges (`#55acee`).

Update 2026-12-08 (CH-F17, #831): the empty-state wording, the Overview tab and h2, the zone suffix on the Tables, Bracket and loading frames, the 760px My teams desktop frames with the Tournaments button and the navbar width on the touched frames are done in `docs/figma-f17-older-tournament-frames-report.md`. Still open: the 428px navbar on 18 other mobile frames.
