# Tournaments (TRN-2A: the shell, areas, stages and team entries; TRN-3A: players, consent and clearance)

Backend only. TRN-2B (Figma) is built; no web code exists for TRN-2A (B-392). No Figma frames and no web code exist for TRN-3A (B-399 and B-400). Decision Log #731 to #735 (TRN-2A) and #746 to #757 (TRN-3A).

This is the container for a grassroots tournament: the tournament itself, the areas teams qualify in, the stages it will run through, and which teams have entered. It does not run anything. There is no clearance, no fixtures, no results and no later-stage logic here (later phases).

**Nothing about a place, a count or a format is built in.** Lagos State is the first configuration an admin is expected to enter, not something the code knows about. The country, the optional region name, the timezone, the word used for an area ("Area" is only the default label), the age limit, the areas and the stages are all data an admin sets on each tournament. The only numbers in code are bounds on what an admin may type (`tournament.constants.ts`).

## Tables

`Tournament`, `TournamentArea`, `TournamentStage`, `TournamentEntry`. String columns, no Postgres enums (the repo convention). Migration `20261207110000_add_tournament_shell`.

- `Tournament.maxAgeYears` is a plain number the admin sets (5 to 30). TRN-3A is the first phase that checks a player against it (see Clearance).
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

## Players, consent and clearance (TRN-3A)

Tables and columns: `TournamentPlayer` and `Tournament.showPlayerNames` (default off). Migration `20261208090000_add_tournament_players`. Every relation is `Restrict`.

### The player flow

1. **Organiser adds a player** (`POST /teams/:teamId/tournament-entries/:entryId/players`): the person must already be an active member of the team's roster. A player is added to one team per tournament, and may be added until the tournament is `running`. One plain refusal covers every case where the person cannot be added (unknown, not on the roster, not active, blocked, already registered, too old), so the answer never says whether age was the reason. The organiser also lists players (`GET`), removes one (`DELETE .../:playerId`) and resends a guardian link (`POST .../:playerId/resend-consent`). The organiser enters the guardian's phone for a minor; it is stored and never returned.
2. **Consent.** A minor's guardian consents (emailed link, 14 days, one live link at a time). An adult consents for themselves (`POST /users/me/tournament-players/:playerId/consent`). The consenter types the emergency contact (name, relationship, phone): the manager never types it.
3. **Age proof.** The player uploads a photo or PDF of a document (`POST /users/me/tournament-players/:playerId/age-proof`). A guardian can use the same route on the child's device, where the child is already signed in. A moderator or a superadmin approves or rejects it.
4. **Clearance** is computed (below). A player is named on the public squad only once cleared and only if the tournament shows names.

`GET /users/me/tournament-players` is the player's own list: status, what is still needed, and the date they must have been born on or after ("born on or after X"). It is a date, not an age and not the date of birth.

### Clearance

Computed on every read from current data; never stored (`tournament-player-clearance.service.ts`, `evaluateClearance`). First match wins:

1. `removed`: the row is removed, the entry is not approved, the tournament is cancelled, the account is not active, or the person is no longer an active member of the team's roster (a minor's membership also needs the guardian's approval).
2. `not_eligible`: too old on the tournament's start date, or the date of birth cannot be read. Age comes from the encrypted date of birth (`DobEncryptionService`, `calculateAge(dob, startDate)`); `User.isMinor` is never used for eligibility, only for who consents.
3. `consent_withdrawn`: consent was declined or withdrawn.
4. `awaiting_age_proof`: no approved proof.
5. `awaiting_guardian` (a minor) or `awaiting_player_consent` (an adult): consent not validly given, or the emergency contact is missing. A guardian's consent is bound to the guardian's current email address: changing the guardian address ends it.
6. `cleared`.

`clearedPlayerWhere()` is only a database prefilter. Callers use `findCleared()`, which runs the full decision on every row.

### Consent links

- Public routes under `public/tournament-consent` (`GET`, `approve`, `decline`, `withdraw`). The link is `{playerId}.{secret}`; the stored hash covers the secret and the guardian's address; it is checked in constant time, lives 14 days, is cleared on use and the one live link replaces any earlier one. Every dead link (unknown, expired, used, replaced, wrong address) gets the same 404 and the same words.
- The withdraw link is separate and persistent, so a guardian can withdraw after the consent link is used.
- For TRN-3C the web paths are `/guardian-consent/tournament` and `/guardian-consent/tournament/withdraw`.
- Three emails are in `registration-email.service.ts`: the consent request, the confirmation that carries the withdraw link, and the withdrawn notice.

### What each role sees

| Who | Sees | Never sees |
|---|---|---|
| The player | Their own registrations, status, what is missing, "born on or after X", the fixed sentence for a rejection | Another person's data; the reviewer's note |
| The organiser | Their players: public name (username) and clearance | Date of birth, age, the guardian's phone, the emergency contact, the age-proof file |
| The guardian (consent page) | The child's username, the tournament, the team, the statements they approve | Date of birth, age |
| Admin list (`admin/tournaments/:id/entries/:entryId/players`; editor, moderator, superadmin) | Public name, status, clearance | Date of birth, age, contacts |
| Age-proof reviewer (`admin/tournaments/age-proofs`; moderator, superadmin only) | The file, the account name, the date of birth (only here, to compare with the document) | The emergency contact |
| Public (`/public/tournaments/:id/teams/:teamId/players`) | Usernames of cleared players, only when the tournament shows names | Everything else |

`POST admin/tournaments/:id/player-names` (superadmin only) turns `showPlayerNames` on or off. It is off by default.

### Where the files live

- Service and routes: `tournament-players.*` (organiser), `my-tournament-players.*` (player), `tournament-consent.*` and `public-tournament-consent.controller.ts` (guardian link), `tournament-player-clearance.service.ts`, `tournament-eligibility.util.ts` (`bornOnOrAfter`, `isEligibleByAge`), `tournament-player.constants.ts` (allow-lists, limits, wording).
- Admin: `../admin-tournaments/admin-tournament-age-proofs.*` and `admin-tournament-players.*`.
- Public squad: `public-tournaments.service.ts` (`teamPlayers`).

### Age-proof storage and deletion

- Stored under the private prefix `tournament-age-proof/<playerId>/<uuid>.<ext>` in the private bucket. The type is decided by the file's first bytes, never by its name; 5 MB; JPEG, PNG, WebP or PDF. It has no public URL and never goes through post media or the image check. A reviewer reads it through the API (`GET admin/tournaments/age-proofs/:playerId/file`, streamed, `no-store`, inline).
- The file is deleted when a reviewer decides, when the player replaces it, when the registration is released and when an account is anonymised. Only the outcome, who decided and when are kept.
- Production needs the two-bucket setup (`S3_PRIVATE_BUCKET` set), like every other private prefix.

### Retention

- Released (removed, withdrawn, anonymised) rows lose the emergency contact, the guardian phone, the link hashes and the proof file (`tournament-player-release.ts`). The row, the removal time, the consent timestamps, who decided a proof and the outcome stay for the audit.
- An entry withdrawn, a reclaimed team or a cancelled tournament does not by itself release the contact (team deletion, account anonymisation and consent withdrawal do). Recorded as an open question in the Decision Log.

### No way to fix a wrong date of birth here

There is none. A reviewer who sees a date that does not match rejects with `dob_mismatch`; the player is told to use the Contact Us page. A correction later does not undo an earlier approval.

### Not in this phase

Fixtures, results, team sheets, the state of a stage, kick-off, and any stub for them (phases 4 and 5). Web screens and Figma frames for players, consent and review (TRN-3B and TRN-3C). Email notices to the organiser when a player is removed (in-app notices only). Tournament registrations in a person's own data export.

## For later phases

A change to `startDate` or `maxAgeYears` takes effect at once, because clearance is computed on read (TRN-3A). Phase 4 must use `findCleared()` for team sheets and not read the prefilter alone.
