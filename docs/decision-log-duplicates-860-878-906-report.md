# Duplicate Decision Log numbers #860, #878 and #906 (Decision Log #964, register Section 505)

Branch `docs/decision-log-duplicates-860-878-906`, from `origin/main` `688455e6349cbd2bebc16413b087121df1b5e3ca` (merge of PR 1377, 2026-12-21). Docs only: the register, the status log, the Build Plan docx (`word/document.xml` alone) and this report. **No code file changed, not even a comment**, so no test, `tsc` or eslint run was needed or made. The pull request is not merged.

**One result differs from the brief.** The brief expected TRN-4O1 or Settings > Accessibility to move to a new number for #878. The git history shows TRN-4O1 never took #878: it is #871 everywhere except one heading and bullet that a merge rewrote by accident. It goes back to #871, so no new number was needed and the reserved #965 is unused (case 3).

## 1. Handshake

1. `git fetch origin`; `origin/main` is `688455e6349cbd2bebc16413b087121df1b5e3ca`. The clone was shallow; I ran `git fetch --unshallow` (3,483 commits) to read the history.
2. Open pull requests (`gh api repos/Tracymao/soccernity-mvp/pulls?state=open`): none. Nothing clashes with the Build Plan docx, register Section 7 or the status log.
3. Numbers taken: Decision Log **#964**, register **Section 505**, no B-ID. `main` held #963 / Section 504 (A32-G run 2). I reserved **#965** for the moved #878 holder; it is not used (case 3), so #965 stays free and leaves no gap. #872 untouched.
4. Read: `docs/decision-log-docx-catch-up-report.md` section 3, `docs/decision-log-duplicates-834-841-report.md`, register Sections 393, 398, 413, 418, 443, 447 (and 394, 396, 422 where they cite these numbers).

## 2. The four cases, from the git history

### Case 1: #860 / #855 (A15 moves to #855)

- A15 (branch `docs/status-log-leftovers`) was first #854 / Section 392, then renumbered to **#855 / Section 393** in `a69dc0c5` ("Merge main; renumber this pass to Decision Log #855, Section 393") and merged as PR 1216 at 2026-12-09 10:12:07.
- TRN-4L2 (PR 1219, merged 12:08) renumbered itself to #860 / Section 398 in merge `5f8249af` (11:36). That merge replaced #855 by #860 (and Section 393 by 398) across the register and status log, which also rewrote A15's lines. `git blame` on every line below gives `5f8249af`; the main-side parent (`5f8249af^2`) has #855 / 393 in each of them. All five were put back to what `main` said before that merge.
- #855 is used nowhere else as a Decision Log number. The other `#855` hits are PR numbers (`docs/copy-pass-records-report.md` and a copy-pass paragraph in the register that says "PR #855 cleared the last 13 mentions") and TRN-4L2's own history note "first numbered #855".
- TRN-4L2 keeps #860 (Section 398, Section 7 row, Word row, its report).

### Case 2: #906 (the Bants profile card line is #902)

- A20-B (Section 447, branch `figma/a11y-admin-rails-finish`) keeps #906. Its report, status log line and Section 447 agree.
- The status log line for the Bants profile card (branch `claude/charming-noether-kwdvuy`) said "Decision Log #906, register Section 447". Section 443, `docs/bants-profile-card-report.md`, the Section 7 row #902 and the comment in `apps/web/src/pages/banter/BantsProfileCard.tsx` all say #902 / 443. Fixed that one line. Other places that cite the card (`docs/figma-web-muted-editprofile-bants-report.md`, Sections 443 and 450, `docs/create-profile-club-picker-report.md`, `docs/figma-web-a20-leftovers-finish-report.md`) already use #902 or none: nothing else to change.

### Case 3: #878 (Settings > Accessibility keeps it; TRN-4O1 is #871)

How I decided: the commits that introduced each number.

| Work | First number in its own commit | Commit |
|---|---|---|
| TRN-4O1 (`claude/tender-edison-uqksmf`) | #870 / Section 412 | `8badb88d`, 2026-12-10 02:43 |
| Accessibility (`sprint-6/web-accessibility-preferences`) | #871 / Section 412 | `f92018bb`, 2026-12-10 02:51 |
| TRN-4O1 after merging `main` | **#871 / Section 413** | merge `bd0ea539` (PR 1241), 15:30 (the main-side parent shows it) |
| Accessibility after merging `main` | **#878 / Section 418**, on purpose ("renumber to Decision Log #878 and register Section 418") | merge `b6e59aa7`, 15:32 |

- Accessibility took #878 deliberately, two minutes after TRN-4O1 had settled on #871. Its report, its status log line, the register Section 418, `docs/web-remove-sample-content-report.md` ("A16-A took #878 and 418") and its comments in `apps/web` all say #878.
- TRN-4O1 never took #878. The same merge `b6e59aa7` replaced `#871` by `#878` across the register, so Section 413's heading and first bullet were rewritten by accident (`git blame` on both lines gives `b6e59aa7`; the main-side parent has #871). One TRN-4P sentence in Section 422 then quoted that heading ("the gap named in Decision Log #878 (register Section 413)"). Everything else about TRN-4O1 says #871 and always did: Section 7 row #871 (B-462), B-462's own row, status log line, `docs/trn-4o1-report.md`, `docs/trn-4o2-report.md`, the comments in `apps/admin/src/api/adminStaff.ts` and `adminAuth.ts` and `services/api/src/modules/admin-staff-roles/README.md`, and the Word row #871 (added by #962).
- So the brief's rule ("keep #878 on the first taker, move the other to a new number") gives: Accessibility keeps #878; TRN-4O1 does not need a new number because its number is #871 and always was. A new number would have given TRN-4O1 two. This is a judgement against the brief's expected path; if the founder wants TRN-4O1 renumbered anyway, #965 is free.
- Consequence: the web comments that cite #878 (`main.tsx`, `lib/accessibilityPrefs.ts` and its test, `styles/accessibilityPrefs.test.ts`, `AccessibilityPage.tsx` and its test, `settingsFollowupsPremium.test.ts`, also `styles/accessibilityPrefs.css`) are correct as they are. **None was edited.**

### Case 4: #872

Untouched and still unused. No place names it as a Decision Log entry.

## 3. Old and new, place by place

| File | Place | Old | New |
|---|---|---|---|
| `docs/build-register.md` | Section 393 first bullet (A15) | `Decision Log #860` | `Decision Log #855` |
| | Section 393, "Forward pointers" line | `#860 supersedes no entry` | `#855 supersedes no entry` |
| | Section 394 history note | `CH-H51 and #860, Section 398 to A15` | `CH-H51 and #855, Section 393 to A15` |
| | Section 396 history note | `then #860 to #857` | `then #855 to #857` |
| | Section 413 heading (TRN-4O1) | `Decision Log #878` | `Decision Log #871` |
| | Section 413 first bullet | `Decision Log #878, branch claude/tender-edison-uqksmf` | `Decision Log #871, ...` |
| | Section 422 (TRN-4P), "Closes the gap named in" | `Decision Log #878 (register Section 413)` | `Decision Log #871 (register Section 413)` |
| | Section 7 heading | `#367-#962 ... except ... #855, #872, #878 and #906` | `#367-#964 ... except ... #872` |
| | Section 7 rows | none for #855, #878, #906 | rows added for #855, #878, #906, #963 and #964 after the #962 row |
| | Section 505 | new | this pass |
| `docs/project-status-log.md` | line "2026-12-09 (A15, docs only)" | `Decision Log #860, register Section 398` | `Decision Log #855, register Section 393` |
| | line "Bants profile card" | `Decision Log #906, register Section 447` | `Decision Log #902, register Section 443` |
| | new last line | new | this pass |
| `docs/Soccernity_MVP_Build_Plan_v1.7.docx` | Decision Log table | no #855, #878, #906 | rows for #855, #878, #906, #963, #964; pointers appended to the #860 and #962 Status cells |

The A15 status log line also had Section 398 (TRN-4L2's section) beside #860. I changed it to 393 along with the number, because it is the same collateral change and leaving it would keep A15 pointing at TRN-4L2's section.

`docs/status-log-leftovers-report.md` already says #855 / Section 393 everywhere; it needed no change.

## 4. Left alone on purpose

- Register Section 503 (#962) lines (3) and (5), the Section 7 row #962 (`#860 (also used for A15 in Section 393)`), the status log line for #962, and `docs/decision-log-docx-catch-up-report.md`: they record the double uses as found at that time. Not rewritten. Section 505 and the Word pointer on the #962 row settle them.
- Register Section 398, the "paired TRN-4L2 pass takes #860" note in Section 397, and the Section 7 row #860: TRN-4L2's own #860 / Section 398 and its history ("first numbered #855 and Section 393"). Correct.
- Register Section 430 (A16-H, Decision Log #890), text "the brief's #878 / 419 was renumbered", and `docs/figma-web-contest-compare-report.md` line 3: history of a brief's number, not an assignment.
- "#854" and "#855" in `docs/copy-pass-records-report.md` and the copy-pass paragraph above: PR numbers.
- `docs/web-settings-followups-report.md`, `docs/web-settings-notifications-report.md`: cite #878 for Accessibility; correct.
- Ambiguous citations: none left. (Every candidate was either traced to merge `5f8249af` / `b6e59aa7` or is a history note listed above.)

## 5. Word table

Rows added (4 cells, widths 500 / 4700 / 1850 / 2300, plain runs, copied from the #902 and #962 rows; each Status cell says "Added retrospectively by Decision Log #964"):

- **#855** (A15, `docs/status-log-leftovers`, Section 393), inserted after #854.
- **#878** (Settings > Accessibility, `sprint-6/web-accessibility-preferences`, Section 418), inserted after #877. The docx had no #878 row, so there was no disagreement with the register to report. The Status cell records the #871 / #878 history.
- **#906** (Figma A20-B, `figma/a11y-admin-rails-finish`, Section 447), inserted after #905. The brief named only the Section 7 row for #906; I added the Word row as well, because #906 was the one number left out of the Word table and its row is the same kind as the others. If it is not wanted, remove that one row.
- **#963** (A32-G run 2, `claude/confident-knuth-iojpnp`, Section 504), inserted after #962. Added at the founder's request after the first version of this pass, which had listed it as found, not added.
- **#964** (this pass, Section 505), after #963.

No row for a "new number" was added, because none was taken (case 3).

Pointers appended (dated 2026-12-21, "append only, added by #964"; old text is an exact prefix of the new): the Status cell of **#860** and the Status cell of **#962**. No other existing row changed.

## 6. Numbers taken

#964 and Section 505. #965 reserved, not used (stays free). No B-ID. Nothing taken for #872.

## 7. Found, not changed

- **B-426** appears in two adjacent register rows (the TRN-4I1 staging-fixes row, twice) and **#817** in two Section 7 rows. Both are the same on `origin/main` (checked with `git show`); not part of these four cases; the #962 report already listed #817.
- #846 has no register section that owns it by the "Decision Log #N" rule (the #962 report took its meaning from the status log). Same on `main`.
- Section 7 note in #962's report that rows begin at "#574": my script reads only "#N" cells of the Word table, which start at #574; earlier rows use a different format.

## 8. Proofs

Script output (the script is not committed; it reads the register, status log, report headers and both docx files):

```
1. Decision Log numbers >= 800 owned by more than one register section: none
   numbers 800..964 with an owning section: 163 ; highest 964
   numbers 800..964 with NO owning section: [846, 872]
2. duplicate register Update-section numbers: none ; count 494 ; highest 505
   all "## N." headings duplicated: none
3. duplicate B- ids from B-283 up: ['B-426'] ; B-001..B-282 listed twice by design (gap table and resolution table): 157 ids
   B-4xx ids total: 80
4. report headers (Decision Log #N, Section M) disagreeing with the register owner: 0
   status log lines (2026-12, first 450 chars: Decision Log #N ... register Section M) disagreeing with the register owner: none
5. Section 7: duplicate numbers ['#817'] ; rows for #855/#878/#906/#963/#964: [True, True, True, True, True] ; #872 row: False
6. docx: testzip None
   members differing: ['word/document.xml'] ; same member list/order: True
   body paragraphs outside tables equal: True ( 246 )
   number of tables 10 10
   Decision Log table index (header cell "#"): [6]
   table 6 differs: rows 954 -> 959
     added ['#855', '#878', '#906', '#963', '#964'] removed [] changed ['#860', '#962']
      #860 cells changed [3] old text is a prefix of new: True
        appended:  2026-12-21 pointer (append only, added by #964): the double use of #860 is settled. This entry (TRN-4L2, Section 398) keeps #860; A15 (Sect ...
      #962 cells changed [3] old text is a prefix of new: True
        appended:  2026-12-21 pointer (append only, added by #964): the double uses and left-out numbers listed in this entry are settled. #860 stays with TRN ...
     duplicate numbers in new table: none ; numeric order kept: True ; rows 958
     first number in table 574 ; absent from #574 to #964: [638, 670, 736, 872]
     added row #855 cells 4 status ends: Register row none (no B-ID added), Section 393. Added retrospectively 
     added row #878 cells 4 status ends: Register row none (no B-ID), Section 418. Added retrospectively by Dec
     added row #906 cells 4 status ends: Register row none (no B-ID), Section 447. Added retrospectively by Dec
     added row #963 cells 4 status ends: Register row none (no B-ID added), Section 504. Added retrospectively 
     added row #964 cells 4 status ends: Register row none (no B-ID added), Section 505. Built: docs only, the 
   tables equal except the changed one: 9 of 10
    #855 tcW ['500', '4700', '1850', '2300']
    #878 tcW ['500', '4700', '1850', '2300']
    #906 tcW ['500', '4700', '1850', '2300']
    #963 tcW ['500', '4700', '1850', '2300']
    #964 tcW ['500', '4700', '1850', '2300']
```

What each line proves:

- Line 1 (owner map): after the scan rule "heading ends in `Decision Log #N; counter` or `)`, or the section's first bullet is `- Decision Log #N`", no number from #800 up is owned by two register sections. (A first version of the rule counted cross-references such as "added in Section 417" and "closes the item left open in #927" and flagged #877, #927 and #934; those are references, not owners, and the rule was tightened. #846 and #872 have no owner by this rule, both unchanged from `main`.)
- Lines 2, 3: no repeated Update-section number; the B- repeat is B-426, already on `main`.
- Line 4: no report header and no 2026-12 status log line (first 450 characters) disagrees with the register about which Section a Decision Log number belongs to.
- Section 7: rows for #855, #878, #906, #963 and #964 exist; #872 has none (unused).
- Docx: `zipfile.testzip` is clean; only `word/document.xml` differs, in the same member order; every body paragraph outside tables and the other nine tables are equal to `git show origin/main:` of the same file; in the Decision Log table only #855, #878, #906, #963 and #964 are new and only the Status cells of #860 and #962 changed, each by appended text; no duplicate number and numeric order kept.

`git diff --stat` against `origin/main`:

```
 docs/Soccernity_MVP_Build_Plan_v1.7.docx | Bin 578801 -> 580908 bytes
 docs/build-register.md                   |  31 +++++++++++++++++++++++--------
 docs/project-status-log.md               |   5 +++--
 + docs/decision-log-duplicates-860-878-906-report.md (this file)
```

No code file is in the diff, so there is no code diff to show and no test, `tsc` or eslint was run. No full suite, e2e or build was run; the machine was not strained.
