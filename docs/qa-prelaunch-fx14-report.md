# FX14: the counting run after FX13 (launch gate step 6.10)

Date: 2026-12-26 (UTC). Measured commit: `origin/main` at **`aa9be84a52ea9280452cc3a4e4651a72d6450bfa`** (fresh clone).
FX13 is in it (PR #1422, merge `0e9fe99`). No application code and no spec was changed by this run. Every run below was
made on `main` at that commit, one at a time, through the "E2E Playwright (on demand)" workflow, and each run's head sha
was checked.

## Result

**Clean.** The whole suite ran to the end in three parts: **1,941 passed, 0 failed, 0 flaky, 4 skipped** (1,945 tests),
and every skip is by design. Spec 16 (clock pinned) and spec 24 (two-factor enforced) passed alone. CI passed on the
same commit. **Launch gate step 6.10 is closed.** The same-site run on the real domains (B-267 (a)) is not covered.

## CI on the same commit

[CI run 52007138867](https://github.com/Tracymao/soccernity-mvp/actions/runs/52007138867) (push to `main`, sha
`aa9be84`): **success**. It was a full run, not the docs-only shortcut.

| Job or step | Result |
|---|---|
| Lint | success |
| Unit tests | success. admin: 112 files, 1,977 passed. web: 283 files passed and 1 skipped; 5,262 passed, 28 skipped. api: 517 suites passed and 1 skipped; 11,677 passed, 12 skipped |
| API e2e | success: 117 suites, 1,917 passed |
| Build | success |
| Dependency audit | success |

## Runs

| Run | Inputs | Link | Passed | Failed | Flaky | Skipped | Test minutes |
|---|---|---|---|---|---|---|---|
| (a) whole suite, combined | all empty or off | [52007337480](https://github.com/Tracymao/soccernity-mvp/actions/runs/52007337480) | 1941 | 0 | 0 | 4 | 255.8 |
| (a) part 1 of 3 | | | 609 | 0 | 0 | 4 | 88.3 |
| (a) part 2 of 3 | | | 277 | 0 | 0 | 0 | 86.0 |
| (a) part 3 of 3 | | | 1055 | 0 | 0 | 0 | 81.5 |
| (b) spec 16 alone | `spec_filter=16-fc8-final-week`, `test_clock_iso=2026-11-26T10:00:00Z` | [52017971891](https://github.com/Tracymao/soccernity-mvp/actions/runs/52017971891) | 9 | 0 | 0 | 0 | 1.3 |
| (c) spec 24 alone | `spec_filter=24-b271-admin-two-factor`, `admin_2fa_enforced=true` | [52018474714](https://github.com/Tracymao/soccernity-mvp/actions/runs/52018474714) | 6 | 0 | 0 | 1 | 0.7 |

Run (a) took 1 h 31 min from dispatch to the combined total. The figures are read from each run's `results.json`
(downloaded artifacts). No part reported a run error. The suite runs with no retries, so a pass is a first-time pass.

## Skips, all by design

| Run | Test | Why |
|---|---|---|
| (a) | `15-second-run-new-work.spec.ts:630` | needs a fresh API process |
| (a) | `17-contest-phases-test-clock.spec.ts:582` | single-phase test |
| (a) | `17-contest-phases-test-clock.spec.ts:589` | single-phase test |
| (a) | `24-b271-admin-two-factor.spec.ts:380` | needs two-factor enforced; it ran and passed in run (c) |
| (c) | `24-b271-admin-two-factor.spec.ts:317` | the "Turn off" test cannot run with two-factor enforced; it ran and passed in run (a) |

Spec 16's live tests were not skipped in run (a): the run was on day 26, and all 9 passed.

## Comparison with the last run (`35f077a`)

| | Last run (`35f077a`) | This run (`aa9be84`) |
|---|---|---|
| Tests | 1,944 | 1,945 |
| Passed | 1936 | 1941 |
| Failed | 1 | 0 |
| Flaky | 0 | 0 |
| Skipped | 7 | 4 |
| Test minutes | 246.1 | 255.8 |

- The one extra test is FX13's new Suggested test in `92-l-people-search-suggested.spec.ts`.
- The last run's failure (`42-b062-notification-filters-muted.spec.ts:72`) passes: the file ran 5 of 5. The three tests
  that did not run after that failure ran and passed.
- Also merged between the two commits: the spec waits for saves (#1421) and the sign-out work (#1423).
- `68-admin-media-upload` (the staff upload, `POST /admin/media/upload`), which step 6.10 asks for by name, ran and
  passed (9 of 9).

## Failures

None. No file had to be run again.

## Not covered by this run

The same-site run on the real domains (B-267 (a)) is separate from this run and has no written procedure yet
(QUESTION F19 in the runbook). It stays with launch gate step 6.5.

## For the UI/UX session (Figma)

Carried over from `docs/fx13-last-points-report.md`.

1. **Suggested (Search and the Community right rail).** No more "Soccernity member" rows. Only people with a username.
2. **Admin Activity log.** "Emergency contact shown" notes read "Player: <id>. Reason given: <typed>".
3. **Admin Moderation Queue, Open Reports.** The appeals paragraph is gone from this tab.
4. **Admin Moderation Queue, Appeals.** The four decision paragraphs are gone from this tab.
5. **Admin Moderation Queue, Open Reports.** "Warn User and Dismiss Report record the decision and change nothing on the
   reported account or content."
6. **Web, your own Followers and Following lists.** Each name (not your own row) is underlined at rest.

No result is held for the founder from this run.
