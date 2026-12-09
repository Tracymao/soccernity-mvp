# Duplicate Decision Log numbers #834 and #841 (A14-C, Decision Log #852, register Section 389)

Branch `docs/decision-log-duplicates-834-841`. Docs only, plus one comment line in a CSS file. The Build Plan docx and the Inventor's Log Book were not touched. Pull request not merged.

## Scan (Decision Log numbers from 800)

Method: for each register section, the first bullet names the Decision Log number the section owns; each `docs/*-report.md` header names its own; the status log line for the work names it. A number counts as duplicated when two different register sections own it.

| Decision Log # | Attached to | Result |
|---|---|---|
| #834 | A12-M1 (Section 371, `sprint-6/web-motion-layer`) and A12-M2 (Section 372, `figma/web-motion-spec`) | duplicate, fixed |
| #841 | A12-D5 (Section 379, `figma/web-contest-competition`) and A12-D3 (Section 380, `figma/web-profile-edit-dialogs`, B-438) | duplicate, fixed |
| #800 to #833, #835 to #840 | one section each | none |

Register section numbers: 1 to 380 unique, no duplicate. B-4xx row ids: 39 ids, none repeated. (B-001 to B-282 each appear in two tables on purpose, the gap table and the resolution table; that is older than this pass and outside the B-4xx scope.)

Section-number mismatch found: the status log said A12-M1 was Section 372; the register (371), the M1 report (371) and the M2 report (372) agree, so the status log line was wrong.

## Which one keeps the number (git history, `main`)

- #834: `sprint-6/web-motion-layer` merged at f996c7a8 (PR 1192, 19:41 UTC) before `figma/web-motion-spec` (5299fbe9, 19:46). A12-M1 keeps #834.
- #841: `figma/web-contest-competition` merged at cd2d1263 (PR 1194, 21:58 UTC) before `figma/web-profile-edit-dialogs` (64a9e97b, 22:08). A12-D5 keeps #841.

## New numbers

`main` now holds #842 to #849 (A13 and A14 merged while this pass was open; highest register section 388), so #850 and #851 are the first free numbers: A12-M2 takes #850, A12-D3 takes #851. This pass was first numbered #848 and Section 387; A14-B took both on `main`, so it is #852 and Section 389.

## Files changed

| File | Change |
|---|---|
| `docs/build-register.md` | Section 372 (A12-M2): #834 to #850. Line 27 counter chain (A12-D3 clause): #841 to #851. Row B-438: #841 to #851 (both places). Decision Log table row for A12-D3: #841 to #851 (row id and "supersedes no entry"). Section 380 (A12-D3): #841 to #851 (three places). New Section 389 for this pass. |
| `docs/project-status-log.md` | A12-M1 line: Section 372 to 371. A12-M2 line: #834 to #850. A12-D3 line: #841 to #851. New line for this pass. |
| `docs/figma-web-motion-spec-report.md` | Header and line 49: #834 to #850 (Section 372 unchanged). |
| `docs/figma-web-profile-edit-dialogs-report.md` | Header: #841 to #851. |
| `apps/web/src/styles/viewTransitions.css` | Comment only, line 2: "Section 370" to "Section 371" (A12-M1 keeps #834). |
| `docs/decision-log-duplicates-834-841-report.md` | This report. |

Left alone on purpose: every other `#834` / `#841` citation belongs to the work that keeps the number (A12-M1 lines, `docs/web-motion-layer-report.md`, A12-D5 lines, `docs/figma-web-contest-competition-report.md`), or is a history note ("first used #834", "were taken on `main`", in the D5, public-pages and register Section 377 text). `#834` in the copy-pass lines of the register and `docs/copy-pass-records-report.md` is a GitHub PR number, not a Decision Log number. No ambiguous code comments: `apps`, `services` and `packages` hold one hit, A12-M1's.

## Final check

Script output after the changes (Decision Log numbers from 800, register sections, B-4xx ids): no Decision Log number owned by two sections, no duplicate register section number, no duplicate B-4xx id. The repo has no `check_version_consistency.py` or docs lint, so no other check was run and no tests were run.
