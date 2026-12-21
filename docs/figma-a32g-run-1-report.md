# A32-G run 1: admin states drawn, dialogs and confirms step done in all nine families (Figma report)

Date: 2026-12-21. Decision Log #961, register Section 502. Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. No code changed. One builder; no other Figma pull request was open when the run started. Branch note: the brief names `figma/a32g-close-out-admin-states-1`; this session's harness requires `claude/funny-curie-y8fpl3`, so the work is pushed there (same call as A32-E, #959) and the pull request goes into `main`. The local branch `figma/a32g-close-out-admin-states-1` holds the first ledger commit and was not pushed.

## Summary line

run 1; frames drawn 39 (cap 45); rows drawn 76 of 252 (37 by A32-E, 39 by this run); same as 0; skipped 5; not reached 171; hash before/after 3527024778 / 3527024778; count before/after 4728 / 4806 (4728 + 39 frames + 39 label nodes); opened both 23; measured 16; rule only 12 (the 12 "Try again" text changes in Job 0 sit in 12 frames)

## Where the run stopped

The run order is dialogs and confirms, then error and validation, then empty and loading, then everything else. This run did the **whole first step in all nine families**: every dialog and confirm shot that has no frame now has one. Families 2 (Categories) and 9 (Matches) have no dialog shots. It stopped on that step boundary at 39 frames (6 under the cap) because the next step starts at family 1 (error and validation: delete error, forbidden, unblock error) and a family must be finished once started; the next run starts there. **171 rows are `not reached`**. 5 rows are `skipped` (byte-identical copies, below).

## Dev numbers seen

Fetched `main` at the start and again before this report: `main` is `e049eb4` (Merge of PR #1373, A32-F). Highest Decision Log number **#960**, highest register section **501** (both A32-F). Numbers taken here: **#961 / Section 502 / no B-number**. A32-E was #959 / Section 500.

## Job 0: "Retry" to "Try again" in the Competition (web) frames

A32-F is on `main` (`competitionCopy.ts` says "Try again"), so the ten frames were changed. 12 texts that read exactly "Retry" now read "Try again"; the buttons size to their text (87 to 113, 71 to 97, 79 to 105 wide). Whole page scanned: 4,728 top-level nodes in chunks, about 92,800 texts, 0 errors.

- Ten in section `7550:108053` "Competition (web)": `I7552:108643;7550:108055`, `I7552:108673;7550:108055` (list error, desktop and mobile frames `7552:108526`, `7552:108645`), `I7557:110020;7550:108063`, `I7557:110167;7550:108063` (predict rows, `7557:109818`, `7557:110054`), `I7557:110635;7550:108055`, `I7557:110664;7550:108055` (predict error, `7557:110519`, `7557:110637`), `I7574:114551;7550:108055`, `I7574:114949;7550:108055` (detail error `7574:114544`, `7574:115691`), `I7574:115698;7550:108055`, `I7574:115829;7550:108055` (enter error `7574:114942`, `7574:115822`).
- Two outside that section, matching the brief's find rule and A32-F's leaderboard change: `7542:108292` (frame `7542:108078`, Leaderboard Competition (real data) Error) and `7543:109155` (frame `7543:109033`, the same, Mobile). Brief said ten; the scan found 12.
- Figma version saved: "A32-G run 1 Job 0". Ledger word for these 12 frames: `rule only`.

## Universe

252 shots in the nine families (`docs/screens/web-states-sweep-3/*-after-1280.png`, by shot prefix), not 246 as the A32-E table said: Categories has 16, not 10, because `admin-category-add` (6 shots) belongs to it. Per family: 1 Users 18; 2 Categories 16; 3 Competitions 23; 4 Create tournament 16; 5 Tournament detail 43; 6 Entries and entry players 24; 7 Schedule, standings, progression, stage settings 47; 8 Age proofs 36; 9 Matches 29. Ledger `docs/figma-a32g-ledger.tsv` (252 rows).

## Finding: some states already have a frame, but a stale one

The brief's premise (209 states undrawn) is partly wrong in the other direction too: earlier passes (A24-A, A26-A, the result-form catch-up) drew many tournament and competition frames, mostly inside sections `7562:112042` Competition (admin), `7775:161943`, `7820:169720`, `7843:177126` (TOURNAMENT phases 2 to 4, about 222 `Admin Tournaments / ...` frames) and eight top-level `Admin Tournaments / Stage settings — ...` frames (`8196:1694` to `8196:5645`, plus `8203:3604/3922/4240`, `7853:180293/180577/180804`). A32-C's map did not include them. Spot checks show they differ from the shots and were **not counted as drawn**: Competition confirm dialogs are 252, 252 and 235 high against 285, 285 and 265 in the shots; the set-aside dialog `7843:177535` has a 555 high dialog against 585 and `7843:177831` 589 against 622; `Admin Tournaments / Create — Empty` (`7785:167800`) has the old card and Singular/Plural layout; `AT/Detail — Open` is 1218 high against a 3351 high shot. New frames were drawn instead. **Recommendation for the next runs:** for each family, check the old candidate frames against the shot first. Where one matches within 2 px, record it in the ledger as drawn with its id and save a frame; where it does not, draw. The brief's tall-shot example `admin-stage-settings-editable` is byte-identical to a shot A32-E already drew.

## Frames drawn

All frames are named `Admin — <Family> — <State> (A32-G)`, sit on page `0:1` in one row to the right of the family's A32-E frames (INDEX.md order), are appended last in page order (indexes 4728 to 4805), and each has a `Label — ...` text node 48 px above it. Dialog frames are the nearest existing page frame at full page height, with a scrim over the whole frame and the dialog placed at the position it has in the shot (centred in the 1280 x 900 viewport, then moved by the shot's scroll position where the shot is scrolled). Dialogs were built by cloning the corrected Suspend dialog `8398:269905` and the existing callout, field-error, textarea and button nodes; no new colour, hue or hex; texts 12 px and up.

### Family 1 Users: 7 frames

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8398:269784` | `8400:269909` | Admin — Users — Block dialog — Open (A32-G) | 1440x1184 | 123980,-11700 | `admin-users-block-dialog-after-1280.png` | opened both; measured |
| `8400:269910` | `8400:270220` | Admin — Users — Block dialog — Category missing (A32-G) | 1440x1184 | 125620,-11700 | `admin-users-block-dialog-category-missing-after-1280.png` | opened both; measured |
| `8400:270221` | `8400:270534` | Admin — Users — Block dialog — Error (A32-G) | 1440x1184 | 127260,-11700 | `admin-users-block-dialog-error-after-1280.png` | opened both; measured |
| `8400:270535` | `8400:270848` | Admin — Users — Block dialog — Refused (A32-G) | 1440x1184 | 128900,-11700 | `admin-users-block-dialog-refused-after-1280.png` | opened both; measured |
| `8400:270849` | `8400:271157` | Admin — Users — Block dialog — Busy (A32-G) | 1440x1184 | 130540,-11700 | `admin-users-block-dialog-busy-after-1280.png` | opened both; measured |
| `8401:270409` | `8401:270661` | Admin — Users — Delete confirm — Inline (A32-G) | 1440x1184 | 132180,-11700 | `admin-users-delete-confirm-after-1280.png` | opened both; measured |
| `8401:270662` | `8401:270914` | Admin — Users — Delete confirm — Deleting (A32-G) | 1440x1184 | 133820,-11700 | `admin-users-delete-busy-after-1280.png` | opened both; measured |

### Family 3 Competitions (manage page): 6 frames

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8405:270659` | `8405:271035` | Admin — Competitions — Manage — Open dialog (A32-G) | 1440x2225 | -22290,524500 | `admin-competition-manage-open-dialog-after-1280.png` | opened both; measured |
| `8405:271036` | `8405:271412` | Admin — Competitions — Manage — Open dialog, working (A32-G) | 1440x2225 | -20650,524500 | `admin-competition-manage-open-busy-after-1280.png` | opened both; measured |
| `8405:271413` | `8405:271741` | Admin — Competitions — Manage — Close entries dialog (A32-G) | 1440x1448 | -19010,524500 | `admin-competition-manage-close-dialog-after-1280.png` | opened both; measured |
| `8405:271742` | `8405:272070` | Admin — Competitions — Manage — Close entries dialog, working (A32-G) | 1440x1448 | -17370,524500 | `admin-competition-manage-close-busy-after-1280.png` | measured |
| `8405:272071` | `8405:272398` | Admin — Competitions — Manage — Mark ready dialog (A32-G) | 1440x1433 | -15730,524500 | `admin-competition-manage-ready-dialog-after-1280.png` | opened both; measured |
| `8405:272399` | `8405:272726` | Admin — Competitions — Manage — Mark ready dialog, working (A32-G) | 1440x1433 | -14090,524500 | `admin-competition-manage-ready-busy-after-1280.png` | measured |

### Family 4 Create tournament: 3 frames

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8407:271437` | `8407:271765` | Admin — Tournaments — Create — Empty (A32-G) | 1440x1510 | 168440,0 | `admin-tournament-create-empty-after-1280.png` | measured |
| `8409:271562` | `8409:271839` | Admin — Tournaments — Create — Paste dialog, empty (A32-G) | 1440x1510 | 170080,0 | `admin-tournament-create-paste-dialog-after-1280.png` | measured |
| `8409:271840` | `8409:272117` | Admin — Tournaments — Create — Paste dialog, four names (A32-G) | 1440x1510 | 171720,0 | `admin-tournament-create-paste-names-after-1280.png` | opened both; measured |

### Family 5 Tournament detail: 9 frames

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8412:271812` | `8412:272212` | Admin — Tournaments — Detail — Area paste dialog, working (A32-G) | 1440x3139 | 184600,2600 | `admin-tournament-detail-area-paste-busy-after-1280.png` | measured |
| `8412:272213` | `8412:272613` | Admin — Tournaments — Detail — Area paste dialog (A32-G) | 1440x3139 | 186240,2600 | `admin-tournament-detail-area-paste-dialog-after-1280.png` | measured |
| `8412:272614` | `8412:273018` | Admin — Tournaments — Detail — Area paste dialog, refused (A32-G) | 1440x3139 | 187880,2600 | `admin-tournament-detail-area-paste-error-after-1280.png` | opened both; measured |
| `8412:273019` | `8412:273413` | Admin — Tournaments — Detail — Cancel tournament dialog, working (A32-G) | 1440x3139 | 189520,2600 | `admin-tournament-detail-cancel-busy-after-1280.png` | measured |
| `8412:273414` | `8412:273808` | Admin — Tournaments — Detail — Cancel tournament dialog (A32-G) | 1440x3139 | 191160,2600 | `admin-tournament-detail-cancel-dialog-after-1280.png` | opened both; measured |
| `8412:274434` | `8412:274828` | Admin — Tournaments — Detail — Show player names dialog (A32-G) | 1440x3139 | 192800,2600 | `admin-tournament-detail-player-names-confirm-after-1280.png` | opened both; measured |
| `8412:274829` | `8412:275223` | Admin — Tournaments — Detail — Show player names dialog, working (A32-G) | 1440x3139 | 194440,2600 | `admin-tournament-detail-player-names-confirm-busy-after-1280.png` | measured |
| `8412:275224` | `8412:275618` | Admin — Tournaments — Detail — Start tournament dialog, working (A32-G) | 1440x3139 | 196080,2600 | `admin-tournament-detail-start-busy-after-1280.png` | measured |
| `8412:275619` | `8412:276013` | Admin — Tournaments — Detail — Start tournament dialog (A32-G) | 1440x3139 | 197720,2600 | `admin-tournament-detail-start-dialog-after-1280.png` | opened both; measured |

### Family 6 Entries and entry players: 3 frames

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8414:272937` | `8414:273205` | Admin — Tournaments — Entries — Reject dialog, working (A32-G) | 1440x1437 | 170080,5200 | `admin-tournament-entries-reject-busy-after-1280.png` | measured |
| `8414:273206` | `8414:273474` | Admin — Tournaments — Entries — Reject dialog (A32-G) | 1440x1437 | 171720,5200 | `admin-tournament-entries-reject-dialog-after-1280.png` | measured |
| `8414:273475` | `8414:273743` | Admin — Tournaments — Entries — Reject dialog, note typed (A32-G) | 1440x1437 | 173360,5200 | `admin-tournament-entries-reject-dialog-note-after-1280.png` | opened both; measured |

### Family 7 Schedule, standings, progression, stage settings: 5 frames

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8416:273312` | `8416:273432` | Admin — Tournaments — Progression — Apply dialog, working (A32-G) | 1440x1184 | 171720,7800 | `admin-progression-confirm-busy-after-1280.png` | measured |
| `8416:273433` | `8416:273553` | Admin — Tournaments — Progression — Apply dialog (A32-G) | 1440x1184 | 173360,7800 | `admin-progression-confirm-dialog-after-1280.png` | opened both; measured |
| `8416:273554` | `8416:273910` | Admin — Tournaments — Standings — Set order dialog (A32-G) | 1440x1390 | 175000,7800 | `admin-standings-tie-dialog-after-1280.png` | opened both; measured |
| `8416:273911` | `8416:274272` | Admin — Tournaments — Standings — Set order dialog, refused (A32-G) | 1440x1390 | 176640,7800 | `admin-standings-tie-dialog-error-after-1280.png` | opened both; measured |
| `8416:274273` | `8416:274629` | Admin — Tournaments — Standings — Set order dialog, saving (A32-G) | 1440x1390 | 178280,7800 | `admin-standings-tie-dialog-saving-after-1280.png` | measured |

### Family 8 Age proofs: 6 frames

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8418:273937` | `8418:274095` | Admin — Tournaments — Age proof review — Set aside dialog, already decided (A32-G) | 1440x1108 | 170080,11400 | `admin-age-proof-set-aside-already-decided-after-1280.png` | measured; Confirm drawn in the file disabled style |
| `8418:274096` | `8418:274248` | Admin — Tournaments — Age proof review — Set aside dialog, working (A32-G) | 1440x1108 | 171720,11400 | `admin-age-proof-set-aside-busy-after-1280.png` | measured; both buttons in the file disabled style, not the shot 75%-opacity fill |
| `8418:274249` | `8418:274403` | Admin — Tournaments — Age proof review — Set aside dialog (A32-G) | 1440x1108 | 173360,11400 | `admin-age-proof-set-aside-dialog-after-1280.png` | opened both; measured |
| `8418:274779` | `8418:274933` | Admin — Tournaments — Age proof review — Set aside dialog, reason missing (A32-G) | 1440x1108 | 175000,11400 | `admin-age-proof-set-aside-empty-error-after-1280.png` | opened both; measured; the shot shows Confirm in a pointer-hover shade, drawn in the normal shade |
| `8418:274934` | `8418:275092` | Admin — Tournaments — Age proof review — Set aside dialog, refused (A32-G) | 1440x1108 | 176640,11400 | `admin-age-proof-set-aside-error-after-1280.png` | opened both; measured |
| `8418:275093` | `8418:275245` | Admin — Tournaments — Age proof review — Set aside dialog, reason typed (A32-G) | 1440x1108 | 178280,11400 | `admin-age-proof-set-aside-typed-after-1280.png` | measured |


Frames per family: 7 + 6 + 3 + 9 + 3 + 5 + 6 = 39. Figma versions saved: "A32-G run 1 Job 0", "A32-G run 1 family 1 (dialogs)", "A32-G run 1 family 3 (dialogs)", "A32-G run 1 family 4 (dialogs)", "A32-G run 1 family 5 (dialogs)", "A32-G run 1 family 6 and 7 (dialogs)", "A32-G run 1 family 8 (dialogs)".

## `same as` and `skipped` rows

`same as`: 0. `skipped`: 5, all reason 3 (byte-identical copy, sha256); the twin is named so the pair can be checked:

| skipped shot | twin shot | twin in the ledger |
|---|---|---|
| `admin-tournament-entries-reject-error` | `admin-tournament-entries-approve-refused` | not reached |
| `admin-stage-settings-editable` | `admin-tournament-detail-open-registration-open` | drawn by A32-E (`8385:270731`) |
| `admin-age-proof-review-editor-no-access` | `admin-age-proofs-queue-editor-no-access` | not reached |
| `admin-age-proof-review-forbidden` | `admin-age-proofs-queue-forbidden` | not reached |
| `admin-age-proof-set-aside-not-vetted` | `admin-age-proof-review-not-vetted` | not reached |

Four of the five twins are not drawn yet; those four skips only hold once the twin is drawn (later run).

## Differences not closed (new kinds, with numbers)

Not repeated: the systemic A32-E differences (title glyph 2 px low, shell profile name, Settings link position, native control chrome including the textarea resize handle and date inputs).

1. **The page behind the dimmer is not the shot's page.** Each dialog frame sits on an existing page frame, which differs from the shot in places. Competition manage frames: header buttons about 18 to 20 px off on the open page, the ready page has Ada Okafor / Harbour Rovers table rows with uppercase headers where the shot has three rows (ade_b, kemi_gk, tolu_wing). Start and cancel frames on Tournament detail: the shot's "Stages" heading is at y 815, the frame's text box is about 50 to 64 px higher (the frame is the Registration open state; the shot shows another start state; not measured further). Entries, Progression, Standings and Age proof review pages were not compared behind the dimmer (not measured). The dimmer hides most of it; not measured further.
2. **Scroll position of the dialog is estimated on four frames.** The two Create tournament paste frames (dialog top at y 817 from the "Time zone" label position), the Tournament detail player-names frames (scroll 2042 from the "Teams by area" heading, ink against text box, about 5 px uncertain) and the area paste frames (scroll 2242 from the Paste many button, within 1 px). Dialog size and inner positions are measured; only where the page sits behind is estimated.
3. **Working and saving buttons use the file's disabled style** (navy on navy at 15%, no stroke), by the standing rule; the shots show the filled button at about 75% opacity with white text and a faded outline button. 14 frames: Users Busy and Deleting, Competition working (3), Tournament detail working (4), Entries reject working, Progression apply working, Standings saving, Age proof working and already decided (Confirm only). The disabled arrow buttons in the Set order dialog follow the same rule.
4. **Width of "Working…"**: 109 px in Figma against about 112 in the shots (all working frames). Under the 2 px tolerance for most, 3 px on these.
5. **Create — Empty (`8407:271437`)**: text positions within 3 px of the shot; the bottom buttons up to 3 px low.
6. **Card height 1 px short** on four paste dialogs (484 against 485): Create paste frames and area paste dialog and working frames. All other dialog cards equal the shot (209, 349, 409, 484, 517, 562, 585, 622, 642).
7. **Hover shade**: the shot `admin-age-proof-set-aside-empty-error` shows the Confirm button in its pointer-hover shade; drawn in the normal shade (the otherwise identical `admin-age-proof-set-aside-dialog` shows it normal).
8. **Textarea typed text and fixtures** (names, notes) were taken from the shots, not the code; the code takes them from the API.

## Standing checks

- Hash (top-level ids without `7230:71662`, first 2027, joined with an empty string, djb2-xor): 3527024778 before, 3527024778 after.
- Top-level count: 4728 before, 4806 after (4728 + 39 frames + 39 label nodes). Queue `5794:8710` 1100 x 620 before and after.
- Small text: 51 frames scanned (the 39 new frames and the 12 frames whose "Retry" text changed), own and ancestor visibility, mixed sizes by styled segments, per-frame try and catch: nothing under 12 px, 0 errors. The 39 new frames hold 3,971 visible texts.
- Strings of 12 or more characters in the new dialog nodes (and the whole Create — Empty frame): 75 distinct, checked against `apps/admin/src`, `apps/web/src`, `services/api/src`, `packages/shared/src` and the shot INDEX: 68 found whole; 7 not found whole, all run-time templates: "Suspend the account of {name}? If you continue:", three "{n} names found. They will be added to the end of the list.", the start, cancel and reject bodies that insert the tournament, team, city and area names. no real mismatch.
- Overlap: every new frame and label against every other visible top-level node: 0 overlaps (78 nodes against 4,806). Labels sit 48 px above, same x, text begins `Label — ` plus the frame name.
- "Retry": scan of the 39 new frames and the 12 changed frames found 0 texts that say "Retry"; the Job 0 scan covered the whole page.

## Ledger counts after this run

`docs/figma-a32g-ledger.tsv`: 252 rows; drawn 76 (37 A32-E + 39 this run); same as 0; skipped 5; not reached 171. Per family (drawn / skipped / not reached): 1 Users 12/0/6; 2 Categories 5/0/11; 3 Competitions 11/0/12; 4 Create tournament 4/0/12; 5 Tournament detail 15/0/28; 6 Entries 7/1/16; 7 Schedule and others 8/1/38; 8 Age proofs 9/3/24; 9 Matches 5/0/24.

## Not matched or not checked

- Everything in "Differences not closed" above.
- Page-behind-dimmer comparison for Entries, Progression, Standings and Age proof review frames was not done.
- 16 of the 39 frames were measured against shot ink bands only; the shot and the frame were not both opened at full size (ledger word `measured`).
- The two Create tournament paste frames, the player names frames and the area paste frames: dialog scroll position estimated (above).
- Not run: a real browser, code tests, build, e2e (Figma only, no code changed). No tablet frames; desktop 1440 only.
- The 171 `not reached` rows: error and validation, empty and loading, and every other state in all nine families.
