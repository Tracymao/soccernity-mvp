# Figma: Contest family leftovers (A19-C)

Branch `figma/web-contest-leftovers`. Decision Log #897, register Section 437 (the brief said #896 / 436; `main` already held both for A19-A). File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Date 2026-12-11. Figma and docs only.

**Target missed (first paragraph, as asked):** `not reached 0` was met. `rule only 0` was NOT: 15 states are `rule only` and 14 are `measured`. In every one of them the code renders the state but `docs/screens/web-states-sweep-3/INDEX.md` has no screenshot for it (Results: Did not place, Not entered, Show more, No placings, Private leaderboard; Predict rows, Enter Confirm / You're in / Empty / Refused; Vote sensitive, still-checked, move-offer, error, loading). Under the brief that is a failure of the sweep-3 coverage, reported here, not a pass. Re-run those with new shots.

Counts: `states in scope 76; opened both 39; measured 14; rule only 15; no screenshot (not built) 8; not reached 0; frames changed about 80; frames drawn 10; layers archived 8` (7 whole frames and 1 layer; none deleted). "Frames changed" is not counted node by node for the four delegated page groups.

**Which Dev numbers I saw.** `main` at `42e0c30` (A19-A merged, Decision Log #896 / register 436, `docs/screens/web-states-sweep-3/` present, 159 states). I worked from those PNGs plus the shipped code.

**How the work was done.** I did the Contest-page groups, the Final week carousel, the Final Entry post page and the archives myself. The Competition (web) section (about 90 frames) and the 14 Results frames were split between four sub-agents on disjoint frame sets (list/detail/rules; Results and notifications; Predict and Enter; Vote). Their ledgers are merged below; I did not re-open their frames beyond the script checks.

## Standing check

| | before | after |
|---|---|---|
| hash (7230:71662 filtered, first 2027 ids, djb2-xor) | 3527024778 | 3527024778 |
| queue `5794:8710` | 1100 x 620 | 1100 x 620 |
| top-level count | 4431 | 4449 |

Count: my 10 drawn frames explain 4441; the other 8 were added by other sessions between my two readings (I did not draw them). The hash did not move.

## Ledger (state | Dev shots | Figma id desktop / mobile | how checked | result)

Contest page (mine)

| state | Dev | Figma | how | result |
|---|---|---|---|---|
| Between weeks, winners | contest-between-weeks-winners 1280/390 | `5802:9183` / `5815:8948` | opened both (desktop; mobile via the 390 montage) | result card rows gap 8 to 6 (new `Result list` frame), card 144 to 140; copy, type, offsets match |
| Between weeks, no winners | -no-winners | `8025:244200` / `8025:244301` | opened both | matches |
| Between weeks, forfeited | -forfeited | NEW `8129:253683` / `8129:253722` | opened both | drawn: "Week 1 was forfeited." |
| Between weeks, before the final | -before-final | NEW `8129:253772` / `8129:253812` (clones of `8025:244155` / `8025:244245`, "The final opens at 08:00 on day 15.") | opened both | drawn. `8025:244155` / `8025:244245` ("One Place Filled") kept: same card with one winner |
| Between weeks, upcoming (week 1 opens) | contest-upcoming | `6716:27347` / `6716:27491` | opened both | matches (date text is sample data) |
| Entries so far, populated | contest-entries-so-far-populated | `2072:5584` / `5802:8655` | opened both | names Montserrat 14 to Inter Semi Bold 14; "Load more" button added (the Dev shot has a cursor); thumbs already the tint fill; rows 94 high, r12 match `ContestEntries.css` |
| Entries so far, empty | -empty | `8025:243967` / `8025:244110` | opened both | matches |
| Entries so far, error | -error | NEW `8129:254085` / `8129:254122` | opened both | drawn: "Couldn’t load the entries. Please try again shortly." |
| Entries so far, loading | -loading | NEW `8129:254170` / `8129:254211` | opened both (desktop Figma) | drawn: inline spinner |
| Forfeit pop-up | contest-forfeit-popup 1280/390 | `6671:28756` / `6671:28764` | measured (Dev opened, Figma frames not screenshotted) | body copy fixed; alert bar square; elevation-3 and 340 x 44 OK match the CSS |
| Final week carousel, last page of 5 / single page | final-week-carousel 1280/390 | `6836:29637`, `6836:29600` | opened both (desktop) | see changes below |
| Final week carousel, tile pressed (mobile) | same | `6838:29460` | opened both | panel 358 to 326 (the width Dev shows at 390) |
| Carousel, hover (desktop), single (mobile) | same | `6836:29561`, `6838:29502` | measured | same fixes by script |
| Carousel, hollow dots | same | `7750:148015` (mobile) / `7750:147975` | opened both (mobile) / measured (desktop) | already matched the code; unchanged |
| Final Entry (post page opened from the carousel) | bants-post-page 1280 | `6836:29397` / `6836:29312` | opened both (desktop); mobile Figma opened, Dev 390 not | title to Montserrat, Report trigger added, desktop column 796 to 780 |

Competition (web) section and Results frames (sub-agents; ids are those in the section listing)

| state | Dev | Figma D / M | how | result |
|---|---|---|---|---|
| Competitions list populated / loading / empty / error | competitions-list, -loading, -list-empty, -list-error | `7551:108053`/`7551:108244`, `7552:108208`/`7552:108339`, `7552:108381`/`7552:108498`, `7552:108526`/`7552:108645` | opened both | brief clamped to 2 lines; Show more added and centred; others matched |
| Detail: Commentary open, Voting, Waiting, Prediction entered, Not eligible (consent), Limit reached, Not open yet, Loading, Error, Not found | competition-detail-* | `7553:109023`, `7553:109200`, `7554:109137`, `7553:108804`, `7554:109370`, `7554:109573`, `7554:109760`, `7574:114390`, `7574:114544`, `7574:114662` (+ mobile ids in the section) | opened both | matched; no change |
| Detail: Prediction not entered | none | `7553:108597` / `7553:108745` | measured | matches CSS |
| Detail: Not eligible (age) | competition-detail-not-eligible-age | NEW `8131:255169` / `8131:255315` | opened both | drawn, placed outside the section (its lower area overlaps `Competition (admin)`) |
| Competition rules modal | none (INDEX: not retaken for the Competition modal) | `7555:109683` / `7555:109774` | no screenshot; numbers vs TSX/CSS | title and close glyph Montserrat to Inter; list indent |
| Results: Placed | competition-detail-published-results | `7544:107082` / `7544:107293` | opened both (own-result panel is rule only) | page chrome, podium, table restyled |
| Results: Commentary; notification rows | published-results; none | `7544:108059`/`7544:108270`; `7560:112185`/`7560:112494` | measured | restyled |
| Results: Did not place, Not entered, Show more, No placings, Private | none | `7544:107423`, `7544:107742`, `7544:108400`, `7544:108811`, `7544:108970` (+ mobile ids) | rule only | restyled from `CompetitionResultsSection.tsx` / CSS |
| Predict: Start; Enter: Picker | competition-predict; competition-enter | `7557:110201`/`7557:110322`; `7558:110551`/`7558:110699` | opened both | Picker mobile fixed |
| Predict: Rows, Enter: Confirm / You're in / Empty / Refused | none | `7557:109818`/`7557:110054`, `7558:110758`, `7558:110927`, `7558:111096`, `7574:114950` (+ mobile) | rule only | fixed (see below) |
| Predict: Loading / Error / Not eligible; Enter: Loading / Error / Closed / Limit / Not eligible | none | `7557:110354`, `7557:110519`, `7557:110666`, `7574:114780`, `7574:114942`, `7574:115079`, `7574:115210`, `7574:115341` (+ mobile) | measured | matched (tick font only) |
| Vote: Tiles, Empty | competition-vote-entries, -empty | `7560:111089`/`7560:111245`, `7560:111891`/`7560:112009` | opened both | fixed |
| Vote: Sensitive, Still checked, Move offer, Error, Loading | none | `7560:111312`, `7560:111491`, `7560:111660`, `7560:112038`, `7574:115472` (+ mobile) | rule only | fixed |

## Frames restyled and what changed

Mine: result card list gap (2 frames); Entries so far name font (2) and Load more (2); forfeit body copy and bar radius (2); carousel panels `6836:29561 / 29600 / 29637`, `6838:29460 / 29502`: line heights 22 / 20 / 20, 12px gaps, 4px top margin on the tiles, a play disc on every tile (only the first had one), 44px pager dots (hollow ring and solid dot as the code draws them), mobile names centred, mobile panel width 326; Final Entry `7740:148064` / `7740:148011`: title Montserrat 600, back arrow Semi Bold, Report trigger (Inter Medium 13, 32 high, secondary text) added next to Follow, desktop column 796 to 780 (`PostPage.css` max-width).

Sub-agents (details in their ledgers above): list brief clamp and Show more; rules modal fonts; Results page chrome (gap 32, Bold 32/24 titles, podium, table, mobile rows, medal number Inter Bold 14); notification rows (page fill to `color/background/page`, 32 titles, 20 gaps, mobile page header); Predict (saved tick bound to `brand/green`, arrow font, failed-row copy), Enter (thumbs 56 on mobile, primary buttons 200 wide on mobile, You're in actions stacked); Vote (eyebrow, intro, Montserrat names, selected tile padding, sensitive cover, offer wrapping, header added to Empty).

## Archived, not built

Archived whole (hidden, renamed `ARCHIVED — not built yet`, moved to y + height + 400; none deleted): the showcase sets and Home Feed showcase frames `6697:26234`, `6697:27448`, `6841:29675`, `6843:29675`, `6661:26929`, `6661:29200` (INDEX: contest-showcase-sets, not built) and the Promo / Contest Carousel Banner `2130:3389` (INDEX: not built). Also hidden: the mobile inline "Mark all as read" inside `7560:112497` (layer `ARCHIVED — inline Mark all as read`). Weekly results `5528:7260` / `5545:7394` were already archived and are untouched (checked hidden).

**Caution for the founder:** INDEX row 77 searched only for the word "showcase". The Final week carousel itself IS built (`FinalWeekCarousel.tsx`, whose CSS comment cites these sets as its source). The carousel states stay drawn in `6836:*` and `7750:*`; the archived sets and the two full Community Home Feed pages are the older drawings of the same module. They are hidden, not deleted, so this is reversible.

## Older-name pairs resolved
None new. Between weeks "One Place Filled" and the new "Before the Final" are different states (data-dependent note line), both kept.

## Figma only
Mobile inline "Mark all as read" (archived); the Results "Matches" block and "Your pick" chip are drawn for a Prediction sample while the Dev shot is Commentary (kept, the code renders them for predictions).

## Code only (not drawn)
Contest page: optional "Weekly winners so far" and "Monthly winners" blocks under the state (data-dependent; Dev winners shot shows them), `week_forfeited` page (A16-H frame stays), contest-completed, final-live/upload/no-final pages (other prompts own the page frames). Interaction shots: hover, focus, press on tiles, arrows, dots, cards, buttons. Competition: not-found / closed / logged-out variants of Predict and Enter, hand-scored results table, "Couldn’t load more", per-tile vote error, the mid-page load error.

## Copy fixes
| frame | old | new |
|---|---|---|
| `6671:28760`, `6671:28768` | Fewer than 3 entries were submitted for Week 2. No winners were chosen… | Fewer than 3 entries were submitted for this week. No winners were chosen, and no placement points were awarded. (API reason is "…for this week.") |
| `7557:110019`, `7557:110166` | Not saved. That didn’t work. Please try again. | Not saved. Too many changes at once. Wait a moment, then try again. |
| `7558:110668`, `7558:110727` | …keep it fair | …keep it fair. |
| Vote frames (12) | eyebrow "Best take on the derby"; intro without the closing time | "December Commentary Challenge" in uppercase; "…Voting ends Mon 14 Dec, 18:00." |
| `8131:255169` / `8131:255315` (new) | n/a | "This competition isn’t open to your age group." |

## Checks
Text sizes, outside-frame and overlap scripts over every touched frame (mine: 31 frames; agents: all theirs): 0 under 12px, 0 outside, 0 overlapping (the rules modal flags only the dimmed page behind the scrim). Premium rail check: no rail in any touched frame, 0 stale. Tablet: no tablet (700 to 999) frames exist in this family; none drawn.

## Possible code defects found (for Dev, not changed)
1. `competition-chip--entered` is rendered on the Vote tile, but the CSS only has `.competition-mine--entered`, so the "Your vote" chip is unstyled text. Figma follows the code.
2. Results mobile score cell is fixed 72px with `overflow:hidden`; "92% accuracy" (about 80px) would clip. Figma lets the cell hug.
3. `/posts/:id` for a final entry: no Dev screenshot of a revealed final entry with a video exists.

## Not matched or not checked
- Forfeit pop-up, carousel hover and mobile single, 7750 desktop: numbers only, Figma not screenshotted.
- Final Entry mobile: Dev 390 not opened. The Figma post page does not show "Posted in a Banter Room" (Bants only).
- Desktop carousel panels are 796 and 552 wide; Dev at 1280 shows 648 (feed column width depends on the viewport). Widths not changed.
- The Forfeit pop-up frames still draw only the dialog on a scrim, not the Contest page behind it.
- 15 `rule only` and 14 `measured` states above; the sub-agents' Figma screenshots were opened for the states marked so, not for the rest.
- Mobile Dev crops were viewed whole, not pixel-diffed. Dark mode not checked.
- Contest title "Contest" vs Dev "September Contest": data (`cycle.title`), left.
- The Competition (web) section overlaps `Competition (admin)` in its lower region (pre-existing); the mobile Results "Show more" frame `7544:108643` runs 43px into the section's top edge (reported by the sub-agent).
