# R119a report: web Competitions list, detail and rules modal (B-100 / B-052)

Branch `dev/r119a-competition-web-list-detail`, from `origin/main` at `67590bb`, 2026-12-01. R116 (PR #1018) and R117 (PR #1019) are both on main. `apps/web`, this report, its screenshots and the R119 register row. `services/api`, `apps/admin`, the Decision Log docx and legal drafts are untouched.

**The full test suites and a full build were NOT run.** Only the commands in section 8 were run. Nothing was run against a real API: the screenshots use a mocked API with invented data.

## 1. What was read

`docs/r116-report.md`; `docs/r115-report.md` section 1; `docs/r117-report.md` sections 1 to 6; the competition-player controller, service, rules, eligibility and errors; `competition-results.query.ts`, `competition-ranking.util.ts`, `competition.constants.ts`, `competition-notification.copy.ts`; `ContestPage.tsx` and its CSS, `ContestRulesModal`, `contestTime.ts`; `ContestBoard.tsx`, `LeaderboardPage.tsx`; the shared tokens, `foundations.css`, `applyTheme.ts`; the router, `AppShell`, the loading components; `NotificationCentrePage.tsx` and `api/notifications.ts`.

`ContestVotingPage.tsx`, `VoteToggle` and `ForfeitPopups` were not read: they matter for R119b.

## 2. What was built

- `api/competitions.ts`: types, list, one-section page, detail.
- `pages/competitions/`: list page, detail page, rules modal, `competitionState.ts` (status pill and primary action), `competitionTime.tsx`, `competitionCopy.ts` (DRAFT COPY), `Competitions.css`.
- Routes `/competitions` and `/competitions/:id`, inside the app shell, without footer, login required. No navbar item.
- Leaderboard Competition tab: the "Browse competitions" link only. The tab still shows sample data (R119c).
- Notification centre: `competition_opens`, `competition_results`, `competition_placed`, each linking to `/competitions/<id>`. All three types exist on main.

**Every primary action is drawn disabled.** `LIVE_ACTIONS` in `competitionState.ts` is all false. R119b turns on `enter`, `predict` and `vote`, R119c `results`. Their paths are `/competitions/:id/enter`, `/predict`, `/vote`, `/results`; none of these routes exists yet. No "coming in the next release" placeholder was added, in any build.

**Do not open a competition to real users before R119b**: nobody can enter, pick or vote from the web.

## 3. Where the API differs from what the screens need

1. **The list has no brief, entry limit, mechanism or top three.** `GET /competitions` returns what `docs/r116-report.md` implies and no more: id, name, type, status, three dates, `entryCount`, `myEntryCount`. The card design needs the brief, "1 of 3 entries" and the top three. The page therefore calls `GET /competitions/:id` for the first 6 cards of each section page (up to 18 calls on first load, against the global limit of 120 a minute for each person). A card renders from the list first; if the extra call fails, or for a seventh or later card, it has no brief or top three and its chip reads "You: 1 entry". **Recommended follow-up (services/api): add `entryBrief`, `maxEntriesPerUser` and `topThree` to the list items, then delete the fill-in.**
2. **Some competitions are in no section** (`docs/r116-report.md` section 4, item 4, still true): closed with no voting (every Prediction), past `votingClosesAt`, Scored or Judged. They are reachable only by link until published, although Prediction picks can still change until kickoff. Founder to say whether to add a section.
3. A private leaderboard returns no placings, so its Past card names nobody.
4. A cancelled competition is a 404, so an old "is open" notification for it shows "This competition isn’t available."
5. Not verified against a running API: the response shapes were taken from the service code.

## 4. Design choices (for the Figma sync)

**Shell and type**
- One column, 720px maximum, 32px between blocks; the app shell's own 32px padding. Mobile layout below 480px.
- List header: eyebrow "Soccernity" (13px, uppercase, secondary), title (Montserrat 32/40, 24/32 on mobile). Section titles Montserrat 20/28. Card name Montserrat 18/28. Everything else Inter.

**List card**
- Surface, 1px `--sn-icon-inactive` border, radius lg, elevation 1, 20px padding (16 mobile), 12px between cards. The whole card is the link.
- Order: type chip, name, brief (two lines), time line (14px semibold), top three (Past only), a rule, then entry count (left) and own status chip (right).
- Time line: "Closes …" (Open now; "Opens …" if `opensAt` is still ahead), "Voting ends …", "Closed …" (Past).
- Type chip: Prediction is green tint 12 with a tint 28 border; Commentary is outlined.
- Status chip: outlined "Not entered"; entered is green tint with a "✓".
- Medals: 24px numbered circles. 1st solid green, 2nd green tint 28, 3rd outlined green. The place is also in screen-reader text.
- "Show more" button, centred, under a section that has another page (not in the brief; without it older competitions are unreachable).

**Detail**
- Order: "‹ All competitions" (not in the brief), hero (chips, name, time line with entry count, brief), primary action, "How it works" panel with the rules link, Matches (Prediction), Your entries.
- Status pill: Open and Voting are solid green; Results is green tint 28; Closed is outlined. Always worded.
- Primary action: 44px high, green with navy text, at least 200px wide (full width on mobile). Disabled: `--sn-icon-inactive` fill, secondary text. The reason sits below it, tied by `aria-describedby`.
- Action choice: published → View results; voting open → Vote; Prediction with a live entry and an unlocked match → Make your picks (also after entries close); otherwise Enter, disabled with a reason when the API refuses.
- Fixture row: teams, kickoff and league, own pick (one line per entry when there are several), then a "Locked" or "Void" chip.
- Entry row: "Entry n", "Last changed …", picks count (Prediction), then "View post" (Commentary) or a "Removed" chip.
- Published: the pill and the disabled "View results" only; no placings (R119c). Own entries and matches still show.

**Modal**: `ContestRulesModal`'s structure; 560px, radius xl, elevation 3, scrim, a scrolling body. Added: focus returns to the opener and Tab stays inside.

**States**: skeleton cards (three on the list, two on detail); one centred line for empty, not found and logged out; error line with a Retry button.

**Motion**: card lifts 4px with a second shadow layer fading in (elevation 2); press scales to 0.99 (buttons 0.98); content fades or rises in; page blocks stagger by 40ms, capped at five steps. Transform and opacity only. One `prefers-reduced-motion` block in `Competitions.css` turns all of it off. The skeleton pulse is the existing shared one, which already stops.

**Focus**: 2px `--sn-text-primary` outline, 2px offset.

**Time**: "Sat 5 Dec, 18:00", Europe/London, in `<time datetime="…Z">`. September prints as "Sept" (en-GB).

**Notification rows**: trophy icon, competition name in bold, then the wording.

## 5. Strings added

All are DRAFT, all in `pages/competitions/competitionCopy.ts`. The rules are `COMPETITION_RULES_COPY` in the same file. The server's own `[COPY PENDING]` notification message is not shown by the web.

| Where | Strings |
|---|---|
| List | Soccernity · Competitions · Open now · Voting · Past · No competitions right now. Check back soon. · Loading competitions… · Couldn’t load competitions. Please try again. · Retry · Show more · Couldn’t load more. Please try again. · Log in to see competitions. · Log in |
| Card | Prediction · Commentary · Opens · Closes · Closed · Voting ends · Not entered · Top three · 1st · 2nd · 3rd · {n} entry / entries · {n} of {max} entry / entries · You: {n} entry / entries |
| Detail | All competitions · Loading the competition… · Couldn’t load this competition. Please try again. · This competition isn’t available. · Open · Voting · Closed · Results · How it works · Competition rules · Matches · v · No pick · Your pick · Locked · Void · To be confirmed · Your entries · You haven’t entered yet. · Entry · Last changed · Removed · View post · {n} of {total} match / matches picked |
| How it works | Pick the final score of each match. You get 3 points for the exact score and 1 for the right result. Picks lock at kickoff. · Post your take, then the community votes. · Entries are scored by Soccernity. (custom with no text) |
| Action | Enter · Make your picks · Vote · View results |
| Reasons | This competition hasn’t opened yet. · Entries are closed. · You’ve used all your entries. · Your account can’t enter competitions right now. · You can enter once your parent or guardian has given consent. · Verify your email address to enter. · Finish setting up your profile to enter. · This competition isn’t open to your age group. |
| Leaderboard | Browse competitions |
| Notifications | {name} is open. · {name} results are out. · {name}: you placed in the top three. · A competition |

Rules modal (title "Competition rules", close label "Close"):

- **Entering**: You need a verified email address and a completed profile to enter. · If you are under 18, your parent or guardian must have given consent. · Each competition shows when it closes and how many entries you can make.
- **Prediction**: Pick the final score of each match. Picks lock at kickoff. · 3 points for the exact score, 1 point for the right result. · A postponed, abandoned or cancelled match is not counted for anyone. · Other players can’t see your picks.
- **Commentary**: Enter one of your own posts. A video is optional. · You have one vote in each competition. You can remove it until voting closes.
- **Results and points**: Each player can take one place in a competition, with their best entry. · When results are published, 1st place gets 500 points, 2nd gets 300 and 3rd gets 150. · Points count on the leaderboard. · An entry that breaks the community rules can be removed, along with its place and points.

The under-18 line is safeguarding wording and needs the same review as the rest; counsel's answer on predictions for under-18s (#661 item 4) may change it.

## 6. Not done, noticed

- The notification centre's subtitle still lists "Contest wins" and not competitions. Not changed.
- `docs/r116-report.md` section 8 asks for the "Download my data" wording to mention competition entries. Not in this brief; still open.
- `docs/project-status-log.md` was not updated: the brief limited the docs change to the R119 register row. It needs a line saying R119a is built and R119b/c are not.

## 7. Screenshots

`docs/r119a-screens/`, each as `-desktop.png` (1280px) and `-mobile.png` (390px): `list`, `list-loading`, `list-empty`, `list-error`, `list-keyboard-focus`, `detail-prediction-open`, `detail-prediction-picks-locked-void`, `detail-commentary-entered`, `detail-voting`, `detail-closed`, `detail-results`, `detail-custom`, `detail-limit-reached-removed-entry`, `detail-not-eligible`, `detail-loading`, `detail-error`, `detail-not-found`, `rules-modal`, `leaderboard-link`, `notifications`. Taken with reduced motion, in a browser set to New York time. The run reported no page errors and no horizontal overflow. Hover and the entrance motion are not pictured.

## 8. Tests

From `apps/web`, each file as `npx vitest run <file> --no-file-parallelism`:

| File (under `src/`) | Passed |
|---|---|
| `pages/competitions/CompetitionsPage.test.tsx` (new) | 10 |
| `pages/competitions/CompetitionDetailPage.test.tsx` (new) | 28 |
| `pages/competitions/CompetitionRulesModal.test.tsx` (new) | 3 |
| `pages/competitions/competitionTime.test.tsx` (new) | 6 |
| `pages/NotificationCentrePage.test.tsx` | 41 |
| `pages/LeaderboardPage.test.tsx` | 25 |
| `app/router.test.tsx` | 23 |
| `noDeveloperNotes.test.ts` | 3 |

8 files, 139 tests, all passed. Also `npx tsc --noEmit -p tsconfig.json` (no errors) and `npx eslint` on the touched files (no errors).

**The full web suite, every other workspace's tests, e2e and a production build were not run.** CI does the rest.
