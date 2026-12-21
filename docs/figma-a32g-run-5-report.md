# A32-G run 5: admin states drawn, everything else step started, families 1 to 7 done (Figma report)

Date: 2026-12-21. Decision Log #967, register Section 508. Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. No code changed. One builder; no open pull request when the run started. Branch note: the brief names `figma/a32g-close-out-admin-states-5`; this session's harness requires `claude/happy-albattani-qd4vlf`, the same call as runs 1 to 4. Pull request into `main`, not merged by the agent.

## Summary line

run 5; frames drawn 42 (cap 45); rows drawn 230 of 252 (188 before this run + 42 by this run); same as 1; skipped 6; not reached 15; hash before/after 3527024778 / 3527024778; count before/after 5030 / 5114 (5030 + 42 frames + 42 label nodes); opened both 42; measured 41; rule only 1

Ledger words: `opened both` = the shot and the frame were both looked at; `measured` = also compared by ink bands against the shot (for the long Stage settings frames only the parts that line up, as the ledger note says); `rule only` = built by the same steps as a measured neighbour and compared side by side, not band by band (1 frame: Stage settings, Area knockout).

## Where the run stopped

The run order is dialogs and confirms (run 1), error and validation (runs 2 and 3), empty and loading (run 4), then everything else. This run started the **everything else** step at family 1 and did **families 1 to 7 in full** (16 of the 17 family 7 rows drawn, one skipped). It stopped before family 8 (Age proofs, 7 rows): 42 frames are drawn, and the seven family 8 frames would make 49, over the cap of 45, so the family was not started. **Not finished: families 8 and 9 (15 rows: 7 and 8).** Run 6 starts at family 8; the closing document `docs/figma-a32g-closeout.md` is for the last run and is not written yet.

## Dev numbers seen

Fetched `main` at the start and again before the pull request: `93bf7ac` (merge of PR #1380, A32-G run 4). Highest Decision Log number **#966**, highest register section **507**. This run takes **#967 / Section 508**. `main` had not moved when this was written.

## Job 0

Done in run 1 (12 Competition web frames changed to "Try again"). Nothing to do this run.

## Frames drawn

All frames are named `Admin — <Page> — <State> (A32-G)`, sit on page `0:1` in free slots of the rows used by earlier runs (Users y -11700, Categories y -10300, Competitions y 524500, Create tournament and list y 0, Settings y -3848, Tournament detail and Entries y 2600, Progression, schedule, standings and stage settings y 7800), and each has a `Label — <frame name>` text node 48 px above it.

### Family 1 Users: 1 frame

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8498:288594` | `8498:288849` | Admin — Users — List — Blocked (A32-G) | 1440x1184 | 143660,-11700 | `admin-users-block-done-after-1280.png` | opened both; measured |

### Family 2 Categories: 3 frames

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8499:288719` | `8499:289311` | Admin — Categories — List — Inactive tab (A32-G) | 1440x1184 | 137100,-10300 | `admin-categories-inactive-tab-after-1280.png` | opened both; measured |
| `8499:288912` | `8499:289312` | Admin — Categories — List — Load more (A32-G) | 1440x1184 | 138740,-10300 | `admin-categories-load-more-after-1280.png` | opened both; measured |
| `8499:289107` | `8499:289313` | Admin — Categories — List — Category added (A32-G) | 1440x1184 | 140380,-10300 | `admin-category-add-done-after-1280.png` | opened both; measured |

### Family 3 Competitions: 3 frames

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8500:289094` | `8500:289684` | Admin — Competitions — Create form — Custom mechanism (A32-G) | 1440x1450 | 2310,524500 | `admin-competition-create-custom-mechanism-after-1280.png` | opened both; measured |
| `8500:289291` | `8500:289685` | Admin — Competitions — Create form — Community vote (A32-G) | 1440x1450 | 3950,524500 | `admin-competition-create-filled-community-vote-after-1280.png` | opened both; measured |
| `8500:289495` | `8500:289686` | Admin — Competitions — Manage — Closed, voting over (A32-G) | 1440x1184 | 5590,524500 | `admin-competition-manage-closed-voting-over-after-1280.png` | opened both; measured |

### Family 4 Create tournament and settings: 3 frames

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8503:289469` | `8503:290391` | Admin — Tournaments — Settings — Saved (A32-G) | 1440x3171 | 171920,-3848 | `admin-tournament-settings-saved-after-1280.png` | opened both; measured |
| `8503:289800` | `8503:290392` | Admin — Tournaments — Settings — Values set (A32-G) | 1440x3139 | 173560,-3848 | `admin-tournament-settings-values-set-after-1280.png` | opened both; measured |
| `8504:289719` | `8504:289993` | Admin — Tournaments — List — Editor view (A32-G) | 1440x1184 | 183200,0 | `admin-tournaments-editor-after-1280.png` | opened both; measured |

### Family 5 Tournament detail: 10 frames

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8510:295498` | `8510:296155` | Admin — Tournaments — Detail — Areas at the limit (A32-G) | 1440x3675 | 245280,2600 | `admin-tournament-detail-areas-at-limit-after-1280.png` | opened both; measured |
| `8507:289845` | `8507:290305` | Admin — Tournaments — Detail — Cancelled (A32-G) | 1440x3020 | 246920,2600 | `admin-tournament-detail-cancelled-after-1280.png` | opened both; measured |
| `8510:294978` | `8510:295497` | Admin — Tournaments — Detail — Open blocked, nothing set up (A32-G) | 1440x2206 | 248560,2600 | `admin-tournament-detail-draft-blocked-all-after-1280.png` | opened both; measured |
| `8510:294462` | `8510:294977` | Admin — Tournaments — Detail — Open blocked, start date passed (A32-G) | 1440x3471 | 250200,2600 | `admin-tournament-detail-draft-blocked-date-passed-after-1280.png` | opened both; measured |
| `8510:292920` | `8510:293431` | Admin — Tournaments — Detail — Draft, ready to open (A32-G) | 1440x3387 | 251840,2600 | `admin-tournament-detail-draft-ready-after-1280.png` | opened both; measured |
| `8507:290306` | `8507:290765` | Admin — Tournaments — Detail — Finished (A32-G) | 1440x2984 | 253480,2600 | `admin-tournament-detail-finished-after-1280.png` | opened both; measured |
| `8507:290766` | `8507:291223` | Admin — Tournaments — Detail — Moderator view (A32-G) | 1440x1296 | 255120,2600 | `admin-tournament-detail-moderator-view-after-1280.png` | opened both; measured |
| `8507:291224` | `8507:291683` | Admin — Tournaments — Detail — Running (A32-G) | 1440x2984 | 256760,2600 | `admin-tournament-detail-running-after-1280.png` | opened both; measured |
| `8510:293944` | `8510:294461` | Admin — Tournaments — Detail — Stage edited (A32-G) | 1440x3437 | 258400,2600 | `admin-tournament-detail-stage-edited-after-1280.png` | opened both; measured |
| `8510:293432` | `8510:293943` | Admin — Tournaments — Detail — Start date edited (A32-G) | 1440x3387 | 260040,2600 | `admin-tournament-detail-start-date-edited-after-1280.png` | opened both; measured |

### Family 6 Entries and entry players: 6 frames

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8514:291424` | `8514:291779` | Admin — Tournaments — Entries — Coordinator view (A32-G) | 1440x1184 | 261680,2600 | `admin-tournament-entries-coordinator-view-after-1280.png` | opened both; measured |
| `8514:291780` | `8514:292105` | Admin — Tournaments — Entries — Filtered by area (A32-G) | 1440x1184 | 263320,2600 | `admin-tournament-entries-filtered-area-after-1280.png` | opened both; measured |
| `8514:292106` | `8514:292431` | Admin — Tournaments — Entries — Filtered by status (A32-G) | 1440x1184 | 264960,2600 | `admin-tournament-entries-filtered-status-after-1280.png` | opened both; measured |
| `8514:291095` | `8514:291423` | Admin — Tournaments — Entries — Load more (A32-G) | 1440x1441 | 266600,2600 | `admin-tournament-entries-load-more-after-1280.png` | opened both; measured |
| `8514:292432` | `8514:292756` | Admin — Tournaments — Entries — Moderator view (A32-G) | 1440x1275 | 268240,2600 | `admin-tournament-entries-moderator-view-after-1280.png` | opened both; measured |
| `8514:292757` | `8514:293083` | Admin — Tournaments — Entries — Running, read-only (A32-G) | 1440x1275 | 269880,2600 | `admin-tournament-entries-running-readonly-after-1280.png` | opened both; measured |

### Family 7 Schedule, standings, progression, stage settings: 16 frames

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8518:291750` | `8518:291931` | Admin — Tournaments — Progression — Applied (A32-G) | 1440x1184 | 214360,7800 | `admin-progression-applied-after-1280.png` | opened both; measured |
| `8518:292113` | `8518:292302` | Admin — Tournaments — Progression — Finished (A32-G) | 1440x1184 | 216000,7800 | `admin-progression-finished-after-1280.png` | opened both; measured |
| `8518:291932` | `8518:292112` | Admin — Tournaments — Progression — Ready (A32-G) | 1440x1184 | 217640,7800 | `admin-progression-ready-after-1280.png` | opened both; measured |
| `8519:293031` | `8519:293255` | Admin — Tournaments — Schedule matches — Form filled (A32-G) | 1440x1184 | 219280,7800 | `admin-schedule-form-filled-after-1280.png` | opened both; measured |
| `8519:293256` | `8519:293480` | Admin — Tournaments — Schedule matches — Preview, all placed (A32-G) | 1440x1366 | 220920,7800 | `admin-schedule-preview-all-placed-after-1280.png` | opened both; measured |
| `8519:293481` | `8519:293706` | Admin — Tournaments — Schedule matches — Applied (A32-G) | 1440x1398 | 222560,7800 | `admin-schedule-applied-after-1280.png` | opened both; measured |
| `8519:293707` | `8519:293937` | Admin — Tournaments — Schedule matches — Finished (A32-G) | 1440x1184 | 224200,7800 | `admin-schedule-finished-after-1280.png` | opened both; measured |
| `8522:292625` | `8522:293084` | Admin — Tournaments — Stage settings — Saved (A32-G) | 1440x3171 | 225840,7800 | `admin-stage-settings-saved-after-1280.png` | opened both; measured |
| `8522:293085` | `8522:293545` | Admin — Tournaments — Stage settings — Area knockout (A32-G) | 1440x2593 | 227480,7800 | `admin-stage-settings-knockout-per-area-after-1280.png` | opened both; rule only |
| `8524:292875` | `8524:293406` | Admin — Tournaments — Stage settings — Tie-break, all options (A32-G) | 1440x3529 | 229120,7800 | `admin-stage-settings-tiebreak-all-options-after-1280.png` | opened both; measured |
| `8524:293407` | `8524:293890` | Admin — Tournaments — Stage settings — Tie-break, default order off (A32-G) | 1440x3269 | 230760,7800 | `admin-stage-settings-tiebreak-default-off-after-1280.png` | opened both; measured |
| `8524:293891` | `8524:294386` | Admin — Tournaments — Stage settings — Values set (A32-G) | 1440x3334 | 232400,7800 | `admin-stage-settings-values-set-after-1280.png` | opened both; measured |
| `8527:293250` | `8527:293835` | Admin — Tournaments — Standings — League, overall (A32-G) | 1440x1202 | 234040,7800 | `admin-standings-league-overall-after-1280.png` | opened both; measured |
| `8527:293836` | `8527:294239` | Admin — Tournaments — Standings — Load more (A32-G) | 1440x1450 | 235680,7800 | `admin-standings-load-more-after-1280.png` | opened both; measured |
| `8527:294240` | `8527:294648` | Admin — Tournaments — Standings — Ties unresolved (A32-G) | 1440x1514 | 237320,7800 | `admin-standings-ties-unresolved-after-1280.png` | opened both; measured |
| `8527:294649` | `8527:295052` | Admin — Tournaments — Standings — Withdrawn team, set by hand (A32-G) | 1440x1184 | 238960,7800 | `admin-standings-withdrawn-manual-after-1280.png` | opened both; measured |

## `same as` and `skipped`

- **`same as`:** no new row. Run 3's one row (`admin-age-proofs-queue-editor-no-access`) is unchanged.
- **`skipped`:** one new row, **`admin-stage-settings-seeding-options`** (reason 1, native browser control only). The shot shows the browser's own option list of the Seeding select open; there is nothing to draw but the browser's list, and the page under it is the Open tournament page. The older frame `8196:4479` shows the list open. The shot is not byte-identical to any other shot (checked by sha256). Total skip rows 6 (limit 10).

## Older frames found stale (ledger column `stale old frame ids`)

Eight older frames exist for the Stage settings page (not edited, not moved): `8196:1694` Editable, `8196:2249` Field error, `8196:2810` Saving, `8196:3365` Saved, `8196:3921` Refused by the API, `8196:4479` Seeding options open, `8196:5043` Tie-break, all six options, `8196:5645` Tie-break, default off. Runs 3 and 4 already listed `2249`, `2810` and `3921`. This run lists `3365` (Saved), `4479` (Seeding options, skipped row), `5043` (Tie-break all options) and `5645` (Tie-break default off). `1694` (Editable) shows the state of the skipped row `admin-stage-settings-editable` (run 1); it was not listed against that row and is not claimed here. A name search of the older admin frames for Users, Categories, Competitions, Tournaments, Entries, Progression, Schedule and Standings found no other older twin of the 41 states drawn (the older frames with those words are Settings, Leaderboard, Grassroots and Contest frames of other pages). The older frames were not compared one by one. No old frame is claimed or edited.

## Differences not closed (new kinds only)

Known, not repeated: the title glyph 1 to 2 px low, the 1 px header offset on detail pages, the shell profile name, native control chrome, 1280 shots against 1440 frames (widths, wrapping, 4-column settings grids, header action wrap on Registration-open pages), the shell template 1184 high against shorter shots, disabled buttons drawn navy on grey not faded.

New this run:

- **Disabled fields.** On the Finished Progression and Schedule frames the selects, inputs and text area use the same disabled style as the buttons (navy on grey, no opacity). The shots draw them paler.
- **Finished banner.** "This tournament is finished" is built from the Open-blocked banner (green wash, 3 px bar) with a navy bar, as the shot shows. The Standings tie banner keeps the red bar the shot shows. No new colour.
- **Tie-break rows.** The file had no tie-break row. Built from a clone of the Schedule "Match 1" row (hairline, radius 8), text 16 px, up and down icon buttons 54 x 40 (clones of the Teams-by-area icon buttons with the navy outline of the Preview button) and a Remove link. Rows are 57 high; the pitch is 65 against 66 in the shot. The disabled up and down buttons use the file's disabled style.
- **Checkbox.** The unchecked "Use the default order" box is the checked box with the tick removed, white fill and the navy stroke of the unselected radio. The checked box in the shot is the browser's blue, drawn navy as in the other frames.
- **Set order link.** On Standings ties unresolved each "Set order" link is in a 40 px tall box under the team name, so the tied rows are 83 high, as the shot shows.
- **Withdrawn row.** Hillcrest Wanderers (withdrawn) fits on one line in the 378 px team cell at 1440; the shot wraps it at 1280.
- **Area knockout.** Eight fields in four columns (the shot has three). Compared side by side only.
- **Moderator detail.** The Teams-by-area card is 2 to 4 px off the shot (gap spacing). Entries filtered frames: the Lakeside note wraps differently at 1440.
- **Frame heights.** Schedule preview all placed 1366 (shot 1368), Schedule applied 1398 (shot 1397); Standings league overall 1202, load more 1450 and ties unresolved 1514 equal their shots.
- **Count correction.** The notes kept while building counted 27 frames after family 6; the real number was 26. The two extra top-level nodes were stray `Radio (selected)` and `Radio (unselected)` frames (`8503:290382`, `8503:290384`) left on the page by the radio swap in the Tournament settings Saved and Values set frames. They were this run's own nodes, found in the tail listing at the end, and were removed; nothing older was touched. The count above is after removal.

## Standing checks

| check | before | after |
|---|---|---|
| Hash (first 2027 ids after removing `7230:71662`, djb2-xor) | 3527024778 | **3527024778** |
| Top-level count | 5030 | **5114** (5030 + 42 frames + 42 labels) |
| Queue `5794:8710` | 1100 x 620 | **1100 x 620** |

1. **Small text.** All 42 frames scanned (every text node, `fontSize`, in three chunks of 14 frames) and the 42 label nodes: 4,166 texts in the frames, 0 under 12, no mixed sizes, 0 small labels.
2. **String check.** 49 strings or string parts that this run wrote or changed in the frames were checked against the non-test source in `apps/admin/src`: **43 are in admin code**. Six are built from a template or typed as data: "Per area" (code: `Per ${label}`), "matches placed" and "Times are in ..." (code builds "{n} matches placed ... Times are in {zone}."), "0 submitted" (code: `{n} submitted · {n} approved`), "of 200 added" (code: `{n} of {MAX_AREAS} added`), "No area has been added." (code: `No {label} has been added.`), and "Judges score the best skill clip out of ten." (sample text typed in the Custom mechanism description box, data). The date control text "mm/dd/yyyy, --:-- --" is the browser's own placeholder.
3. **Overlap.** Every new frame and label (84 nodes) against every other visible top-level node in three chunks, and the 84 against each other: 0 clashes.
4. **"Retry".** No visible text in the 42 frames contains "Retry". Load errors elsewhere keep "Try again".
5. **Order.** The 84 new nodes are the last 84 top-level nodes, each label named `Label — <frame name>` and 48 px above its frame, labels after their frames.

Figma versions saved: "A32-G run 5 family 1 (everything else)", then the same title for families 2, 3, 4, 5, 6 and 7. The family 7 version also holds the last-row hairline fix on the six Entries frames.

## Ledger

`docs/figma-a32g-ledger.tsv`: 252 rows, six columns. **230 drawn** (188 + 42), **1 same as**, **6 skipped** (5 + 1), **15 not reached** (58 − 42 − 1): family 8 has 7, family 9 has 8. Earlier-run rows were not rewritten.

## Not matched or not checked

- No browser run, no test, no build; Figma only. Nothing deployed.
- Stage settings Saved, Tie-break all options, Tie-break default off and Values set were measured above the reflowed grid, around the tie-break list and below it; the 4-column grid against the 3-column shot moves every row below it by a constant amount. Area knockout was compared side by side only (rule only).
- The numbers for families 1 to 6 come from notes written while each frame was built; the standing checks were run again over all 42 frames at the end.
- Shots were compared at 1280 against frames at 1440, so widths and wrapping were not compared; heights and vertical offsets were, within 3 px except where listed.
- The older frames were not compared one by one (above).
- Family 8 (7 rows) and family 9 (8 rows) were not started; the cap would have been passed.
- The Decision Log table in the Build Plan docx is not edited here; the register section is the record (as from #860 on).
