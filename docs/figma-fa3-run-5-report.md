# FA-3 run 5 (2026-12-29)

Figma and docs only. No code changed. Light mode only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

## Totals

| | Admin ledger | Web ledger |
|---|---|---|
| Rows done this run | 107 | 0 |
| drawn | 58 | 0 |
| exists | 30 | 0 |
| fixed | 19 | 0 |
| not needed | 0 | 0 |
| **Rows left "to check"** | **298** of 1,068 | **1,585** of 1,594 |

- New frames: **58**, each with a label 48px above, named `Admin — <page> — <state> (FA)`. The run stops at the end of the media family, 2 under the cap.
- Frames that already existed and were changed: **102**.

## Families covered

| Family | Notes |
|---|---|
| Admin sign-in and two-factor | 21 existing frames differed from the code |
| Matches: add, list, detail, dialogs | |
| Media library, preview, upload | the pages had few frames |
| Media review queue and item | |

## What changed in existing frames

- **21 sign-in frames.** Added the "Back to sign in" links and "Download codes" buttons the code has; tidied the setup key, backup codes, disabled and checking states. Each carried a "COPY PENDING LEGAL REVIEW" tag that the code does not show; it is now hidden and renamed `ARCHIVED — copy pending tag`.
- **79 match and result frames.** The "Emergency contact" link is hidden on "Player withdrawn" rows, where the code offers none.
- **Two review queue frames** (`6851:29675`, `6972:46142`). Added the "hidden" tag beside a reported item.

No layer was deleted. Replaced layers are kept, hidden, and renamed `ARCHIVED — ...`.

## How each row was checked

| Method | Rows |
|---|---|
| opened both (frame screenshot beside the shot) | 106 |
| no shot, worked from code | 1 |
| measured | 0 |
| rule only | 0 |

- The per-row method is in the note column of the ledger.
- Side-by-side pictures show layout, wording and state, not 1px differences.
- Shots and frames use different sample names, files and numbers. That was not treated as a difference.
- The 58 new frames were script-checked: no text under 12px, no text outside its frame, no overlaps between page blocks, labels present, and every solid fill and stroke outside component instances bound to a variable.

## Colour binding

17 select-arrow strokes and two row fills came over unbound on the copied match frames. The copies are now bound. The frames they were copied from were not changed. No new variable or colour.

## Standing check

- Top-level nodes: 5,638 before, 5,754 after. The 116 extra are the 58 new frames and their 58 labels.
- Hash of the original 5,638 top-level ids, in order: `3670130818` before and after.
- Node count, not looking inside component instances: 543,585 before, 551,060 after.

| Where | Extra nodes |
|---|---|
| The 58 new frames and their labels | 7,466 |
| Sign-in frames: five "Back to sign in" links, two "Download codes" buttons | 7 |
| Two review queue frames: the "hidden" tag | 2 |

## For the founder

1. **Photos of people.** `396:442` (media preview) shows what looks like a photo of a real footballer, and `6852:30323` (review video) shows footballers in a match. Some other older review frames show a stock office photo. They are left as they are. New frames use a plain placeholder. Say if the old ones should be swapped too.
2. If the sign-in wording still needs legal review, note it elsewhere: the tag on those frames was the only mark in Figma.
3. Shots that differ from the code, so the frames follow the code:
   - `admin-matches-empty-read-only-role` shows the match list and `admin-media-forbidden` shows an error line. The code gives both roles the "No access" page.
   - `admin-media-review-item-set-aside-restricted` shows three buttons. The code hides set aside once it re-reads the admin's profile.
   - `admin-media-review-item-set-aside-record` leaves Approve and Reject on. Setting aside rejects the file, so the frame shows it as decided.
4. The older cancel, postpone and reschedule dialog frames (`7844:179644`, `179798`, `179952`) show more than the code has. They are left as they are. The new frames follow the code.
5. The open items in the earlier run reports still stand.

## Not done

- No frame was checked in dark mode.
- No web row was started.

## Next run

Start at `admin-moderation-appeals-empty`.
