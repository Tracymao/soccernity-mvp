# CH-F18 (tournament frame leftovers): header pill and place line, "Result in", loading frames, inline button size, navbar widths (2026-12-08)

Branch `figma-f18-tournament-frame-leftovers` from `origin/main` (`c0112d40`, then fast-forwarded to `9cc445c9`). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`, Light mode. Decision Log #835, register B-432, Section 373. Figma and docs only: no application code, test, route or colour changed. Source of truth is the merged code (founder direction, Option C). Name clash: another pull request (`figma/web-report-context-archive`, Decision Log #833, Section 370) also calls itself CH-F18; this report is the tournament-frame one, and its backups are named `(before CH-F18)` as the brief says, so the two sets are told apart by the name before the bracket.

## 1. Standing hashes

| Check | Before | After |
|---|---|---|
| Admin, first 2028 ids without `7230:71662` | 3527024778 | 3527024778 |
| Sports Hub, first 2057 ids | 06d6918e | 06d6918e |
| Originals, first 3119 ids | aa78acaa | aa78acaa |
| Top-level count | 3632 | 3715 (+57 my backups; the other +26 are Notification Centre, Clubs, Profile and Academy frames from other sessions, all after id 3631) |

Every edit is in place. The only new top-level nodes I made are the 57 backups. The 6 new loading frames and their labels are inside the section `TOURNAMENT (phase 4)` (`7843:177126`), not top level.

## 2. Task 1: status pill and place line (done, 35 frames)

The code's `TournamentHeading` is one `header.tn-head` (gap 10): title, `StatusPill`, `placeLine`, date line. On each frame I added a `Header` auto-layout frame (vertical, gap 10, no fill) at the title's place, holding the existing title, a pill, a new `Place line` text and the existing date line, in the code's order. Nothing was designed: the pill is a clone of `Badge — REGISTRATION CLOSED` from the Riverside tournament-page frames (`7776:162833` desktop, `7776:162888` mobile), and the place text is the one those frames use ("Riverside State, Northland"; "Highland Province, Southland" on the two County frames, which are Highland Grassroots Cup).

- Pill state: every frame's date line says "Starts ...", which `whenLine` prints only for open, draft or closed tournaments (a running or finished one says "Started"). I used "Registration closed" (`pillKind` for an open tournament with registration shut), because the frames show published fixtures. "Open" would also be valid; this is a judgment, not stated in the code.
- Date line: the code's `.tn-meta` is 14px with a 1.5 line height; the frames drew the date line at 13px. The date line and the new place line are both 14px at 150% now (corrects the frame to the code).
- Section frames (ids `7858:` Fixtures family 12: `182455`, `182687`, `182877`, `183063`, `183206`, `183362`, `183550`, `183675`, `183767`, `183855`, `183909`, `183976`; `7859:` Tables and Bracket 11: `183745`, `184667`, `184927`, `185508`, `185643`, `185817`, `186036`, `186338`, `186553`, `186674`, `186863`). Headers `7974:206142` to `7974:206233`.
- CH-F16 section-level frames, 12 (matches or table could not load, tables or bracket not available yet; desktop `7951:195862`, `196013`, `196211`, `196477`, `196657`, `196923`; mobile `7951:197103`, `197165`, `197265`, `197406`, `197533`, `197674`). Headers `7974:206234` to `7974:206281`.
- No header on the tournament not found (`7951:194798` etc.) and tournament could not load frames (`7951:194808` etc.): the code returns before `TournamentHeading` in both states.
- Heights grew 52px (desktop), 52 to 73px (mobile; the County mobile date line wraps to three lines). Every frame and label below a grown one, in both section columns, was moved down by the cumulative change.

## 3. Task 2: "Result in" (done, 12 chips on 10 frames)

`matchShared.tsx` has one finished chip: "Result in", `.tm-chip--finished` (green fill, on-green text, 12px bold). The "Final" chip was navy with on-navy text, so the look followed the code: chip fill `brand/green`, text `color/text/on-green`, text "Result in", layer renamed `Chip — Result in`, size 12px unchanged (width 48 to 70, the chip hugs its text). Frames: `7858:182455`, `182687` (2 chips), `183362`, `183550`, `183675` (2), `183976`, `184498`, `184656`, `185964`, `186035`. Not changed: the round name "Final" on the Bracket frames (it is a round heading in `BracketView`, not a match chip).

## 4. Task 3: loading frames (done; 2 redrawn, 6 drawn)

`LoadingState` (`components/loading/LoadingState.tsx`) draws only a spinner: a 32px ring (3px, `--sn-green-tint-12` track, `--sn-brand-green` top quarter) centred in a block at least 96px high; the label ("Loading the fixtures...") is visually hidden screen-reader text. Each loading frame now carries a `LoadingState — section (label for screen readers: ...)` frame, 96px high, with a `Spinner` of two ring ellipses bound to `brand/green-tint` and `brand/green`.
- Fixtures loading `7858:183206` (desktop) and `7858:183909` (mobile): the four `Skeleton` cards (`7858:183346`, `183350`, `183354`, `183358`; `7858:183960`, `183964`, `183968`, `183972`) are hidden, not deleted; the frames are 336px shorter and the items below were moved up. Spinner frames `7974:206282`, `7974:206286`.
- Missing frames drawn (cloned from the loaded or error frame of the same page, body hidden, spinner added, zone suffix removed from the Results date line because the zone is null until the first read returns): Results `7974:206294` desktop, `7974:206816` mobile (label "Loading the results..."); Tables `7974:206500`, `7974:206924` (the stage pages' "Loading the tables..."); Bracket `7974:206658`, `7974:206993` ("Loading the bracket..."). Labels `Label — F18a, F18b, F18c` (`7974:206499`, `206657`, `206815`, `206923`, `206992`, `207061`). Hidden layers: `7974:206336`, `206540`, `206542`, `206698`, `206700`, `206858`, `206964`, `206966`, `207033`, `207035`. They sit under the last frame of each section column (x 2300 and 3820).
- Page-level loading ("Loading tournament...", a 50vh spinner with no header) is not drawn; no frame existed and the brief named the section loaders.

## 5. Task 4: inline button size (done on the 4 buttons)

`.grassroots-btn--inline` is 15px text, 12px by 20px padding, plus the 1px border: a 46px box, as the mobile My teams frames already draw (`7940:191552`, `182x46`, padding 21 by 13). On `7597:134168` and `7597:134755` the Register your team buttons (`7597:134174`, `7597:134761`) and Tournaments buttons (`7958:206629`, `7958:206632`) are now 15px, padding 21 by 13 (border included), hugging: Register 182x46 with the 1px navy border the code and the mobile button have, Tournaments 140x46. 46px is over the 44px tap size, so no tap-area layer was needed. Frames grew 2px (1413, 1095); nothing sits below them. The CH-F16 `Try again` buttons are already 15px and full width, which is right for `.grassroots-btn--inline` in the page's flex column.

## 6. Task 5: navbar width (done on 18 frames)

The 428px navbar instance was set to 390 (main component untouched) on `7589:123544`, `7825:174103`, the 11 `Tournaments / Manager — ... / Mobile` frames (`7856:181350`, `181430`, `182274`, `182382`, `182491`, `182611`, `7857:182484`, `182529`, `182583`, `182638`, `182681`) and the 5 public Match mobile frames (`7858:185964`, `186035`, `7899:193990`, `194224`, `194458`). The brief says 12 manager frames; the section has 11 (the page scan finds exactly 18 live frames with the fault). Scan: every top-level frame and every section child, any direct-child instance wider than its frame; the only other hits are old `ARCHIVED` backups (left as they are).

## 7. Backups and placement

57 backups `ARCHIVED — <name> (before CH-F18)`, ids `7966:204870` to `7966:212014`, one per existing frame changed (a frame changed by several tasks is backed up once). Row at y 679709 (CH-F17's rows ended at y 679629), x from 6000 with 80px gaps, ending x 52880; frames taller than 1520px in a second row at y 681309. No overlap with any other top-level node. The 6 new frames need none.

## 8. Checks

- No visible text under 12px on any touched frame (the pill and chip text are 12px). No overlap in either section column after the moves (a 9 to 13px label-over-frame overlap in the mobile column from CH-F17's shift was already there; the columns were re-spaced to a 21px gap). Fills bound to existing variables; no new colour; invented names only (Riverside Community Cup, Highland Grassroots Cup, the CH-F16 team names).
- Screenshots looked at: Fixtures desktop header `7858:182455`, Results mobile `7858:183675` ("Result in"), Tables loading `7974:206500`, My teams `7597:134168`, Match mobile `7858:185964` (navbar at 390).
- No `[COPY PENDING ...]` string found on any touched frame; none drawn. Nothing legally sensitive added.

## 9. Not matched, not done

- The Tables and Bracket empty panels ("No table yet", "No bracket yet") still have no frame; not in this brief.
- `.grassroots-page` is 760px wide in the code; the older tournament frames draw a 900px column (the Fixtures family) and a 1100px one. Not changed here.
- The other 14px buttons on the My teams frames (Accept, Decline, the Register buttons in the cards) are not `--inline` clones from CH-F17 and were left.
- Not browser-checked; no dark mode, tablet, admin or sign-in badge (`#55acee`) change. The Waves table and Section 3 W0 list in the register are still not updated; the Build Plan docx has no #835 row.
