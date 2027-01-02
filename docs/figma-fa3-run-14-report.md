# FA-3 run 14 (2026-12-30)

Figma and docs only. No code changed in this run. Light mode only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

Web ledger file rows 407, 408, 411 to 473, 475 and 477 to 481: the rest of the own profile states and most of Edit profile.

## Totals

| | Admin ledger | Web ledger |
|---|---|---|
| Rows done this run | 0 | 71 |
| exists | 0 | 27 |
| drawn | 0 | 35 |
| fixed | 0 | 8 |
| no screen | 0 | 1 |
| **Rows left "to check"** | **0** of 1,068 | **1,107** of 1,594 |

- New frames: **59**, each with a label 48px above, named `Web — Community — ... (FA)`.
- The run stopped at the cap. The next rows each need two frames and only one was left.

## Rows drawn or completed

| Area | Rows |
|---|---|
| Own profile | link hover and focus, followers states, under-18 states, saved posts states |
| Manage account | password (form, mismatch, saving, changed), deactivate (form, error, saving, done), delete (form, error, saving, done) |
| Edit profile form | form on a phone, saving, save error, name required, username not valid, bio flagged, saved |
| Picture and cover | removing, uploads off, image could not be opened |

## What changed in existing frames

- **Manage account panels** (`7127:70241`, `70284`, `70330`, `70375`, `70414`, `70453`, `7132:70207`, `7763:158882`, `158974`, `159054`): the password boxes are plain boxes and the buttons sit on the right, as the code renders them. The red icon on the error lines is hidden, and the success line has its green bar.
- **Edit profile dialog, desktop** (inside `1466:15934`): "Choose a club" is no longer cut off, the "Change email" underline is full width, and its unbound paints are now bound.
- **Old Edit profile phone frame** (`5702:8317`): renamed "ARCHIVED — ..." and hidden. It showed an app bar with SAVE that the code does not have. `8663:358566` replaces it.
- **Picture** (`6799:29356`, `29371`): "Remove picture" is a button, not a link; the link is in a hidden ARCHIVED layer. `29356` and `29448` are wider so nothing is cut off. The buttons on `29340` and `29402` are no longer stretched.
- **Cover** (`6800:29342`, `29355`, `29426`, `29439`, `29464`): the buttons are stacked, as the code wraps them.
- **Own profile, under 18** (`7586:123138`, `123336`): added the "Follow requests" link the code shows.

No layer was deleted.

## How each row was checked

| Method | Rows |
|---|---|
| opened both (frame screenshot beside the shot) | 69 |
| no shot (drawn from the code) | 1 |
| checked the code (no screen to draw) | 1 |
| rule only | 0 |

- Side-by-side pictures show layout, wording and state, not 1px differences.
- Shots and frames use different sample names, clubs and file names. That was not treated as a difference.
- The account panels and picture states show that part of the dialog on its own, not over the profile page. The full-form states show the dialog on its own.
- "profile-picture-crop" is marked "no screen": the code uploads the avatar as chosen and has no crop step.
- The new frames were script-checked: no text under 12px, nothing past a frame edge, no frame or label overlapping another. Rows were then re-spaced.

## Colour binding

- No new variable or colour.
- Frames copied from the Edit profile dialog and the older profile frames carried unbound paints. A script bound them on the new frames and on the desktop dialog; it found none it could not bind. Component instances and vectors were left out.

## Standing check

- Top-level nodes: 6,710 before, 6,828 after. The 118 extra are the 59 new frames and their 59 labels.
- Hash of the original 6,710 top-level ids, in order: `3510779746` before and after.
- Node count, not looking inside component instances: 595,662 before, 604,431 after.

| Where (block of top-level nodes, by start) | Extra nodes | From |
|---|---|---|
| New frames and labels (6,710 on) | 8,757 | the 59 frames |
| 800 | 6 | the two new "Remove picture" buttons and their ARCHIVED layers |
| 2400 | 6 | the two "Follow requests" links |

Every other block has the same count as at the end of run 13. The count does not show edits that only change text, size or paint.

## For the founder

1. The "Confirm deactivation" and "Confirm account deletion request" buttons showed no label. You asked for the fix in the same session: pull request #1464. The frames show the labels.
2. The three password boxes under Manage account have no styling, so they look like plain browser boxes. The frames show them as built. Styling them like the other fields would be a small code change.
3. "Profile updated." is in the code but is never seen, because the dialog closes on a successful save. The two frames say so on their labels.
4. The open items in the earlier run reports still stand.

## Not done

- No frame was checked in dark mode.
- Cover crop saving, cover crop error, and the empty club list (file rows 474, 476 and 482) are still "to check".

## Next run

Start at file row 474 of `docs/figma-full-ledger-web.tsv` (474, 476), then row 482 onwards.
