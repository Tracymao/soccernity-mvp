# FX2: search uses the signed-in session; sign-in details are not kept in browser history

Branch `fix/fx2-search-and-inactive`, from `origin/main` at `5bccd6837945eb979a270ad3e41f7b52b4a464e9`.

## 1. People search uses the signed-in session

**What was wrong (confirmed in code).** `apps/web/src/api/search.ts` called `GET /search` with a plain `fetch` and no
`Authorization` header, so the API treated every web search as signed out. The person's blocks were not applied, and a
signed-in adult could not find a confirmed minor the rules allow them to see.

**What changed.**

- `apps/web/src/api/search.ts`, `get()`: sends `Authorization: Bearer <access token>` when the session holds a token.
  Signed out, the call is the same plain `fetch` as before.
- `apps/web/src/api/search.ts`, `searchToken()` (new): `GET /search` is open to everyone and does not answer 401, so
  the app's session refresh is never triggered by a search. When the held token has expired (it lasts 15 minutes), one
  read of the caller's own account (`GET /users/:id`) is made first. Its 401 renews the token, and the search carries
  the new one.
- Comments in `SearchTrendingPage.tsx` and `messages/NewConversationPage.tsx` that said no header is sent.

**API check.** `SearchService.searchPosts` (`services/api/src/modules/search/search.service.ts`) already applies the
same both-directions block filter as people search for a signed-in caller. No API code change. No search rule changed:
signed-out search returns adults only, Suggested is untouched, and the daily count of under-18s still applies to people
search.

**Tests added.**

- `apps/web/src/api/search.test.ts` (new, 10 tests): signed in and signed out for all four calls; an expired token is
  renewed first; a session that cannot be renewed searches as signed out.
- `services/api/src/modules/search/search.service.spec.ts`: one test that the posts scope and the unscoped search both
  apply the block filter to posts.

**Dispatch:** [run 51339384280](https://github.com/Tracymao/soccernity-mvp/actions/runs/51339384280), result not yet recorded.

## 2. The inactive-account page

**What was wrong (confirmed in code).** `LoginPage.tsx` passed the email and password to `/account/inactive` in router
state. Router state is kept in the browser's history and survives a reload.

**What changed.**

- `apps/web/src/pages/inactiveSignIn.ts` (new): holds the password in a module variable, which a reload loses.
- `LoginPage.tsx`, `handleSubmit`: holds the password there and puts only the email in router state.
- `LoginPage.tsx` and `LoginPage.css`: shows "Sign in again to reactivate your account." when the inactive page sent
  the person back.
- `InactiveAccountPage.tsx`: takes the password into component state on arrival and empties the module variable. It
  goes when the page is left. Without it (reload, direct visit, return through history) the page goes to `/login`.
  A failed activation can still be tried again without signing in again.

**Tests added.** `InactiveAccountPage.test.tsx` (direct visit, reload, password in history state not used, emptied on
arrival, retry after a failure; the page is rendered in StrictMode), `LoginPage.test.tsx` (email only in router state,
the new line shown and not shown). `InactiveAccountPage.twoFactor.test.tsx` updated for the new hand-over.

**Dispatch:** [run 51339384280](https://github.com/Tracymao/soccernity-mvp/actions/runs/51339384280), result not yet recorded.

## Effects for the founder to know about

Web search is now signed in, so the API's existing signed-in rules apply to it. Two other pages use the same people
search and were not changed:

- **Team roster, "Invite a player".** An adult organiser can now see a confirmed under-18 in these results (before,
  only adults appeared). Pressing Invite is refused by the server with the same answer as for an unknown name, so
  nobody is added. These results also count towards the daily under-18 count. The panel text still says "You can invite
  adults by username."
- **New message.** A confirmed under-18 can now appear for an adult. Starting the conversation is refused ("User not
  found"). An under-18 can now find another under-18 here.
- **Post results.** A signed-in person now sees what the API already allows them: for example posts by confirmed
  under-18s, and by private accounts they follow.

Whether the roster invite list should leave under-18s out is a product decision. It has not been made here.

## Dispatches

| Run | Filter | Commit | Totals | Minutes |
| --- | --- | --- | --- | --- |
| [51339384280](https://github.com/Tracymao/soccernity-mvp/actions/runs/51339384280) | `92-l-people-search-suggested 91-a-account-deactivate-delete-inactive 26-b114-admin-search 36-b066-community-messages 90-c-roster 92-m-avatars-everywhere 92-o-messages-and-rails` | `73a4daa` | in progress | |

`90-c-roster`, `92-m-avatars-everywhere` and `92-o-messages-and-rails` are extra to the named files: they also use the web search.

## Checks run in the container

- Vitest, one file at a time: the new and changed test files, plus `LoginPage.twoFactor`, `accountLifecycle`,
  `SearchTrendingPage`, `NewConversationPage`, `grassroots/Roster` and the three `pagesSweep` files
  (`pagesSweepStates` skips itself).
- Jest, `--runInBand`: `search.service.spec.ts` (60 passed).
- `npx tsc --noEmit` in `apps/web` and `services/api`; eslint on the changed TypeScript files.

## Not run

- The full Jest and Vitest suites, the root `npm test`, builds and the whole Playwright suite: the shared rules keep
  them out of the container, and the named specs were dispatched instead.

## For the UI/UX session (Figma)

- **Login page (desktop and mobile), new state:** a notice "Sign in again to reactivate your account." between the
  subtitle and the Email field. It uses the same box as the form error (green tint, existing tokens). It shows after a
  reload or a direct visit to the inactive-account page.
- **Inactive Account page:** no visual change. A reload now leaves it for the Login page.
- **Search, New message, Team roster invite:** no layout or wording change. Which people and posts appear changes, as
  described above.
