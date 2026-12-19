# A32-A: screenshots of the Sports Hub list states and the admin screens

Branch `sprint-6/a32-screenshots-sports-hub-list-admin`. Screenshots only: no product code, CSS, copy, API, other test, Figma file or Figma doc was changed (Decision Log #947, register Section 488). Dev numbers seen on `main` (fetched first, at `e95f490`): last Decision Log **#945**, last register section **486**, last B-number **B-487**. When this branch was merged with `main` at `552fa68`, `main` had taken #946 and Section 487 (A33-A), so this work is numbered **#947 / Section 488**.

**Pages not reached: none.** Every page and tool in the brief's four admin groups got at least some of its states. What did not happen is the brief's "open every shot at full size before listing it": **only 36 shots were opened one by one at full size**; a further 192 were looked at on contact sheets (12 per sheet, reduced size) and the rest were not looked at by a person at all. Details under "Not checked" below. Fifteen states could not be reached and are listed with the reason.

**Counts:** states in scope 930; shots taken 859 (12 Sports Hub files + 847 admin files, for 819 new states); already current 94 (the earlier `docs/screens/web-states-sweep-3/admin-*-after-1280.png` files, added 2026-12-12 and 2026-12-14 by A25-A and later, so after the admin restyle of Decision Log #750; three of them also got narrow files here); not reachable 15 (13 new, 2 that the earlier sweep already lists); pages not reached 0; shots opened at full size 36.

How the 930 adds up: 6 Sports Hub list states (the 5 asked for plus one with the stories column); 909 admin states in `index.json` (813 new, 96 earlier, of which 2 earlier ones are the "not reachable" rows); 13 new states that could not be reached; 2 states that could be reached but were not taken (see "Reachable, not taken"). 913 states have files; 907 of the 909 admin rows are captured.

None of this was run against a real API, a real database, a real phone, Safari or Firefox. Every call was answered by a `page.route` mock written in the runner; the browser was headless desktop Chromium, with reduced motion on for every shot. The Sports Hub list was shown signed out; the admin app was shown as the super admin (`ADMIN_ME`) unless a row says another role.

**Merge with `main` (`552fa68`).** After the PR went up, `main` took A33-A, which changed the admin Users list and user detail: the account status pill now reads "Active" and not the raw value "active", and the user detail has a deletion-wait line for an account waiting for deletion. The 51 `admin-users-*` and `admin-user-detail-*` states were retaken against the merged code (33 pictures changed; the other 18 were byte-identical); `admin-user-detail-notices-on-after-1280.png` was opened at full size and shows "Active". **Not taken:** a user detail for an account in the deletion wait (the new A33-A line and "Waiting for deletion" label); no state for it exists in this round. No other admin or Sports Hub file touches code that A33-A changed, so the rest were not retaken, but that is judged from the file list of the merge, not from retaking them. The "36 opened at full size" count above does not include this extra look.

## What changed

| Path | Change |
| --- | --- |
| `apps/web/src/pages/pagesSweepStates.test.ts` | The runner (skipped unless `SWEEP_STATES=1`). New states, mocks and helpers only; three small runner features: a `merge` flag so a narrow retake adds files to an existing INDEX row, a `SWEEP_MATCH` name filter, and `SWEEP_FAILSHOT=<dir>` that writes a debug picture outside the repo when a state fails. |
| `docs/screens/web-states-sweep-3/` | 859 new PNGs; `INDEX.md` and `index.json` regenerated (merged, not replaced). No existing file deleted or renamed. |
| this report, `docs/build-register.md`, `docs/project-status-log.md` | Records. |

## Group 1: Sports Hub list, signed out, 1280 and 390

Route `/sports-hub?date=<tomorrow>` (the real tomorrow, 2026-12-20, so the date label is real). Reduced motion on. Files are `sh-list-<state>-after-1280.png` and `-after-390.png`.

| State | Files | How reached | Figma frame |
| --- | --- | --- | --- |
| `sh-list-populated` | 1280, 390 | `GET /sports/fixtures` answers 6 scheduled matches in Premier League and La Liga; 4 leagues in the sidebar; no stories column because `GET /articles` answers an empty list | no frame yet |
| `sh-list-populated-with-stories` (extra) | 1280, 390 | as above, with `GET /articles` answering three articles, so "Most Recent Stories" shows | no frame yet |
| `sh-list-loading` | 1280, 390 | `GET /sports/fixtures` held open: the six-card skeleton | `7490:105347` (loading, mobile); desktop: no frame yet |
| `sh-list-error` | 1280, 390 | `GET /sports/fixtures` answers 500: "Couldn't load this right now. Please try again." | `7490:105790` (error, mobile); desktop: no frame yet |
| `sh-list-empty` | 1280, 390 | fixtures answer an empty list: "No matches scheduled for this date." | `7490:104835` (empty, desktop); `7490:106210` (empty, mobile) |
| `sh-list-empty-date-picker` | 1280, 390 | empty list, the calendar button pressed (the native date picker opens) | no frame yet |

The date picker is the browser's own native popup, drawn by headless desktop Chromium. At 1280 it is visible; at 390 the same desktop popup is clipped by the viewport edge, so that file is **not** what a phone shows (a phone shows its own system picker, which this runner cannot show).

## Group 2: admin screens

Shots by page group. Every row of every shot (state, widths, source, how reached) is in the appendix at the end of this report; `INDEX.md` and `index.json` carry the route, fixture and notes in full.

| Page group | States | Files (earlier ones included) | of which earlier |
| --- | ---: | ---: | ---: |
| Activity | 14 | 14 | 0 |
| Articles | 29 | 31 | 3 |
| Categories | 16 | 16 | 0 |
| Clubs | 24 | 25 | 0 |
| Competitions | 31 | 32 | 14 |
| Contest | 49 | 49 | 0 |
| Dashboard | 8 | 12 | 0 |
| Login and two-factor | 20 | 21 | 0 |
| Media | 20 | 20 | 0 |
| Moderation: appeals | 14 | 14 | 0 |
| Moderation: contact enquiries | 24 | 26 | 0 |
| Moderation: held investigations | 10 | 10 | 0 |
| Moderation: media review | 34 | 36 | 0 |
| Moderation: queue | 9 | 9 | 0 |
| Moderation: reports | 50 | 52 | 0 |
| Moderation: suspected illegal | 25 | 25 | 0 |
| Profile | 26 | 26 | 0 |
| Reset password | 10 | 10 | 0 |
| Search | 11 | 11 | 0 |
| Settings (roles, points caps, profile tools) | 68 | 69 | 5 |
| Talents | 20 | 22 | 0 |
| Tournaments: age proofs | 36 | 38 | 0 |
| Tournaments: detail, stages, areas, create and other | 102 | 136 | 28 |
| Tournaments: entries | 6 | 6 | 0 |
| Tournaments: generate fixtures | 15 | 16 | 0 |
| Tournaments: list | 10 | 12 | 0 |
| Tournaments: match add and edit | 29 | 44 | 14 |
| Tournaments: match results | 32 | 60 | 32 |
| Tournaments: progression | 13 | 13 | 0 |
| Tournaments: schedule matches | 9 | 9 | 0 |
| Tournaments: standings | 14 | 15 | 0 |
| Username reviews | 24 | 26 | 0 |
| Users: date-of-birth requests | 25 | 25 | 0 |
| Users: incorrect details | 10 | 10 | 0 |
| Users: invitations and invite | 21 | 22 | 0 |
| Users: list and detail | 51 | 51 | 0 |
| **Total** | **909** | **1013** | **96** |

File names are `admin-<page>-<state>-after-<width>.png`. States are in the order the brief asked: shell and lists, detail and review pages, forms and tools, then the narrow widths. For each page the runner takes populated, empty, loading and error (a 500 and the retry where the page has one), not found or no access, and each dialog with its busy and error states, as far as the code has them. Where a page has no such state (no retry control, no busy label, no empty message) the shot shows what the code does, and the oddities list below says so.

### Duplicate pictures

Some different state names render the same page and are pixel-identical. They are kept (each name is a state the brief names or a route a Figma frame may map to) and listed here so nobody counts them as separate designs:

- report detail: `account-suspended` and `suspend-done`; `appeal-recorded-by-staff` and `appeal-recorded`
- media review item: `reject-dialog` and `reject-reason-missing`
- reset password: `link-refused` and `no-token`
- tournament detail and the tournament frame: the loading, not-found and error pairs
- entries: `approve-refused` and `reject-error`
- age proofs: `queue-forbidden` and `review-forbidden`; the queue and review editor no-access pair; `not-vetted` and `set-aside-not-vetted`

## Narrow widths (640, and 820 where a rule starts there)

Every `@media (max-width…)` in `apps/admin/src` CSS, searched with `grep -rn '@media'`. The shell itself has no CSS rule for its main breakpoint: `layout/useNarrowShell.ts` switches it in JavaScript at `(max-width: 1023px)`, replacing the 260 px sidebar with a Menu button, so **every admin page looks different at 820 and 640**, whether or not the page has a rule of its own.

| Page | Rule | Width | Narrow shots taken |
| --- | --- | --- | --- |
| All pages (shell) | `useNarrowShell` (Menu button replaces the sidebar) | ≤1023 | `admin-dashboard-menu-open` at 820 and 640; the dashboard at 820, 640 and 480 |
| All pages (shell bar) | `AdminShell.css`, tighter bar | ≤480 | dashboard at 480 |
| Invitations list | `invitations.css`, `.inv-row` becomes cards | ≤720 | 640 |
| Report detail (message context card) | `moderation.css`, `.mod-context__row` | ≤900 | 820, 640 |
| Contact enquiry detail, enquiry report view, username review detail | `moderation.css`, `.ce-cards` | ≤900 | 820, 640 (enquiry and username review) |
| Create article, image editor | `articleImages.css` | ≤600 | 640, 600 |
| Talent week | `talents.css`, `.tl-columns` | ≤1100 | 820, 640 |
| Competition manage | `competitions.css`, `.cp-details` | ≤700 | 640 |
| Match result form, generate fixtures | `matches.css`, `.tm-goal-row`, `.tm-form-row` | ≤720 | 640 (earlier result shots; generate form here) |
| Matches list, standings | `matches.css`, `.tm-rows` | ≤1023 | 820, 640 (matches list); standings rule not retaken |
| Standings columns | `matches.css` | ≤700 | not retaken |
| Create tournament, stage cards | `tournaments.css`, `.tn-two`, `.tn-stage-card__fields` | ≤700 | 640 |
| Age proof review | `tournaments.css`, `.tn-review` | ≤960 | 820 |
| Tournaments list, entries, detail areas | `tournaments.css`, `.tn-list`, `.tn-entries`, `.tn-areas` as cards | ≤1279 | 820 and 640 (list), 820 (entries, detail) |
| Media review item (profile pictures) | `mediaReview.css`, `.media-profile-grid` | ≤980 | 820, 640 |
| Clubs | `clubs.css`, `.cb-toolbar` | ≤720 | 640 |
| Settings, roles | `passwordReset.css`, `.rl-table` | ≤640 | 640 |
| Login | `AdminLoginPage.css` | ≤480 | 480 |

Other `@media` blocks (`prefers-reduced-motion`, `forced-colors`) are not width rules.

**Pages with a narrow rule of their own:** invitations list; report detail; contact enquiry detail and the enquiry view of a report; username review detail; create article (images); talent week; competition manage; match results and generate fixtures; matches list; standings; create tournament and stage cards; age proof review; tournaments list, entries and detail; media review item (profile); clubs; settings roles; login.

**Pages with no narrow rule of their own** (they get only the collapsed shell): dashboard (the shell rule at 480 aside), articles list, users list and detail, moderation queue, appeals, held investigations, suspected illegal list, media list, upload and preview, media review queue, username reviews list, categories, contest console and history, talents weeks list, competitions list, search, activity, profile, reset password, add and edit role, points caps, date-of-birth requests, incorrect details, two-factor screens. (Read from the CSS file list; the schedule-matches and progression pages were not checked against `matches.css` class by class.) For these, no narrow shot exists beyond the dashboard and its open menu; the brief asked for narrow shots of pages that have a rule, so the shell collapse is shown once, on the dashboard.

The narrow files that were new in this round: 20 at 640, 12 at 820, 2 at 480, 1 at 600. Earlier files at 640 (72, from the matches and results sweeps of A25-A) were kept.

## What the code ships that looks different from what one would expect

Found while taking the shots. None was changed.

**Sports Hub list**
- The list error is a plain `role="alert"` line with **no retry control** (the retry is changing the day, league or Live pill, or reloading). A failed load-more uses the same line.
- The match card does not print the league, so "two leagues" in the fixture shows only in the data.
- With `coverImage: null` the stories thumbnails are blank boxes.

**Admin, layout**
- Dashboard at 640: the "Post" column in Latest posts is squeezed to about one character wide.
- Search results: the Reports table's "Matched on" text sits under the Review button; the Contact enquiries "Subject" and "Status" headers touch.
- Contest: a completed cycle shows two "Completed" pills; with no contest the empty card carries the word Contest three times.
- Talents: no empty message when there are no weeks; a week that crosses the year end prints "28–3 Jan 2027" (the start month is dropped).
- Media review: the profile-avatar viewer is a square box (`object-fit: contain`), not a round crop.

**Admin, states with no retry, no busy label or no catch**
- A failed "Load more" has no catch and no visible error on Articles, Users, Media, Moderation, Settings, the media review queue and Categories. Clubs and Activity do show one; Activity's "Couldn't load more activity" has no retry.
- Clubs: the Add and Disable dialogs have no busy label; a failed disable or enable shows the page's load-error line; filters and Add club are hidden while the first load runs or fails.
- Standings: no retry on a load error; "Choose a area" (also on Progression); no busy text on Load more.
- Tournament detail: the Start, cancel and player-names dialogs and the entries Reject dialog close on error and show the message on the page; area and stage Delete have no confirmation; "Open" busy only disables buttons.
- Profile: a non-401 failure of `GET /admin/profile` leaves "Loading your profile…" for ever, and the shell shows "Admin / Admin".
- Date-of-birth requests: a load error has no retry (a header with no body).
- Media preview: a 500 shows "File not found" with no retry; a failed upload has no retry.
- Edit role: a 500 and "not in the list" share "Admin account not found" with no retry; Deactivate acts at once with no confirmation.
- Report, enquiry, username-review and contest-cycle 500s reuse the "not found" card or a bare line. The age-proof queue error text ignores the API's message.
- Reset password: any 400 shows the "at least 12 characters" sentence.
- Create article: `createdArticleId` is passed in router state and nothing reads it; the cover picker and the categories load have no retry.
- Activity: a date refusal removes the table and leaves no empty state.

**Admin, wording**
- Articles and Users filtered-empty show the same card as unfiltered-empty; the contact enquiry and category filtered-empty text ignores the filter.
- 403 answers show the API's own words inline, with no no-access card, on Articles, Users, Media, Settings and Invitations.

**Fixture caveats (mine, not the code's)**
- Some error messages are stand-ins for the API's wording.
- The search media Age column is built from the clock and reads "5 h".
- The username-reviews mock ignores the `status` query, so filter tabs there show the same rows.
- The sandbox date (19 Dec) is past the contest form's 15 Dec cutoff, so the late-start states are driven by a mocked `serverNowIso`.
- The runner serves a small PNG for every media file, so image viewers show a pattern and no video player has a picture.

## Not reachable (and why)

| # | State | Reason |
| --- | --- | --- |
| 1 | Settings "Account removed." line | needs router state passed from the delete page; a direct visit cannot carry it |
| 2 | Clubs "no access" | needs a role the app does not define |
| 3 | Talents publish busy label | the button has none |
| 4 | Talents "Add to a published week" | it is a `window.confirm`, not a page element |
| 5 | Media upload, file over 50 MB | Playwright refuses a buffer that large |
| 6 | Media preview video playback | the runner serves a PNG, so the player stays empty |
| 7 | Talent shortlist video playback | same |
| 8 | Create article "required" messages | the buttons are disabled until the fields are filled, so the message cannot be shown |
| 9 | Native select popups (Actor and Action lists) | the browser draws them outside the page |
| 10 | Create contest, competition and tournament success pages | the success page needs router state from a real create |
| 11 | Tournament stage list at the 20-stage limit | skipped: a very tall page for one message |
| 12 | Wrong content type on the age-proof document | renders like the 500 case |
| 13 | Entries "Approve" busy | only the buttons turn disabled; there is no label to show |
| 14 | `admin-result-error-no-winner-needed` | already listed as not reachable by the earlier sweep (the message guards a state the form cannot reach) |
| 15 | `admin-result-error-penalties-only-when-drawn` | same |

### Reachable, not taken

- The 409 "conflict" outcomes of a media-review decision and of a profile-picture decision: the state can be reached but was not drafted.
- The moderator and editor views of some tournament pages: drafted as role messages on the pages that show one; not repeated for every page.

## Checks

- `npx tsc --noEmit -p .` and `npx eslint src/pages/pagesSweepStates.test.ts`, both in `apps/web`: no errors.
- Runs were the new states only, `SWEEP_STATES=1` with `SWEEP_MATCH` or `SWEEP_ONLY`, one process, one worker, one group at a time. The full suite, a build and e2e were not run.
- No `UNMOCKED API CALLS` line appeared in any run log.
- Two Vite dev servers (ports 5199 web, 5198 admin) were started for the runs and stopped afterwards; no Chrome or vitest process was left running.
- Pixel-identical pictures were found with a hash check (see "Duplicate pictures"). A brightness check was run over all 859 files to find blank pages; the lowest-content ones are the loading, error and empty states, as expected, and six of them were opened (below).

## Not checked

- **Not opened at full size one by one:** 823 of the 859 new files. The 36 that were: Sports Hub `populated`, `populated-with-stories`, `loading`, `error`, `empty` and `empty-date-picker` at one or both widths (8 files); admin `dashboard-populated`, `articles-error`, `contest-running`, `users-block-dialog`, `search-results-all-groups`, `clubs-add-dialog-name-taken`, `user-detail-populated`, `media-review-item-profile-avatar`, `contact-enquiry-detail-new`, `appeal-review-pending`, `contest-cycle-detail-completed`, `login-wrong-password`, `profile-load-failed`, `contest-form-create-validation`, `invitations-list`, `dashboard-menu-open` at 640, `invitations-list` at 640, `tournaments-populated` at 820, `standings-tie-dialog`, `generate-replace-dialog`, `progression-confirm-dialog`, `login-code-prompt`, `user-detail-load-error`, `clubs-load-error`, `talents-weeks-empty`, `add-role-not-allowed`, `search-too-short`, `standings-error`. Those all looked as the page is described.
- **Seen only on contact sheets** (12 shots per sheet, reduced size, 16 sheets, 192 shots, mostly new files, one or two states from each page family): enough to see that the page, the shell, the active nav item and the main state were right; not enough to read small text, check clipping or spot a stray overlay.
- **Not looked at by a person:** all other new files. If a later pass finds a wrong picture, the name and how-reached text in the appendix says what it was meant to show.
- The earlier 94 "already current" states were not reopened. "Current" is judged by their dates (added 2026-12-12 and 2026-12-14, after Decision Log #750) and not by a visual comparison with the restyled code. The older `docs/screens/user-invitations/*` and `docs/screens/two-factor-round-c/admin-*` pictures were not judged current; the same pages were retaken here.
- Narrow widths were taken for the states in the narrow table only; the 820 and 640 look of the pages with no rule of their own was not taken beyond the dashboard and its menu.
- Whether each mock matches what the real API answers (field names, error wording, ordering, pagination edges). The mocks were written from reading the admin client code and its types, not from calls to the API.
- The pictures were not compared with Figma. The Figma column in `INDEX.md` holds only the four Sports Hub frame ids from the brief; every admin row says "not mapped" for A32-B. No frame id was looked up or checked in Figma in this round.
- Real phone, Safari, Firefox, a real date picker on a phone, real video, a real API and a real database.
- Anything that needs the clock beyond the states named above (the sandbox date is 2026-12-19).

## Appendix: every admin shot, by page

Generated from `docs/screens/web-states-sweep-3/index.json`, which stays the source of truth (it also carries the fixture and notes). "Widths" lists the files that exist. "Source" is `new` (taken in this round), `earlier` (already current, not retaken) or `earlier+narrow` (kept, with narrow files added). The "How reached" text is cut at 150 characters; `INDEX.md` has it whole.

### Activity

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-activity-audit-date-order-error` | 1280 | new | /activity — From 10 Dec and To 1 Dec, Apply filter pressed: 'The end date can’t be before the start date.' (no request is sent) |
| `admin-activity-audit-date-refused` | 1280 | new | /activity — a date range the API refuses (400 admin_action_log_range_invalid): 'Check the dates and try again.' |
| `admin-activity-audit-empty` | 1280 | new | /activity — list answers []: 'No activity yet / Actions taken by admins will appear here.' |
| `admin-activity-audit-error` | 1280 | new | /activity — list answers 500: 'Couldn’t load the audit log' with Retry |
| `admin-activity-audit-filter-applied` | 1280 | new | /activity — Action kind set to 'Report actioned' and Apply filter pressed: the filtered rows |
| `admin-activity-audit-filter-empty` | 1280 | new | /activity — Action kind filter applied, no rows: 'No matching activity / Try a different filter.' |
| `admin-activity-audit-load-more-busy` | 1280 | new | /activity — 'Load more' pressed, page 2 held |
| `admin-activity-audit-load-more-error` | 1280 | new | /activity — 'Load more' pressed, page 2 answers 500: 'Couldn’t load more activity. Try again.' |
| `admin-activity-audit-loading` | 1280 | new | /activity — list held: the skeleton table with the Actor column |
| `admin-activity-audit-populated` | 1280 | new | /activity — superadmin: the Audit log, 8 rows (a profile-picture decision, a readable username-review note, a search row with no link, a link-less co… |
| `admin-activity-mine-empty` | 1280 | new | /activity — moderator, list answers []: 'No activity yet / Your actions will appear here.' |
| `admin-activity-mine-error` | 1280 | new | /activity — moderator, list answers 500: 'Couldn’t load your activity' with Retry |
| `admin-activity-mine-loading` | 1280 | new | /activity — moderator, list held: the skeleton table without the Actor column |
| `admin-activity-mine-populated` | 1280 | new | /activity — signed in as a moderator: 'My activity', no Actor column and no Actor filter |

### Articles

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-article-create-categories-error` | 1280 | new | /articles/new — GET categories answers 500: 'Couldn't load categories: …' under the select (no retry control) |
| `admin-article-create-categories-loading` | 1280 | new | /articles/new — GET categories held: the select reads 'Loading categories…' and is disabled |
| `admin-article-create-categories-none` | 1280 | new | /articles/new — no active categories: hint 'No active categories exist yet' with a link to Add category |
| `admin-article-create-cover-chosen` | 1280 | new | /articles/new — first library image picked: thumbnail, file name, Change and Remove |
| `admin-article-create-cover-picker-empty` | 1280 | new | /articles/new — picker open, library has no images |
| `admin-article-create-cover-picker-error` | 1280 | new | /articles/new — picker open, GET /admin/media answers 500 (no retry control, the button reads 'Close') |
| `admin-article-create-cover-picker-images` | 1280 | new | /articles/new — Choose cover image pressed: a grid of 6 library images with sizes |
| `admin-article-create-cover-picker-load-more` | 1280 | new | /articles/new — picker open with a next page: the 'Load more' button under the grid |
| `admin-article-create-cover-picker-loading` | 1280 | new | /articles/new — Choose cover image pressed, GET /admin/media held: 'Loading images…' |
| `admin-article-create-done` | 1280 | new | /articles/new — Save as Draft pressed, POST answers the article: the page goes to the Articles list, which shows the new draft |
| `admin-article-create-filled` | 1280 | new | /articles/new — title, body, excerpt and category filled: Save as Draft and Publish are enabled |
| `admin-article-create-save-error` | 1280 | new | /articles/new — Publish pressed, POST answers 400 with the API's message: the red line at the top, form kept |
| `admin-article-create-save-error-server` | 1280 | new | /articles/new — Save as Draft pressed, POST answers 500 |
| `admin-article-create-saving-draft` | 1280 | new | /articles/new — filled, Save as Draft pressed, POST held: the button reads 'Saving…', everything is disabled |
| `admin-article-create-saving-publish` | 1280 | new | /articles/new — filled, Publish pressed, POST held: the button reads 'Publishing…' |
| `admin-article-images-no-rows` | 1280 | earlier | /articles/new |
| `admin-article-images-three-placed` | 1280+600+640 | earlier+narrow | /articles/new — three files uploaded, Insert in text pressed on each; no alt text yet so the Before you save line shows |
| `admin-article-images-uploading` | 1280 | earlier | /articles/new — a file chosen, POST /admin/media/upload held |
| `admin-articles-empty` | 1280 | new | /articles — list answers [] |
| `admin-articles-error` | 1280 | new | /articles — list answers 500: the server's words and Retry |
| `admin-articles-filter-draft` | 1280 | new | /articles — the Draft tab pressed: only drafts |
| `admin-articles-filter-empty` | 1280 | new | /articles — the Published tab pressed, nothing published |
| `admin-articles-forbidden` | 1280 | new | /articles — signed in as a moderator, the API answers 403 (the page has no role gate of its own) |
| `admin-articles-load-more-busy` | 1280 | new | /articles — 'Load more' pressed, the second page held: the button reads 'Loading…' |
| `admin-articles-loading` | 1280 | new | /articles — list held: 'Loading articles…' under the tabs |
| `admin-articles-populated` | 1280 | new | /articles — list answers 5 articles (2 draft, 3 published), no next page |
| `admin-articles-populated-load-more` | 1280 | new | /articles — list answers a first page with a next cursor: 'Load more' under the table |
| `admin-articles-publish-busy` | 1280 | new | /articles — Publish pressed on the first (draft) row, PATCH held: 'Updating…' |
| `admin-articles-publish-error` | 1280 | new | /articles — Publish pressed, PATCH answers 500: the row's error line |

### Categories

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-categories-empty` | 1280 | new | /categories — no categories: 'No categories yet' |
| `admin-categories-error` | 1280 | new | /categories — GET answers 500: the red line with Retry |
| `admin-categories-inactive-tab` | 1280 | new | /categories — the Inactive tab pressed: only inactive categories, with an Activate button |
| `admin-categories-inactive-tab-empty` | 1280 | new | /categories — the Inactive tab with no inactive categories: the 'No categories yet' card (it does not say it is filtered) |
| `admin-categories-load-more` | 1280 | new | /categories — a next cursor: Load more |
| `admin-categories-load-more-busy` | 1280 | new | /categories — Load more pressed, second GET held: 'Loading…' |
| `admin-categories-loading` | 1280 | new | /categories — GET held: 'Loading categories…' |
| `admin-categories-populated` | 1280 | new | /categories — four categories, mixed active and inactive, post counts and a Deactivate / Activate button on each |
| `admin-categories-toggle-busy` | 1280 | new | /categories — Deactivate pressed on the first row, PATCH held: 'Updating…' |
| `admin-categories-toggle-error` | 1280 | new | /categories — Deactivate pressed, PATCH answers 500: the server's message under the button |
| `admin-category-add-done` | 1280 | new | /categories/new — Submit pressed, POST answers the category: the page goes to the Categories list, which shows it |
| `admin-category-add-duplicate` | 1280 | new | /categories/new — Submit pressed, POST answers 409: 'A category with this name already exists.' |
| `admin-category-add-empty` | 1280 | new | /categories/new — empty form: Submit disabled |
| `admin-category-add-error` | 1280 | new | /categories/new — Submit pressed, POST answers 500 |
| `admin-category-add-filled` | 1280 | new | /categories/new — name typed: Submit enabled |
| `admin-category-add-saving` | 1280 | new | /categories/new — Submit pressed, POST held: 'Submitting…' |

### Clubs

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-clubs-add-dialog` | 1280 | new | /clubs — 'Add club' pressed: 'Add a club' with Name, League and Country empty and 'Add club' disabled |
| `admin-clubs-add-dialog-busy` | 1280 | new | /clubs — filled, 'Add club' pressed, POST held: Cancel and Add club are disabled (the labels do not change) |
| `admin-clubs-add-dialog-error` | 1280 | new | /clubs — POST answers 500: 'Something went wrong. Please try again.' |
| `admin-clubs-add-dialog-filled` | 1280 | new | /clubs — the three fields filled: 'Add club' enabled |
| `admin-clubs-add-dialog-name-taken` | 1280 | new | /clubs — POST answers 409: the API's sentence in the dialog |
| `admin-clubs-add-done` | 1280 | new | /clubs — POST answers 201: the dialog closes and the status line reads 'Club added.'; the list is read again |
| `admin-clubs-disable-dialog` | 1280 | new | /clubs — Disable pressed on Riverside Rovers: 'Disable this club?' with Cancel (focused) and 'Disable club' |
| `admin-clubs-disable-dialog-busy` | 1280 | new | /clubs — 'Disable club' pressed, PATCH held: both buttons disabled (labels unchanged) |
| `admin-clubs-disable-dialog-error` | 1280 | new | /clubs — PATCH answers 500: the page's load-error sentence in the dialog |
| `admin-clubs-disable-done` | 1280 | new | /clubs — PATCH answers: the dialog closes, the row shows a 'Disabled' tag and 'Enable', status line 'Club disabled.' |
| `admin-clubs-edit-dialog` | 1280 | new | /clubs — Edit pressed on Riverside Rovers: 'Edit club' with the three values, 'Members: 4,812' and 'Save changes' disabled until something changes |
| `admin-clubs-edit-dialog-changed` | 1280 | new | /clubs — the name changed: 'Save changes' enabled |
| `admin-clubs-edit-done` | 1280 | new | /clubs — name changed and saved, PATCH answers: the dialog closes, status line 'Club saved.' |
| `admin-clubs-empty` | 1280 | new | /clubs — list answers []: 'No clubs yet. Add the first club.' (the toolbar is shown once the first load is done) |
| `admin-clubs-empty-filtered` | 1280 | new | /clubs — Country select set to Scotland, nothing matches |
| `admin-clubs-enable-done` | 1280 | new | /clubs — Enable pressed on the disabled club (no dialog), PATCH answers: status line 'Club enabled.' |
| `admin-clubs-enable-error` | 1280 | new | /clubs — Enable pressed, PATCH answers 500: the status line shows the load-error sentence |
| `admin-clubs-filter-disabled` | 1280 | new | /clubs — Status select set to Disabled: only the disabled club, with an 'Enable' button |
| `admin-clubs-load-error` | 1280 | new | /clubs — list answers 500: 'Couldn't load this right now. Please try again.' and 'Try again' |
| `admin-clubs-load-more-busy` | 1280 | new | /clubs — 'Load more' pressed, page 2 held: the button reads 'Loading…' |
| `admin-clubs-load-more-error` | 1280 | new | /clubs — 'Load more' pressed, page 2 answers 500: the inline error and 'Try again' above the button |
| `admin-clubs-loading` | 1280 | new | /clubs — list held: only 'Loading…' (the toolbar is not drawn until the first load finishes) |
| `admin-clubs-moderator` | 1280 | new | /clubs — moderator: list without Add club, Edit and Disable |
| `admin-clubs-populated` | 1280+640 | new | /clubs — list answers 6 clubs (one disabled, one with 0 members) and a next cursor; filters answer 3 countries and 4 leagues |

### Competitions

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-competition-create-closes-before-opens` | 1280 | new | /competitions/new — closing date before the opening date, Create Competition pressed: 'Closing must be after opening.' |
| `admin-competition-create-custom-mechanism` | 1280 | new | /competitions/new — Custom mechanism chosen: the 'Custom scoring method' text area is enabled and filled |
| `admin-competition-create-empty` | 1280 | new | /competitions/new — empty form: Prediction type, Accuracy-scored mechanism, 1 entry, leaderboard visible |
| `admin-competition-create-error` | 1280 | new | /competitions/new — Create Competition pressed, POST answers 400: the red callout above the form |
| `admin-competition-create-errors` | 1280 | new | /competitions/new — Create Competition pressed on the empty form: name, brief and both dates flagged, plus 'Check the fields marked above.' |
| `admin-competition-create-filled-community-vote` | 1280 | new | /competitions/new — Commentary type (Community vote mechanism): the extra 'Voting closes' field shows its default (72 hours after closing) |
| `admin-competition-create-filled-prediction` | 1280 | new | /competitions/new — a Prediction / Accuracy-scored competition filled in |
| `admin-competition-create-no-access` | 1280 | new | /competitions/new — signed in as a moderator: card 'You can’t create competitions', no form |
| `admin-competition-create-saving` | 1280 | new | /competitions/new — filled, Create Competition pressed, POST held: 'Saving…' |
| `admin-competition-manage-close-busy` | 1280 | earlier | /competitions/c-dec — confirmed, POST close held: 'Working…' |
| `admin-competition-manage-close-dialog` | 1280 | earlier | /competitions/c-dec — Close entries pressed on an Open competition: 'Close entries?' |
| `admin-competition-manage-close-error` | 1280 | earlier | /competitions/c-dec — confirmed, POST close answers 500: the error line on the page |
| `admin-competition-manage-closed-voting-open` | 1280+640 | earlier+narrow | /competitions/c-dec — Closed, community vote, voting still open: 'Voting is open until …' and the 'Voting closes' row |
| `admin-competition-manage-closed-voting-over` | 1280 | earlier | /competitions/c-dec — Closed, community vote, voting over: 'Waiting for scores' |
| `admin-competition-manage-load-error` | 1280 | earlier | /competitions/c-dec — GET competition answers 500: the error and 'Try again' |
| `admin-competition-manage-loading` | 1280 | earlier | /competitions/c-dec — GET competition held: 'Loading the competition…' |
| `admin-competition-manage-not-found` | 1280 | earlier | /competitions/c-dec — GET competition answers 404: 'Competition not found' |
| `admin-competition-manage-open-busy` | 1280 | earlier | /competitions/c-dec — confirmed, POST open held: the dialog reads 'Working…' and is locked |
| `admin-competition-manage-open-dialog` | 1280 | earlier | /competitions/c-dec — Open competition pressed on a Draft: 'Open this competition?' |
| `admin-competition-manage-open-error` | 1280 | earlier | /competitions/c-dec — confirmed, POST open answers 500: the dialog closes and the error line shows on the page |
| `admin-competition-manage-ready-busy` | 1280 | earlier | /competitions/c-dec — confirmed, POST mark-ready held: 'Working…' |
| `admin-competition-manage-ready-dialog` | 1280 | earlier | /competitions/c-dec — all three entries scored, 'Mark results ready' pressed: 'Mark results ready?' |
| `admin-competition-manage-ready-error` | 1280 | earlier | /competitions/c-dec — confirmed, POST mark-ready answers 500: the error line on the page |
| `admin-competitions-empty` | 1280 | new | /competitions — list answers [] |
| `admin-competitions-empty-filtered` | 1280 | new | /competitions — Status select set to Judged, nothing matches |
| `admin-competitions-error` | 1280 | new | /competitions — list answers 500: the alert callout and 'Try again' |
| `admin-competitions-filter-open` | 1280 | new | /competitions — Status select set to Open |
| `admin-competitions-load-more-busy` | 1280 | new | /competitions — 'Load more' pressed, page 2 held: the table stays and 'Loading competitions…' shows under it |
| `admin-competitions-loading` | 1280 | new | /competitions — list held: 'Loading competitions…' |
| `admin-competitions-moderator` | 1280 | new | /competitions — signed in as a moderator: the list without 'Create competition' |
| `admin-competitions-populated` | 1280 | new | /competitions — list answers 6 competitions in every status (draft, open, closed, scored, published, cancelled) and a next cursor |

### Contest

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-contest-all-warnings` | 1280 | new | /contest — next-month, current-month and sweep warnings together (the worst case stacking) |
| `admin-contest-completed` | 1280 | new | /contest — a finished contest (the console falls back to the most recent one): all four weeks judged, monthly top 3 |
| `admin-contest-cycle-detail-active` | 1280 | new | /contest/cycles/99999999-0000-4000-8000-000000000001 — an active contest mid-month: header with Edit contest and Cycle history, settings card, four w… |
| `admin-contest-cycle-detail-before-launch` | 1280 | new | /contest/cycles/99999999-0000-4000-8000-000000000001 — a contest that has not started: 'Starts soon' and every week 'Scheduled' |
| `admin-contest-cycle-detail-completed` | 1280 | new | /contest/cycles/99999999-0000-4000-8000-000000000002 — a crowned contest: Completed pill, final placings 1st to 3rd |
| `admin-contest-cycle-detail-entries-open` | 1280 | new | /contest/cycles/99999999-0000-4000-8000-000000000001 — the 'Show 3' control on week 1 pressed: the entry rows expand |
| `admin-contest-cycle-detail-error` | 1280 | new | /contest/cycles/99999999-0000-4000-8000-000000000001 — GET answers 500: the red line (no retry control on this screen) |
| `admin-contest-cycle-detail-loading` | 1280 | new | /contest/cycles/99999999-0000-4000-8000-000000000001 — GET held: 'Loading the contest…' |
| `admin-contest-cycle-detail-no-final-forfeit-not-run` | 1280 | new | /contest/cycles/99999999-0000-4000-8000-000000000004 — a month with a week that did not run, a forfeited week and no final: 'Did not run', 'Forfeited… |
| `admin-contest-cycle-detail-no-winner` | 1280 | new | /contest/cycles/99999999-0000-4000-8000-000000000003 — a month where nobody reached the minimum tally: 'No winner this month' |
| `admin-contest-cycle-detail-not-found` | 1280 | new | /contest/cycles/99999999-0000-4000-8000-000000000001 — GET answers 404: 'Contest not found' card |
| `admin-contest-error` | 1280 | new | /contest — GET current answers 500: the alert callout with 'Try again' |
| `admin-contest-final-no-winner` | 1280 | new | /contest — a contest where week 2 was forfeited and nobody reached the minimum tally: 'No winner this month' |
| `admin-contest-form-create-empty` | 1280 | new | /contest/cycles/new — empty Create a Contest form (month Jan 2027, placement points prefilled): Create contest disabled with 'Create is blocked until… |
| `admin-contest-form-create-error` | 1280 | new | /contest/cycles/new — Create contest pressed, POST answers 409: the red callout at the top of the form |
| `admin-contest-form-create-filled` | 1280 | new | /contest/cycles/new — every required field filled: Create contest enabled, no 'blocked' hint |
| `admin-contest-form-create-late-start-week-1` | 1280 | new | /contest/cycles/new — server clock says 3 Dec: 'Week 1 will not run' |
| `admin-contest-form-create-late-start-weeks-1-2` | 1280 | new | /contest/cycles/new — server clock says 10 Dec: December is offered and chosen, 'Weeks 1 to 2 will not run', two week boxes read 'Will not run', tall… |
| `admin-contest-form-create-saving` | 1280 | new | /contest/cycles/new — filled, Create contest pressed, POST held: 'Saving…' |
| `admin-contest-form-create-validation` | 1280 | new | /contest/cycles/new — a title typed then cleared: every per-field message shows (title, tally, tasks, watch limits) |
| `admin-contest-form-edit-late-start` | 1280 | new | /contest/cycles/aaaaaaaa-0000-4000-8000-000000000301/edit — contest created late: weeks 1 and 2 read 'Did not run' with no fields, tally hint shown |
| `admin-contest-form-edit-loading` | 1280 | new | /contest/cycles/aaaaaaaa-0000-4000-8000-000000000301/edit — GET cycle held: 'Loading the contest…' |
| `admin-contest-form-edit-locked` | 1280 | new | /contest/cycles/aaaaaaaa-0000-4000-8000-000000000301/edit — edit after launch: the 'This contest has started' note, title, tally, points and week 1 f… |
| `admin-contest-form-edit-not-found` | 1280 | new | /contest/cycles/aaaaaaaa-0000-4000-8000-000000000301/edit — GET cycle answers 404: the red line 'Contest not found' and no form |
| `admin-contest-form-edit-open` | 1280 | new | /contest/cycles/aaaaaaaa-0000-4000-8000-000000000301/edit — edit before launch: every field filled and editable except the month |
| `admin-contest-form-edit-save-error` | 1280 | new | /contest/cycles/aaaaaaaa-0000-4000-8000-000000000301/edit — Save changes pressed, PATCH answers 409: the red callout 'That field is locked now.' |
| `admin-contest-form-edit-saved` | 1280 | new | /contest/cycles/aaaaaaaa-0000-4000-8000-000000000301/edit — description changed, Save changes pressed, PATCH answers: 'Saved.' |
| `admin-contest-form-edit-saving` | 1280 | new | /contest/cycles/aaaaaaaa-0000-4000-8000-000000000301/edit — description changed, Save changes pressed, PATCH held: 'Saving…' |
| `admin-contest-history-empty` | 1280 | new | /contest/history — no contest ever: 'No contests yet' with the Create a contest link |
| `admin-contest-history-error` | 1280 | new | /contest/history — GET answers 500: the alert callout with the server's message and Try again |
| `admin-contest-history-loading` | 1280 | new | /contest/history — GET held: 'Loading cycle history…' |
| `admin-contest-history-populated` | 1280 | new | /contest/history — four contests, newest first: active, completed with a winner, no winner, no final (with a week that did not run and one forfeited) |
| `admin-contest-impressions-before-reveal` | 1280 | new | /contest/impressions — final uploads open, not revealed yet: figures show a dash and 'Finalist videos are hidden until the reveal' |
| `admin-contest-impressions-error` | 1280 | new | /contest/impressions — GET exposure answers 500: the alert callout with Try again |
| `admin-contest-impressions-final-totals` | 1280 | new | /contest/impressions — contest crowned: 'Final totals' pill and the crowned footnote |
| `admin-contest-impressions-live` | 1280 | new | /contest/impressions — final week live and revealed: nine finalists, one below the band, the bar chart and the method footnote, settings card |
| `admin-contest-impressions-loading` | 1280 | new | /contest/impressions — GET current held: 'Loading…' |
| `admin-contest-impressions-locked` | 1280 | new | /contest/impressions — week 4 started: 'Distribution settings · locked' with the lock note and no Edit settings button |
| `admin-contest-impressions-no-contest` | 1280 | new | /contest/impressions — no current contest: 'No contest yet' |
| `admin-contest-impressions-no-finalists` | 1280 | new | /contest/impressions — no weekly winner went through: 'No finalists this month' |
| `admin-contest-late-start` | 1280 | new | /contest — a contest created late: weeks 1 and 2 'Did not run' (dashes), week 3 entries open |
| `admin-contest-loading` | 1280 | new | /contest — GET current held: 'Loading the Contest…' |
| `admin-contest-none` | 1280 | new | /contest — no contest has ever been created: 'No contest yet' card |
| `admin-contest-running` | 1280 | new | /contest — a running contest: weeks 1 and 2 decided with winners, week 3 voting open, week 4 scheduled; no warning |
| `admin-contest-running-entries-expanded` | 1280 | new | /contest — 'Show 3' pressed on week 3: the entries with tally, rank and votes |
| `admin-contest-warning-current-month-missing` | 1280 | new | /contest — the current month has no contest and the 08:00 day-15 cutoff has not passed: 'This month has no contest yet…' above the last contest |
| `admin-contest-warning-cutoff-passed` | 1280 | new | /contest — the current month has no contest and the cutoff has passed: 'This month has no contest. The cutoff for starting it has passed.' |
| `admin-contest-warning-next-month` | 1280 | new | /contest — the API reports next month's contest is missing: the amber 'Create the January 2027 contest' callout |
| `admin-contest-warning-sweep-stale` | 1280 | new | /contest — the API reports the sweep is overdue: the red alert with the London time of the last sweep |

### Dashboard

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-dashboard-loading` | 1280 | new | /dashboard — both requests held: tiles show an ellipsis, 'Loading…' in the chart card, skeleton rows in Latest posts |
| `admin-dashboard-menu-open` | 820+640 | new | /dashboard — the Menu button pressed below 1024 wide: the navigation panel opens over the page |
| `admin-dashboard-populated` | 1280+480+640+820 | new | /dashboard — stats and latest posts answer |
| `admin-dashboard-posts-empty` | 1280 | new | /dashboard — latest-posts answers [] |
| `admin-dashboard-posts-error` | 1280 | new | /dashboard — latest-posts answers 500: the fixed banner and 'Try again' |
| `admin-dashboard-posts-loading` | 1280 | new | /dashboard — latest-posts held while stats are loaded |
| `admin-dashboard-stats-error` | 1280 | new | /dashboard — GET stats answers 500: the server's words and Retry above the tiles; tiles show a dash, chart card 'No data yet.' |
| `admin-dashboard-stats-zero` | 1280 | new | /dashboard — a fresh install: every figure 0, every month 0 |

### Login and two-factor

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-login-backup-code` | 1280 | new | /login — 'Use a backup code instead' pressed: 'Enter a backup code' with a text field |
| `admin-login-code-error` | 1280 | new | /login — 500: 'Something went wrong. Please try again.' banner |
| `admin-login-code-expired` | 1280 | new | /login — 401 without the invalid-code code: 'Sign-in expired' with Back to sign in |
| `admin-login-code-filled` | 1280 | new | /login — six digits typed into the prompt, Sign in pressed, POST held: 'Checking…' |
| `admin-login-code-locked` | 1280 | new | /login — 429: 'Too many wrong codes' banner, input and button disabled |
| `admin-login-code-prompt` | 1280 | new | /login — login answers a two-factor challenge: 'Enter your authentication code' (six boxes) |
| `admin-login-code-wrong` | 1280 | new | /login — code refused with two_factor_invalid_code: the red banner 'That code did not work…' and red cells |
| `admin-login-empty` | 1280+480 | new | /login — signed out (refresh answers 401): the sign-in card |
| `admin-login-enrol-backup-codes` | 1280 | new | /login — code accepted: 'Save your backup codes' with 10 codes, the tick box and 'Continue to the Admin Console' (disabled until ticked) |
| `admin-login-enrol-code` | 1280 | new | /login — Continue pressed: 'Step 2 of 2', 'Enter the 6-digit code' |
| `admin-login-enrol-code-wrong` | 1280 | new | /login — a wrong code confirmed: the red banner |
| `admin-login-enrol-expired` | 1280 | new | /login — enrol/start answers 401 invalid challenge: 'Setup expired' with Back to sign in |
| `admin-login-enrol-key` | 1280 | new | /login — 'Can’t scan? Enter a setup key instead' pressed: the grouped key and Copy key |
| `admin-login-enrol-loading` | 1280 | new | /login — login answers 'enrolment required', enrol/start held: 'Preparing your setup code…' |
| `admin-login-enrol-qr` | 1280 | new | /login — enrol/start answers a secret: 'Step 1 of 2' with the QR code |
| `admin-login-rate-limited` | 1280 | new | /login — POST answers 429: 'Too many attempts. Please wait a minute and try again.' |
| `admin-login-server-error` | 1280 | new | /login — POST answers 500: 'Sign in failed (500). Please try again.' |
| `admin-login-submitting` | 1280 | new | /login — details typed, Sign in pressed, POST held: 'Signing in…' |
| `admin-login-two-factor-required-notice` | 1280 | new | /login — start-up refresh answers 401 with code admin_two_factor_enrolment_required: the 'Two-factor authentication is now required' banner above the… |
| `admin-login-wrong-password` | 1280 | new | /login — POST answers 401: 'Invalid email or password.' |

### Media

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-media-empty` | 1280 | new | /media — list answers [] |
| `admin-media-error` | 1280 | new | /media — list answers 500: the server's words and Retry |
| `admin-media-filter-videos` | 1280 | new | /media — the Videos tab pressed |
| `admin-media-forbidden` | 1280 | new | /media — signed in as a moderator, the API answers 403 |
| `admin-media-load-more-busy` | 1280 | new | /media — 'Load more' pressed, page 2 held |
| `admin-media-loading` | 1280 | new | /media — list held: 'Loading media…' |
| `admin-media-populated` | 1280 | new | /media — list answers 5 files (images and videos), no next page |
| `admin-media-populated-load-more` | 1280 | new | /media — list answers a first page with a cursor: 'Load more' under the table |
| `admin-media-preview-error` | 1280 | new | /media/preview/aaaaaaaa-0000-4000-8000-000000000501 — GET answers 500: the same 'File not found' heading with 'Couldn’t load this file.' |
| `admin-media-preview-image` | 1280 | new | /media/preview/aaaaaaaa-0000-4000-8000-000000000501 — direct visit: GET media by id answers an image: the picture, name, uploaded time, size, type |
| `admin-media-preview-loading` | 1280 | new | /media/preview/aaaaaaaa-0000-4000-8000-000000000501 — GET held: 'Loading the file…' |
| `admin-media-preview-not-found` | 1280 | new | /media/preview/aaaaaaaa-0000-4000-8000-000000000501 — GET answers 404: card 'File not found' with the 'No file exists with this id' note |
| `admin-media-preview-video` | 1280 | new | /media/preview/aaaaaaaa-0000-4000-8000-000000000501 — a video asset: a video player box instead of the picture |
| `admin-media-upload-all-done` | 1280 | new | /media/upload — two files uploaded: both 'Done' and the button turns into 'Back to Media' |
| `admin-media-upload-empty` | 1280 | new | /media/upload — nothing chosen: the drop area and a disabled Upload |
| `admin-media-upload-failed-network` | 1280 | new | /media/upload — one file, Upload pressed, the connection fails: the row reads 'Upload failed. Please try again.' (no retry control; re-choosing the f… |
| `admin-media-upload-mixed` | 1280 | new | /media/upload — three files uploaded one after another: Done, a refusal (415 message), Done |
| `admin-media-upload-selected` | 1280 | new | /media/upload — three files chosen: each row reads 'Ready' |
| `admin-media-upload-too-many` | 1280 | new | /media/upload — six files chosen: 'You can select up to 5 files at a time. The first 5 were kept.' |
| `admin-media-upload-uploading` | 1280 | new | /media/upload — three files chosen, Upload pressed, first POST held: first row 'Uploading…', the others 'Ready' |

### Moderation: appeals

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-appeal-review-already-decided` | 1280 | new | /moderation/appeals/dddddddd-0000-4000-8000-000000000001 — appeal already decided: 'already decided (upheld)' |
| `admin-appeal-review-concerns-minor` | 1280 | new | /moderation/appeals/dddddddd-0000-4000-8000-000000000001 — appeal on a report that concerns a minor: the vetting note |
| `admin-appeal-review-decide-refused` | 1280 | new | /moderation/appeals/dddddddd-0000-4000-8000-000000000001 — Overturn Decision pressed, PATCH answers 403: the server's message in the red line (the ad… |
| `admin-appeal-review-decide-restricted` | 1280 | new | /moderation/appeals/dddddddd-0000-4000-8000-000000000001 — PATCH answers the vetting 403: the restricted notice replaces the decision card and the ca… |
| `admin-appeal-review-hold-active` | 1280 | new | /moderation/appeals/dddddddd-0000-4000-8000-000000000001 — a legal hold active on the report: the HOLD row above the note |
| `admin-appeal-review-legal-hold-dialog` | 1280 | new | /moderation/appeals/dddddddd-0000-4000-8000-000000000001 — Legal hold pressed on the appeal screen: the same confirmation dialog |
| `admin-appeal-review-load-error` | 1280 | new | /moderation/appeals/dddddddd-0000-4000-8000-000000000001 — GET answers 500: the 'Appeal not found' card with the could-not-load line |
| `admin-appeal-review-loading` | 1280 | new | /moderation/appeals/dddddddd-0000-4000-8000-000000000001 — GET report held: 'Loading the appeal…' |
| `admin-appeal-review-no-appeal` | 1280 | new | /moderation/appeals/dddddddd-0000-4000-8000-000000000001 — report with no appeal filed: 'No pending appeal' card |
| `admin-appeal-review-not-found` | 1280 | new | /moderation/appeals/dddddddd-0000-4000-8000-000000000001 — GET answers 404 |
| `admin-appeal-review-pending` | 1280 | new | /moderation/appeals/dddddddd-0000-4000-8000-000000000001 — an appeal the reported person filed: Original decision (read-only), Appeal submitted, Deci… |
| `admin-appeal-review-pending-staff` | 1280 | new | /moderation/appeals/dddddddd-0000-4000-8000-000000000001 — an appeal staff recorded for the person: the staff note, the pill and 'Appeal recorded by … |
| `admin-appeal-review-restricted` | 1280 | new | /moderation/appeals/dddddddd-0000-4000-8000-000000000001 — GET answers the child-safety-vetting 403 |
| `admin-appeal-review-saving` | 1280 | new | /moderation/appeals/dddddddd-0000-4000-8000-000000000001 — Uphold Original Decision pressed, PATCH held: 'Saving…' |

### Moderation: contact enquiries

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-contact-enquiries-empty` | 1280 | new | /moderation/contact-enquiries — no enquiries: 'No contact enquiries' |
| `admin-contact-enquiries-error` | 1280 | new | /moderation/contact-enquiries — GET answers 500: the alert callout with Retry |
| `admin-contact-enquiries-filtered` | 1280 | new | /moderation/contact-enquiries — Status set to New and Apply filter pressed: only the new enquiries |
| `admin-contact-enquiries-filtered-empty` | 1280 | new | /moderation/contact-enquiries — a filter with no match: the same 'No contact enquiries' empty card (the empty copy does not mention the filter) |
| `admin-contact-enquiries-load-more` | 1280 | new | /moderation/contact-enquiries — a next cursor: the Load more button |
| `admin-contact-enquiries-load-more-busy` | 1280 | new | /moderation/contact-enquiries — Load more pressed, the second GET held: 'Loading…' |
| `admin-contact-enquiries-load-more-error` | 1280 | new | /moderation/contact-enquiries — Load more pressed, the second GET answers 500: the red line under the table |
| `admin-contact-enquiries-loading` | 1280 | new | /moderation/contact-enquiries — GET held: 'Loading the contact enquiries…' |
| `admin-contact-enquiries-populated` | 1280 | new | /moderation/contact-enquiries — four enquiries: new, handled, a guest, one with an Escalated pill |
| `admin-contact-enquiry-detail-escalate-busy` | 1280 | new | /moderation/contact-enquiries/abababab-0000-4000-8000-000000000001 — reason typed, confirm pressed, POST held: 'Escalating…' |
| `admin-contact-enquiry-detail-escalate-dialog` | 1280 | new | /moderation/contact-enquiries/abababab-0000-4000-8000-000000000001 — Escalate to a report pressed: severity select, 'This concerns a minor' box and a… |
| `admin-contact-enquiry-detail-escalate-error` | 1280 | new | /moderation/contact-enquiries/abababab-0000-4000-8000-000000000001 — POST answers 500: the fixed line in the dialog |
| `admin-contact-enquiry-detail-escalate-reason-error` | 1280 | new | /moderation/contact-enquiries/abababab-0000-4000-8000-000000000001 — confirm pressed with no reason |
| `admin-contact-enquiry-detail-escalate-restricted` | 1280 | new | /moderation/contact-enquiries/abababab-0000-4000-8000-000000000001 — POST answers the vetting 403: the dialog becomes the restricted notice with a Cl… |
| `admin-contact-enquiry-detail-escalated` | 1280 | new | /moderation/contact-enquiries/abababab-0000-4000-8000-000000000001 — an enquiry already escalated: Escalated pill, Report row, View report link and t… |
| `admin-contact-enquiry-detail-handled` | 1280 | new | /moderation/contact-enquiries/abababab-0000-4000-8000-000000000001 — a handled enquiry: the Handled pill and a Reopen button |
| `admin-contact-enquiry-detail-handled-error` | 1280 | new | /moderation/contact-enquiries/abababab-0000-4000-8000-000000000001 — Mark handled pressed, PATCH answers 500: the red line above the buttons |
| `admin-contact-enquiry-detail-handled-restricted` | 1280 | new | /moderation/contact-enquiries/abababab-0000-4000-8000-000000000001 — Mark handled pressed, PATCH answers the vetting 403: the restricted notice above… |
| `admin-contact-enquiry-detail-handled-saving` | 1280 | new | /moderation/contact-enquiries/abababab-0000-4000-8000-000000000001 — Mark handled pressed, PATCH held: 'Saving…' |
| `admin-contact-enquiry-detail-load-error` | 1280 | new | /moderation/contact-enquiries/abababab-0000-4000-8000-000000000001 — GET answers 500: 'Enquiry not found' title with the could-not-load line and no r… |
| `admin-contact-enquiry-detail-loading` | 1280 | new | /moderation/contact-enquiries/abababab-0000-4000-8000-000000000001 — GET held: 'Loading the enquiry…' |
| `admin-contact-enquiry-detail-new` | 1280+640+820 | new | /moderation/contact-enquiries/abababab-0000-4000-8000-000000000001 — a new enquiry from a signed-in person: Enquiry and Message cards, Reply by email… |
| `admin-contact-enquiry-detail-not-found` | 1280 | new | /moderation/contact-enquiries/abababab-0000-4000-8000-000000000001 — GET answers 404: 'Enquiry not found' with the 12-month note |
| `admin-contact-enquiry-detail-restricted` | 1280 | new | /moderation/contact-enquiries/abababab-0000-4000-8000-000000000001 — GET answers the vetting 403: 'Needs child-safety vetting' card |

### Moderation: held investigations

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-held-investigations-empty` | 1280 | new | /moderation/held-investigations — no held accounts: the empty card names the threshold |
| `admin-held-investigations-error` | 1280 | new | /moderation/held-investigations — GET answers 500: the red line with Retry |
| `admin-held-investigations-filter-applied` | 1280 | new | /moderation/held-investigations — 30 typed and Apply filter pressed: the pill reads 'Held more than 30 days' |
| `admin-held-investigations-filter-invalid` | 1280 | new | /moderation/held-investigations — 'abc' typed in the days field and Apply filter pressed: the field error |
| `admin-held-investigations-lift-busy` | 1280 | new | /moderation/held-investigations — reason typed, Lift hold pressed, PATCH held: 'Saving…' |
| `admin-held-investigations-lift-dialog` | 1280 | new | /moderation/held-investigations — Lift hold pressed on the legal-hold row: the confirmation dialog |
| `admin-held-investigations-lift-error` | 1280 | new | /moderation/held-investigations — PATCH answers 409 hold_already_lifted: the server's line in the dialog |
| `admin-held-investigations-lift-restricted` | 1280 | new | /moderation/held-investigations — PATCH answers the vetting 403: the restricted notice above the table |
| `admin-held-investigations-loading` | 1280 | new | /moderation/held-investigations — GET held: 'Loading the held investigations…' |
| `admin-held-investigations-populated` | 1280 | new | /moderation/held-investigations — four held accounts: a legal hold and a bad-faith hold with Lift hold, two report-derived holds with a dash |

### Moderation: media review

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-media-review-item-approve-busy` | 1280 | new | /moderation/media/12121212-0000-4000-8000-000000000001 — Approve pressed, POST held: 'Approving…' |
| `admin-media-review-item-approve-error` | 1280 | new | /moderation/media/12121212-0000-4000-8000-000000000001 — Approve pressed, POST answers 500: the red line above the buttons |
| `admin-media-review-item-decided-approved` | 1280 | new | /moderation/media/12121212-0000-4000-8000-000000000001 — already approved: 'Already decided.' callout and the buttons disabled |
| `admin-media-review-item-decided-rejected` | 1280 | new | /moderation/media/12121212-0000-4000-8000-000000000001 — already rejected: the callout carries the reason given to the uploader |
| `admin-media-review-item-load-error` | 1280 | new | /moderation/media/12121212-0000-4000-8000-000000000001 — GET answers 500: 'Couldn’t load this item' and Try again |
| `admin-media-review-item-loading` | 1280 | new | /moderation/media/12121212-0000-4000-8000-000000000001 — GET item held: 'Loading the item…' |
| `admin-media-review-item-not-found` | 1280 | new | /moderation/media/12121212-0000-4000-8000-000000000001 — GET answers 404 for a post file: 'Item not found' |
| `admin-media-review-item-not-found-profile` | 1280 | new | /moderation/media/avatar%3Acccccccc-0000-4000-8000-000000000061%3Afile-1 — GET answers 404 for a profile picture: the decided-or-replaced wording |
| `admin-media-review-item-not-vetted` | 1280 | new | /moderation/media/12121212-0000-4000-8000-000000000001 — admin not child-safety vetted: no 'Suspected illegal imagery' button |
| `admin-media-review-item-picture` | 1280 | new | /moderation/media/12121212-0000-4000-8000-000000000001 — a picture the automatic check was unsure about: viewer, Details, check labels, Approve, Reje… |
| `admin-media-review-item-preview-unavailable` | 1280 | new | /moderation/media/12121212-0000-4000-8000-000000000001 — no signed link: 'The preview link isn’t available right now.' |
| `admin-media-review-item-profile-avatar` | 1280+640+820 | new | /moderation/media/avatar%3Acccccccc-0000-4000-8000-000000000061%3Afile-1 — a profile picture (id avatar:…): round viewer, 'Used in Profile', Approve,… |
| `admin-media-review-item-profile-cover` | 1280 | new | /moderation/media/cover%3Acccccccc-0000-4000-8000-000000000061%3Afile-2 — a cover photo (id cover:…): wide viewer |
| `admin-media-review-item-reject-busy` | 1280 | new | /moderation/media/12121212-0000-4000-8000-000000000001 — reason typed, Reject picture pressed, POST held: 'Rejecting…' |
| `admin-media-review-item-reject-dialog` | 1280 | new | /moderation/media/12121212-0000-4000-8000-000000000001 — Reject pressed: 'Reject this picture?' with a required reason the uploader sees |
| `admin-media-review-item-reject-error` | 1280 | new | /moderation/media/12121212-0000-4000-8000-000000000001 — POST answers 500: the red line in the dialog |
| `admin-media-review-item-reject-reason-missing` | 1280 | new | /moderation/media/12121212-0000-4000-8000-000000000001 — the reason box focused then left empty: 'Enter a reason to continue.' (the submit stays disa… |
| `admin-media-review-item-reported` | 1280 | new | /moderation/media/12121212-0000-4000-8000-000000000001 — a reported, hidden picture: the 'Reported by 2 people… hidden from everyone but its author' … |
| `admin-media-review-item-set-aside-busy` | 1280 | new | /moderation/media/12121212-0000-4000-8000-000000000001 — reason typed, Confirm pressed, POST held: 'Setting aside…' |
| `admin-media-review-item-set-aside-dialog` | 1280 | new | /moderation/media/12121212-0000-4000-8000-000000000001 — Suspected illegal imagery pressed: the set-aside dialog with its three consequence lines |
| `admin-media-review-item-set-aside-error` | 1280 | new | /moderation/media/12121212-0000-4000-8000-000000000001 — POST answers 409 suspected_illegal_already_recorded: 'This file has already been set aside.' |
| `admin-media-review-item-set-aside-reason-error` | 1280 | new | /moderation/media/12121212-0000-4000-8000-000000000001 — Confirm pressed with no reason |
| `admin-media-review-item-set-aside-record` | 1280 | new | /moderation/media/12121212-0000-4000-8000-000000000001 — a file already set aside: the 'Set aside as suspected illegal imagery' callout with Open the… |
| `admin-media-review-item-set-aside-restricted` | 1280 | new | /moderation/media/12121212-0000-4000-8000-000000000001 — POST answers the vetting 403: the dialog closes and the restricted notice shows above Details |
| `admin-media-review-item-video` | 1280 | new | /moderation/media/12121212-0000-4000-8000-000000000001 — a video (the player is a <video> with the signed link; the runner answers media with a PNG, … |
| `admin-media-review-queue-approved-empty` | 1280 | new | /moderation/media — Show set to Approved: 'No items match this view.' |
| `admin-media-review-queue-empty` | 1280 | new | /moderation/media — nothing pending: 'Nothing to review' |
| `admin-media-review-queue-error` | 1280 | new | /moderation/media — list GET answers 500: the 'Couldn’t load the review queue' card with Try again |
| `admin-media-review-queue-load-more` | 1280 | new | /moderation/media — a next cursor: '4+ pending' pill and the Load more button |
| `admin-media-review-queue-load-more-busy` | 1280 | new | /moderation/media — Load more pressed, second GET held: 'Loading…' |
| `admin-media-review-queue-loading` | 1280 | new | /moderation/media — list GET held: 'Loading the review queue…' (stats answered) |
| `admin-media-review-queue-not-vetted` | 1280 | new | /moderation/media — admin who is not child-safety vetted: the 'Suspected illegal imagery' link is not drawn |
| `admin-media-review-queue-populated` | 1280 | new | /moderation/media — four pending items (auto-check, reported and hidden, video, profile picture), stats card and filters |
| `admin-media-review-queue-stats-error` | 1280 | new | /moderation/media — stats GET answers 500: the Last 7 days card shows the error with Try again; the list is fine |

### Moderation: queue

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-moderation-appeals-empty` | 1280 | new | /moderation?tab=appeals — Appeals tab, nothing actioned |
| `admin-moderation-appeals-error` | 1280 | new | /moderation?tab=appeals — Appeals tab, list answers 500 |
| `admin-moderation-appeals-loading` | 1280 | new | /moderation?tab=appeals — Appeals tab, list held |
| `admin-moderation-appeals-populated` | 1280 | new | /moderation?tab=appeals — Appeals tab (opened with ?tab=appeals, the link the Contact enquiries tab uses): 2 actioned reports with a pending appeal |
| `admin-moderation-open-empty` | 1280 | new | /moderation — Open Reports: list answers [] |
| `admin-moderation-open-error` | 1280 | new | /moderation — list answers 500: the server's words and Retry |
| `admin-moderation-open-load-more-busy` | 1280 | new | /moderation — 'Load more' pressed, page 2 held |
| `admin-moderation-open-loading` | 1280 | new | /moderation — list held: 'Loading the moderation queue…' |
| `admin-moderation-open-populated` | 1280 | new | /moderation — Open Reports tab: 6 reports (a minor flag, a public reporter, a Contact Us report, a null category) and a next cursor |

### Moderation: reports

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-report-detail-account-suspended` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — post author suspended through this report: 'Account suspended' pill and callout, Record an… |
| `admin-report-detail-action-error` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — Warn User pressed, PATCH answers 500: the red line above the buttons |
| `admin-report-detail-action-restricted` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — Warn User pressed, PATCH answers the vetting 403: the restricted notice replaces Take acti… |
| `admin-report-detail-action-saving` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — Warn User pressed, PATCH held: the button reads 'Saving…' and the others lock |
| `admin-report-detail-appeal-busy` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — reason typed, Record appeal pressed, POST held: 'Recording…' |
| `admin-report-detail-appeal-dialog` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — Record an appeal pressed: the dialog with the two paragraphs and the reason field |
| `admin-report-detail-appeal-reason-error` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — Record appeal pressed with no reason: 'Enter a reason for the appeal.' |
| `admin-report-detail-appeal-recorded` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — POST answers the report with a pending staff-recorded appeal: the page shows the recorded-… |
| `admin-report-detail-appeal-recorded-by-staff` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — staff recorded an appeal for the suspended person: pending pill 'Pending, recorded by staf… |
| `admin-report-detail-appeal-window-closed` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — POST answers 403 appeal_window_closed: the server's own line in the dialog |
| `admin-report-detail-bad-faith-busy` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — reason typed, Confirm bad faith pressed, POST held: 'Saving…' |
| `admin-report-detail-bad-faith-dialog` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — Reporter acted in bad faith pressed: the confirmation dialog |
| `admin-report-detail-bad-faith-error` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — POST answers 409 reporter_has_no_account: the server's line in the dialog |
| `admin-report-detail-bad-faith-reason-error` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — Confirm bad faith pressed with no reason |
| `admin-report-detail-banter-room-active` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — Bants room report, room already active: Active pill, no button |
| `admin-report-detail-banter-room-gone` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — Bants room report, the room row is gone: 'This room no longer exists.' |
| `admin-report-detail-banter-room-inactive` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — Bants room report, room inactive and staff may reactivate: Room status Inactive and the Re… |
| `admin-report-detail-concerns-minor` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — report that concerns a minor: severity High, the Concerns a minor badge and the vetting no… |
| `admin-report-detail-content-removed` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — post removed by a moderator: the 'Content removed' pill in Reported content |
| `admin-report-detail-escalate-error` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — PATCH escalate answers 500: the red line in the Escalate card |
| `admin-report-detail-escalate-restricted` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — PATCH escalate answers the vetting 403: the card is replaced by the restricted notice |
| `admin-report-detail-escalate-saving` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — escalation notes typed, Record escalation pressed, PATCH held: 'Recording…' |
| `admin-report-detail-escalated` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — escalation already recorded: the Last recorded line and 'Update escalation record' |
| `admin-report-detail-from-enquiry` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — report escalated from a Contact Us enquiry: its own view (Reported enquiry, Report details… |
| `admin-report-detail-from-enquiry-dismiss-error` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — Dismiss Report pressed on an enquiry report, PATCH answers 500 |
| `admin-report-detail-from-enquiry-gone` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — enquiry report whose enquiry has been deleted: 'The enquiry this report came from couldn’t… |
| `admin-report-detail-hold-bad-faith` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — an active bad-faith hold: the 6-month hold shows its end date |
| `admin-report-detail-hold-legal` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — an active legal hold: the HOLD row with 'Active since' and Lift hold |
| `admin-report-detail-legal-hold-dialog` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — Legal hold pressed: the confirmation dialog ('both accounts') |
| `admin-report-detail-lift-hold-dialog` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — Lift hold pressed on an active legal hold: the Lift hold dialog |
| `admin-report-detail-lift-hold-error` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — Lift hold confirmed, PATCH answers 409 hold_already_lifted: the server's line in the dialog |
| `admin-report-detail-load-error` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — GET answers 500: the 'Report not found' card with the could-not-load line |
| `admin-report-detail-loading` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — GET report held: 'Loading the report…' |
| `admin-report-detail-message` | 1280+640+820 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — message report with the reporter's three context messages: Message fields, 'Messages aroun… |
| `admin-report-detail-message-context-hidden` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — message report whose chat involves a child, read by a non-vetted admin: 'Context hidden: t… |
| `admin-report-detail-message-edited-deleted` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — edited message deleted by the sender, no context added: Edited, Message status, current an… |
| `admin-report-detail-message-unavailable` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — message report where the message is gone: 'The reported message is no longer available.' |
| `admin-report-detail-not-found` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — GET answers 404: 'Report not found' with the bookmarked-link line |
| `admin-report-detail-open-fixture` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — open report on a Grassroots fixture: Suspend User not offered, the helper line says so |
| `admin-report-detail-open-post` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — open post report: Reported content, Report details, Take action buttons (Remove Content, W… |
| `admin-report-detail-open-user` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — open report on a user account: the Suspend User helper line for a user |
| `admin-report-detail-public-reporter` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — report from the public form (no account): reporter shown as 'Public report: <email>' |
| `admin-report-detail-restricted` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — GET answers the child-safety-vetting 403: the restricted notice in place of the report |
| `admin-report-detail-reviewed-dismissed` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — already dismissed: the Already reviewed card and the case-level actions |
| `admin-report-detail-room-reactivate-busy` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — Reactivate Room pressed, POST held: 'Saving…' |
| `admin-report-detail-room-reactivate-error` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — POST answers 500: 'Couldn’t reactivate the room. Please try again.' |
| `admin-report-detail-suspend-busy` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — confirm pressed, PATCH held: 'Suspending…' |
| `admin-report-detail-suspend-dialog` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — Suspend User pressed: 'Suspend this account?' with the five lines (no category list in rep… |
| `admin-report-detail-suspend-done` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — PATCH answers the actioned report: the page stays and shows Account suspended |
| `admin-report-detail-suspend-error` | 1280 | new | /moderation/reports/dddddddd-0000-4000-8000-000000000001 — PATCH answers 500: the fixed line in the dialog |

### Moderation: suspected illegal

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-suspected-illegal-detail-age-proof` | 1280 | new | /moderation/suspected-illegal/14141414-0000-4000-8000-000000000001 — a tournament age proof: Tournament and Team rows, no 'Open the review item' link |
| `admin-suspected-illegal-detail-filed` | 1280 | new | /moderation/suspected-illegal/14141414-0000-4000-8000-000000000001 — a filed record: Decision card with the body, reference, time and note |
| `admin-suspected-illegal-detail-filed-error` | 1280 | new | /moderation/suspected-illegal/14141414-0000-4000-8000-000000000001 — POST answers 500: the fixed line above the form |
| `admin-suspected-illegal-detail-filed-errors` | 1280 | new | /moderation/suspected-illegal/14141414-0000-4000-8000-000000000001 — Record that this was filed pressed with an empty form: field errors |
| `admin-suspected-illegal-detail-filed-saved` | 1280 | new | /moderation/suspected-illegal/14141414-0000-4000-8000-000000000001 — POST answers the filed record: the 'Recorded' banner and the Decision card |
| `admin-suspected-illegal-detail-filed-saving` | 1280 | new | /moderation/suspected-illegal/14141414-0000-4000-8000-000000000001 — form filled, submit pressed, POST held: 'Saving…' |
| `admin-suspected-illegal-detail-load-error` | 1280 | new | /moderation/suspected-illegal/14141414-0000-4000-8000-000000000001 — GET answers 500: 'Couldn’t load the record' with Try again |
| `admin-suspected-illegal-detail-loading` | 1280 | new | /moderation/suspected-illegal/14141414-0000-4000-8000-000000000001 — GET held: 'Loading the record…' |
| `admin-suspected-illegal-detail-no-access` | 1280 | new | /moderation/suspected-illegal/14141414-0000-4000-8000-000000000001 — GET answers a plain 403: 'You don’t have access to this record' |
| `admin-suspected-illegal-detail-no-suggested-body` | 1280 | new | /moderation/suspected-illegal/14141414-0000-4000-8000-000000000001 — uploader country unknown: 'No body is suggested for this uploader’s country.' an… |
| `admin-suspected-illegal-detail-not-filed` | 1280 | new | /moderation/suspected-illegal/14141414-0000-4000-8000-000000000001 — a decided-not-to-file record: Decision card with the reason |
| `admin-suspected-illegal-detail-not-filed-error` | 1280 | new | /moderation/suspected-illegal/14141414-0000-4000-8000-000000000001 — Record a decision not to file pressed with no reason: 'Enter a reason to continu… |
| `admin-suspected-illegal-detail-not-found` | 1280 | new | /moderation/suspected-illegal/14141414-0000-4000-8000-000000000001 — GET answers 404: 'Record not found' |
| `admin-suspected-illegal-detail-open` | 1280 | new | /moderation/suspected-illegal/14141414-0000-4000-8000-000000000001 — a record waiting for a filing decision: The file, suggested bodies (pending coun… |
| `admin-suspected-illegal-detail-other-body` | 1280 | new | /moderation/suspected-illegal/14141414-0000-4000-8000-000000000001 — 'Other' chosen as the body and the form submitted empty: 'Name the body.' |
| `admin-suspected-illegal-detail-restricted` | 1280 | new | /moderation/suspected-illegal/14141414-0000-4000-8000-000000000001 — GET answers the vetting 403 |
| `admin-suspected-illegal-list-empty` | 1280 | new | /moderation/suspected-illegal — no records: 'No records.' |
| `admin-suspected-illegal-list-error` | 1280 | new | /moderation/suspected-illegal — GET answers 500: the alert callout and a Retry button |
| `admin-suspected-illegal-list-filtered-empty` | 1280 | new | /moderation/suspected-illegal — Status set to Not filed and Apply filter pressed: 'No records are waiting for a filing decision.' |
| `admin-suspected-illegal-list-load-more` | 1280 | new | /moderation/suspected-illegal — a next cursor: Load more |
| `admin-suspected-illegal-list-load-more-error` | 1280 | new | /moderation/suspected-illegal — Load more pressed, second GET answers 500: 'Couldn’t load more records. Try again.' |
| `admin-suspected-illegal-list-loading` | 1280 | new | /moderation/suspected-illegal — GET held: 'Loading the records…' |
| `admin-suspected-illegal-list-no-access` | 1280 | new | /moderation/suspected-illegal — GET answers a plain 403 (editor): 'You don’t have access to these records' |
| `admin-suspected-illegal-list-populated` | 1280 | new | /moderation/suspected-illegal — four records: one waiting for a filing decision (highlighted), one video, one filed, one decided-not-to-file |
| `admin-suspected-illegal-list-vetting` | 1280 | new | /moderation/suspected-illegal — GET answers the vetting 403: the restricted notice |

### Profile

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-profile-2fa-load-error` | 1280 | new | /profile — GET status answers 500: the red banner and 'Try again' |
| `admin-profile-2fa-loading` | 1280 | new | /profile — GET two-factor status held: 'Loading two-factor status…' |
| `admin-profile-2fa-off` | 1280 | new | /profile — two-factor not set up: pill absent, 'Two-factor authentication is not turned on.' |
| `admin-profile-2fa-on-can-turn-off` | 1280 | new | /profile — enforcement off: no 'required' note, both Regenerate backup codes and Turn off two-factor offered |
| `admin-profile-2fa-regenerate-busy` | 1280 | new | /profile — password typed, Regenerate pressed, POST held: 'Working…' |
| `admin-profile-2fa-regenerate-codes` | 1280 | new | /profile — POST answers 10 codes: 'Your new backup codes' dialog (shown once; Done stays disabled until the box is ticked) |
| `admin-profile-2fa-regenerate-dialog` | 1280 | new | /profile — Regenerate backup codes pressed: password dialog |
| `admin-profile-2fa-regenerate-error` | 1280 | new | /profile — POST answers 500: 'Couldn’t regenerate your backup codes. Please try again.' |
| `admin-profile-2fa-regenerate-wrong-password` | 1280 | new | /profile — POST answers 401 two_factor_incorrect_password: 'Incorrect password' banner in the dialog |
| `admin-profile-2fa-turn-off-busy` | 1280 | new | /profile — password typed, Turn off pressed, POST held: 'Working…' |
| `admin-profile-2fa-turn-off-dialog` | 1280 | new | /profile — enforcement off, Turn off two-factor pressed: 'Turn off two-factor authentication?' with the warning |
| `admin-profile-2fa-turn-off-done` | 1280 | new | /profile — POST answers 204: 'Two-factor authentication turned off' banner above a card with the Off pill |
| `admin-profile-2fa-turn-off-wrong-password` | 1280 | new | /profile — POST answers 401 two_factor_incorrect_password |
| `admin-profile-edit` | 1280 | new | /profile — Edit Profile pressed: name and phone fields, email and role read-only with the 'changed by a superadmin' note |
| `admin-profile-edit-error` | 1280 | new | /profile — Save pressed, PATCH answers 400: the red line above the fields |
| `admin-profile-edit-saving` | 1280 | new | /profile — Edit Profile, phone changed, Save pressed, PATCH held: 'Saving…' |
| `admin-profile-load-failed` | 1280 | new | /profile — GET /admin/profile answers 500 at start-up: the shell opens and the page reads 'Loading your profile…' for good (no error, no retry) |
| `admin-profile-password-done` | 1280 | new | /profile — POST answers a fresh session: 'Password changed' panel with Done |
| `admin-profile-password-error` | 1280 | new | /profile — POST answers 500 |
| `admin-profile-password-form` | 1280 | new | /profile — Change Password pressed: the three password fields, the 12-character hint and the sign-out note |
| `admin-profile-password-mismatch` | 1280 | new | /profile — new password and confirmation differ, Update password pressed |
| `admin-profile-password-saving` | 1280 | new | /profile — valid details, Update password pressed, POST held: 'Updating…' |
| `admin-profile-password-too-short` | 1280 | new | /profile — an 8-character new password, Update password pressed |
| `admin-profile-password-wrong-current` | 1280 | new | /profile — POST answers 401: 'Your current password is incorrect.' |
| `admin-profile-view` | 1280 | new | /profile — the profile card (initials, name, role, full name, email, role, phone) and the two-factor card, on with enforcement |
| `admin-profile-view-no-phone` | 1280 | new | /profile — same card with no phone saved: the Phone value reads '—' |

### Reset password

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-reset-password-form` | 1280 | new | /reset-password?token=sample-reset-token-0001 — the emailed link opened: 'Set a new password' with two fields and the 12-character rule |
| `admin-reset-password-link-refused` | 1280 | new | /reset-password?token=sample-reset-token-0001 — POST answers 401 (bad, used or expired token): 'This link can't be used.' with Back to sign in |
| `admin-reset-password-mismatch` | 1280 | new | /reset-password?token=sample-reset-token-0001 — the two passwords differ |
| `admin-reset-password-no-token` | 1280 | new | /reset-password — the page opened with no token in the address: the same 'This link can't be used.' state at once |
| `admin-reset-password-rate-limited` | 1280 | new | /reset-password?token=sample-reset-token-0001 — POST answers 429: 'Too many attempts. Please wait a few minutes and try again.' |
| `admin-reset-password-refused-400` | 1280 | new | /reset-password?token=sample-reset-token-0001 — POST answers 400 (the server will not take that password): the too-short sentence, the form stays |
| `admin-reset-password-server-error` | 1280 | new | /reset-password?token=sample-reset-token-0001 — POST answers 500: 'Couldn’t change your password. Please try again.' |
| `admin-reset-password-submitting` | 1280 | new | /reset-password?token=sample-reset-token-0001 — valid passwords, POST held: 'Updating…' |
| `admin-reset-password-success` | 1280 | new | /reset-password?token=sample-reset-token-0001 — POST answers 200: 'Your password has been changed. Sign in with your new password.' and a Sign in but… |
| `admin-reset-password-too-short` | 1280 | new | /reset-password?token=sample-reset-token-0001 — an 8-character password, Update password pressed |

### Search

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-search-error` | 1280 | new | /search?q=ade — GET search answers 500: the red banner and 'Try again' |
| `admin-search-idle` | 1280 | new | /search — no query: 'What you can search' intro |
| `admin-search-invalid` | 1280 | new | /search?q=ade — the API answers 400 admin_search_query_invalid: 'That search can’t be used' |
| `admin-search-loading` | 1280 | new | /search?q=ade — GET search held: 'Searching for “ade”…' with two skeleton cards; the bar shows 'Searching…' |
| `admin-search-no-results` | 1280 | new | /search?q=zzzzz — every group empty: '0 results' and the 'No results' banner |
| `admin-search-results-all-groups` | 1280 | new | /search?q=ade — superadmin: all six groups have matches (users, reports, contact enquiries, articles, staff, media review) |
| `admin-search-results-capped` | 1280 | new | /search?q=ade — a group at its cap (20 users, truncated): '20+ results', 'Showing the first 20…' and the refine line |
| `admin-search-results-editor` | 1280 | new | /search?q=ade — signed in as an editor: the server returns only articles (the other groups are absent and not drawn) |
| `admin-search-results-one` | 1280 | new | /search?q=ade_b — one hit in one group: '1 result in 1 group' |
| `admin-search-too-long` | 1280 | new | /search?q=ade — the API answers 400 admin_search_query_too_long: 'That search is too long' |
| `admin-search-too-short` | 1280 | new | /search?q=ab — a 2-character query: 'Keep typing' (no request is sent) |

### Settings (roles, points caps, profile tools)

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-add-role-admin-viewer` | 1280 | new | /settings/roles/new — signed in as an admin: the role list offers only editor, moderator and tournament coordinator; Tournament coordinator chosen |
| `admin-add-role-created-generated-password` | 1280 | new | /settings/roles/new — filled with no password, POST answers with a generated temporary password (shown once, Copy password) |
| `admin-add-role-created-own-password` | 1280 | new | /settings/roles/new — filled with a password and its confirmation, POST answers without temporaryPassword |
| `admin-add-role-email-taken` | 1280 | new | /settings/roles/new — Submit pressed, POST answers 409: the email field error |
| `admin-add-role-empty` | 1280 | new | /settings/roles/new — empty 'Add a New Role' form |
| `admin-add-role-error` | 1280 | new | /settings/roles/new — Submit pressed, POST answers 500: 'Couldn't create the account…' |
| `admin-add-role-errors` | 1280 | new | /settings/roles/new — Submit pressed on the empty form: email, name and role errors |
| `admin-add-role-filled` | 1280 | new | /settings/roles/new — email, name and Editor chosen: the role sentence shows under the select |
| `admin-add-role-forbidden` | 1280 | new | /settings/roles/new — Submit pressed, POST answers 403 without a code: 'You aren't allowed to add accounts…' |
| `admin-add-role-not-allowed` | 1280 | new | /settings/roles/new — signed in as an editor: a card 'You aren't allowed to add accounts', no form |
| `admin-add-role-password-errors` | 1280 | new | /settings/roles/new — valid details, a 5-character password and no confirmation, Submit pressed |
| `admin-add-role-password-mismatch` | 1280 | new | /settings/roles/new — valid details, a 14-character password and a different confirmation, Submit pressed |
| `admin-add-role-rejected-400` | 1280 | new | /settings/roles/new — Submit pressed, POST answers 400: 'Some of these details weren't accepted…' |
| `admin-add-role-saving` | 1280 | new | /settings/roles/new — filled, Submit pressed, POST held: 'Saving…' |
| `admin-deactivate-blocked-last-super-admin` | 1280 | earlier | /settings — confirm pressed on another super admin, PATCH answers 409 |
| `admin-deactivate-blocked-own` | 1280 | earlier | /settings — Deactivate account on the signed-in admin's own row (no request is sent) |
| `admin-deactivate-done` | 1280 | earlier | /settings — confirm pressed, PATCH answers the updated row |
| `admin-deactivate-error` | 1280 | earlier | /settings — confirm pressed, PATCH answers 500 |
| `admin-deactivate-removing` | 1280 | earlier | /settings — Deactivate account on Tola Bello's row, confirm pressed, PATCH held |
| `admin-delete-role-busy` | 1280 | new | /settings/roles/delete/aaaaaaaa-0000-4000-8000-000000000002 — Remove account pressed, DELETE held: 'Removing…' |
| `admin-delete-role-confirm` | 1280 | new | /settings/roles/delete/aaaaaaaa-0000-4000-8000-000000000002 — direct visit: the staff list is read; 'Remove this staff account?' with Remove account … |
| `admin-delete-role-done` | 1280 | new | /settings/roles/delete/aaaaaaaa-0000-4000-8000-000000000002 — Remove account pressed, DELETE answers: back on the Roles list with 'Account removed.' |
| `admin-delete-role-error` | 1280 | new | /settings/roles/delete/aaaaaaaa-0000-4000-8000-000000000002 — Remove account pressed, DELETE answers 409: the message with a 'Try again' link inside … |
| `admin-delete-role-load-error` | 1280 | new | /settings/roles/delete/aaaaaaaa-0000-4000-8000-000000000002 — GET /admin/staff answers 500: 'Couldn't load this account.' and Back to Roles |
| `admin-delete-role-loading` | 1280 | new | /settings/roles/delete/aaaaaaaa-0000-4000-8000-000000000002 — GET /admin/staff held: 'Loading this account…' |
| `admin-delete-role-not-found` | 1280 | new | /settings/roles/delete/aaaaaaaa-0000-4000-8000-000000000002 — the list does not hold this id: 'This account isn't in the Roles list. It may already h… |
| `admin-edit-role-admin-viewer-read-only` | 1280 | new | /settings/roles/edit/aaaaaaaa-0000-4000-8000-000000000003 — signed in as an admin looking at a super admin: role select and Deactivate disabled, the … |
| `admin-edit-role-deactivated` | 1280 | new | /settings/roles/edit/aaaaaaaa-0000-4000-8000-000000000002 — deactivated account: 'deactivated' pill and 'Reactivate account' |
| `admin-edit-role-last-super-admin` | 1280 | new | /settings/roles/edit/aaaaaaaa-0000-4000-8000-000000000003 — the last active super admin: Remove account replaced by 'This is the last active super ad… |
| `admin-edit-role-load-error` | 1280 | new | /settings/roles/edit/aaaaaaaa-0000-4000-8000-000000000002 — GET /admin/staff answers 500: card 'Admin account not found' with the load-failed sentenc… |
| `admin-edit-role-loaded` | 1280 | new | /settings/roles/edit/aaaaaaaa-0000-4000-8000-000000000002 — direct visit (no router state): the staff list is read and Tola Bello's row found; every … |
| `admin-edit-role-loading` | 1280 | new | /settings/roles/edit/aaaaaaaa-0000-4000-8000-000000000002 — GET /admin/staff held: 'Loading this admin account…' |
| `admin-edit-role-not-found` | 1280 | new | /settings/roles/edit/aaaaaaaa-0000-4000-8000-000000000002 — the list does not hold this id: card 'Admin account not found' with the 'first 250 staff … |
| `admin-edit-role-own-account` | 1280 | new | /settings/roles/edit/aaaaaaaa-0000-4000-8000-000000000001 — the signed-in super admin's own row: Remove account replaced by 'You can't remove your ow… |
| `admin-edit-role-reset-busy` | 1280 | new | /settings/roles/edit/aaaaaaaa-0000-4000-8000-000000000002 — reset confirmed, POST held: the confirm button reads 'Working…' and the dialog is locked |
| `admin-edit-role-reset-dialog` | 1280 | new | /settings/roles/edit/aaaaaaaa-0000-4000-8000-000000000002 — Reset two-factor pressed: 'Reset two-factor for Tola Bello?' with the can't-be-undone ban… |
| `admin-edit-role-reset-done` | 1280 | new | /settings/roles/edit/aaaaaaaa-0000-4000-8000-000000000002 — reset confirmed, POST answers: card shows 'Two-factor reset' and the pill flips to Off |
| `admin-edit-role-reset-error` | 1280 | new | /settings/roles/edit/aaaaaaaa-0000-4000-8000-000000000002 — reset confirmed, POST answers 500: the error stays inside the dialog |
| `admin-edit-role-save-error` | 1280 | new | /settings/roles/edit/aaaaaaaa-0000-4000-8000-000000000002 — Submit pressed, PATCH answers 409 with the API's sentence (last active super admin) |
| `admin-edit-role-saved` | 1280 | new | /settings/roles/edit/aaaaaaaa-0000-4000-8000-000000000002 — Moderator chosen, Submit pressed, PATCH answers the row: 'Role updated. It applies at … n… |
| `admin-edit-role-saving` | 1280 | new | /settings/roles/edit/aaaaaaaa-0000-4000-8000-000000000002 — Moderator chosen, Submit pressed, PATCH role held: 'Saving…' |
| `admin-edit-role-status-busy` | 1280 | new | /settings/roles/edit/aaaaaaaa-0000-4000-8000-000000000002 — Deactivate account pressed, PATCH status held: 'Updating…' |
| `admin-edit-role-status-error` | 1280 | new | /settings/roles/edit/aaaaaaaa-0000-4000-8000-000000000002 — Deactivate account pressed, PATCH status answers 409 |
| `admin-edit-role-two-factor-off` | 1280 | new | /settings/roles/edit/aaaaaaaa-0000-4000-8000-000000000002 — admin with no two-factor: pill 'Off', reset disabled with the reason |
| `admin-edit-role-vetted` | 1280 | new | /settings/roles/edit/aaaaaaaa-0000-4000-8000-000000000002 — row with a child-safety vetting record: 'Vetted', 'Recorded … by Dayo Founder' and 'Clear… |
| `admin-edit-role-vetting-busy` | 1280 | new | /settings/roles/edit/aaaaaaaa-0000-4000-8000-000000000002 — Mark as vetted pressed, PATCH vetting held: 'Updating…' |
| `admin-edit-role-vetting-error` | 1280 | new | /settings/roles/edit/aaaaaaaa-0000-4000-8000-000000000002 — Mark as vetted pressed, PATCH vetting answers 500 |
| `admin-points-caps-confirm` | 1280 | new | /settings/points-caps — give cap changed to 40, Save pressed: the 'Change the daily caps?' callout with Confirm and Cancel |
| `admin-points-caps-forbidden-editor` | 1280 | new | /settings/points-caps — signed in as an editor, GET answers 403: the API's message as the red line |
| `admin-points-caps-invalid` | 1280 | new | /settings/points-caps — 'abc' typed in the give field, Save pressed: 'Enter whole numbers from 1 to 1000 in both fields.' |
| `admin-points-caps-load-error` | 1280 | new | /settings/points-caps — GET answers 500: the red line (no retry control) |
| `admin-points-caps-loaded` | 1280 | new | /settings/points-caps — GET answers the two caps |
| `admin-points-caps-loading` | 1280 | new | /settings/points-caps — GET held: 'Loading…' |
| `admin-points-caps-save-error` | 1280 | new | /settings/points-caps — confirmed, PUT answers 400 with a message: the red line above the Save button |
| `admin-points-caps-saved` | 1280 | new | /settings/points-caps — confirmed, PUT answers the new caps: 'Caps saved' callout |
| `admin-points-caps-saving` | 1280 | new | /settings/points-caps — confirmed, PUT held: the button reads 'Saving…' |
| `admin-points-caps-unchanged` | 1280 | new | /settings/points-caps — Save pressed with nothing changed: 'Nothing has changed.' |
| `admin-settings-roles-empty` | 1280 | new | /settings — list answers [] |
| `admin-settings-roles-error` | 1280 | new | /settings — list answers 500: the server's words and Retry |
| `admin-settings-roles-forbidden` | 1280 | new | /settings — signed in as an editor, the API answers 403 |
| `admin-settings-roles-load-more-busy` | 1280 | new | /settings — a first page with a cursor, 'Load more' pressed, page 2 held |
| `admin-settings-roles-loading` | 1280 | new | /settings — list held: 'Loading staff accounts…' |
| `admin-settings-roles-populated` | 1280+640 | new | /settings — superadmin: staff list of 7 (every role, one deactivated, one with two-factor Off, own row, last superadmin) |
| `admin-settings-roles-reset-could-not-send` | 1280 | new | /settings — POST answers 503: the dialog closes and the red line reads 'We couldn't send the email. Try again later.' |
| `admin-settings-roles-reset-dialog` | 1280 | new | /settings — 'Send password reset link' pressed on Tola Bello's row: 'Send a password reset link to Tola Bello?' |
| `admin-settings-roles-reset-refused-suspended` | 1280 | new | /settings — POST answers 409 staff_account_not_active: the red line 'This account is suspended, so a reset link can't be sent.' |
| `admin-settings-roles-reset-sending` | 1280 | new | /settings — 'Send link' pressed, POST held: 'Sending…', every control disabled |
| `admin-settings-roles-reset-sent` | 1280 | new | /settings — POST answers 200: the dialog closes and the line above the table reads "We've emailed a link to Tola Bello." |

### Talents

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-talent-week-action-error` | 1280 | new | /talents/2026-12-14 — Remove pressed on a slot, DELETE answers 500: the red callout above the columns |
| `admin-talent-week-contest-source` | 1280 | new | /talents/2026-12-14 — a draft week using the Contest source: 'Stage 2 entries from past contests' and Ask entrants for permission |
| `admin-talent-week-discard-dialog` | 1280 | new | /talents/2026-12-14 — Discard draft pressed: 'Discard this draft?' |
| `admin-talent-week-draft` | 1280 | new | /talents/2026-12-14 — a draft week, 2 of 5 slots filled, shortlist beside it with Suggested / Rising / spike / Guardian approved pills |
| `admin-talent-week-draft-empty` | 1280 | new | /talents/2026-12-14 — a draft week with no slots and no qualifying clips: Publish week disabled, 'No clips qualify this week yet.' |
| `admin-talent-week-end-dialog` | 1280 | new | /talents/2026-12-14 — End week pressed: 'End this week?' |
| `admin-talent-week-ended` | 1280 | new | /talents/2026-12-14 — an ended week: read-only slots, no shortlist, no End week |
| `admin-talent-week-full-draft` | 1280+640+820 | new | /talents/2026-12-14 — a draft with all 5 slots, one sponsored: the sponsor field and the Sponsored pill |
| `admin-talent-week-live` | 1280 | new | /talents/2026-12-14 — a published, live week: Live pill, End week, Pull clip on each slot |
| `admin-talent-week-load-error` | 1280 | new | /talents/2026-12-14 — GET answers 500: the alert callout 'Couldn't load this right now. Please try again.' and Try again |
| `admin-talent-week-loading` | 1280 | new | /talents/2026-12-14 — GET week held: 'Loading…' |
| `admin-talent-week-moderator-readonly` | 1280 | new | /talents/2026-12-14 — a moderator: controls locked, no shortlist card, no Publish |
| `admin-talent-week-not-qualifying` | 1280 | new | /talents/2026-12-14 — a slot whose clip no longer qualifies: the 'hidden from the homepage' callout with 'Remove it and add a replacement.' |
| `admin-talent-week-publish-dialog` | 1280 | new | /talents/2026-12-14 — Publish week pressed: the list of headlines and the 'I have checked every clip' box (Publish disabled until ticked) |
| `admin-talent-week-publish-error` | 1280 | new | /talents/2026-12-14 — box ticked and Publish week pressed, POST answers 500: the dialog closes and the red callout shows |
| `admin-talent-week-pull-dialog` | 1280 | new | /talents/2026-12-14 — Pull clip pressed on a live week: 'Pull this clip?' |
| `admin-talents-weeks-empty` | 1280 | new | /talents — list answers {weeks: []}: the intro line and the table header only |
| `admin-talents-weeks-error` | 1280 | new | /talents — list answers 500: the callout 'Couldn’t load this right now. Please try again.' and 'Try again' |
| `admin-talents-weeks-loading` | 1280 | new | /talents — list held: 'Loading…' |
| `admin-talents-weeks-populated` | 1280 | new | /talents — list answers 4 weeks: draft, scheduled, live, ended (one week crosses the new year) |

### Tournaments: age proofs

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-age-proof-review-already-decided` | 1280 | new | /tournaments/age-proofs/pp-0001 — Approve pressed, POST answers 409: the API's words in a callout, Approve and Reject switched off and 'The document … |
| `admin-age-proof-review-approve-busy` | 1280 | new | /tournaments/age-proofs/pp-0001 — Approve pressed, POST approve held: the button reads 'Approving…' |
| `admin-age-proof-review-decision-error` | 1280 | new | /tournaments/age-proofs/pp-0001 — Approve pressed, POST answers 500: the API's words in a callout; the buttons stay on |
| `admin-age-proof-review-document-error` | 1280 | new | /tournaments/age-proofs/pp-0001 — the document request answers 500: 'We couldn’t show this document, so it can’t be approved. Try again, or reject it… |
| `admin-age-proof-review-document-loading` | 1280 | new | /tournaments/age-proofs/pp-0001 — the document request held: 'Loading the document…' and Approve disabled |
| `admin-age-proof-review-editor-no-access` | 1280 | new | /tournaments/age-proofs/pp-0001 — an editor opens the URL: the 'not allowed' card |
| `admin-age-proof-review-forbidden` | 1280 | new | /tournaments/age-proofs/pp-0001 — GET age proof answers 403 with no code: the 'not allowed' card |
| `admin-age-proof-review-legacy-pdf` | 1280 | new | /tournaments/age-proofs/pp-0001 — a proof stored as a PDF: 'This is a PDF, which we no longer accept, so it can’t be approved. Reject it and ask for … |
| `admin-age-proof-review-load-error` | 1280 | new | /tournaments/age-proofs/pp-0001 — GET age proof answers 500: the callout and 'Try again' |
| `admin-age-proof-review-loading` | 1280 | new | /tournaments/age-proofs/pp-0001 — GET age proof held: 'Loading age proof…' |
| `admin-age-proof-review-no-account-details` | 1280 | new | /tournaments/age-proofs/pp-0001 — the account has no name and no date of birth on record: 'Not on record' and 'Not set' |
| `admin-age-proof-review-not-found` | 1280 | new | /tournaments/age-proofs/pp-0001 — GET age proof answers 404: the API's words in a callout and no retry |
| `admin-age-proof-review-not-vetted` | 1280 | new | /tournaments/age-proofs/pp-0001 — GET age proof answers 403 with code child_safety_vetting_required: the full-page message |
| `admin-age-proof-review-opened` | 1280+640+820 | new | /tournaments/age-proofs/pp-0001 — a proof opened: the document image beside the account card (username, tournament, team, name on the account, date o… |
| `admin-age-proof-review-reject-busy` | 1280 | new | /tournaments/age-proofs/pp-0001 — Reject age proof pressed, POST reject held: the button reads 'Rejecting…' |
| `admin-age-proof-review-reject-panel` | 1280 | new | /tournaments/age-proofs/pp-0001 — Reject pressed: the panel 'Reject this age proof' with the reason select (Document is unreadable), an optional staf… |
| `admin-age-proof-review-reject-reason-note` | 1280 | new | /tournaments/age-proofs/pp-0001 — reason 'Other' chosen and a staff note typed |
| `admin-age-proof-set-aside-already-decided` | 1280 | new | /tournaments/age-proofs/pp-0001 — Confirm pressed, POST answers 409 age_proof_already_decided: 'This age proof was already decided. Nothing was chang… |
| `admin-age-proof-set-aside-busy` | 1280 | new | /tournaments/age-proofs/pp-0001 — Confirm pressed, POST suspected-illegal held: the button reads 'Setting aside…' |
| `admin-age-proof-set-aside-dialog` | 1280 | new | /tournaments/age-proofs/pp-0001 — 'Suspected illegal imagery' pressed: the dialog with the three effect lines, an empty required reason and '0 / 500' |
| `admin-age-proof-set-aside-done` | 1280 | new | /tournaments/age-proofs/pp-0001 — Confirm pressed, POST answers 201: the dialog closes, the document is dropped and the banner 'Set aside. The file i… |
| `admin-age-proof-set-aside-empty-error` | 1280 | new | /tournaments/age-proofs/pp-0001 — Confirm pressed with no reason: 'Enter a reason to continue.' |
| `admin-age-proof-set-aside-error` | 1280 | new | /tournaments/age-proofs/pp-0001 — Confirm pressed, POST answers 500: 'Couldn’t set this aside. Nothing was changed. Please try again.' (the typed rea… |
| `admin-age-proof-set-aside-not-vetted` | 1280 | new | /tournaments/age-proofs/pp-0001 — Confirm pressed, POST answers 403 with code child_safety_vetting_required: the dialog closes and the full-page mess… |
| `admin-age-proof-set-aside-typed` | 1280 | new | /tournaments/age-proofs/pp-0001 — a reason typed in the dialog |
| `admin-age-proofs-queue-editor-no-access` | 1280 | new | /tournaments/age-proofs — an editor opens the page: the 'not allowed' card (no request is made) |
| `admin-age-proofs-queue-empty` | 1280 | new | /tournaments/age-proofs — no proofs: '0 waiting' and 'No age proofs to review' / 'When a player uploads a document, it appears here.' |
| `admin-age-proofs-queue-error` | 1280 | new | /tournaments/age-proofs — GET age proofs answers 500: the callout 'We couldn’t load the age proofs.' with Try again |
| `admin-age-proofs-queue-filtered` | 1280 | new | /tournaments/age-proofs?tournament=t-northland — the Tournament filter set to Northland Youth Trophy: two proofs |
| `admin-age-proofs-queue-forbidden` | 1280 | new | /tournaments/age-proofs — GET age proofs answers 403 with no code: the 'not allowed' card |
| `admin-age-proofs-queue-load-more` | 1280 | new | /tournaments/age-proofs — a next cursor: '6 waiting so far' and Load more |
| `admin-age-proofs-queue-load-more-busy` | 1280 | new | /tournaments/age-proofs — Load more pressed, second page held: 'Loading age proofs…' and the button is gone |
| `admin-age-proofs-queue-load-more-error` | 1280 | new | /tournaments/age-proofs — Load more pressed, second page answers 500: the callout 'We couldn’t load the age proofs.' with Try again, above the rows t… |
| `admin-age-proofs-queue-loading` | 1280 | new | /tournaments/age-proofs — GET age proofs held: 'Loading age proofs…' |
| `admin-age-proofs-queue-not-vetted` | 1280 | new | /tournaments/age-proofs — GET age proofs answers 403 with code child_safety_vetting_required: the full-page message and no retry |
| `admin-age-proofs-queue-populated` | 1280 | new | /tournaments/age-proofs — six proofs waiting, oldest first: one with no username ('Unnamed player'), one 'Removed' with no Review button; '6 waiting' |

### Tournaments: detail, stages, areas, create and other

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-emergency-contact-asking` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — Show contact pressed, POST held: 'Asking…' |
| `admin-emergency-contact-error-network` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — the request is refused (network down): the fallback line |
| `admin-emergency-contact-error-server` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — POST answers 500 without a message: the generic 'Request failed (500)' the client builds |
| `admin-emergency-contact-form-empty` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — Emergency contact pressed on Skipper_9: the inline form, empty, 'Show contact' disabled |
| `admin-emergency-contact-reason-too-short` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — 'help' typed (4 characters): the hint '5 to 300 characters.' and 'Show contact' still disable… |
| `admin-emergency-contact-reason-valid` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — a valid reason typed: 'Show contact' enabled |
| `admin-emergency-contact-refused-api-message` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — POST answers 403 with a plain API message: shown as it comes |
| `admin-emergency-contact-refused-not-found` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — POST answers 404 with the API's words |
| `admin-emergency-contact-refused-superadmin-only` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — POST answers 403 with code superadmin_only: the Console's own sentence |
| `admin-emergency-contact-shown` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — contact shown with the countdown line and Hide |
| `admin-emergency-contact-shown-not-recorded` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — contact shown with every field 'Not recorded' |
| `admin-emergency-contact-shown-partly-recorded` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — contact shown with the name and relationship but 'Not recorded' for the phone |
| `admin-stage-settings-editable` | 1280+640 | earlier | /tournaments/t-riverside — Tournament detail, stage cards: a group stage (per area) and an overall knockout stage, nothing set (placeholders show the… |
| `admin-stage-settings-field-error` | 1280+640 | earlier | /tournaments/t-riverside — 'Teams per group' set to 'abc' and 'Points for a win' to 99, Save pressed: the inline errors (no request is sent) |
| `admin-stage-settings-knockout-per-area` | 1280+640 | earlier | /tournaments/t-riverside — a per-area knockout stage: the 'Go through from each area' field and no tie-break list |
| `admin-stage-settings-locked` | 1280+640 | earlier | /tournaments/t-riverside — 'Number of groups' changed to 4, Save pressed, PATCH answers 409 stage_settings_locked_by_fixtures: the locked note and th… |
| `admin-stage-settings-refused` | 1280+640 | earlier | /tournaments/t-riverside — Save pressed, PATCH answers 400 with the API's words (the error callout) |
| `admin-stage-settings-saved` | 1280+640 | earlier | /tournaments/t-riverside — Save pressed, PATCH answers, the tournament is read again with the SAME settings (see the report: when the read-back diffe… |
| `admin-stage-settings-saving` | 1280+640 | earlier | /tournaments/t-riverside — Save pressed, PATCH held: the button reads 'Saving…' |
| `admin-stage-settings-seeding-options` | 1280+640 | earlier | /tournaments/t-riverside — the Seeding select shown expanded (size=4 set in the page by the runner, because a headless browser does not draw the nati… |
| `admin-stage-settings-tiebreak-all-options` | 1280+640 | earlier | /tournaments/t-riverside — all six tie-break codes the code offers, in a custom order, with the move up / move down / Remove controls |
| `admin-stage-settings-tiebreak-default-off` | 1280+640 | earlier | /tournaments/t-riverside — 'Use the default order' unticked: the list starts from the API's resolved order |
| `admin-stage-settings-values-set` | 1280+640 | earlier | /tournaments/t-riverside — group stage with values set, a custom tie-break order and 'Set by hand' seeding; knockout with legs 2 |
| `admin-tournament-create-empty` | 1280+640 | new | /tournaments/new — empty form: no areas, the 'Suggested stages' callout |
| `admin-tournament-create-error` | 1280 | new | /tournaments/new — Create tournament pressed, POST answers 409: the red callout above the form |
| `admin-tournament-create-errors` | 1280 | new | /tournaments/new — Create tournament pressed on the empty form: name, country, region and time zone flagged |
| `admin-tournament-create-filled` | 1280 | new | /tournaments/new — details filled, four areas pasted, the two suggested stages added |
| `admin-tournament-create-no-access` | 1280 | new | /tournaments/new — signed in as a moderator: card 'You can’t create tournaments', no form |
| `admin-tournament-create-paste-dialog` | 1280 | new | /tournaments/new — Paste many pressed: the dialog with its empty text area, '0 names found' |
| `admin-tournament-create-paste-names` | 1280 | new | /tournaments/new — five lines pasted (one repeated): '4 names found', 'Add 4 names' |
| `admin-tournament-create-saving` | 1280 | new | /tournaments/new — filled, Create tournament pressed, POST held: 'Saving…' |
| `admin-tournament-create-start-date-past` | 1280 | new | /tournaments/new — start date 1 Dec 2026 (already past), Create tournament pressed: the message by the date field |
| `admin-tournament-create-start-date-refused` | 1280 | new | /tournaments/new — POST answers 400 'Start date must be in the future': the API's refusal shown by the date field |
| `admin-tournament-detail-area-add-duplicate` | 1280 | new | /tournaments/t-riverside — 'North' typed in the add field and Add area pressed, POST areas answers 409: the API's words under the field |
| `admin-tournament-detail-area-delete-refused` | 1280 | new | /tournaments/t-riverside — Delete North pressed on an area that has entries: DELETE answers 409, the words show under the row (no confirmation step) |
| `admin-tournament-detail-area-paste-busy` | 1280 | new | /tournaments/t-riverside — 'Add 3 names' pressed, POST areas held: the button reads 'Working…' |
| `admin-tournament-detail-area-paste-dialog` | 1280 | new | /tournaments/t-riverside — Paste many pressed and four lines typed (one repeats an existing area): '3 names found.' |
| `admin-tournament-detail-area-paste-error` | 1280 | new | /tournaments/t-riverside — 'Add 3 names' pressed, POST areas answers 409: the API's words inside the dialog, which stays open |
| `admin-tournament-detail-area-rename` | 1280 | new | /tournaments/t-riverside — Rename pressed on North: the name becomes an input with Save and Cancel |
| `admin-tournament-detail-area-rename-duplicate` | 1280 | new | /tournaments/t-riverside — rename to 'Central', Save pressed, PATCH area answers 409: the API's words under the row |
| `admin-tournament-detail-area-rename-empty` | 1280 | new | /tournaments/t-riverside — rename input emptied, Save pressed: 'Give this area a name.' under the row (no request) |
| `admin-tournament-detail-areas-at-limit` | 1280 | new | /tournaments/t-riverside — 200 areas (the limit): the add field is disabled and 'A tournament can have at most 200 areas.' |
| `admin-tournament-detail-cancel-busy` | 1280 | new | /tournaments/t-riverside — cancel confirmed, POST cancel held: 'Working…' |
| `admin-tournament-detail-cancel-dialog` | 1280 | new | /tournaments/t-riverside — Cancel tournament pressed: the confirmation dialog 'Cancel this tournament?' |
| `admin-tournament-detail-cancel-error` | 1280 | new | /tournaments/t-riverside — cancel confirmed, POST cancel answers 409: dialog closes, callout on the page |
| `admin-tournament-detail-cancelled` | 1280 | new | /tournaments/t-riverside — cancelled: 'This tournament is cancelled. It cannot be reopened.' |
| `admin-tournament-detail-draft-blocked-all` | 1280 | new | /tournaments/t-riverside — a draft with no start date, no areas and no stages: Open disabled and the callout lists all three reasons |
| `admin-tournament-detail-draft-blocked-date-passed` | 1280 | new | /tournaments/t-riverside — a draft whose start date has passed: the callout says 'The start date has passed. Choose a later one.' |
| `admin-tournament-detail-draft-ready` | 1280+640+820 | new | /tournaments/t-riverside — a draft with a start date, three areas (no entries yet) and two stages: Open enabled, areas and stages editable, 'Show pla… |
| `admin-tournament-detail-editor-view` | 1280 | new | /tournaments/t-riverside — an editor: can open, close, start and cancel and edit areas, but the Show player names and match settings cards are not dr… |
| `admin-tournament-detail-finished` | 1280 | new | /tournaments/t-riverside — finished: navy pill, no buttons, read-only areas |
| `admin-tournament-detail-load-error` | 1280 | new | /tournaments/t-riverside — GET tournament answers 500: the API's words and a 'Try again' link-button |
| `admin-tournament-detail-loading` | 1280 | new | /tournaments/t-riverside — GET tournament held: 'Loading tournament…' under the back link |
| `admin-tournament-detail-moderator-view` | 1280 | new | /tournaments/t-riverside — a moderator: the page is read-only (no buttons, no start-date field, no Show player names, no match settings cards) |
| `admin-tournament-detail-not-found` | 1280 | new | /tournaments/t-riverside — GET tournament answers 404: 'Tournament not found.' and no retry |
| `admin-tournament-detail-open-busy` | 1280 | new | /tournaments/t-riverside — Open pressed on a ready draft, POST open held: every header button is disabled (there is no 'Working…' text on the page bu… |
| `admin-tournament-detail-open-refused` | 1280 | new | /tournaments/t-riverside — Open pressed, POST open answers 409: the API's words in a red callout above the cards |
| `admin-tournament-detail-open-registration-closed` | 1280 | new | /tournaments/t-riverside — open, registration closed: the pill reads 'Registration closed' and the button 'Reopen registration' |
| `admin-tournament-detail-open-registration-open` | 1280+640 | new | /tournaments/t-riverside — open, registration open: Close registration, Start tournament and Cancel tournament; areas editable with entry counts; sta… |
| `admin-tournament-detail-player-names-confirm` | 1280 | new | /tournaments/t-riverside — the switch pressed while off: the dialog 'Show player names publicly?' |
| `admin-tournament-detail-player-names-confirm-busy` | 1280 | new | /tournaments/t-riverside — confirmed, POST player-names held: the dialog button reads 'Working…' |
| `admin-tournament-detail-player-names-error` | 1280 | new | /tournaments/t-riverside — confirmed, POST player-names answers 403: the dialog closes and the API's words show as a callout inside the card |
| `admin-tournament-detail-player-names-on` | 1280 | new | /tournaments/t-riverside — the Show player names switch on: the card says 'On. The public team page can show each team’s cleared players by username.' |
| `admin-tournament-detail-running` | 1280 | new | /tournaments/t-riverside — running: no status buttons, areas read-only ('This tournament is running, so nothing here can be changed.') |
| `admin-tournament-detail-stage-add-card` | 1280 | new | /tournaments/t-riverside — Add stage pressed: a new 'Stage 3' card with an empty name, Per area scope and Knockout format; the Add stage button is di… |
| `admin-tournament-detail-stage-add-name-empty` | 1280 | new | /tournaments/t-riverside — Add stage, then Save changes with no name: 'Give this stage a name.' |
| `admin-tournament-detail-stage-add-refused` | 1280 | new | /tournaments/t-riverside — a new stage named and saved, POST stages answers 400: the API's words under the new card |
| `admin-tournament-detail-stage-delete-refused` | 1280 | new | /tournaments/t-riverside — Delete Knockout pressed, DELETE stage answers 409: the words under that card (no confirmation step) |
| `admin-tournament-detail-stage-edited` | 1280 | new | /tournaments/t-riverside — stage 1 renamed: 'Save changes', 'Cancel' and 'Unsaved changes' appear on its card |
| `admin-tournament-detail-stage-name-empty` | 1280 | new | /tournaments/t-riverside — stage 1 name emptied, Save changes pressed: 'Give this stage a name.' (no request) |
| `admin-tournament-detail-stage-save-refused` | 1280 | new | /tournaments/t-riverside — stage 1 renamed and saved, PATCH stage answers 409: the API's words under that card |
| `admin-tournament-detail-start-busy` | 1280 | new | /tournaments/t-riverside — start confirmed, POST start held: the dialog button reads 'Working…' and both buttons are disabled |
| `admin-tournament-detail-start-date-edited` | 1280 | new | /tournaments/t-riverside — the date input changed to 2027-04-01: 'Save start date' becomes enabled |
| `admin-tournament-detail-start-date-refused` | 1280 | new | /tournaments/t-riverside — date changed, Save start date pressed, PATCH answers 400: the API's words in a callout |
| `admin-tournament-detail-start-dialog` | 1280 | new | /tournaments/t-riverside — Start tournament pressed: the confirmation dialog 'Start this tournament?' |
| `admin-tournament-detail-start-error` | 1280 | new | /tournaments/t-riverside — start confirmed, POST start answers 409: the dialog closes and the API's words show as a red callout on the page |
| `admin-tournament-entries-approve-refused` | 1280 | new | /tournaments/t-riverside/entries — Approve pressed on Eastbrook Athletic, POST approve answers 409: the API's words in a callout above the (reloaded)… |
| `admin-tournament-entries-coordinator-view` | 1280 | new | /tournaments/t-riverside/entries — a tournament coordinator: no Organiser column (lean table), no Approve / Reject, no Players link |
| `admin-tournament-entries-empty` | 1280 | new | /tournaments/t-riverside/entries — no entries, no filter: 'No entries yet' / 'Entries appear here when a team organiser enters a team.' |
| `admin-tournament-entries-empty-filtered` | 1280 | new | /tournaments/t-riverside/entries?area=a-s — a filter that returns nothing: 'No entries match' / 'Try different filters, or clear them.' |
| `admin-tournament-entries-error` | 1280 | new | /tournaments/t-riverside/entries — GET entries answers 500: the callout and 'Try again' |
| `admin-tournament-entries-filtered-area` | 1280 | new | /tournaments/t-riverside/entries?area=a-n — the North area filter on (as the Areas card links to it): three entries and a 'Clear filters' button |
| `admin-tournament-entries-filtered-status` | 1280 | new | /tournaments/t-riverside/entries — Status select set to Rejected: the one rejected entry with its 'Note:' line and 'Clear filters' |
| `admin-tournament-entries-load-more` | 1280 | new | /tournaments/t-riverside/entries — first page of 8 with a next cursor: '8 entries so far' and Load more |
| `admin-tournament-entries-load-more-busy` | 1280 | new | /tournaments/t-riverside/entries — Load more pressed, the second page held: 'Loading entries…' under the table and the button is gone |
| `admin-tournament-entries-load-more-error` | 1280 | new | /tournaments/t-riverside/entries — Load more pressed, second page answers 500: the red callout and 'Try again' above the table that stays |
| `admin-tournament-entries-loading` | 1280 | new | /tournaments/t-riverside/entries — GET entries held: 'Loading entries…' |
| `admin-tournament-entries-moderator-view` | 1280 | new | /tournaments/t-riverside/entries — a moderator: the same table with no Approve or Reject buttons (the Players link stays on approved entries) |
| `admin-tournament-entries-populated` | 1280+640+820 | new | /tournaments/t-riverside/entries — eight entries in four statuses: Approve / Reject on the two submitted, a Players link on approved ones, an organis… |
| `admin-tournament-entries-reject-busy` | 1280 | new | /tournaments/t-riverside/entries — 'Reject entry' pressed, POST reject held: the button reads 'Working…' |
| `admin-tournament-entries-reject-dialog` | 1280 | new | /tournaments/t-riverside/entries — Reject pressed on Eastbrook Athletic: the dialog 'Reject this entry?' with team, city and area, an empty optional … |
| `admin-tournament-entries-reject-dialog-note` | 1280 | new | /tournaments/t-riverside/entries — a note typed in the reject dialog: the counter moves |
| `admin-tournament-entries-reject-error` | 1280 | new | /tournaments/t-riverside/entries — 'Reject entry' pressed, POST reject answers 409: the dialog closes and the API's words show as a callout above the… |
| `admin-tournament-entries-running-readonly` | 1280 | new | /tournaments/t-riverside/entries — a running tournament: entries are read-only (no Approve or Reject on the submitted rows, because decisions are onl… |
| `admin-tournament-frame-error` | 1280 | new | /tournaments/t-riverside/generate — GET tournament answers 500 on a match screen: the callout and 'Try again' |
| `admin-tournament-frame-loading` | 1280 | new | /tournaments/t-riverside/generate — GET tournament held on a match screen (Generate fixtures shown): 'Loading tournament…' under the back link. The s… |
| `admin-tournament-frame-not-found` | 1280 | new | /tournaments/t-riverside/generate — GET tournament answers 404 on a match screen: 'Tournament not found.' with no retry |
| `admin-tournament-settings-field-error` | 1280+640 | earlier | /tournaments/t-riverside — 'Limit to' chosen, 150 typed, Save pressed: the inline bound message (no request is sent) |
| `admin-tournament-settings-refused` | 1280+640 | earlier | /tournaments/t-riverside — Dispute window set to 48, Save pressed, PATCH answers 400 with the API's words |
| `admin-tournament-settings-saved` | 1280+640 | earlier | /tournaments/t-riverside — Save pressed, PATCH answers and the tournament is read again with the new value: 'Saved.' |
| `admin-tournament-settings-saving` | 1280+640 | earlier | /tournaments/t-riverside — Save pressed, PATCH held: 'Saving…' |
| `admin-tournament-settings-values-set` | 1280+640 | earlier | /tournaments/t-riverside — all three on: 18 players, closes 60 minutes before kick-off, 48 hours to dispute |

### Tournaments: entries

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-entry-players-coordinator-no-access` | 1280 | new | /tournaments/t-riverside/entries/e-ng/players — a tournament coordinator opens the players URL directly: the Console's 'no access' page |
| `admin-entry-players-empty` | 1280 | new | /tournaments/t-riverside/entries — no players: the four standard tiles read 0 and 'No players on this entry yet' (reached by pressing 'Players' on No… |
| `admin-entry-players-error` | 1280 | new | /tournaments/t-riverside/entries — GET players answers 500: the API's words and 'Try again' (reached by pressing 'Players' on Northgate Rovers in the… |
| `admin-entry-players-loading` | 1280 | new | /tournaments/t-riverside/entries — GET players held: 'Loading players…' (reached by pressing 'Players' on Northgate Rovers in the entries list, so th… |
| `admin-entry-players-not-found` | 1280 | new | /tournaments/t-riverside/entries — GET players answers 404: 'This entry was not found.' (no retry) (reached by pressing 'Players' on Northgate Rovers… |
| `admin-entry-players-populated` | 1280 | new | /tournaments/t-riverside/entries — thirteen players: six cleared, two awaiting age proof, two awaiting guardian, one awaiting player, one consent wit… |

### Tournaments: generate fixtures

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-generate-applied` | 1280 | new | /tournaments/t-riverside/generate — Preview then Generate fixtures: 'Fixtures saved.' with 'View matches' and 'schedule them' links and 'Saved fixtur… |
| `admin-generate-finished` | 1280 | new | /tournaments/t-riverside/generate — a finished tournament: 'This tournament is finished' notice and the form in a disabled fieldset |
| `admin-generate-form` | 1280+640 | new | /tournaments/t-riverside/generate — the form before any preview: stage, 'Every area', seed; Preview enabled, Generate fixtures disabled |
| `admin-generate-no-stages` | 1280 | new | /tournaments/t-riverside/generate — a tournament with no stages: 'No stages yet' / 'A stage must be added to the tournament before fixtures can be dr… |
| `admin-generate-preview-all-areas` | 1280 | new | /tournaments/t-riverside/generate — Preview pressed with 'Every area': North and Central drawn, South refused inside the list |
| `admin-generate-preview-busy` | 1280 | new | /tournaments/t-riverside/generate — Preview pressed, POST held: the Preview button reads 'Working…' |
| `admin-generate-preview-knockout` | 1280 | new | /tournaments/t-riverside/generate — the Knockout stage chosen (overall, so no area select), Preview pressed: the bracket with waiting slots such as '… |
| `admin-generate-preview-one-area` | 1280 | new | /tournaments/t-riverside/generate — North chosen, Preview pressed: summary line and the six pairings |
| `admin-generate-refused-no-code` | 1280 | new | /tournaments/t-riverside/generate — Preview pressed, POST answers 500 with no code: just the API's words in a callout |
| `admin-generate-refused-replace-blocked` | 1280 | new | /tournaments/t-riverside/generate — Replace fixtures pressed, the repeat POST answers 409 fixtures_replace_blocked: titled 'Results already exist, so… |
| `admin-generate-refused-too-few` | 1280 | new | /tournaments/t-riverside/generate — Preview pressed, POST answers 409 fixtures_too_few_entries: titled 'There are fewer than two teams to draw' |
| `admin-generate-replace-busy` | 1280 | new | /tournaments/t-riverside/generate — Replace fixtures pressed, the repeat POST held: 'Working…' in the dialog |
| `admin-generate-replace-dialog` | 1280 | new | /tournaments/t-riverside/generate — Preview pressed, POST answers 409 fixtures_exist: the dialog 'Replace the existing fixtures?' |
| `admin-generate-role-no-access` | 1280 | new | /tournaments/t-riverside/generate — an editor opens the page: 'Your role cannot generate fixtures.' (no form) |
| `admin-generate-seed-invalid` | 1280 | new | /tournaments/t-riverside/generate — 'bad!' typed in Seed: 'Use letters, numbers, spaces and . : - only.' and both buttons disabled |

### Tournaments: list

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-tournaments-editor` | 1280 | new | /tournaments — editor: 'Create tournament' shows but there are no Tournaments / Age proofs tabs |
| `admin-tournaments-empty` | 1280 | new | /tournaments — superadmin: list answers []: 'No tournaments yet / Create one to get started.' |
| `admin-tournaments-empty-filtered` | 1280 | new | /tournaments — Status select set to Finished, nothing matches |
| `admin-tournaments-empty-moderator` | 1280 | new | /tournaments — moderator, list answers []: 'No tournaments yet / No tournament has been created.' (no 'Create one' hint) |
| `admin-tournaments-error` | 1280 | new | /tournaments — list answers 500: the alert callout and 'Try again' |
| `admin-tournaments-filter-running` | 1280 | new | /tournaments — Status select set to Running |
| `admin-tournaments-load-more-busy` | 1280 | new | /tournaments — 'Load more' pressed, page 2 held |
| `admin-tournaments-loading` | 1280 | new | /tournaments — list held: 'Loading tournaments…' |
| `admin-tournaments-moderator` | 1280 | new | /tournaments — moderator: the tabs show (a moderator reviews age proofs) but there is no 'Create tournament' |
| `admin-tournaments-populated` | 1280+640+820 | new | /tournaments — superadmin: list answers 6 tournaments in every status (open with registration open and closed, running, draft with no date, finished,… |

### Tournaments: match add and edit

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-match-add-empty` | 1280 | new | /tournaments/t-riverside/matches/new — the Add a match form: stage (group stage, per area), an Area select 'Choose…', Home and Away 'Not set', empty … |
| `admin-match-add-filled` | 1280 | new | /tournaments/t-riverside/matches/new — area North, Northgate Rovers v Millside United, 14 March 10:00, a ground, match 7, round 1, Group A typed |
| `admin-match-add-finished` | 1280 | new | /tournaments/t-riverside/matches/new — a finished tournament: the notice and the form in a disabled fieldset |
| `admin-match-add-knockout-slots` | 1280 | new | /tournaments/t-riverside/matches/new — the Knockout stage with both sides set to 'Waiting for a result…' (a slot text each) and 'must have a winner' … |
| `admin-match-add-problems` | 1280 | new | /tournaments/t-riverside/matches/new — round '100' typed and Add match pressed with no area chosen: the list 'Choose the area this match belongs to.'… |
| `admin-match-add-refused` | 1280 | new | /tournaments/t-riverside/matches/new — Add match pressed, POST matches answers 409: the API's words in a callout above the buttons |
| `admin-match-add-role-no-access` | 1280 | new | /tournaments/t-riverside/matches/new — an editor opens the page: 'Your role cannot add or change matches.' |
| `admin-match-add-saving` | 1280 | new | /tournaments/t-riverside/matches/new — Add match pressed on the filled form, POST matches held: the button reads 'Saving…' |
| `admin-match-edit-has-result` | 1280 | new | /tournaments/t-riverside/matches/m-northgate-millside/edit — Edit match on a match that has a result: the line 'This match has a result. The API refu… |
| `admin-match-edit-loading` | 1280 | new | /tournaments/t-riverside/matches/m-northgate-millside/edit — GET match held (the tournament loaded): 'Loading match…' |
| `admin-match-edit-not-found` | 1280 | new | /tournaments/t-riverside/matches/m-northgate-millside/edit — GET match answers 404: the API's words in a callout (no retry) |
| `admin-match-edit-populated` | 1280 | new | /tournaments/t-riverside/matches/m-northgate-millside/edit — Edit match on a scheduled group match: stage and area as a line of text, both teams chos… |
| `admin-match-edit-refused` | 1280 | new | /tournaments/t-riverside/matches/m-northgate-millside/edit — Save match pressed, PATCH answers 409: the API's words in a callout |
| `admin-match-edit-saving` | 1280 | new | /tournaments/t-riverside/matches/m-northgate-millside/edit — Save match pressed, PATCH held: 'Saving…' |
| `admin-match-edit-slots` | 1280 | new | /tournaments/t-riverside/matches/m-northgate-millside/edit — Edit match on a knockout semi-final whose sides are waiting slots: both sides show the s… |
| `admin-match-scheduled-team-sheets` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — a scheduled match: the action row, the facts and the Team sheets card with both sheets (one p… |
| `admin-match-team-sheets-none` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — Team sheets card with neither sheet sent |
| `admin-match-team-sheets-one-side` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — Team sheets card with only the away sheet sent: 'No team sheet sent.' under the home team |
| `admin-matches-disputed-filter-on` | 1280+640 | earlier | /tournaments/t-riverside/matches?status=disputed — the Disputed filter on (as the Finish panel links to it): the select reads 'Disputed (2)', the cou… |
| `admin-matches-empty-closed-tournament` | 1280+640 | earlier | /tournaments/t-riverside/matches — no matches in a finished tournament: the 'This tournament is finished' notice, disabled buttons and the plain empt… |
| `admin-matches-empty-filtered` | 1280+640 | earlier | /tournaments/t-riverside/matches?status=postponed — a filter that matches nothing: 'No matches match' / 'Try a different filter.' |
| `admin-matches-empty-read-only-role` | 1280+640 | earlier | /tournaments/t-riverside/matches — no matches, not filtered, an editor (does not work matches): 'No match has been set up for this tournament.' and n… |
| `admin-matches-empty-writer` | 1280+640 | earlier | /tournaments/t-riverside/matches — no matches, not filtered, a coordinator/admin/superadmin: 'Generate fixtures from the entries, or add a match by h… |
| `admin-matches-error` | 1280+640 | earlier | /tournaments/t-riverside/matches — GET matches answers 500: the error and 'Try again' |
| `admin-matches-forbidden` | 1280+640 | earlier | /tournaments/t-riverside/matches — GET matches answers 403: the API's words, no 'Try again' |
| `admin-matches-load-more-busy` | 1280+640 | earlier | /tournaments/t-riverside/matches — Load more pressed, the second page held: the button is gone while the page loads (the code hides it, there is no s… |
| `admin-matches-load-more-done` | 1280+640 | earlier | /tournaments/t-riverside/matches — Load more pressed, second page answered: 12 rows and no button |
| `admin-matches-loading` | 1280+640 | earlier | /tournaments/t-riverside/matches — GET matches held: 'Loading matches…' |
| `admin-matches-populated-load-more` | 1280+640+820 | earlier+narrow | /tournaments/t-riverside/matches — first page of 8 matches in six statuses, a next page, and the '2 disputed' button |

### Tournaments: match results

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-result-confirm-dialog` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — Confirm result pressed: 'Confirm this result?' |
| `admin-result-confirmed` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — Confirm result pressed and confirmed in the dialog: status 'Confirmed', Reopen offered |
| `admin-result-correct-form` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — Correct result pressed on a match with a result: the form starts from 2 – 1 |
| `admin-result-dispute-resolved` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — a confirmed match whose dispute was resolved: 'Dispute resolved' with the decision |
| `admin-result-disputed-view` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — a disputed match: the Disputed card with the manager's note, Keep the result and Correct the … |
| `admin-result-enter-empty` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — Enter result pressed: the empty form (Played) |
| `admin-result-enter-penalties` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — a knockout match (needs a winner), 1 – 1, then the penalties 4 – 3 and the hint 'This match n… |
| `admin-result-enter-played` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — Played, 2 – 1 typed |
| `admin-result-enter-scorers` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — 3 – 2 with five scorer rows: home named, home named, an own goal credited to home (a Millside… |
| `admin-result-enter-walkover` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — Walkover chosen, winner Millside United ticked |
| `admin-result-entered-view` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — a match with a result entered, before any action: Correct result and Confirm result |
| `admin-result-error-drawn-needs-penalties` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — knockout 1 – 1, no penalties: 'This match needs a winner, so a drawn score needs penalties.' |
| `admin-result-error-goal-minute` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — 1 – 0, one scorer with minute 250: 'A goal minute must be a whole number from 0 to 200.' |
| `admin-result-error-goals-away` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — 1 – 0 with one goal for home and two for away: 'More goals are named for the away team (2) th… |
| `admin-result-error-goals-home` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — 1 – 0 with two goals credited to home: 'More goals are named for the home team (2) than its s… |
| `admin-result-error-no-winner-needed` (not captured) | none | earlier | /tournaments/t-riverside/matches/…, Enter result |
| `admin-result-error-penalties-level` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — knockout 1 – 1, penalties 4 – 4: 'The penalties can’t be level. One team must win.' |
| `admin-result-error-penalties-not-a-number` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — knockout 1 – 1, penalties 'x' and 3: the whole-number message under the home penalties |
| `admin-result-error-penalties-only-when-drawn` (not captured) | none | earlier | /tournaments/t-riverside/matches/…, Enter result |
| `admin-result-error-scores-empty` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — Save result pressed with both scores empty: 'Enter a whole number from 0 to 99.' under each |
| `admin-result-error-walkover-no-winner` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — Walkover chosen, no winner, Save result pressed: 'Choose the team that wins the walkover.' |
| `admin-result-refused-conflict` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — Save result pressed, POST answers 409: 'This match changed since you opened it.' and 'Reload … |
| `admin-result-refused-no-access` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — Save result pressed, POST answers 403: 'Your role has no access to this action.' |
| `admin-result-refused-other` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — Save result pressed, POST answers 400 with the API's words |
| `admin-result-reopen-dialog-cancelled` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — Reopen pressed on a CANCELLED match (superadmin): 'The match goes back to scheduled.' |
| `admin-result-reopen-dialog-confirmed` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — Reopen pressed on a CONFIRMED match (superadmin): 'The result goes back to “Result in”…' |
| `admin-result-reopen-dialog-dependent-has-result` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — the same, but match 36 already has a result: the callout 'Match 36, Semi-final already has a … |
| `admin-result-reopen-dialog-dependent-set` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — Reopen pressed on a CONFIRMED knockout match 31 (quarter-final, superadmin) whose winner is a… |
| `admin-result-resolve-correct` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — Correct the result pressed: the decision box and the result form starting from 2 – 1 ('Save a… |
| `admin-result-resolve-keep` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — Keep the result pressed, a decision typed: 'Keep and confirm' enabled |
| `admin-result-saved` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — Save result pressed, POST answers the match with its result: status 'Result in', Correct resu… |
| `admin-result-saving` | 1280+640 | earlier | /tournaments/t-riverside/matches/m-northgate-millside — Save result pressed, POST held: 'Saving…' |

### Tournaments: progression

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-progression-applied` | 1280 | new | /tournaments/t-riverside/progression?stage=s-groups&area=a-n — confirmed and applied: 'Progression applied' with 'See the next round' |
| `admin-progression-blocked-disputed` | 1280 | new | /tournaments/t-riverside/progression?stage=s-groups&area=a-n — Preview refused 409 progression_disputed: the words and a link 'Go to the matches' |
| `admin-progression-blocked-not-confirmed` | 1280 | new | /tournaments/t-riverside/progression?stage=s-groups&area=a-n — Preview refused 409 progression_not_confirmed: the words and a link 'Go to the matches' |
| `admin-progression-blocked-other` | 1280 | new | /tournaments/t-riverside/progression?stage=s-groups&area=a-n — Preview refused with a code the page has no link for: only the words |
| `admin-progression-blocked-tie` | 1280 | new | /tournaments/t-riverside/progression?stage=s-groups&area=a-n — Preview refused 409 progression_tie_unresolved: 'Progression is blocked', the level gr… |
| `admin-progression-choose-area` | 1280 | new | /tournaments/t-riverside/progression — opened with no area: 'Choose a area first.' and Preview disabled |
| `admin-progression-confirm-busy` | 1280 | new | /tournaments/t-riverside/progression?stage=s-groups&area=a-n — confirmed, the applying POST held: 'Working…' in the dialog |
| `admin-progression-confirm-dialog` | 1280 | new | /tournaments/t-riverside/progression?stage=s-groups&area=a-n — Preview then Apply progression: the dialog 'Apply progression?' |
| `admin-progression-finished` | 1280 | new | /tournaments/t-riverside/progression?stage=s-groups&area=a-n — a finished tournament: the notice and a disabled form |
| `admin-progression-no-stages` | 1280 | new | /tournaments/t-riverside/progression?stage=s-groups&area=a-n — a tournament with no stages: the card 'No stages yet' |
| `admin-progression-preview` | 1280 | new | /tournaments/t-riverside/progression?stage=s-groups&area=a-n — Preview pressed: 'Preview: who goes through', four group qualifiers and one 'best runn… |
| `admin-progression-ready` | 1280 | new | /tournaments/t-riverside/progression?stage=s-groups&area=a-n — opened from Standings with the stage and area in the link: Preview enabled, Apply prog… |
| `admin-progression-role-no-access` | 1280 | new | /tournaments/t-riverside/progression?stage=s-groups&area=a-n — a moderator opens the page: 'Your role cannot run progression.' |

### Tournaments: schedule matches

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-schedule-applied` | 1280 | new | /tournaments/t-riverside/schedule — Preview then Apply schedule: 'Schedule applied' and 'Back to the matches' |
| `admin-schedule-finished` | 1280 | new | /tournaments/t-riverside/schedule — a finished tournament: the notice and a disabled form |
| `admin-schedule-form-empty` | 1280 | new | /tournaments/t-riverside/schedule — the form before anything is typed: interval 90 and 1 at once, Preview and Apply schedule disabled |
| `admin-schedule-form-filled` | 1280 | new | /tournaments/t-riverside/schedule — first kick-off typed, two grounds typed: Preview enabled, Apply schedule still disabled |
| `admin-schedule-interval-invalid` | 1280 | new | /tournaments/t-riverside/schedule — '0' typed in 'Minutes between kick-offs': 'Enter 1 to 1440.' and the buttons disabled |
| `admin-schedule-preview` | 1280 | new | /tournaments/t-riverside/schedule — Preview pressed: eight placed matches in the tournament's zone and two 'Not placed' with the API's reason |
| `admin-schedule-preview-all-placed` | 1280 | new | /tournaments/t-riverside/schedule — Preview pressed, every match placed: no 'Not placed' block |
| `admin-schedule-refused` | 1280 | new | /tournaments/t-riverside/schedule — Preview pressed, POST answers 409: the API's words in a callout |
| `admin-schedule-role-no-access` | 1280 | new | /tournaments/t-riverside/schedule — a moderator opens the page: 'Your role cannot schedule matches.' |

### Tournaments: standings

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-standings-choose-area` | 1280 | new | /tournaments/t-riverside/standings — the group stage is per area, so nothing loads until an area is chosen: 'Choose a area to see its table.' |
| `admin-standings-empty` | 1280 | new | /tournaments/t-riverside/standings — North chosen but no table yet: 'No table yet' / 'A table appears once fixtures exist for this stage.' |
| `admin-standings-error` | 1280 | new | /tournaments/t-riverside/standings — North chosen, GET standings answers 500: the callout, and no retry control |
| `admin-standings-forbidden` | 1280 | new | /tournaments/t-riverside/standings — a moderator: GET standings answers 403, shown in the callout |
| `admin-standings-league-overall` | 1280 | new | /tournaments/t-riverside/standings — a round-robin stage over the whole tournament: no area select, one table with no group heading, no 'go through' … |
| `admin-standings-load-more` | 1280 | new | /tournaments/t-riverside/standings — a next cursor: a 'Load more' button under the tables |
| `admin-standings-loading` | 1280 | new | /tournaments/t-riverside/standings — North chosen, GET standings held: 'Loading standings…' |
| `admin-standings-no-tables` | 1280 | new | /tournaments/t-riverside/standings — a tournament with only a knockout stage: 'No tables' / 'This tournament has no group or league stage…' |
| `admin-standings-populated` | 1280+640 | new | /tournaments/t-riverside/standings — North chosen: two group tables, the first two in each group shaded as going through, the points note and 'The fi… |
| `admin-standings-tie-dialog` | 1280 | new | /tournaments/t-riverside/standings — Set order pressed: the dialog 'Set the order in Group B' with the two level teams and up / down arrows |
| `admin-standings-tie-dialog-error` | 1280 | new | /tournaments/t-riverside/standings — Save order pressed, PUT answers 409: the API's words inside the dialog, which stays open |
| `admin-standings-tie-dialog-saving` | 1280 | new | /tournaments/t-riverside/standings — Save order pressed, PUT standings-order held: the button reads 'Saving…' |
| `admin-standings-ties-unresolved` | 1280 | new | /tournaments/t-riverside/standings — two teams level in Group B: the amber note 'Teams are level and nobody has set their order.', the 'Tie unresolve… |
| `admin-standings-withdrawn-manual` | 1280 | new | /tournaments/t-riverside/standings — a withdrawn team (' (withdrawn)'), a hand-set order (' · set by hand') and the line 'Withdrawn teams are left ou… |

### Username reviews

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-username-review-detail-busy` | 1280 | new | /username-reviews/15151515-0000-4000-8000-000000000001 — reason typed, confirm pressed, POST held: 'Saving…' |
| `admin-username-review-detail-decided-declined` | 1280 | new | /username-reviews/15151515-0000-4000-8000-000000000001 — Decline confirmed: the banner says the username stays removed |
| `admin-username-review-detail-decided-reinstated` | 1280 | new | /username-reviews/15151515-0000-4000-8000-000000000001 — Reinstate confirmed: 'Decision recorded' banner, the pill Reinstated and a Decision card |
| `admin-username-review-detail-decline-dialog` | 1280 | new | /username-reviews/15151515-0000-4000-8000-000000000001 — Decline request pressed: the same dialog with Decline selected |
| `admin-username-review-detail-declined` | 1280 | new | /username-reviews/15151515-0000-4000-8000-000000000001 — an already declined request: Decision card, no actions |
| `admin-username-review-detail-error-generic` | 1280 | new | /username-reviews/15151515-0000-4000-8000-000000000001 — POST answers 500: 'Couldn’t save the decision' |
| `admin-username-review-detail-error-handle-unavailable` | 1280 | new | /username-reviews/15151515-0000-4000-8000-000000000001 — POST answers 409 username_review_handle_unavailable: 'This username can’t be restored' |
| `admin-username-review-detail-error-has-username` | 1280 | new | /username-reviews/15151515-0000-4000-8000-000000000001 — POST answers 409 username_review_user_has_username: 'This request can’t be decided any more' |
| `admin-username-review-detail-error-not-pending` | 1280 | new | /username-reviews/15151515-0000-4000-8000-000000000001 — POST answers 409 username_review_not_pending: 'This request was already decided' |
| `admin-username-review-detail-error-own-revocation` | 1280 | new | /username-reviews/15151515-0000-4000-8000-000000000001 — POST answers 403 username_review_own_revocation: 'You can’t decide this request' |
| `admin-username-review-detail-error-user-unavailable` | 1280 | new | /username-reviews/15151515-0000-4000-8000-000000000001 — POST answers 409 username_review_user_unavailable: 'This account has been deleted' |
| `admin-username-review-detail-load-error` | 1280 | new | /username-reviews/15151515-0000-4000-8000-000000000001 — list GET answers 500: 'Request not found' title with the could-not-load line |
| `admin-username-review-detail-loading` | 1280 | new | /username-reviews/15151515-0000-4000-8000-000000000001 — list GET held: 'Loading the review request…' |
| `admin-username-review-detail-not-found` | 1280 | new | /username-reviews/15151515-0000-4000-8000-000000000001 — the request is not in the list: 'Request not found' |
| `admin-username-review-detail-pending` | 1280+640+820 | new | /username-reviews/15151515-0000-4000-8000-000000000001 — a pending request: Removal and Request cards, the person's message, Reinstate username and D… |
| `admin-username-review-detail-reason-error` | 1280 | new | /username-reviews/15151515-0000-4000-8000-000000000001 — confirm pressed with no reason: 'Enter at least 10 characters.' |
| `admin-username-review-detail-reinstate-dialog` | 1280 | new | /username-reviews/15151515-0000-4000-8000-000000000001 — Reinstate username pressed: 'Decide on this request' with Reinstate selected |
| `admin-username-reviews-empty` | 1280 | new | /username-reviews — no pending requests: 'No pending requests.' |
| `admin-username-reviews-empty-declined` | 1280 | new | /username-reviews — Status set to Declined with no rows: 'No declined requests.' |
| `admin-username-reviews-error` | 1280 | new | /username-reviews — GET answers 500: the alert callout and Retry |
| `admin-username-reviews-load-more` | 1280 | new | /username-reviews — a next cursor: Load more |
| `admin-username-reviews-load-more-error` | 1280 | new | /username-reviews — Load more pressed, second GET answers 500 |
| `admin-username-reviews-loading` | 1280 | new | /username-reviews — GET held: 'Loading the review requests…' |
| `admin-username-reviews-populated` | 1280 | new | /username-reviews — pending requests (default filter): two pending, status filter shows Pending |

### Users: date-of-birth requests

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-dob-correction-applied` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001/dob-correction — POST answers applied: 'Correction applied' summary |
| `admin-dob-correction-confirm-busy` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001/dob-correction — Confirm correction pressed, POST held: 'Applying…' |
| `admin-dob-correction-confirm-dialog` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001/dob-correction — valid form, Review correction pressed: 'Confirm date of birth correction' with the what-… |
| `admin-dob-correction-confirm-error` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001/dob-correction — POST answers 500: the server's message inside the dialog |
| `admin-dob-correction-field-errors` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001/dob-correction — Review correction pressed on an empty form: the date and reason errors |
| `admin-dob-correction-form` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001/dob-correction — adult account: current date shown read-only, new date and reason empty, the do-not-enter… |
| `admin-dob-correction-guardian-block` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001/dob-correction — new date makes an adult account a minor with no guardian on file: the Guardian details b… |
| `admin-dob-correction-guardian-missing` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001/dob-correction — Review correction pressed with the guardian block empty: 'Enter the guardian’s name, ema… |
| `admin-dob-correction-load-error` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001/dob-correction — GET answers 500: the server's message and Retry; no form |
| `admin-dob-correction-loading` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001/dob-correction — GET /admin/users/:id held: 'Loading user…' |
| `admin-dob-correction-reason-has-date` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001/dob-correction — a date typed into the reason: refused client-side with its own message |
| `admin-dob-correction-restricted-account` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001/dob-correction — a minor's account read by a non-vetted admin: current date reads 'Needs child-safety vet… |
| `admin-dob-correction-vetting-refused` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001/dob-correction — POST answers the child-safety-vetting 403: back on the form with the restricted notice |
| `admin-dob-correction-waiting-approval` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001/dob-correction — POST answers approval_required: 'Waiting for a second approver' and the Pending pill |
| `admin-dob-requests-action-error` | 1280 | new | /users/dob-correction-requests — Approve pressed, POST answers 409: the server's message in the red line, the row stays |
| `admin-dob-requests-approved` | 1280 | new | /users/dob-correction-requests — Approve pressed on the first row: the row leaves and 'Correction approved and applied…' shows |
| `admin-dob-requests-declined` | 1280 | new | /users/dob-correction-requests — Decline pressed on the second row: 'Request closed. Nothing was changed.' |
| `admin-dob-requests-empty` | 1280 | new | /users/dob-correction-requests — no requests: 'No corrections are waiting for approval.' |
| `admin-dob-requests-error` | 1280 | new | /users/dob-correction-requests — GET answers 500: the red error line above an empty table |
| `admin-dob-requests-load-more` | 1280 | new | /users/dob-correction-requests — 20-row page flag: a next cursor, so the Load more button shows under the table |
| `admin-dob-requests-load-more-busy` | 1280 | new | /users/dob-correction-requests — Load more pressed, the second GET held: the button reads 'Loading…' |
| `admin-dob-requests-load-more-error` | 1280 | new | /users/dob-correction-requests — Load more pressed, the second GET answers 500: the red line shows, the rows stay |
| `admin-dob-requests-loading` | 1280 | new | /users/dob-correction-requests — GET held: 'Loading the requests.' under the table header |
| `admin-dob-requests-populated` | 1280 | new | /users/dob-correction-requests — three waiting requests: one asked by someone else with Approve and Decline, one by you with only Withdraw |
| `admin-dob-requests-restricted` | 1280 | new | /users/dob-correction-requests — GET answers the child-safety-vetting 403: 'Needs child-safety vetting' card in place of the list |

### Users: incorrect details

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-incorrect-details-empty` | 1280 | new | /users/incorrect-details-reports — no open reports |
| `admin-incorrect-details-error` | 1280 | new | /users/incorrect-details-reports — GET answers 500: the red line with Retry and no table |
| `admin-incorrect-details-loading` | 1280 | new | /users/incorrect-details-reports — GET held: 'Loading the open reports.' |
| `admin-incorrect-details-populated` | 1280 | new | /users/incorrect-details-reports — three open reports, oldest first, with account and consent pills and a Resolve button on each |
| `admin-incorrect-details-resolve-busy` | 1280 | new | /users/incorrect-details-reports — Resolve report pressed, POST held: the button reads 'Resolving…' |
| `admin-incorrect-details-resolve-dialog` | 1280 | new | /users/incorrect-details-reports — Resolve pressed on the first row: the confirmation dialog |
| `admin-incorrect-details-resolve-failed` | 1280 | new | /users/incorrect-details-reports — POST answers 500: 'The report could not be resolved. It is still open. Try again.' |
| `admin-incorrect-details-resolve-gone` | 1280 | new | /users/incorrect-details-reports — POST answers 404 (another admin got there first): the 'No open incorrect-details report for this user…' note and t… |
| `admin-incorrect-details-restricted` | 1280 | new | /users/incorrect-details-reports — GET answers the child-safety-vetting 403: 'Needs child-safety vetting' card |
| `admin-incorrect-details-truncated` | 1280 | new | /users/incorrect-details-reports — the server says more exist than it returned: the 'Showing the first 200 open reports.' note |

### Users: invitations and invite

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-invitations-cancel-busy` | 1280 | new | /users/invitations — cancel confirmed, POST held: 'Cancelling…' |
| `admin-invitations-cancel-confirm` | 1280 | new | /users/invitations — Cancel pressed on the first row: 'Cancel this invitation?' with Cancel invitation and Keep it |
| `admin-invitations-cancel-error` | 1280 | new | /users/invitations — cancel confirmed, POST answers 500: the message inside the row, confirm stays open |
| `admin-invitations-empty` | 1280 | new | /users/invitations — no invitations: 'No invitations yet. Invite members to see them here.' |
| `admin-invitations-error` | 1280 | new | /users/invitations — GET answers 500: the red line with 'Try again' |
| `admin-invitations-forbidden-editor` | 1280 | new | /users/invitations — signed in as an editor, GET answers 403: the API's message (the page itself draws no 'no access' card) |
| `admin-invitations-list` | 1280+640 | new | /users/invitations — six invitations in every status (pending, pending with Resend locked, accepted, expired, cancelled, failed), a next page |
| `admin-invitations-loading` | 1280 | new | /users/invitations — GET held: 'Loading invitations…' |
| `admin-invitations-resend-busy` | 1280 | new | /users/invitations — Resend pressed on the first row, POST held: 'Sending…' |
| `admin-invite-file-error` | 1280 | new | /users/invite — a .txt file chosen: 'Use a .csv or .xlsx file.' |
| `admin-invite-many-empty` | 1280 | new | /users/invite — 'Many people' tab: text area, drop zone for .csv/.xlsx |
| `admin-invite-many-file-read` | 1280 | new | /users/invite — a .csv with 5 addresses chosen: the drop zone reads 'members.csv · 5 rows read' and the preview lists them |
| `admin-invite-many-preview` | 1280 | new | /users/invite — six lines typed (one repeated, two not addresses): '3 ready, 2 can't be used, 1 repeated, removed' and the preview table |
| `admin-invite-one-empty` | 1280 | new | /users/invite — 'One person' tab, nothing typed: Send invitation disabled |
| `admin-invite-one-ready` | 1280 | new | /users/invite — one address typed and the consent box ticked: 'Check before sending' preview, Send invitation enabled |
| `admin-invite-retry` | 1280 | new | /users/invite — from the mixed summary, Try again pressed: 'Trying again with the 1 address that couldn't be sent.' |
| `admin-invite-send-error` | 1280 | new | /users/invite — Send invitation pressed, POST answers 500: the red line with a 'Try again' link |
| `admin-invite-sending` | 1280 | new | /users/invite — one address, Send invitation pressed, POST held: 'Sending…' |
| `admin-invite-summary-mixed` | 1280 | new | /users/invite — five addresses sent: '2 invitations sent' with skipped (already has an account, already invited) and failed lines, Download and Try a… |
| `admin-invite-summary-sent` | 1280 | new | /users/invite — one invitation sent: '1 invitation sent' summary card |
| `admin-invite-too-many` | 1280 | new | /users/invite — 501 addresses typed: 'That's more than 500 addresses…', Send disabled |

### Users: list and detail

| State | Widths | Source | How reached |
| --- | --- | --- | --- |
| `admin-user-detail-load-error` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — GET summary answers 500: the server's message and a Retry link |
| `admin-user-detail-loading` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — GET summary held: 'Loading user…' |
| `admin-user-detail-minor-details-restricted` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — a minor's account read by an admin who is not child-safety vetted: Guardian row says 'Needs child-safet… |
| `admin-user-detail-no-username` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — account with no username: 'No username' and the Revoke username button disabled |
| `admin-user-detail-not-found` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — GET summary answers 404: the server's words, shown as the same inline error with Retry (the page has no… |
| `admin-user-detail-notices-clear-dialog` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — Clear pressed on a withheld account |
| `admin-user-detail-notices-cleared` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — Clear confirmed, POST clear answers: the 'Guardian notices cleared' banner above the cards and the card… |
| `admin-user-detail-notices-load-error` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — GET guardian-notices answers 500: the card's own error line and Retry |
| `admin-user-detail-notices-loading` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — GET guardian-notices held: 'Loading guardian notices…' inside the card |
| `admin-user-detail-notices-off` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — vetted admin, minor with a confirmed guardian: Guardian notices card, 'Sending normally', Withhold guar… |
| `admin-user-detail-notices-off-no-guardian` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — as above, no confirmed guardian: the 'No guardian to notify' pill and the hint line |
| `admin-user-detail-notices-on` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — notices withheld: alert block, Set by / Set on / Last reviewed, the reason, Record review and Clear |
| `admin-user-detail-notices-review-dialog` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — Record review pressed on a withheld account |
| `admin-user-detail-notices-review-due` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — withheld for more than 30 days: 'Review due' pill, the info note and the last review note |
| `admin-user-detail-notices-stale` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — POST withhold answers 409 already_withheld: the page re-reads and shows the 'Another admin changed…' li… |
| `admin-user-detail-notices-withhold-busy` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — reason typed, confirm pressed, POST withhold held: the button reads 'Withholding…' |
| `admin-user-detail-notices-withhold-dialog` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — Withhold guardian notices pressed: the dialog with its three consequence lines |
| `admin-user-detail-notices-withhold-empty` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — confirm pressed with no reason: 'A reason is required.' |
| `admin-user-detail-notices-withhold-error` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — POST withhold answers 500: the dialog stays open with the fixed line |
| `admin-user-detail-notices-withhold-restricted` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — POST withhold answers the child-safety-vetting 403: the restricted dialog replaces the form |
| `admin-user-detail-notices-withhold-text-invalid` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — POST withhold answers 400 guardian_notices_text_invalid: 'Enter between 10 and 1000 characters.' in the… |
| `admin-user-detail-populated` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — adult account, active, with a username: Account card and the three Support actions |
| `admin-user-detail-revoke-busy` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — reason typed, confirm pressed, POST held: 'Revoking…' |
| `admin-user-detail-revoke-dialog` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — Revoke username pressed: the dialog with the 30-day hold line and a required reason |
| `admin-user-detail-revoke-error` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — POST answers 500: the fixed line in the dialog |
| `admin-user-detail-revoke-reason-error` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — confirm pressed with no reason |
| `admin-user-detail-revoked` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — revoke confirmed: the 'Username revoked…' banner, 'No username' and the button disabled |
| `admin-user-detail-suspend-busy` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — category chosen, confirm pressed, PATCH held: 'Suspending…' |
| `admin-user-detail-suspend-category-error` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — confirm pressed with no category: 'Choose a reason category.' |
| `admin-user-detail-suspend-dialog` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — Suspend account pressed: the dialog with the five consequence lines and the nine reason-category radios |
| `admin-user-detail-suspend-error` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — PATCH answers 500: the fixed line in the dialog |
| `admin-user-detail-suspended` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — account already suspended: 'This account is suspended.' and no Suspend account button |
| `admin-user-detail-suspended-banner` | 1280 | new | /users/cccccccc-0000-4000-8000-000000000001 — suspension confirmed: 'Account suspended…' banner, status pill and the Account row now say suspended |
| `admin-users-block-dialog` | 1280 | new | /users — Block pressed on the first row: 'Suspend this account?' with the nine reason categories (none chosen) |
| `admin-users-block-dialog-busy` | 1280 | new | /users — a category chosen, 'Suspend account' pressed, PATCH held: 'Suspending…' |
| `admin-users-block-dialog-category-missing` | 1280 | new | /users — Block, then 'Suspend account' pressed with no category: 'Choose a reason category.' (no request is sent) |
| `admin-users-block-dialog-error` | 1280 | new | /users — a category chosen, PATCH answers 500: the dialog stays open with the fixed error line |
| `admin-users-block-dialog-refused` | 1280 | new | /users — a category chosen, PATCH answers 400: the API's own words in the dialog |
| `admin-users-block-done` | 1280 | new | /users — a category chosen, PATCH answers 200: the dialog closes and the row shows 'suspended' with an Unblock button |
| `admin-users-delete-busy` | 1280 | new | /users — Confirm delete pressed, PATCH held: 'Deleting…' |
| `admin-users-delete-confirm` | 1280 | new | /users — Delete pressed on the first row: the inline 'Delete this user? This cannot be undone.' with Confirm delete and Cancel |
| `admin-users-delete-error` | 1280 | new | /users — Confirm delete pressed, PATCH answers 500: the row error (the inline confirm closes) |
| `admin-users-empty` | 1280 | new | /users — list answers [] |
| `admin-users-error` | 1280 | new | /users — list answers 500: the server's words and Retry |
| `admin-users-forbidden` | 1280 | new | /users — signed in as an editor, the API answers 403 |
| `admin-users-load-more-busy` | 1280 | new | /users — first page with a cursor, 'Load more' pressed, page 2 held |
| `admin-users-loading` | 1280 | new | /users — list held: 'Loading users…' |
| `admin-users-populated` | 1280 | new | /users — list answers 6 users (active, suspended, deactivated, pending deletion) |
| `admin-users-tab-suspended` | 1280 | new | /users — the Suspended tab pressed |
| `admin-users-unblock-busy` | 1280 | new | /users — Suspended tab, Unblock pressed, PATCH held: the button reads 'Updating…' |
| `admin-users-unblock-error` | 1280 | new | /users — Suspended tab, Unblock pressed, PATCH answers 500: the row error |
