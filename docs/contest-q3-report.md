# CH-Q3: spec 17 repaired, the missing month checks, Entries payload trimmed

Run 9 December 2026, branch `ch-q3-contest-e2e-gaps` from `origin/main` (`f721a69c`). Local QA harness only (test clock, local Postgres and Redis). Staging and production were not touched. Decision Log #868, B-458, register Section 408.

## Verdict: pass

Every month check CH-Q2 could not run now runs and passes. No product fault was found. Three things for the founder to know are under "Observations".

## Per task

| Task | What was done | Result |
|---|---|---|
| 1 Repair spec 17 | The joiner's text post is refused in the browser with the page's sentence; a video post is then entered through the real `POST /contest/entries` (201); a second video is refused `contest_already_entered`. Spec 51 deleted; spec 50 kept. | 12 passed, 2 skipped by design |
| 2 Harness cold start | `waitForApiHealth` waits 240 s and on timeout prints the last 40 API log lines, redacted (`redactLog`). | `redactLog` checked once with made-up values; the timeout path itself was not forced |
| 3 Missing checks | New specs 74 to 77 (below). | All pass |
| 4 Browser looks | Chrome extension on the local web app (below). | As specified |
| 5 Entries payload | Phase 1 responses carry no `likeCount` or `commentCount`; `voteCount` stays `null` until voting. | Unit spec (2) and spec 74 on the real API |

The browser upload was not used for the spec 17 entry: the API stamps `createdAt` from the real clock, so a browser-made post is never inside a test month's week.

## Task 3

| Check | Spec | What was proved |
|---|---|---|
| a Top ten and tie | 74 | 12 entrants; 10 qualify. Rule tested (spec section 7, `rankPhase1`): on equal totals the entry that reached the total first wins, although it was submitted later. The further fallback to submission time was not driven. A non-qualified entry cannot be voted for. |
| b Window edges | 74 | Day 1 07:59:59 refused (`contest_entries_closed`); 08:00:01 accepted, and a post made before 08:00 refused (`contest_entry_post_not_new`); day 4 23:59:59 accepted; day 5 00:00:00 refused. |
| c Week 4 settings | 75 | Daily cap 2: third view not counted and the finalist leaves that viewer's carousel until the next London day. 10% tolerance: the over-served finalist is last and the admin view marks it `above`. Switch off: followers' likes count; on: they do not. Below the minimum tally cannot place. Nobody reaching it: "No winner this month" on the Contest page, Leaderboard and past month, no award. Ledger 2,000 / 1,200 / 600. The switch for weeks 1 to 3 was not driven: only `followersExcludedWeek4` exists and `rankPhase1` has no such option. |
| d Restart at the lock | 76 | Week 1: API killed just before the lock tick (0 winners at the kill). Week 2: killed as soon as the winners appeared. Each: one 500 / 300 / 150 each, one winner notice per win. A kill in the middle of the transaction was not attempted; it cannot be timed from outside. |
| e Notifications | 77 | Week opens (absent at 07:59, sent after 08:00); votes closing 19:00 day 7, non-voters only; week result and winner notice after 20:00; finalist notice at the week-3 result; reminder 12:00 day 24 to finalists with no upload; reveal after 00:00 day 25; the no-vote week sends no result and no "you won". The seven texts were read on `/notifications`. Timing is to the five-minute sweep: apart from week opens, "not early" means absent at the previous scene. |
| f Removal re-award | 76 | New first has 500, new second 300, the removed entry's award is revoked; week 1 untouched. |

## Task 5: consumers of `GET /contest/rounds/:roundId/entries`

- Web `ContestEntriesSection` (Phase 1): name, caption, thumbnail. Used no count.
- Web `ContestVotingPage` (voting onwards): needs `voteCount`. Unchanged.
- Admin: uses its own `/admin/contest` endpoints, not this one. Mobile: no caller. No staff-only caller.
- Types updated in `contest.types.ts` and `apps/web/src/api/contest.ts` (both counts optional).

## Task 4: screenshots

All in `C:\Users\temit\AppData\Local\Temp\claude-chrome-screenshots-BDFV1J\`, outside the repository.

| File (`screenshot-1796856…`) | Shows |
|---|---|
| `267981-0.jpg`, `281879-1.jpg` | Week 1 Phase 1, "Entries so far": public names and captions only. A script found no digit, no count wording and no club in the section, although entries had likes and comments. Thumbnails are blank (the seeded video links are fake). |
| `281883-4.jpg` | Desktop: "Contest" in the account menu (the top bar is icons only). |
| `311221-6.jpg` | 390px (in a 390px frame; the maximised window would not resize): "Contest" in the drawer, 48px high. |
| `373282-7.jpg` | Leaderboard Contest tab: "No weekly winners yet this month." and "Past contests". |
| `448548-8.jpg` | Leaderboard Contest tab after week 2: the week result and "Past contests". |
| `448549-9.jpg`, `448550-10.jpg` | Past contests list (August 2027, "No winner this month.") and that month's page: weekly winners by name, no figures. |
| `497469-11.jpg` | Day 25, Contest tab: "CONTEST ENTRIES CLOSED" with the Final week carousel sentence. |

## Observations (nothing changed for these)

1. A member's `GET /contest/current` and `GET /contest/cycles/:id` carry `finalRanking` with each finalist's points, also in a "No winner this month" month (`contest-read-model.service.ts`, `toFinalRanking`). No page draws it once the month ends, and the minimum tally is never sent. Decide whether "no tally shown" should also cover the response.
2. Only Phase 1 was trimmed, as asked. From voting onwards, and for the final round, the entries response still carries `likeCount` and `commentCount`, which no page shows.
3. On day 25 the Contest tab keeps its "1" badge beside "CONTEST ENTRIES CLOSED" (`PostComposer.tsx`). Cosmetic.

## Checks, and what was not run

- ESLint and `tsc --noEmit`: changed API and web files clean; `tsc` on `e2e` clean (that folder has no ESLint config).
- Jest (3 files, 36 tests, plus the new spec rerun) and Vitest (3 files, 21 tests), changed or touching files only.
- Final e2e run: specs 17 (12 passed, 2 skipped by design), 50, 74 and 75 together: 26 passed. Spec 16 with the clock pinned: 9 passed. Specs 76 (3 passed) and 77 (6 passed) ran once, earlier, and were not changed afterwards.
- Spec 16 first showed 8 of 9: this checkout never had `read-excel-file` installed (added to `apps/admin` by A17-B), so Vite covered every admin page with an import error. Nothing was downloaded; a temporary empty stub was used for the rerun and then deleted. Run `npm install` before using the admin app on this machine.
- Not run, left to CI: the full API, web and admin suites and `npm run build`. Not run at all: the other e2e specs.
- The brief's light-check rule says no e2e and a 3-minute stop, while its tasks require these specs. The specs were run, one worker each; spec 17 (about 12 minutes) and spec 77 (about 33 minutes) were allowed to finish. Some lint, type and unit commands overlapped the first spec 17 run.
