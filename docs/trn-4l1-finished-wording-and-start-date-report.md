# TRN-4L1: "Not played" in a finished tournament, and the real start date

Agent: figma-to-code (front end), with one added API field for Part B. Decision Log #854, register Section 392. Leftovers from TRN-4J2 (`docs/trn-4j2-staging-fixes-report.md`, "Not done" and Part D item 4). The pull request is not merged. No colours, no new copy beyond "Not played" and the date line, no behaviour change, `render.yaml` untouched.

## Part A: where a match status is drawn

One rule, one helper: `isNotPlayed(status, tournamentFinished)` and `MatchStatusChip` in `apps/web/src/pages/grassroots/tournaments/matchShared.tsx` (written for TRN-4J2). A scheduled match in a finished tournament reads "Not played" in the scheduled chip's style; every other status and every other tournament status is untouched.

Every place that draws a match status for a tournament match, searched in `apps/web` and `apps/admin`:

| # | Place | Can show "Scheduled" in a finished tournament? | Result |
|---|---|---|---|
| 1 | Public Fixtures and Results list, `MatchRow` | Yes | Already done in TRN-4J2 (passes `tournamentFinished`). |
| 2 | Public tournament match page, `TournamentMatchPage` | Yes | **Changed.** The match answer carries no tournament status, so the page now reads the tournament (`getPublicTournament`) with the match, in one wait so the chip never flashes "Scheduled" first. If that read fails the page still draws, with the match's own word. |
| 3 | Player's My tournaments, Fixtures and Team sheet tabs, `EntryMatchesPanel` | Yes | **Changed.** Uses the entry's `tournamentStatus`, already in the response. |
| 4 | Player's result and report view, `ResultReport` | No: it is opened only for a match that has a result, which the API answers as `finished` | Not changed. |
| 5 | Public Bracket, Tables, team sheet editor, My tournaments cards | Draw no match status chip | Not changed. |
| 6 | Admin match list and match pages, `MatchStatusPill` (`apps/admin/.../matches/matchShared.tsx`) | Yes, the staff record word | Not changed, on purpose. It is the stored status that staff filter and act on, and the page already says "This tournament is finished" beside it. Founder to say if staff should see "Not played" too. |
| 7 | Admin Contest, Talents, Notification centre | Not tournament matches | Not touched. |

A match with a confirmed result ("Result in") is never affected; a tournament that is not finished is never affected. Specs prove both.

## Part B: the real start date

1. **Is it recorded?** There is no `startedAt` column on `Tournament` (only `startDate`, `registrationClosedAt`, `cancelledAt`, `finishedAt`). But the start action (`AdminTournamentsService.start`, open to running) writes a `tournament.started` row to `AdminActionLog` in the same transaction, and that row has `createdAt`. Nothing deletes those rows.
2. **What was added.** `GET /public/tournaments/:id` (the detail read only; the list read is unchanged) gains `startedOn`: the day of that audit row in the tournament's own time zone (`YYYY-MM-DD`, the same shape as `startDate`), or `null` for a tournament that is not running or finished, or whose start left no row. An added field only. The time zone name itself is not sent. The web line reads "Started 8 December 2026" from `startedOn`, whatever the planned date is; with no `startedOn` it keeps the old wording ("Started" alone while the planned date is ahead). No column, migration or backfill.
3. **For the founder.** `AdminActionLog` has no index on `(action, targetType, targetId)`, so the lookup scans that table once per detail read of a running or finished tournament. Fine at today's size. If the log grows large, an index would be a separate, founder-approved migration; none was added here. A tournament started before the audit row existed would show "Started" alone.

## Specs run

- API: `public-tournaments.service.spec.ts` (new case: day taken in the tournament's zone across midnight, null for open, null for a start with no row, list read has no `startedOn`), `public-tournaments.controller.http.spec.ts`, `tournament-finished-public.spec.ts` (3 suites, 68 passed).
- Web: new `Trn4l1Wording.test.tsx` (match page: finished, running, other statuses, tournament read failing; player Fixtures tab: finished, running; `whenLine` with and without `startedOn`), plus `Trn4j2Wording`, `PublicMatchPages`, `TournamentPages`, `TeamSheetAndDispute`, `EnterAndEntries` (6 files, 110 passed). `tsc --noEmit` clean for web.
