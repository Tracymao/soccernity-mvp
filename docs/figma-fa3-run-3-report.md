# FA-3 run 3 (2026-12-28)

Figma and docs only. No code changed. Light mode only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

## Totals

| | Admin ledger | Web ledger |
|---|---|---|
| Rows done this run | 124 | 0 |
| drawn | 60 | 0 |
| exists | 37 | 0 |
| fixed | 22 | 0 |
| not needed | 5 | 0 |
| **Rows left "to check"** | **502** of 1,068 | **1,585** of 1,594 |

- New frames: **60** (the cap), each with a label 48px above, named `Admin — <page> — <state> (FA)`.
- Frames that already existed and were fixed: **24**. Two of them have no ledger row of their own (`8082:251001`, `6907:34127`).

## Families covered

| Family | Notes |
|---|---|
| Contest form, cycle detail, impressions, history | the rest of the contest rows |
| Dashboard | the point caps link was missing from eight dashboard and roles frames |
| Delete role | |
| Correct date of birth | |
| Pending date-of-birth corrections | no frame of this page existed before |
| Edit role | existing frames lacked the role description and the "Remove account" card |

## How each row was checked

| Method | Rows |
|---|---|
| opened both (frame screenshot beside the shot) | 119 |
| no shot, worked from code (the five "not needed" rows) | 5 |
| measured | 0 |
| rule only | 0 |

- The per-row method is in the note column of the ledger.
- Side-by-side pictures show layout, wording and state, not 1px differences.
- Shots and frames use different sample names. That was not treated as a difference.
- The 60 new frames were also script-checked: no text under 12px, no text outside its frame, no overlaps between them, names and labels correct, and every solid fill and stroke outside component instances bound to a variable.

## Rows marked "not needed" (veto any of these)

| Row | Why |
|---|---|
| `admin-contest-form-load-fallback` | the code cannot reach it |
| `admin-contest-impressions-above-band` | a browser hover tooltip |
| `admin-contest-impressions-below-band` | a browser hover tooltip |
| `admin-country-select-options` | the browser's own option list |
| `admin-dashboard-menu-open` | the menu exists only below 1024px; admin frames are desktop only |

## Standing check

- Top-level nodes: 5,398 before, 5,518 after. The 120 extra are the 60 new frames and their 60 labels.
- Hash of the original 5,398 top-level ids, in order: `258363169` before and after.
- Node count, not looking inside component instances: 534,540 before, 538,450 after. Every difference:

| Where | Extra nodes |
|---|---|
| The 60 new frames and their labels | 3,850 |
| Edit role frames: role description, note and "Remove account" card | 49 |
| Dashboard and roles frames: "Daily point caps" link | 8 |
| Date-of-birth confirm and error dialogs: third bullet | 2 |
| `8082:251459`: hidden frame `ARCHIVED — blocked hint` | 1 |

Nothing was deleted from any frame that existed before this run.

## For the founder

1. Edit contest cycle: "Save changes" still sends while validation errors are showing, because the only guard is for new cycles (`ContestFormPage.tsx:258`). What the server does with it was not tested.
2. Pending date-of-birth corrections: at desktop width the seven cells wrap across a four-column row, so each request takes two lines (`DobCorrectionRequestsPage.tsx:137`, `users.css:142`). Only the phone layout has its own rule. The frames are drawn as the page renders.
3. Two shots differ from the code, so the frames follow the code:
   - `admin-edit-role-vetting-dialog` shows "Updating…" and no dialog. The code asks first.
   - `admin-dob-requests-load-more` also shows the load error line. The row and the code show only the button.
4. The open items in the run 1 and run 2 reports still stand.

## Not done

- `admin-edit-role-vetting-dialog`, `-vetting-error` and `-vetting-failed` need new frames and the cap was reached.
- No frame was checked in dark mode.

## Next run

Start at `admin-edit-role-vetting-dialog`.
