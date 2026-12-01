# R122 report: Figma sync, Competition umbrella (IN PROGRESS, preflight only)

Status: preflight complete, no frames drawn yet. Branch `figma/competition-sync`.

## 1. Baseline BEFORE any change (file weZWWqggy9j13eX8bhFgs6, page 0:1)

| Check | Value |
|---|---|
| Top-level count | 2,345 |
| Filtered count (excluding 7230:71662) | 2,344 |
| djb2-xor, first 2,027 filtered ids | 1857274486 (matches the last recorded value in docs/figma-talents-slate-report.md) |
| Highest occupied y (bottom of page) | 493,254 |

New baseline (after): TO BE RECORDED.

## 2. Findings that differ from the R122 brief

1. Item 7 (Leaderboard Competition tab, "redraw in place 5564:7561 / 5565:7623"): both frames are already
   ARCHIVED and hidden. A full replacement set already exists: 15 desktop and 15 mobile frames named
   "Leaderboard — Competition (real data) · ..." (ids 7542:105614 to 7543:109510), plus note frames
   7544:109155 and 7544:109156. Still to do: verify them against shipped code, not redraw.
2. Item 2 (Results): 14 "Competition detail — Results · ..." frames already exist (7544:107082 to 7544:109104)
   with a note frame 7544:109158. Still to do: verify against code; draw the non-Results detail states.
3. Item 10: "Admin — Create Competition" (5566:8033) and "Admin — Competition Created (Success)" (5569:7813)
   are still visible August frames; these do need the redraw and archive.
4. Not yet found in the file: Competitions list, Predict, Enter, Vote, Rules modal, notification rows,
   and the admin list/manage frames. These are the genuine drawing gaps.

(Remaining sections of the report are written as the work lands.)
