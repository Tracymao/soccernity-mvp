# A32-E: missing admin screens drawn; admin "Retry" texts changed to "Try again" (Figma report)

Date: 2026-12-20. Decision Log #959, register Section 500 (first taken as #957 / Section 498; renumbered when `main` was merged in, see below). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. No code changed. One builder, run after A32-D was merged (PR #1368, `6d92212`).

Branch note: the brief names `figma/a32e-draw-missing-admin-screens`; this session was told to develop on `claude/peaceful-pasteur-wf0tac` and push nowhere else, so the work is on that branch and the pull request goes into `main`.

## Summary line

frames drawn 37 (of cap 60; 32 in the first pass, 5 tournament detail frames in the follow-up); families fully done 4 of 9 (Users, Categories, Competitions, Matches); families partly done 5 (Create tournament, Tournament detail, Entries, Fixtures/schedule/standings/progression, Age proofs); frames with no shot 0; shots with no frame 209 (of 246 shots in the nine families); Retry texts changed 15 in 14 frames; pixel-difference frames fixed 3 of 3; hash 3527024778 before and after; count 4648 before, 4712 after the first pass, 4728 after the follow-up (4712 + 10 mine + 6 added by another session, see Standing checks); opened both 10; measured 30; rule only 14; not reached 0 families (the 209 shots left undrawn are listed as `no frame` per family below).

"Fully done" means every state the brief's table names for the family is drawn. "Partly done" means at least one named state is not drawn.

## Dev numbers seen

Fetched `main` at the start and again before writing this report: `main` is `6d92212` (Merge of PR #1368, A32-D). The highest Decision Log number there is **#956** and the highest register section is **497** (both A32-D). Numbers first taken here: #957 / Section 498. When `main` was merged into this branch on 2026-12-20 it already held CH-H60 (#957 / Section 498 / B-493) and CH-F27 (#958 / Section 499 / B-494), so this work was renumbered to the next free: **#959 / Section 500** (no B-number).

## "Try again" pass

Done first. 1,390 candidate text nodes were scanned in the admin frames, with 0 errors. 15 texts that said "Retry" now say "Try again", in 14 non-archived admin frames:
`6644:23391`, `6645:22922`, `6646:24345`, `6647:24060` (two texts), `6738:28328`, `6955:43361`, `7075:65920` (two instance overrides), `7230:71662`, `7403:70052`, `7417:72121`, `7424:70429`, `6876:31513`, `6940:39356`, `6940:39925`.
Ten `Competition (web)` frames still say "Retry" on purpose: the web app's `competitionCopy.ts` still says "Retry" (A32-D reported it, not changed). A Figma version was saved after the pass. Ledger word for these 14 frames: `rule only` (changed by the founder's rule, not compared to a shot).

## The three pixel-difference frames

A32-D's report (`docs/a32d-admin-try-again-and-pixel-causes-report.md`) gave the cause for each: line heights the CSS leaves at "normal" where the frames draw 20 or 24.

- `7074:64435` Suspected illegal list: the back link row is 16 px in code and 24 in Figma; the Figma row was set to the code's 16.
- `6647:25540` User detail: the title row, two card titles (21 against 24) and nine rows (17 against 20) were set to the code's boxes.
- `8031:245528` Daily point caps: the note and two labels were set to the code's line heights.

Each was read back and equals the A32-D numbers (code wins). One difference is recorded, not closed: on `7074:64435` the suspected-illegal link text box is 107 wide in Figma; the A32-D report says "about 98". A version was saved after this step. A32-D's register text gives the Daily point caps difference as 14 px in one place and 8 + 4 + 4 = 16 px in another; the Figma boxes follow the code, not either total.

## What was drawn

Frames are on page `0:1`, appended last in page order, each with a `Label — …` text node 48 px above it. Frame names follow `Admin — <Family> — <State> (A32-E)`. Menu item highlighted: Tournaments for families 4 to 9, Competitions for family 3, Categories for family 2, Users for family 1. Desktop 1440 only. Every frame was built from the shell and the file's variables and text styles; no new colour or hue.

### Family 1: Users

| Frame id | Label id | Name | Size | Position (x,y) | Shot | Ledger |
|---|---|---|---|---|---|---|
| `8349:264790` | `8349:265305` | Admin — Users — List — Populated (A32-E) | 1440x1184 | 115780,-11700 | `admin-users-populated-after-1280.png` | opened both; measured |
| `8350:264517` | `8350:264957` | Admin — Users — List — Suspended tab (A32-E) | 1440x1184 | 117420,-11700 | `admin-users-tab-suspended-after-1280.png` | opened both; measured |
| `8350:264958` | `8350:265376` | Admin — Users — List — Empty (A32-E) | 1440x1184 | 119060,-11700 | `admin-users-empty-after-1280.png` | opened both; measured |
| `8350:265377` | `8350:265794` | Admin — Users — List — Loading (A32-E) | 1440x1184 | 120700,-11700 | `admin-users-loading-after-1280.png` | opened both; measured |
| `8350:265795` | `8350:266214` | Admin — Users — List — Load error (A32-E) | 1440x1184 | 122340,-11700 | `admin-users-error-after-1280.png` | opened both; measured |

### Family 2: Categories

| Frame id | Label id | Name | Size | Position (x,y) | Shot | Ledger |
|---|---|---|---|---|---|---|
| `8354:265017` | `8354:265480` | Admin — Categories — List — Populated (A32-E) | 1440x1184 | 115780,-10300 | `admin-categories-populated-after-1280.png` | opened both; measured |
| `8354:265481` | `8354:265893` | Admin — Categories — List — Empty (A32-E) | 1440x1184 | 117420,-10300 | `admin-categories-empty-after-1280.png` | opened both; measured |
| `8354:265894` | `8354:266307` | Admin — Categories — List — Load error (A32-E) | 1440x1184 | 119060,-10300 | `admin-categories-error-after-1280.png` | opened both; measured |
| `8354:266308` | `8354:266715` | Admin — Categories — Add — Form filled (A32-E) | 1440x1184 | 120700,-10300 | `admin-category-add-filled-after-1280.png` | opened both; measured |
| `8354:266716` | `8354:267126` | Admin — Categories — Add — Validation duplicate name (A32-E) | 1440x1184 | 122340,-10300 | `admin-category-add-duplicate-after-1280.png` | opened both; measured |

### Family 3: Competitions (create and manage)

| Frame id | Label id | Name | Size | Position (x,y) | Shot | Ledger |
|---|---|---|---|---|---|---|
| `8356:265642` | `8356:266109` | Admin — Competitions — Create form — Filled (prediction) (A32-E) | 1440x1450 | -30490,524500 | `admin-competition-create-filled-prediction-after-1280.png` | measured |
| `8356:266110` | `8356:266587` | Admin — Competitions — Create form — Validation errors (A32-E) | 1440x1601 | -28850,524500 | `admin-competition-create-errors-after-1280.png` | measured |
| `8358:265892` | `8358:266351` | Admin — Competitions — Manage — Closed, voting open (A32-E) | 1440x1272 | -27210,524500 | `admin-competition-manage-closed-voting-open-after-1280.png` | measured |
| `8358:266352` | `8358:266858` | Admin — Competitions — Manage — Scores, update error (A32-E) | 1440x1411 | -25570,524500 | `admin-competition-manage-ready-error-after-1280.png` | measured |
| `8358:266859` | `8358:267282` | Admin — Competitions — Manage — Load error (A32-E) | 1440x1184 | -23930,524500 | `admin-competition-manage-load-error-after-1280.png` | measured |

### Family 4: Create tournament

| Frame id | Label id | Name | Size | Position (x,y) | Shot | Ledger |
|---|---|---|---|---|---|---|
| `8361:266267` | `8361:266730` | Admin — Tournaments — Create — Form filled (A32-E) | 1440x1898 | 166800,0 | `admin-tournament-create-filled-after-1280.png` | measured |

### Family 5: Tournament detail

| Frame id | Label id | Name | Size | Position (x,y) | Shot | Ledger |
|---|---|---|---|---|---|---|
| `8364:266392` | `8364:266828` | Admin — Tournaments — Detail — Editor view, open (A32-E) | 1440x1507 | 166800,2600 | `admin-tournament-detail-editor-view-after-1280.png` | measured (header and facts re-aligned in the follow-up; was 1440x1559) |
| `8385:270731` | `8385:271247` | Admin — Tournaments — Detail — Registration open (A32-E) | 1440x3139 | 176400,2600 | `admin-tournament-detail-open-registration-open-after-1280.png` | measured |
| `8386:269284` | `8386:269615` | Admin — Tournaments — Detail — Area rename (A32-E) | 1440x3139 | 178040,2600 | `admin-tournament-detail-area-rename-after-1280.png` | measured |
| `8386:269747` | `8386:270078` | Admin — Tournaments — Detail — Player names on (A32-E) | 1440x3139 | 179680,2600 | `admin-tournament-detail-player-names-on-after-1280.png` | measured |
| `8386:270204` | `8386:270535` | Admin — Tournaments — Detail — Registration closed (A32-E) | 1440x3139 | 181320,2600 | `admin-tournament-detail-open-registration-closed-after-1280.png` | measured |
| `8389:269659` | `8389:270238` | Admin — Tournaments — Detail — Draft, adding a stage (A32-E) | 1440x3569 | 182960,2600 | `admin-tournament-detail-stage-add-card-after-1280.png` | measured |

The five follow-up frames sit in a row at x 176400 and up, y 2600, because the first frame's row (x 166800 to 170080) has families 6 and 7 directly below it at y 5200 and 7800 and these frames are 3139 to 3569 px high. They map to the brief's first four (main = registration open; areas = area rename; stages = draft with the stage add card; show player names = player names on), plus registration closed as the fifth.

### Family 6: Tournament entries and entry players

| Frame id | Label id | Name | Size | Position (x,y) | Shot | Ledger |
|---|---|---|---|---|---|---|
| `8365:266517` | `8365:266986` | Admin — Tournaments — Entries — Populated (A32-E) | 1440x1437 | 166800,5200 | `admin-tournament-entries-populated-after-1280.png` | measured |
| `8366:266642` | `8366:267026` | Admin — Tournaments — Entry players — Populated (A32-E) | 1440x1317 | 168440,5200 | `admin-entry-players-populated-after-1280.png` | measured |
| `8379:268247` | `8379:268574` | Admin — Tournaments — Entries — Empty (A32-E) | 1440x1040 | 168440,15400 | `admin-tournament-entries-empty-after-1280.png` | measured |
| `8379:268575` | `8379:268904` | Admin — Tournaments — Entries — Load error (A32-E) | 1440x1040 | 170080,15400 | `admin-tournament-entries-error-after-1280.png` | measured |

### Family 7: Fixtures, schedule, standings, progression

| Frame id | Label id | Name | Size | Position (x,y) | Shot | Ledger |
|---|---|---|---|---|---|---|
| `8367:266767` | `8367:267136` | Admin — Tournaments — Schedule matches — Preview (A32-E) | 1440x1482 | 166800,7800 | `admin-schedule-preview-after-1280.png` | measured |
| `8368:266892` | `8368:267438` | Admin — Tournaments — Standings — Populated (A32-E) | 1440x1390 | 168440,7800 | `admin-standings-populated-after-1280.png` | measured |
| `8369:267017` | `8369:267342` | Admin — Tournaments — Progression — Preview (A32-E) | 1440x1184 | 170080,7800 | `admin-progression-preview-after-1280.png` | measured |

### Family 8: Age proofs

| Frame id | Label id | Name | Size | Position (x,y) | Shot | Ledger |
|---|---|---|---|---|---|---|
| `8370:267142` | `8370:267513` | Admin — Tournaments — Age proofs queue — Populated (A32-E) | 1440x1184 | 166800,11400 | `admin-age-proofs-queue-populated-after-1280.png` | measured |
| `8371:267267` | `8371:267587` | Admin — Tournaments — Age proof review — Opened (A32-E) | 1440x1108 | 168440,11400 | `admin-age-proof-review-opened-after-1280.png` | measured |
| `8379:268017` | `8379:268246` | Admin — Tournaments — Age proofs queue — Empty (A32-E) | 1440x1040 | 166800,15400 | `admin-age-proofs-queue-empty-after-1280.png` | measured |

### Family 9: Matches

| Frame id | Label id | Name | Size | Position (x,y) | Shot | Ledger |
|---|---|---|---|---|---|---|
| `8375:267392` | `8375:267766` | Admin — Tournaments — Match add — Form filled (A32-E) | 1440x1040 | 166800,13200 | `admin-match-add-filled-after-1280.png` | measured |
| `8375:267767` | `8375:268146` | Admin — Tournaments — Match add — Problems (A32-E) | 1440x1120 | 168440,13200 | `admin-match-add-problems-after-1280.png` | measured |
| `8377:267642` | `8377:268003` | Admin — Tournaments — Match edit — Populated (A32-E) | 1440x1040 | 170080,13200 | `admin-match-edit-populated-after-1280.png` | measured |
| `8378:267767` | `8378:268161` | Admin — Tournaments — Match result — Enter, played (A32-E) | 1440x1435 | 171720,13200 | `admin-result-enter-played-after-1280.png` | measured |
| `8378:268162` | `8378:268603` | Admin — Tournaments — Match result — Error, goals exceed score (A32-E) | 1440x1648 | 173360,13200 | `admin-result-error-goals-home-after-1280.png` | measured |
## States left as `no frame`

Counts are the 1280 shots in the family minus the frames drawn. Per the brief, families 1 to 3 and 9 were drawn for the main states only, so their remaining shots are `no frame` by scope. For families 4 to 8 the remaining states in the brief's table were not drawn because this pass stopped (time and context), not because a rule said so. No family was left wholly untouched.

| Family | Shots | Drawn | `no frame` | Not drawn from the brief's table |
|---|---|---|---|---|
| 1 Users | 18 | 5 | 13 | none |
| 2 Categories | 10 | 5 | 5 | none (inactive tab, load-more, toggle busy/error, add saving/error/done left) |
| 3 Competitions | 23 | 5 | 18 | none (dialogs, not-found, loading, close error, other create states left) |
| 4 Create tournament | 16 | 1 | 15 | validation errors, save error; the editor and settings shots |
| 5 Tournament detail | 43 | 6 | 37 | the brief allows up to 8; 6 drawn because the general cap is 6 frames per family. The brief's first four (main, areas, stages, show player names) are drawn. Not drawn: moderator view, the start and cancel dialogs, area errors, stage errors, load states |
| 6 Entries / entry players | 24 | 4 | 20 | entry players empty |
| 7 Schedule, standings, progression, stage settings | 47 | 3 | 44 | stage settings (shot `admin-stage-settings-editable` is 3351 px high), and one empty or error state for each of the four pages |
| 8 Age proofs | 36 | 3 | 33 | one review dialog (reject panel, set-aside dialog) |
| 9 Matches | 29 | 5 | 24 | none |
| Total | 246 | 37 | 209 | |

## Differences not closed (with numbers)

Systemic, present on every drawn frame:
- Page title glyph renders about 2 px low in the A32-C shell template.
- Shell profile reads "Kuponiyi Abraham" (shots: "Dayo Founder"). Sidebar Settings sits at the frame bottom, not at the shot's viewport height.
- Fluid width. Shots are 1280 wide (content 938 px); frames are 1440 (content 1098 px). Columns that are `fr` or `minmax` absorb the extra 160 px, and `auto-fit` grids change their column count: the six-field match form grid is 3 columns at 1280 and 4 at 1440, the "Check the document" card heading wraps to two lines at 1280 and one at 1440.
- Disabled controls are drawn navy on grey, as the rule says; the shots use opacity.
- Browser-default controls: blue checkboxes and radios are not drawn (an unchecked checkbox is drawn with a grey stroke), textarea resize handles are not drawn, native select and date chrome is drawn with the file's existing chevron and calendar icons, the fieldset border on the match form is drawn in the file's inactive grey (2 px).

Per frame:
- Categories add frames (`8354:266308`, `8354:266716`): the shell search bar and helper text sit at y 182 and 234 and cannot be moved (shell instance children are locked); the shots have them at 198 and 250. 16 px.
- Competition create/manage: the entry brief draws on one line, the shots on two (17 px).
- Entries populated `8365:266517`: header, tabs, filters within 1 to 2 px; rows 1 to 5 and 7 within 1 px; rows with notes or long names differ in height because the column widths are fluid. The two long organiser strings are the fixtures' ("Organiser with a very long public name for the layout", "@organiser_with_a_very_long_username_for_layout") cut with an ellipsis in a fixed box; the shot's cut point was not measured.
- Schedule preview `8367:266767`: the "Not placed" title is 2 to 3 px off.
- Age proof review `8371:267267`: the right column rows match the shot to within 1 px relative to the "Username" label, but sit 26 px higher in absolute terms (24 px for the heading line that wraps at 1280, 2 px for the heading's own line box). The document is a palette-stripe placeholder: a green and navy striped 516 x 290 box with white washes; the test fixture image itself was not copied (no raster of a screen).
- Match add, edit, result frames: Save match is 3 px narrower than in the shot; band positions are all within 2 px.
- Tournament detail, all six frames (`8364:266392` and the five follow-up frames):
  - Header. In the code `.tn-head` is a wrapping flex row with the space between; the title block is 441 px and the buttons 512 px (525 px on the registration closed frame), so at the 1098 px content width of a 1440 frame they sit on one row, buttons at the top right. At 1280 (938 px) the three buttons wrap below the facts, as the shots show. The frames follow the code at 1440, so the header is 120 px high, not 172, and everything below it is 52 px higher than in the open and closed shots (the draft shot has them on one row at 1280 already, so its header matches). The editor view frame was changed the same way (1559 to 1507; its shot is 1559).
  - Facts. The label column is 234 px wide so the values line up (the code uses a two-column grid); the first build had them follow each label. Title row gap is 10 px (the code), was 12.
  - Settings grids. The code's `auto-fit` grid is 4 columns at 1440 and 3 at 1280: the group stage card has 3 rows (shot: 4), the knockout card 2 (shot: 3). With the header, the open, area rename, player names and closed frames are 3139 px high (shots 3351), and the draft frame 3569 (shot 3729, 160 px from the two grids only). Card tops, titles, rows and buttons below each grid were compared with the shot's positions moved by those row heights: all within 2 px (the three fieldsets are 171, 172 and 171 px high and 12 px apart; the shot's are 168, 169 and 168 rows of ink).
  - Checked boxes and radios are drawn navy with a white tick or dot (the browser draws them blue); the number boxes inside "Limit to … players", "Closes … minutes" and "Managers can dispute for … hours" are 28 x 21 tint boxes; fieldset borders are the file's inactive grey, 2 px (the browser draws a grey groove); the disabled "Save settings" and "Add stage" buttons are navy on grey.
  - Area rename: the name input is 210 x 32 with a 1 px grey stroke and regular 13 px text (the browser's default input); Save and Cancel are 73 and 88 px wide (shot: 75 and 90); the right edge matches the shot's.
  - Registration closed: the "Registration closed" pill is 131 px wide (shot about 130).
  - Player names on: switch track is the green, thumb at x 19 (the shot's 19 px offset); the note is the Helper style (12 px).
  - Draft frame: the stage cards are the Create tournament frame's stage cards (13 px padding, 10 px gap), 136 px high for stages 1 and 2 and 170 for the new stage 3; their positions are within 1 px of the shot; the "Add stage" row has 24 px above it (12 gap plus 12 margin) as in the shot.
- Tournament detail `8364:266392`: its title was set in Montserrat in the first build; found while building family 9 that the shot's title is Inter semibold 20 (251 px wide, not 269). Fixed. Title widths were compared by pixel extent only on the match, entries-empty/error and detail frames; they were not compared on the other frames.

## Standing checks (final run)

- Hash of the first 2027 top-level ids after removing `7230:71662`: **3527024778** (before and after).
- Top-level count: **4648** before; **4712** after the first pass = 4648 + 32 frames + 32 label nodes (the last 64 children in page order at that time). After the follow-up: **4728** = 4712 + 6 frames named `Admin — Clubs — List — … — refresh` (ids `8385:268392` to `8385:270136`, at y 791600) that CH-F27 (Decision Log #958, register Section 499) added to the file while this follow-up ran, which are not touched here + 5 frames + 5 label nodes from this follow-up (children 4718 to 4727, appended last after those six). Queue `5794:8710` is 1100 x 620.
- Small-text scan: 81 nodes (the 32 new frames, their 32 labels, the 14 Try again frames, the 3 pixel frames); own and ancestor visibility checked; `getStyledTextSegments(["fontSize"])` used on the one mixed text; per-node try/catch, chunks of 400; 2,393 text nodes, 71 hidden, 0 errors, **0 under 12 px**.
- Overlap check: all 64 new nodes against every other top-level node: **0 overlaps**; the 10 follow-up nodes against every other top-level node: **0 overlaps**.
- Follow-up small-text scan: 753 text nodes on the 5 new frames (the shell's included), **0 under 12 px**. Follow-up string check: 66 unique strings of 12 or more characters on the 5 new frames (shell strings included), **66 found in the code**, none left over. One fault found and fixed while building: four variable-bound paints on the draft frame kept a stale navy colour value and drew the unselected scope segment navy; all 1,731 bound paints on the five new frames were then compared with their variables' values and the four were corrected.
- String check: 1,063 text nodes on the 32 frames (shell instance excluded), 219 unique strings of 12 or more characters. 191 are found in the code, the tests or the shot indexes (some only as parts, split at " · ", ": " and punctuation). **28 do not match whole.** Reasons: 22 are composed at run time from a template and fixture values (dates from the zone formatter, `Opened: …`, `Closed: …`, `Voting is open until …`, `Entries: 31. …`, `3 of 3 scored`, `8 matches placed, 2 could not be placed. …`, `Points: 3 for a win …`, `5 teams go through; 8 waiting places are filled.`, `← Riverside Community Cup`, `Credit each goal …` with its constants, `Ade Bakare (@ade_b)` and the three like it, `@tolu_manager`, `Submitted 10 Dec 2026, 09:30 by ade_b`); 5 are values typed into native date inputs (`01/09/2027, 10:00 AM`, `01/16/2027, 02:00 PM`, `12/20/2027, 05:00 PM`, `03/14/2027, 10:00 AM`) and the browser's date placeholder `mm/dd/yyyy, --:-- --`, which the browser draws and the code does not contain; 1 is `Typed in the tournament’s time zone.`, which is in `SchedulePage.tsx` with a conditional suffix. Two strings that first did not match, the long organiser name and username on the entries frame, were corrected to the fixtures' text. The strings were read off the shots by eye when each frame was built; they were not extracted from the shots.

## Ledger

One row per drawn frame in the tables above. Counts: `opened both` and `measured` 10 (families 1 and 2); `measured` 27 (families 3 to 9, five of them the tournament detail frames of the follow-up); `measured` 3 more for the pixel-difference frames (read back against the A32-D numbers); `rule only` 14 (the Try again frames); `no shot` 0; `no frame` 209 shots; `not reached` 0 families; `no screenshot` 0.

## Figma versions saved

After the Try again pass; after the three pixel frames; after families 1, 2, 3 and 4; after families 5 and 6; after families 7 and 8 ("A32-E families 7 and 8"); after family 9 ("A32-E family 9"); after the second pass ("A32-E second pass (3 frames)"); and a final one after the organiser strings and the detail title fix; then, for the follow-up, "A32-E family 5 follow-up: tournament detail frames".

## Not matched or not checked

- 209 shots have no frame (table above). Dialogs over a dimmed page were not drawn at all (the existing admin dialog frames were not used as a base in this pass); the Reject dialog in particular is `no frame`.
- Tournament detail: 6 frames drawn (the brief allowed up to 8; the general cap of 6 per family was kept). The other 37 shots are not drawn. Two more frames would fit if the cap is raised: the moderator view and one error or dialog state. Stage settings as its own page (shot `admin-stage-settings-editable`, family 7) is still not drawn.
- Create tournament: only the filled form. Validation, save error, paste dialog and saving states are not drawn.
- Fluid width means no frame can be pixel-identical to a 1280 shot; where a number in the shot is a column width it was not matched.
- Vertical positions were measured by ink bands (rows of pixels with content) between the shot and a render of each frame, one render per frame at 1:1; text colours, pill fills and radii were taken from the CSS and spot-checked on pixels, not compared on every element.
- Horizontal extents were compared only on some frames (see detail frame note).
- Web `Competition (web)` frames still say "Retry"; the web app says "Retry".
- Not run: any code, test, build or browser. Light checks only (a docs check at most).
