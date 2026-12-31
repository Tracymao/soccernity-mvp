# DM-1 run 3: dark mode designs, last run (2026-12-31)

Figma and docs only. No code changed. Register Section 579, Decision Log #1051.

**Finished.** No rows are left in `docs/figma-dark-ledger.tsv`.

## Rows done: 93 (333 of 338)

- 32 web and 61 admin menus, dialogs and overlays.
- The other 5 rows never needed work: 4 web routes need no frame, and one admin menu (the dashboard menu) has no light frame.

## Frames made

- 92 dark frames added to the section **DARK MODE** (`8727:430028`). Each is set to Dark. "Remove staff account" uses the frame made for its route in run 2.
- Over the three runs: 441 dark frames.
- The approved samples section `8722:429616` is renamed "ARCHIVED — Dark mode samples (approved 2026-12-31)".
- No new variables, components or light frames.
- Figma versions saved before and after the run.

## How it was checked

- Every new frame was looked at in a screenshot.
- Faults found and fixed, in dark copies only:
  - Buttons made of a single symbol (three dots, arrows, crosses) could come out blank. Those characters were redrawn in all dark frames; only frames from this run had changed size.
  - The selected item in the admin side menu turned green like a main button. Navy again.
  - The picture crop area lost its white grid and handles. It now matches the light design.
  - The stand-in ID picture on the age proof screens turned dark. It now matches the light design, including one frame made in run 2.
  - Three dialog cards on their own (crop cover picture, remove picture, club picker) took the page colour. They use the card colour.
- Faint paints compared with the light originals: 5,459 checked, none lost.
- All 92 frames are set to Dark. None of their light originals is. No two frames in the section overlap, and the section covers nothing else.
- Canvas, counting hidden layers: the 8,721 top-level items are the same, in the same order. The layer count inside every item outside the DARK MODE section is the same as after run 2. So the light screens are unchanged.

## Low contrast (nothing was recoloured to fix these)

| Colours | Ratio | Where |
|---|---|---|
| `#282e65` on `#161937`, `#282e65` on `#0d0f21` | 1.4 to 1.5 | navy that marks a choice: the "Alert on" bell circle, the selected "By region" and "Weekly" switches; also the edge of pop-up messages and tooltips |
| `#393c55` on `#161937`, `#313342` on `#0d0f21` | 1.5 to 1.6 | field and card borders (`color/icon/inactive`) |
| `#161937` on `#313342` | 1.4 | knob of a switch that is off |

The selected admin side menu item, header icons and search magnifier are the same as listed for runs 1 and 2.

Disabled controls, listed for completeness:

| Colours | Ratio | Where |
|---|---|---|
| `#6e6f7a` on `#0d0f21` | 3.8 | "Save as Draft" on the admin article form |
| `#394c4d` on `#4e712f` | 1.6 | "Generate fixtures", "Regenerate" |
| `#354846` on `#3e5931` | 1.2 | "Add club", "Approve", "Publish week" |
| `#32443e` on `#395324` | 1.2 | "Publish" on the admin article form |

The figures are worked out from the fill colours. Text over photos and illustrations was not measured.

## Open points across the three runs

- Resolved 2026-12-31: the dashboard chart bars are `brand/green` in dark (founder decision #1052). They were navy on the dark card (1.4); green is 7.2. The light dashboard keeps navy.
- The light tournament consent emails still show "[COPY PENDING LEGAL REVIEW]" tags (run 1). The dark copies show the same.
- The search box on admin media upload overlaps the line below it, and the privacy page shows literal `**` marks, in the light designs too (run 2).
- The dark frames follow the light designs as they were on 2026-12-31. Compare them with the web dark mode (PR #1497) once both are merged.
