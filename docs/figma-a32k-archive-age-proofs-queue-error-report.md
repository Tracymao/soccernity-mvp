# A32-K: archive the stale Age proofs queue error frame

Figma only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Branch `claude/inspiring-darwin-cerlyc` (the brief names `figma/a32k-archive-age-proofs-queue-error`; the harness requires a `claude/...` branch). No code changed. No test, build or e2e run.

## Result in one line

`7827:174795` re-checked, all checks passed, then renamed to `ARCHIVED — …` and hidden. Nothing failed.

## Numbers seen

- `main` at `06b0c52` (PR #1389, A32-J) when I started, fetched first. I took #976 / Section 517 then. PR #1390 (Log Book fifth correction) merged first and took those, so I merged `main` (`2c8ac67`) and renumbered.
- Highest on `main` now: **Decision Log #976, register Section 517** (Log Book fifth correction). Before that #975 / Section 516 (A32-J).
- Numbers taken: **Decision Log #977, register Section 518, no B-number.**

## Re-check of `7827:174795` (before archiving)

| check | result |
|---|---|
| exists, plain frame | yes, `FRAME` "Admin Tournaments / Age proofs — Queue, error", 1440 x 1184 at x 3300, y 5416, 3 children, 157 descendants. Child of the section `7820:169720` "TOURNAMENT (phase 3)" (index 145), not a top-level node. |
| prototype link out | none: 0 reactions on the frame and on every descendant |
| prototype link in | none: all 5,146 top-level nodes of page `0:1` scanned, every descendant included, checked against the frame id and all 157 descendant ids: **0 hits, 0 errors in the final run** (423 + 469 + 343 + 652 + 647 + 198 + 238 + 383 + 145 + 494 + 266 + 436 + 352 + 313 + 10 nodes with reactions looked at) |
| component inside | 0 `COMPONENT` / `COMPONENT_SET`, so no instance can have its main component inside it (the frame holds 3 instances of components that live elsewhere) |
| repo reference | none: `7827:174795` and `7827-174795` searched under `apps`, `services`, `packages` (not `docs`, `node_modules`, `dist`), no hits |
| new frame `8464:281344` | exists, `FRAME` "Admin — Tournaments — Age proofs queue — Load error (A32-G)", visible, top level (index 4914), 1440 x 1040. |
| same state | yes. Both screenshots show the Age proofs queue with the callout "We couldn’t load the age proofs." and a "Try again" button. The new frame is the current design (one Tournament filter, "Super admin" user); the old one is the earlier draft (Tournament and Team filters, "Moderator"). |

Link scan chunks (top-level index ranges): 0-400, 400-800, 800-1200, 1200-1600, 1600-2000, 2000-2200, 2200-2400, 2400-2800, 2800-3200, 3200-3400, 3400-3600, 3600-4000, 4000-4400, 4400-4800, 4800-5146. Two first-try chunks (2000-2400 and 3200-3600) failed with an opaque error; neither was counted as a pass. I split each into two 200-node chunks and re-ran them; all four finished with 0 hits and 0 errors. The whole range 0 to 5146 is covered by chunks that completed.

## The rename

Old name: `Admin Tournaments / Age proofs — Queue, error`

New name: `ARCHIVED — Admin Tournaments / Age proofs — Queue, error (superseded by Admin — Tournaments — Age proofs queue — Load error (A32-G))`

Set hidden. Nothing else was changed.

## Standing check

| | before | after |
|---|---|---|
| hash (`7230:71662` filtered out, first 2027 ids, joined with no separator, djb2-xor from 5381) | 3527024778 | **3527024778** |
| top-level count | 5146 | **5146** |
| queue `5794:8710` | 1100 x 620 | 1100 x 620 |

## The archived frame, after

Hidden; name starts `ARCHIVED — ` and ends `)`; same id `7827:174795`, size 1440 x 1184, position x 3300 / y 5416, 3 children, parent `7820:169720`, index 145 in the parent (all as before).

## Other frames

- `8464:281344` (A32-G): unchanged, visible, 1440 x 1040, x 189760, y 11400, index 4914.
- The three frames kept on purpose are visible and untouched: `8196:4479` (1440 x 1473, index 4510), `7564:113245` (1440 x 1424, index 9 in `7562:112042`), `7564:112958` (1440 x 2201, index 8 in `7562:112042`).
- Figma version saved: `A32-K archive age proofs queue error` (version id `2435440362257585348`).

## Did not pass / notes

- Nothing failed.
- This was the last stale older frame on the founder's 2026-12-21 list (A32-I archived `7565:115489`; A32-K archives `7827:174795`).
- Observation only, not changed (brief says touch nothing else): in the A32-G frame `8464:281344` the callout text sits near the top of its box next to a red bar, while the old frame drew a red icon with the text vertically centred. If that is not intended, it is a separate Figma round.
