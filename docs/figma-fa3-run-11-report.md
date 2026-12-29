# FA-3 run 11 (2026-12-29)

Figma and docs only. No code changed. Light mode only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

Web ledger file rows 223 and 226 to 271, then 273 to 275: the Community feed's post cards, comments, own-post menu, report dialog, composer and first upload states.

## Totals

| | Admin ledger | Web ledger |
|---|---|---|
| Rows done this run | 0 | 50 |
| exists | 0 | 14 |
| drawn | 0 | 32 |
| fixed | 0 | 4 |
| **Rows left "to check"** | **0** of 1,068 | **1,312** of 1,594 |

- New frames: **60** (the cap for one run), each with a label 48px above, named `Web — Community — ... (FA)`. 29 desktop and 31 phone: 28 rows got both, the Messages window has no phone version (it is not shown at 820px or less), and three phone frames sit beside existing desktop frames.
- Post card, comment and composer states are drawn as card-level frames (616px and 390px), as the earlier card and upload frames are.

## Rows drawn or completed

| Area | Rows |
|---|---|
| Feed | competition compose banner, Messages window open at 1200px |
| Post card | follow requested, follow busy, action error, contest label, context lines |
| Comments | loading, empty, load error, retrying, load more error, sending, add error, refused, turned off |
| Own post | menu on a video post, Feature on Home panel, settings off, settings saving, and phone frames for settings error, deleting and delete error |
| Report and composer | reported note, typed, over limit, posting, error, refused, contest submitting, contest success, already entered |

## What changed in existing frames

- **Comments open** (`7746:148022`, `7746:148120`): added a comment hidden by the post author and the "Load more comments" button.
- **Own post comments** (`7746:148072`, `7746:148170`): the count said 0 comments above two comments.
- **Disabled Reply and Post buttons** in ten comment and upload frames showed as solid navy with the label hidden. They now use the faded fill.
- **Upload frames** (`7749:...`): the count reads "0/3000" as the code writes it.
- **Media checking, phone** (`6848:29780`): the progress bar ran past its box and the Picture and Video buttons sat on the text box. Both are inside now.
- **1200px feed** (`8094:255026`): one unbound text paint bound to the secondary text variable.

No layer was deleted.

## How each row was checked

| Method | Rows |
|---|---|
| opened both (frame screenshot beside the shot) | 50 |
| no shot | 0 |
| measured | 0 |
| rule only | 0 |

- Side-by-side pictures show layout, wording and state, not 1px differences.
- Shots and frames use different sample names, posts and dates. That was not treated as a difference.
- Where a frame shows the code's fallback error text and the shot shows a made-up server message, the row says so in its ledger note (report error, comment settings error, delete error, contest entry error).
- The video on the own-post menu and Feature on Home frames is a placeholder block.
- The 60 new frames were script-checked: no text under 12px, nothing past a frame edge, no frame overlapping another, labels present. Texts do not overlap, except where a menu or panel opens over the post, as in the app. Rows were then re-spaced.

## Colour binding

- No new variable or colour.
- A script found no unbound solid paint in the 60 new frames after one fix, leaving out component instances and vectors.
- Existing frames fixed in this run were not swept for older raw paints.

## Standing check

- Top-level nodes: 6,352 before, 6,472 after. The 120 extra are the 60 new frames and their 60 labels.
- Hash of the original 6,352 top-level ids, in order: `3957183278` before and after.
- Node count, not looking inside component instances: 582,279 before, 586,118 after.

| Where | Extra nodes |
|---|---|
| The 60 new frames and their labels | 3,805 |
| The two comments open frames | 34 |

The only block of 200 top-level nodes whose count changed is the one holding the comments frames. The count does not show edits that only change text, size or paint.

## For the founder

1. The "already entered" contest message has no full stop: "Your entry is locked in You can enter again when next week's round opens." (`PostComposer.tsx`). The frames show it as the code writes it.
2. The open items in the earlier run reports still stand.

## Not done

- No frame was checked in dark mode.
- `community-composer-contest-cannot-enter` (file row 272) is still "to check": the run reached its cap.

## Next run

- PR #1451 merged after this run's checks: at 560px and below, long usernames in post cards now wrap. Phone post-card frames that still cut a long name short need that change.

Start at file row 272 of `docs/figma-full-ledger-web.tsv`, then row 276 onwards (the remaining upload states).
