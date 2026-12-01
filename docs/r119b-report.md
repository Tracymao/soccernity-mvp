# R119b report: web predict, enter and vote screens (B-100 / B-052)

Branch `dev/r119b-competition-web-play`, from `origin/main` at `17b9f6a` (R119a merged, #1025), 2026-12-01. `apps/web`, one Playwright spec, this report, its screenshots and the R119 register row. `services/api`, `apps/admin`, the Decision Log docx and legal drafts are untouched.

**The full test suites, the API tests, the e2e suite and a full build were NOT run.** Only the commands in section 8 were run.

## 1. What was read

`docs/r116-report.md`, `docs/r119a-report.md`; the competition-player controller, DTOs, service, voting service, rules, eligibility, errors and visibility filters; `feed.service.ts` (own-post and signed-link parts); `ContestVotingPage.tsx` and its CSS, `VoteToggle`, `VideoPlayer`, `MediaElement`, `PostMedia`; `CommunityPage.tsx`, `PostComposer.tsx`, `useMediaUploads.ts` (unmount behaviour), `writeRefusal.tsx`, `returnTo.ts`; the R119a competition pages, CSS, strings and test data; the router; the e2e README, config and helpers.

## 2. What was built

- `api/competitions.ts`: create entry, set prediction, list entries, cast and retract a vote; errors carry `code`, `notEligibleBecause` and `votedEntryId`.
- `CompetitionPredictPage` (`/competitions/:id/predict`, `/competitions/:id/entries/:entryId`), `CompetitionEnterPage` (`/enter`), `CompetitionVotePage` (`/vote`), `CompetitionPlay.css`, and small shared pieces (`CompetitionScreen`, `ScoreStepper`, `usePredictionAutosave`, `useCompetition`, `competitionRefusal`).
- Routes sit beside the Contest routes: inside the app shell, no footer, each page asks for a login.
- Detail page: Enter, Make your picks and Vote are live. View results stays disabled (R119c).
- Outside the competition folder: `VoteToggle` takes an optional count (the Contest still passes one); `CommunityPage` reads `?forCompetition=`.

There were no shared debounce, optimistic or retry helpers to reuse, only inline `setTimeout` patterns, so these are small and local. No state library was added.

**The Create Post route stayed within a parameter and a banner.** `PostComposer` is unchanged. With `?forCompetition=<id>` the Community page shows a banner with a way back, passes no contest to the composer (so there is no Contest tab to enter by mistake), and after posting goes to `/competitions/<id>/enter?post=<new id>`, where that post is preselected if it can be entered.

## 3. Where the API differs from what the screens need, or from docs/r116-report.md

No response contradicted `docs/r116-report.md`. These limits matter:

1. **No "my posts" endpoint.** The picker pages `GET /posts/feed` (own posts and followed accounts) and keeps the caller's own: up to 3 pages per load until one is found, then "Show older posts". A player who follows many accounts may have to press it several times, and "You have no posts to enter yet." can show above that button. **Recommended: an own-posts list in services/api.**
2. **"Checking" is stricter than the API.** The API accepts a post whose media is still being checked (r116, ASSUMED 6); the brief asks for it disabled, so the web disables it. The feed has no status field: a file carrying `viewUrl` is looked up with `GET /media/uploads/:id`. If the lookup fails it shows as Checking. If storage cannot sign a link, the post looks eligible and the server decides.
3. **The entry list gives only `mediaUrls`.** No `viewUrl`, so a player's own entry with a file still being checked cannot be shown to them (the tile says "This file can’t be shown yet."). No media kinds either: video is told from the file extension, as on the Contest.
4. **No `mediaSensitive` on competition entries.** The vote screen does not blur anything, as the Contest voting page does not. B-061 exempts Contest entries; nothing says competition entries are exempt. **Founder to decide**, since the author's "sensitive media" setting is otherwise honoured.
5. The post list does not say which posts are already in another competition; the refusal is shown at confirm ("That post is already in a competition.").
6. Moving a vote is two calls (remove, then vote). If the second fails the player has no vote and is told so.
7. Each changed pick is one write against the global limit of 30 writes a minute. A quick run through 10 matches fits; much re-editing can get a 429, shown as "Too many changes at once." with Retry.
8. The browser locks a row from its own clock, as well as from the server's `locked`. A fast clock locks early; a slow clock lets the pick be sent and the server refuses it, after which the row locks.
9. The e2e spec drove predict, lock, vote, move and retract against the real API. The other refusals were checked against mocks only.

## 4. Design choices (for the Figma sync)

Same shell, column, type scale, tokens, focus ring and motion rules as R119a. Motion is opacity and transform only, and stops under reduced motion.

**All three**: "‹ Back to the competition", eyebrow, title. Loading: skeleton cards. Error: one line and Retry. Closed, not eligible and empty: one line and a "Back to the competition" button.

**Predict**
- Header: eyebrow "Your picks", competition name, "n of m picks made" (18px semibold; voided matches left out), the scoring sentence.
- Bar: entry switcher (‹ "Entry 1 of 3" ›, 44px arrows) when there are several entries; "Add another entry" while the limit allows; "You’ve used all your entries." at the limit.
- No entry yet: "Start your picks" creates the first one. Nothing is created just by visiting. A Prediction competition's `/enter` redirects here.
- Match row: card with kickoff and league; one line per team (name left, stepper right); a rule; one state line.
- Stepper: 44px − and +, 56px number box. Empty shows "–"; the first press of either button gives 0. Keyboard: Up, Down, Page Up, Page Down (10), Home, End, or typing; the buttons are outside the tab order.
- States: "Add both scores to save." / "Saving…" / "✓ Saved" (green tick) / red-bar "Not saved." with Retry / "No pick".
- Save: 700ms after the last change; one request at a time for each pick; a change still waiting is sent when the page is left. Announced as "Saved: Northside 2, Southside 1".
- Locked: no steppers, the saved score in the stepper's column, no card shadow, padlock "Locked at kickoff". A match locked before its kickoff time (postponed, or already live at the provider) says "Locked".
- Void: "Void" chip and "This match doesn’t count for anyone."

**Enter**
- Picker: radio tiles with a 72px thumbnail (56px on mobile; video is a still frame, not a player) and three lines of text. Selected: green border. Disabled: faded, with a "Checking", "Not approved" or "Contest entry" chip. Contest entries are disabled because the API refuses them.
- "Continue" (disabled until a choice) and "Write a new post"; "Show older posts" above them.
- Confirm: "Enter this post", the chosen tile, "You have n entries left, including this one." or "This is your last entry for this competition.", then "Enter this post" and "Choose a different post".
- Entered: green-tint panel, 48px tick, "You’re in", "View your entry", "Enter another post" while allowed, back link. The same panel shows when the limit is already reached.

**Vote**
- The Contest tile (media above a green-tint card, the shared player) in one column, with no side board.
- Chosen tile: 2px green border and a "✓ Your vote" chip. Button reads Vote / Voted, no count.
- Header: "You have 1 vote. You can change it until voting closes. Voting ends …".
- Voting for a second entry: "You’ve already voted for another entry." with "Move my vote here" and "Keep my vote", under that tile.
- All vote buttons are disabled while a request runs. "View post" on each tile leads to the post page, which has the report action.
- Order is the server's (oldest first). "Show more" when there is another page.

## 5. Strings added

All DRAFT COPY, in `competitionCopy.ts` (`COMPETITION_PLAY_COPY`, `ENTER_ERROR_COPY` and the text functions).

| Where | Strings |
|---|---|
| Shared | Back to the competition · Loading… · Couldn’t load this page. Please try again. · Too many changes at once. Wait a moment, then try again. · That didn’t work. Please try again. · This competition hasn’t opened yet. |
| Predict | Your picks · You get 3 points for the exact score, 1 for the right result and 0 for a match you don’t pick. · Picks are closed for this competition. · You haven’t entered yet. · Start your picks · Add another entry · Adding… · You’ve used all your entries. · Your entries · Previous entry · Next entry · That entry isn’t available. · Saved · Saving… · Not saved. · Retry · Locked at kickoff · Locked · Void · This match doesn’t count for anyone. · Add both scores to save. · No pick · {n} of {m} pick / picks made · Entry {n} of {m} · Saved: {home} {n}, {away} {n} · Increase {team} goals · Decrease {team} goals · {team} goals |
| Enter | Enter Commentary · Choose one of your posts · Write a new post · You have no posts to enter yet. · Show older posts · Loading your posts… · Couldn’t load your posts. Please try again. · Couldn’t load more posts. Please try again. · Checking · Not approved · Contest entry · Continue · Enter this post · Entering… · Choose a different post · This is your last entry for this competition. · You have {n} entries left, including this one. · You’re in · Your post is entered. It stays out of the Community feed until the results are out. · View your entry · Enter another post · Video attached to this post · Picture attached to this post |
| Enter refusals | That post is already in a competition. · That post can’t be entered. · That post is no longer available. · You can only enter your own post. · You’ve used all your entries. · Entries are closed. · This competition hasn’t opened yet. |
| Community banner | Writing a post for a competition. Post it, then choose it to enter. · Back without posting |
| Vote | Entries · You have 1 vote. You can change it until voting closes. · Your vote · No entries to vote on · Voting hasn’t opened yet. · Voting isn’t open. · You’ve already voted for another entry. · Move my vote here · Keep my vote · Your old vote was removed, but this one wasn’t saved. Vote again. · That entry can no longer be voted on. · Couldn’t update your vote. Please try again. · This file can’t be shown yet. · View post · Show more · Couldn’t load more. Please try again. |

Two wording points for whoever edits the copy:
- The not-eligible sentences are R119a's, as asked. On the vote screen they say "to enter" ("Verify your email address to enter."), which reads oddly for voting.
- "It stays out of the Community feed until the results are out." describes who sees a post, and a cancelled competition also releases it. It needs the same review as other visibility wording.

## 6. Decisions taken, open to veto

- A player whose profile is incomplete can vote (the API's vote route does not require it), but cannot predict or enter.
- Not eligible for picks means the predict screen shows only the reason, not the player's old picks; the detail page still lists them.
- A Prediction competition with every match locked has no live button on the detail page unless another entry can be added; picks are readable on the detail page.
- Under-18s get the same screens as anyone eligible. Counsel's answer on predictions for under-18s (#661 item 4) is still open.

## 7. Screenshots

`docs/r119b-screens/`, 38 states, each as `-desktop.png` (1280px) and `-mobile.png` (390px), against a mocked API with invented data, reduced motion, browser time zone New York. No page errors and no horizontal overflow. Hover, entrance motion and the "Show more" button on the vote list are not pictured.

- `predict-`: loading, error, start, open, saving, failed, locked-void, several-entries, limit-reached, keyboard-focus, not-eligible, closed, entry-unavailable
- `enter-`: loading, error, posts-loading, posts-error, empty, picker, selected, confirm, refused, youre-in, limit-reached, closed, not-eligible; and `compose-banner`
- `vote-`: loading, error, entries-loading, open, chosen, already-voted, failed, empty, closed, not-eligible
- `detail-prediction-actions`

## 8. Tests

From `apps/web`, each file as `npx vitest run <file> --no-file-parallelism`:

| File (under `src/`) | Passed |
|---|---|
| `pages/competitions/CompetitionPredictPage.test.tsx` (new) | 22 |
| `pages/competitions/CompetitionEnterPage.test.tsx` (new) | 11 |
| `pages/competitions/CompetitionVotePage.test.tsx` (new) | 15 |
| `pages/competitions/CompetitionDetailPage.test.tsx` | 31 |
| `pages/CommunityPage.test.tsx` | 16 |
| `pages/ContestVotingPage.test.tsx` | 10 |
| `pages/contest/ContestFlow.test.tsx` | 1 |
| `app/router.test.tsx` | 23 |
| `noDeveloperNotes.test.ts` | 3 |

9 files, 132 tests, all passed. The no-other-player's-picks check is the "privacy" block of the predict test.

Also from `apps/web`: `npx tsc --noEmit -p tsconfig.json` (no errors) and `npx eslint` on the changed and new `.ts` / `.tsx` files (no errors).

From `e2e`: `npx playwright test tests/71-r119b` (real API, web, Postgres and Redis): 2 passed. Spec number 71 follows `70-r118-competition-admin`. A first run used the filter `71`, which also matched an unrelated spec with "b071" in its name: 11 tests passed before the run stopped on a locator mistake in the new spec, since fixed. The screenshots that run rewrote were restored.

**The full web suite, every other workspace's tests, the e2e suite and a production build were not run.** CI does the rest.

## 9. Not done

- Results state and the Competition tab data (R119c).
- `docs/project-status-log.md` was not updated: the brief limited the docs change to the R119 register row. It needs a line saying R119a and R119b are built and R119c is not.
