# A32-G run 3: admin states drawn, error and validation step done in families 7, 8 and 9 (Figma report)

Date: 2026-12-21. Decision Log #965, register Section 506. Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. No code changed. One builder; no open pull request when the run started. Branch note: the brief names `figma/a32g-close-out-admin-states-3`; this session's harness requires `claude/happy-albattani-qd4vlf`, the same call as runs 1 and 2. Pull request into `main`, not merged by the agent.

## Summary line

run 3; frames drawn 35 (cap 45); rows drawn 151 of 252 (116 before this run + 35 by this run); same as 1; skipped 5; not reached 95; hash before/after 3527024778 / 3527024778; count before/after 4886 / 4956 (4886 + 35 frames + 35 label nodes); opened both 35; measured 31; rule only 4

Ledger words: `opened both` = the shot and the frame were both looked at; `measured` = also compared by ink bands against the shot; `rule only` = the frame was built by the same steps as a measured neighbour and this shot was not measured band by band (4 frames: Progression blocked, matches not confirmed; Progression blocked, already applied; Schedule interval invalid; Stage settings field errors).

## Where the run stopped

The run order is dialogs and confirms (run 1), then error and validation, then empty and loading, then everything else. This run did the **whole error and validation step in families 7, 8 and 9** and stopped at the end of family 9 on 35 frames. The error and validation step is now finished for all nine families. The first version of this pull request stopped at 30 frames with five Match result error shots left; the founder asked for them, and they were drawn on the same branch (frames 31 to 35, still inside the cap of 45): `admin-result-error-drawn-needs-penalties`, `admin-result-error-goal-minute`, `admin-result-error-goals-away`, `admin-result-error-penalties-level`, `admin-result-error-penalties-not-a-number`. They were built from the A32-E goals-exceed-score frame (scorer rows) and from the run 3 scores-empty frame (knockout facts, penalties row), so nothing was drawn from guesswork. Run 4 starts the **empty and loading step at family 1**.

## Dev numbers seen

Fetched `main` at the start (`688455e`, merge of PR #1377, A32-G run 2: highest Decision Log number **#963**, highest register section **504**) and again after the first push. While this pull request was open, pull request #1378 (duplicate Decision Log numbers #860, #878 and #906 settled, docs only) merged and took **#964 / Section 505**; it also added Section 7 rows for #963 and #964 and noted that #965 was reserved and left unused. This run therefore took **#965 / Section 506 / no B-number** (first drafted as #964 / Section 505), and the register and status log conflicts at the end of both files were resolved by keeping #1378's text first and this run's text after it, in number order (merge of `main` at `d55680b`). A #965 row was added to register Section 7; the Word Decision Log table is not edited here.

## Job 0

Done in run 1 (12 Competition web frames changed to "Try again"; `competitionCopy.ts` on `main` has `retry: "Try again"` three times). Nothing to do this run.

## Frames drawn

All frames are named `Admin — Tournaments — <Page> — <State> (A32-G)`, sit on page `0:1` in free space (family 7 row y 7800, family 8 row y 11400, family 9 row y 13200; the five result error frames fill slots 4 to 8, x 181560 to 188120, in INDEX order, except that goal minute sits before goals away because the A32-E goals-exceed-score frame is the base of both), are appended last in page order (indexes 4886 to 4955, alternating frame and label), and each has a `Label — ...` text node 48 px above it at the frame's x. Frames are clones of the nearest A32-E frame (Progression preview, Schedule, open registration detail, Standings populated; Age proofs queue empty, populated and review opened; Match add form filled, Match edit populated, Enter played), edited to the shot's state. Desktop 1440 only; no tablet frames; no new colour.

### Family 7 Schedule, standings, progression, stage settings: 14 frames

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8453:279719` | `8453:279902` | Admin — Tournaments — Progression — Blocked, disputed matches (A32-G) | 1440x1184 | 179920,7800 | `admin-progression-blocked-disputed-after-1280.png` | opened both; measured |
| `8453:279903` | `8453:280086` | Admin — Tournaments — Progression — Blocked, matches not confirmed (A32-G) | 1440x1184 | 181560,7800 | `admin-progression-blocked-not-confirmed-after-1280.png` | opened both; rule only |
| `8453:280087` | `8453:280268` | Admin — Tournaments — Progression — Blocked, already applied (A32-G) | 1440x1184 | 183200,7800 | `admin-progression-blocked-other-after-1280.png` | opened both; rule only |
| `8451:279594` | `8451:279775` | Admin — Tournaments — Progression — Blocked, tie (A32-G) | 1440x1184 | 184840,7800 | `admin-progression-blocked-tie-after-1280.png` | opened both; measured |
| `8453:280269` | `8453:280450` | Admin — Tournaments — Progression — Choose an area (A32-G) | 1440x1184 | 186480,7800 | `admin-progression-choose-area-after-1280.png` | opened both; measured |
| `8453:280451` | `8453:280635` | Admin — Tournaments — Progression — No access (A32-G) | 1440x1184 | 188120,7800 | `admin-progression-role-no-access-after-1280.png` | opened both; measured |
| `8455:280344` | `8455:280570` | Admin — Tournaments — Schedule matches — Interval invalid (A32-G) | 1440x1184 | 189760,7800 | `admin-schedule-interval-invalid-after-1280.png` | opened both; rule only |
| `8455:280571` | `8455:280799` | Admin — Tournaments — Schedule matches — Refused by the API (A32-G) | 1440x1184 | 191400,7800 | `admin-schedule-refused-after-1280.png` | opened both; measured |
| `8455:280800` | `8455:281028` | Admin — Tournaments — Schedule matches — No access (A32-G) | 1440x1184 | 193040,7800 | `admin-schedule-role-no-access-after-1280.png` | opened both; measured |
| `8458:280719` | `8458:281179` | Admin — Tournaments — Stage settings — Field errors (A32-G) | 1440x3219 | 194680,7800 | `admin-stage-settings-field-error-after-1280.png` | opened both; rule only |
| `8459:280844` | `8459:281305` | Admin — Tournaments — Stage settings — Locked by matches (A32-G) | 1440x3249 | 196320,7800 | `admin-stage-settings-locked-after-1280.png` | opened both; measured |
| `8459:281306` | `8459:281766` | Admin — Tournaments — Stage settings — Refused by the API (A32-G) | 1440x3195 | 197960,7800 | `admin-stage-settings-refused-after-1280.png` | opened both; measured |
| `8460:281095` | `8460:281500` | Admin — Tournaments — Standings — Load error (A32-G) | 1440x1184 | 199600,7800 | `admin-standings-error-after-1280.png` | opened both; measured |
| `8460:281501` | `8460:281906` | Admin — Tournaments — Standings — Forbidden (A32-G) | 1440x1184 | 201240,7800 | `admin-standings-forbidden-after-1280.png` | opened both; measured |

### Family 8 Age proofs: 10 frames

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8465:281844` | `8465:282044` | Admin — Tournaments — Age proof review — Already decided (A32-G) | 1440x1103 | 179920,11400 | `admin-age-proof-review-already-decided-after-1280.png` | opened both; measured |
| `8465:282045` | `8465:282244` | Admin — Tournaments — Age proof review — Decision error (A32-G) | 1440x1172 | 181560,11400 | `admin-age-proof-review-decision-error-after-1280.png` | opened both; measured |
| `8465:282245` | `8465:282443` | Admin — Tournaments — Age proof review — Document error (A32-G) | 1440x1108 | 183200,11400 | `admin-age-proof-review-document-error-after-1280.png` | opened both; measured |
| `8465:282444` | `8465:282645` | Admin — Tournaments — Age proof review — Load error (A32-G) | 1440x1040 | 184840,11400 | `admin-age-proof-review-load-error-after-1280.png` | opened both; measured |
| `8465:282646` | `8465:282845` | Admin — Tournaments — Age proof review — Not found (A32-G) | 1440x1040 | 186480,11400 | `admin-age-proof-review-not-found-after-1280.png` | opened both; measured |
| `8465:282846` | `8465:283045` | Admin — Tournaments — Age proof review — Not vetted (A32-G) | 1440x1040 | 188120,11400 | `admin-age-proof-review-not-vetted-after-1280.png` | opened both; measured |
| `8464:281344` | `8464:281496` | Admin — Tournaments — Age proofs queue — Load error (A32-G) | 1440x1040 | 189760,11400 | `admin-age-proofs-queue-error-after-1280.png` | opened both; measured |
| `8464:281497` | `8464:281650` | Admin — Tournaments — Age proofs queue — Not allowed (A32-G) | 1440x1040 | 191400,11400 | `admin-age-proofs-queue-forbidden-after-1280.png` | opened both; measured |
| `8464:281651` | `8464:281804` | Admin — Tournaments — Age proofs queue — Not vetted (A32-G) | 1440x1040 | 193040,11400 | `admin-age-proofs-queue-not-vetted-after-1280.png` | opened both; measured |
| `8464:281805` | `8464:282036` | Admin — Tournaments — Age proofs queue — Load more error (A32-G) | 1440x1268 | 194680,11400 | `admin-age-proofs-queue-load-more-error-after-1280.png` | opened both; measured |

### Family 9 Matches: 11 frames (the error and validation set of the family)

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8467:282594` | `8467:282814` | Admin — Tournaments — Match add — Refused by the API (A32-G) | 1440x1080 | 175000,13200 | `admin-match-add-refused-after-1280.png` | opened both; measured |
| `8467:282815` | `8467:283035` | Admin — Tournaments — Match add — No access (A32-G) | 1440x986 | 176640,13200 | `admin-match-add-role-no-access-after-1280.png` | opened both; measured |
| `8467:283036` | `8467:283243` | Admin — Tournaments — Match edit — Not found (A32-G) | 1440x1040 | 178280,13200 | `admin-match-edit-not-found-after-1280.png` | opened both; measured |
| `8467:283244` | `8467:283451` | Admin — Tournaments — Match edit — Refused by the API (A32-G) | 1440x1040 | 179920,13200 | `admin-match-edit-refused-after-1280.png` | opened both; measured |
| `8469:283094` | `8469:283334` | Admin — Tournaments — Match result — Error, scores empty (A32-G) | 1440x1459 | 189760,13200 | `admin-result-error-scores-empty-after-1280.png` | opened both; measured |
| `8469:283335` | `8469:283581` | Admin — Tournaments — Match result — Error, walkover without a winner (A32-G) | 1440x1429 | 191400,13200 | `admin-result-error-walkover-no-winner-after-1280.png` | opened both; measured |
| `8475:283594` | `8475:283856` | Admin — Tournaments — Match result — Error, drawn needs penalties (A32-G) | 1440x1539 | 181560,13200 | `admin-result-error-drawn-needs-penalties-after-1280.png` | opened both; measured |
| `8474:283469` | `8474:283755` | Admin — Tournaments — Match result — Error, goal minute out of range (A32-G) | 1440x1559 | 183200,13200 | `admin-result-error-goal-minute-after-1280.png` | opened both; measured |
| `8473:283344` | `8473:283649` | Admin — Tournaments — Match result — Error, away goals over score (A32-G) | 1440x1733 | 184840,13200 | `admin-result-error-goals-away-after-1280.png` | opened both; measured |
| `8475:283857` | `8475:284116` | Admin — Tournaments — Match result — Error, penalties level (A32-G) | 1440x1539 | 186480,13200 | `admin-result-error-penalties-level-after-1280.png` | opened both; measured |
| `8475:284117` | `8475:284376` | Admin — Tournaments — Match result — Error, penalties not a number (A32-G) | 1440x1539 | 188120,13200 | `admin-result-error-penalties-not-a-number-after-1280.png` | opened both; measured |

Notes on heights: the Progression, Schedule and Standings frames stay at the 1184 shell template (their shots are 1040 to 1080 high); the Age proofs and Matches frames were set to the shot's height. The five result error frames are 1733, 1559, 1539, 1539 and 1539 high, equal to their shots. Goals away is the goals-exceed-score base with row 2 changed to Millside United and a third scorer row added (+85). Goal minute is the same base with row 2 and the callout removed and a two-line field error (290 wide, as the shot wraps it) under row 1. The three penalties frames are the scores-empty frame with the group facts changed to Knockout and Quarter-final, the score errors removed, and a penalties row added (two fields, 12 px gap, bottom-aligned, the hint to their right).

## `same as` and `skipped`

- **`same as` (1):** `admin-age-proofs-queue-editor-no-access` is `same as` `8464:281497` (Age proofs queue — Not allowed): same card, same words, same shell; only the shot's page height differs (986 against 1040).
- **`skipped`:** no new row. Run 1's five skipped rows are unchanged. Three of them were byte-identical copies whose twin is now drawn: `age-proof-review-editor-no-access` and `age-proof-review-forbidden` (twin `8464:281497`, queue not allowed) and `age-proof-set-aside-not-vetted` (twin `8465:282846`, review not vetted). Total skip rows 5 (limit 10).

## Older frames found stale (ledger column `stale old frame ids`)

- Stage settings: `8196:2249` (field error, 1549 high against a 3431 shot), `8196:3921` (refused, 1533 against 3407), `7853:180804` (locked, 1569 against 3461).
- Age proofs queue: `7827:174795` (error): grey page, an extra Team filter and a white callout with a red icon; does not match the shot.
- Not compared one by one: the other older age-proof frames (section `7820:169720`, for example `7828:175581` review already decided) and the older Progression, Schedule and Standings frames. No old frame is claimed or edited.

## Differences not closed (new kinds only)

Known, not repeated: the title glyph 1 to 2 px low, the shell profile name, the Settings link, native control chrome, 1280 shots against 1440 frames (header buttons beside the title, 4-column settings grids), the shell template 1184 high.

New this run:

- **Disabled buttons.** Preview and Apply on Choose an area, and both buttons on the two Schedule frames, are drawn in the file's disabled style (navy on grey, no opacity). The shots show a faded outline for Preview. Approve and Reject on Already decided are drawn the same way.
- **Standings error has no retry control.** The shot and the page have none; the frame has none.
- **Stage settings.** The three frames are 4-column reflows of 3-column shots (same as run 2); Field errors was not measured band by band. The locked note keeps the paragraph margin of 13 px above and below.
- **Walkover radios** are plain 20 px circles with a navy 1 px stroke.
- **Penalties row.** Built as an auto-layout row, bottom-aligned, 12 px gap; field widths follow the longest of label and error, as in the shots (363 and 141 against 364 and 140). The hint's bottom margin was set to 11 after the first measurement showed it 2 px high; not re-measured after that change.
- **Goal minute field error** wraps in two lines at 290 wide to follow the shot; at 1440 the column is wider and the line would fit on one.
- **Red outline on the invalid input:** drawn on the penalties input that carries the error; the goal minute input in the shot has no red outline, and the frame has none.
- **Age proof review, document error.** Panel spacing was set to 8 by arithmetic after the measurement (about 2 px) and not re-measured. The review not vetted card is 2 px taller than the shot; the queue not vetted card is 113 against 111.
- **Review load error.** The Try again text sits outside the window I measured; its place was checked by geometry.
- **Hover shades.** A shade seen in a shot (pointer left on a button) is drawn as the normal shade.
- **Clash found and fixed during the build:** the three Schedule frames were first put on slots 0 to 2 over the Progression frames; they were moved to slots 6 to 8 before the final overlap check.

## Standing checks

| check | before | after |
|---|---|---|
| Hash (first 2027 ids after removing `7230:71662`, djb2-xor) | 3527024778 | **3527024778** |
| Top-level count | 4886 | **4956** (4886 + 35 frames + 35 labels) |
| Queue `5794:8710` | 1100 x 620 | **1100 x 620** |

1. **Small text.** All 35 frames scanned (visible texts, `getStyledTextSegments(["fontSize"])`, in chunks of 10): 1,943 texts (1,531 + 412 in the five result error frames), smallest size **12**, 0 under 12, 0 errors.
2. **String check.** 43 strings this run wrote or changed were checked against `apps/admin/src`, `apps/web/src/pages/pagesSweepStates.test.ts` and `docs/screens/web-states-sweep-3/INDEX.md`: **24 are in admin code whole**, **16 are only in the sweep test or the index** (API or run-time wording; the one new here is "A goal minute must be a whole number from 0 to 200.", which is in the sweep test only: "Two teams are level at the cut-off.", "Two matches in this stage are disputed.", "Three matches in this stage are not confirmed yet.", "Progression has already been applied for this stage.", "Matches that already have a result can’t be rescheduled.", "Matches already exist for this stage, so the number of groups can’t change.", "Qualifiers can’t be more than the teams in a group.", "Couldn’t load the standings.", "Your role can’t see standings.", "6 waiting so far", "This age proof has already been decided.", "This age proof is no longer waiting.", "A team can’t play itself.", and two reference-code lines), and **3 are not whole literals in code but are explained**: the two "Enter a whole number from 2 to 64 / 0 to 20, or leave it empty for the default." lines are the `StageSettingsPanel.tsx` template with the shot's bounds, and the not-vetted body is in `apps/admin/src/pages/moderation/moderationShared.tsx:160` across a JSX line break. "Choose a area first." and "Enter 1 to 1440." are built from templates in code (`Choose a ${label} first.`, `Enter {min} to {max}.`), and the shot's words were kept.
3. **Overlap.** Every new frame and label (70 nodes) against every other visible top-level node: 0 clashes after the fix above (the five result frames were placed on free slots and had 0 clashes first time).
4. **"Retry".** No visible text in the 35 frames contains "Retry".

Figma versions saved: "A32-G run 3 family 7 (errors)", "A32-G run 3 family 8 (errors)", "A32-G run 3 family 9 (errors, part)", "A32-G run 3 family 9 (errors, result frames)".

## Ledger

`docs/figma-a32g-ledger.tsv`: 252 rows, six columns. **151 drawn** (116 + 35), **1 same as**, **5 skipped**, **95 not reached** (131 − 35 − 1). Earlier-run rows were not rewritten.

## Not matched or not checked

- No browser run, no test, no build; Figma only. Nothing deployed.
- Four frames were not measured band by band (rule only, above); three bottom spacings were set by arithmetic after a measurement and not re-measured (review document error, queue not vetted, queue not allowed).
- Shots were compared at 1280 against frames at 1440, so widths and wrapping were not compared; heights and vertical offsets were, within 2 px, except where listed.
- The goal minute error text exists only in the sweep test, not in admin code (API wording); the frame uses the shot's words.
- The old frames for the five result error states were not compared one by one (older Match frames in the `Admin Tournaments / …` sections).
- Older Progression, Schedule, Standings and age-proof frames were not compared one by one (above).
- The Decision Log table in the Build Plan docx is not edited here; the register section is the record (as from #860 on).
