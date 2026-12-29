# FA-3 run 9 (2026-12-29)

Figma and docs only. No code changed. Light mode only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

Web ledger file rows 79 to 142: the rest of forgot password, reset password, continue, inactive account, invitation opt-out, both guardian pages a minor uses, and part of the guardian's confirm page.

## Totals

| | Admin ledger | Web ledger |
|---|---|---|
| Rows done this run | 0 | 56 |
| exists | 0 | 18 |
| drawn | 0 | 30 |
| fixed | 0 | 8 |
| **Rows left "to check"** | **0** of 1,068 | **1,452** of 1,594 |

- New frames: **60** (the cap for one run), 30 desktop and 30 at 390px, each with a label 48px above, named `Web — ... (FA)`.

## Families covered

| Family | Rows recorded | New frames |
|---|---|---|
| Forgot password | 1 | 2 |
| Reset password | 6 | 8 |
| Continue | 2 | 2 |
| Inactive account | 7 | 10 |
| Invitation opt-out | 6 | 8 |
| Guardian consent status | 13 | 14 |
| Change guardian email | 10 | 8 |
| Guardian consent confirm (part) | 11 | 8 |

## What changed in existing frames

- **Change guardian email warning was out of date.** The frames said "Sending a new email restarts approval from scratch". The code says "Sending a new email asks the new guardian to approve. Earlier declines still count." Fixed on 22 frames. Frames already named `ARCHIVED — ...` were left.
- **Delete account confirm** (`6217:14677`, `6215:14657`): removed the "Sign back in within 30 days to cancel" sentence, which the code no longer shows on this step.
- **Guardian declined** (`5488:7206`, `5501:8289`): the text ended with "[COPY PENDING LEGAL REVIEW]". The built page shows no such tag, so it was taken out of the text. This does not approve the wording.
- **Guardian consent loading** (`7703:147018`, `7703:147133`): added the green loading bar the shots show.

No layer was deleted.

## How each row was checked

| Method | Rows |
|---|---|
| opened both (frame screenshot beside the shot) | 56 |
| no shot, worked from code | 0 |
| measured | 0 |
| rule only | 0 |

- Side-by-side pictures show layout, wording and state, not 1px differences.
- Shots and frames use different sample names, dates and addresses. That was not treated as a difference.
- Among the frames fixed for the warning line that have no ledger row in this run, a sample of screenshots was checked, not every one.
- The 60 new frames were script-checked: no text under 12px, no two texts overlapping, no frame overlapping another, labels present. The only layers past a frame edge are pieces of the sign-in illustration, which its panel clips.

## Colour binding

- No new variable or colour.
- Raw 5% navy input fills (`409:1463`, `1625:2404`) and raw 12% navy card borders (the four opt-out frames) were bound to `brand/navy`, there and in the new copies.
- The footballer illustration on the forgot and reset password frames is artwork with its own colours and is not bound.
- Disabled and busy buttons are the normal button at reduced opacity.

## Standing check

- Top-level nodes: 6,112 before, 6,232 after. The 120 extra are the 60 new frames and their 60 labels.
- Hash of the original 6,112 top-level ids, in order: `914792450` before and after.
- Node count, not looking inside component instances: 571,872 before, 575,422 after.

| Where | Extra nodes |
|---|---|
| The 60 new frames and their labels | 3,548 |
| Loading bars on `7703:147018`, `7703:147133` | 2 |

## For the founder

1. The guardian declined frames no longer carry the "[COPY PENDING LEGAL REVIEW]" mark. If that wording still needs legal review, it needs tracking outside the frame.
2. The open items in the earlier run reports still stand.

## Not done

- No frame was checked in dark mode.
- Eight guardian confirm states still need drawing (`guardian-confirm-error`, `-report-sending`, `-report-error`, `-card-starting`, `-card-start-error`, `-card-form`, `-card-verifying`, `-card-error`); the frame cap was reached.

## Next run

Start at `guardian-confirm-error` in `docs/figma-full-ledger-web.tsv` (file row 129), then guardian reinstatement from row 143.
