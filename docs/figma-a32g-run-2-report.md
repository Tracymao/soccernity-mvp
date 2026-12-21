# A32-G run 2: admin states drawn, error and validation step done in families 1 to 6 (Figma report)

Date: 2026-12-21. Decision Log #963, register Section 504. Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. No code changed. One builder; no other Figma pull request was open when the run started (the only open pull request, #1376, is a docs-only Decision Log catch-up). Branch note: the brief names `figma/a32g-close-out-admin-states-2`; this session's harness requires `claude/confident-knuth-iojpnp`, so the work is pushed there (same call as run 1) and the pull request goes into `main`.

## Summary line

run 2; frames drawn 40 (cap 45); rows drawn 116 of 252 (76 before this run + 40 by this run); same as 0; skipped 5; not reached 131; hash before/after 3527024778 / 3527024778; count before/after 4806 / 4886 (4806 + 40 frames + 40 label nodes); opened both 40; measured 36; rule only 4

Ledger words: `opened both` = the shot and the frame were both looked at; `measured` = also compared by ink bands against the shot; `rule only` = the position rests on a pattern from another frame and this shot was not measured band by band (4 frames: the two Settings frames of family 4 and the two Entry players load frames of family 6).

## Where the run stopped

The run order is dialogs and confirms (run 1), then error and validation, then empty and loading, then everything else. This run did the **error and validation step in families 1 to 6** and stopped at the end of family 6 on 40 frames. Family 7 (Schedule, standings, progression, stage settings) has error and validation shots too; starting it would have run past the cap of 45 and a family must be finished once started, so the next run starts at **family 7, error and validation step**. **131 rows are `not reached`** (family 7 to 9 error shots, and every empty, loading and other shot of all nine families). 5 rows are `skipped` (run 1's byte-identical copies, unchanged).

## Dev numbers seen

Fetched `main` at the start and again before this report: `main` was `94c411a` (merge of PR #1374, A32-G run 1). Highest Decision Log number on `main` **#961**, highest register section **502**. One open pull request, **#1376** (docs: Decision Log docx catch-up), had reserved **#962 / Section 503**; this run took **#963 / Section 504 / no B-number** so the numbers do not clash. While this pull request was open, #1376 merged (`main` is now `1022021`, highest #962 / Section 503); both pull requests had appended at the end of `docs/build-register.md` and `docs/project-status-log.md`, so those two files conflicted and were merged keeping both sides in number order. No other file conflicted.

## Frames drawn

All frames are named `Admin — <Family> — <State> (A32-G)`, sit on page `0:1` in free space beside their family's earlier frames (checked for overlap), are appended last in page order (indexes 4806 to 4885, alternating frame and label), and each has a `Label — ...` text node 48 px above it. Frames are clones of the nearest existing frame (a run 1 dialog frame without its scrim and dialog, an A32-E page frame, or an existing error frame), with the shell instance resized together with the frame. No new colour, hue or hex; every text is an existing style, 12 px and up. Messages that the API supplies in the shot (and have no string in the code) are taken from the shot, with its apostrophes; messages in the code use the code's.

### Family 1 Users: 3 frames

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8424:274687` | `8424:274937` | Admin — Users — Delete error — Row error (A32-G) | 1440x1184 | 135460,-11700 | `admin-users-delete-error-after-1280.png` | opened both; measured |
| `8424:274938` | `8424:275113` | Admin — Users — Unblock error — Row error (A32-G) | 1440x1184 | 137100,-11700 | `admin-users-unblock-error-after-1280.png` | opened both; measured |
| `8424:275114` | `8424:275263` | Admin — Users — List — Forbidden (A32-G) | 1440x1184 | 138740,-11700 | `admin-users-forbidden-after-1280.png` | opened both; measured |

### Family 2 Categories: 3 frames

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8425:275056` | `8425:275254` | Admin — Categories — List — Toggle error (A32-G) | 1440x1184 | 123980,-10300 | `admin-categories-toggle-error-after-1280.png` | opened both; measured |
| `8425:275255` | `8425:275392` | Admin — Categories — Add — Empty form (A32-G) | 1440x1184 | 125620,-10300 | `admin-category-add-empty-after-1280.png` | opened both; measured |
| `8425:275393` | `8425:275533` | Admin — Categories — Add — Server error (A32-G) | 1440x1184 | 127260,-10300 | `admin-category-add-error-after-1280.png` | opened both; measured |

### Family 3 Competitions: 6 frames

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8428:275431` | `8428:275640` | Admin — Competitions — Create form — Closes before opens (A32-G) | 1440x1553 | -12450,524500 | `admin-competition-create-closes-before-opens-after-1280.png` | opened both; measured |
| `8428:275641` | `8428:275841` | Admin — Competitions — Create form — Server error (A32-G) | 1440x1506 | -10810,524500 | `admin-competition-create-error-after-1280.png` | opened both; measured |
| `8428:275842` | `8428:276041` | Admin — Competitions — Create form — No access (A32-G) | 1440x1184 | -9170,524500 | `admin-competition-create-no-access-after-1280.png` | opened both; measured |
| `8428:276042` | `8428:276241` | Admin — Competitions — Manage — Not found (A32-G) | 1440x1184 | -7530,524500 | `admin-competition-manage-not-found-after-1280.png` | opened both; measured |
| `8428:276242` | `8428:276514` | Admin — Competitions — Manage — Close entries error (A32-G) | 1440x1224 | -4250,524500 | `admin-competition-manage-close-error-after-1280.png` | opened both; measured |
| `8429:276076` | `8429:276391` | Admin — Competitions — Manage — Open error (A32-G) | 1440x1718 | -5890,524500 | `admin-competition-manage-open-error-after-1280.png` | opened both; measured |

### Family 4 Create tournament and settings: 7 frames

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8431:276189` | `8431:276510` | Admin — Tournaments — Create — Server error (A32-G) | 1440x1954 | 173360,0 | `admin-tournament-create-error-after-1280.png` | opened both; measured |
| `8431:276511` | `8431:276730` | Admin — Tournaments — Create — Field errors (A32-G) | 1440x1637 | 175000,0 | `admin-tournament-create-errors-after-1280.png` | opened both; measured |
| `8431:276731` | `8431:276983` | Admin — Tournaments — Create — Start date in the past (A32-G) | 1440x1613 | 176640,0 | `admin-tournament-create-start-date-past-after-1280.png` | opened both; measured |
| `8431:276984` | `8431:277304` | Admin — Tournaments — Create — Start date refused (A32-G) | 1440x1922 | 178280,0 | `admin-tournament-create-start-date-refused-after-1280.png` | opened both; measured |
| `8431:277305` | `8431:277625` | Admin — Tournaments — Create — No access (A32-G) | 1440x1184 | 179920,0 | `admin-tournament-create-no-access-after-1280.png` | opened both; measured |
| `8432:276814` | `8432:277275` | Admin — Tournaments — Settings — Largest team sheet field error (A32-G) | 1440x3139 | 167000,-3848 | `admin-tournament-settings-field-error-after-1280.png` | opened both; rule only |
| `8432:277276` | `8432:277738` | Admin — Tournaments — Settings — Refused by the API (A32-G) | 1440x3195 | 168640,-3848 | `admin-tournament-settings-refused-after-1280.png` | opened both; rule only |

### Family 5 Tournament detail: 16 frames

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8435:277064` | `8435:277602` | Admin — Tournaments — Detail — Add stage, name empty (A32-G) | 1440x3593 | 199360,2600 | `admin-tournament-detail-stage-add-name-empty-after-1280.png` | opened both; measured |
| `8435:277603` | `8435:278141` | Admin — Tournaments — Detail — Add stage, refused (A32-G) | 1440x3595 | 201000,2600 | `admin-tournament-detail-stage-add-refused-after-1280.png` | opened both; measured |
| `8435:278142` | `8435:278686` | Admin — Tournaments — Detail — Stage name empty (A32-G) | 1440x3461 | 202640,2600 | `admin-tournament-detail-stage-name-empty-after-1280.png` | opened both; measured |
| `8435:278687` | `8435:279231` | Admin — Tournaments — Detail — Stage save refused (A32-G) | 1440x3463 | 204280,2600 | `admin-tournament-detail-stage-save-refused-after-1280.png` | opened both; measured |
| `8435:279232` | `8435:279770` | Admin — Tournaments — Detail — Stage delete refused (A32-G) | 1440x3413 | 205920,2600 | `admin-tournament-detail-stage-delete-refused-after-1280.png` | opened both; measured |
| `8435:279771` | `8435:280310` | Admin — Tournaments — Detail — Open refused (A32-G) | 1440x3451 | 207560,2600 | `admin-tournament-detail-open-refused-after-1280.png` | opened both; measured |
| `8435:280311` | `8435:280850` | Admin — Tournaments — Detail — Start date refused (A32-G) | 1440x3451 | 209200,2600 | `admin-tournament-detail-start-date-refused-after-1280.png` | opened both; measured |
| `8438:277939` | `8438:278397` | Admin — Tournaments — Detail — Area add, duplicate name (A32-G) | 1440x3167 | 210840,2600 | `admin-tournament-detail-area-add-duplicate-after-1280.png` | opened both; measured |
| `8438:278398` | `8438:278856` | Admin — Tournaments — Detail — Area delete refused (A32-G) | 1440x3171 | 212480,2600 | `admin-tournament-detail-area-delete-refused-after-1280.png` | opened both; measured |
| `8438:278857` | `8438:279309` | Admin — Tournaments — Detail — Area rename, duplicate name (A32-G) | 1440x3171 | 214120,2600 | `admin-tournament-detail-area-rename-duplicate-after-1280.png` | opened both; measured |
| `8438:279310` | `8438:279762` | Admin — Tournaments — Detail — Area rename, name empty (A32-G) | 1440x3171 | 215760,2600 | `admin-tournament-detail-area-rename-empty-after-1280.png` | opened both; measured |
| `8439:278439` | `8439:278898` | Admin — Tournaments — Detail — Cancel refused (A32-G) | 1440x3203 | 217400,2600 | `admin-tournament-detail-cancel-error-after-1280.png` | opened both; measured |
| `8439:278899` | `8439:279358` | Admin — Tournaments — Detail — Start refused (A32-G) | 1440x3203 | 219040,2600 | `admin-tournament-detail-start-error-after-1280.png` | opened both; measured |
| `8439:279359` | `8439:279818` | Admin — Tournaments — Detail — Player names refused (A32-G) | 1440x3195 | 220680,2600 | `admin-tournament-detail-player-names-error-after-1280.png` | opened both; measured |
| `8439:279819` | `8439:280333` | Admin — Tournaments — Detail — Load error (A32-G) | 1440x1184 | 222320,2600 | `admin-tournament-detail-load-error-after-1280.png` | opened both; measured |
| `8439:280334` | `8439:280846` | Admin — Tournaments — Detail — Not found (A32-G) | 1440x1184 | 223960,2600 | `admin-tournament-detail-not-found-after-1280.png` | opened both; measured |

### Family 6 Entries and entry players: 5 frames

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8441:279301` | `8441:279543` | Admin — Tournaments — Entry players — No access, coordinator (A32-G) | 1440x1184 | 225600,2600 | `admin-entry-players-coordinator-no-access-after-1280.png` | opened both; measured |
| `8441:279544` | `8441:279788` | Admin — Tournaments — Entry players — Load error (A32-G) | 1440x1040 | 227240,2600 | `admin-entry-players-error-after-1280.png` | opened both; rule only |
| `8441:279789` | `8441:280033` | Admin — Tournaments — Entry players — Not found (A32-G) | 1440x1040 | 228880,2600 | `admin-entry-players-not-found-after-1280.png` | opened both; rule only |
| `8441:280034` | `8441:280363` | Admin — Tournaments — Entries — Approve refused (A32-G) | 1440x1501 | 230520,2600 | `admin-tournament-entries-approve-refused-after-1280.png` | opened both; measured |
| `8441:280364` | `8441:280693` | Admin — Tournaments — Entries — Load more error (A32-G) | 1440x1521 | 232160,2600 | `admin-tournament-entries-load-more-error-after-1280.png` | opened both; measured |

## `same as` and `skipped`

No row is `same as` this run. No new row is `skipped`. Run 1's five skipped rows are unchanged. One of them, `admin-tournament-entries-reject-error`, is a byte-identical copy of `admin-tournament-entries-approve-refused`, whose twin is now drawn (`8441:280034`), so that skip now holds as run 1 worded it. The other three twin skips (`age-proof-review-editor-no-access`, `age-proof-review-forbidden`, `age-proof-set-aside-not-vetted`) wait for their twins in family 8, still `not reached`.

## Older frames found stale (new column `stale old frame ids`)

Older frames exist for five competition states and were compared with the shot before drawing; none matched within 2 px, so all five states were drawn new and the old ids are in the ledger's sixth column and in the note:

- `7565:115669` (Moderator cannot create) for `admin-competition-create-no-access`
- `8199:2603` (Manage / Not found) for `admin-competition-manage-not-found`
- `7565:115489` (Create form / Save error; 1486 high against 1506) for `admin-competition-create-error`
- `7564:112958` (Manage / Draft; 2201 high against 1718) for `admin-competition-manage-open-error`
- `7564:113245` (Manage / Open; 1424 high against 1224) for `admin-competition-manage-close-error`

Not compared: for families 4 and 5 the old `Admin Tournaments / ...` frames (about 222, in sections `7775:161943`, `7820:169720`, `7843:177126`, and the eight `Stage settings` frames) were not checked one by one against these shots; the tournament shots are tall pages from this run's base frames and run 1 already found the old ones differ in height and layout. No old tournament frame is claimed or edited.

## Differences not closed (new kinds only)

Known, not repeated: the shell profile name, the title glyph 2 px low, the Settings link, native control chrome, 1280 shots against 1440 frames (header buttons beside the title, 4-column settings grids), the shell template 1184 high against shorter shots (the Tournament detail load error and not found, the Users forbidden frame, the coordinator no access frame; the Entry players load frames stay at 1040 like the A32-E entries load error).

New this run:

- **Hover shade in shots.** The Users unblock-error shot has its Unblock button in the hover shade and the Categories toggle-error shot has Deactivate in the hover shade (the pointer was still on the button after the click). Both frames draw the normal shade.
- **Add Category submit.** The empty-form shot shows the submit lavender with white text; the frame draws the file's disabled style (navy on grey, no opacity). Width 88 against about 90.
- **Forbidden words.** The Users forbidden shot (an older shot) reads "Retry"; the code has no "Retry" in `apps/admin`, and the standing rule says "Try again", so the frame says "Try again".
- **Area rename input width.** The editing input is 210 wide in the A32-E rename frame against about 231 in the shot, so the two rename-error frames inherit that 21 px.
- **Add area error has no bar.** In the shot the "An area called North already exists." line has no red bar (the row errors do). The frame follows the shot.
- **Frame heights of the two Settings frames** (3139 and 3195) are shorter than the shots because the base A32-E frame is a 1440 rendition of a 1280 shot with 4-column grids (3139 against 3351); they were not measured band by band (rule only).
- **Dialog-less error frames.** For cancel, start and player names the dialog closes on an error and the API words show as a page callout (the shots say so), so these three frames have no dialog or scrim; they are page frames with the banner or card callout.
- **Coordinator no access.** The shot shows no search field; the frame is built on the coordinator shell with the Console no access card (card 92 high against 91). The shell shows the template's profile name.
- **Clash found and fixed during the checks:** the Close entries error frame was first placed on the same x as Not found; it was moved to x -4250 (still beside its family) before the overlap check.

## Standing checks

| check | before | after |
|---|---|---|
| Hash (first 2027 ids after removing `7230:71662`, djb2-xor) | 3527024778 | **3527024778** |
| Top-level count | 4806 | **4886** (4806 + 40 frames + 40 labels) |
| Queue `5794:8710` | 1100 x 620 | **1100 x 620** |

The four checks:

1. **Small text.** All 40 frames scanned (own and ancestor visibility, `getStyledTextSegments(["fontSize"])`, per-frame try/catch, chunks of 10, 11 to 169 visible texts each, 3,597 texts in all): the smallest size is **12** everywhere; 0 errors; nothing under 12 px.
2. **String check.** Strings of 12 or more characters in the 40 frames were collected per chunk of 10 frames and those that occur in at most 3 frames of a chunk were listed and read through by eye (the rest is shell and base-frame text shared by more frames, checked in earlier runs); the 45 strings this run wrote or changed were checked against `apps/admin/src` and `docs/screens/web-states-sweep-3/INDEX.md`: **28 are in the code whole** (27 with the same apostrophes; the coordinator note was fixed during the checks to the code's curly "that’s"), **4 are only in the shot index** ("A competition with this name already exists.", "A tournament with this name already exists.", "Give this area a name.", and "8 entries so far", which the code builds as "8 entries" plus " so far"), and **13 are API or run-time wording that exists only in the shots**, taken from them with the shot's apostrophes: "Couldn’t update the competition. Please try again.", "Enter a whole number from 1 to 99.", "The dispute window can’t be shorter than the longest match.", "A tournament can’t have two knockout stages in a row.", "A stage with that name already exists.", "This stage has fixtures, so it can’t be deleted.", "An area called North already exists.", "North has entries, so it can’t be deleted.", "Another area is already called Central.", "This tournament has already finished.", "This tournament can’t start until it has at least two approved teams.", "This entry has already been decided.", "Couldn’t load more entries.".
3. **Overlap.** Every new frame and label against every other visible top-level node: 0 overlaps (2 found on the first pass between the Close entries error frame and the Not found frame, fixed before the final pass).
4. **"Retry".** No visible text in the 40 frames contains "Retry" (the shot of the Users forbidden state does; the frame says "Try again").

Figma versions saved: "A32-G run 2 family 1 (errors)", "... family 2", "... family 3", "... family 4", "A32-G run 2 family 5 (errors)", "A32-G run 2 family 6 (errors)".

## Ledger

`docs/figma-a32g-ledger.tsv`: 252 rows, now six columns (`stale old frame ids` added; earlier rows have it empty). **116 drawn** (76 + 40), **5 skipped**, **131 not reached**, 0 `same as`. Earlier-run rows were not rewritten.

## Not matched or not checked

- No browser run, no test, no build; Figma only. Nothing deployed.
- The two Settings frames and the two Entry players load frames were not measured band by band (rule only, above).
- Shots were compared at 1280 against frames at 1440, so widths and wrapping were not compared; heights and vertical offsets were, within 2 px, except where listed.
- The Competitions create and manage frames were rebuilt to the shot's details rows and field order (the run 1 dialog base frames differed from the shots by 16 to 20 px at the header); the run 1 dialog frames themselves were not changed.
- The A32-E open registration frame `8385:270731` is 3139 high against its 3351 shot (width reflow); its A32-E row is not rewritten.
- Older tournament frames were not compared one by one (see above).
- The Decision Log table in the Build Plan docx is not edited here; the register section is the record (as from #860 on, and in #961).
