# FA-3 run 4 (2026-12-29)

Figma and docs only. No code changed. Light mode only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

## Totals

| | Admin ledger | Web ledger |
|---|---|---|
| Rows done this run | 97 | 0 |
| drawn | 60 | 0 |
| exists | 12 | 0 |
| fixed | 23 | 0 |
| not needed | 2 | 0 |
| **Rows left "to check"** | **405** of 1,068 | **1,585** of 1,594 |

- New frames: **60** (the cap), each with a label 48px above, named `Admin — <page> — <state> (FA)`.
- Frames that already existed and were fixed: **24**. One of them has no ledger row of its own (`7899:191819`).

## Families covered

| Family | Notes |
|---|---|
| Edit role, "mark as vetted" dialog and errors | the three rows run 3 left over |
| Match emergency contact, tournament entries network error | three match frames offered the link for a withdrawn player |
| Finish tournament | the dialog frames lacked the deletion line and had a close button the code does not have |
| Generate fixtures | drawn to the code |
| No access | |
| Held investigations | |
| Incorrect-details reports | |
| Invitations list | the menu highlighted Settings, not Users |
| Invite members | |

## How each row was checked

| Method | Rows |
|---|---|
| opened both (frame screenshot beside the shot) | 95 |
| no shot, worked from code (the two "not needed" rows) | 2 |
| measured | 0 |
| rule only | 0 |

- The per-row method is in the note column of the ledger.
- Side-by-side pictures show layout, wording and state, not 1px differences.
- Shots and frames use different sample names and files. That was not treated as a difference.
- The 60 new frames were script-checked: no text under 12px, nothing outside its frame, no overlaps between them, labels present, and every solid fill and stroke outside component instances bound to a variable.

## Rows marked "not needed" (veto any of these)

| Row | Why |
|---|---|
| `admin-hold-dialog-reason-too-long` | the field stops at the limit, so the code cannot reach it |
| `admin-invitations-resend-too-soon-title` | a browser hover title; the disabled button is on the list frame |

## Standing check

- Top-level nodes: 5,518 before, 5,638 after. The 120 extra are the 60 new frames and their 60 labels.
- Hash of the original 5,518 top-level ids, in order: `889012579` before and after.
- Node count, not looking inside component instances: 538,450 before, 543,585 after. Every difference:

| Where | Extra nodes |
|---|---|
| The 60 new frames and their labels | 4,995 |
| Held investigations: appeal-window row on `6647:23351`, list under the field error on `6647:23831` | 66 |
| Invitation frames `8038:246925`, `8040:246940`, `8040:247245`, `8040:247906`: Load more, older side menu and replaced layers kept hidden, new summary lines and Try again | 36 |
| Seven finish-tournament frames: fourth bullet and hidden close button | 35 |
| Three match frames: hidden link on a withdrawn player | 3 |

No layer was deleted from any frame that existed before this run. Replaced layers are in hidden frames named `ARCHIVED — ...`. Wording and layout edits in place:

- `6647:24060`: threshold pill hidden and renamed, days field emptied.
- `8584:299618`: role changed to Editor, four menu rows hidden.
- `6738:28328`: "Try again" moved onto the error line.
- `7899:2058`: refusal wording. `7899:752`, `1080`, `191819`: callout fill.
- Nine invitation frames: the side menu now highlights Users, and 40 loose colours were bound to variables.

## Colour binding

Some older frames had navy at 12% (dividers, quiet buttons) and one field border not bound to a variable. The copies and their sources are now bound. The tint moved from 12% to 15% (`color/icon/inactive`), the nearest existing navy tint. No new variable or colour.

## For the founder

1. Held investigations at 1280px: the hold-type column (`minmax(0, 1fr)`, `moderation.css:880`) shrinks so far that the hold-type labels run into the "Lift hold" buttons.
2. The older "Generate fixtures" frames (`7843:181947` to `182915`) show more than the code has (stage settings, seeding mode, publish). They are left as they are. The new frames follow the code.
3. One shot differs from the code, so the frame follows the code: `admin-edit-role-vetting-dialog` shows "Updating…" and no dialog. The code asks first.
4. Some ledger rows carried the id of another state (held lift dialog, invite preview, invite one-person ready, invite retry). The ledger now has the right ids.
5. During the run, the automatic permission check blocked one script because it removed existing text layers on `8040:247906`. That would also have broken this job's "never delete" rule. Nothing from it was applied. The same states were then drawn without deleting anything: the old lines are in a hidden `ARCHIVED` frame.
6. The open items in the earlier run reports still stand.

## Not done

- No frame was checked in dark mode.
- No web row was started.

## Next run

Start at `admin-login-backup-code`.
