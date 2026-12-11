# Figma: Muted accounts "Load more" (A22-B)

Decision Log #913, register Section 454. Branch: `claude/tender-goldberg-4wg1m2` (the prompt named `figma/muted-load-more`; the session was told to push to the claude branch). Not merged.

States in scope 3; opened both 3; measured 0; rule only 0; not reached 0; frames changed 2; frames drawn 4; layers archived 0.

**Source of the Dev shots:** A22-A was merged on `main` (commit `80f74a4`, `docs/muted-load-more-report.md`, Decision Log #912, register Section 453) before I started. I fetched `main`, saw Dev numbers up to #912 / Section 453 (A21-A #910, A21-B #911), and compared against the real shots in `docs/screens/web-states-sweep-3/`. I took #913 and Section 454; others may renumber.

## Ledger

| state | Dev shots (1280 / 390) | Figma frame id (desktop / mobile) | how checked | result |
| --- | --- | --- | --- | --- |
| muted-accounts-load-more | `muted-accounts-load-more-after-1280.png` / `-390.png` | `8158:256277` / `8158:256760` | opened both | restyled in place, matches |
| muted-accounts-load-more-loading | `muted-accounts-load-more-loading-after-1280.png` / `-390.png` | `8181:257322` / `8181:257779` (new) | opened both | drawn, matches |
| muted-accounts-load-more-failed | `muted-accounts-load-more-failed-after-1280.png` / `-390.png` | `8181:257549` / `8181:257888` (new) | opened both | drawn, matches |

`rule only 0`, `not reached 0`. Every row of the A19 leftovers for this screen (Load more `rule only`, loading and failed `no screenshot`) now ends `opened both`. No tablet frame exists for this screen; no 820 shot was taken, so none was drawn.

## Frames restyled (id)

- `8158:256277` desktop, `8158:256760` mobile. Changes (frame, old, new):
  - list rows: 3 rows (`tobi_9`, `ade_b`, `Soccernity member`) became the code's 5: `tobi_9`, `ada_1`, `kemi_gk`, `chi_m`, `Soccernity member`. Text and avatar letters changed (`ade_b` to `ada_1`, A kept; two rows cloned for `kemi_gk`/K and `chi_m`/C).
  - Load more: moved out of the list body into the section, so it sits 16px below the list (it was 12px; code is the section's 16 gap, the rows' own gap stays 12).
  - mobile Load more: 122 wide to full width (326), as at 390 in Dev. Desktop stays hugging, left-aligned, 122 x 48.
  - panel card 650 to 794 high (desktop frame 935 to 1079); mobile frame 844 to 916 (the Dev shot is 916).
  - Left alone because already equal to Dev (numbers and look): title/lead, switch rows 56, section title 16 Montserrat 600, row height 58, avatar 40 round, name Inter 600 16, Unmute 83 x 40 radius 8, Load more 48 tall radius 8, rail with the green tint and 3px bar on Notification Preferences (no solid navy selected row: 0 fixed).

## New frames (all clones of the restyled Load more frames, named like their neighbours)

| id | name | follows |
| --- | --- | --- |
| `8181:257322` | Settings — Muted accounts — People list — Load more — Loading | `muted-accounts-load-more-loading-after-1280.png` |
| `8181:257549` | Settings — Muted accounts — People list — Load more — Failed | `muted-accounts-load-more-failed-after-1280.png` |
| `8181:257779` | … — Load more — Loading — Mobile | `…-loading-after-390.png` |
| `8181:257888` | … — Load more — Failed — Mobile | `…-failed-after-390.png` |

- Loading: five rows stay, Load more removed, and a 3px full-width bar at the very top in `brand/green` (Dev pixel #7BB929, 3px). The bar is a mark, not text. Nothing says "loading" in the code, so nothing is drawn.
- Failed: page one stays, Load more removed. Above the rows, under the section title: a 3px `semantic/alert` bar (Dev pixel #FA0606) with the line "Couldn’t load the people you’ve muted." (Inter 14/22, `color/text/primary`), 16px gap, then a "Try again" button (48 tall, radius 8; hugging at desktop, full width at mobile), 16px gap, then the rows. Red is the bar only; the text is navy.
- Placed to the right of their Load more frames (desktop at x 8120 and 9680, mobile at 2870 and 3380, same y), no overlap with any other top-level frame (checked). Cloned archive layers were not kept in the clones.

## Archived, older-name pairs, Figma only

None. No layer or frame archived; no older-name pair; no Figma-only extra found in these frames. (The two existing hidden `ARCHIVED — pre-premium layers` groups in `8158:256277` and `8158:256760` were left as they were.)

## Copy fixes

| frame | old | new |
| --- | --- | --- |
| `8158:256277`, `8158:256760` | row `ade_b` | `ada_1` |
| both | (no row) | `kemi_gk` (K), `chi_m` (C) added |
| new Failed frames | (none) | "Couldn’t load the people you’ve muted." and "Try again" (code strings) |

## Standing check

| reading | before | after |
| --- | --- | --- |
| hash (top-level ids minus `7230:71662`, first 2027, djb2-xor) | 3527024778 | 3527024778 |
| queue `5794:8710` | 1100 x 620 | 1100 x 620 |
| top-level count | 4501 | 4505 (the four new frames; nothing else) |

The hash did not move. The text script (sizes under 12, text outside its frame, overlapping text; hidden and `ARCHIVED` layers ignored) ran over all six frames: texts 30/25/29/31/24/26, zero findings.

## Code screenshots opened and compared

`muted-accounts-load-more-after-1280.png`, `-after-390.png`, `muted-accounts-load-more-loading-after-1280.png`, `-after-390.png`, `muted-accounts-load-more-failed-after-1280.png`, `-after-390.png`: all six opened, each beside the Figma frame screenshot. Pixel measures from the Dev PNGs: top bar 3px #7BB929; error bar 3px #FA0606.

## Not matched or not checked

- The shared top navbar (search field tint, icon tiles and photo avatar vs the code's plain icons and "SO" avatar) differs from Dev in these frames. It is the shared Settings Shell / navbar instance, outside this list; not changed.
- Desktop bottom margin below the card is 100 in Figma, 34 in the Dev shot (page padding, not a screen difference).
- The Dev shots are 1280 wide and the Figma frames 1440; I compared proportions and measured values, not pixels at the same width.
- Code only, not drawn (interaction shots): none exist for this screen. Open product question from A22-A, not ours: the Load more button disappears with no "Loading…" text while page two loads.
