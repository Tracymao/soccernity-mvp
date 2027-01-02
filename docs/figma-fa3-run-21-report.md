# FA-3 run 21 (2026-12-30)

Figma and docs only. No code changed in this run. Light mode only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

Web ledger file rows 857 to 935: the end of the Contest page, the voting page, past contests, and the Competitions list, detail, results, enter and predict screens.

## Totals

| | Admin ledger | Web ledger |
|---|---|---|
| Rows done this run | 0 | 79 |
| exists | 0 | 47 |
| drawn | 0 | 30 |
| fixed | 0 | 2 |
| no screen | 0 | 0 |
| **Rows left "to check"** | **0** of 1,074 | **651** of 1,594 |

- New frames: **60**, each with a label 48px above, named `Web — Sports — <page>, <state> — Desktop|Mobile (FA)`. 30 are desktop (1440 wide) and 30 are phone (390 wide).
- The run stopped at the cap.

## Rows drawn

| Area | Rows drawn |
|---|---|
| Contest page | month over with no winner |
| Voting page | logged out, loading, load error, not open, no entries, voted, vote saving, second vote refused, loading more |
| Past contests | logged out, loading, loading more, load-more error, month with no winners, month not found |
| Competitions list | logged out, "Show more" busy, "Show more" error |
| Competition detail and results | pick and entry states, hand-scored results, "Show more" loading, "Show more" error |
| Competition enter and predict | not found, post states, older posts loading, older posts error, confirm a sensitive post, entering, picks closed |

## What changed in existing frames

No layer was deleted.

- **Post picker** (`7558:110551`, `7558:110699`): added the "Not approved" row that the code and the shot show.
- **Voting page, desktop** (`2094:994`): height grown from 902 to 928, so its body no longer hangs below the frame.
- **Vote button component** (`6670:28347`, `6670:28351`): fill, outline and label colours were not bound to variables. They are now. No change in light mode.

## How each row was checked

| Method | Web rows | Admin rows |
|---|---|---|
| opened both (frame screenshot beside the shot) | 79 | 0 |
| no shot (from the code) | 0 | 0 |
| checked the code (no screen) | 0 | 0 |
| rule only | 0 | 0 |

- All 60 new frames were opened.
- Side-by-side pictures show layout, wording and state, not 1px differences.
- Shots and frames use different sample names, dates and numbers.
- Several existing frames show a prediction competition where the shot shows a commentary one. The state is the same.
- The private-leaderboard frame, and the two new "Show more" results pairs, also show the "You placed" panel, which the shots do not.
- The row for the plain post picker points at the new post-states frames. Its shot has two posts and no "Show older posts".
- The Community banner frames show posts in the feed where the shot shows an empty feed.
- The forfeit pop-up frames draw the dialog on its scrim without the page behind it.

## Colour binding

- No new variable or colour.
- The new frames have no unbound paint (component instances' insides and vectors left out), after the vote button component was bound.

## Standing check

- Top-level nodes: 7,546 before, 7,666 after. The 120 extra are the 60 new frames and their 60 labels.
- Hash of the original 7,546 top-level ids, in order: `2058480898` before and after.
- Node count, not looking inside component instances: 674,457 before, 678,192 after.

| Where (block of top-level nodes, by start) | Extra nodes | From |
|---|---|---|
| New frames and labels (7,546 on) | 3,725 | the 60 frames and 60 labels |
| 2200 | 10 | the "Not approved" row on the two post picker frames |

Every other block has the same count and ids as before the run. The count does not show edits that only change text, size, visibility or colour binding.

- No new or changed frame overlaps another, except that the desktop voting page still crosses the large "Contest" heading text on the canvas, as it did before this run.

## For the founder

- When loading more fails, the error line sits above the button on the Competitions list and Past contests, and below the button on competition results. The frames follow the code. Say if they should match.

## Not done

- Dark mode was not looked at.
- No tablet frames.

## Next run

Starts at web ledger file row 936 (predict screen, adding an entry), then the pick rows, competition voting and what follows.
