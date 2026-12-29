# FA-3 run 7 (2026-12-29)

Figma and docs only. No code changed. Light mode only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

**The admin ledger has no rows left "to check".** The web ledger is next.

## Totals

| | Admin ledger | Web ledger |
|---|---|---|
| Rows done this run | 175 | 0 |
| exists | 107 | 0 |
| drawn | 60 | 0 |
| fixed | 3 | 0 |
| not needed | 5 | 0 |
| **Rows left "to check"** | **0** of 1,068 | **1,585** of 1,594 |

- New frames: **60** (the cap for one run), each with a label 48px above, named `Admin — ... (FA)`.
- Frames that already existed and were changed: **3**.

## Families covered

| Family | Rows | New frames |
|---|---|---|
| Match page, schedule, standings, fixture generation | 23 | 4 |
| Admin search | 12 | 4 |
| Settings, staff roles | 8 | 2 |
| Suspected illegal imagery, list and record | 30 | 11 |
| Talent weeks | 20 | 3 |
| Tournament list, create and detail | 15 | 9 |
| User detail and its dialogs | 37 | 15 |
| Username reviews | 25 | 12 |
| Not needed (no screen can show the text) | 5 | 0 |

## What changed in existing frames

- `7827:174974` (tournament list, moderator): the old table said "Teams" and had other sample rows. The content now matches the current list; the old layer is hidden and renamed `ARCHIVED — Content`.
- `6921:35449` (guardian notices, review due): added the last review note and a last reviewed date.
- `6955:43121` (username reviews, loading): "Apply filter" is now drawn disabled, as the code does while loading.

No layer was deleted.

## How each row was checked

| Method | Rows |
|---|---|
| opened both (frame screenshot beside the shot) | 170 |
| no shot, worked from code | 5 |
| measured | 0 |
| rule only | 0 |

- The per-row method is in the note column of the ledger.
- Side-by-side pictures show layout, wording and state, not 1px differences.
- Shots and frames use different sample names, numbers and messages. That was not treated as a difference. Where a frame shows the same state with one visible difference (a typed reason, an extra banner), the ledger note says so.
- The 60 new frames were script-checked: no text under 12px, no text outside its frame, no frame overlapping another, labels present.

## Colour binding

- No new variable or colour.
- Some copies carried raw white fills and a raw 12% navy fill from the frames they were cloned from (talent week pills and buttons, the tournament list filter bar, the player names grid, the stage list). In the new frames these are now bound to `color/background/page` and `brand/navy`. The source frames were not changed; the last run lists every frame with an unbound colour.
- Disabled and busy buttons are the normal button at 55% opacity.

## Standing check

- Top-level nodes: 5,872 before, 5,992 after. The 120 extra are the 60 new frames and their 60 labels.
- Hash of the original 5,872 top-level ids, in order: `367852835` before and after.
- Node count, not looking inside component instances: 556,956 before, 566,292 after.

| Where | Extra nodes |
|---|---|
| The 60 new frames and their labels | 9,188 |
| `7827:174974`: the new content beside the archived one | 145 |
| `6921:35449`: the last review note | 3 |

## For the founder

1. Some shots are older than the code. For example `admin-settings-roles-forbidden` shows "Forbidden resource" with a Retry button, while the code now shows the general "No access" page.
2. Five admin rows are "not needed" because no screen can reach the text: two penalty checks on the result form, "This record has already been decided." and "Enter a valid date and time." on the suspected imagery record, and "Network error" from the two-factor client. They are left in the code.
3. The stage list at its 20-stage limit is drawn as the list only; the settings card of each stage is not repeated 20 times.
4. The open items in the earlier run reports still stand.

## Not done

- No frame was checked in dark mode.
- No web row was started.

## Next run

Start at the first web row "to check" in `docs/figma-full-ledger-web.tsv`. A drawn web row needs two frames (desktop and 390px).
