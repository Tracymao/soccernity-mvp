# CH-F17: older public tournament frames and My teams desktop frames match the shipped pages (2026-12-08)

Branch `figma-f17-older-tournament-frames` from `origin/main` (`6f1d1850`, which contains `ed200f1d`). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`, Light mode. Decision Log #831, register B-430, Section 368. Figma and docs only: no application code, test, route or colour changed. Source of truth is the merged code (founder direction, Option C): `TournamentMatchesPage.tsx`, `TournamentStagePage.tsx`, `TournamentTabs.tsx`, `tournamentShared.tsx`, `tournaments.css`, `matches.css`, `GrassrootsPage.tsx`, `GrassrootsPage.css`.

## 1. Standing hashes

| Check | Before | After |
|---|---|---|
| Admin, djb2-xor of the first 2028 ids without `7230:71662`, ids joined with no separator | 3527024778 | 3527024778 |
| Sports Hub, FNV-1a of the first 2057 ids joined by commas | 06d6918e | 06d6918e |
| Originals, FNV-1a of the first 3119 ids joined by commas | aa78acaa | aa78acaa |
| Top-level count | 3596 | 3631 (+35, the backups) |

Other sessions had added 13 top-level nodes since CH-F16 (3583 to 3596); the three hashes were already equal to CH-F16's. All edits are in place; the only new top-level nodes are the 35 backups, appended at the page end.

## 2. Where the frames are

The older public tournament frames are not top-level: they sit in the section `TOURNAMENT (phase 4)` (`7843:177126`), desktop column x 2300, mobile column x 3820. The two My teams frames are top-level. The CH-F16 frames (`7951:*`) are top-level.

## 3. Task 1: empty states (done)

`7858:183063` (desktop) and `7858:183855` (mobile) are the only Fixtures, Results, Tables or Bracket empty frames (the Tables and Bracket pages have "No table yet" and "No bracket yet" panels in the code but no frame; not drawn, not in this brief). Redrawn to the code: h3 "No fixtures yet" (18px, 600), sentence "Fixtures appear here once the organisers have published them." (14px), panel gap 10 as `.tn-panel`. There is no Results empty frame; the code's Results wording ("No results yet" / "Results appear here once matches have been played and the organisers have published them.") is in `TournamentMatchesPage.tsx` for when one is drawn.

## 4. Task 2: tab bar, h2, meta line (done)

- Tab bar: an `Tab — Overview` tab (inactive style, cloned from a sibling) added first, so the order is Overview, Fixtures, Results, Tables, Bracket as `TournamentTabs` builds it; the active tab is unchanged on each frame (Fixtures, Results, Tables or Bracket).
- h2 `Fixtures heading` / `Results heading` (18px, 600, 130%) added at the top of a `Section — Fixtures|Results` (vertical, gap 16 as `.tn-stack`) that now holds the h2 and the day groups or the panel or the skeleton.
- Meta line: Tables and Bracket frames lose the zone suffix, because the stage pages call `TournamentHeading` without a zone ("Starts 14 March 2027"). The two Fixtures loading frames lose it too: the zone is null until the first match read returns. Loaded Fixtures and Results frames keep "· All times are Europe/London time", which is what the code prints once the read has returned. So the CH-F16 note that the Fixtures frames show a wrong suffix was right only for the loading frames.
- Mobile tab bars: 13px labels and an 8px gap (`matches.css`, max-width 480px). At the old 14px and 22px gap five tabs were 377px wide in a 326px column; now 301px.

| Page | Desktop | Mobile |
|---|---|---|
| Fixtures | `7858:182455` | `7858:183550` |
| Results | `7858:182687` | `7858:183675` |
| Fixtures, knockout, waiting slots | `7858:182877` | `7858:183767` |
| Fixtures, empty | `7858:183063` | `7858:183855` |
| Fixtures, loading | `7858:183206` | `7858:183909` |
| Fixtures, other label (County) | `7858:183362` | `7858:183976` |
| Tables, six groups / one area of three | `7859:183745`, `7859:184667` | `7859:184927`, `7859:185508` |
| Bracket, 4 / 8 / 16 / 6 with byes (mobile: 8 / 16 / 6) | `7859:185643`, `7859:185817`, `7859:186036`, `7859:186338` | `7859:186553`, `7859:186674`, `7859:186863` |

New nodes: one Overview tab per changed frame (`7958:206511` to `7958:206625`; the first is `7958:206511`, the last `7958:206625`), Sections `7958:206514`, `206519`, `206524`, `206529`, `206534`, `206539`, `206544`, `206549`, `206554`, `206559`, `206564`, `206569` (each with its h2 as the next id).

CH-F16 frames changed because the code proves a mismatch (their tab bar had no Overview, and the mobile ones the old 14px/22px bar): section-level error frames `7951:195862`, `7951:196013`, `7951:196211`, `7951:196477` (desktop), `7951:197103`, `7951:197165`, `7951:197265`, `7951:197406` (mobile): Overview added, mobile bar resized. Mobile not-available frames `7951:197533`, `7951:197674`: mobile bar resized only (they already had Overview). Meta lines there already read "Starts 14 March 2027" and are unchanged.

Heights grew by the h2 (the Fixtures family) or shrank by a line (the mobile Tables and Bracket meta line is now one line), so the frames and labels below them in the two section columns were shifted by the cumulative change, keeping every original gap. No frame was resized beyond that; no id moved.

## 5. Task 3: My teams desktop frames (done)

`7597:134168` and `7597:134755`: `Content` 700 to 760px (`.grassroots-page` max-width 760), x 370 to 340; the 9 and 10 fixed-700 children (search, cards, annotations, the empty-state cards, the list) widened to 760; page padding and every section below unchanged. The Header now holds an `Actions` row (gap 10, `.grassroots-page__actions`) with the existing Register your team button and a new secondary `Button — Tournaments` (cloned from the CH-F16 in-page frame `7952:196618`: 124 by 44, label "Tournaments"). New ids: `7958:206628`, `7958:206629` and `7958:206631`, `7958:206632`. Frame heights unchanged (1411, 1093).

## 6. Task 4: navbar width

The 428px mobile navbar instance was set to 390 on every touched mobile frame (the 11 older mobile frames, 6 Fixtures family, 2 Tables and 3 Bracket, and the 6 CH-F16 mobile frames); the main component is untouched. Same fault found and not changed: `7589:123544`, `7825:174103`, the 12 `Tournaments / Manager — ... / Mobile` frames (`7856:181350` to `7857:182681`), the 5 public Match mobile frames (`7858:185964`, `7858:186035`, `7899:193990`, `7899:194224`, `7899:194458`).

## 7. Backups and placement

35 backups `ARCHIVED — <name> (before CH-F17)`, one per frame changed. Row at y 667900 (below CH-F16's backups, whose lowest end was y 667785), x from 6000 with 80px gaps, ending x 38890; the three tall ones (more than 1520px: `7859:183745`, `7859:184927`, `7859:186674`) at y 677200 below CH-F16's last frame (end y 677120). Ids `7958:200277` to `7958:204097`.

Original to backup: 7858:182455 7958:200277, 182687 200402, 182877 200485, 183063 200564, 183206 200600, 183362 200649, 183550 200730, 183675 200837, 183767 200911, 183855 200981, 183909 201017, 183976 201066; 7859:183745 201138, 184667 201953, 184927 202106, 185508 202669, 185643 202786, 185817 202853, 186036 202965, 186338 203160, 186553 203268, 186674 203371, 186863 203542; 7951:195862 203641, 196013 203680, 196211 203719, 196477 203756, 197103 203793, 197165 203832, 197265 203871, 197406 203908, 197533 203945, 197674 203965; 7597:134168 203985, 134755 204097.

No layer deleted or hidden: the Register button was moved into `Actions`, not replaced.

## 8. Checks

- Every touched frame: no visible text under 12px (13px is the lowest); the 14 new wrapper frames had a default fill that was cleared, so no unbound solid fill outside instances; no new colour (new text copies the title's bound `text/primary` fill; the Tournaments button is the CH-F16 clone); invented names only (Riverside Community Cup, the CH-F16 team names).
- Screenshots looked at: empty state `7858:183063`, Results mobile `7858:183675` (tab bar, h2, day heading, cards), My teams `7597:134168`. The first pass of the h2 left the new Sections with a default fill; cleared before the final look.
- No `[COPY PENDING ...]` string found on any touched frame; none drawn.

## 9. Found, not changed, and not matched

- The page header in the code is the title, a status pill (`StatusPill`), a place line (`placeLine`, e.g. a region and country) and the date line. Every frame in the family, old and CH-F16, draws the title and the date line only. Not drawn: the pill and a place line need a pill design and invented place text; the brief named the tab bar, h2 and meta line.
- Results frames draw a "Final" chip on finished matches; the code says "Result in" for every finished match and never "Final" (`matchShared.tsx`, the page header comment). Not in this brief.
- The two Fixtures loading frames draw three skeleton cards; the code draws `LoadingState` (label "Loading the fixtures…"). Left as drawn.
- Button size: the code's `.grassroots-btn--inline` is 15px with 12px by 20px padding; the Register button in the My teams frames, and the Tournaments button cloned from CH-F16, are 14px with 16px padding and 44px high. Left as CH-F16 drew it.
- Not browser-checked, no phone check, no dark mode, tablet, admin or sign-in badge (`#55acee`) change.
- The Waves table and the Section 3 W0 list in the register are not updated (the gap B-421 to B-425 left open); the Build Plan docx has no #831 row.

## 10. Update (CH-F18, tournament frame leftovers, Decision Log #834)

Done in CH-F18 (`docs/figma-f18-tournament-frame-leftovers-report.md`): the status pill and place line (section 9, first item), the "Final" chip, the loading frames, the inline button size and the 428px navbar on the 18 other mobile frames (section 6). Still open: the Tables and Bracket empty-panel frames.
