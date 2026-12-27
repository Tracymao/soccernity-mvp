# A32-G run 4: admin states drawn, empty and loading step done in all nine families (Figma report)

Date: 2026-12-21. Decision Log #966, register Section 507. Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. No code changed. One builder; no open pull request when the run started. Branch note: the brief names `figma/a32g-close-out-admin-states-4`; this session's harness requires `claude/happy-albattani-qd4vlf`, the same call as runs 1 to 3. Pull request into `main`, not merged by the agent.

## Summary line

run 4; frames drawn 37 (cap 45); rows drawn 188 of 252 (151 before this run + 37 by this run); same as 1; skipped 5; not reached 58; hash before/after 3527024778 / 3527024778; count before/after 4956 / 5030 (4956 + 37 frames + 37 label nodes); opened both 37; measured 34; rule only 3

Ledger words: `opened both` = the shot and the frame were both looked at; `measured` = also compared by ink bands against the shot (for some frames only the part above a reflowed grid, as the ledger note says); `rule only` = the frame was built by the same steps as a measured neighbour and this shot was not measured band by band (3 frames: Stage settings saving; Age proof review loading the document; Age proof review rejecting; the last two were compared side by side at 2/3 scale)

## Where the run stopped

The run order is dialogs and confirms (run 1), error and validation (runs 2 and 3), empty and loading, then everything else. This run did the **whole empty and loading step in all nine families** (37 frames) and stopped there, inside the cap of 45. No family is left half done. Busy, saving, updating and submitting states are counted as loading-class, and so are the "empty" rows, because their names contain "empty" (Categories inactive tab empty, Competition create empty, Entry players empty, Standings no table yet, Match add empty, Match result enter empty, Schedule form empty). The remaining **58 rows** are the "everything else" step (filled, done, populated and selected variants): family 1 has 1, family 2 has 3, family 3 has 3, family 4 has 3, family 5 has 10, family 6 has 6, family 7 has 17, family 8 has 7, family 9 has 8. Run 5 starts at family 1 of that step.

## Dev numbers seen

Fetched `main` at the start and again before the pull request: `40317dc` (merge of PR #1379, A32-G run 3). Highest Decision Log number **#965**, highest register section **506**. This run takes **#966 / Section 507**. `main` had not moved when this was written.

## Job 0

Done in run 1 (12 Competition web frames changed to "Try again"). Nothing to do this run.

## Frames drawn

All frames are named `Admin — <Page> — <State> (A32-G)`, sit on page `0:1` in free slots of the rows used by earlier runs (Users y -11700, Categories y -10300, Competitions y 524500, Create tournament y 0, Settings y -3848, Tournament detail and Entries y 2600, Schedule, standings, progression and stage settings y 7800, Age proofs y 11400, Matches y 13200), are appended last in page order (frame, then its label), desktop 1440 only, and each has a `Label — <frame name>` text node 48 px above it. Each new frame is a clone of the nearest existing frame (the base is named in the ledger note or below). Busy buttons use the file's disabled style: fills copied from node `8425:275265` (navy at 0.15), navy text, no stroke, no opacity.

### Family 1 Users: 2 frames

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8477:283969` | `8477:284216` | Admin — Users — List — Loading more (A32-G) | 1440x1184 | 140380,-11700 | `admin-users-load-more-busy-after-1280.png` | opened both; measured |
| `8477:284217` | `8477:284387` | Admin — Users — Suspended tab — Unblock updating (A32-G) | 1440x1184 | 142020,-11700 | `admin-users-unblock-busy-after-1280.png` | opened both; measured |

### Family 2 Categories: 5 frames

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8478:284219` | `8478:284361` | Admin — Categories — List — Inactive tab, empty (A32-G) | 1440x1184 | 128900,-10300 | `admin-categories-inactive-tab-empty-after-1280.png` | opened both; measured |
| `8478:284362` | `8478:284506` | Admin — Categories — List — Loading (A32-G) | 1440x1184 | 130540,-10300 | `admin-categories-loading-after-1280.png` | opened both; measured |
| `8478:284507` | `8478:284702` | Admin — Categories — List — Loading more (A32-G) | 1440x1184 | 132180,-10300 | `admin-categories-load-more-busy-after-1280.png` | opened both; measured |
| `8478:284703` | `8478:284896` | Admin — Categories — List — Deactivate updating (A32-G) | 1440x1184 | 133820,-10300 | `admin-categories-toggle-busy-after-1280.png` | opened both; measured |
| `8478:284897` | `8478:285034` | Admin — Categories — Add — Submitting (A32-G) | 1440x1184 | 135460,-10300 | `admin-category-add-saving-after-1280.png` | opened both; measured |

### Family 3 Competitions: 3 frames

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8479:285107` | `8479:285242` | Admin — Competitions — Manage — Loading (A32-G) | 1440x1184 | -2610,524500 | `admin-competition-manage-loading-after-1280.png` | opened both; measured |
| `8479:285243` | `8479:285440` | Admin — Competitions — Create form — Saving (A32-G) | 1440x1450 | -970,524500 | `admin-competition-create-saving-after-1280.png` | opened both; measured |
| `8479:285441` | `8479:285638` | Admin — Competitions — Create form — Empty (A32-G) | 1440x1450 | 670,524500 | `admin-competition-create-empty-after-1280.png` | opened both; measured |

### Family 4 Create tournament and settings: 2 frames

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8481:285219` | `8481:285537` | Admin — Tournaments — Create — Saving (A32-G) | 1440x1898 | 181560,0 | `admin-tournament-create-saving-after-1280.png` | opened both; measured |
| `8481:285538` | `8481:285997` | Admin — Tournaments — Settings — Saving (A32-G) | 1440x3139 | 170280,-3848 | `admin-tournament-settings-saving-after-1280.png` | opened both; measured |

### Family 5 Tournament detail: 2 frames

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8482:286143` | `8482:286280` | Admin — Tournaments — Detail — Loading (A32-G) | 1440x1184 | 233800,2600 | `admin-tournament-detail-loading-after-1280.png` | opened both; measured |
| `8482:286281` | `8482:286817` | Admin — Tournaments — Detail — Opening (A32-G) | 1440x3387 | 235440,2600 | `admin-tournament-detail-open-busy-after-1280.png` | opened both; measured |

### Family 6 Entries and entry players: 5 frames

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8485:285719` | `8485:285961` | Admin — Tournaments — Entry players — Empty (A32-G) | 1440x1040 | 237080,2600 | `admin-entry-players-empty-after-1280.png` | opened both; measured |
| `8485:285962` | `8485:286102` | Admin — Tournaments — Entry players — Loading (A32-G) | 1440x1040 | 238720,2600 | `admin-entry-players-loading-after-1280.png` | opened both; measured |
| `8485:286103` | `8485:286264` | Admin — Tournaments — Entries — Empty, filtered (A32-G) | 1440x1040 | 240360,2600 | `admin-tournament-entries-empty-filtered-after-1280.png` | opened both; measured |
| `8485:286265` | `8485:286591` | Admin — Tournaments — Entries — Loading more (A32-G) | 1440x1446 | 242000,2600 | `admin-tournament-entries-load-more-busy-after-1280.png` | opened both; measured |
| `8485:286592` | `8485:286754` | Admin — Tournaments — Entries — Loading (A32-G) | 1440x1040 | 243640,2600 | `admin-tournament-entries-loading-after-1280.png` | opened both; measured |

### Family 7 Schedule, standings, progression, stage settings: 7 frames

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8488:286344` | `8488:286513` | Admin — Tournaments — Progression — No stages (A32-G) | 1440x1184 | 202880,7800 | `admin-progression-no-stages-after-1280.png` | opened both; measured |
| `8488:286514` | `8488:286703` | Admin — Tournaments — Schedule matches — Form, empty (A32-G) | 1440x1184 | 204520,7800 | `admin-schedule-form-empty-after-1280.png` | opened both; measured |
| `8488:286704` | `8488:287160` | Admin — Tournaments — Stage settings — Saving (A32-G) | 1440x3139 | 206160,7800 | `admin-stage-settings-saving-after-1280.png` | opened both; rule only |
| `8488:287161` | `8488:287326` | Admin — Tournaments — Standings — Choose an area (A32-G) | 1440x1184 | 207800,7800 | `admin-standings-choose-area-after-1280.png` | opened both; measured |
| `8488:287327` | `8488:287494` | Admin — Tournaments — Standings — No table yet (A32-G) | 1440x1184 | 209440,7800 | `admin-standings-empty-after-1280.png` | opened both; measured |
| `8488:287495` | `8488:287661` | Admin — Tournaments — Standings — Loading (A32-G) | 1440x1184 | 211080,7800 | `admin-standings-loading-after-1280.png` | opened both; measured |
| `8488:287662` | `8488:287829` | Admin — Tournaments — Standings — No tables (A32-G) | 1440x1184 | 212720,7800 | `admin-standings-no-tables-after-1280.png` | opened both; measured |

### Family 8 Age proofs: 6 frames

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8492:287418` | `8492:287617` | Admin — Tournaments — Age proof review — Approving (A32-G) | 1440x1108 | 196320,11400 | `admin-age-proof-review-approve-busy-after-1280.png` | opened both; measured |
| `8492:287618` | `8492:287796` | Admin — Tournaments — Age proof review — Loading the document (A32-G) | 1440x1108 | 197960,11400 | `admin-age-proof-review-document-loading-after-1280.png` | opened both; rule only |
| `8492:287797` | `8492:287976` | Admin — Tournaments — Age proof review — Loading (A32-G) | 1440x1040 | 199600,11400 | `admin-age-proof-review-loading-after-1280.png` | opened both; measured |
| `8492:287977` | `8492:288193` | Admin — Tournaments — Age proof review — Rejecting (A32-G) | 1440x1346 | 201240,11400 | `admin-age-proof-review-reject-busy-after-1280.png` | opened both; rule only |
| `8492:288194` | `8492:288427` | Admin — Tournaments — Age proofs queue — Loading more (A32-G) | 1440x1184 | 202880,11400 | `admin-age-proofs-queue-load-more-busy-after-1280.png` | opened both; measured |
| `8492:288428` | `8492:288577` | Admin — Tournaments — Age proofs queue — Loading (A32-G) | 1440x1040 | 204520,11400 | `admin-age-proofs-queue-loading-after-1280.png` | opened both; measured |

### Family 9 Matches: 5 frames

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8494:287969` | `8494:288185` | Admin — Tournaments — Match add — Empty (A32-G) | 1440x1040 | 193040,13200 | `admin-match-add-empty-after-1280.png` | opened both; measured |
| `8494:288186` | `8494:288402` | Admin — Tournaments — Match add — Saving (A32-G) | 1440x1040 | 194680,13200 | `admin-match-add-saving-after-1280.png` | opened both; measured |
| `8494:288403` | `8494:288608` | Admin — Tournaments — Match edit — Loading (A32-G) | 1440x1040 | 196320,13200 | `admin-match-edit-loading-after-1280.png` | opened both; measured |
| `8494:288609` | `8494:288812` | Admin — Tournaments — Match edit — Saving (A32-G) | 1440x1040 | 197960,13200 | `admin-match-edit-saving-after-1280.png` | opened both; measured |
| `8494:288813` | `8494:289053` | Admin — Tournaments — Match result — Enter, empty (A32-G) | 1440x1435 | 199600,13200 | `admin-result-enter-empty-after-1280.png` | opened both; measured |

## `same as` and `skipped`

- **`same as`:** no new row. Run 3's one row (`admin-age-proofs-queue-editor-no-access`) is unchanged.
- **`skipped`:** no new row. Run 1's five skipped rows are unchanged. Total skip rows 5 (limit 10).
- Spinner-only busy buttons were not mapped to `same as`: every busy state here changes text ("Updating…", "Saving…", "Submitting…", "Approving…", "Rejecting…", "Loading…") or the surrounding page, so each got its own frame.

## Older frames found stale (ledger column `stale old frame ids`)

- Stage settings saving: `8196:2810` (older frame, 1473 high against a 3351 shot).
- A name search of the older admin frames for empty, loading, saving, busy, updating, submitting and "no stages" found no other older twin of the 37 states (the other older "Empty" and "Loading" frames belong to other pages). The older Users, Categories, Competition, Tournament, Entries, Schedule, Standings and Matches frames were not compared one by one. No old frame is claimed or edited.

## Differences not closed (new kinds only)

Known, not repeated: the title glyph 1 to 2 px low, the shell profile name (some bases show "Kuponiyi Abraham"), the Settings link, native control chrome, 1280 shots against 1440 frames (widths, wrapping, 4-column settings grids), the shell template 1184 high against shorter shots, the A32-E Add-form base block 16 px above the shot.

New this run:

- **Disabled buttons.** Every busy button is drawn in the file's disabled style (navy on grey). The shots show faded fills and outlines (about 50 % opacity). On Age proof review approving, Reject and Suspected illegal imagery are disabled as the shot shows; on loading the document only Approve is.
- **Busy rows.** Users unblock updating: the actions cell wraps to two lines at 1440 and the row hugs to 88 high. Categories load more: the small Loading… button is 85 wide against 88 in the shot.
- **Header underline.** The A32-E Suspended and Categories populated bases have no 1 px hairline under the table header; the shots do. It was added (copied from a row's bottom stroke) in three new frames only (Users unblock updating, Categories loading more, Categories deactivate updating). The bases are unchanged.
- **Date placeholders.** Competition create empty draws "mm/dd/yyyy, --:-- --" in navy; the shot draws the native placeholder grey.
- **Reflowed grids.** Tournament settings saving, Tournament detail opening and Stage settings saving are 4-column frames against 3-column shots. Rows below the grid sit at a constant offset (about 213, 157 to 161 and 133 to 213 px, ±3). Only the parts above the grid were measured band by band.
- **Entries loading more.** Below the Lakeside row the base differs from the shot: the 1440 note wraps in fewer lines and the organiser text is not cut, so "Loading entries…" sits 17 px above the shot. The A32-E Populated base has an empty Actions cell that makes the Stonebridge row 125 high (shot 69); it was shrunk in this frame only.
- **Document placeholder.** The Age proof review frames keep the run 3 striped placeholder; the shot draws a plaid.
- **Reject panel.** Built from clones of the Schedule select and textarea fields, the card title, a note text and two buttons, in a new `Reject panel` frame (the file has no frame of it). Select and note fields use the normal pale fill, the shot draws them paler. Spacing was adjusted after a side-by-side look; the frame is 1346 high against 1368 (the shot wraps the card title).
- **Loading text.** All loading texts use the clone of the Users "Loading…" card (14 px, secondary colour), as the shots show; the Standings loading, Entries and Players frames sit within 1 px of the shot.
- **Tab row.** The Standings-based frames (Progression no stages, the four Standings frames) have the tab row 2 px low against the shots; the base is the run 3 Standings load error frame, and the Match frames, which have another base, are within 1 px.
- **Standings area note.** It reads "Choose a area to see its table." as the code builds it from the area label; the shot has the same words.

## Standing checks

| check | before | after |
|---|---|---|
| Hash (first 2027 ids after removing `7230:71662`, djb2-xor) | 3527024778 | **3527024778** |
| Top-level count | 4956 | **5030** (4956 + 37 frames + 37 labels) |
| Queue `5794:8710` | 1100 x 620 | **1100 x 620** |

1. **Small text.** All 37 frames scanned (every text node, `fontSize`, in chunks of 12 or 13 frames) and the 37 label nodes: 1,922 texts in the frames, smallest size **12**, 0 under 12, no mixed sizes.
2. **String check.** 35 strings this run wrote or changed were checked against the non-test source in `apps/admin/src`: **all 35 are in admin code**. Five more are built from a template or a native control and are not whole in code: the counters "0 / 80" and "0 / 2000", the date control text "mm/dd/yyyy, --:-- --", the Standings note "Choose a area to see its table." (built from the area label) and the counts line "0 submitted · 0 approved". "Choose a area" is the code's own wording (`Choose a {areaLabel}`), not a typo of the frame.
3. **Overlap.** Every new frame and label (74 nodes) against every other visible top-level node, in three chunks: 0 clashes, first time.
4. **"Retry".** No visible text in the 37 frames contains "Retry". Load errors elsewhere keep "Try again".
5. **Order.** The 74 new nodes are the last 74 top-level nodes, in frame-then-label order, each label named `Label — <frame name>` and 48 px above its frame.

Figma versions saved: "A32-G run 4 families 1 and 2 (empty and loading)", "A32-G run 4 family 3 (empty and loading)", "A32-G run 4 family 4 (empty and loading)", "A32-G run 4 family 5 (empty and loading)", "A32-G run 4 family 6 (empty and loading)", "A32-G run 4 family 7 (empty and loading)", "A32-G run 4 family 8 (empty and loading)", "A32-G run 4 family 9 (empty and loading)".

## Ledger

`docs/figma-a32g-ledger.tsv`: 252 rows, six columns. **188 drawn** (151 + 37), **1 same as**, **5 skipped**, **58 not reached** (95 − 37). Earlier-run rows were not rewritten.

## Not matched or not checked

- No browser run, no test, no build; Figma only. Nothing deployed.
- Three frames were not measured band by band (rule only, above). Age proof review approving was measured on the left column only; its right column was compared side by side. Tournament settings saving, Tournament detail opening and Stage settings saving were measured only above and around the reflowed grid.
- The numbers for families 1 to 5 come from notes written while each frame was built; only the standing checks (hash, count, queue, overlap, small text, "Retry", strings) were run again over all 37 frames at the end.
- Shots were compared at 1280 against frames at 1440, so widths and wrapping were not compared; heights and vertical offsets were, within 2 px, except where listed.
- Disabled selects and text areas in the busy Age proof reject panel use the normal fill (see above).
- The older Users, Categories, Competition, Tournament, Entries, Schedule, Standings, Age proofs and Matches frames were not compared one by one (above).
- The Decision Log table in the Build Plan docx is not edited here; the register section is the record (as from #860 on).
