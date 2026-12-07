# TRN-4B report: fixtures, standings and progression for the tournament matches (API only)

Branch `trn-4b-tournament-fixtures-standings-backend`. **Branched from `main` after TRN-4A merged** (TRN-4A is PR #1143, commit `1c32a4b` was the branch point). `origin/main` was merged in twice later (the second time to resolve conflicts with TRN-4A2 and TRN-4C2). Decision Log **#805**, register **B-414** (built), Section **342**.

**Numbering.** First numbered #803 and Section 340. TRN-4A2 and TRN-4C2 merged first and took Decision Log #803 and #804, Sections 340 and 341, B-415 and B-416, so after merging `main` into this branch the pass was renumbered to Decision Log **#805** and Section **342**. B-414 keeps its number and no B-ID is added (it was already counted when TRN-4A added it as planned), so the Register size stays 392. Renumber again if another pull request lands on #805 or Section 342.

## The defaults to veto (read these first)

Each is a numbered line of Decision Log #805, marked DEFAULT. Every stage setting is data on the stage: a superadmin changes it per stage, and the number lives in `tournament-stage.constants.ts` only.

1. **Points 3 / 1 / 0** for a win, draw and loss (`pointsWin`, `pointsDraw`, `pointsLoss`).
2. **Tie-break order after points:** goal difference, goals for, head-to-head points, head-to-head goal difference, wins, fewest goals against. The head-to-head codes use a mini table of only the tied teams; a tie that breaks into smaller ties starts again from the first code. Teams still level share a position and are returned `tiedUnresolved`; the system never orders them. A coordinator types in the order of the lots (drawn on paper) with `PUT .../standings-order`.
3. **Random seeding with a stored seed.** The seed is returned and written in the audit note; an admin can pass it back to reproduce a draw. `by_entry_order` and `manual` are the other two modes.
4. **Best runners-up 0.** (Also: qualifiers per group 2, qualifiers per area 1, groups of 4 with the remainder spread when neither `groupCount` nor `groupSize` is set, legs 1.)
5. **A walkover counts as 3 goals to none** in a table (`walkoverScore`; only the number is stored).
6. **Fixtures are created unpublished,** `scheduled`, with no time. A coordinator publishes them with the TRN-4A route.
7. **Progression is a button,** never automatic (`preview` is a required field). It applies only when every match of the stage-area is confirmed or cancelled, none is disputed and no tie that decides who goes through is unresolved.
8. **Generate is refused (409)** when the stage-area already has matches, unless `replace: true`; replace deletes only when no match has a result, a team sheet or a dispute, and names how many block it. A result is never deleted.

Smaller defaults, also in #805: who takes part in an overall stage (the entries the previous stage passed on, best places first, or every approved entry when it is the first stage); for groups then knockout, progression waits only for the group matches and fills the same stage's knockout; the public table counts published matches only; scheduling slot length equals the interval (the match length is informational); settings are changed by a superadmin (the `admin` role ranks with it) in any tournament that is not finished or cancelled, and the fixture-shaping ones lock once the stage has a match that is not cancelled; a `generate-all` route is added.

## What changed

- **Stage 1, settings.** 13 nullable columns on `TournamentStage` (`groupCount`, `groupSize`, `qualifiersPerGroup`, `bestRunnersUp`, `qualifiersPerArea`, `legs`, `pointsWin`, `pointsDraw`, `pointsLoss`, `tieBreakers`, `walkoverScore`, `matchLengthMinutes`, `seedingMode`), `Tournament.excludeWithdrawnFromTables` (default false), `TournamentMatch.tieNumber` and `leg`, and two tables: `TournamentStandingOrder` and `TournamentStageAdvance`. Migration `20261210090000_add_tournament_fixtures_standings`: additive, string and integer columns, no Postgres enums. Null means "use the default"; `resolveStageSettings` and `checkStageSettings` do that and validate.
- **Stage 2, generate.** `POST /admin/tournaments/:id/stages/:stageId/generate` and `.../generate-all`. Knockout (byes computed, two legs, waiting slots, `mustHaveWinner`), round robin (circle method, bye round, two legs), groups then knockout. Preview writes nothing, not even a log row. Audit `tournament.fixtures_generated`.
- **Stage 3, scheduling.** `POST /admin/tournaments/:id/matches/schedule`. `startsAt` is a local time in the tournament's timezone and is stored in UTC; no team is put in two matches within one interval; unplaced matches are returned. Audit `tournament.fixtures_scheduled`.
- **Stage 4, standings.** Computed on read. Staff route `GET /admin/tournaments/:id/stages/:stageId/standings` (shows unresolved ties), public route `GET /public/tournaments/:id/stages/:stageId/standings` (team name, area and numbers only; rate limited; offset cursor). `PUT .../standings-order` with audit `tournament.standings_order_set`.
- **Stage 5, progression.** `POST .../progression`. Fills waiting slots, records `TournamentStageAdvance`, moves the stage status, audit `tournament.progression_applied`. A confirmed knockout result moves its winner into the next slot inside the confirm transaction (idempotent); a reopen takes it back, or is refused naming the dependent match if that match has a result.
- **Stage 6, bracket.** `GET /public/tournaments/:id/stages/:stageId/bracket?areaId=`: published matches as rounds, with waiting slots as text.
- **Stage 7, records.** README section, Decision Log #805, register rows, Register size line, Section 342, status log bullet, Build Plan docx row (see below).

Safeguarding: team names and usernames only. No date of birth, age, email, guardian or contact detail is read or returned by any new route. The grassroots `Fixture` and `Competition*` models are untouched. TRN-4A's state machine rules are unchanged; the new behaviour goes through stage settings and one optional fact on the result rule (the first leg's goals, used to decide a two-legged tie).

## Files

Under `services/api/src/modules/tournaments/`: `tournament-stage.constants.ts` (the only place for default counts and points), `tournament-stage-settings.ts`, `tournament-fixture.constants.ts`, `tournament-seeded-random.ts`, `tournament-fixtures.ts`, `tournament-schedule.ts`, `tournament-standings.ts`, `tournament-tie.ts`, `tournament-progression.ts`, `tournament-stage.query.ts`, `tournament-standings.service.ts`, `tournament-standings.view.ts`, `tournament-bracket-progress.ts`, `public-tournament-standings.{service,controller}.ts`, `dto/tournament-fixtures.dto.ts`. Under `admin-tournaments/`: `admin-tournament-fixtures.{service,controller}.ts`, plus the hooks in the existing tournaments and matches services. New specs sit beside each. Also `admin-action-log.constants.ts` (4 actions) and `admin-role-matrix.spec.ts` (the new routes).

## Checks run

- `prisma validate` (with dummy env vars) and a migration apply on an empty Postgres: clean.
- `tsc --noEmit` on `services/api`, and lint on the touched files.
- The specs of the touched modules (`tournaments`, `admin-tournaments`, `admin-staff-roles`): see the figures in the status log bullet. The new specs cover tables for 2 to 33 knockout entries, 2 to 12 round-robin entries (odd, even, one and two legs), uneven groups, best runners-up, every refusal, seed determinism, idempotency, every tie-break code, three-team head-to-head, a still-tied group, a walkover, a disputed match left out, non-default points, one team on 20 results, the progression blockers, undo on reopen, the idempotent slot fill, and `tournament-no-literal-counts.spec.ts`, which fails on a literal 3, 4, 5 or 20 used as a count or points value in the TRN-4B files outside the constants file.
- Build Plan docx: the #805 row was added after #798 by editing `word/document.xml` (same method as TRN-3D1); re-read with python-docx, no duplicate Decision Log numbers, and it converts to PDF with LibreOffice.

## Not run

- The whole unit suite (only the specs of the touched modules).
- The e2e suites.
- Any run of the new routes against a real Postgres or a live API. The specs use the in-memory tournament database; only the migration was applied to a real (empty) Postgres.
- No web, admin or mobile build (none changed).

## Open items

- No route undoes an applied progression. A group or round-robin result cannot be reopened once its stage has been progressed.
- Not built: third-place play-off, away-goals rule, extra time, replays, referee assignment, live scores, photos, tournament-wide statistics. No web or admin screen: that is TRN-4D (B-412).
- The Build Plan docx lacks some earlier rows (for example #789 and #790, as the TRN-4A note says); this pass added #805 only. #798's Status cell in the docx has no pointer to #805; the register's Section 7 row does.
- The TRN-4A comments in `public-tournament-matches.service.ts` still say "#799, #800" (written before TRN-4A was renumbered to #798). Comment only; not changed here.
- The pull request is not merged.
