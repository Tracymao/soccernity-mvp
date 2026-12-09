# Status log leftovers after A14-C (A15, docs only)

Branch `docs/status-log-leftovers`. Decision Log #855, register Section 393. No code, no Figma, no tests run.

## What changed in `docs/project-status-log.md`

1. **Duplicate A12-D3 row.** The two rows (old lines 10863 and 10865) were identical except `Decision Log #841` against `#851`. The #841 row was removed; the #851 row is unchanged. No other difference.
2. **"PR not merged" wording.** Removed `, PR not merged` from the A12-M1 row (PR #1192 merged) and ` Pull request not merged.` from the A14-C row (commits `00bde6b6` and `577560a8` are on `main`). Nothing else in either row was touched.
3. **Same problems elsewhere.**
   - Duplicates: a script over every row of 80+ characters, ignoring Decision Log, Section, B- and `#` numbers, finds no two rows with the same text after item 1 (before it, the A12-D3 pair was the only one). A second check on the row tags (`A12-D3` and the like) also finds no repeats. Nothing to list beyond item 1.
   - "not merged": 494 lines contain the phrase (checked against `git log origin/main`, after `git fetch --unshallow`). By a branch-name or PR-number match against merge commits, nearly all (about 450 by the first script) are for PRs that have merged. They fall into two groups:
     - about 440 older bullets of the form `PR opened, not merged — founder's call` (lines 1880 to about 10700), written as the state when that PR was opened;
     - about 50 dated rows from 2026-12-04 on (lines 10765 to 10877) ending `Pull request not merged.` or similar, all but a few matched to a merged branch.
   - **Not changed.** Removing the phrase from all of them is a sweep of about 500 lines, and the wording varies (some sit mid-sentence, e.g. "Open: the pull request is not merged; counsel review ..."). I left them for a decision rather than guess. Unsure or unmatched: lines 10765, 10771 and 10854 (no merge commit found by branch name) and a few older lines whose branch could not be read from the row.
   - Lines that already say the merge was confirmed in place (1880, 8682, 8736, 9064, 9147) are fine.

## Check output

`git diff --stat` before the register, status-log row and this report were added (one file):

```
 docs/project-status-log.md | 5 ++---
 1 file changed, 2 insertions(+), 3 deletions(-)
```

Duplicate check: `groups 0` after the fix.
Final `git diff --stat` is in the PR; it lists `.md` files only.

Final `git diff --stat` against `origin/main` (after merging `main`; `ch-h51-contest-gaps` took #854 and Section 392 first, so this pass is #855 and Section 393):

```
 docs/build-register.md              |  8 ++++++++
 docs/project-status-log.md          |  7 ++++---
 docs/status-log-leftovers-report.md | 36 ++++++++++++++++++++++++++++++++++++
 3 files changed, 48 insertions(+), 3 deletions(-)
```
