# FA-3 run 2 (2026-12-28)

Figma and docs only. No code changed. Light mode only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

## Totals

| | Admin ledger | Web ledger |
|---|---|---|
| Rows done this run | 71 | 0 |
| drawn | 60 | 0 |
| fixed | 1 | 0 |
| exists | 10 | 0 |
| **Rows left "to check"** | **626** of 1,068 | **1,585** of 1,594 |

- New frames: **60** (the cap), each with a label 48px above, named `Admin — <page> — <state> (FA)`.
- Fixed frame: `6879:31599` (contact enquiry, escalate restricted).

## Families covered

| Family | Rows | Notes |
|---|---|---|
| Clubs | 1 | "load more busy", left over from run 1 |
| Create competition | 2 | |
| Manage competition | 22 | dates, scores, results, fixtures |
| Competitions list | 8 | |
| Console loading | 1 | |
| Contact enquiries and enquiry detail | 24 | |
| Contest overview | 2 | all three warnings; completed month |
| Contest cycle detail | 11 | no frame of this page existed before |

## How each row was checked

| Method | Rows |
|---|---|
| opened both (frame screenshot beside the shot) | 71 |
| measured | 0 |
| rule only | 0 |

- The per-row method is in the note column of the ledger.
- Side-by-side pictures show layout, wording and state, not 1px differences.
- Shots and frames use different sample names. That was not treated as a difference.
- The 60 new frames were also script-checked: no text under 12px, no text outside its frame, no overlaps between them, names and labels correct, and every solid fill and stroke outside component instances bound to a variable. 16 white fills on four competitions list frames were bound during this check.

## Standing check

- Top-level nodes: 5,278 before, 5,398 after. The 120 extra are the 60 new frames and their 60 labels.
- Hash of the original 5,278 top-level ids, in order: `1000719596` before and after.
- Node count of those 5,278, not looking inside component instances: 529,282 before, 529,286 after. All 4 extra nodes are in `6879:31599`. The other 26 blocks of top-level nodes match by count and hash.
- The old restricted callout in `6879:31599` is in a hidden frame, `ARCHIVED — restricted callout`. Nothing was deleted from any frame that existed before this run.

Run 1 could not compare the total node count. Leaving out what is inside component instances gives a count that repeats, so later runs can use it.

## For the founder

1. Contest cycle detail: a completed month with no final, or no winner, still says "Finalists are set after week 3" under "Week 4 final" (`CycleOverview.tsx:166`). The frames follow the code.
2. Some older moderator frames (for example `8385:269818`, `8514:292432`) show the super admin sidebar. The code hides Articles, Categories, Media and Settings from moderators. Left as they are.
3. Three shots differ from the code, so the frames follow the code:
   - contact enquiry "handled" shows "New" and "Saving…"; the code shows Handled and Reopen.
   - contact enquiries "load more" shows the error line; the code shows only the button.
   - the older competitions "moderator" shot shows the full sidebar.
4. Two ledger ids pointed at a different screen: `7051:63458` (the category menu open) and `6878:31683` (a report page). Both frames are left alone and the rows point to new ones.
5. The open items in the run 1 report still stand, including the sidebar's active bar, which is not bound to a variable.

## Not done

- `admin-contest-cycle-detail-not-found` needs a new frame and the cap was reached.
- No frame was checked in dark mode.

## Next run

Start at `admin-contest-cycle-detail-not-found`.
