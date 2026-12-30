# FA-3 run 17 (2026-12-30)

Figma and docs only. No code changed in this run. Light mode only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

Web ledger file rows 608 to 700, except row 609 (already done) and row 615 (not done): the rest of Match centre, legal pages, the kickoff alert card, the match list, app-wide states, header, drawer, not-found and coming-soon pages, Home and the Live filter. Also the admin changes from pull request #1465, which the admin ledger did not yet cover.

## Totals

| | Admin ledger | Web ledger |
|---|---|---|
| Rows done this run | 21 | 91 |
| exists | 0 | 34 |
| drawn | 6 | 40 |
| fixed | 15 | 13 |
| no screen | 0 | 4 |
| **Rows left "to check"** | **0** of 1,074 | **887** of 1,594 |

- New frames: **60**, each with a label 48px above, named `Web|Admin — <page> — <state> (FA)`. 44 are desktop (1440 wide) and 16 are phone (390 wide).
- The run stopped at the cap.
- The admin ledger has 6 more rows than before, one for each confirmation pop-up.

## Rows drawn or completed

| Area | Rows drawn |
|---|---|
| Admin confirmation pop-ups (#1465) | uphold appeal, overturn appeal, approve date of birth correction, approve picture, approve reported video, approve profile picture |
| Match centre | H2H loading; header loading, error and not found; lineups, momentum, standings and video empty, error and loading; summary and statistics states; live, postponed and scheduled; penalty shoot-out; top scorers error |
| App-wide | restoring session screen, route progress bar, Terms banner while stuck |
| Drawer | profile not loaded (phone only) |
| Home | hero card with another league picked, one league (phone), no matches today |
| Sports Hub | Live filter with matches and with none |

Where a phone frame already existed for a match centre state, only the desktop frame was drawn.

## What changed in existing frames

- **Admin wording** (15 frames, from the code after #1465, no new shot): `6649:25463`, `6649:25952`, `8625:316568`, `8625:318108`, `8625:318303`, `8626:317462`, `8626:317685`, `8626:317908`, `8626:318131`, `8626:318352`, `8626:318577`, `8626:318798`, `8626:319019`, `8626:319246`, `8626:319467`.
- **Lineups** (`667:1952`, `5825:9207`): added "Missing players".
- **Lineups empty, phone** (`7144:71644`): added the "Expected lineups" card.
- **Header error and summary error, phone** (`7144:70661`, `7144:70877`): added "Try again".
- **Standings without zones** (`7490:100999`, `7490:102332`): the "Top scorers" card was hidden; it now shows.
- **Kickoff alert state sheets** (`6992:58498`, `6992:59734`): added the tooltips.
- **Account menu and drawer** (masters `2841:5361`, `2841:5363`, `5870:10689` and the sheet `7833:176348`): added "Contest". Every copy of these components now shows it.
- **Header and menu state sheets** (`7831:177161`, `7831:178439`): added the icon name tooltip, updated captions and rules text, and made some stages taller so "Log out" is not cut off.

No layer was deleted. Where wording changed, the text was edited in place.

## How each row was checked

| Method | Web rows | Admin rows |
|---|---|---|
| opened both (frame screenshot beside the shot) | 87 | 0 |
| no shot (from the code) | 0 | 21 |
| checked the code (no screen) | 4 | 0 |
| rule only | 0 | 0 |

- Side-by-side pictures show layout, wording and state, not 1px differences.
- Shots and frames use different sample names, matches and pictures. That was not treated as a difference.
- The four "no screen" rows: the contest showcase is not built, the date picker is the browser's own, and the two router rows have no screen of their own.
- "Skip to content" is drawn on the sign-in page only (`8644:391944`, `8644:392185`). The link is the same on every page.
- The new frames were script-checked: no text under 12px and nothing outside its frame. New frames, their labels and the changed frames overlap nothing. Rows of new frames were then re-spaced.

## Colour binding

- No new variable or colour.
- The gold border on the match header card (`#dba111`) has no variable, so the new match frames use the neutral border. Older frames were left as they were.
- **8 yellow card marks** on the new live match frames keep the code's gold (`#dba111`) as a raw fill. Drawing a yellow card green or navy would be wrong, and no variable holds this colour.
- The new frames have no other unbound paint. Component instances and vectors were left out of the check.

## Standing check

- Top-level nodes: 7,068 before, 7,188 after. The 120 extra are the 60 new frames and their 60 labels.
- Hash of the original 7,068 top-level ids, in order: `488705547` before and after.
- Node count, not looking inside component instances: 628,680 before, 641,493 after.

| Where (block of top-level nodes, by start) | Extra nodes | From |
|---|---|---|
| New frames and labels (7,068 on) | 12,751 | the 60 frames |
| 0 | 11 | "Missing players" on the desktop lineups frame |
| 200 | 4 | "Contest" in the two account menu masters |
| 400 | 14 | "Missing players" on the phone lineups frame; "Contest" in the drawer master |
| 1400 | 22 | tooltips on the two kickoff alert sheets |
| 1800 | 7 | two "Try again" buttons and the "Expected lineups" card |
| 3200 | 4 | header tooltip and drawer "Contest" row on the state sheets |

Every other block has the same count and ids as at the end of run 16. The count does not show edits that only change text, size, paint, visibility or position.

## For the founder

1. The Terms and Privacy draft banner is see-through while it is stuck to the top, so page text shows through it. The code gives it a translucent green background. The frames draw it as the code has it.
2. The match header card's gold border and the yellow card marks use a third colour, outside the green and navy palette. Either the code changes or the colour gets a variable.
3. The drawer reference frame `6785:29485` draws the logo as a green dot.
4. The open items in the earlier run reports still stand.

## Not done

- Row 615 (lineups shown as team lists, when no formation is sent): no frame has this and the cap was reached.
- No frame was checked in dark mode.

## Next run

Start at file row 615 of `docs/figma-full-ledger-web.tsv` (lineups as team lists), then carry on from row 701.
