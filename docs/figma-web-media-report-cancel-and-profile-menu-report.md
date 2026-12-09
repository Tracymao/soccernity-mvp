# A14-D: report panel Cancel stroke and profile menu frames (Figma)

Decision Log #853, build-register Section 390 (the brief said #849 and Section 388; `main` took those for CH-F20 and everything up to #852 and Section 389 while this ran). Branch `figma/web-media-report-cancel-and-profile-menu`. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma and docs only.

**Counts:** `states in scope 22; opened both 1; measured 21; rule only 0; not reached 0; frames changed 11; frames drawn 0; layers archived 0`.

**Dev screenshots: not on `main` when I started; they landed with A14-A (#847) and A14-B (#848) while the PR was open, and I re-checked against them after merging `main`.** What I opened: `profile-full-after-390.png` and `profile-full-after-1280.png` (full size), `panel-picture-after-1280.png` and `limit-sheet-after-1280.png`. For the others I measured pixels with PIL, not by eye. `opened both` is only the mobile profile menu: the Dev 390 shot and Figma `7016:60071`, looked at one after the other. The Figma panel frames were not opened as whole panels; only the Cancel button was, so those rows stay `measured`.

## Pair list

| state | Dev shots (1280 / 390) | Figma frame id (desktop / mobile) | how checked | result |
|---|---|---|---|---|
| Form 01 empty | landed | `6849:30010` / `6849:30169` | measured | Cancel `7930:191031` / `7930:191284` stroke changed |
| Form 02 reason entered | landed | `6858:30609` / `6858:30685` | measured | Cancel `7930:191072` / `7930:191325` changed |
| Form 03 at 500 characters | landed | `6858:30622` / `6858:30698` | measured | Cancel `7930:191113` / `7930:191367` changed |
| Form 04 send error | landed | `6858:30635` / `6858:30711` | measured | Cancel `7930:191154` / `7930:191409` changed |
| Community media report panel open (reference) | landed | `7748:147975` / `7748:148019` | measured | Cancel `7748:148004` / `7748:148048` changed |
| Menu picture / video (closed trigger) | landed | `6849:29863`, `6849:29912` / `6849:30022`, `6849:30071` | measured | no Cancel; unchanged |
| Confirmation (Reported line) | landed | `6849:29966` / `6849:30125` | measured | no Cancel; unchanged |
| Already reported | landed | `6858:30658` / `6858:30734` | measured | no Cancel; unchanged |
| Daily limit | landed | `6858:30671` / `6858:30747` | measured | two buttons, both "Close" (no Cancel); left as they are |
| Profile menu open, other person, Posts | `profile-full-after-1280/390.png` | `7016:59292` / `7016:60071` | measured (desktop), opened both (mobile) | desktop matches; mobile menu moved from x 16 to x 53, see below |

## 1. Cancel stroke

Cancel stroke on the visible Cancel button in each panel frame: 1px solid, bound to `brand/navy` (`VariableID:5096:4`), opacity 1. This is the variable and weight the Report dialog Cancel uses (`6946:40299` in the A11-B frames, 1px, same binding). It was the 60% `color/border/field` (`VariableID:7601:131678`). Height stays 40, width 77, fill and text unchanged.

Ten frames touched: `6849:30010`, `6849:30169`, `6858:30609`, `6858:30622`, `6858:30635`, `6858:30685`, `6858:30698`, `6858:30711`, `7748:147975`, `7748:148019`.

Script check: in each of the ten frames, exactly one button changed (Cancel), and its stroke is `VariableID:5096:4`, 1px, equal to the Report dialog Cancel. The Submit report button in each frame is unchanged. Remove, Cancel upload and Retry elsewhere were not touched. The hidden `ARCHIVED` old Cancel layers in the form frames (`6849:30020`, `6849:30179`, `6858:30620`, `6858:30633`, `6858:30646`, `6858:30696`, `6858:30709`, `6858:30722`) already used navy and were left alone.

## 2. Profile menu frames

Only two frames show an open "More options" menu: desktop `7016:59292` and mobile `7016:60071`. Both draw a 220-wide menu, radius 8, elevation 2 shadow (0 / 4 / 16, 14%), entries "Copy Profile Link" and "Block kemi_gk". Another pass (A13-D) had already restyled these frames since my first read (buttons 44, rows 37, menu 90 tall).

The shipped menu (A14-B, `OtherProfilePage.css`): above 820px it is right-aligned to the "..." trigger and 6px below it; at 820px and below it opens from the left edge of the actions row, 6px below the row, 220 wide, with the left edge at 53 and a 117px right margin at 390.

- Desktop `7016:59292`, compared with `profile-full-after-1280.png`: menu x 825 to 1045, right edge = trigger right edge (1001 + 44), y 205 = trigger bottom (199) + 6; width 220 (Dev 220), shadow and radius the same. No difference over 2px. (The Dev trigger is 44 square, as is the frame's now.) The Dev block entry wraps to two lines because of its longer sample name; the frame uses a shorter name, so its menu is 90 tall, not the Dev's taller wrapped menu. Text sample, not changed.
- Mobile `7016:60071`, compared with `profile-full-after-390.png`: the frame had the menu at x 16 (anchored to nothing); the shipped menu starts at the row's left edge, 53. **Moved `7966:214771` from x 16 to x 53** (y 365, 6px below the trigger's bottom at 359; width 220, right margin 117, as the Dev numbers). In place, id unchanged.

Other profile frames with a menu layer (`7015:58750`, `7015:58577`, `6655:27355`, `6655:29600`) have those menus hidden or archived, so no open menu is drawn there. No own-profile frame draws an open menu. No tablet frames exist for the family. The Dev 820 shot (`profile-full-after-820.png`) has no matching Figma frame at 820, so nothing is compared there ("code only").

## Standing check

| | before | after |
|---|---|---|
| hash of first 2027 ids (without `7230:71662`) | 3527024778 | 3527024778 |
| queue `5794:8710` | 1100 x 620 | 1100 x 620 |
| top-level count | 3930 | see the final line below (other sessions add frames; none added here) |

Text checks on the 12 frames touched or measured (ten panel frames plus the two menu frames; re-run for the mobile frame after the move): nothing under 12px, no text outside its frame. The only overlaps are 2 in `7016:60071`, the open menu over the page text.

Premium rail check: no Settings rail in these frames; zero stale rows. Copy fixes: none. Archived: none. Drawn: none. Older-name pairs resolved: none. Figma only: none. Code only: interaction shots (`focus-`, `hover-`) not drawn.

## Not matched or not checked

- The panel frames were checked by script and by the Dev Cancel border colour (edge pixel (40,46,101) = `brand/navy`, before it was (126,130,163)); only the Cancel button was looked at, not the whole panel. Dev limit sheet is unchanged by A14-A (Close keeps the 60% border), as the frames have it.
- The desktop profile frame was measured, not opened as a picture.
- The Dev panel shots at 390 and the video panel were not opened.
- The limit sheet's "Close" buttons were left alone, since the brief names only Cancel.
- The Build Plan docx has no #853 row.
