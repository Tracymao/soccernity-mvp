# FA-3 run 13 (2026-12-29)

Figma and docs only. No code changed. Light mode only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

Web ledger file rows 355, 357, 358, 360 to 406, 409 and 410: the conversation page states, message menu, edit and delete states, conversation menu, toasts and dialogs, New message, and the first own profile states.

## Totals

| | Admin ledger | Web ledger |
|---|---|---|
| Rows done this run | 0 | 52 |
| exists | 0 | 13 |
| drawn | 0 | 35 |
| fixed | 0 | 4 |
| **Rows left "to check"** | **0** of 1,068 | **1,178** of 1,594 |

- New frames: **60**, each with a label 48px above, named `Web — Community — ... (FA)`: 25 rows with desktop and phone frames, and 10 rows where one of the two already existed.
- The run stopped at the 60-frame cap.

## Rows drawn or completed

| Area | Rows |
|---|---|
| Conversation page | not found, under 16, direct visit, empty, load earlier, load earlier loading, typed, sending, send error, send refused |
| Message actions | own menu, own menu after the edit window, their menu, edit bar, edit saving, edit error, delete choice (own, theirs), delete confirm (everyone, me), deleting, delete error |
| Conversation menu and dialogs | menu, marked read, mark read error, blocked, block dialog, three delete chat states, five report states |
| New message | signed out, idle, searching, results, load more, no results, error, starting, start error, refused |
| Own profile | signed out, loading, error, with pictures, details not set, followers list, following list |

## What changed in existing frames

- **Edit bar, phone** (`6977:47266`, `47322`, `47378`, `47437`): the field and Save are stacked full width, as the code lays them out at 600px and below. `47378` and `47437` are 902px high to fit.
- **Edit bar, saving** (`6977:47322`, `6979:47495`): the disabled Cancel has its grey box.
- **Edit bar, unchanged text** (`6977:47266`, `6979:47288`): Save is disabled.
- **Followers list** (`8554:294833`, `8554:295251`): added "Load more", which the code shows when there are more followers.

No layer was deleted.

## How each row was checked

| Method | Rows |
|---|---|
| opened both (frame screenshot beside the shot) | 52 |
| no shot | 0 |
| measured | 0 |
| rule only | 0 |

- Side-by-side pictures show layout, wording and state, not 1px differences.
- Shots and frames use different sample names, messages and dates. That was not treated as a difference.
- The block, report and report context rows are matched to frames that show the dialog on its own or over another page, not over the conversation.
- The New message error frames show the line used when there is no server answer ("Couldn't search right now."). The shot shows the server answer line. Both are in the code.
- The pictures on the two "with pictures" frames are made-up stripes. The header avatar in the navbar was left as it was.
- The new frames were script-checked: no text under 12px, nothing past a frame edge, no frame or label overlapping another, labels present. Rows were then re-spaced.

## Colour binding

- No new variable or colour.
- A script found no unbound solid paint in the new frames after one fix, leaving out component instances and vectors.
- The fix: the Posts, Media and Saved tab labels copied from the older own profile frames (`7586` set) had unbound paints. The copies are now bound. The older frames were not changed; the close-out run should list them.

## Standing check

- Top-level nodes: 6,590 before, 6,710 after. The 120 extra are the 60 new frames and their 60 labels.
- Hash of the original 6,590 top-level ids, in order: `3451228100` before and after.
- Node count, not looking inside component instances: 589,525 before, 595,662 after.

| Where (block of top-level nodes, by start) | Extra nodes | From |
|---|---|---|
| New frames and labels (6,590 on) | 6,131 | the 60 frames |
| 1200 | 2 | the two disabled Cancel boxes |
| 5000 | 4 | the two Load more buttons |

Every other block has the same count as at the end of run 12. The count does not show edits that only change text, size or paint.

## For the founder

1. When sending a message fails, the line shown ends with the status number: "Couldn't send that message (500)." The New message page does the same ("Couldn't start that conversation (500).", "Couldn't search (500)."). The frames show what the code writes.
2. The open items in the earlier run reports still stand.

## Not done

- No frame was checked in dark mode.
- Own profile link hover and link focus (file rows 407 and 408) are still "to check": each needs a new phone frame.

## Next run

Start at file row 407 of `docs/figma-full-ledger-web.tsv` (407, 408), then row 411 onwards.
