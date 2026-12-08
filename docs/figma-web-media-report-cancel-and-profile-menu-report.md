# A14-D: report panel Cancel stroke and profile menu frames (Figma)

Decision Log #849, build-register Section 388. Branch `figma/web-media-report-cancel-and-profile-menu`. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma and docs only.

**Counts:** `states in scope 22; opened both 0; measured 20; rule only 2; not reached 0; frames changed 10; frames drawn 0; layers archived 0`.

**Dev screenshots were not on `main` when this ran** (`docs/screens/web-media-report-cancel-border/` and `docs/screens/web-profile-menu-position/` do not exist there). The work follows the values in the prompt and the Report dialog's Cancel in the A11-B frames. No frame is claimed to match a Dev screenshot. Re-check when A14-A and A14-B land. Part 2 is a **"rule only"** check. The one picture opened was a Figma-only look at the mobile profile menu frame and the Cancel button, so those are not Dev comparisons.

## Pair list

| state | Dev shots (1280 / 390) | Figma frame id (desktop / mobile) | how checked | result |
|---|---|---|---|---|
| Form 01 empty | not on main | `6849:30010` / `6849:30169` | measured | Cancel `7930:191031` / `7930:191284` stroke changed |
| Form 02 reason entered | not on main | `6858:30609` / `6858:30685` | measured | Cancel `7930:191072` / `7930:191325` changed |
| Form 03 at 500 characters | not on main | `6858:30622` / `6858:30698` | measured | Cancel `7930:191113` / `7930:191367` changed |
| Form 04 send error | not on main | `6858:30635` / `6858:30711` | measured | Cancel `7930:191154` / `7930:191409` changed |
| Community media report panel open (reference) | not on main | `7748:147975` / `7748:148019` | measured | Cancel `7748:148004` / `7748:148048` changed |
| Menu picture / video (closed trigger) | not on main | `6849:29863`, `6849:29912` / `6849:30022`, `6849:30071` | measured | no Cancel; unchanged |
| Confirmation (Reported line) | not on main | `6849:29966` / `6849:30125` | measured | no Cancel; unchanged |
| Already reported | not on main | `6858:30658` / `6858:30734` | measured | no Cancel; unchanged |
| Daily limit | not on main | `6858:30671` / `6858:30747` | measured | two buttons, both "Close" (no Cancel); left as they are |
| Profile menu open, other person, Posts | not on main | `7016:59292` / `7016:60071` | rule only | inside the screen, see below |

## 1. Cancel stroke

Cancel stroke on the visible Cancel button in each panel frame: 1px solid, bound to `brand/navy` (`VariableID:5096:4`), opacity 1. This is the variable and weight the Report dialog Cancel uses (`6946:40299` in the A11-B frames, 1px, same binding). It was the 60% `color/border/field` (`VariableID:7601:131678`). Height stays 40, width 77, fill and text unchanged.

Ten frames touched: `6849:30010`, `6849:30169`, `6858:30609`, `6858:30622`, `6858:30635`, `6858:30685`, `6858:30698`, `6858:30711`, `7748:147975`, `7748:148019`.

Script check: in each of the ten frames, exactly one button changed (Cancel), and its stroke is `VariableID:5096:4`, 1px, equal to the Report dialog Cancel. The Submit report button in each frame is unchanged. Remove, Cancel upload and Retry elsewhere were not touched. The hidden `ARCHIVED` old Cancel layers in the form frames (`6849:30020`, `6849:30179`, `6858:30620`, `6858:30633`, `6858:30646`, `6858:30696`, `6858:30709`, `6858:30722`) already used navy and were left alone.

## 2. Profile menu frames (rule only)

Only two frames show an open "More options" menu: desktop `7016:59292` and mobile `7016:60071`. Both draw the same menu: 220 wide, 100 tall (8 + two 42-tall rows + 8), radius 8, elevation 2 shadow (0 / 4 / 16, 14%), entries "Copy Profile Link" and "Block kemi_gk". Nothing changed.

- Desktop: menu at x 825 to 1045, y 201 to 301 in a 1440 x 825 frame. Its right edge equals the trigger's right edge (1005 + 40) and it sits 6px below the trigger (bottom 195).
- Mobile: menu at x 16 to 236, y 340 to 440 in a 390 x 943 frame. Margin to the left edge is 16 (at least 8). The trigger is at x 101 to 141, so the menu is not right-aligned to it; it is clamped to the 16px page margin. Whether the shipped anchor is the same is unknown until the A14-B screenshots land.

Other profile frames with a menu layer (`7015:58750`, `7015:58577`, `7016:59292` and `7016:60071`'s old layers, `6655:27355`, `6655:29600`) have those menus hidden or archived, so no open menu is drawn there. No own-profile frame draws an open menu. No tablet frames exist for the family.

## Standing check

| | before | after |
|---|---|---|
| hash of first 2027 ids (without `7230:71662`) | 3527024778 | 3527024778 |
| queue `5794:8710` | 1100 x 620 | 1100 x 620 |
| top-level count | 3930 | 3971 (other sessions; none added here) |

Text checks on the 12 frames touched or measured (ten panel frames plus the two menu frames): nothing under 12px, no text outside its frame. The only overlaps are 2 in `7016:60071`, the open menu over the page text.

Premium rail check: no Settings rail in these frames; zero stale rows. Copy fixes: none. Archived: none. Drawn: none. Older-name pairs resolved: none. Figma only: none. Code only: interaction shots (`focus-`, `hover-`) not drawn.

## Not matched or not checked

- No state was compared with a Dev screenshot (not on `main`). All 20 panel and menu-trigger states are `measured` (numbers or scripts only); the two profile menu frames are `rule only`.
- The mobile menu anchor (clamped, not right-aligned to its trigger) needs the A14-B screenshot to confirm.
- The limit sheet's "Close" buttons were left alone, since the brief names only Cancel.
- The Build Plan docx has no #849 row.
