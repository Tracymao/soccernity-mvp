# Web states screenshots, second pass (A20-A)

Branch: `claude/optimistic-clarke-pptpbu` (the session's own branch; the brief named `sprint-6/web-states-screenshots-2`). Decision Log #903, register Section 444. The brief said "next free": `main` at `ab0e5a1c` held #901 / Section 442, and the open branch `claude/charming-noether-kwdvuy` (A20-E) already takes #902 / Section 443, so this entry takes #903 / 444. Other A20 pairs may renumber after merging. Date 2026-12-11. Not merged. No product code, style, route, copy, API, migration or dependency changed.

## What was added

51 states, 102 PNG files (each at `-after-1280` and `-after-390`) in `docs/screens/web-states-sweep-3/`, plus one new "not captured" row. INDEX.md and index.json are extended (nothing already in INDEX was retaken). The runner `apps/web/src/pages/pagesSweepStates.test.ts` gained two suites (`competition-gaps`, `club-profile-gaps`), an `abort` reply option (a refused connection), and `SWEEP_ONLY=state-a,state-b` to re-take single states. Everything runs in headless Chrome with every API call mocked through `page.route`, reduced motion on.

Run (from `apps/web`, dev server up with `npx vite --port 5199`):
`SWEEP_STATES=1 npx vitest run src/pages/pagesSweepStates.test.ts -t "competition-gaps"` and `-t "club-profile-gaps"`.

### Competition (31)

| Group | States (file prefix `competition-` unless noted) |
|---|---|
| Results | `results-placed` (commentary, you 4th, "You" row tagged), `results-did-not-place`, `results-not-entered`, `results-show-more`, `results-show-more-loading`, `results-show-more-error`, `results-no-placings`, `results-private-leaderboard`, `results-prediction-accuracy`, `results-hand-scored`, `notifications-competition-rows` (competition_opens, competition_results, competition_placed, each linking to `/competitions/:id`) |
| Detail | `detail-prediction-not-entered` |
| Predict | `predict-rows` (one pick saved, one empty), `predict-rows-locked-voided` (open, empty, locked, voided), `predict-loading`, `predict-error`, `predict-not-eligible` |
| Enter | `enter-confirm`, `enter-youre-in`, `enter-empty`, `enter-refused`, `enter-loading`, `enter-error`, `enter-closed`, `enter-limit`, `enter-not-eligible` |
| Vote | `vote-sensitive` (blurred behind the cover until the viewer reveals it), `vote-still-checked` (own file not public yet), `vote-move-offer`, `vote-error`, `vote-loading` |

Notes: "Commentary" results already exist as `competition-detail-published-results` (commentary, three rows); `results-not-entered` is the same render under its own name so the Figma frame can point at it. `results-placed` adds the "You placed 4th" panel and the tagged "You" row, which the older shot never showed.

### Clubs (14)

| Group | States |
|---|---|
| Which Club Do I Represent | `which-club-changed-selection`, `which-club-saving`, `which-club-saved`, `which-club-save-failed` (500, no body message: "Couldn't update your represented club (500)."), `which-club-save-failed-network` ("Couldn't reach the Soccernity server."), `which-club-load-failed` |
| Club Picker (`/signup/clubs`) | `club-picker-joined`, `club-picker-joining`, `club-picker-join-failed`, `club-picker-verify-email`, `club-picker-no-match`, `club-picker-load-more-loading`, `club-picker-no-clubs-yet`, `club-picker-search-focused` |

Already in INDEX, so not retaken: `club-picker-signup-loading` (the spinner; I opened it: a green spinner in a bordered box under the search). The A19-D report's "no frame" for it is a Figma gap, not a Dev gap.

### Profile (6)

`profile-own-minor-posts-populated`, `-posts-empty`, `-media-populated`, `-media-empty` (the guardian contact line, own profile), `profile-own-pinned-final-entry-revealed`, `profile-other-pinned-final-entry-revealed` (`/contest/current` answers `final_live`, so the card is unlocked with counts and buttons on). The other-person one looks the same as the older `profile-other-pinned-final-entry`, which got the same unlocked card by a 500 on `/contest/current`; this one reaches it on purpose.

## Opened

All 51 states were looked at on contact sheets (1280 at half size, top 1100 px; 390 crops of the top 1400 px). Opened at full size, one per group or more: `competition-results-placed` (1280), `competition-results-show-more-error` (1280, before the fix below), `competition-predict-rows-locked-voided` (1280), `competition-enter-youre-in` (390), `competition-vote-move-offer` (1280), `which-club-saved` (1280), `club-picker-verify-email` (390), `profile-own-minor-posts-populated` (1280). The other 43 states were read on contact sheets only, so small text is not read pixel for pixel.

One capture bug found and fixed: after pressing Show more the page scrolled and the fixed "Skip to main content" pill showed in the 1280 shots of `results-show-more-loading` and `-error`. Both are re-taken from the top of the page; I checked the corner pixel is white (no pill).

## Open: is this a feature?

Nothing was archived. Each is for the founder:

1. **`club-picker-confirmation`** (the ninth id in the A19-D Club Picker list: `7699:147342` desktop, `7699:147411` mobile; I took the order from the report and did not open Figma). The code has an optional `confirmationMessage` prop on `ClubPickerStep.tsx` (the "Account created" text above "Join a club"), but `ClubPickerRoute` passes nothing and `RegisterStep` no longer mounts the picker. No route shows it. Not rendered, not captured.
2. **`club-picker-profile-picker`**: no picker on the profile today. A20-G builds one on Edit Profile; this row stays until that merges.
3. **`muted-accounts-empty`**: there is no list of muted people today. A20-F builds one.
4. **`profile-picture-crop`**: the avatar uploads as chosen; there is no crop step (Decision Log #412). Frame id not in this task's inputs.
5. **`username-review-reinstated`**: stays (Decision Log #467). The server never returns `reinstated`.
6. Not touched, as instructed: the Final-week showcase sets (Decision Log #400 E10) and the old Promo / Contest Carousel Banner `2130:3389`.

## Code only (the code ships it; the Figma ledgers never named a frame)

Screenshot names so the Figma builder can draw them: `competition-results-hand-scored`, `competition-results-show-more-error`, `competition-vote-error`, `competition-predict-rows-locked-voided` (locked and voided rows; I did not find them in the A19-C ledger), `which-club-save-failed-network`, `competition-results-prediction-accuracy`, `competition-enter-limit` (You're in card plus the limit note), `club-picker-search-focused` (the focus ring), `club-picker-load-more-loading`.

## Possible code defects (not changed)

1. Mobile results score cell clips "92% accuracy" to "92% accurac" (`competition-results-prediction-accuracy-after-390.png`, first row). Matches defect 2 in the A19-C report.
2. `ClubRepresentationPage.tsx` line 110: the fallback "Couldn't save your represented club. Try again." can never show, because `authedFetch` and `setRepresentedClub` throw `UsersApiError` for every failure. What people see is the server's message, or "Couldn't update your represented club (500)." or "Couldn't reach the Soccernity server.". The copy in the Figma frame ("Couldn't save …") therefore matches no reachable state.
3. The "Your vote" chip on the vote tile is plain text (`competition-chip--entered` has no rule); visible in `competition-vote-move-offer-after-1280.png`.
4. On the own profile of a minor the "Guardian consent status" badge shows for a fixture with `isMinor: true` and no consent state; I did not check what the real API sends.

## Checks and tests

Lint (`eslint`) and typecheck (`tsc --noEmit`) of `apps/web`: clean, run once. Only the two runner groups were run (51 states, all captured, no failures). No full suite, no API tests, no build, no e2e.

The brief asks for a CSS test file for "your area" but names none, and no style sheet changed here, so none was added. Contrast numbers: none computed, nothing was restyled.

## Not checked

Real phone; Firefox; Safari; screen reader; keyboard-only beyond the one focus shot; forced colours; real API responses (every body is a hand-written fixture, shapes taken from `api/competitions.ts`, `api/clubs.ts`, `api/users.ts`); real data volumes; the runner's list of unmocked API calls (vitest hid the console, so I did not read it; a missing mock would show as a wrong state, and none did on the sheets); dark mode.

## Noted but left out

- `club-picker-joined` and `-join-failed` show the first card with a dark border because the pointer is still over it after the click.
- Fixture caveat: `which-club-*` marks Riverside FC as saved; the older `which-club-do-i-represent` shot marks it by `ME.representedClub` (id `club-1`, name "Lagos Lions"), so the two shots label the same id differently.
- `competition-enter-empty` shows a disabled Continue and "Write a new post" under "You have no posts to enter yet." That is what the code renders.
