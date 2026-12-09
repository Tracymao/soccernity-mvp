# TRN-4L3: Figma frames for the narrow layouts that are already built

Figma only. No application code, string, API or test changed. The Build Plan docx is not edited. Nothing built was redesigned: every frame draws what `main` already does, and existing tokens, Pill and Button components and the Admin Shell — Narrow component were used (no new colour, no new font, light mode only).

Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`, section `TOURNAMENT (phase 4)` = `7843:177126`. All 55 new nodes (27 frames, 27 labels, 1 note) are children of that section, placed beside the existing tournament frames and named like them. Decision Log #854, register Section 392, row B-444.

## Node ids

### A. Admin tables as cards (Matches-card style: bordered, 8px radius, 14/16 padding, 12px between cards, every action at least 44x44)

| Label | Frame | Node id |
|---|---|---|
| 25a | Tournaments list (`.tn-list`), cards, 390 | `8013:241771` |
| 25b | Tournaments list, cards, 820 | `8013:241981` |
| 25c | Tournaments list, table, 1280 (Name column 160px floor) | `8016:241831` |
| 25d | Entries (`.tn-entries`), cards, 390 | `8017:241840` |
| 25e | Entries, cards, 820 | `8017:242077` |
| 25f | Entries, table, 1280 | `8017:242698` |
| 25g | Entries, coordinator (no Organiser line), cards, 390 | `8017:242314` |
| 25h | Entries, coordinator, cards, 820 | `8017:242506` |
| 25i | Entries, coordinator, table, 1280 | `8017:243106` |
| 25j | Detail, Teams by area (`.tn-areas`), cards with edit controls, 390 | `8018:241994` |
| 25k | Detail, Teams by area, cards with edit controls, 820 | `8018:242209` |
| 25l | Detail, Teams by area, table with edit controls, 1280 | `8018:242782` |
| 25m | Detail, Teams by area, cards, read-only, 390 | `8018:242424` |
| 25n | Detail, Teams by area, cards, read-only, 820 | `8018:242603` |
| 25o | Detail, Teams by area, table, read-only, 1280 | `8018:243208` |

### B. Public tab bar (`.tm-tabs`), five tabs

| Label | Frame | Node id |
|---|---|---|
| 26a | 320: one scrolling row, Bracket current and in view, edge cut off, no scroll bar | `8018:243802` |
| 26b | 360: all five fit, 6px gap | `8018:244023` |
| 26c | 768 | `8018:244181` |
| 26d | Focus ring on Results (2px, inside the tab), 390 | `8018:244339` |

### C. Wording states

| Label | Frame | Node id |
|---|---|---|
| 27a | Public Fixtures, finished tournament, "Not played", desktop | `8019:242197` |
| 27b | same, mobile | `8019:242442` |
| 28a / 28b | Add players closed, running, desktop / mobile | `8019:242580` / `8019:242788` |
| 28c / 28d | Add players closed, finished, desktop / mobile | `8019:242907` / `8019:243115` |
| 28e / 28f | Add players closed, cancelled, desktop / mobile | `8019:243234` / `8019:243442` |

Note frame: `8020:242740`. Each frame has a text label above it ("Label — 25a …") naming the code file it mirrors; the labels are `8020:242713` onward.

## Checks

- Standing check: page `0:1` top-level children 4287 before and after, FNV-1a hash of ids `4288a886` after; every new node is inside section `7843:177126`, none outside its bounds.
- Overlap scan of all new nodes against every section child: 0 overlaps (28 label-on-label overlaps were found and fixed by wrapping each label to its frame width).
- Screenshots viewed for the frames; the 1280 coordinator Entries frame was resized after a row-height fix.

## For the founder (not fixed in Figma, by instruction)

1. Admin logo in the narrow shell stays 34px: an instance cannot rescale it. The 1280 frames use a detached copy of the shell with the top-right Create slot hidden, as in the code.
2. The 1280 column widths (Name floor 160px) were worked out from the CSS grid rules, not measured in a browser. Check against a real 1280 window.
3. The public tab bar below 390px had no earlier frame, so the 320 treatment (one row, current tab in view, cut-off edge, no scroll bar) mirrors the TRN-4H code, which is itself a default (Decision Log #817). Not looked at on a real phone.
4. The focus ring is drawn as a separate rectangle over the tab, not as a component state.
5. The Teams-by-area frames draw only the Teams by area card; the Start date and Stages cards of the detail page are not drawn.
6. The wording frames reuse the existing FINISHED badge and closed Add-players frames with the code's copy; the cancelled and running states had no earlier frame.
7. No real-device or browser comparison was made (Figma only).
