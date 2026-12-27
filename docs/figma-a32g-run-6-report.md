# A32-G run 6: admin states drawn, everything else step finished, families 8 and 9 done (Figma report)

Date: 2026-12-21. Decision Log #968, register Section 509. Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. No code changed. One builder; no open pull request when the run started. Branch note: the brief names `figma/a32g-close-out-admin-states-6`; this session's harness requires `claude/happy-albattani-qd4vlf`, the same call as runs 1 to 5. Pull request into `main`, not merged by the agent.

## Summary line

run 6; frames drawn 15 (cap 45); rows drawn 245 of 252 (230 before this run + 15 by this run); same as 1; skipped 6; not reached 0; hash before/after 3527024778 / 3527024778; count before/after 5114 / 5144 (5114 + 15 frames + 15 label nodes); opened both 15; measured 5; rule only 10

Ledger words: `opened both` = the shot and the frame were both looked at; `measured` = also compared by ink bands against the shot, and every band lines up (0 to 2 px); `rule only` = built by the same steps as a measured neighbour (a clone of an earlier A32-E or A32-G base frame) and compared side by side and by frame height, not band by band. The 10 `rule only` frames were also run through the band tool, but the bands do not line up one for one (the 1280 shot against the 1440 frame reflows the grids and wraps the heading), so the band numbers are not claimed.

## Where the run stopped

This run did the **last 15 rows of the everything else step**: family 8 (Age proofs, 7 rows) and family 9 (Matches, 8 rows), both in full. 15 frames are drawn, well under the cap of 45, and no row was skipped or mapped `same as`. **Not finished: nothing.** The ledger has no `not reached` row left (252 rows: 245 drawn, 1 same as, 6 skipped). The closing document is `docs/figma-a32g-closeout.md`.

## Dev numbers seen

Fetched `main` at the start and again before the pull request: `7d58077` (merge of PR #1381, A32-G run 5). Highest Decision Log number **#967**, highest register section **508**. This run takes **#968 / Section 509**. `main` had not moved when this was written.

## Job 0

Done in run 1 (12 Competition web frames changed to "Try again"). Nothing to do this run.

## Frames drawn

All frames are named `Admin — <Page> — <State> (A32-G)`, sit on page `0:1` in free slots of the rows used by earlier runs (Age proofs y 11400, Matches y 13200), and each has a `Label — <frame name>` text node 48 px above it.

### Family 8 Age proofs: 7 frames

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8533:293750` | `8533:293949` | Admin — Tournaments — Age proof review — Legacy PDF (A32-G) | 1440x1108 | 206160,11400 | `admin-age-proof-review-legacy-pdf-after-1280.png` | opened both; rule only |
| `8533:293950` | `8533:294145` | Admin — Tournaments — Age proof review — No account details (A32-G) | 1440x1108 | 207800,11400 | `admin-age-proof-review-no-account-details-after-1280.png` | opened both; rule only |
| `8533:294146` | `8533:294355` | Admin — Tournaments — Age proof review — Reject panel (A32-G) | 1440x1346 | 209440,11400 | `admin-age-proof-review-reject-panel-after-1280.png` | opened both; rule only |
| `8533:294356` | `8533:294565` | Admin — Tournaments — Age proof review — Reject, reason and note (A32-G) | 1440x1346 | 211080,11400 | `admin-age-proof-review-reject-reason-note-after-1280.png` | opened both; rule only |
| `8533:294566` | `8533:294768` | Admin — Tournaments — Age proof review — Set aside, done (A32-G) | 1440x1108 | 212720,11400 | `admin-age-proof-set-aside-done-after-1280.png` | opened both; rule only |
| `8534:294375` | `8534:294601` | Admin — Tournaments — Age proofs queue — Filtered by tournament (A32-G) | 1440x1184 | 214360,11400 | `admin-age-proofs-queue-filtered-after-1280.png` | opened both; measured |
| `8534:294602` | `8534:294830` | Admin — Tournaments — Age proofs queue — Load more (A32-G) | 1440x1184 | 216000,11400 | `admin-age-proofs-queue-load-more-after-1280.png` | opened both; measured |

Built from the Review — Opened frame (`8371:267267`, five frames), the Rejecting frame (`8492:287977`, two frames) and the Queue — Populated frame (`8370:267142`, two frames).

### Family 9 Matches: 8 frames

| frame | label | name | size | position (x,y) | shot | ledger word |
|---|---|---|---|---|---|---|
| `8535:294625` | `8535:294847` | Admin — Tournaments — Match add — Tournament finished (A32-G) | 1440x1104 | 201240,13200 | `admin-match-add-finished-after-1280.png` | opened both; rule only |
| `8535:294848` | `8535:295071` | Admin — Tournaments — Match add — Knockout slots (A32-G) | 1440x1096 | 202880,13200 | `admin-match-add-knockout-slots-after-1280.png` | opened both; measured |
| `8535:295072` | `8535:295276` | Admin — Tournaments — Match edit — Has a result (A32-G) | 1440x1040 | 204520,13200 | `admin-match-edit-has-result-after-1280.png` | opened both; measured |
| `8535:295277` | `8535:295487` | Admin — Tournaments — Match edit — Waiting slots (A32-G) | 1440x1044 | 206160,13200 | `admin-match-edit-slots-after-1280.png` | opened both; measured |
| `8537:295125` | `8537:295374` | Admin — Tournaments — Match result — Enter, penalties (A32-G) | 1440x1515 | 207800,13200 | `admin-result-enter-penalties-after-1280.png` | opened both; rule only |
| `8537:295375` | `8537:295724` | Admin — Tournaments — Match result — Enter, scorers (A32-G) | 1440x1859 | 209440,13200 | `admin-result-enter-scorers-after-1280.png` | opened both; rule only |
| `8537:295725` | `8537:295962` | Admin — Tournaments — Match result — Enter, walkover (A32-G) | 1440x1405 | 211080,13200 | `admin-result-enter-walkover-after-1280.png` | opened both; rule only |
| `8537:295963` | `8537:296215` | Admin — Tournaments — Match view — Result entered (A32-G) | 1440x1196 | 212720,13200 | `admin-result-entered-view-after-1280.png` | opened both; rule only |

Built from the Match add — Form filled frame (`8375:267392`, two frames), the Match edit — Populated frame (`8377:267642`, two frames), the penalties-level error frame (`8475:283857`), the Enter, played frame (`8378:267767`, two frames) and the walkover error frame (`8469:283335`).

## `same as` and `skipped`

- **`same as`:** no new row. Run 3's one row (`admin-age-proofs-queue-editor-no-access`) is unchanged.
- **`skipped`:** no new row. Total skip rows stay at 6 (limit 10). None of the 15 shots is byte-identical to any other shot in the folder (sha256 over all 252 shots: each of the 15 hashes occurs once), and none is a native browser control only: the date field shows the browser's own placeholder text, but the page around it is a full state.

## Older frames found stale (ledger column `stale old frame ids`)

None new. A name search of the older top-level frames on page `0:1` for Age proof, Match add, Match edit, Match result, Walkover, Scorer and Enter the result found no older twin of the 15 states drawn. The frames it found are the player-side "Tournament players / Player — Age proof" frames (all ARCHIVED), three older "Admin Tournaments / Match" frames for other states (`8203:3604` Refused, `8203:3922` Error network, `8203:4240` Contact shown, phone not recorded) and unrelated Leaderboard and Profile frames. None is claimed or edited. Column 6 is empty for the 15 rows.

## Differences not closed (new kinds only)

Known, not repeated: the title glyph 1 to 2 px low, the 1 px header offset on detail pages, the shell profile name, native control chrome (select chevrons, date icon, textarea offset, the shot's blue checked box and radio drawn navy), 1280 shots against 1440 frames (widths, wrapping, 4-column reflow of the 3-column grids), the shell template 1184 high against shorter shots, disabled buttons drawn navy on grey not faded, the Reject panel frame 1346 high against 1368, the Age proof document placeholder (striped in the file, plaid in the shot).

New this run:

- **Legacy PDF message.** The document panel shows the message in 13 px text, left aligned with the panel's 16 px padding, as the shot shows; the panel is the Document panel of the Document error frame with its Try again button removed. The Approve button is disabled (navy on grey).
- **Set aside, done.** The notice is built from the Field error banner (green wash) without the left bar, full width, with "Open the record" Semi Bold and underlined. The page keeps no Decision actions, divider or Set aside block. The frame is 1108 high against 1051 in the shot (shell template).
- **Reject panel selects and note.** The select and note text are navy, as in the shot, not the grey of the Rejecting base. The note box is empty on the Reject panel frame. The shot's resize handle on the textarea is native chrome and not drawn.
- **Disabled fields (Match add, tournament finished).** All selects, inputs, the date field and the checkbox use the same disabled style as the buttons (navy on grey, no opacity, no stroke). The shot draws them paler. The calendar icon on the disabled date field is removed, as in the shot. Cancel stays enabled, as in the shot.
- **Checked checkbox and selected radio.** The file had no checked checkbox. Drawn as the unchecked box filled navy with a white 2 px tick (Knockout slots, Waiting slots, one Own goal row). The selected walkover radio is the unselected ring with a 10 px navy dot. The shot draws both in the browser's blue.
- **Waiting slots.** Each Home and Away fieldset grows from 78 to 153 high: the select, a text input (clone of the Ground input) and the 12 px hint "Shown until a team is placed here. Up to 80 characters." (clone of the Stage note text). The Stage select on Knockout slots fills the whole row, as in the shot.
- **Match add and edit grids.** The six-field grid is 4 + 2 columns at 1440 against 3 + 3 in the shot, so the frame heights are 1104, 1096 and 1044 against 1108, 1100 and 1048 (Has a result equals 1040).
- **Penalties.** The red error outline on the Millside United penalties box and the error line of the base frame are removed; the shot shows a plain box and the hint "This match needs a winner. Penalties can’t be level."
- **Scorers.** Five goal rows, cloned from the Away goals over score frame, with the hairline above rows 2 to 5 (none above row 1, none below row 5), as in the shot. The selects are wider at 1440 (the shot's are about 315 px at 1280); the order of the fields is the same.
- **Walkover.** Facts changed to "Group stage · North" and "Group A · Round 1" and the error line removed; the hint sits under the second radio, as in the shot.
- **Result entered view.** The four actions are 44 px high (clones of the Review page's Approve and Reject buttons), as in the shot. The Result row is "2 – 1" in Semi Bold.
- **Frame heights.** Penalties 1515, Scorers 1859, Walkover 1405 and Result entered 1196 equal their shots; Queue filtered and Load more are 1184 against 1040 and 1074 (shell template).
- **Count.** No correction this run. The tail listing was checked at the end of each family and again at the end: 30 nodes (15 frames, 15 labels), nothing stray.

## Standing checks

| check | before | after |
|---|---|---|
| Hash (first 2027 ids after removing `7230:71662`, djb2-xor) | 3527024778 | **3527024778** |
| Top-level count | 5114 | **5144** (5114 + 15 frames + 15 labels) |
| Queue `5794:8710` | 1100 x 620 | **1100 x 620** |

1. **Small text.** All 15 frames scanned (every text node, `fontSize`) and the 15 label nodes: 883 texts in the frames, 0 under 12, no mixed sizes; labels all 18 px.
2. **String check.** The strings this run wrote or changed were checked against the non-test source in `apps/admin/src`. In admin code: the legacy PDF message, "Set aside. The file is kept and the proof is marked rejected.", "Open the record", "The document is no longer available.", "Not on record", "Not set", "Unnamed player", "Reject this age proof", "Reject age proof", "Only staff see this note. {n} / 200", "Document is unreadable", "Other", "Load more", "Removed", "This tournament is finished" and its second line, "This match must have a winner (a level score needs penalties)", "Choose…", "Waiting for a result…", "Shown until a team is placed here. Up to 80 characters.", "This match has a result. The API refuses a change to its teams; the time and ground can still be edited where it allows.", "Result in", "Correct result", "Confirm result", "Edit", "Result entered", "Not named", "Own goal", "Add a scorer", "Credit each goal ...", "Winner of the walkover", "A walkover takes only the winning team: ...". Built from a template or typed as data: "2 waiting" and "6 waiting so far" (code: `{n} waiting{" so far"}`), "Unpublish" (code: `Unpublish` or `Publish`), "2 – 1" (code: `{home} – {away}`), "Winner of match 1" and "Winner of match 2" (typed slot text; the code's placeholder is "Winner of match 3"), the names, dates, grounds and scores (sample data), and "mm/dd/yyyy, --:-- --" (the browser's own placeholder).
3. **Overlap.** Every new frame and label (30 nodes) against every older visible top-level node in three chunks of about 1,700 nodes, and the 30 against each other: 0 clashes.
4. **"Retry".** No visible text in the 15 frames contains "Retry". Load errors elsewhere keep "Try again".
5. **Order.** The 30 new nodes are the last 30 top-level nodes, each label named `Label — <frame name>` and 48 px above its frame, labels after their frames.

Figma versions saved: "A32-G run 6 family 8 (everything else)" and "A32-G run 6 family 9 (everything else)".

## Ledger

`docs/figma-a32g-ledger.tsv`: 252 rows, six columns. **245 drawn** (230 + 15), **1 same as**, **6 skipped**, **0 not reached**. Earlier-run rows were not rewritten.

## Not matched or not checked

- No browser run, no test, no build; Figma only. Nothing deployed.
- Ten of the 15 frames (the five Age proof review frames, Match add finished and the four Match result frames) were compared side by side and by frame height only; the ink bands do not line up one for one against the 1280 shots (wrapped headings, 4-column grids, the Team sheets columns). Where the heights are equal (Legacy PDF, No account details, penalties, scorers, walkover, result entered) that is stated above.
- The scorers frame has the five rows' values from the shot; the select widths are the file's, wider than the shot's.
- Shots were compared at 1280 against frames at 1440, so widths and wrapping were not compared.
- The older frames were not compared one by one (above).
- The Decision Log table in the Build Plan docx is not edited here; the register section is the record (as from #860 on).
