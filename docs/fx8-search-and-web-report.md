# FX8: people search, follower links, report from a public profile, sign-in note spacing

Branch `fix/fx8-search-and-web`, from `main` at `851721046b65ad1b7a8740eedc580015b2b4b16d`. PR: https://github.com/Tracymao/soccernity-mvp/pull/1412

## 1. People search (founder decision 2026-12-24, option B)

**What was wrong (confirmed in code).** `SearchService` added the adults-only filter only for signed-out callers and
`adultsOnly=true`. A signed-in adult got confirmed under-18s in people results, up to the daily count
(`under18IdsToHide`, `MinorsSeenGate`).

**What changed.**

- `services/api/src/modules/search/search.service.ts`: `searchUsers` adds the adults-only condition to the database query
  for every caller except an under-18. The new `isUnder18` reads the viewer's `isMinor` fresh from the database; a viewer
  who cannot be read is treated as an adult. The daily count step (`limitUsersPage`), the internal `isMinor` column on the
  page read and the gate dependency are gone. `search.module.ts` no longer imports `UsersModule`.
- Post results, signed-out results, under-18 viewers' results, the block filter and the team "Invite a player" search are
  unchanged. The daily count is unchanged everywhere else.
- Comments and READMEs that described the old rule: `search/README.md`, `users/README.md`, `search-query.dto.ts`,
  `users.service.ts`, `minors-seen-gate.service.ts`, `minors-seen-filter.util.ts`, `guardian-contact-gate.service.ts`,
  `test-support/minors-seen-fakes.ts`.

**Worth knowing.** "Never" includes an adult who follows an under-18 with their approval: people search does not show
them that child either. The child is still in the adult's own Following list, which now links to the profile.

**Web pages that read people results (checked, no change).**

| Page | What an adult now sees when only an under-18 matches |
|---|---|
| `/search` (`SearchTrendingPage.tsx`) | "No people found." under People, or "No results" when nothing else matches |
| New message (`NewConversationPage.tsx`) | "No one matches “…”." (an adult could not start that chat before either) |
| Team invite (`TeamRoster.tsx`) | nothing new: it already asked for adults only |

The admin search uses a separate endpoint. There is no mobile app code.

**Tests.** `search.service.spec.ts` (adult viewer has no under-18 in people results, scoped or combined; an under-18's
post stays in post results; unreadable viewer; under-18 viewer unchanged; signed out unchanged),
`visible-author.spec.ts` (adult and child caller), `test/search-limits-and-guardian-contact.e2e-spec.ts` (runs in CI; the
followed-child and shared-count cases now use a club member list). Playwright: `92-l` (an adult does not find a confirmed
under-18 and still finds their post; an under-18 does find them) and `91-k` k8 (people search shows an adult none of
them, including the one already counted).

## 2. Followers and Following lists

**What was wrong.** `ProfilePage.tsx` drew each name as plain text.

**What changed.** Each name is a link to `/users/:id`. The viewer's own row would be plain text, as on People search;
blocked and deactivated accounts are already left out by the API. Style `.profile-follow-list__link` in
`ProfilePage.css` (44px tall, underline on hover, focus ring).

**Tests.** `ProfilePage.test.tsx` (both lists, own row). `92-k` "your own Followers and Following lists".

## 3. Report a person from their public profile

**What was there.** The "…" menu on a public profile had Copy Profile Link, Mute and Block, and no report. Each post on
the profile has a "Report" control that offers "Report user", so a way existed only for a person with posts. A profile
with no posts offered none, so the menu item was added.

**What changed.** `OtherProfilePage.tsx`: "Report user" in the public menu, between Mute and Block, opening the same
dialog as the private card (`openReport`, `closeReport`, `reportDialog`). Closing the dialog (Escape, Cancel, or Close
after sending) now returns focus to the "…" button, on the private card too. `OtherProfilePage.css`: menu items are at
least 44px tall at phone width.

As before, a person you have blocked has no "…" menu on their profile.

**Tests.** `OtherProfilePage.test.tsx` (report sent, Escape, Cancel, focus), `OtherProfilePage.private.test.tsx` (menu
order, focus return). `92-k`: the old test that expected no report item in the menu was out of date and is replaced;
the menu list includes "Report user".

## 4. Sign-in page deletion note

**What was wrong.** `.sn-login__notice` had no margin and sits above the form, outside the form's spacing, so it touched
the "Email" label.

**What changed.** `LoginPage.css`: 20px below (`--auth-field-gap`), the same space the form's own error line has before
the "Log in" button. The "Sign in again to reactivate your account." note uses the same style, so it gets the space too.

**Tests.** `LoginPage.test.tsx` "LoginPage notices". No Playwright spec measures this spacing.

## Dispatches

Filter for the run: `92-l-people-search-suggested 92-k-user-profile 15-second-run 26-b114-admin-search 27-b114-search
36-b066-community-messages 90-c-roster 91-a-account 91-j-follow-pacing 91-k-guardian-contact 92-m-avatars
92-o-messages`

| Run | Totals | Minutes | Note |
|---|---|---|---|
| [51689236295](https://github.com/Tracymao/soccernity-mvp/actions/runs/51689236295) | none | 0 | Cancelled while pending: a later dispatch for another branch took the workflow's one pending slot. |
| [51689405021](https://github.com/Tracymao/soccernity-mvp/actions/runs/51689405021) | 233 tests: 232 passed, 1 skipped, 0 failed, 0 flaky | 21 (tests 18.4) | At `3158e92`, the last commit that changes code or specs. |

Per file in run 51689405021: `15` 27 passed and 1 skipped; `26` 6; `27` 6; `36-b066` 6; `90-c` 28; `91-a` 32; `91-j` 13;
`91-k` 16; `92-k` 26; `92-l` 18; `92-m` 13; `92-o` 41. All passed apart from the one skip.

The skipped test is in `15-second-run-new-work` ("/withdraw: exactly 5 attempts are answered, the 6th is 429"). The
spec skips it unless `QA_THROTTLE_EXACT` is set, because it needs a fresh API process; the workflow has no input for it.
It is about guardian withdrawal, which this PR does not touch.

The filter also takes in `27-b114-search-everywhere-audit-log` (it searches for people in the admin console) and
`91-j` (it opens `/search`).

## Local checks

- Jest (`--runInBand`): `src/modules/search` and `visible-author.spec.ts`.
- Vitest, one file at a time: `ProfilePage`, `OtherProfilePage`, `OtherProfilePage.private`, `LoginPage`, and the style
  tests that read the changed stylesheets (`authForm`, `premiumCleanup`, `pagesSweepAccount`, `profileMenuPosition`,
  `settingsFollowupsPremium`).
- `tsc --noEmit` in `services/api`, `apps/web` and `e2e`; eslint on the changed API and web source files. The files in
  `services/api/test` are outside the lint setup (it does not know the Jest names there).

## Not run, and why

- Full Jest and Vitest suites, root `npm test`, builds and Playwright in the session container: the shared rules keep
  these out of it.
- The API end-to-end tests in the container: they run in CI on the PR.

## For the UI/UX session (Figma)

- **Public profile "…" menu:** new item "Report user" between "Mute {name}" and "Block {name}". It opens the existing
  "Report this user" dialog. On a phone each menu item is at least 44px tall.
- **Followers and Following lists on your own profile:** each name is now a link (same text colour, underline on hover,
  navy focus ring). Rows are 44px tall.
- **Sign-in page:** 20px between the deletion note (or the reactivate note) and the "Email" label.
- **Search and New message, adult viewer:** under-18s no longer appear in people results. The existing empty states show
  instead. No new wording.
