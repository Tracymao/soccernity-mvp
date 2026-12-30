# FA-3 run 20 (2026-12-30)

Figma and docs only. No code changed in this run. Light mode only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

Web ledger file rows 793 to 856: the Leaderboard's Overall, Contest and Competition tabs, and the Contest page.

## Totals

| | Admin ledger | Web ledger |
|---|---|---|
| Rows done this run | 0 | 64 |
| exists | 0 | 18 |
| drawn | 0 | 30 |
| fixed | 0 | 16 |
| no screen | 0 | 0 |
| **Rows left "to check"** | **0** of 1,074 | **730** of 1,594 |

- New frames: **60**, each with a label 48px above, named `Web — Sports — <page>, <state> — Desktop|Mobile (FA)`. 30 are desktop (1440 wide) and 30 are phone (390 wide).
- The run stopped at the cap.

## Rows drawn

| Area | Rows drawn |
|---|---|
| Leaderboard, Overall tab | page loading, loading more, load-more error, load error, rows loading, empty after reset, all-time by region, highlighted club in search |
| Leaderboard, Contest tab | finalists being confirmed, no winner, no contest, load error, region loading |
| Leaderboard, Competition tab | hand-scored results, "Show more" loading, "Show more" error |
| Contest page | logged out, loading, load error, more entries loading, already entered, cannot enter, voting open, week forfeited, final upload (can upload, entry in, not a finalist), final live, no final, month over with winners |

## What changed in existing frames

No layer was deleted. Replaced layers are hidden and renamed "ARCHIVED …".

- **Phone Leaderboard frames (46):** the filter bar was stretched across the screen. The toggles, club field and dropdowns now have the widths the code gives them.
- **Contest tab frames (24):** added the "Past contests ›" link, which the code always shows with the contest.
- **Contest tab, no winners yet** (`8025:244767`, `8025:245017`): the line now reads "No weekly winners yet this month."
- **Contest tab, region with no entries** (`7537:105165`, `7537:105811`): the empty card is replaced by the single tinted line the code shows.
- **Competition tab empty messages (12 frames):** plain text is now the tinted line.
- **Competition tab loading** (`7542:107860`, `7543:108907`): tinted blocks replaced by circle and bar rows.
- **Competition tab loading and error (4 frames):** the competition picker is hidden, as it is not shown yet in those states.
- **Club search loading** (`7543:110087`, `7543:110429`): placeholder bars hidden. The code shows "Loading clubs…" only.
- **Club search error** (`7543:110647`, `7543:110987`): "Try again" is a bordered button, not a link.

## How each row was checked

| Method | Web rows | Admin rows |
|---|---|---|
| opened both (frame screenshot beside the shot) | 63 | 0 |
| no shot (from the code) | 1 | 0 |
| checked the code (no screen) | 0 | 0 |
| rule only | 0 | 0 |

- The one row with no shot is the open region list. The code uses the browser's own dropdown, so the sweep image is blank. The existing frame draws it as a menu and was left as it is.
- Side-by-side pictures show layout, wording and state, not 1px differences.
- Shots and frames use different sample names, dates and numbers. Some frames show a different point in the month from the shot (for example, region with no entries during the final).
- The forfeit pop-up frames draw the dialog on its scrim without the Contest page behind it.
- The new frames were script-checked: no text under 12px. One phone club-search frame holds a taller page behind its sheet, clipped by the frame, as its source frame does.
- New frames, their labels and all Leaderboard frames overlap nothing.

## Colour binding

- No new variable or colour.
- Eight unbound paints carried over by cloning were bound to existing variables. The new frames have no unbound paint. Component instances and vectors were left out of the check.

## Standing check

- Top-level nodes: 7,426 before, 7,546 after. The 120 extra are the 60 new frames and their 60 labels.
- Hash of the original 7,426 top-level ids, in order: `3414480005` before and after.
- Node count, not looking inside component instances: 667,260 before, 674,457 after.

| Where (block of top-level nodes, by start) | Extra nodes | From |
|---|---|---|
| New frames and labels (7,426 on) | 7,071 | the 60 frames |
| 200 | 16 | "Past contests" link on 8 frames |
| 600 | 12 | "Past contests" link on 6 frames |
| 2200 | 90 | "Past contests" link and region line (16), 12 Competition empty lines (24), 2 loading lists (50) |
| 4200 | 8 | "Past contests" link on 4 frames |

Every other block has the same count and ids as before the run. The count does not show edits that only change text, size, visibility or names.

## For the founder

Nothing new from this run.

## Not done

- Dark mode was not looked at.
- No tablet frames.

## Next run

Starts at web ledger file row 857 (Contest page, month over with no winner), then the voting page, past contests and Competitions.
