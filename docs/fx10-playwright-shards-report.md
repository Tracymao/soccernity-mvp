# FX10: the Playwright suite in 3 parallel parts

PR [Tracymao/soccernity-mvp#1413](https://github.com/Tracymao/soccernity-mvp/pull/1413), branch `ci/fx10-playwright-shards`, started from `main` at `8517210`.

## Why

The whole suite took 279.9 of the 300 minutes its test step allows (`docs/qa-prelaunch-fx6-report.md`), so the next whole run could have been cut off.

## Result

A whole run now takes **96 minutes** from dispatch to finish (it was about 280 minutes of test time in one job). All three parts ran to the end and their totals add up to the whole suite: 1937 tests. Two tests failed, so the run is red (below).

## The change

- `.github/workflows/e2e-playwright.yml`
  - An unfiltered run is a matrix of 3 jobs, `--shard=1/3`, `2/3`, `3/3`, `fail-fast: false`. Each job sets up its own stack (Postgres, Redis, Chrome, ffmpeg, the same environment), as the single job did.
  - A run with `spec_filter` set is one job and is not sharded.
  - Time limits: test step 150 and job 180 minutes per part; 300 and 330 for a filtered run.
  - One artifact per part, `e2e-playwright-<run id>-part-N-of-M`, kept 14 days. "Re-run failed jobs" replaces that part's artifact.
  - A `combined total` job runs after all parts, also when one fails. It adds up the parts' `results.json` files and writes the totals and the failing tests with their part to the job summary. If a part left no results, it says INCOMPLETE and fails.
  - Unchanged: `workflow_dispatch` only, the concurrency rule, and the three inputs passing through `env`.
- `services/api/src/e2e-playwright-workflow.spec.ts`: guards for the above. `npx jest src/e2e-playwright-workflow.spec.ts --runInBand`: 15 of 15 passed, also after merging `main` at `410e598`.
- `e2e/README.md`, "Running the suite in GitHub Actions" only.

### One thing added beyond the brief: shard weights

Playwright splits by test file and balances by number of tests, not by time. Specs 75 to 80 (the contest journeys) are few tests but most of the time, so equal shares would have been 656 / 640 / 641 tests taking about **163** / 54 / 57 minutes: part 1 over its 150-minute limit.

The workflow sets Playwright's `PWTEST_SHARD_WEIGHTS=16:7:28` for unfiltered runs. It is read by Playwright 1.64.1's runner but is not on Playwright's sharding documentation page, so a Playwright upgrade could drop it. If it did, the split would go back to equal shares and part 1 would hit its limit. Check the part times after an upgrade.

| Part | Tests predicted / run | Test minutes predicted / run | Files in this run |
|---|---|---|---|
| 1 | 623 / 613 | 92.0 / 88.3 | `00` to `77` (84 files) |
| 2 | 267 / 264 | 91.1 / 86.8 | `78` to `89-d-3` (19 files) |
| 3 | 1047 / 1060 | 91.1 / 93.7 | `89-e-2` to `93-h` (48 files) |

The prediction came from a local `--list` and the FX6 timings. In CI each of the two boundaries fell one file earlier than in the local list; I did not find out why.

## Dispatches

All on `ci/fx10-playwright-shards` at `e2d2976`. Times are UTC, 24 to 25 December 2026.

### Whole suite, all inputs empty

[Run 51696255391](https://github.com/Tracymao/soccernity-mvp/actions/runs/51696255391), created 00:45:00, finished 02:21:17. Wall clock **96 min 17 s**. Conclusion: failure (2 tests in part 2).

| Part | Passed | Failed | Flaky | Skipped | Tests | Test minutes | Job |
|---|---|---|---|---|---|---|---|
| 1 | 609 | 0 | 0 | 4 | 613 | 88.3 | 00:45:09 to 02:15:28 |
| 2 | 257 | 2 | 0 | 5 | 264 | 86.8 | 00:45:08 to 02:13:58 |
| 3 | 1060 | 0 | 0 | 0 | 1060 | 93.7 | 00:45:08 to 02:21:05 |
| **Combined** | **1926** | **2** | **0** | **9** | **1937** | 268.8 | |

The combined row is what the `combined total` job wrote. 1937 is the test count of the FX6 whole run too. The longest test step used 93.7 of its 150 minutes.

### Spec 16 with a pinned clock

[Run 51693966680](https://github.com/Tracymao/soccernity-mvp/actions/runs/51693966680): `spec_filter=16-fc8-final-week`, `test_clock_iso=2026-11-26T10:00:00Z`. One unsharded job; the API's test clock was on. **9 passed, 0 failed, 0 flaky, 0 skipped**, 1.1 test minutes, 3.5 minutes wall clock. The `combined total` job matched.

### Spec 24 with two-factor enforced

[Run 51694460662](https://github.com/Tracymao/soccernity-mvp/actions/runs/51694460662): `spec_filter=24-b271-admin-two-factor`, `admin_2fa_enforced=true`. One unsharded job with `ADMIN_2FA_ENFORCED=true`. **6 passed, 0 failed, 0 flaky, 1 skipped**, 0.9 test minutes; same counts as the FX6 run. The `combined total` job matched. It waited in the queue behind another session's run.

### One dispatch that never ran

[Run 51689311842](https://github.com/Tracymao/soccernity-mvp/actions/runs/51689311842), my first whole-suite dispatch. GitHub keeps only one run waiting per concurrency group, so it replaced and cancelled another session's waiting run (51689236295, branch `fix/fx8-search-and-web`). I cancelled mine to free the place, and told that session. It had already dispatched again (51689405021), which passed.

## The two failures

Neither comes from a change to app code or to a spec: this PR touches no app code and no spec under `e2e/`. Neither was fixed here, because both fixes are outside the three files FX10 may change.

### 1. `89-a-3` A62: a test-helper bug the split exposes

`qn()` in `e2e/support/q2-tournaments.ts` ends each name with three letters made from a per-worker call counter. Call 341 gives `dna`. The API's sensitive-content check matches `dna` as a whole word (category `biometric_genetic`), so creating that team answers 422 instead of 201.

The log gives the category but not the name; `dna` is the only term in that category that a three-letter ending can spell. Which test makes call 341 depends on the files that ran before it in the same worker. In part 2 it is A62's setup. A63 to A67 are in the same serial group and did not run (part 2's 5 skipped).

**This will fail again on every split run while the file set before it stays the same**, and `main` at `410e598` added nothing before it in part 2. The fix is in the helper, for example skipping a suffix that spells a screened word.

### 2. `89-d-2` E2: probably a timing race

Line 210, `expect(asked).toContain('')`, is checked straight after the page address changes, without waiting for the request. It passed in the FX6 single-job run. I did not rerun it, so the cause is not proven.

## Since the runs

`main` moved to `410e598` (FX8, #1412) and is merged into this branch. It touched none of the three FX10 files. A local `--list` there gives 1941 tests, 613 / 277 / 1051 across the parts. No whole run has been made on the merged commit.

## Worth knowing

- Only one run can wait in the `e2e-playwright` group. A third dispatch cancels the waiting one, whoever started it. Check the queue before dispatching.
- A whole run holds three runners for about an hour and a half each. The total runner time is about the same as before.
