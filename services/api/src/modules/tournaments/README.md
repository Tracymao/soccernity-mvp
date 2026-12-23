# Tournaments (TRN-2A: the shell, areas, stages and team entries; TRN-3A: players, consent and clearance; TRN-4A: matches, team sheets and results; TRN-4F1: finishing a tournament)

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

Tournament: `draft` → `open` → `running` (TRN-4A follow-up) → `finished` (TRN-4F1, an admin or a superadmin only, never automatic), or `cancelled`. Registration can be closed and reopened while `open` (`registrationClosedAt`).

| Transition | Route | Notes |
|---|---|---|
| draft → open | `POST admin/tournaments/:id/open` | Needs a start date that has not passed (in the tournament's own timezone), at least one area and at least one stage. |
| open: close or reopen registration | `POST .../close-registration`, `POST .../reopen-registration` | Idempotent. |
| open → running | `POST admin/tournaments/:id/start` | Editor, admin or superadmin (a coordinator cannot). Only an open tournament can be started; anything else is a 409 (`tournament_not_open`). Registration is closed by the status itself, matches stay writable, one `tournament.started` audit row. No way back to `open`. |
| running → finished | `POST admin/tournaments/:id/finish` | **Admin and superadmin only** (founder-decided 2026-12-07). Never automatic. See "Finishing a tournament" below. |
| draft, open or running → cancelled | `POST .../cancel` | Final. Live entries are set to withdrawn in the same transaction. |

There is no way to move a tournament back to `draft`, and none to move a finished tournament back to `running` (not built, see "Finishing a tournament").

Entry: `submitted` → `approved` or `rejected` (admin); `submitted` or `approved` → `withdrawn` (the organiser, until the tournament runs). A withdrawn entry may be submitted again. A rejected one may not.

## How areas and stages are configured

- Areas: `POST admin/tournaments/:id/areas` (a list), `PATCH` to rename or reorder, `DELETE`. Names are unique inside a tournament. Adding and deleting is allowed while `draft` or `open`; an area that has entries cannot be deleted.
- Stages: `POST admin/tournaments/:id/stages`, `PATCH`, `DELETE`. Each has a name, an order, a scope (`per_area` or `overall`) and a format (`knockout`, `groups_knockout`, `round_robin`). The format is stored data; this phase does nothing with it.

## Who can do what

- Admin (`admin/tournaments`): editor, admin and superadmin manage; moderator can only view. Every change is written to the admin action log in the same transaction.
- Organiser (`POST/DELETE /teams/:teamId/tournament-entries`, `GET /users/me/tournament-entries`): the team's own organiser only, an active adult account (this is a new default rule: under-18 organisers cannot enter a team; the founder may veto it), consent and email-verified guards on the write. One plain refusal message covers every case where entry is not allowed, so the route does not say why. Twenty entries per user per hour.
- Public (`GET /public/tournaments`, `/:id`, `/:id/areas/:areaId/teams`): only `open`, `running` and `finished` tournaments (never a draft or a cancelled one). It shows approved entries from active organisers: team name and area only. It never returns a name, age, date of birth or anything else about a person.
- Paging (TRN-2D1, Decision Log #744): the tournament list and an area's team list take `limit` and `cursor` and answer `nextCursor` (null on the last page). With no `limit` a page is as long as the server cap (`PUBLIC_TOURNAMENTS_MAX`, `PUBLIC_AREA_TEAMS_MAX`); a larger `limit` is clamped, a bad one or a bad cursor is a 400. Tournaments are newest first, teams by name then team id (a cursor never carries an entry id; a cursor of the older shape is refused as an invalid cursor and the client starts the list again). A cursor is only a position, so it carries no filter.
- Public pages and the organiser rule: the match list, a match page, the table and the bracket show a team only while the account that runs it is active (`ORGANISER_ACTIVE` and `MATCH_ORGANISERS_ACTIVE` in `public-tournament-cache.ts`; a match names two teams, so it is shown only when each decided side passes; a side that is not decided yet does not count against it). A hidden team's row leaves the table (the other rows keep their computed positions, so a gap can show) and a bracket tie that names it is left out whole. A match page of a hidden match is a 404.
- Public pages and caching: every public tournament read sets `Cache-Control: public, max-age=300` once the answer is built (an error is never cached), the policy the other public pages use. The two reads whose answer depends on who asks (the squad of a team, and a match page, which carry player names) say `Vary: Authorization`; a signed-in answer is `no-store`.
- Player names are for signed-in visitors only: the squad answers an empty list and a match page leaves out the team sheets and the scorers for a signed-out visitor, as well as whenever `showPlayerNames` is off (the default; unchanged).

## Teams and accounts

- Deleting a team (admin delete of a dormant team) is refused while it has a live entry (`submitted` or `approved`) in a tournament that is open or running.
- Reclaiming a dormant team withdraws its entries.
- Account anonymisation sets `TournamentEntry.submittedById` to null. It does not delete the entry; the team record already handles its own dormancy.

## Players, consent and clearance (TRN-3A)

Tables and columns: `TournamentPlayer` and `Tournament.showPlayerNames` (default off). Migration `20261208090000_add_tournament_players`. Every relation is `Restrict`.

### The player flow

1. **Organiser adds a player** (`POST /teams/:teamId/tournament-entries/:entryId/players`): the person must already be an active member of the team's roster. A player is added to one team per tournament, and may be added until the tournament is `running`. One plain refusal covers every case where the person cannot be added (unknown, not on the roster, not active, blocked, already registered, too old), so the answer never says whether age was the reason. The organiser also lists players (`GET`), removes one (`DELETE .../:playerId`) and resends a guardian link (`POST .../:playerId/resend-consent`). The organiser enters the guardian's phone for a minor; it is stored and never returned.
2. **Consent.** A minor's guardian consents (emailed link, 14 days, one live link at a time). An adult consents for themselves (`POST /users/me/tournament-players/:playerId/consent`). The consenter types the emergency contact (name, relationship, phone): the manager never types it.
3. **Age proof.** The player uploads a photo of a document (`POST /users/me/tournament-players/:playerId/age-proof`). A guardian can use the same route on the child's device, where the child is already signed in. A moderator or a superadmin approves or rejects it.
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

- Public routes under `public/tournament-consent` (`GET`, `approve`, `decline`, `withdraw`, `withdraw-link`). The link is `{playerId}.{secret}`; the stored hash covers the secret and the guardian's address; it is checked in constant time, lives 14 days, is cleared on use and the one live link replaces any earlier one. Every dead link (unknown, expired, used, replaced, wrong address) gets the same 404 and the same words.
- The withdraw link is separate and persistent, so a guardian can withdraw after the consent link is used.
- For TRN-3C the web paths are `/guardian-consent/tournament` and `/guardian-consent/tournament/withdraw`.
- Four emails are in `registration-email.service.ts`: the consent request, the confirmation that carries the withdraw link, the new withdraw link sent on request, and the withdrawn notice.
- **Asking for the withdraw link again.** `POST /public/tournament-consent/withdraw-link` with `{ registrationId }` (the id part of any link already sent). The secret of a withdraw link is never stored (only a hash of the secret and the guardian's address is), so the link that was emailed cannot be rebuilt: a re-send makes a NEW secret, replaces the stored hash and emails the new link to the address on file. **The earlier link stops working at once, and the email says so.** It acts only on a registration that is not removed and whose consent is `given` by the guardian now on file (confirmed, with an address, notices not withheld); any other state, an id that matches nothing, and a registration over its limit are a silent no-op. The route answers `200 { "status": "requested" }` BEFORE any lookup, write or send (`runInBackground`, as the other anonymous guardian-link routes do), so neither the answer nor its timing says who is registered. Limits: 5 per client IP per 15 minutes (`GuardianWithdrawalRateLimit`, a bare 429) and 3 per registration per 24 hours (`GUARDIAN_WITHDRAW_LINK_RESENDS_PER_REGISTRATION_PER_DAY`, its own Redis counter; Redis down fails closed). The hash replacement, run under the tournament lock, is a compare-and-swap on the hash that was read, and the registration's count is given back if the write does not happen; two asks at once leave exactly one valid hash, the one in the last email made. The email goes out after the commit (there is no outbox here): if the send fails the new hash stays, nothing is restored, and the guardian asks again, which makes another new link. No consent-history row is written (none of its events describes this, and the registration's consent does not change). The link in the email puts the token after `#`, so the existing withdraw page opens it. See `tournament-withdraw-link-resend.service.ts`.
- **Where the token travels.** New emails put the token after `#` in the link (`/guardian-consent/tournament#token=...`); the page reads it once, removes it from the address bar and sends it in the `X-Consent-Token` header on the two GET reads (`GET /public/tournament-consent` and `.../withdraw`) and in the body on the POSTs. `?token=` is still accepted on the two GETs, for links already sent; the header wins when both are present. Both GETs stay `no-store`.

### Guardian consent history, the 30-day rule and the limits on asking

See `../guardian-consent-history/README.md` for the table and the limiter. For a tournament player:

- Each request (add, resend), approval, decline, withdrawal and an organiser removing a registration the guardian had not answered is written to `GuardianConsentEvent` in the same transaction as the change (kind `tournament_player`, subject the `TournamentPlayer` id, which is stable when a removed player is added again). The link is recorded as a hash only.
- **A guardian's "no" releases the proof.** Declining (like withdrawing) deletes the file after the commit through `removeAgeProofFiles` (the same path a withdrawal and a removal use, honouring a set-aside hold) and clears `ageProofKey` only once that worked, and sends a proof that was waiting for a decision back to `none`, so the registration leaves the admin age-proof queue. A decided proof keeps its outcome. The rest of the registration is unchanged.
- **No asking again after a no.** For 30 days after a decline or withdrawal the guardian is not asked again for that player: adding the player again still works but sends no email and returns a plain notice ("This guardian said no recently ..."); the resend route refuses with the same words (409).
- **Daily cap per guardian address.** A new consent request (add, resend, roster approval) counts against 5 per address per 24 hours across every tournament and roster (default). Past it the player is still added, no email goes out and the organiser's notice says to try tomorrow. Redis outage fails closed.
- **Resend limits.** The resend keeps its limit per client IP (5 per 15 minutes) and adds 3 per registration per 24 hours (default) and the shared per-address cap. A refusal is a 429 with fixed words and sends nothing.
- Adding a removed player again keeps `consentGivenAt` and `consentWithdrawnAt` as they were (only the status, tokens, contact and proof are reset).

### What each role sees

| Who | Sees | Never sees |
|---|---|---|
| The player | Their own registrations, status, what is missing, "born on or after X", the fixed sentence for a rejection | Another person's data; the reviewer's note |
| The organiser | Their players: public name (username) and clearance | Date of birth, age, the guardian's phone, the emergency contact, the age-proof file |
| The guardian (consent page) | The child's username, the tournament, the team, the statements they approve | Date of birth, age |
| Admin list (`admin/tournaments/:id/entries/:entryId/players`; editor, moderator, admin, superadmin) | Public name, status, clearance | Date of birth, age, contacts |
| Age-proof reviewer (`admin/tournaments/age-proofs`; moderator, admin and superadmin only, child-safety-vetted) | The file, the account name as typed (detail route only), the date of birth (only here, to compare with the document) | The emergency contact |
| Public (`/public/tournaments/:id/teams/:teamId/players`) | Usernames of cleared players, only when the tournament shows names | Everything else |

`POST admin/tournaments/:id/player-names` (admin and superadmin only) turns `showPlayerNames` on or off. It is off by default. Switching it ON is refused with a coded 409 `tournament_cancelled` when the tournament is cancelled (checked under the tournament lock, nothing written, no audit row); switching it OFF is always allowed, and draft, open, running and finished behave as before. (W3-G)

### Where the files live

- Service and routes: `tournament-players.*` (organiser), `my-tournament-players.*` (player), `tournament-consent.*` and `public-tournament-consent.controller.ts` (guardian link), `tournament-player-clearance.service.ts`, `tournament-eligibility.util.ts` (`bornOnOrAfter`, `isEligibleByAge`), `tournament-player.constants.ts` (allow-lists, limits, wording).
- Admin: `../admin-tournaments/admin-tournament-age-proofs.*` and `admin-tournament-players.*`.
- Public squad: `public-tournaments.service.ts` (`teamPlayers`).

### Age-proof storage and deletion

- Stored under the private prefix `tournament-age-proof/<playerId>/<uuid>.<ext>` in the private bucket. The type is decided by the file's first bytes, never by its name; 5 MB; JPEG, PNG or WebP only (TRN-4N: PDFs are refused; the file must also decode as an image). A proof stored as a PDF before TRN-4N is never served or opened; the admin page tells the reviewer to reject it. It has no public URL and never goes through post media or the image check. A reviewer reads it through the API (`GET admin/tournaments/age-proofs/:playerId/file`, streamed, `no-store`, inline).
- The file is deleted when a reviewer decides, when the player replaces it, when the registration is released and when an account is anonymised. Only the outcome, who decided and when are kept. **Every one of those deletions asks the one evidence rule first** (`suspectedMediaUnderProtection`, via `deleteAgeProofObjects` in `tournament-age-proof-file.util.ts`, asked with the document id and then the registration id taken from the key): a file under a suspected-illegal set-aside is kept and recorded in `PostMediaDeferredDeletion`, and `RejectedMediaSweepService.processDeferred` finishes it only once protection ends. If the lookup fails, nothing is deleted (fail closed).
- **The file goes first, the pointer after (`removeAgeProofFiles`).** A row's `ageProofKey` is cleared only once its file is really gone (or handed to the deferred-deletion job). A delete that fails leaves the key on the row, so it is found again and never forgotten. Release no longer nulls the key in its own statement; it is cleared after the delete.
- **A daily sweep (`TournamentAgeProofSweepService`, 04:45)** does two things through that one delete path. (1) It retries every row that still holds a key although its proof no longer waits (decided, rejected, or the registration removed). (2) It lists the `tournament-age-proof/` prefix and deletes an object older than 24 hours that no registration points at, no suspected-illegal record names and no deferral names (a delete that failed when a row itself was deleted, an upload whose database write never happened, a replaced file). Up to 500 deletions a run; logs carry counts only. **It needs a LIST permission on the storage key** (the same step the media sweep needs); without it job 2 logs one line and does nothing.
- **A suspected-illegal record names one document** (`mediaId` = registration id and file id, `ageProofItemIdOf`), so a second, different file of the same registration is not blocked by an earlier record. A record written under the registration id alone still protects every file of that registration.
- **The reviewer's copy is never written to disk.** The file route reads the object into memory (capped at the upload size) and streams it from there.
- **Upload limits.** The route takes one file part named `file` and nothing else (`AGE_PROOF_UPLOAD_LIMITS`: one file, no other parts or fields, the 5 MB cap). The type is decided by the file's first bytes (multer's `fileFilter` is not used in this codebase). Two uploads at once, or an upload and a decision, cannot both win: the write names the exact state and file that were read.
- A decision (approve, reject) is a guarded write from `submitted` naming the file that was read; of two at once, one wins and the other gets 409 `age_proof_already_decided`.
- Production needs the two-bucket setup (`S3_PRIVATE_BUCKET` set), like every other private prefix.

### Retention

- Released rows lose the emergency contact, the guardian phone, the link hashes and the proof file (`tournament-player-release.ts`). The row, the removal time, the consent timestamps (the `consentStatus` history), who decided a proof, when, and the outcome stay for the audit.
- **TRN-3D1: a lost place releases the contact details.** When an entry is **withdrawn** (organiser route in `tournament-entries`, or a reclaimed/deleted team), **rejected** by a tournament admin (`admin-tournaments.service.ts` `decide`, `to === 'rejected'`), or the tournament is **cancelled**, every player of that entry is released **in the same transaction** by `releaseTournamentPlayers` (`tournament-player-release.ts`): `emergencyName`, `emergencyRelationship`, `emergencyPhone` and `guardianPhone` are set to null, both consent link hashes are killed, and a proof still `submitted` goes back to `none`. It is one `findMany` for the file keys and two `updateMany` calls, never a loop of single updates, so a large entry costs the same few statements. The files are deleted **after** the commit through `removeAgeProofFiles`, which asks the evidence rule first and clears the pointer only once the file is gone (below). Release leaves `ageProofKey` in place for that reason. A merely pending entry releases nothing. A minor and an adult are treated the same.
- **Nothing is restored if the entry is reopened.** The contact details, the guardian phone and the file are gone; the person and the guardian must be asked again, and the proof uploaded again.

### Age-proof review is child-safety work (TRN-3D1)

- Every route in `admin-tournament-age-proofs.controller.ts` (list, detail, file, approve, reject, set-aside) needs a **child-safety-vetted** admin: `assertAdminChildSafetyVetted` is the first call of each service method and answers a coded 403 `child_safety_vetting_required`. It reads the flag fresh from the database and ignores the role, so an unvetted superadmin is blocked exactly like an unvetted moderator. Roles stay moderator and superadmin.
- The audit actions this module writes (`tournament.age_proof_viewed`, `..._file_viewed`, `..._approved`, `..._rejected`, `tournament.player_names_set` and `media.suspected_illegal_set_aside`) are all in `ADMIN_ACTION_LOG_CHILD_SAFETY_ACTIONS`, so the admin action log hides them from a reader who is not vetted, including that reader's own rows. A spec fails if an action the service writes is missing from that list. `USER_DOB_VIEWED` is unchanged.
- `accountName` is the account's name **as the holder typed it**. It is returned by the age-proof **detail** route only, to let the reviewer compare it with the document. It is not in the list, the entry-players routes, any other admin route, or any manager, guardian, player or public route, and it is never copied into an audit note.

### Any legal document is accepted as age proof (founder decision, 2026-12-06)

A passport, a birth certificate, a school ID or any other legal document that shows the person's name and date of birth is accepted. There is **no document-type field and no list of types**. `not_a_document` stays as a rejection reason, and any text that tells a player what to upload says this.

### Age-proof files are never scanned (founder decision, 2026-12-06)

Age-proof files are **never scanned automatically**, at launch or after: no IWF, no Hive, no other vendor. There is no scan hook, vendor call or queue for them, and the `tournament-age-proof/` prefix must not be put in any future detection job. A reviewer who sees something that looks like illegal imagery sets it aside by hand.

### A suspected-illegal age proof (B-206 extended, TRN-3D1)

`POST /admin/tournaments/age-proofs/:playerId/suspected-illegal` `{ reason }` (moderator, admin, superadmin, vetted only). The reason is required, 1 to 500 characters, admin-only, and never written to an audit note. Allowed only from `submitted` (409 otherwise). In one transaction: the proof moves to `rejected` with reason code `other` (the same generic sentence as any rejection); a `SuspectedIllegalMedia` record is created through `SuspectedIllegalMediaService.setAsideTournamentAgeProof` with `kind: 'tournament_age_proof'`, `mediaId` = the document id (registration id and file id), `postId` null, `uploaderId` = the player's user id and `objectKey` = the private key; and one audit row `media.suspected_illegal_set_aside` (target `tournament_player`) is written. **The file is not deleted**: every delete path for the prefix defers while the record is `set_aside` or inside `preserveUntil` (see Age-proof storage). The player and guardian get only the generic rejection: no extra notice, no account hold, no mention of imagery, nothing to the manager. The existing suspected-illegal list, detail (signed link from `objectKey`), filed and not-filed routes work on these records unchanged.

### The guardian withdraw page (TRN-3D1)

`GET /public/tournament-consent/withdraw?token=` reads what the withdraw page needs and changes nothing. Same throttle as the consent read route, `Cache-Control: no-store`. It returns only `tournamentName`, `teamName`, `playerName` (the public name) and `consent: 'given'`. The same 404 answers an unknown, used, replaced or dead link. **Open point:** the withdraw `POST` is unchanged and clears the withdraw hash, so after a withdrawal the link is dead and answers the same 404; the page cannot say "already withdrawn" without changing the POST. The consent email says "Decline", the same word as the page button.

### No way to fix a wrong date of birth here

There is none. A reviewer who sees a date that does not match rejects with `dob_mismatch`; the player is told to use the Contact Us page. A correction later does not undo an earlier approval.

### Not in this phase

Fixtures, results, team sheets, the state of a stage, kick-off, and any stub for them (phases 4 and 5). Web screens and Figma frames for players, consent and review (TRN-3B and TRN-3C). Email notices to the organiser when a player is removed (in-app notices only). Tournament registrations in a person's own data export.

## Matches, team sheets and results (TRN-4A, Decision Log #798)

API only (no web, no Figma code yet: TRN-4D). Migration `20261209090000_add_tournament_matches`. Tables `TournamentMatch`, `TournamentMatchPlayer` (a team sheet row) and `TournamentMatchGoal`, plus three optional columns on `Tournament`: `teamSheetMax`, `teamSheetClosesMinutesBefore`, `disputeWindowHours` (all null by default, which means "no limit", "never closes" and "managers cannot dispute"; a superadmin sets them on `PATCH admin/tournaments/:id`). String columns, no Postgres enums, no backfill. **A match is its own record.** It does not reuse, extend or touch the grassroots `Fixture` or `Competition*` tables. Nothing here names a country, place, age band, number of teams or groups, match length or points system.

### The Tournament Coordinator role

`tournament_coordinator` is a staff role (Decision Log #798, founder-decided). A fifth role, **`admin`** (founder-decided 2026-12-06, separate from `superadmin`), ranks next to the superadmin and above every other role: it does the same match work and contact reveal as the coordinator, and also sets the three tournament settings, starts a tournament, reopens a match, manages editor, moderator and coordinator staff accounts (not admin or superadmin accounts) and reaches users, age proofs, media review and the rest of the admin console. One rule (`roleMeetsGate`) lets an admin through every gate that names `superadmin`, except a route marked `@SuperadminOnly()` (today only recording child-safety vetting), and the staff service refuses an admin who tries to create, promote to, change, deactivate or reset the two-factor of an admin or superadmin account (403 `superadmin_only`; only a superadmin manages them: TRN-4A2, Decision Log #803). The child-safety vetting check is per person, so an unvetted admin is still refused an age proof. Unlike the coordinator, the admin sees a tournament with its organiser, creator and decision note. It is in `ADMIN_USER_ROLES`, with its own wording in `ADMIN_ROLE_EMAIL_DETAILS`, so a superadmin can invite, change and list it like any other role (changing it is logged as `admin_user.role_changed`). **Access is deny by default.** `AdminRolesGuard` lets a route with no named role through to every admin, so every admin route that named no role was given the three established roles (`editor`, `moderator`, `superadmin`): the action-log read, the dashboard, search and the contest admin routes. Only the self-service routes (own password, own profile, own two-factor) stay open to every admin, with the same two-factor, password and session rules for everyone. `src/modules/admin-staff-roles/admin-role-matrix.spec.ts` walks every controller in the API and fails if the coordinator can reach any route that is not listed in it.

The coordinator can reach exactly:

- Everything under `admin/tournaments/:id/matches` (below), except `reopen`, which is for the admin and superadmin only.
- Three **read-only** routes that already existed, so the coordinator can pick a tournament and see which teams are approved: `GET admin/tournaments`, `GET admin/tournaments/:id` and `GET admin/tournaments/:id/entries`. For the coordinator these omit the organiser's name and username, the admin who created the tournament and the decision note.
- The self-service routes above.

It cannot reach any user, age-proof, player-contact, date-of-birth, media-review, report, guardian, moderation, contest or staff route. A coordinator gets the role refusal (403) on the age-proof routes, the same status an unvetted moderator gets there. **A tournament coordinator never sees a date of birth, an age-proof file or its decision, a guardian phone, a guardian address or an account name, and sees an emergency contact only through the logged match-day reveal below.** Players are shown by username only (`resolvePublicName`).

Coordinators see all tournaments. **Per-tournament assignment is not built.**

### Emergency contact reveal (match-day injury, founder-decided 2026-12-06)

`POST admin/tournaments/:id/matches/:matchId/players/:playerId/emergency-contact`, body `{ "reason": "..." }` (5 to 300 characters, required). Coordinator, admin and superadmin only (an editor and a moderator are refused). It is the **only** way a coordinator reaches a person's contact detail, and the only detail it reaches: the emergency contact's name, relationship and phone, with the player's username. It never returns a guardian phone, a date of birth, an age proof, an email or an account name. Rules:

- The player must be **named on this match's team sheet** and **cleared right now**; the match must not be cancelled; the tournament must be open or running. Anything else is the same plain 404 (a coordinator cannot probe other players), or a 409 once the tournament is closed. **A finished tournament answers a plain 404 `tournament_match_contact_not_held` ("No emergency contact is held for this player.")**: the contact is released when the tournament is finished (TRN-4F1, DEFAULT), so there is nothing to show; it reads no contact field.
- The reason is required and written to the admin action log (`tournament.match_contact_revealed`, target `tournament_match`, notes `player=<id> reason=<reason>`) **before** anything is shown: if the row cannot be written, nothing is shown. The row never holds the contact detail or a name. A superadmin can read it in the action log.
- **A refused attempt is logged too** (founder-decided 2026-12-23): `tournament.match_contact_refused`, same target, notes `player=<id> refused=<code> reason=<reason>`, never the contact or a name. The codes are the ones the answer carries, with one addition: a player on the sheet who is not cleared gets the `tournament_match_player_not_found` answer and the row says `tournament_match_player_not_cleared`. This covers every refusal the reveal itself makes; a request stopped before it (signed out, a role that may not ask, or a reason outside 5 to 300 characters) does not reach it and writes no row. The match history leaves these rows out, as it does the revealed ones. The match page draws the button only for a cleared player on the sheet, in a match that is not cancelled, in an open or running tournament.
- The response is `Cache-Control: no-store`.
- A team sheet is therefore needed for a reveal: if a team has not named its sheet, a coordinator can set it (`PUT .../team-sheet/:entryId`).
- A limit on how often one person may ask, and a notice to the guardian that the contact was used, were considered and **not wanted** (founder, 2026-12-06). The log is the control.

### The paper process, in two sentences

Officials and referees keep the paper match sheets and have no accounts; they collate the results. A coordinator reads the collated sheet and enters (and later corrects) each result here, and a team's organiser can only read their own fixtures, name their team sheet, and report a problem.

### The match state machine

One pure module, `tournament-match-state.ts`, with a spec that walks the whole table (`tournament-match-state.spec.ts`). No route re-implements it.

| Action | From | To | Who |
|---|---|---|---|
| postpone | scheduled | postponed | coordinator, superadmin (an admin acts as a superadmin) |
| cancel | scheduled, postponed | cancelled | coordinator, superadmin |
| reschedule (a new time) | postponed | scheduled | coordinator, superadmin |
| enter result | scheduled | result_entered | coordinator, superadmin |
| correct result | result_entered | result_entered | coordinator, superadmin (logged with old and new scores) |
| dispute | result_entered | disputed | the team's organiser, once, inside the window |
| resolve (with a corrected or the same result) | disputed | result_entered | coordinator, superadmin |
| confirm | result_entered | confirmed | coordinator, superadmin |
| confirm after review | disputed | confirmed | coordinator, superadmin |
| reopen result | confirmed | result_entered | admin or superadmin |
| reopen cancelled | cancelled | scheduled | admin or superadmin |

A postponed match cannot take a result (reschedule it first). A confirmed match is never edited in place. A match may be written only while its tournament is `open` or `running`; `POST admin/tournaments/:id/start` moves an open tournament to `running`. Every write is one transaction holding the tournament lock, with the admin action log row in the same transaction, and a status change is a guarded update on the status.

### The one result rule (`tournament-match-result.ts`)

Both sides must be set. Scores are whole numbers from 0 to 99 (a typo guard). A drawn match needs penalties only when `mustHaveWinner` is true on the match (TRN-4B sets it for every knockout match): then the penalties are required and cannot be level. When it is false, penalties are refused. The winner is computed from the scores and penalties and never accepted from a client. A `walkover` result names one of the two sides as winner and stores the scores as null. Scorers are optional: a result is valid with a score alone. If goals are named, their count must not exceed the score, and a scorer's own side must be the credited side (an own goal is credited to the side that benefits); a scorer must be on that side's team sheet when one exists, otherwise cleared now.

### Who may do what

| | Coordinator | Superadmin | Team organiser (manager) | Public |
|---|---|---|---|---|
| Create, edit, postpone, cancel, reschedule a match | yes | yes | no | no |
| Enter, correct, confirm, resolve a result | yes | yes | no | no |
| Publish and unpublish (one match, or a whole stage) | yes | yes | no | no |
| Reopen a confirmed or cancelled match | no | yes | no | no |
| Set the three tournament settings | no | yes | no | no |
| Name a team sheet | either side, any time the tournament is open or running and the match has no result | same | own side only, until the closing time | no |
| Report a problem with a result (dispute) | no | no | yes, once, inside the window | no |
| Read | everything, with staff words | everything | own team's published matches | published matches only |

- **Coordinator and superadmin routes** (`admin/tournaments/:id/matches`): `POST` (create), `GET` (list, with a count of disputed matches), `POST publish` (a whole stage), `GET :matchId`, `PATCH :matchId`, `POST :matchId/postpone | cancel | reschedule | result | confirm | resolve-dispute | publish | unpublish | reopen`, and `PUT :matchId/team-sheet/:entryId`. Audit actions are `tournament.match_created | updated | postponed | cancelled | result_entered | result_corrected | confirmed | dispute_resolved | published | reopened | team_sheet_set`, target type `tournament_match`. A cancel note is kept for staff and is never copied into the audit log.
- **Manager routes** (`teams/:teamId/tournament-entries/:entryId/matches`): list the entry's published matches, `GET` and `PUT :matchId/team-sheet`, `POST :matchId/dispute` (a note of up to 300 characters). The caller must be the team's own organiser and, to write, an active adult account (`GuardianConsentGuard`); everyone else gets a plain 404. A manager never sees the other team's sheet.
- **Public routes** (`GET /public/tournaments/:id/matches`, `/:matchId`): published matches of a tournament that is open, running or finished; a draft, cancelled or unpublished match is not there. The public words are `scheduled`, `postponed`, `cancelled` and `finished`: result entered, confirmed and disputed all read `finished`, so the word "disputed" never leaves staff. Team sheets and scorers (usernames only, cleared players only) appear **only when the tournament shows player names and the match has a result**. A scorer who is no longer cleared is left out (the goal still counts in the score).
- Never returned to a manager or the public: any admin id or name, the result-entered-by or confirmed-by admin, a dispute or resolution note, the other manager's name, an entry id, a user id.

### The team sheet

Optional. Only `cleared` players (computed on read, TRN-3A) can be named, so clearance changing after the sheet is saved is respected at once. A sheet replaces the whole side's list. Shirt numbers are unique on a side and 1 to 99. `teamSheetMax` caps the number of players; `teamSheetClosesMinutesBefore` closes the manager's saving that many minutes before kick-off (a coordinator may still save). Once a match has a result, or is cancelled, the sheet cannot change.

### Disputes

With `disputeWindowHours` unset, a manager cannot dispute. Otherwise a manager may dispute a `result_entered` match once, until that many hours after the result was entered. The organiser of the other team is not told. Both organisers get an in-app notice (`tournament_match_result`: the tournament, the two teams, the result type, the scores and penalties, nothing else) when a result is entered or corrected.

### What happens to a team or an account that is in a match

Deleting a team that is in any match is refused (409). An entry in a match that is not cancelled cannot be withdrawn, and is left alone when a dormant team is reclaimed. When a player's account is anonymised, their team sheet rows are deleted and the goals credited to them keep their row with the player set to null, so the score does not change.

### Retention

Matches, sheets and goals are kept for the life of the tournament. Nothing is deleted when a result is entered, corrected, confirmed or reopened.

### Not in this phase

Web and admin screens (TRN-4D, from the TRN-4C frames). Fixture generation, standings and progression are built (TRN-4B, below). **Per-tournament coordinator assignment** (every coordinator sees every tournament). Email for match notices (in-app only). (A route that sets a tournament `finished` is built: TRN-4F1, below.)

## Fixtures, standings and progression (TRN-4B, Decision Log #805)

API only (no web: TRN-4D). Migration `20261210090000_add_tournament_fixtures_standings`: thirteen nullable settings columns on `TournamentStage`, `Tournament.excludeWithdrawnFromTables`, `tieNumber` and `leg` on `TournamentMatch`, and two small derived tables, `TournamentStandingOrder` and `TournamentStageAdvance` (no names, no personal data; they go with their stage, area or entry). String and integer columns, no Postgres enums, additive. **TRN-4A's state machine and result rule are unchanged**: this phase writes matches the TRN-4A routes already know, and gives them one optional extra fact (the first leg's goals, for a two-legged tie).

**Nothing about a tournament's shape is a rule.** No country, place, age band, number of teams, groups or qualifiers, group size, points system or tie-break order is written into the code. They are the stage's settings, set by a superadmin; a null means the default in `tournament-stage.constants.ts`, the only file where such a number may appear. `tournament-no-literal-counts.spec.ts` fails if a literal 3, 4, 5 or 20 turns up as a count or a points value in the TRN-4B files.

### The stage settings (all DEFAULT: the founder may veto any of them)

Set with `PATCH admin/tournaments/:id/stages/:stageId` by a **superadmin** (the `admin` role passes as a superadmin; an editor still renames, re-scopes and re-orders a stage in a draft, but is refused with 403 on any setting). Sending `null` clears a setting back to its default. A setting can be changed in any tournament that is not finished or cancelled (the stage's name, scope, format and position stay draft-only, as in TRN-2A). `excludeWithdrawnFromTables` is a superadmin's setting on `PATCH admin/tournaments/:id`.

| Setting | Default when null | Meaning |
|---|---|---|
| `groupCount` | none | groups-then-knockout: how many groups. If null, `groupSize` decides. |
| `groupSize` | 4 | If both are null: groups as close to this size as possible, the remainder spread over the groups. |
| `qualifiersPerGroup` | 2 | How many of each group go into the knockout. |
| `bestRunnersUp` | 0 | How many of the best teams from the **next** place across the groups also go through, compared by the standings rules over their own group results. |
| `qualifiersPerArea` | 1 | Round robin and knockout: how many from an area go on. A knockout passes on at most two (its champion and the beaten finalist). |
| `legs` | 1 | 1 or 2. Round robin: every pair meets once or twice. Knockout: a tie is one match or two, decided on aggregate. |
| `pointsWin`, `pointsDraw`, `pointsLoss` | 3, 1, 0 | Points in a table. |
| `tieBreakers` | goal_difference, goals_for, head_to_head_points, head_to_head_goal_difference, wins, fewest_goals_against | Codes in order, after points. An unknown code is refused. |
| `walkoverScore` | 3 | A walkover is counted in a table as this many goals to none for the winner. Only the number is stored. |
| `matchLengthMinutes` | none | Informational, shown to managers; never used in a calculation. |
| `seedingMode` | `random` | `random` (a stored seed), `by_entry_order` (the order entries were approved), `manual` (pairings supplied). |

Group, qualifier and best-runners-up settings are refused on a stage that has no groups (400 `stage_setting_not_for_format`). The ones that decide the **shape of the fixtures** (`groupCount`, `groupSize`, `qualifiersPerGroup`, `bestRunnersUp`, `qualifiersPerArea`, `legs`, `seedingMode`) cannot change once the stage has a match that is not cancelled (409 `stage_settings_locked_by_fixtures`: replace the fixtures first), and the three that decide who goes through cannot change once teams have been advanced (409 `stage_settings_locked_by_progression`). Points, tie-breaks and the walkover score can change at any time, because a table is computed on read; the change is in the audit log.

### Generating fixtures

`POST admin/tournaments/:id/stages/:stageId/generate` with `{ areaId?, preview?, seed?, replace?, pairings? }`. Coordinator, admin and superadmin. `POST .../generate-all` does every area of a per-area stage and reports each area's result (an area that cannot be made is reported and skipped). `preview: true` returns exactly what would be created and writes nothing, not even an audit row.

- **Who takes part.** A per-area stage: the `approved` entries of the area, in the order they were approved. An overall stage: the entries the stage before it passed on (best places first); a first stage that is overall takes every approved entry. Fewer than two eligible teams is a plain 409 that says how many there are; nothing is invented. An overall stage whose predecessor has not been progressed is a 409 telling the coordinator to apply that progression first.
- **Round robin.** The circle method: every pair once (twice with two legs), a team plays once per round, a bye round for an odd field. Rounds are labelled "Round 1", "Round 2", and so on.
- **Knockout.** Single elimination. A field that is not a power of two gets byes in round 1 for the highest seeds; the number of byes and rounds is computed. Later rounds are created with **waiting slots**, text such as `winner of match 3` (`winner of tie 3` with two legs), written by `formatSlot` and read back by `parseSlot` in `tournament-fixture.constants.ts`, so the generator and progression can never disagree on the spelling. Every knockout match has `mustHaveWinner = true`. Rounds are named from the end: Final, Semi-final, Quarter-final, then "Round of N" with N taken from the bracket's size.
- **Groups, then knockout.** Entries are dealt into groups (`groupCount`; else the number of groups that makes them closest to `groupSize`; else groups of the default size, the remainder spread). Group matches are a round robin each, labelled "Group A", "Group B", and so on; the knockout then has `qualifiersPerGroup` per group plus `bestRunnersUp`, with byes if that is not a power of two, and its sides are waiting slots such as `Group A, 1st` and `Best 2nd place, no. 1`. If the settings cannot work (more qualifiers than the smallest group has, more runners-up than there are groups, fewer than two qualifiers) it refuses in plain words and writes nothing.
- **Seeding.** `random` draws with a seed: the seed is returned and written into the audit note (`seed=...`), and passing the same `seed` reproduces the draw exactly. `by_entry_order` seeds by approval order. `manual` takes `pairings: [{ homeEntryId, awayEntryId }]` in bracket order for a knockout and checks them (two different, eligible teams each, none twice, the right number).
- **What it writes.** Matches with `status = scheduled`, **unpublished** (`publishedAt` null) and with no time, numbered within the stage, in one transaction with the audit row `tournament.fixtures_generated` (notes: stage, area, entries, matches, seed, replace; no names). A coordinator publishes them with the TRN-4A route.
- **Running it twice.** A second call is refused (409 `fixtures_exist`, with the count) unless `replace: true`. Replace deletes that stage-area's matches **only when none has a result, a team sheet or a dispute**; otherwise it is refused with the number of matches that block it (409 `fixtures_replace_blocked`), and nothing is deleted. It is also refused once teams have been advanced from that stage-area. Nothing that has a result is ever deleted.

### Scheduling

`POST admin/tournaments/:id/matches/schedule` with `{ stageId, areaId?, startsAt, intervalMinutes, venueName?, venues?, slotsPerVenue?, preview? }`. `startsAt` is a local wall time with **no offset** (`2027-03-14T10:00`), read in the tournament's own `timezone` and stored in UTC (a time that does not exist, such as 30 February, is refused). It gives the stage-area's unscheduled matches a time one interval apart, round robin across the venues given, `slotsPerVenue` at a time (default 1), in round, leg and match-number order, and **never puts a team in two matches within one interval of each other**, counting the team's other timed matches in the tournament. A match it cannot place is returned in `unplaced`, never forced. A match that already has a time is left alone, and every match stays editable by hand. The match length setting is not used: a slot is as long as the interval. Audit `tournament.fixtures_scheduled`.

### Standings

Computed on read, never stored (the same style as the clearance check). `GET /public/tournaments/:id/stages/:stageId/standings?areaId=&group=&limit=&cursor=` and the same under `/admin/tournaments/...` (coordinator, admin, superadmin), which also shows the unresolved ties. A knockout stage has no table (409; read its bracket).

- **What counts.** A match with status `result_entered` or `confirmed` and result type `played` or `walkover`. A `disputed`, `cancelled`, `postponed` or `scheduled` match is left out. A walkover is a win for its winner by `walkoverScore` goals to none.
- **Columns.** Played, won, drawn, lost, goals for and against, goal difference, points (from the stage's own points), form (the last results as W, D or L, capped at a constant), position.
- **Tie-breaks.** Points first, then the stage's `tieBreakers` in order. The head-to-head codes use a mini table of **only the tied teams**; when a tie breaks into smaller ties, each smaller tie starts again from the first code. Teams still level after every code **share a position and are returned with `tiedUnresolved: true`**, in the order of their names for reading only; the system never picks one. In a groups stage the best-runners-up table is ranked the same way, without head-to-head (those teams never met).
- **A manual order.** The lots are drawn **on paper and typed in here**: `PUT admin/tournaments/:id/stages/:stageId/standings-order` with `{ areaId?, group?, entryIds: [...] }` in the order they were drawn. It is accepted only for a tie that exists right now and is exactly those teams (409 `standings_order_not_tied` otherwise). It orders that tie and nothing else; if a result later changes and the tie is gone, the stored order is ignored. Audit `tournament.standings_order_set` (counts only). The best runners-up table is addressed with `group: "Best runners-up"`.
- **A team that withdraws.** Its remaining matches are walkovers or cancelled by a coordinator through the TRN-4A result route (no new route). A withdrawn entry stays in a table with its played results, unless `Tournament.excludeWithdrawnFromTables` is true (default false).
- **Public.** Team name, area and numbers only (no entry id, no username, no admin data), counting **published matches only** so an unpublished result is never readable through a total; a team appears once one of its matches is published. A tournament that is not open, running or finished answers like one that does not exist. Same rate limit as the other public tournament reads; rows are paged with `limit` and `cursor`.

### Progression

`POST admin/tournaments/:id/stages/:stageId/progression` with `{ areaId?, preview: true | false }` (the flag is required: there is no default that applies). Coordinator, admin, superadmin. **It is a button, never automatic.** Allowed only when every match of the stage-area is `confirmed` or `cancelled` (for a groups-then-knockout stage, every **group** match: its own knockout is still to be played), none is `disputed`, and no tie is unresolved **in a place that decides who goes through** (a tie further down the table does not block; a manual order resolves one). Each refusal is a plain 409 with a code (`progression_not_confirmed`, `progression_disputed`, `progression_tie_unresolved`, `progression_no_matches`, `progression_final_not_decided`, `progression_already_applied`).

- **Who goes through.** Groups then knockout: `qualifiersPerGroup` of every group plus the best `bestRunnersUp`. Round robin: the top `qualifiersPerArea`. Knockout: the winner of the final (and the beaten finalist when the stage asks for two).
- **What applying does.** Records each advancing entry in `TournamentStageAdvance` (unique per stage and entry), fills the stage's own waiting slots (`Group A, 1st`, `Best 2nd place, no. 1`), moves the stage to `running`, and for a round-robin stage to `finished` once every area that has matches has been progressed. A knockout (and the knockout of a groups stage) finishes when its final is confirmed. A superadmin can still set a stage's status by hand. It does **not** generate the next stage: the coordinator presses Generate when ready. Audit `tournament.progression_applied` (counts only).
- **Applying twice is refused**, so nothing is advanced twice. There is no route to undo an applied progression (see "Not in this phase"); a group or round-robin result cannot be reopened once its stage has been progressed (409 `progression_applied`).

### Results move a knockout on

Added to the TRN-4A result, confirm and reopen routes, **inside the same transaction**, without changing the state machine: when the last leg of a tie is confirmed, its winner is written into the next round's waiting slot (a slot that has already been filled is no longer waiting, so doing it twice changes nothing). With two legs the **aggregate** decides; if it is level, the penalties on the second leg decide (the result rule asks for them exactly then); the second leg cannot be entered before the first has a result. A walkover counts as `walkoverScore` goals to none. Reopening a confirmed result takes the winner back out and restores the waiting text, **provided the next match has no result yet**; if it has one the reopen is refused with a plain message naming that match (409 `dependent_has_result`). A tie that is level with no penalties cannot be confirmed (409 `tie_level`). The stage moves `pending` to `running` when its first result is entered.

### The public bracket

`GET /public/tournaments/:id/stages/:stageId/bracket?areaId=` returns the knockout rounds in order, each with its ties and their **published** legs (a side that is not decided yet shows its slot text), so the web can draw it without computing anything. A tie's `winner` (`home` or `away` of its first leg) is given only when every leg of it is published and confirmed: an unpublished leg is never counted. A round-robin stage has no bracket (409).

### Not in this phase (TRN-4B)

Third-place play-offs, away-goals rules, extra time and replays, referee assignment, live scores, photos, and tournament-wide statistics such as top scorers. A route to undo an applied progression. Per-leg publishing rules beyond the TRN-4A publish routes. The web and admin screens (TRN-4D).

## Finishing a tournament (TRN-4F1, Decision Log #808)

**Founder decision (2026-12-07):** only a superadmin and an admin can press a "Finish tournament" button. A tournament never finishes automatically, as a safety measure. `finished` is written by one place only: `AdminTournamentsService.finish`, called by `POST admin/tournaments/:id/finish` and by nothing else (`tournament-finished-only-one-writer.spec.ts` fails if any other code path writes `status: 'finished'` on a tournament, in code, SQL, a script or a migration).

**Schema.** `Tournament.finishedAt` (nullable timestamp) and `Tournament.finishedByAdminId` (nullable, to `AdminUser`, `Restrict`: an admin is deactivated, never deleted). Migration `20261211090000_add_tournament_finished`, additive, no enum, no backfill. Both are null until a finish. The admin tournament read returns both (the admin id is hidden from a coordinator, like the creator); the public read returns neither.

**Check** (`GET admin/tournaments/:id/finish-check`, admin and superadmin): changes nothing, writes nothing. Returns `{ canFinish, status, counts: { scheduled, postponed, resultEntered, disputed, confirmed, cancelled }, blockers: [{ code, message, count? }], openMatches, needsAcknowledgement }`. `canFinish` is true when the finish route would succeed if it were sent `acknowledgeOpenMatches: true`; `blockers` holds what refuses it whatever is acknowledged (not running, disputed matches); `needsAcknowledgement` is true when `openMatches` (scheduled, postponed and result-entered) is above zero. The same pure function (`assessFinish`) serves the check and the route, so the button and the action cannot disagree.

**Finish** (`POST admin/tournaments/:id/finish`, body `{ acknowledgeOpenMatches?: boolean }`, admin and superadmin; an editor, a moderator and a tournament coordinator get the role 403). One transaction under the tournament lock, with a guarded `updateMany` on `status = 'running'`:

- Only a **running** tournament; any other status is a plain 409 `tournament_not_running` (a draft, open, finished or cancelled tournament cannot be finished).
- A **disputed** match refuses, even with the acknowledgement: 409 `tournament_disputed_matches`, the message names the count.
- A **scheduled, postponed or result-entered** match refuses with 409 `tournament_open_matches` (the counts in the message and the body) unless `acknowledgeOpenMatches` is `true`. With it, those matches are **left exactly as they are** (not cancelled, not confirmed). DEFAULT (the founder may veto it).
- Sets `status = finished`, `finishedAt`, `finishedByAdminId`, and every stage that is not already finished to `finished`.
- **DEFAULT (founder-veto-able): contact release.** Guardians are told the emergency contact is "kept for this tournament only", so in the same transaction every player of every entry is released exactly as TRN-3D1 does on a cancel (`releaseTournamentPlayers`, one `updateMany`, not a loop): emergency name, relationship and phone, guardian phone and both consent links go, the age-proof key goes once its file is deleted, a proof still waiting goes back to "none", and the files are deleted after the commit, honouring a B-206 set-aside hold. The consent status, the consent timestamps and a decided proof's outcome stay. Entries are not withdrawn (this is not a cancel). One line to change: drop the `releaseTournamentPlayers` call in `finish`.
- Because the contact is gone, **clearance does not ask for a contact on a finished tournament** (`evaluateClearance` and `clearedPlayerWhere`): without that, every player would leave the public squad, the public team sheets and the scorers the moment a tournament finished. Everything else clearance checks (consent given and not withdrawn, an approved age proof, age, the roster place, an active account) still holds.
- One `tournament.finished` audit row: counts only (`from=running scheduled=.. postponed=.. resultEntered=.. disputed=.. confirmed=.. cancelled=.. acknowledgedOpenMatches=.. playersReleased=..`), no name.

**After a finish.** Every match write refuses with a plain 409 `tournament_matches_closed`, message "This tournament is finished.", `tournamentStatus: 'finished'`, for every role: create, edit, postpone, cancel, reschedule, result (enter or correct), confirm, resolve-dispute, publish and unpublish (one match or a stage), the staff team sheet, the manager's team sheet and dispute, generate fixtures (preview too), generate every area, schedule, progression and the standings order. **The one exception is the existing match reopen** (admin and superadmin, audited as `tournament.match_reopened`), which still works on a finished tournament. Read routes are unchanged, and the public squad, matches, match page, table and bracket still answer for a finished tournament (`tournament-finished-public.spec.ts`).

**Not built:** reopening a finished tournament (there is no route back to `running`), finishing automatically (no job, no listener, no "last match confirmed" rule), and a notice to organisers when a tournament finishes. Open for the founder: a reopened match in a finished tournament cannot then be corrected or confirmed (those writes are refused), and reopening a confirmed knockout result sets its stage back to `running` while the tournament stays `finished`; see `docs/trn-4f1-report.md`.

## For later phases

A change to `startDate` or `maxAgeYears` takes effect at once, because clearance is computed on read (TRN-3A). Phase 4 must use `findCleared()` for team sheets and not read the prefilter alone.
