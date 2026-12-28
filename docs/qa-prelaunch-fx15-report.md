# FX15: report notice wording, browser cover for recent changes, the full run and gate records

Date: 2026-12-28 (UTC). Branch `fix/fx15-notices-records-run`, from `origin/main` at
**`031e828e9ef9fd5bb334397df35b6d291fb174c1`** (fresh clone). PRs #1425, #1428, #1429, #1430, #1431, #1432 and #1433
are merged in it.

**Measured commit: `e8337aea3e41734d4f6793cb5e0a51cd0fccc947`**, the last commit that changes product code or specs.
Every Playwright run was made through the "E2E Playwright (on demand)" workflow on this branch, one at a time.

PR #1434 (documents and Figma ledgers only) merged into `main` during the first runs and was merged into this branch
before `e8337aea`.

## Result

**Clean.** The whole suite ran to the end in three parts at `e8337aea`: **1,967 passed, 0 failed, 0 flaky, 4 skipped**
(1,971 tests), and every skip is by design. Spec 16 (clock pinned) and spec 24 (two-factor enforced) passed alone on
the same code. CI passed on the `main` commit this branch starts from. No product defect was found by the runs.

## CI on main

[CI run 52324536220](https://github.com/Tracymao/soccernity-mvp/actions/runs/52324536220) (push to `main`, sha
`031e828e`): **success**.

| Job or step | Result |
|---|---|
| Lint | success |
| Unit tests | success. admin: 112 files, 1,977 passed. web: 286 files passed and 16 skipped; 5,314 passed, 59 skipped. api: 518 suites passed and 1 skipped; 11,702 passed, 12 skipped |
| API e2e | success: 118 suites, 1,921 passed |
| Build | success |
| Dependency audit | success |

An earlier CI run on `main` ([52295605238](https://github.com/Tracymao/soccernity-mvp/actions/runs/52295605238),
`08db28b1`) failed on a Leaderboard club search unit test; the fix for it (`f851e6a9`) merged afterwards.

## Part 1: the two fixes

1. **Admin Console text about the reported person** (Report Detail and the Open Reports tab). Confirmed first in the
   moderation service and `moderation-notification.util.ts` (Decision Log #997). The sentence now reads: "The reported
   person gets a notice in the app that says what was decided. They are not told about a dismissed report."
2. **The reported person's four action notices** (content removed, warning, suspension, room deactivated) now end
   "If you disagree, contact us." and open Contact Us (Decision Log #1003). Reporter, appeal result, under review and
   fallback rows are unchanged. The wording stays draft until safeguarding review.

**Other sentences about who is told.** No other admin or web sentence says the reported person is not told what was
decided. Two neighbouring admin sentences were out of date for a different reason: they said deactivating a room sends
the reporter no email, and since #1429 it does. They were not on the list, so they were reported first and corrected on
the founder's instruction (`e8337aea`): the clause is removed from Open Reports ("Someone who reported without an
account gets only the email.") and the sentence is removed from Report Detail. The sentence before each already says the
reporter is emailed. Spec `94-c` checks both pages.

## Part 2: browser cover for every product change since `aa9be84`

Files `94-a` to `94-e` are new (26 tests). Run alone before the full run:
[52330868865](https://github.com/Tracymao/soccernity-mvp/actions/runs/52330868865), 26 passed, 0 failed, 0 flaky,
0 skipped.

| Change | What changed | Browser cover | Also covered by |
|---|---|---|---|
| #1425 (`36155f28`) | The `/search` filter tabs filter (web and API) | `94-a` (new): For you, Trending, News, Sport, empty states, topics, 390px. `92-l` also reads the tab list at both widths | `SearchTrendingPage.test.tsx`; API `search.service.spec.ts`, `blog.service.spec.ts`; the per-address limit on article text search in `articles.controller.http.spec.ts` (not repeated in the browser) |
| #1428 (`4372608f`) | A tab is cleared when the session ends outside it | `94-b` (new): sign-out in another tab, token renewal keeps typed text, a refused renewal, the emailed guardian consent page. `12` covers the header and token; `91-a` covers the tab that deactivates or deletes keeping its confirmation | `sessionReset.test.tsx`, `session.test.ts`, `silentRefresh.test.ts` |
| #1429 (`aa8cb99c`) | Report outcome notifications; email to the reporter of a deactivated room | `94-c` (new): every outcome on both sides, nothing for the reported person on a dismissed report, old row hidden, removed report line, appeal upheld and overturned | API `moderation-notifications.e2e-spec.ts`, `notifications.moderation.spec.ts`, `registration-email.service.spec.ts`. The retention purge of old notices needs years to pass: `report-retention.service.spec.ts` |
| #1430 (`800f4060`) | A tab is cleared when another account signs in | `94-b` (new), including a tab opened before anyone signed in | `sessionReset.test.tsx`, `session.test.ts`; a request in flight during the switch cannot be timed in a browser: `silentRefresh.test.ts` |
| #1432 (`93e1be8b`) | Push is turned off when another account takes over the browser | `94-d` (new), with a stand-in for the browser's push service. `44` covers sign-out | `pushBrowser.test.ts`, `session.test.ts`, `PushNotificationsPage.test.tsx`; API `push.e2e-spec.ts`. **Real push delivery cannot be tested in a browser run**; sending is covered by `push.e2e-spec.ts` against a fake sender, and was not checked with real push |
| #1432 (`f851e6a9`) | The Leaderboard club search stays open when focused as it appears | `94-e` (new), wide and 390px. It passes on the fixed code; it was not run against the old code | `ClubSearch.mount.test.tsx` |
| FX15 (`7fa2dd7b`) | Admin text; the four action notices | `94-c` (new): both admin sentences, the four rows opening Contact Us, keyboard and 44px | `NotificationCentrePage.moderation.test.tsx`, `moderation.test.tsx` |

The other commits since `aa9be84` change tests, screenshot harness files used only by gated tests (#1431, #1433) or
documents, not the product.

## Part 3: runs

### The counting runs

| Run | Inputs | Link | Passed | Failed | Flaky | Skipped | Test minutes |
|---|---|---|---|---|---|---|---|
| (a) whole suite, combined | all empty or off | [52353595237](https://github.com/Tracymao/soccernity-mvp/actions/runs/52353595237) | 1967 | 0 | 0 | 4 | 259.5 |
| (a) part 1 of 3 | | | 619 | 0 | 0 | 4 | 86.6 |
| (a) part 2 of 3 | | | 267 | 0 | 0 | 0 | 93.0 |
| (a) part 3 of 3 | | | 1081 | 0 | 0 | 0 | 79.9 |
| (b) spec 16 alone | `spec_filter=16-fc8-final-week`, `test_clock_iso=2026-11-26T10:00:00Z` | [52370534196](https://github.com/Tracymao/soccernity-mvp/actions/runs/52370534196) | 9 | 0 | 0 | 0 | 1.3 |
| (c) spec 24 alone | `spec_filter=24-b271-admin-two-factor`, `admin_2fa_enforced=true` | [52371237997](https://github.com/Tracymao/soccernity-mvp/actions/runs/52371237997) | 6 | 0 | 0 | 1 | 0.8 |

(a) ran on `e8337aea`; (b) and (c) ran on `bd6f246c`, which differs from it only in documents. The figures are read
from each run's `results.json` (downloaded artifacts). No part reported a run error. The suite runs with no retries, so
a pass is a first-time pass. Run (a) took 1 h 36 min from dispatch to the combined total.

### Earlier runs on this branch

| Run | Commit | Link | Passed | Failed | Flaky | Skipped |
|---|---|---|---|---|---|---|
| New specs alone | `1ddf28ad` | [52330868865](https://github.com/Tracymao/soccernity-mvp/actions/runs/52330868865) | 26 | 0 | 0 | 0 |
| Whole suite | `1ddf28ad` | [52331957366](https://github.com/Tracymao/soccernity-mvp/actions/runs/52331957366) | 1967 | 0 | 0 | 4 |
| Spec 16 alone | `c806ca81` | [52349654012](https://github.com/Tracymao/soccernity-mvp/actions/runs/52349654012) | 9 | 0 | 0 | 0 |
| Spec 24 alone | `c806ca81` | [52350478061](https://github.com/Tracymao/soccernity-mvp/actions/runs/52350478061) | 6 | 0 | 0 | 1 |
| Spec `94-c` alone | `e8337aea` | [52353015161](https://github.com/Tracymao/soccernity-mvp/actions/runs/52353015161) | 10 | 0 | 0 | 0 |

The whole suite was run a second time only because the admin sentences and spec `94-c` changed after the first.

### Skips, all by design

| Run | Test | Why |
|---|---|---|
| (a) | `15-second-run-new-work.spec.ts:630` | needs a fresh API process |
| (a) | `17-contest-phases-test-clock.spec.ts:582` | single-phase test |
| (a) | `17-contest-phases-test-clock.spec.ts:589` | single-phase test |
| (a) | `24-b271-admin-two-factor.spec.ts:380` | needs two-factor enforced; it ran and passed in run (c) |
| (c) | `24-b271-admin-two-factor.spec.ts:317` | the "Turn off" test cannot run with two-factor enforced; it ran and passed in run (a) |

### Comparison with the last clean run (FX14, `aa9be84`)

| | FX14 (`aa9be84`) | This run (`e8337aea`) |
|---|---|---|
| Tests | 1,945 | 1,971 |
| Passed | 1941 | 1967 |
| Failed | 0 | 0 |
| Flaky | 0 | 0 |
| Skipped | 4 | 4 |
| Test minutes | 255.8 | 259.5 |

The 26 extra tests are the new `94-` files. The staff upload spec that step 6.10 asks for by name
(`68-admin-media-upload`) ran and passed (9 of 9).

### Failures

None. No file had to be run again.

## Records

- Register Section 532 and Decision Log #1002 (no full suite on the real domains) and #1003 (the line "If you
  disagree, contact us."); one status-log bullet.
- `docs/launch-gate-runbook.md`: result lines for 6.5, 6.10, 6.11 (now closed), 6.12 and 6.15, the summary table, the
  card step wording in 6.12, and runbook question F19 marked answered. The 6.5, 6.11 (a), 6.12 and 6.15 results are
  founder statements and founder-supervised checks; this session did not verify them.

## Not covered, and worth knowing

- Nothing in this branch was checked on staging or on the real domains.
- A suspended account cannot sign in, so its "Account suspended" row, with "If you disagree, contact us.", can be read
  only once the account is active again. Spec `94-c` reinstates the account before reading it.

## For the UI/UX session (Figma)

Visible changes since `aa9be84`.

1. **Admin Report Detail and Moderation Queue, Open Reports.** "The reported person gets a notice in the app that says
   what was decided. They are not told about a dismissed report." The words about a deactivated room sending no email
   are gone from both. (FX15)
2. **Web notifications, the reported person's four action rows.** Each ends "If you disagree, contact us." and opens
   Contact Us. (FX15)
3. **Web notifications, report outcomes.** A worded row for each outcome on both sides, with the whistle icon, in place
   of "You have a new notification". (#1429)
4. **Email.** The reporter of a room now gets the outcome email when it is deactivated. (#1429)
5. **Web `/search`.** The Trending, News and Sport tabs show their own results and empty states. #1425 records that
   these states were drawn in Figma.
6. **Web, two tabs.** The other tab is redrawn signed out, or for the new account. No new screen. (#1428, #1430)
7. **Web, push settings and the Leaderboard club search.** Behaviour only; no change to how they look. (#1432)

## Held for the founder

Nothing is held from this run.
