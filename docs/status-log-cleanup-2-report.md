# Status log cleanup, round two (A16-C)

Branch `docs/status-log-cleanup-2`. Decision Log #873, register Section 414. Docs only. Pull request not merged.

## What was done in `docs/project-status-log.md`

1. **Duplicate A14-C row.** The two rows (`(A14-C, docs only)`, lines 10876 and 10883) were identical except that the second ended with "Pull request not merged." Confirmed by comparing them in a script; the second was removed. A14-C's pull request (#1202) is merged.
2. **Explanatory line** added under the introduction, before the first entry: "Rows that say a pull request was not merged describe the state when the row was written. Check `git log` on `main` for the current state." The older `PR opened, not merged` bullets (lines about 1880 to 10700) were not touched.
3. **Dated rows from 2026-12-04 on.** 72 rows contained "not merged" (the row at 10879, A15, only quotes the phrase while describing an earlier cleanup and was left as it is). For each of the other 71 (including the duplicate that was removed) I found the commit that introduced the row on `main` (`git log -S`) and asked GitHub for the pull request that commit belongs to (`commits/<sha>/pulls`): **all are merged** (PRs #1130 to #1236). The phrase was removed from 70 rows, in the forms "Pull request not merged." (55), "The pull request is not merged." (sentence, 7) and the in-sentence or bracket forms (`pull request open, not merged)`, `PR open, not merged)`, `PR #1145, not merged`, `Open: the pull request is not merged; ...`), taking out only the phrase and its separator. The three rows the A15 report listed as unmatched were checked by hand: 10765 (TRN-3C) is in PR #1130, 10771 (Settings and profile follow-ups, Decision Log #776) in PR #1132, 10854 (`sprint-6/web-pages-sweep-account`) in PR #1198; all merged. Nothing was left unresolved.
4. **Other repeated rows.** The repeated-row script (digits normalised, whole lines of 200+ characters, and exact repeats of 100+ characters) over the whole file found: one more true repeat, the A12-D3 row on 2026-12-08, present once with Decision Log #851 and once with the old #841 (A12-D3 moved to #851 and #841 belongs to A12-D5; the A15 note says the #841 row was to be removed). Everything else it flagged is not a row repeat: 66 "Merged as PR ##" correction lines that each follow a different row with a different PR number, 2 identical sub-bullets ("PR opened, not merged -- Temi verifies and merges...") under different rows, and boilerplate verification sentences inside separate bullets. All of those were left as history. The #841 A12-D3 row was removed.

## Checks

No docs lint or `check_version_consistency.py` exists in this repository; none was run. `git diff --stat` shows `.md` files only:

```
docs/build-register.md                    |  +4 (section 414)
docs/project-status-log.md                | 72 insertions(+), 72 deletions(-) before this entry
docs/status-log-cleanup-2-report.md       | new
```

Counts: 70 rows edited, 2 rows removed, 1 line added at the top, 1 status row and 1 register section appended (these two are the usual same-PR entries, outside the four tasks).

## Not checked

Rows before 2026-12-04 were not examined for stale "not merged" wording (they are history). GitHub was the source for merge state; the 1,200 closed pull requests list was not needed once each row mapped to its pull request.
