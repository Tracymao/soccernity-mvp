# A32-D: admin "Try again" everywhere, and the cause of three screen differences

Date 2026-12-20. Branch `sprint-6/a32d-admin-try-again-and-pixel-causes`, one pull request into `main`, not merged by the agent. Decision Log #956, register Section 497 (taken on `main` at `bf994ed`; another builder may renumber after merge).

**Counts:** buttons changed 16 of 16; other visible "Retry" found 0 in the admin app (3 strings in the web app, reported only); tests updated 14 files (13 admin, 1 web sweep script that waits on the admin button); Job 2 causes found 3 of 3, fixed in code 0, left for Figma 3, not found 0; tests run: the 13 admin test files (394 tests, all pass), eslint on the 29 touched TS and TSX files, `tsc --noEmit` on `apps/admin`.

## Job 1: "Retry" to "Try again"

Only the visible button text changed. No class, prop, state or function was renamed (`retryList`, `admin-dashboard__error-retry`, `ct-link--button` and the rest stay).

### The 16 buttons

All 16 now read "Try again". Line numbers are the same as in the brief (one text line each).

| # | File | Slot | Fits at 1280 | Fits at 480 (narrowest shot) |
|---|---|---|---|---|
| 1 | `DashboardPage.tsx` | text in a flex row next to the message | yes | yes, with one guard (see below) |
| 2 | `activity/AuditLogPage.tsx` | link inside the banner paragraph | yes | yes |
| 3 | `users/UserDetailPage.tsx` | link after the message | yes | yes |
| 4 | `users/IncorrectDetailsReportsPage.tsx` | link after the message | yes | yes |
| 5 | `users/UsersPage.tsx` | link after the message | yes | yes |
| 6 | `users/GuardianNoticesSection.tsx` | link after the message | yes | yes |
| 7 | `users/CorrectDobPage.tsx` | link after the message | yes | yes |
| 8 | `moderation/ContactEnquiriesPage.tsx` | link inside the banner paragraph | yes | yes |
| 9 | `moderation/HeldInvestigationsPage.tsx` | link after the message | yes | yes |
| 10 | `moderation/ModerationQueuePage.tsx` | link after the message | yes | yes |
| 11 | `media/MediaLibraryPage.tsx` | link after the message | yes | yes |
| 12 | `competitions/ResultsStates.tsx` | its own line under the callout | yes | yes |
| 13 | `categories/CategoriesPage.tsx` | link after the message | yes | yes |
| 14 | `suspected-illegal/SuspectedIllegalListPage.tsx` | outline button in its own block under the callout | yes | yes |
| 15 | `username-reviews/UsernameReviewsPage.tsx` | small outline button in its own block under the callout | yes | yes |
| 16 | `settings/SettingsRolesPage.tsx` | link after the message | yes | yes |

How I know (from the CSS, not from a browser):

- None of the 16 sits in a fixed-width slot. No `width`, `min-width` or `max-width` is set on any of the buttons or on the block that holds them. The narrow shell starts at 1023 px (`NARROW_SHELL_QUERY`), and the narrowest shots in `docs/screens/` are at 480.
- Thirteen are inline buttons in a paragraph (`us-link`, `mod-link`, `med-link`, `ac-link`, `rl-link`). A button is one unit on a line, so if "Try again" doesn't fit on the rest of the line it moves to the next line whole. It is about 55 to 60 px wide against about 35 for "Retry", and a line at 480 is about 400 px.
- Two are `mod-btn` buttons (`inline-flex`, sized to their text plus padding). One is `ct-link--button` under the callout. All three size to their text.
- **One slot was changed.** The Dashboard error line is the only error line that is a flex row (`.admin-dashboard__error`, `display: flex`). The message there is the API's own words, so it can be any length. "Retry" was one word and could never wrap. "Try again" is two words, so next to a long message the button could have shrunk to "Try" over "again". I added `flex: none; white-space: nowrap;` to `.admin-dashboard__error-retry` in `DashboardPage.css`. With the normal short message ("Couldn't load dashboard stats.") nothing moves. This wrapping case is reasoned from the CSS. I did not see it happen, because I had no browser.

### Every other "Retry" or "retry" found in the admin app

I searched `apps/admin` (code, CSS, tests, README) for `Retry` and `retry`, with and without capitals.

| Where | What | What I did |
|---|---|---|
| `users/InviteMembersPage.tsx` 36 to 212 | State variable `retryList`, `data-testid="retry-note"`, comment. The visible note reads "Trying again with the N addresses that couldn't be sent." and the buttons on that page already say "Try again" (lines 159, 316) | No visible "Retry". Left. |
| `media/media.css` 66 | Comment: "so the text and Retry stay inline" | A comment, not visible. Left (the brief says change nothing that isn't listed). The button it names now says "Try again". |
| `DashboardPage.css` 30 | Class `admin-dashboard__error-retry` | Class name. Left. |
| `search/SearchPage.tsx` 560, `search.css` 239 | Class `se-btn--retry` | Button already says "Try again". Left. |
| `tournaments/AgeProofReviewPage.tsx` 356 and others | `retryFile`, `retry` in code and comments | Button already says "Try again". Left. |
| `tournaments/README.md`, `AgeProofsQueuePage.tsx`, `tournamentShared.tsx` comments | The word "retry" in prose | Not visible text. Left. |
| `aria-label`, `title`, headings, empty-state text | none say "Retry" | Nothing to change. |
| Test titles with a lower-case "retry" (for example "surfaces a real backend error with a retry") | The word as a plain noun | Left. Only titles that named the button "Retry" were changed. |

The admin app already said "Try again" on the Contest pages, Articles, Search, the age-proof review, the invitation pages and the load-more errors.

### "Retry" in the web app and `packages/shared` (report only, nothing changed)

- `apps/web/src/pages/competitions/competitionCopy.ts` lines 19, 105 and 296: `retry: "Retry"` in `COMPETITION_COPY`, `COMPETITION_PLAY_COPY` and `COMPETITION_RESULTS_COPY`. These are visible button texts (Competitions list, detail, enter, predict, vote, and the leaderboard competition board). The web tests that look for them are `CompetitionsPage`, `CompetitionDetailPage`, `CompetitionEnterPage`, `CompetitionPredictPage`, `CompetitionVotePage` and `CompetitionBoard` (`name: "Retry"`). So "the web app already does this" is true for most pages but not for these three copy blocks. This needs a web pass, with those tests changed with it.
- Comments only: `CompetitionScreen.tsx` line 2 ("error with Retry"), `MediaUpload.css` line 177.
- `banterPremium.test.ts` 561 asserts the Banter pages do not say "Retry". Fine as is.
- Other matches are `Retry-After` headers and variable names. `packages/shared` has none.

### Tests

- 13 admin test files updated (`DashboardPage`, `auditLog`, `guardianNotices`, `userDetailDob`, `holds`, `incorrectDetailsReports`, `UsersPage`, `contactEnquiries`, `CompetitionResults`, `media`, `suspectedIllegal`, `usernameReviews`, `settingsRoles`): every `name: "Retry"` and `press("Retry")`, and eight test titles that named the button.
- Another test that checks the word, found by search: `apps/web/src/pages/pagesSweepStates.test.ts` is the Playwright shot script (it is not run by vitest). Seven admin states had `ready: "Retry"`, which waits for the button to appear. If left, the next shot run would time out on those states. I changed those seven to `ready: "Try again"`. The `how` and `notes` prose in that file still says "Retry" for those admin states and for the Activity states; it is description only, so I left it. Not run.
- `AgeProofSetAside.test.tsx` uses `/try again|retry|load more/i`, which still passes.

### Checks that ran

- eslint on the 29 touched TS and TSX files (the one CSS file isn't linted): clean.
- `tsc --noEmit -p apps/admin/tsconfig.json`: clean.
- vitest on the 13 files, one worker, no file parallelism: 13 files, 394 tests, all pass.

There was no `node_modules` in this container, so I ran `npm ci` for the admin and shared workspaces only, with scripts off. No dependency was added and `package-lock.json` is unchanged.

### Shots

None retaken. Job 1 changes the button text and nothing else in how any page lays out (the one CSS line only matters with a long message). Job 2 changes no code. The existing error-state shots of these 16 pages still show "Retry"; they were not renamed or deleted, and they are one text change behind the code.

## Job 2: causes of three screen differences

Method. The shot gives the real position of each element (I read pixel rows from the 1280 PNG). The Figma frame was read, not edited (node metadata only). The CSS then has to reproduce the shot's numbers exactly. In all three cases it does, so the causes below are not guesses.

**One cause behind all three.** The Figma frames give every text an explicit line height (13 and 14 px text at 20, 18 px titles at 24). In the code, three places leave the line height unset, so the browser uses "normal" (16 px for 13 px Inter, 17 px for 14 px, 21 px for 18 px). The text is the same size and the screen is simply shorter. Nothing is wrapped, doubled or stray, and no margin is wrong. Each rule is shared with other pages, so changing it is a design call, not a one-line mistake. **I changed nothing in code for Job 2.** The shots are the reference for A32-E (the brief says it draws against the final code).

### 1. Suspected illegal list, Figma `7074:64435`, shot `web-states-sweep-3/admin-suspected-illegal-list-populated-after-1280.png`

- **Cause.** The back link row ("← Media review", `.media-heading` holding a `.mod-link`) is 16 px high in the code, because `.mod-link` sets a font size and no line height. Figma's "Heading row" `7379:69706` is 24 px high (link text 20 px high, 2 px down). The 8 px difference is exactly that row. Everything below sits 8 px higher in the shot (header 522 against 530). The note, the filter card and the table are all the same size in both.
- **Numbers for the Figma builder (shot, 1280, x from 301):**
  - Heading row: x 301, y 298, w 1098, h 16. The link text box is x 301, y 298, w about 98, h 16 (glyphs x 302 to 399, y 301 to 311).
  - Note (2 lines at 20 px): y 334, h 40 (glyph rows 339 to 351 and 359 to 371).
  - Filter card: y 394, h 108 (the select box is y 438, h 44; "Apply filter" is 40 high).
  - Table header row: y 522, h 40. Rows 52 high at 562, 614, 666, 718.
  - In frame `7379:69705` that means: Heading row h 24 to 16, link y 2 to 0, Note y 44 to 36, Card — Filter y 104 to 96, Table y 232 to 224.
- Not changed in code. The alternative, if the founder wants the code to match the frame instead, is `line-height: 20px` on `.mod-link` with a 24 px row, but `.mod-link` is used on about ten other pages, so it would need its own pass.

### 2. User detail, Figma `6647:25540`, shot `web-states-sweep-3/admin-user-detail-populated-after-1280.png`

- **Cause.** Four things add up to 30 px, all from unset line heights except the first:
  1. +3: the title row is 32 px high in the code (the "Back to users" button is 32, the title is 29), so everything under the header starts 3 px lower than on other pages (search bar at y 185, not 182; content at y 301, not 298).
  2. −3: the "Account" card title (`.us-card__title`, 18 px, no line height) is 21 px high, Figma 24.
  3. −27: nine Account rows (`.ud-fields__row`, 14 px values, no line height) are 17 px high, Figma 20. The row gap is 14 in both, so the pitch is 31 in the shot and 34 in Figma. Nine rows at 3 px each make 27.
  4. −3: the "Support actions" card title is also 21 px high, Figma 24.
  - 3 − 3 − 27 − 3 = −30. The Support actions dividers are at y 764 and 833 in the shot and 794 and 863 in Figma, and the Support card's own spacing (12 above and 17 below each divider, 69 apart) matches exactly.
- **Numbers for the Figma builder (shot, 1280, x from 301):**
  - Content starts y 301 (Figma 298). Account card: y 301, h 338. Title h 21 (glyph rows 325 to 338).
  - Rows: y 354, 385, 416, 447, 478, 509, 540, 571, 602, each h 17, gap 14 (value glyph rows 357 to 370 for the first, 605 to 616 for the last). Label column x 321, value column x 497.
  - Support actions card: y 659, h 251. Title h 21 (glyph rows 682 to 699). Account row at y 712 (h 40), first divider y 764, Username row y 781 (h 40), second divider y 833, Date of birth row y 850 (h 40).
- Not changed in code. The option, if wanted: `line-height: 20px` on `.ud-fields__row dd` and `24px` on `.us-card__title` would give the frame's numbers, but `.us-card__title` is on many pages.

### 3. Daily point caps, Figma `8031:245528`, shot `web-states-sweep-3/admin-points-caps-loaded-after-1280.png`

- **Cause.** The guess in A32-C (a note that wraps in the shot and not in the frame) is wrong. The note is two lines in both. The difference is the line height: `.rl-note` (13 px) has none, so its two lines are 16 px each (box 32, Figma 40). The two field labels (`.rl-field span`, 13 px, no line height) are 16 high, Figma 20. The help text has 20 px lines in both. 8 + 4 + 4 = 16 px, so the shot's Save button is 16 px higher (y 642 against 658). A32-C measured 14; the real figure is 16.
- **Numbers for the Figma builder (shot, 1280, x from 301):**
  - Back link: y 298, h 16 (same as Figma).
  - Note: y 334, w 1098, h 32 (glyph rows 337 to 349 and 353 to 365).
  - Form: y 386. Field 1: y 386, h 112. Label h 16 (glyph rows 389 to 401). Input y 408, w 520, h 44. Help y 458, h 40 (glyph rows 463 to 475 and 483 to 495).
  - Field 2: y 514, h 112. Label glyphs 517 to 529. Input y 536 to 579. Help y 586, h 40.
  - Save button: y 642, h 40, x 301.
  - In frame `8031:245664` that means: Note h 40 to 32, Form y 96 to 88, each label h 20 to 16, Input y 26 to 22, Help y 76 to 72, Field h 116 to 112, second Field y 132 to 128, Save y 264 to 256.
- Not changed in code. `.rl-note` and `.rl-field span` are also used by the Roles and Add role pages, which matched their frames, so changing them here would move those.

### Left, not looked at

- Incorrect-details reports header (3 px), as instructed.

## What I did not run

A real browser, a real database, Safari, Firefox and a real phone. No Playwright, no dev server, no build, no e2e, no full suite. The widths in Job 1 and the element boxes in Job 2 come from the CSS and from pixel rows in the saved shots, not from a live page. The Figma frames were read only; the file was not edited (no version saved, no node changed).

## Not changed (found on the way)

- The three web "Retry" strings and their six web tests (above).
- The `how` and `notes` prose in `pagesSweepStates.test.ts` that says "Retry".
- The comment in `media.css` that quotes the old button text.
- Existing shots that show "Retry".
- The Figma frames for these 16 error states, which A32-C already noted still say "Retry" in places. A32-E should draw "Try again".
