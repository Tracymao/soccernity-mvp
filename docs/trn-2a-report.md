# TRN-2A report: tournament shell, areas, stages and team entries (API only)

Branch `trn-2a-tournament-shell-backend`. Decision Log #731 to #735. Register B-390 (built), B-391 and B-392 (planned). Register Section 304.

**No Figma frames exist for this feature and no web code was written.**

## Migration

`20261207110000_add_tournament_shell`. Applied cleanly on an empty database and on one with existing data; `prisma migrate diff` showed no drift afterwards. `prisma validate` passes.

## Files changed

- Schema and migration: `prisma/schema.prisma` (four models, back-relations on User, GrassrootsTeam and AdminUser), the migration above.
- New: `services/api/src/modules/tournaments/` (constants, time util, lock, team lifecycle, entry limiter, entries service and controllers, public service and controller, DTOs, module, in-memory test world, five specs, README) and `services/api/src/modules/admin-tournaments/` (service, controller, DTOs, module, two specs).
- Edited: `app.module.ts`, `admin-action-log.constants.ts` (TOURNAMENT_* actions and target type), `grassroots.service.ts` (reclaim and dormant delete), `account-deletion-sweep.service.ts`, `anonymized-row-purge.references.ts`, `write-route-guards.spec.ts`, and the specs whose fakes needed a `tournamentEntry` stub (sweep, references, grassroots, roster; the roster spec's fake only).
- Docs: Build Plan docx (Decision Log #731 to #735, pointer on #343), `docs/build-register.md`, `docs/project-status-log.md`, `modules/tournaments/README.md`, `modules/grassroots/README.md`, this report.
- Not touched: `roster.service.ts`, `roster.controller.ts`, the guardian-consent code, the safeguarding fields on User and Guardian, Competition and Fixture.

## Decisions (#731 to #735)

- #731 Container shape: four tables, string columns; area label, age limit, timezone, country, areas and stages are admin data.
- #732 Only adult, active organisers may enter a team (a new default the founder may veto). One refusal message for every disallowed case.
- #733 Public API shows approved entries of active organisers: team name and area only. Editors and superadmins manage, moderators view.
- #734 A live entry blocks deleting a team; reclaim withdraws entries; resubmitting after a withdrawal is allowed, after a rejection is not; anonymisation nulls `submittedById`.
- #735 Transitions built: draft to open, close and reopen registration, cancel. `running` and `finished` are not written by anything.

Numbers chosen (bounds on admin input, not facts about a tournament): maximum age 5 to 30, 200 areas, 20 stages, 300-character decision note, 20 entries per user per hour, 60 public reads per IP per minute.

## Account anonymisation

`TournamentEntry.submittedById` was made nullable. In `anonymizeUser`, after `grassrootsTeam.createdById` is nulled, `tournamentEntry.updateMany` nulls `submittedById` for that user. The entry stays; the team's dormancy is handled by the existing grassroots logic. The row-purge reference classification lists `TournamentEntry.submittedBy` under relations the anonymiser clears.

## Hard-coding check

Searched the new code and the migration for "Lagos", "LGA", "20" and "17".
- "Lagos": only in two spec files, as the IANA timezone `Africa/Lagos` used as a valid-timezone test value. None in non-test code. The README names Lagos State once, to say it is a configuration and not built in.
- "LGA": nothing.
- "20": the stage cap (`MAX_STAGES_PER_TOURNAMENT`), the admin list page size and the hourly entry limit. All are bounds on input or paging, not a tournament fact. No count of areas or teams is fixed (the area cap is 200).
- "17": nothing.
No format is built in: the three stage formats are an allow-list of stored values and nothing acts on them.

## Unsure or worth a decision

- Adult organisers only is new. If it stays, TRN-2C needs counsel-reviewed copy for what an under-18 organiser sees; the refusal message is one plain sentence with no mention of age and I wrote no copy a guardian or child would read.
- Phase 3 must re-check eligibility if `startDate` or `maxAgeYears` change after teams have entered.
- No notifications were built for approval or rejection.
- The public detail also returns `registrationOpen` and `maxAgeYears`, as extras.
- Opening a tournament also refuses a start date that has passed.
- Team delete only counts live entries (submitted or approved).
- The Build Plan docx Decision Log table ended at #679, so rows #731 to #735 leave a visible gap (#680 to #730).
- The numbers #731 to #735, Section 304 and B-390 to B-392 may collide with open PRs that claim #721 to #730 and Sections 295 to 303 if they merge first with other numbers. The brief's "last entry #720 / Section 293 / B-388" was stale.

## Run and not run

Run: `prisma validate`; `tsc --noEmit` in `services/api`; the touched and neighbouring specs (tournaments, admin-tournaments, grassroots service, account-deletion, write-route-guards, rate-limit coverage, admin-action-log, roster): 22 suites, 762 tests passed. A real Postgres smoke test of the query shapes passed.

Not run: the full test suite, web and mobile builds, end-to-end tests, lint, `nest build`.
