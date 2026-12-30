# FA-3 run 28 (2026-12-30)

Figma and docs only. No code changed in this run. Light mode only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

Web ledger file rows 1382 to 1446: the last two group page rows, then Settings (overview, account, account information, change email, change password, club representation and deactivate account).

## Totals

| | Admin ledger | Web ledger |
|---|---|---|
| Rows done this run | 0 | 65 |
| exists | 0 | 10 |
| drawn | 0 | 29 |
| fixed | 0 | 25 |
| no screen | 0 | 1 |
| **Rows left "to check"** | **0** of 1,074 | **149** of 1,597 |

- New frames: **58**, each with a label 48px above, named `Web — Community|Settings — <state> — Desktop|Mobile (FA)`. 29 are desktop (1440 wide) and 29 are phone (390 wide).
- The run stopped under the cap of 60, at the end of the deactivate account pages. The delete account pages need 6 frames and would have gone over it. Row 1447 is next.

## Rows drawn

| Ledger rows | States |
|---|---|
| 1382, 1383 | group page: follow sending; follow failed |
| 1385 to 1387, 1390 | settings overview: loading; details failed; signed out. Account: signed out |
| 1393, 1394, 1396 to 1400 | account information: loading; load failed; changed; saving; saved; phone invalid; save failed |
| 1403, 1407 to 1409 | change email: password needed; sending; too many attempts; guardian approval needed |
| 1411 to 1415 | change email, code step: backup code; code needed; wrong code; checking; failed |
| 1418 to 1420 | change email, inbox: sent again; sending again; send again failed |
| 1434, 1436, 1437, 1439 | club representation: server unreachable; loading; signed out; none represented |

Rows 1395, 1401 and 1421 show the same screen as row 1390 and point to its frames.

## What changed in existing frames

No layer of an existing frame was deleted. Replaced layers are in a hidden layer named "ARCHIVED".

| Frames | Change |
|---|---|
| Shared Settings phone top bar (component `6360:16337`, so every frame that uses it) | It showed a green dot and the name only. It now has the logo, search, messages and avatar, as the app does. |
| Settings signed-out and "deactivated" screens | The header now shows the Login button, not the signed-in icons. |
| Delete account, signed out (phone) | Also given the Login header, because it uses the shared top bar. Its row is for the next run. |
| Change email, password step | The password box is now empty, as when the page opens. |
| Change password, field errors | The current password box now shows its error too. |
| Change password, saving | Spinner removed: the button shows words only. |
| Club representation, one club joined | The one club is now marked Represented and ticked. |

During the run, one change to the phone "field errors" frame first landed on a hidden old layer. The layer was put back (its two sample values were retyped) and the change was made on the visible one.

The ledger notes give the frame ids.

## How each row was checked

| Method | Web rows | Admin rows |
|---|---|---|
| opened both (frame screenshot beside the shot) | 64 | 0 |
| no shot (from the code) | 0 | 0 |
| checked the code (no screen) | 1 | 0 |
| rule only | 0 | 0 |

- All 58 new frames were also audited by script.
- Side-by-side pictures show layout, wording and state, not 1px differences.
- Shots and frames use different sample names, emails, numbers and club names.

## Colour binding

No colour or variable was added. A script looked at the 58 new frames, outside component instances: every visible solid fill and stroke is bound.

## Standing check

- Top-level nodes: 8,398 before, 8,514 after. The 116 extra are the 58 new frames and their 58 labels.
- Hash of the original 8,398 top-level ids, in order: `3382783179` before and after.
- Node count, not looking inside component instances: 750,031 before, 751,611 after.

| Where (block of top-level nodes, by start) | Extra nodes | From |
|---|---|---|
| New frames and labels (8,398 on) | 1,524 | the 58 frames and 58 labels |
| 4400 | 22 | the new club row and the hidden old one on the two "one club" frames |
| 400 | 20 | logo, icons and hidden old logo on the shared top bar |
| 1400 | 6 | the current password error on two frames |
| 3200 | 4 | hidden spinners, and the signed-out header on one frame |
| 3400 | 4 | the signed-out header on two frames |

Every other block has the same count as before the run. The count does not show edits that only change text, size, visibility, name, colour, effects or position.

- No new frame overlaps another or has a layer outside it.
- No new frame has text under 12px.
- No frame that existed before the run was moved.

## For the founder

- **Club representation, save failed (row 1433).** The code puts the server's status number in the message, for example "(500)". The frame shows it as the code does.
- **Settings, account (row 1391).** The "Not built yet." row cannot appear: every row on that page has a link.

## Not done

- Rows 1447 on were left for the next run.
- The thin green loading line at the top of the page is not drawn on the new loading and sending frames.
- Dark mode was not looked at.
- No tablet frames.
- The FX19 screen changes (`docs/qa-prelaunch-fx19-report.md`) are not in Figma unless a ledger row covered them.

## Next run

Starts at web ledger file row 1447 (delete account). The 149 rows left need about two or three more runs. The closing check in the brief comes after that, so allow three or four.
