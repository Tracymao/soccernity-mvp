# CH-Q5: disabling and enabling clubs, end to end

Run 17 December 2026, branch `ch-q5-disable-clubs` from `origin/main` (`a0334865`), with `main` merged in as it moved (#1327 confirm-first sign-up, #1328 visibility rules, #1329 follow pacing, #1331 search and guardian contact). Local QA harness only (local Postgres and Redis, real API, real Google Chrome). Staging and production were not touched. Decision Log #939, B-476, register Section 480.

## Verdict: pass after three fixes

Disabling and enabling behave as CH-H57 describes through the admin API, the fan API, the admin screen and the fan screens. Three faults were found, each proved by a failing spec and then fixed. A fourth problem was in the harness: it could not run sign-up specs on `main` at all.

## Fixes

| # | Fault | Where | Fix |
|---|---|---|---|
| 1 | A join that passed its check before a disable committed still landed on the disabled club (200, `memberCount` 1). Proved by holding the disable uncommitted while the join ran (spec 85). Randomly timed joins did not hit it. | `clubs.service.ts`, `joinClub` | The count is added only to a still-enabled club, in the same transaction; otherwise 404 and the membership rolls back. |
| 2 | A member who represents a disabled club lost it on Settings, Club representation (with no other club: "You haven't joined any club pages yet"). The page listed only what `GET /clubs` returns (spec 87). | `ClubRepresentationPage.tsx` | The represented club is read by id when the list does not have it. |
| 3 | In the disable dialog at 390px, a long club name with no space ran past the dialog and was clipped (spec 86). | `apps/admin` `clubs.css`, `.cb-dialog__text` | `overflow-wrap: anywhere`. |
| Harness | Since `80f67974` (16 December) the API logs no address, link or data, so no spec that signs someone up could verify an email. Guardian links also carry the token after `#`. | `e2e/support` | `email-capture.js` preload writes `.run/emails.log`; `linkToken()` reads both kinds of link. No application change. |

## Per task

| Task | Spec | Result |
|---|---|---|
| 1 Admin API | 83 | 9 passed. Editor, admin, superadmin allowed; moderator and coordinator 403 with nothing changed; unknown id 404, no token 401; twice each way, and eight at once, give one Activity entry (`club.disabled`, `club.enabled`, `name "<club>"`); `status` all, active, disabled correct with `disabledAt`; a disabled club can be edited; same name, league and country is 409 (also other case and accents); another league is allowed. |
| 2 Fan API and data | 84 | 6 passed. Club with an adult and a 16-year-old. Disabled: absent from `GET /clubs` (with and without `q`), `GET /search` (clubs scope and unscoped), for members too; join 404, `preferredClubId` 400, sign-up with the club 404 and no account. Members keep profile, representation, `joined: true`, roster, feed, Bants room and posting, standings and `memberCount`. Enabled: back everywhere. `seed-clubs --yes` re-run: created 0, still disabled. |
| 3 Edge cases | 85, 86 | 6 passed in 85 (after fix 1). Unrelated profile save, switch away, switch back refused, leave then rejoin refused; same name in two leagues; four disable and enable rounds keep one row; joins fired during a disable are whole; a club disabled between the sign-up form and the emailed link leaves the new account without it; long and accented names in 86 (after fix 3). |
| 4 Admin screen | 86 | 6 passed. Exact title, body, buttons (Cancel first, then "Disable club"); Cancel and Escape change nothing and return focus; Tab stays inside; blocked request shows the load-error sentence with both buttons live; row updates in place with the tag and "Club disabled."; a blocked Enable shows the sentence in the status line; Enable acts at once; Status filter and empty wording; no buttons for moderator or coordinator. |
| 5 Fan screens | 87 | 4 passed (after fix 2), at 1280 and 390px, before, disabled (non-member and member) and enabled: sign-up club step, profile picker, `/clubs`, search, Leaderboard filter, profile, club page. No sideways scroll and no clipped or off-screen club name. |

The Leaderboard club filter is `apps/web/src/pages/leaderboard/ClubSearch.tsx`, fed by `GET /clubs?q=`. A member's own represented club stays in it under "Your club".

## What ran

| Run | Specs | Result |
|---|---|---|
| On `a0334865` plus the fixes | 01, 04, 06, 07, 09, 12, 31, 37 (b053) | 101 of 101 passed |
| On the newest `main`, merged | 83 to 87 | 31 of 31 passed |
| Unit specs | `clubs.service.spec.ts` (after the last merge) 40 passed; `clubs.controller.http.spec.ts`, `registration.service.spec.ts`, `ClubRepresentationPage.test.tsx` (9) passed before the merges | |

`tsc` was clean for the API, web and e2e; `eslint` on the changed application files. e2e has no eslint config.

## Older specs brought up to date

These failed for reasons that predate this task and have nothing to do with clubs: a dead guardian link shows a "can't be used" page, not a form (04, 09); the account menu is no longer an ARIA menu (06, 12); a declined request is not reopened anonymously (06); Create Profile can be submitted before its names prefill (01). Since #1327 the shared helper also confirms the sign-up link; before that, no spec could make an account on the new `main`.

## Still failing, not changed

- **32, and a real fault to decide on:** a signed-in minor with a pending request presses "Resend approval request" and reads "We've emailed a fresh approval request", but nothing is sent while the current link is live (`GuardianConsentPage.tsx`, `resendConsent`). This is safeguarding screen behaviour, so it was not changed here.
- **37 (b058, admin Remove account):** the spec looks for a "Remove account: <name>" button that the screen no longer has.
- #1327 says other Playwright specs still expect the old sign-up answer. 23 and 44 also still look for "Log out" as a menu item. Neither was run.

## Screenshots

100 PNGs outside the repository in `D:\claude-tmp\soccernity-ch-q5\` (`admin-*`, `web-<phase>-<who>-<width>-<screen>`). Looked at: the admin list, dialog, failed dialog, disabled row, failed enable, empty filter, moderator and coordinator views; a phone sheet of the disabled club as a non-member; a desktop sheet as a member. The rest were checked by assertion only.

## Differences from CH-F25

Wording, order of buttons, tag, row actions, Status options and both view-only screens match. Frames compared: `8262:259391`, `8263:259542`, `8263:260941`, `8263:259877`, `8263:260210`, `8263:260541`, `8263:261092`, `8263:261244`, `8263:261396`, `8263:261711`.

- `8263:261244`: the frame draws a red-bordered error callout with no bar; the app shows the pale green callout with a navy bar and no red.
- `8263:261092`, `8263:261244`: the dialog sits near the top in the frames and in the middle in the app; the frame's backdrop is darker.
- All frames: tinted page background (app white); upper-case table headings (app sentence case); smaller, muted intro line; row buttons with a light border (app navy outline). The app also shows a focus ring on Cancel.

## Found, not changed

- A disabled club's page, reached by link, still shows Join to a non-member; pressing it says "Couldn't join that club (404)." The page cannot tell, because `GET /clubs/:id` does not send `disabledAt`.
- A member of a disabled club who does not represent it is not offered it on Settings or in "Create a room". The API still lets them create a new club room for it (`banter.service.ts`, `resolveScopeTarget`). Whether that should be refused is a founder decision.
- Sign-up (since #1327): if the club is disabled before the emailed link is opened, up to 24 hours later, the account is made without it and the person is not told.
- Admin Console: resizing across 1023px rebuilds the screen, closing an open dialog and resetting the filters. Not specific to clubs.
- Settings, Club representation says "You've joined more than one club page" even with one. Not specific to disabled clubs.

## What was not run

- The Claude in Chrome extension: signing in there means typing a password, which the brief forbids. The specs drive installed Google Chrome through the harness instead.
- Full API, web and admin suites, `npm run build`, `services/api/test`: left to CI. No unit spec, `tsc` or lint for `apps/admin` (one CSS line).
- The older specs in the first table were not rerun after the merges. 10-screenshots and the other unrelated e2e specs were not run.
- One combined run was cut off by a machine restart and was rerun in two batches.
