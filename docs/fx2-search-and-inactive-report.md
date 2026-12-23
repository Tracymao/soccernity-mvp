# FX2: search uses the signed-in session; sign-in details are not kept in browser history

Branch `fix/fx2-search-and-inactive`, from `origin/main` at `5bccd6837945eb979a270ad3e41f7b52b4a464e9`.
The final code commit is `0c15add`. Its dispatch is run 4 below: 84 passed, 0 failed.

## 1. People search uses the signed-in session

**What was wrong (confirmed in code).** `apps/web/src/api/search.ts` did not send the sign-in with `GET /search`, so
web searches got the signed-out results, not the signed-in person's own.

**What changed.**

- `apps/web/src/api/search.ts`, `get()`: sends `Authorization: Bearer <access token>` when the session holds a token.
  Signed out, the call is the same plain `fetch` as before.
- `apps/web/src/api/search.ts`, `searchToken()` (new): `GET /search` does not answer 401, so a search alone does not
  trigger the session refresh. When the held token has expired, one read of the caller's own account
  (`GET /users/:id`) is made first, which renews it.
- Comments in `SearchTrendingPage.tsx` and `messages/NewConversationPage.tsx`.

**API check.** `SearchService.searchPosts` (`services/api/src/modules/search/search.service.ts`) already applies the
same block filter as people search for a signed-in caller. No API code change and no search rule changed.

**Tests added.** `apps/web/src/api/search.test.ts` (new, 10 tests). `search.service.spec.ts`: one test that the posts
scope and the unscoped search both apply the block filter to posts.

**Passing dispatch:** run 3 (`92-l`, 17 passed, including lines 107 and 130).

## 2. The inactive-account page

**What was wrong (confirmed in code).** `LoginPage.tsx` handed the sign-in details to `/account/inactive` in router
state, which outlasts a reload. Its own comment said they are kept in memory only.

**What changed.**

- `apps/web/src/pages/inactiveSignIn.ts` (new): holds the password in a module variable, which a reload loses.
- `LoginPage.tsx`, `handleSubmit`: holds the password there and puts only the email in router state.
- `LoginPage.tsx` and `LoginPage.css`: shows "Sign in again to reactivate your account." when the inactive page sent
  the person back.
- `InactiveAccountPage.tsx`: takes the password into component state on arrival and empties the module variable.
  Without it (reload, direct visit) the page goes to `/login`. A failed activation can still be tried again.

**Tests added.** `InactiveAccountPage.test.tsx` and `LoginPage.test.tsx`. `InactiveAccountPage.twoFactor.test.tsx`
updated for the new hand-over.

**Passing dispatch:** run 3 (`91-a`, 27 passed, including a17 at line 430).

## 3. Search page load error (found by the first dispatch)

**What was wrong (confirmed in code).** The search page's load error had no "Try again" button, so `92-l` line 138
failed. It was not on the FX2 list; it is in a web search page and the shared wording rule covers it.

**What changed.** `SearchTrendingPage.tsx`, `runSearch` and `retrySearch`, the same pattern as the New message page,
with a `.search-page__retry` style (44px high, existing tokens). Test added in `SearchTrendingPage.test.tsx`.

**Passing dispatch:** run 3.

## 4. Edit Profile keyboard focus (found by the first dispatch, approved by the founder)

**What was wrong (confirmed in code).** `EditProfileModal.tsx` did not move focus into the window or handle Escape, so
`91-a` a24 failed. The file was outside the FX2 list; the founder approved fixing it here.

**What changed.** `EditProfileModal.tsx` uses the existing `useFocusTrap`: focus goes to Close on opening, Escape
closes without saving, focus returns to the Edit Profile button. Escape is ignored while something is being sent, and
in the cover crop step it closes that step only. Five tests added in `EditProfileModal.test.tsx`.

**Not changed.** The window has no `role="dialog"`: `14-fc6` line 215 looks up the only dialog on the page while the
crop step is open. Tab is not confined to the crop step inside the window. Both are possible follow-ups.

**Passing dispatch:** run 3 (`91-a`, and `14-fc6` 12 passed).

## 5. Team roster invite search lists adults only (founder decision)

**What was wrong (confirmed in code).** The "Invite a player" form uses people search, so after item 1 it followed the
signed-in rules, which are wider than the form's own rule that only adults can be invited.

**What changed.**

- `services/api/src/modules/search`: `GET /search` takes `adultsOnly=true` (`SearchQueryDto`,
  `SearchService.readUsersPage`), which narrows the people results to adults for a signed-in caller. Blocks still
  apply. README updated.
- `apps/web/src/api/search.ts`, `searchUsers`: an `adultsOnly` option. `TeamRoster.tsx`, `InviteForm` uses it.
- Release the API and web together: an API without this change refuses the new parameter.

**Tests added.** `search.service.spec.ts`, `search.controller.http.spec.ts`, `api/search.test.ts`, and an assertion in
`Roster.test.tsx`.

**Passing dispatch:** run 4 (`90-c-roster`, 28 passed).

The New message page also uses people search and follows the signed-in rules; it was not changed.

## Dispatches

| Run | Filter | Commit | Totals | Minutes |
| --- | --- | --- | --- | --- |
| 1: [51339384280](https://github.com/Tracymao/soccernity-mvp/actions/runs/51339384280) | `92-l-people-search-suggested 91-a-account-deactivate-delete-inactive 26-b114-admin-search 36-b066-community-messages 90-c-roster 92-m-avatars-everywhere 92-o-messages-and-rails` | `73a4daa` | 136 passed, 2 failed (items 3 and 4) | 15 |
| 2: [51342833810](https://github.com/Tracymao/soccernity-mvp/actions/runs/51342833810) | `92-l-people-search-suggested 91-a-account-deactivate-delete-inactive 26-b114-admin-search 36-b066-community-messages 87-ch-q5-disable-clubs-fan-ui` | `49237ed` | 59 passed, 1 failed (item 4) | 7 |
| 3: [51344260105](https://github.com/Tracymao/soccernity-mvp/actions/runs/51344260105) | `92-l-people-search-suggested 91-a-account-deactivate-delete-inactive 26-b114-admin-search 36-b066-community-messages 14-fc6-withdrawal-crop-notification` | `7e65de5` | 68 passed, 0 failed | 6 |
| 4: [51359512926](https://github.com/Tracymao/soccernity-mvp/actions/runs/51359512926) | `92-l-people-search-suggested 91-a-account-deactivate-delete-inactive 26-b114-admin-search 36-b066-community-messages 90-c-roster` | `0c15add` | 84 passed, 0 failed | 9 |

`90-c`, `92-m`, `92-o` and `87-ch-q5` are extra to the named files because they use the web search. `90-c` ran again
on the final commit; the other three passed on the commit they ran on and were not run again. `14-fc6` last ran in run 3.

## Checks run in the container

- Vitest, one file at a time: the new and changed test files, plus `LoginPage.twoFactor`, `accountLifecycle`,
  `NewConversationPage`, `grassroots/Roster`, `PreferredClubField`, `ProfilePage`, `ProfilePage.images`,
  `w9CompareStyles` and the `pagesSweep` files (`pagesSweepStates` skips itself).
- Jest, `--runInBand`: `search.service.spec.ts` (62 passed) and `search.controller.http.spec.ts` (14 passed).
- `npx tsc --noEmit` in `apps/web` and `services/api`; eslint on the changed TypeScript files.

## Not run

- The full Jest and Vitest suites, the root `npm test`, builds and the whole Playwright suite: the shared rules keep
  them out of the container, and the named specs were dispatched instead.

## For the UI/UX session (Figma)

- **Login page (desktop and mobile), new state:** the notice "Sign in again to reactivate your account." between the
  subtitle and the Email field, in the same box style as the form error. It shows after a reload or a direct visit to
  the inactive-account page.
- **Search page (desktop and mobile), error state:** a new centred "Try again" button under the error line, pill
  shape, 44px high.
- **Edit Profile window:** opens with the keyboard focus ring on the close button (when opened by keyboard), and
  closes on Escape. No layout or wording change.
- **Inactive Account page:** no visual change. A reload now leaves it for the Login page.
- **Search, New message:** no layout or wording change. Results follow the signed-in rules.
- **Team roster invite:** no layout or wording change. Results list adults only.
