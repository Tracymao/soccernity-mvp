# Pre-launch QA: the counting run after the sports token fix (launch gate step 6.10)

Date: 2026-12-26 (UTC). Measured commit: `origin/main` at **`35f077a59a7552d809649a159c6b98b451c2b62d`**, after #1417
(two timing fixes in specs) and #1418 (every sports read sends the sign-in token). No application code and no spec was
changed. Every run below was made on `main` at that commit, one at a time, through the "E2E Playwright (on demand)"
workflow.

## Result

The whole suite ran to the end in three parts: **1936 passed, 1 failed, 0 flaky, 7 skipped** (1,944 tests).
**It is not clean**, so launch gate step 6.10 stays open. The one failure is a timing problem in a spec (class b). No
product defect and no environment failure was found. Both failures of the last run (`8ff68af`) now pass.

## CI on the same commit

[CI run 51891193707](https://github.com/Tracymao/soccernity-mvp/actions/runs/51891193707) (push to `main`, sha `35f077a`): **success**.

| Job or step | Result |
|---|---|
| Lint | success |
| Unit tests | success. admin: 112 files, 1,966 passed. web: 281 files passed and 1 skipped; 5,249 passed, 28 skipped. api: 517 suites passed and 1 skipped; 11,668 passed, 12 skipped |
| API e2e | success: 117 suites, 1,916 passed |
| Build | success |
| Dependency audit | success |

## Runs

| Run | Inputs | Link | Passed | Failed | Flaky | Skipped | Test minutes |
|---|---|---|---|---|---|---|---|
| (a) whole suite, combined | all empty or off | [51891250850](https://github.com/Tracymao/soccernity-mvp/actions/runs/51891250850) | 1936 | 1 | 0 | 7 | 246.1 |
| (a) part 1 of 3 | | | 605 | 1 | 0 | 7 | 87.6 |
| (a) part 2 of 3 | | | 277 | 0 | 0 | 0 | 87.0 |
| (a) part 3 of 3 | | | 1054 | 0 | 0 | 0 | 71.5 |
| (b) spec 16 alone | `spec_filter=16-fc8-final-week`, `test_clock_iso=2026-11-26T10:00:00Z` | [51900822494](https://github.com/Tracymao/soccernity-mvp/actions/runs/51900822494) | 9 | 0 | 0 | 0 | 1.2 |
| (c) spec 24 alone | `spec_filter=24-b271-admin-two-factor`, `admin_2fa_enforced=true` | [51901272493](https://github.com/Tracymao/soccernity-mvp/actions/runs/51901272493) | 6 | 0 | 0 | 1 (by design) | 0.9 |

Run (a) took 1 h 30 min from dispatch to the combined total.

**Skips in run (a).** Four are by design: spec 15 (1, needs a fresh API process), spec 17 (2, single-phase tests),
spec 24 (1, needs two-factor enforced; it ran in run (c)). The other three did not run because an earlier test in the
same serial file failed (`42-b062-notification-filters-muted.spec.ts:116`, `:149`, `:172`); they passed when the file was
run alone. Spec 16 ran live and passed, because the run started on day 26.

**Also checked for step 6.10:** `68-admin-media-upload` (the staff upload, `POST /admin/media/upload`) ran and passed.

## The failure

Classes: **a** product defect, **b** spec out of date or flaky, **c** environment. Nothing was fixed.

| Spec:line | Part | Class | Error | Code | Alone | Screenshot |
|---|---|---|---|---|---|---|
| `42-b062-notification-filters-muted.spec.ts:72` (assertion at `:96`) | 1 | b (flaky) | stored settings `muteNewAccounts` was `false`, expected `true` | spec `:86-101`; `apps/web/src/pages/settings/SettingToggle.tsx` (`busy`) | passed, 5 of 5 ([51901719912](https://github.com/Tracymao/soccernity-mvp/actions/runs/51901719912)) | `artifacts/42-b062-notification-filte-47fcf-r-each-saves-its-own-option/test-failed-4.png` in artifact `e2e-playwright-51891250850-part-1-of-3` |

**Why it is class b.** The test clicks a switch, waits for it to read as on and to be enabled, then reads the stored
settings from the API. The switch changes at once, before the save is answered, and it has stayed enabled while saving
since Decision Log #776 (it sets `aria-busy` instead), so neither wait waits for the save. In the trace the second save
had been sent and not yet answered when the test read the settings, and the screenshot shows the page still saying
"Saving…". The same pattern is at spec `:63-65`, `:111-113` and `:133-135`, which passed this time. A fix would be to
wait for the save (for example, for the switch to stop being busy) before reading.

`test-failed-1.png` to `test-failed-3.png` in the same folder show admin pages left open by other tests, not this one.

## Comparison with the last two runs

| | FX11 (`c9c28c2`) | FX11 rerun (`8ff68af`) | This run (`35f077a`) |
|---|---|---|---|
| Tests | 1,944 | 1,944 | 1,944 |
| Passed | 1934 | 1938 | 1936 |
| Failed | 3 | 2 | 1 |
| Flaky | 0 | 0 | 0 |
| Skipped | 7 | 4 | 7 |
| Test minutes | 248.2 | 251.0 | 246.1 |

## Not covered by this run

The same-site run on the real domains (B-267 (a)) is separate from this run and has no written procedure yet
(QUESTION F19 in the runbook).

No result is held for the founder from this run.
