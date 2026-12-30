# FA-3 run 19 (2026-12-30)

Figma and docs only. No code changed in this run. Light mode only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

Web ledger file rows 732 to 792: the blog article states, the search page, the Contact Us page, the Report a concern page and the logged-out Leaderboard.

## Totals

| | Admin ledger | Web ledger |
|---|---|---|
| Rows done this run | 0 | 61 |
| exists | 0 | 18 |
| drawn | 0 | 40 |
| fixed | 0 | 3 |
| no screen | 0 | 0 |
| **Rows left "to check"** | **0** of 1,074 | **794** of 1,594 |

- New frames: **60**, each with a label 48px above, named `Web — <page> — <state> — Desktop|Mobile (FA)`. 40 are desktop (1440 wide) and 20 are phone (390 wide). The 20 rows with no phone shot have a desktop frame only.
- The run stopped at the cap.

## Rows drawn or completed

| Area | Rows drawn |
|---|---|
| Blog | "See More" expanded, article loading and load error |
| Search | signed out; "For you" loading, error, retrying, no results, results, empty group, load more; videos loading, error, filled and open; trending tab loading, error, empty and no posts; news tab loading, error, empty and load more; sport tab, its loading, error, empty and load more |
| Search side panels | filled, loading, load errors, empty, refreshing, refresh failed, "See more" expanded, and follow states (following, requested, busy, failed) |
| Leaderboard | logged out |

Rows that already had a matching frame: three search tabs, nine Contact Us states and six Report a concern states.

## What changed in existing frames

- **Blog article with inline images** (`8047:247529`, `8047:248032`): the comments block is hidden and renamed "ARCHIVED Comments". The code has no article comments (Decision Log #879). The footer moved up and both frames are shorter.
- **Search, sport tab results** (`8563:304037`): added the "Load more clubs" button.
- **Report submitted** (`6947:40427`, `6947:40905`): the tick disc is now solid green with a navy tick, as in the code.
- **Invitation success email** (`8048:247686`): moved down 700px, because the article frame above ran into it. Nothing in it changed.

No layer was deleted.

## How each row was checked

| Method | Web rows | Admin rows |
|---|---|---|
| opened both (frame screenshot beside the shot) | 61 | 0 |
| no shot (from the code) | 0 | 0 |
| checked the code (no screen) | 0 | 0 |
| rule only | 0 | 0 |

- Side-by-side pictures show layout, wording and state, not 1px differences.
- Shots and frames use different sample names, posts, matches and pictures. Video tiles and the open video are tinted boxes in Figma.
- The new frames were script-checked: no text under 12px and nothing outside its frame. New frames, their labels and the changed frames overlap nothing.

## Colour binding

- No new variable or colour.
- The new frames have no unbound paint. Component instances and vectors were left out of the check.

## Standing check

- Top-level nodes: 7,306 before, 7,426 after. The 120 extra are the 60 new frames and their 60 labels.
- Hash of the original 7,306 top-level ids, in order: `3460842309` before and after.
- Node count, not looking inside component instances: 659,723 before, 667,260 after.

| Where (block of top-level nodes, by start) | Extra nodes | From |
|---|---|---|
| New frames and labels (7,306 on) | 7,535 | the 60 frames |
| 5000 | 2 | the "Load more clubs" button |

Every other block has the same count and ids as before the run. The count does not show edits that only change text, size, paint, visibility or position.

## For the founder

1. On phones, the search page shows no videos block and no side panels. The frames follow the code.
2. The open items in the earlier run reports still stand.

## Not done

- No frame was checked in dark mode.

## Next run

Start at file row 793 of `docs/figma-full-ledger-web.tsv` (Leaderboard loading). No frame was found by its wording for the loading, "load more", error and reset states. The older phone Leaderboard frames draw the filter buttons wider than the shots do.
