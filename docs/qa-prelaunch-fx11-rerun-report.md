# Pre-launch QA, FX11 rerun: the counting run after the spec fixes

Date: 2026-12-25 to 2026-12-26 (UTC). Measured commit: `origin/main` at **`8ff68afd039698cd94e938d596ac911fbff7cb16`**,
after #1414 (the FX11 records) and #1415 (the fixes for its three failures). No application code and no spec was changed.
Every run below was made on `main` at that commit, one at a time, through the "E2E Playwright (on demand)" workflow.

## Result

The whole suite ran to the end in three parts: **1938 passed, 2 failed, 0 flaky, 4 skipped** (1,944 tests).
**It is not clean**, so launch gate step 6.10 stays open. Both failures are timing problems in the specs (class b). No
environment failure was found. The second failure raises one product question for the founder (below). The three FX11
failures now pass.

## CI on the same commit

[CI run 51862988313](https://github.com/Tracymao/soccernity-mvp/actions/runs/51862988313) (push to `main`, sha `8ff68af`): **success**.

| Job or step | Result |
|---|---|
| Lint | success |
| Unit tests | success. admin: 112 files, 1,966 passed. web: 281 files passed and 1 skipped; 5,226 passed, 28 skipped. api: 517 suites passed and 1 skipped; 11,668 passed, 12 skipped |
| API e2e | success: 117 suites, 1,916 passed |
| Build | success |
| Dependency audit | success (the production gate, High and above, passed) |

## Runs

| Run | Inputs | Link | Passed | Failed | Flaky | Skipped | Test minutes |
|---|---|---|---|---|---|---|---|
| (a) whole suite, combined | all empty or off | [51863060990](https://github.com/Tracymao/soccernity-mvp/actions/runs/51863060990) | 1938 | 2 | 0 | 4 | 251.0 |
| (a) part 1 of 3 | | | 609 | 0 | 0 | 4 | 85.9 |
| (a) part 2 of 3 | | | 276 | 1 | 0 | 0 | 93.2 |
| (a) part 3 of 3 | | | 1053 | 1 | 0 | 0 | 71.9 |
| (b) spec 16 alone | `spec_filter=16-fc8-final-week`, `test_clock_iso=2026-11-26T10:00:00Z` | [51873860873](https://github.com/Tracymao/soccernity-mvp/actions/runs/51873860873) | 9 | 0 | 0 | 0 | 0.8 |
| (c) spec 24 alone | `spec_filter=24-b271-admin-two-factor`, `admin_2fa_enforced=true` | [51874195325](https://github.com/Tracymao/soccernity-mvp/actions/runs/51874195325) | 6 | 0 | 0 | 1 (by design) | 0.8 |

Run (a) took 1 h 36 min from dispatch to the combined total.

**Skips in run (a), all by design:** spec 15 (1, needs a fresh API process), spec 17 (2, single-phase tests), spec 24
(1, needs two-factor enforced; it ran in run (c)). Spec 16 ran live and passed, because the run started on day 25.

**Also checked for step 6.10:** `68-admin-media-upload` (the staff upload, `POST /admin/media/upload`) ran and passed.

## Failures

Classes: **a** product defect, **b** spec out of date or flaky, **c** environment. Screenshots are under `artifacts/` in
artifact `e2e-playwright-51863060990-part-N-of-3`. Nothing was fixed.

| Spec:line | Part | Class | Error | Code | Alone | Screenshot |
|---|---|---|---|---|---|---|
| `89-d-2-age-proof-review-admin.spec.ts:159` (E2, assertion at `:210`) | 2 | b (flaky) | `expect(asked).toContain('')`: only the one tournament id had been recorded | spec `:208-210` | passed, 15 of 15 ([51874593770](https://github.com/Tracymao/soccernity-mvp/actions/runs/51874593770)) | `89-d-2-age-proof-review-ad-adc34-nt-filter-paging-Load-more-/test-failed-1.png` |
| `92-h-match-centre-tabs.spec.ts:908` (390 px, assertion at `:932`, helper at `:30`) | 3 | b (flaky) | `locator('.mc-chip').first()`: element(s) not found | spec `:907-936`; `services/api/src/modules/sports/sports.constants.ts:54` | passed, 40 of 40 ([51875104844](https://github.com/Tracymao/soccernity-mvp/actions/runs/51875104844)) | `92-h-match-centre-tabs-390-f714e-ons-are-at-least-44-px-tall/test-failed-2.png` |

**Why each is class b.**

- **89-d-2 E2.** A race in the spec. It checks the list of recorded requests as soon as the address changes. In the
  trace, the address check returned at 00:50:28.591 and the unfiltered list request was sent at 00:50:28.595. FX10 saw
  the same test fail once and called it a probable race; this confirms it.
- **92-h.** The test loads match views one after another in a few seconds (the development server sends each read
  twice). It signs in, but the web app sends the sign-in token only on the match, fixtures, live-score and recent-result
  reads (`apps/web/src/api/sports.ts`). The tab reads go without it, so the server counts them against its limit for
  requests with no sign-in: 60 a minute from one address. This file's earlier tests use part of the same minute. In the
  trace the highlights read on the Video tab answered 429 with `retry-after: 11`, so the page showed "Couldn't load this
  right now" and there were no chips to measure. Whether it happens depends on how much of the minute is already used.
  A first version of this report said the test was signed out; that was wrong.

**Product question for the founder.** The note at `services/api/src/modules/sports/sports.constants.ts:51-53` says
signed-in callers are not counted against this limit. For the Match Centre tab reads they are counted, because no token
is sent. People who share one address therefore share the 60 a minute, signed in or not. Nothing was changed.

The run crossed midnight UTC. Neither failure is caused by the date change.

## Comparison with FX11

| | FX11 (`c9c28c2`) | This run (`8ff68af`) |
|---|---|---|
| Tests | 1,944 | 1,944 |
| Passed | 1934 | 1938 |
| Failed | 3 | 2 |
| Flaky | 0 | 0 |
| Skipped | 7 | 4 |
| Test minutes | 248.2 | 251.0 |

The three FX11 failures (`49-b060`, `89-a-2` A40, `89-b` B21) pass, as do the tests of spec 49 that did not run then.
Neither of today's two failed in FX11.

No result is held for the founder from this run.
