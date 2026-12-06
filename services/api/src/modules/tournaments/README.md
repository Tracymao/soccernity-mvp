# Tournaments (TRN-2A: the shell, areas, stages and team entries)

Backend only. No Figma frames and no web code exist for this feature yet (register rows B-391 and B-392). Decision Log #731 to #735.

This is the container for a grassroots tournament: the tournament itself, the areas teams qualify in, the stages it will run through, and which teams have entered. It does not run anything. There is no clearance, no fixtures, no results and no later-stage logic here (later phases).

**Nothing about a place, a count or a format is built in.** Lagos State is the first configuration an admin is expected to enter, not something the code knows about. The country, the optional region name, the timezone, the word used for an area ("Area" is only the default label), the age limit, the areas and the stages are all data an admin sets on each tournament. The only numbers in code are bounds on what an admin may type (`tournament.constants.ts`).

## Tables

`Tournament`, `TournamentArea`, `TournamentStage`, `TournamentEntry`. String columns, no Postgres enums (the repo convention). Migration `20261207110000_add_tournament_shell`.

- `Tournament.maxAgeYears` is a plain number the admin sets (5 to 30). It is stored; nothing in this phase checks a player against it.
- `Tournament.startDate` is a calendar day in the tournament's own timezone.
- `TournamentEntry.submittedById` is nullable: account anonymisation clears it and the entry stays.
- Every relation is `Restrict`. A tournament is cancelled, never deleted.

## Statuses

Tournament: `draft` → `open` → (`cancelled`). Registration can be closed and reopened while `open` (`registrationClosedAt`).

| Transition | Route | Notes |
|---|---|---|
| draft → open | `POST admin/tournaments/:id/open` | Needs a start date that has not passed (in the tournament's own timezone), at least one area and at least one stage. |
| open: close or reopen registration | `POST .../close-registration`, `POST .../reopen-registration` | Idempotent. |
| draft or open → cancelled | `POST .../cancel` | Final. Live entries are set to withdrawn in the same transaction. |

**Deliberately not built:** `running` and `finished`. They are listed in the constants so the whole life of a tournament is visible in one place, but no route writes them. Phases 4 and 5 own them. There is no way to move a tournament back to `draft`.

Entry: `submitted` → `approved` or `rejected` (admin); `submitted` or `approved` → `withdrawn` (the organiser, until the tournament runs). A withdrawn entry may be submitted again. A rejected one may not.

## How areas and stages are configured

- Areas: `POST admin/tournaments/:id/areas` (a list), `PATCH` to rename or reorder, `DELETE`. Names are unique inside a tournament. Adding and deleting is allowed while `draft` or `open`; an area that has entries cannot be deleted.
- Stages: `POST admin/tournaments/:id/stages`, `PATCH`, `DELETE`. Each has a name, an order, a scope (`per_area` or `overall`) and a format (`knockout`, `groups_knockout`, `round_robin`). The format is stored data; this phase does nothing with it.

## Who can do what

- Admin (`admin/tournaments`): editor and superadmin manage; moderator can only view. Every change is written to the admin action log in the same transaction.
- Organiser (`POST/DELETE /teams/:teamId/tournament-entries`, `GET /users/me/tournament-entries`): the team's own organiser only, an active adult account (this is a new default rule: under-18 organisers cannot enter a team; the founder may veto it), consent and email-verified guards on the write. One plain refusal message covers every case where entry is not allowed, so the route does not say why. Twenty entries per user per hour.
- Public (`GET /public/tournaments`, `/:id`, `/:id/areas/:areaId/teams`): only `open`, `running` and `finished` tournaments (never a draft or a cancelled one). It shows approved entries from active organisers: team name and area only. It never returns a name, age, date of birth or anything else about a person.
- Paging (TRN-2D1, Decision Log #744): the tournament list and an area's team list take `limit` and `cursor` and answer `nextCursor` (null on the last page). With no `limit` a page is as long as the server cap (`PUBLIC_TOURNAMENTS_MAX`, `PUBLIC_AREA_TEAMS_MAX`); a larger `limit` is clamped, a bad one or a bad cursor is a 400. Tournaments are newest first, teams by name then entry id. A cursor is only a position, so it carries no filter.

## Teams and accounts

- Deleting a team (admin delete of a dormant team) is refused while it has a live entry (`submitted` or `approved`) in a tournament that is open or running.
- Reclaiming a dormant team withdraws its entries.
- Account anonymisation sets `TournamentEntry.submittedById` to null. It does not delete the entry; the team record already handles its own dormancy.

## For later phases

When a tournament's `startDate` or `maxAgeYears` changes after teams have entered, phase 3 must re-check eligibility. This phase does not.
