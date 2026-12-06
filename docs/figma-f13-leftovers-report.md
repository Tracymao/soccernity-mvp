# CH-F13: Figma leftovers from CH-F12 (Decision Log #759, B-402, Section 315)

Figma and docs only. No application code changed. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Code is the source of truth (Option C): the arrow rule was read against the merged CH-H46 code and its section of `docs/web-shell-components.md` (`origin/main` `a6a72c21`, PR #1122), and the card padding against the CH-F12 report (the phone rule in `CommunityPage.css`, 560px and below: `.post` 16px, `.composer` stays 20px). Light mode, mobile 390, existing variables only, invented names only.

Backups: 17 frames cloned as `ARCHIVED — <name> (before CH-F13)` in one row at y 626700 (CH-F12's rows ended at 626521), x 0 to 8140, bottom edge 627907, gaps 80px, none overlap. Clones were appended at the page end. Nothing was deleted.

## Standing checks

| Check | Result |
|---|---|
| Admin djb2-xor, ids joined with no separator, first 2027 ids without `7230:71662` | `1857274486`, before and after |
| Sports Hub FNV-1a, first 2057 ids joined with commas | `a33a8789`, before and after |
| Original 3119 top-level ids | FNV-1a `4935abe4`, before and after |
| Top-level count | 3371 at the start (one added by another session since CH-F12) to 3392: 21 added here (17 backups, 2 state frames, 2 labels) |
| Text under 12px, rendered, on the 16 edited frames | none (hidden and ARCHIVED layers excluded) |
| Fills and strokes I added by hand | one stroke (the dashed box), bound to the navy variable `VariableID:5096:8`; no new colour |
| Overlaps among new and backup frames | none (gaps 80px or more); media children that run past their frame: none among visible layers |

## Task 1: the arrow yields to the video bar (CH-H46)

- Annotation `7761:155340`: new line `7814:169635` (placement line's style, 14px): "The arrow fades out while a video's progress bar is under it, and comes back once it has scrolled clear." The frame hugs its content, so it grew from 728 to 782. Backup `7814:169619`.
- Two new mobile states, copies of overlap frame `7761:156035`, left of it at x 111060 and 111530, y 19200, gaps 80px, free space checked. Both are named `Community feed / Video card + Back to top, arrow yielding / Mobile` plus a suffix so the two names differ:
  - `… — arrow shown, bar far` `7814:169636` (x 111060): the three post cards scrolled up 140px, so the video's bar area ends at y 700 and the arrow box (y 784 to 828) is 68px clear. Label `7814:169769`.
  - `… — arrow hidden, bar under it` `7814:169702` (x 111530): same scroll as `7761:156035` (bar area y 796 to 840 against the arrow box y 784 to 828). The arrow layer inside it (renamed "… hidden while yielding") is hidden, not deleted; a dashed 2px navy circle `7814:169768` (44px, x 16, y 784) marks its box. Label `7814:169770`.
- Margins from the merged code (`BackToTop.tsx`): hide when the arrow's box, grown by 8px (`BACK_TO_TOP_YIELD_MARGIN_PX`), meets a bar's touch area; show again once 16px clear (`BACK_TO_TOP_RELEASE_MARGIN_PX`). The two labels carry these numbers. The touch area is 44px on touch screens (`.vp__bar`, `--vp-bar-area`).
- Existing frame `7761:156035` was not changed, so it was not backed up.

## Task 2: 16 older Community mobile frames, post card padding 20 to 16

Each frame was read first. All 16 hold auto-layout post cards (width 358, children set to fill), so padding 16 on all four sides was enough for the text; heights follow. The composer in `6836:29312` stays 20px. Old backups nested inside the frames (`ARCHIVED — Post card (before the web …)`) were not touched.

| Frame | Cards changed | Frame height | Backup |
|---|---|---|---|
| `6709:26922` Profile, pinned entry BEFORE | 2 | 1207 to 1191 | `7814:169772` |
| `6709:27056` Profile, pinned entry AFTER | 2 | 1115 to 1099 | `7814:169913` |
| `6836:29312` Final entry from the carousel | 1 | 760 to 752 | `7814:170046` |
| `6849:29769` Author view, media under review | 1 | 674 to 666 | `7814:170157` |
| `6849:29813` Author view, media rejected | 1 | 840 to 832 | `7814:170221` |
| `6849:30022` Report menu, picture | 1 | 710 to 702 | `7814:170307` |
| `6849:30071` Report menu, video | 1 | 710 to 702 | `7814:170378` |
| `6849:30125` Report confirmation, picture | 1 | 710 to 702 | `7814:170454` |
| `6983:50150` Sensitive, blurred picture | 1 | 844 (fixed) | `7814:170520` |
| `6983:50197` Sensitive, blurred video | 1 | 844 (fixed) | `7814:170586` |
| `6983:50246` Sensitive, revealed | 1 | 844 (fixed) | `7814:170634` |
| `6983:50293` Sensitive, loading | 1 | 844 (fixed) | `7814:170680` |
| `6983:50328` Sensitive, failed | 1 | 844 (fixed) | `7814:170714` |
| `7116:69318` Report menu open (G6-2) | 1 | 658 to 650 | `7814:170755` |
| `7119:69677` Own post options open | 1 | 600 to 592 | `7814:170827` |
| `7119:69734` Confirm delete (G2-9) | 1 | 600 to 592 | `7814:170908` |

Card ids changed: `7740:148117`, `7740:148140`, `7740:148155`, `7740:148175`, `7740:148016`, `7734:148229`, `7734:148285`, `7734:148329`, `7734:148375`, `7734:148421`, `7735:146205`, `7735:146225`, `7735:146245`, `7735:146265`, `7735:146285`, `7734:148179`, `7733:148147`, `7733:148171` (18 cards). Each lost 8px of height. The five Sensitive Media frames are fixed at 844, so only the empty space grew.

Things that did not follow the auto-layout and were set by hand:
- Photo layers in the fixed-size media frames now fill the media width (324 or 326, was 318 inside 316).
- Right-aligned overlays moved right by the width gained: the 0:42 chip in `6849:30071` (x 271), the report control in `7116:69318` (x 273) and in `7119:69677` and `7119:69734` (x 310); the play disc and its icon in `6849:30071` moved 4px to stay where they were relative to the centre.
- The three menu and popover frames are anchored to the header, so each moved 4px right and 4px up (x 138, y 76; the confirm-delete popover x 78, y 76). Their right edges still sit on the card's inner edge.
- A hidden "Report menu" layer inside the media of `7119:69677` and `7119:69734` was shifted with its row and is still hidden.

## Not matched, notes

- Existing text found, not drawn by me: `7740:148129` in `6709:26922` (the "BEFORE" frame, locked note in the pinned card) still reads with `[COPY PENDING LEGAL REVIEW]`. The frame is a before-state; I left it as drawn and list it for a later pass. The other 15 frames have none.
- The phone rule also tightens action buttons (6px) and gaps; not redrawn, as in CH-F12.
- Screenshots were taken inline (not downloaded): both new states, the profile frame, the video report frame `6849:30071` and the menu frame `7119:69677`.
- The Build Plan docx was not edited (no #759 row).
