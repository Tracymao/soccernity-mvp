# A32-G close-out: the admin Figma gap is closed

Date: 2026-12-21. Decision Log #968, register Section 509. Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma only; no code changed in any of the six runs.

## Verdict

Every one of the 252 admin web-state shots in `docs/screens/web-states-sweep-3` has been dealt with, and none is left `not reached`. **245 are drawn** (37 by A32-E, Decision Log #959, and 208 frames by runs 1 to 6 of this job), **1 is `same as`** another drawn frame, and **6 are skipped** for a stated reason. The record is `docs/figma-a32g-ledger.tsv` (one row per shot: shot file, family, status, frame id, note, older stale frame ids). Each run has its own report, `docs/figma-a32g-run-1-report.md` to `docs/figma-a32g-run-6-report.md`.

The claim is limited to what the ledger says: a frame exists on page `0:1` for the state in the shot, built from the file's own frames, and was compared with the shot. It is not a claim that every frame is pixel-equal to its shot (see "What is not matched" below).

## The six runs

| run | what it did | frames drawn | rows drawn after | same as | skipped | not reached | top-level count before to after | Decision Log / register | pull request |
|---|---|---|---|---|---|---|---|---|---|
| 1 | dialogs and confirms, all nine families; 12 Competition "Retry" texts changed to "Try again" | 39 | 76 | 0 | 5 | 171 | 4728 to 4806 | #961 / 502 | #1374 |
| 2 | error and validation, families 1 to 6 | 40 | 116 | 0 | 5 | 131 | 4806 to 4886 | #963 / 504 | #1377 |
| 3 | error and validation, families 7 to 9 (step done) | 35 | 151 | 1 | 5 | 95 | 4886 to 4956 | #965 / 506 | #1379 |
| 4 | empty and loading, all nine families (step done) | 37 | 188 | 1 | 5 | 58 | 4956 to 5030 | #966 / 507 | #1380 |
| 5 | everything else, families 1 to 7 | 42 | 230 | 1 | 6 | 15 | 5030 to 5114 | #967 / 508 | #1381 |
| 6 | everything else, families 8 and 9 (step done) | 15 | 245 | 1 | 6 | 0 | 5114 to 5144 | #968 / 509 | this pull request |

The runs had a cap of 45 frames each (labels not counted); the largest was 42. Frames drawn: 39 + 40 + 35 + 37 + 42 + 15 = **208**; with the 37 rows A32-E had already drawn, 245 rows. Each frame has a `Label — <frame name>` text node 48 px above it, so the page grew by 416 top-level nodes (4728 to 5144).

## Ledger counts, by family

| family | shots | drawn | same as | skipped |
|---|---|---|---|---|
| 1 Users | 18 | 18 | 0 | 0 |
| 2 Categories | 16 | 16 | 0 | 0 |
| 3 Competitions | 23 | 23 | 0 | 0 |
| 4 Create tournament and settings | 16 | 16 | 0 | 0 |
| 5 Tournament detail | 43 | 43 | 0 | 0 |
| 6 Entries and entry players | 24 | 23 | 0 | 1 |
| 7 Schedule, standings, progression, stage settings | 47 | 45 | 0 | 2 |
| 8 Age proofs | 36 | 32 | 1 | 3 |
| 9 Matches | 29 | 29 | 0 | 0 |
| **all** | **252** | **245** | **1** | **6** |

## `same as` and `skipped` (7 rows, none is a hole)

Allowed skip reasons were: 1 native browser control only, 2 spinner-only busy button (map `same as`), 3 byte-identical copy by sha256. The limit was 10 skip rows; 6 are used.

| shot | status | reason and where the state is drawn |
|---|---|---|
| `admin-age-proofs-queue-editor-no-access` | same as | same text, card and shell as `admin-age-proofs-queue-forbidden`; frame `8464:281497` (run 3) |
| `admin-tournament-entries-reject-error` | skipped | reason 3, byte-identical to `admin-tournament-entries-approve-refused`; drawn, frame `8441:280034` |
| `admin-stage-settings-editable` | skipped | reason 3, byte-identical to `admin-tournament-detail-open-registration-open`; drawn, frame `8385:270731` |
| `admin-stage-settings-seeding-options` | skipped | reason 1, the browser's own option list of the Seeding select open over the Open tournament page; nothing of ours to draw |
| `admin-age-proof-review-editor-no-access` | skipped | reason 3, byte-identical to `admin-age-proofs-queue-editor-no-access`, which is the `same as` row above (frame `8464:281497`) |
| `admin-age-proof-review-forbidden` | skipped | reason 3, byte-identical to `admin-age-proofs-queue-forbidden`; drawn, frame `8464:281497` |
| `admin-age-proof-set-aside-not-vetted` | skipped | reason 3, byte-identical to `admin-age-proof-review-not-vetted`; drawn, frame `8465:282846` |

The notes on four of the reason 3 rows say "the twin shot is not reached in this ledger". That was true when they were written (runs 1 and 2); every twin is drawn now. The rows were not rewritten (earlier-run rows are corrected only for a named mistake; this is stale wording, not a mistake in the status).

## Older stale frames (not touched)

Fourteen ledger rows name an older frame that shows the same page in an out-of-date state. The older frames were not edited, archived, moved or deleted by any run; the founder decides what to do with them.

| ledger row (shot) | older frame |
|---|---|
| `admin-competition-create-error` | `7565:115489` |
| `admin-competition-create-no-access` | `7565:115669` |
| `admin-competition-manage-close-error` | `7564:113245` |
| `admin-competition-manage-open-error` | `7564:112958` |
| `admin-competition-manage-not-found` | `8199:2603` |
| `admin-stage-settings-field-error` | `8196:2249` |
| `admin-stage-settings-saving` | `8196:2810` |
| `admin-stage-settings-refused` | `8196:3921` |
| `admin-stage-settings-saved` | `8196:3365` |
| `admin-stage-settings-seeding-options` | `8196:4479` |
| `admin-stage-settings-tiebreak-all-options` | `8196:5043` |
| `admin-stage-settings-tiebreak-default-off` | `8196:5645` |
| `admin-stage-settings-locked` | `7853:180804` |
| `admin-age-proofs-queue-error` | `7827:174795` |

Also on the page and also untouched: Stage settings `8196:1694` (Editable), which shows the state of a skipped row but was not listed against it; the documentation frames `6278:16383`, `6459:18580`, `6962:45997`; the legacy banner group `7880:201030`; and every ARCHIVED frame (among them the player-side "Tournament players / Player — Age proof" frames, which are another page of the product). Run 6's name search found no older twin of any of its 15 states. The older frames were never compared one by one.

## Standing checks, all runs

| check | value | held at the end of every run |
|---|---|---|
| Hash (first 2027 ids after removing `7230:71662`, djb2-xor) | 3527024778 | yes (before and after, six runs) |
| Queue frame `5794:8710` | 1100 x 620 | yes |
| Nothing older deleted, archived, grouped or reordered | | yes (the hash is the check) |
| Text under 12 px in new frames and labels | 0 | yes |
| Overlap of new nodes with older visible top-level nodes and with each other | 0 clashes | yes |
| "Retry" in new frames | none; load errors say "Try again" | yes |
| New nodes are the last top-level nodes, labels after frames, 48 px above | | yes |
| New colour | none; every fill and stroke is cloned from an existing frame (green `#7BB929`, navy `#282E65` and their derived tints) | yes |
| Uppercase labels, `[COPY PENDING LEGAL REVIEW]` tags | left as the code has them | yes |

Desktop 1440 only; no tablet frames. Disabled controls are navy on grey with no opacity. Error text is navy; green and red are never text.

## What is not matched or not checked

- **Not pixel-equal.** The shots are 1280 wide and the frames 1440, so widths, wrapping and the reflow of the 3-column form grids to 4 columns are not matched. The shell template is 1184 high where shots are shorter. Native control chrome (select chevrons, the date icon, the browser's blue checked box and radio, textarea handles) is drawn in the file's own style. The shell profile name is the file's.
- **Comparison depth.** Per the run reports, frames were `measured` (ink bands compared against the shot) or `rule only` (built by the same steps as a measured neighbour and compared side by side). The summary line of each run report gives its own `opened both`, `measured` and `rule only` counts (for example run 5: 42, 41, 1; run 6: 15, 5, 10). The words overlap, so the counts are not added here.
- **Known differences** that were repeated in every report (title glyph 1 to 2 px low, 1 px header offset on detail pages, disabled buttons navy on grey instead of faded) are not closed.
- **No browser run, no test, no build** in any run; the shots in the folder are the only evidence of what the pages look like, and they were not re-taken.
- **The Decision Log table in the Build Plan docx** is not edited by any of these runs; the register sections are the record, as from #860 on.
- **Strings.** Each report lists the strings checked against `apps/admin/src`; strings built from a template or typed as sample data are named there and were not matched one to one.
- **No Figma-to-code was run.** The frames are a design record of the states, not a build order; the Figma to code step still applies only to frames a design agent marks complete.

## For the founder

1. Review and merge the run 6 pull request; promotions to `staging` and `production` are yours, as always.
2. Decide what happens to the 14 stale older frames above (leave, archive, or delete); no run did anything to them.
3. If the Build Plan docx Decision Log is to be brought up to date, #961, #963, #965, #966, #967 and #968 are the A32-G rows (the register has them in Section 7).
4. No further A32-G run is needed: the ledger has no row left to draw.
