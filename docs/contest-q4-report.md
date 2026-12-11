# CH-Q4: the Contest late start, end to end

Run 10 December 2026, branch `ch-q4-contest-late-start` from `origin/main` (`dd7911d9`; main was merged in again before the pull request, and only spec 82 was run again on that merge). Local QA harness only (test clock, local Postgres and Redis). Staging and production were not touched. Decision Log #895, B-471, register Section 435.

## Verdict: pass

The late start behaves as `docs/contest-spec.md` sections 5 and 5a describe, and no difference from the spec was found. One layout fault outside the late start was found in the browser looks and fixed (the Final week carousel on a phone).

## Per task

| Task | Spec | Result |
|---|---|---|
| 1 Creation windows | 78 | 10 passed. 07:59 day 1: all weeks. 08:00:00 day 1, day 3, 07:59:59 day 8: week 1 `not_run`. 08:00:00 day 8, day 12, 07:59:59 day 15: weeks 1 and 2 `not_run`. 08:00:00 day 15: 409 `contest_month_started`, "can no longer be started". A task for a week that will not run is refused (400). The real admin form (headless Chrome, browser clock pinned) on days 3 and 12 named the weeks and the first opening date and created the month. |
| 2 Day-9 creation to the final | 79 | 8 passed (52 minutes). Entries refused on days 9, 14 and 18; week 3 opens at 08:00 day 15 with its notice; votes days 19 to 21; lock 20:00 day 21 with 500 / 300 / 150; finalists are the three week 3 winners; uploads through `POST /contest/final-entry` on days 22 and 24; day-24 reminder only to the one who had not uploaded; reveal, carousel, closed tab with no "1" badge; month end 2,000 / 1,200 / 600. |
| 3 Not-run weeks stay silent | 79, 80 | Passed for day 9 and day 3 creations: no votes-closing, result or forfeit notice, no forfeit pop-up (Contest and Voting pages), no leaderboard row, "No weekly winners yet this month.", `upcoming` names the first running week, past page says "Weeks 1 and 2 did not run." / "Week 1 did not run." and lists neither, entry and vote calls refused. |
| 4 Edge cases | 81, 79 | 5 passed. March 2027 (GMT) and October 2027 (BST) boundaries to the second; a run week with 2 entries is forfeited with one pop-up; no finalist: "No final this month"; moderator removes the week 3 winner: second gets 500, third 300; minimum tally 100: no monthly award, "No winner this month"; admin banners at all the instants, including the day-20 one. Restarts at the day-15 opening and the day-21 lock (in 79): one notice and one award each. |
| 5 `finalRanking`, counts, badge | 79, 81 | Passed. Both member reads carry the ranking only while the final is live. The entries endpoint sends no like or comment count and, in the final, no vote count. No "1" badge on day 25. |
| 6 Browser looks | Chrome | Passed after one fix (below). |

## Fix made

On a phone (under 820px) a finalist's long username, with no space to break on, pushed the Final week carousel tile past its card: it was cut off and the page scrolled sideways (`apps/web/src/pages/community/FinalWeekCarousel.css`, `.fwc__tiles` and `.fwc__name`). Spec 82 failed before the change (tile edge at 452px, card edge at 359px) and passes after it. The carousel's 15 unit tests pass. Seen in Chrome before the fix; after the fix it is checked by spec 82, not looked at again by hand.

## One failure in a test itself

Spec 79's first run stopped at the finalist upload because the seeded `PostMedia` row had no `decisionSource` (database check `PostMedia_decision_coherent`). Fixed in `e2e/support/late-start.ts`; the whole spec was run again and passed.

## Browser looks

Claude in Chrome on the local web and admin apps, moved between instants with a temporary spec that was not committed. "390px" is a 390px frame inside the desktop window. Screenshots are outside the repository, in `C:\Users\temit\AppData\Local\Temp\claude-chrome-screenshots-dFQ8Uy\` (`screenshot-1796949…`).

| File ending | Shows |
|---|---|
| `366925-0.jpg`, `393164-3.jpg` | Console banners on day 3 ("would begin with week 2") and day 12 (week 3). |
| `366926-1.jpg`, `366927-2.jpg` | Day 3 Create form: "Week 1 will not run. The first week opens on 8 Feb 2027 at 08:00.", the tally hint, week 1 as "Did not run". |
| `393165-4.jpg`, `407358-6.jpg` | Day 12 Create form, desktop and 390px: "Weeks 1 to 2 will not run." Nothing clipped. |
| `407357-5.jpg`, `425120-7.jpg` | Banner at 390px; the past-cutoff banner. |
| `475160-8.jpg`, `475163-10.jpg` | Contest page before week 3: "Week 3 opens at 08:00", Saturday 15 May. Desktop and 390px. |
| `475162-9.jpg`, `475164-11.jpg` | Leaderboard Contest tab: the opening line and "No weekly winners yet this month." |
| `568088-12.jpg`, `568089-13.jpg` | Day 25: "CONTEST ENTRIES CLOSED", no "1" badge, Final week carousel. The 390px one shows the fault, before the fix. |
| `615873-14.jpg`, `615874-15.jpg` | Past month page: "Weeks 1 and 2 did not run.", week 3 only. |

No other text was clipped on desktop or at 390px.

## What the tests do not prove

- Entries and votes go through the real API, but the video posts and the finalists' media rows are inserted into the database: the upload pipeline itself is not part of this run (spec 18 covers it).
- The vote endpoint takes an entry, and a not-run week can have none, so a row was forced into a not-run round by hand to reach the refusal.
- "No week opens notice" for a not-run week cannot be shown by timing: those 08:00 instants (and their 12-hour catch-up) had passed before each contest existed. The unit specs cover the planner's skip.
- The restart at the day-15 opening was made after the first sweep had sent, not during it. At the day-21 lock the API was killed as soon as the winners appeared.

## Observations (nothing changed)

1. The admin Create form opens on **next** month. During a late-start window the admin has to pick the current month in the list (`ContestFormPage.tsx`, `emptyForm`). The banner's link goes to the same form. Spec 5a says the form "offers" the current month, which it does.
2. The form's "will not run" line follows the admin's own computer clock (`contestLateStart.ts`). The server recomputes and refuses a wrong set of weeks, so a wrong clock only gives a confusing error.
3. On the Create form, a week that will not run is described as "Did not run. This contest was created after the week opened", before the contest has been created.
4. A late-start Contest page says "The first weekly challenge opens on …" under "Week 3 opens at 08:00", and "How Contest works" still mentions nine weekly winners (with "fewer if a week is forfeited").

## Checks, and what was not run

- `tsc --noEmit` on `e2e`: clean. That folder has no ESLint config, so ESLint was not run. The one application change is CSS; no `tsc` or ESLint applies to it.
- Final runs, one worker: new specs 78 (10), 79 (8), 80 (4), 81 (5) and 82 (1) all passed. Existing specs 17, 50 and 74 to 77 in one run: 35 passed, 2 skipped by design.
- Not run, left to CI: the full API, web and admin suites and `npm run build`. Not run at all: the other e2e specs.
- The brief's light-check rule says no headless browser and a 3-minute stop, while its tasks require these specs. They were run one file at a time, as in CH-Q3; the notification checks wait for the five-minute sweep.
- Figma and the Build Plan docx were not touched.

## Fixed in CH-H55

All four Observations above are fixed (register Section 437, B-472): (1) the Create form defaults to the current month while it can still be created and has no contest; (2) the Create form says "Will not run. This contest starts after this week opens, so it has no task or watch limit." (detail, history and edit keep "Did not run"); (3) the form uses the server's clock from `serverNowIso` on `GET /admin/contest/cycles`, with the local clock as a silent fallback; (4) the Contest page says "Week N opens at 08:00" then "It opens on <date>. Check back then to join.", and "How Contest works" speaks of the weekly winners of the weeks that ran, up to three from each, with no count of nine.
