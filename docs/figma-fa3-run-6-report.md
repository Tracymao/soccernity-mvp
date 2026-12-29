# FA-3 run 6 (2026-12-29)

Figma and docs only. No code changed. Light mode only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

## Totals

| | Admin ledger | Web ledger |
|---|---|---|
| Rows done this run | 123 | 0 |
| drawn | 60 | 0 |
| exists | 51 | 0 |
| fixed | 11 | 0 |
| not needed | 1 | 0 |
| **Rows left "to check"** | **175** of 1,068 | **1,585** of 1,594 |

- New frames: **59**, each with a label 48px above, named `Admin ... (FA)`. 60 rows are "drawn" because one frame serves two rows (a reset link that is refused and a link with no token show the same screen).
- Frames that already existed and were changed: **37**.

## Families covered

| Family | New frames | Notes |
|---|---|---|
| Moderation queue, no access, page not found | 9 | |
| Daily point caps | 6 | |
| Admin profile, two-factor, password | 5 | most states already had frames |
| Progression preview, remove staff account | 3 | |
| Report detail and its dialogs | 32 | |
| Set a new password | 4 | |

## What changed in existing frames

- **23 moderation and report frames.** The notice wording now matches the code: the reported person is told what was decided and is not told about a dismissed report; the line saying a deactivated room sends the reporter no email is gone.
- **12 password frames** (6 profile, 6 sign-in). They said the minimum is 8 characters; the code says 12. Two of them also showed the busy button in grey; it is now faded navy.
- `6902:33104` (new backup codes): added the "Download codes" button.
- `6878:31683` (report from a contact enquiry): added the optional reason field.
- `7011:57728` (message deleted by the sender): added the edited time, the earlier text and the surrounding-messages card. It is also one of the 23 above.

No layer was deleted. Replaced layers are kept, hidden, and renamed `ARCHIVED — ...`.

## How each row was checked

| Method | Rows |
|---|---|
| opened both (frame screenshot beside the shot) | 121 |
| no shot, worked from code | 2 |
| measured | 0 |
| rule only | 0 |

- The per-row method is in the note column of the ledger.
- Side-by-side pictures show layout, wording and state, not 1px differences.
- Shots and frames use different sample names, numbers and messages. That was not treated as a difference.
- The 59 new frames were script-checked: no text under 12px, no text outside its frame, no overlaps between page blocks, labels present, and every solid fill and stroke outside component instances bound to a variable. One header box on the "Page not found" frame overlapped its text and was shortened.

## Colour binding

No new variable or colour. The busy button on two sign-in frames uses the navy variable at 75%, as the code does.

## Standing check

- Top-level nodes: 5,754 before, 5,872 after. The 118 extra are the 59 new frames and their 59 labels.
- Hash of the original 5,754 top-level ids, in order: `657476942` before and after.
- Node count, not looking inside component instances: 551,060 before, 556,956 after.

| Where | Extra nodes |
|---|---|
| The 59 new frames and their labels | 5,879 |
| `6902:33104`: the two-button row | 3 |
| `6878:31683`: the reason field | 4 |
| `7011:57728`: edited time, earlier text, messages card | 10 |

## For the founder

1. The wording on the new and changed frames comes from the code. Many shots still show older notice wording; they were taken before it changed.
2. `admin-points-caps-forbidden-editor` shows a server refusal. The code gives an editor the "No access" page, so the ledger row points at that frame.
3. In the code, opening a report that needs child-safety vetting shows "This action requires a child-safety-vetted admin ... The server rejected it. Nothing was changed." The person only opened a page, so the wording may read oddly. It is left as it is.
4. The open items in the earlier run reports still stand.

## Not done

- No frame was checked in dark mode.
- No web row was started.

## Next run

Start at the first admin row still "to check" after `admin-reset-password-too-short` (ledger line 750 onwards, the match pages).
