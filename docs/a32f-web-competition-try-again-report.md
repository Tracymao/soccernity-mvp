# A32-F: web Competition error buttons say "Try again"

Date 2026-12-20. Branch `sprint-6/a32f-web-competition-try-again`, one pull request into `main`, not merged by the agent. Decision Log #960, register Section 501 (taken on `main` at `0ff73f1`; another builder may renumber after merge).

**Counts:** copy entries changed 3 of 3; visible "Retry" found elsewhere 0; tests updated 6 files (16 lines); slots checked 5, fixed 0; tests run: `CompetitionsPage.test.tsx`, `CompetitionDetailPage.test.tsx`, `CompetitionEnterPage.test.tsx`, `CompetitionPredictPage.test.tsx`, `CompetitionVotePage.test.tsx`, `CompetitionBoard.test.tsx` (6 files, 114 tests, all pass, one worker), plus eslint on the 7 touched files and `tsc --noEmit` for `apps/web` (both clean).

Founder decision 2026-12-20: a load error offers "Try again", never "Retry". A32-D did the admin app. This does the web Competition pages.

## 1. The copy entries

All in `apps/web/src/pages/competitions/competitionCopy.ts`. Only the three `retry` values changed.

| Line | Object | Now |
|---|---|---|
| 19 | `COMPETITION_COPY` (list and detail) | `retry: "Try again"` |
| 105 | `COMPETITION_PLAY_COPY` (predict row) | `retry: "Try again"` |
| 296 | `COMPETITION_RESULTS_COPY` (leaderboard board) | `retry: "Try again"` |

## 2. Who reads them

Each place reads the entry. None has a literal "Retry" of its own, so no other source file changed.

| File | Line | Reads |
|---|---|---|
| `CompetitionsPage.tsx` | 187 | `copy.retry` (`COMPETITION_COPY`) |
| `CompetitionDetailPage.tsx` | 204 | `copy.retry` (`COMPETITION_COPY`) |
| `CompetitionPredictPage.tsx` | 108 | `copy.retry` (`COMPETITION_PLAY_COPY`) |
| `CompetitionScreen.tsx` | 49 | `base.retry` (`COMPETITION_COPY`), the shared `CompetitionError` block |
| `CompetitionBoard.tsx` (in `pages/leaderboard`) | 26 | `copy.retry` (`COMPETITION_RESULTS_COPY`) |

`CompetitionEnterPage.tsx` and `CompetitionVotePage.tsx` have no button of their own. They render `CompetitionError`, so they get the new text through `CompetitionScreen.tsx`.

## 3. Search for visible "Retry"

Searched all of `apps/web/src` and `packages/shared` for the word as a button, link, `aria-label`, `title`, heading or any quoted string. Found no visible "Retry" outside the three entries.

| File | Line | What it says | Result |
|---|---|---|---|
| `sports-hub/MatchCentrePage.tsx` | 166 to 172 | `RetryButton` renders the text "Try again" | Left. It already says "Try again" |
| `community/MediaUploadTray.tsx` | 243 to 245 | the upload row button says "Try again" | Left |
| `community/CommunityPage.tsx`, `PostPage.tsx` (the `community-retry` buttons) | n/a | say "Try again" (a test already checks this) | Left |
| `competitions/CompetitionScreen.tsx` | 2 | code comment: "error with Retry" | Left. A comment, not visible text, and the brief said change nothing not listed |
| `community/MediaUpload.css` | 177 | CSS comment: "Remove, Cancel upload, Retry" | Left. A comment |
| `api/twoFactorRecovery.ts`, `api/emailChange.ts`, `twoFactor/TwoFactorRecoveryRequest.tsx` | various | the `Retry-After` HTTP header, in code and comments | Left. Not visible text |
| many pages | various | `onRetry`, `setRetrying`, `retrying`, `RetryButton`, `parseRetryAfter` and similar names | Left. Names stay as they are |

Tests, snapshots and scripts that check the word:

- The six Competition test files listed in the brief. Updated (section 4).
- `banter/banterPremium.test.ts:561` checks that banter source does not contain `Retry`. Still true. Not changed.
- `pagesSweepStates.test.ts` (the shot script). Every `Retry` in it is in an admin state (`how`, `notes` or an old `ready`), and A32-D already set those `ready` waits to "Try again". No web Competition state waits on "Retry": the web Competition error states wait on `/Competitions/` then `after: /couldn.t|try again/i` (list error) or `ready: /Couldn.t|try again/i` (detail error). Both already match "Try again". File not changed. The prose in `how` and `notes` was left alone, as asked.
- No snapshot files contain the word.

## 4. Tests updated

Six files, 16 lines. Every `name: "Retry"` is now `name: "Try again"`, and the test titles that named the button now say "Try again".

| File | Lines changed |
|---|---|
| `CompetitionsPage.test.tsx` | 2 (title, button name) |
| `CompetitionDetailPage.test.tsx` | 2 |
| `CompetitionEnterPage.test.tsx` | 2 |
| `CompetitionPredictPage.test.tsx` | 5 (two titles, three button names) |
| `CompetitionVotePage.test.tsx` | 2 |
| `CompetitionBoard.test.tsx` | 3 (title, two button names) |

## 5. Width

"Try again" is about 30 px wider than "Retry" at this size. None of the five slots has a fixed width. Each button sizes to its text, so nothing needed fixing. I read the CSS. I did not measure it in a browser.

| # | Slot | Width rule | Answer |
|---|---|---|---|
| 1 | List error (`CompetitionsPage.tsx`) | `.competition-button` is `inline-flex`, `padding: 8px 24px`, no width, no `nowrap`; its parent `.competition-status` is a centred flex column | Sizes to its text. Fine |
| 2 | Detail error (`CompetitionDetailPage.tsx`) | same `.competition-button` in the same `.competition-status` column | Sizes to its text. Fine |
| 3 | Predict row retry (`CompetitionPredictPage.tsx`) | `.competition-button--small` only sets `padding: 8px 16px`. It sits in `.competition-match__state`, a `flex-wrap: wrap` row with `gap: 8px` | Sizes to its text. At 390 the card is about 320 px wide inside (the match card drops to 12 px side padding under 480 px). The button is about 100 px, so it fits on the line, and if the "Not saved." text is long, the button wraps to the next line instead of squeezing. Fine |
| 4 | Shared error block (`CompetitionScreen.tsx`, used by Enter, Vote and Predict loads) | same `.competition-button` in `.competition-status` | Sizes to its text. Fine |
| 5 | Leaderboard board (`CompetitionBoard.tsx`) | `.lb-load-more`, `padding: 10px 20px`, no width; under 480 px it only gets `min-height: 44px`. Its parent `.lb-status` is a centred block | Sizes to its text. Fine |

Slots checked 5, fixed 0. The 44 px minimum height is untouched, so the tap size is the same.

## 6. Shots

Layout did not change, so no shots were retaken. `docs/screens/a32f/` was not created. Existing shots that show "Retry" for web Competition error states were not renamed or deleted.

## 7. What I did not run

A real browser, a real phone, Safari, Firefox, the shot script, the full suite, a build, e2e. Only the six Competition test files were run, in one process with one worker.

To run the tests I installed the web and shared workspaces from the lockfile (`npm ci --ignore-scripts`, no scripts, no package file changes). `node_modules` is not committed.

## 8. Found and not changed

- Two code comments still say "Retry" (`CompetitionScreen.tsx` line 2 and `MediaUpload.css` line 177). Not visible. Left because the brief said change nothing not listed. They can change in any later pass that touches those files.
- A32-D's register entry (Section 497) said the web pass was needed for "Competitions list, detail, enter, predict, vote and the competition board". Enter and Vote have no button of their own. They use the shared error block, so the three entries cover all six pages. Forward-pointer added to that entry.
- The ten `Competition (web)` Figma frames still say "Retry". A32-G redraws them once this is merged. No Figma file or doc was touched here.
