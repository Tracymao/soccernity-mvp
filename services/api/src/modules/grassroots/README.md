# grassroots module

Build target: **Sprint 5** — Section 4.5 of the MVP Build Plan (Grassroots
Records Service). Built by `sprint-5/grassroots-records-service`
(backend-api, 2026-09-08), ahead of the rest of Sprint 5 by founder
decision — the same call the backend `admin` module (Decision Log #54) and
the Contest data model (Decision Log #218) got.

Backs the Figma design in
`docs/sprint-5-grassroots-record-keeping-screens-report.md` (Decision Log
#253). Resolves **Decision Log #254** (no status-transition endpoint) and
**Decision Log #255** (no permission model + Result race).

The original `sprint-5/grassroots-records-service` PR had **zero
`schema.prisma` diff**. The follow-up `sprint-5/grassroots-opponent-name`
(backend-api, 2026-09-08) adds exactly one nullable column,
`Fixture.opponentName` (migration
`20260908143301_add_fixture_opponent_name` — a single additive
`ALTER TABLE "Fixture" ADD COLUMN "opponentName" TEXT;`) — see
["Free-text opponent name"](#free-text-opponent-name-decision-log-256)
below. The permission model is still enforced entirely by joining through
`teamA`/`teamB.createdById`; the status machine still uses the existing
`Fixture.status` string (`scheduled | live | full_time`).

`User` / `Guardian` safeguarding fields are untouched — only `Fixture`
changes (confirmed by schema diff).

### Team-organiser flag (`backend/team-organiser-flag`)

A second follow-up, `backend/team-organiser-flag` (backend-api), adds one
more genuine schema addition — **`User.isTeamOrganiser Boolean
@default(false)`** (migration `20260916190058_add_user_is_team_organiser`),
flagged the same way `Fixture.opponentName` was: beyond Section 3's literal
`User` field list, so a real Decision Log candidate, not a silent change.

**Deliberately separate from `User.role`** (`fan | player | admin`, still
unenforced anywhere in this codebase — checked via grep before this PR, no
route reads it as an authorization check). `isTeamOrganiser` does not touch
or repurpose `role`; it is a single-purpose flag for one thing only: "has
this user ever registered a Grassroots team."

**Set exactly once — inside the same `$transaction` as a successful `POST
/teams`** (`GrassrootsService.createTeam`, which is now wrapped in an
interactive transaction: `tx.grassrootsTeam.create` then
`tx.user.update({ where: { id: userId }, data: { isTeamOrganiser: true } })`).
Never settable any other way, never unset — registering a second team is a
no-op on an already-`true` flag (proven in `test/grassroots.e2e-spec.ts`),
and there is no team-deletion endpoint anyway.

**Read on `GET /users/:id`** (`UsersService.OWN_PROFILE_SELECT`/`OwnProfile`)
— no new endpoint, `apps/web` reads it off the same profile call it already
makes. This is a **UI-visibility convenience, never a trust boundary**:
every Grassroots write endpoint still enforces its own real
per-team/per-fixture organiser check server-side (Decision Log #255)
regardless of what this flag says — `apps/web`'s
`pages/grassroots/organiser.ts` (`fetchIsTeamOrganiser`) says so explicitly
in its own comment.

**Frontend gating** (`apps/web`, same branch): browsing (team list, fixture
list, results) stays visible to every logged-in user regardless of the
flag. Create/manage actions are gated on it:

- `GrassrootsTeamPage.tsx` — the "Schedule a fixture" toolbar/empty-state
  CTA and per-fixture "Manage" links now require `isOrganiser &&
  isTeamOrganiser` (`canManage`), not just the pre-existing per-team
  `team.createdById === myId` check. The two signals are almost always in
  lockstep (the flag flips in the same transaction that creates the
  team), so this is mostly defense-in-depth here.
- `GrassrootsScheduleFixturePage.tsx` — the same AND added to its
  `not-organiser` gate. Same defense-in-depth note as above.
- `GrassrootsFixturePage.tsx` — the **meaningful** new gating. This page's
  own header comment has always disclosed that `GET /fixtures/:id` returns
  no `createdById`, so it could not client-side guard *who* the fixture's
  manager is at all — it rendered the manage UI (Start match / Log the
  result / End match & save result) for any signed-in user and relied
  entirely on the server's 403. It now also checks the caller's own
  `isTeamOrganiser` (a real, narrower signal than "signed in") and shows a
  plain read-only note instead of live buttons when false. The per-fixture
  gap is still real and still server-enforced either way — this narrows
  who sees action buttons at all, it doesn't close the gap completely (a
  real organiser of some *other* team than either side of this fixture
  still gets the server's own 403 on submit).

**Verification, all re-measured directly, not estimated**: `services/api`
mocked suite 83 suites / 1097 → 1099 tests, 0 failures (2 new —
`grassroots.service.spec.ts`'s "flips User.isTeamOrganiser..." test,
`users.service.spec.ts`'s "includes isTeamOrganiser..." test). e2e suite
(real Postgres/Redis via `docker compose up -d`, `npm run test:e2e`) —
`test/grassroots.e2e-spec.ts` alone re-run standalone at 21/21 tests, 0
failures, including two new cases: a real create-team-then-read round trip
proving the flag flips true in Postgres and is visible on `GET /users/:id`
with the *same* access token (no re-login), and a second-registration
case proving it stays `true`, never toggled back. The **full** e2e suite
was then re-run as a whole-repo regression check: **19 suites / 183 → 185
tests, 0 failures** (the same 2 new tests; no other suite changed). `nest
build` + `npm run lint` + `npx tsc --noEmit` all clean, both workspaces.
`apps/web`: `npx tsc --noEmit` / `npm run lint` / `npm run build` all
clean; vitest 44 suites / 340 → 345 tests, 0 failures (5 new: 3 in
`GrassrootsFixturePage.test.tsx`, 1 in `GrassrootsTeamPage.test.tsx`, 1 in
`GrassrootsScheduleFixturePage.test.tsx`) — plus `UserProfile`'s now
-required `isTeamOrganiser` field fixed in five unrelated fixture objects
(`Header.test.tsx`, `BanterPage.test.tsx`, `PrivacySettingsPage.test.tsx`,
`EditProfileModal.test.tsx`, `ProfilePage.test.tsx`) that constructed the
type directly.

Manual trace, per this PR's own brief — stated plainly, not overclaimed
(no real browser/Playwright is available in this environment, the same
disclosed ceiling every prior `apps/web` PR in this project states):
proven end to end via two layers, not a live click-through. Backend:
`test/grassroots.e2e-spec.ts`'s new case above drives the real sequence
— `GET /users/:id` (isTeamOrganiser: false) → `POST /teams` → the SAME
access token's `GET /users/:id` (isTeamOrganiser: true) — against real
Postgres via NestJS's own HTTP pipeline (supertest against the real,
unmocked app, the same rigor a live dev server would give). Frontend:
`GrassrootsTeamPage.test.tsx`'s two organiser-affordance tests are the
same trace at the component level — a fresh mount with
`isTeamOrganiser: false` (the "does NOT show..." test) shows no manage
UI even for the team's own `createdById`, and a fresh mount with
`isTeamOrganiser: true` (the "shows the organiser..." test) shows it —
proving the manage UI is driven by a fresh `GET /users/:id` fetch on
every mount, not a stale/cached value, so navigating from the
register-team confirmation to the real team page picks up the flag with
no re-login or token refresh needed.

---

## Endpoints

All 7 Section 4.5 endpoints plus one addition (`PATCH /fixtures/:id/status`,
Decision Log #254):

| Method & path | Guards | Purpose |
|---|---|---|
| `POST /teams` | `JwtAuthGuard` + `GuardianConsentGuard` | Register a team. `createdById` = caller. |
| `GET /teams?city=` | `JwtAuthGuard` | Browse teams, keyset-paginated alphabetically by name; optional exact-match `city` filter. |
| `GET /teams/:id` | `JwtAuthGuard` | One team. 404 if missing. **No organiser PII** (no nested `User`, no email — only `createdById`). |
| `GET /teams/:id/fixtures` | `JwtAuthGuard` | The team's fixtures (as teamA or teamB), keyset-paginated newest-scheduled-first, each with `status` + `result`. 404 if team missing. |
| `POST /fixtures` | `JwtAuthGuard` + `GuardianConsentGuard` | Schedule a fixture. **Authz: caller must be `createdById` of `teamA`.** Away side = `teamBId` XOR `opponentName` (or neither — "Opponent TBC"). `scheduledAt` more than 2 hours in the past is a 400 (Decision Log #1063). Decision Log #256. |
| `GET /fixtures/:id` | `JwtAuthGuard` | One fixture with `status`, both teams (minimal shape), `result` if present. 404 if missing. |
| `POST /fixtures/:id/result` | `JwtAuthGuard` + `GuardianConsentGuard` | Log the final score. **Authz: caller must be `createdById` of `teamA` OR (`teamBId` set) `teamB`.** "First write is final" — see below. Moves the fixture to `full_time`. `HttpCode(200)`. |
| `PATCH /fixtures/:id/status` | `JwtAuthGuard` + `GuardianConsentGuard` | Change the fixture status (`scheduled -> live`, `live -> full_time`). **Authz: same as result.** Decision Log #254. |
| `GET /fixtures/waiting` | `JwtAuthGuard` | The fixtures waiting for the caller to accept: second team is one they organise, `teamBAcceptedAt` null. Newest `(scheduledAt, id)` first, same `{ cursor, limit }` page as the team list (default 20, max 50). Each item is only `{ id, scheduledAt, venue, teamA: { id, name }, teamB: { id, name } }` (no contact details, no status, no result). A fixture created by someone with a Block between them and the caller is left out. 200 with an empty page when nothing waits (never 403/404). Declared before `GET /fixtures/:id`. An addition beyond Build Plan Section 4.5. |
| `POST /fixtures/:id/cancel` | `JwtAuthGuard` + `GuardianConsentGuard` + `EmailVerifiedGuard` | Either team's organiser opts out of a fixture that is **accepted** (or has no registered opponent to accept it) and still `scheduled`. Sets the terminal status `cancelled`; the other side's organiser gets a `fixture_cancelled` notification. 403 for anyone who organises neither team, 404 for a missing fixture, 200 and no change when already cancelled, 409 while the fixture is still waiting to be accepted (the second team declines it, the creating team withdraws it) or once it is `live` / `full_time`. An addition beyond Build Plan Section 4.5. |
| `POST /fixtures/:id/accept` | `JwtAuthGuard` + `GuardianConsentGuard` + `EmailVerifiedGuard` | The organiser of the fixture's registered opponent (`teamB`) accepts it. 403 for anyone else, 409 when the fixture has no registered `teamB`, 200 and no change when already accepted. An addition beyond Build Plan Section 4.5. |
| `POST /fixtures/:id/decline` | `JwtAuthGuard` + `GuardianConsentGuard` + `EmailVerifiedGuard` | The organiser of the fixture's registered opponent (`teamB`) declines a fixture that is still waiting for them; it is deleted. 204 with no body. Same 403 / 404 / no-registered-`teamB` answers as accept; 409 once the fixture is accepted, started or finished. An addition beyond Build Plan Section 4.5. |
| `POST /fixtures/:id/withdraw` | `JwtAuthGuard` + `GuardianConsentGuard` + `EmailVerifiedGuard` | The organiser of the CREATING team (`teamA`) withdraws a fixture that is still waiting for the registered opponent; it is deleted. 204 with no body. 404 missing, 403 anyone but `teamA`'s organiser, 409 (`FIXTURE_NO_LONGER_WAITING`) once the fixture is accepted, started or finished, or when it has no registered opponent (nothing waits then; the existing cancel applies). A33-A. |

The GET reads are `JwtAuthGuard`-only (not public) — even though the Figma
frame 9 is a "Public Team Page". Relaxing GET reads to logged-out access
is the same shape as the Leaderboard public-visibility question and ties to
Decision Log #258; flagged for the founder, not decided here.

---

## Permission matrix (Decision Log #255)

| Action | Who may do it |
|---|---|
| `POST /teams` | any authenticated (consent-confirmed) user; becomes the `createdById` |
| `POST /fixtures` | the `createdById` of **`teamA`** only (the team scheduling the fixture) |
| `POST /fixtures/:id/result` | the `createdById` of **either team** in the fixture |
| `PATCH /fixtures/:id/status` | the `createdById` of **either team** in the fixture |
| all GET reads | any authenticated user |

**404 vs 403 ordering** (mirrors `FeedService.deleteComment`): resource
existence is always settled with a 404 before any authorization check runs
a 403. For `POST /fixtures` that means both `teamAId` and (if supplied)
`teamBId` are asserted to exist first; for the result / status endpoints
the fixture's own 404 is checked before the 403. The fixture's *status* is
never leaked to a non-manager (403 fires before the 409 status check).

### Fixtures against another organiser's team must be accepted

`Fixture.teamBAcceptedAt` (nullable; migration `20261218130000_fixture_team_b_acceptance`). A fixture created against a
registered `teamB` waits for that team's organiser: until `POST /fixtures/:id/accept`, `PATCH /fixtures/:id/status` and
`POST /fixtures/:id/result` answer 409, and the fixture is not listed on `teamB`'s `GET /teams/:id/fixtures` page (it is
still listed on `teamA`'s, and `GET /fixtures/:id` returns it with `teamBAcceptedAt: null`). It is accepted at creation
when one person organises both teams. A fixture with a free-text or "Opponent TBC" opponent has nothing to accept
(`teamBAcceptedAt` stays null and it is never held back). Fixtures that existed before the column was added were marked
accepted by the migration.

**Using it (W3-H).** The second team's organiser finds waiting fixtures with `GET /fixtures/waiting` and accepts with
`POST /fixtures/:id/accept` (web: "Fixtures waiting for you" with Accept on the team page, and "Waiting for [team] to
accept" on the creating organiser's own list). Creating a fixture already sends the second organiser a
`fixture_scheduled` notification; the request that really sets `teamBAcceptedAt` (not a second tap, not a repeat accept)
sends the creating organiser a `fixture_accepted` notification in the same transaction, unless there is a Block between
the two organisers or the creating team has no organiser. Accept keeps its answers: 403 for anyone but the second
team's organiser, 404 for a missing fixture, 409 with no registered `teamB`.

**Decline.** `POST /fixtures/:id/decline` is for the second team's organiser only, and only while the fixture is waiting:
`teamBId` set, `teamBAcceptedAt` null, `status` `scheduled`, no `Result`. Anything else is refused the way accept refuses:
404 for a missing fixture (so a second decline of a deleted fixture is a 404), 403 for anyone but the second team's
organiser, and for a free-text or TBC opponent the same 409 (creating organiser) / 403 (anyone else) as accept. A fixture
that has been accepted, started or finished answers 409. A decline deletes the fixture; `cancelled` (below) is only for an accepted one.

- One transaction: `deleteMany` guarded on `id`, `teamBId`, `teamBAcceptedAt: null`, `status: 'scheduled'` and no result,
  then the fixture's `fixture_scheduled` notices are deleted, then the creating organiser's notice is written. A decline and
  an accept at the same moment have one winner: the loser is a 409 (accept re-checks that the row still exists when its
  guarded update changes nothing). Foreign keys to `Fixture`: only `Result.fixtureId` (RESTRICT); a waiting fixture has no
  result and the delete is guarded on that.
- `fixture_declined` goes to the creating team's organiser in the same transaction, unless there is a Block between the two
  organisers, the creating team has no organiser, or it is the same person. No email. `payloadRefId` is
  `<creating team id>:<declining team id>` and `actorId` is the decliner, so the row names the declining team and opens the
  creating team's page without the deleted fixture, and the read-time Block filter hides it (see `../notifications/README.md`).
- Web: "Decline" next to Accept in "Fixtures waiting for you", with one question ("Yes, decline it" / "Keep the fixture") before anything is sent.

**Withdraw (A33-A).** `POST /fixtures/:id/withdraw` is the creating organiser's way out of a fixture still waiting for the second team, mirroring decline: one transaction, `deleteMany` guarded on the state that was read (so a withdraw and an accept at the same moment have one winner), the fixture's own notices deleted, then a `fixture_withdrawn` notice to the opposing organiser (`payloadRefId` `<creating team id>:<opposing team id>`, `actorId` the withdrawing organiser), skipped when a Block stands between the two, the opposing team has no organiser, or both teams have the same organiser. Web: "Withdraw this fixture" on the fixture page, shown to the creating team's organiser only while the fixture waits, with one question ("Yes, withdraw it" / "Keep the fixture").

### Opting out of an accepted fixture: `cancelled`

Either team's organiser can cancel an accepted fixture that has not started (`POST /fixtures/:id/cancel`). The status
becomes `cancelled`: terminal, set only by this route (never by `PATCH`), and nothing leaves it. A cancelled fixture
cannot be started, ended or given a result (the existing status and result checks answer 409), it stays listed on both
teams' pages and in `GET /fixtures/:id` with `status: "cancelled"` (the web pill reads CANCELLED), and it is not in the
waiting list. The update is guarded on `status = 'scheduled'`, so a start or result that got in first wins (409) and two
taps cancel once; only the request that really changed the row writes the `fixture_cancelled` notification to the other
organiser (none for a free-text opponent, one person organising both teams, a dormant team, or a Block between the two).
Not offered once `live`: end the match instead. No migration (`Fixture.status` is free text, no CHECK). Section 3's enum
had three values, so this is Decision Log #943 (register Section 484; the founder asked for it in the W3-H follow-up).

### Judgment calls (all founder-approved)

1. **`POST /fixtures` authz = teamA creator only.** "Either team's creator
   may create a fixture" was considered and not chosen — a fixture is
   created by the organiser scheduling it, from their own team's context.
2. **`POST /result` + `PATCH /status` authz = either team's creator** —
   once a fixture exists, either side may run it and record its result.
3. **`GuardianConsentGuard` on all four write endpoints** (`POST /teams`,
   `POST /fixtures`, `POST /result`, `PATCH /status`), per Decision Log
   #21's broad reading of Section 5.7 "posting" — organiser actions
   produce public-facing records. GET reads: `JwtAuthGuard` only.
4. **GET reads stay `JwtAuthGuard` (not public) for now** — flagged for the
   founder, ties to Decision Log #258.
5. **Result race resolution = "first write is final, no amend path in
   MVP".** Correction/dispute is a parked founder candidate (below).
6. **`GET /teams?city=` existing does NOT resolve Decision Log #258** — see
   below.

---

## Free-text opponent name (Decision Log #256)

`sprint-5/grassroots-opponent-name` (backend-api, 2026-09-08) resolves the
**backend half** of Decision Log #256 (the Figma design half was already
done by `sprint-5/grassroots-record-keeping-screens`). An opponent that is
not a registered Soccernity team now persists as a typed name — e.g.
"Riverside FC" — not just the `teamBId = null` "Opponent TBC" placeholder.

**`Fixture.opponentName String?`** — nullable, no default. Migration
`20260908143301_add_fixture_opponent_name`, a single additive
`ALTER TABLE "Fixture" ADD COLUMN "opponentName" TEXT;`.

The away side of a fixture is **exactly one of three states** —
`teamBId` XOR `opponentName`, or neither:

| Input to `POST /fixtures` | Result |
|---|---|
| `teamBId` set, no `opponentName` | valid — registered opponent; `opponentName` stored as `null` |
| `opponentName` set, no `teamBId` | valid — free-text opponent; the **trimmed** string is stored |
| both `teamBId` and a non-empty `opponentName` | **400** — `"Provide either a registered opponent team or an opponent name, not both."` |
| neither | valid — fully-TBD fixture (unchanged from before) |

Enforcement details:

- `CreateFixtureDto.opponentName` is `@IsOptional() @IsString()
  @MaxLength(120)`. There is **no `@Transform` trim** — this module's DTOs
  use no transform convention (`create-team.dto.ts` is plain
  class-validator too). Trimming + the empty/whitespace-only → absent
  normalisation happens in `GrassrootsService.createFixture`.
- An `opponentName` that is empty or **whitespace-only after trimming** is
  treated as absent: persisted as `null`, never `""`. (A whitespace-only
  `opponentName` supplied alongside `teamBId` is therefore *not* "both
  set" — the fixture is created.)
- The cross-field 400 fires in `createFixture` right after the existing
  `teamBId === teamAId` check, before the create (and before the teamA-
  creator 403 — consistent with how the `teamBId === teamAId` 400 already
  orders relative to authz).
- `opponentName: true` is on the shared `FIXTURE_SELECT`, so it flows
  through **every** fixture-returning path (`POST /fixtures`,
  `GET /fixtures/:id`, `GET /teams/:id/fixtures`,
  `PATCH /fixtures/:id/status`, `POST /fixtures/:id/result`). It is
  **deliberately not** on `FIXTURE_AUTHZ_SELECT` (not permission-relevant).

**The API returns the raw field (`string | null`) only — it does NOT
render an "Opponent TBC" fallback string.** That display fallback (when
both `teamB` and `opponentName` are absent) is a **frontend concern**;
`figma-to-code` owns it.

### Parked: renaming the opponent of an existing fixture

There is **no general `PATCH /fixtures/:id`**, so naming the opponent of an
*already-created* fully-TBD fixture has no endpoint. Scope here is
`POST /fixtures` only — a rename endpoint was deliberately not added.
Flagged as a follow-up candidate for the founder (alongside the parked
result-correction/dispute question above).

---

## Status machine (Decision Log #254)

`Fixture.status` (`scheduled | live | full_time`, Section 3) — a new
fixture is always `scheduled`. Legal forward moves:

```
scheduled --("Start match", PATCH /fixtures/:id/status {status:"live"})------> live
live      --("End match",   PATCH /fixtures/:id/status {status:"full_time"})--> full_time
scheduled|live --(POST /fixtures/:id/result)--------------------------------> full_time
```

Everything else is a **409** naming the current and requested status:
any backwards move, `full_time -> *`, a no-op same-status PATCH, or reaching
`full_time` via `PATCH` from `scheduled` (that path is result-only). The
DTO additionally rejects `PATCH {status:"scheduled"}` with a **400** (not a
patchable target).

`PATCH /fixtures/:id/status` is a **dedicated narrow sub-resource**, not a
general `PATCH /fixtures/:id` (avoids scope creep — nothing else about a
fixture is editable) and not a derived rule (`live` is a real organiser
action that can't be inferred from any timestamp).

There is **no `postponed` status**. `cancelled` was added later (W3-H follow-up) as a
terminal value set only by `POST /fixtures/:id/cancel`, not reachable by PATCH — see
"Opting out of an accepted fixture" above.

---

## "First write is final" — the Result race (Decision Log #255)

`Result.fixtureId` is `@unique` — at most one `Result` per `Fixture`. The
Figma (frame 7) warns *before* the irreversible save rather than offering
an edit after, so this is enforced as a hard 409, **not** a 409-then-amend
flow.

`POST /fixtures/:id/result`:

1. **Pre-checks (outside the transaction):** 404 fixture -> 403 not a
   manager -> 409 if a `Result` already exists -> 409 if status is not
   `scheduled`/`live`. (The "result already exists" check is deliberately
   *before* the status check, so the "first write is final" case reports
   the informative "already been recorded" message rather than "wrong
   status" — a fixture with a result is always already `full_time`. The
   status check still fires for the *other* path to `full_time`: a
   `PATCH live -> full_time` with no score entered.)
2. **Inside one interactive `$transaction`:** re-read the fixture; if a
   `Result` row already exists -> 409; `tx.result.create({ enteredById:
   caller })`; `tx.fixture.update -> status: 'full_time'`; return the
   updated fixture view.
3. A genuine concurrent race (both requests pass the pre-check, both enter
   their transaction) has one winner and one **P2002** on
   `tx.result.create` — caught and re-thrown as the **same 409**, never a
   raw 500. Same belt-and-braces pattern as `FeedService.likePost`'s P2002
   handling.

Proven by `test/grassroots.e2e-spec.ts`: two concurrent `POST
/fixtures/:id/result` (`Promise.all`) against real Postgres return exactly
one 200 and one 409, and the single persisted `Result` matches whichever
request won, with `Fixture.status = 'full_time'`.

### Parked: result correction / dispute

There is **no amend or dispute path in MVP**. A wrong score, once
submitted, is final. Whether Soccernity wants an organiser-correction
window, a two-organiser-agreement flow, or an admin override is a real
founder/product decision — deliberately not invented here.

---

## `GET /teams?city=` does NOT close Decision Log #258

Decision Log #258 (raised by the Figma design pass) is: there is **no
teams-browse screen** and **no Grassroots entry point in the navbar or
mobile drawer**. This PR builds `GET /teams?city=` — a real query surface —
but there is still no designed UI that calls it and no way to reach a
teams list in the app. The public team page's "← Teams" link points
nowhere. Same shape of gap Decision Log #156 recorded for Clubs. Still
open — founder + `figma-screen-builder`.

---

## Still open / not built (flagged, not silently filled)

- **Decision Log #256** — no free-text opponent name on `Fixture`. An
  unregistered opponent is `teamBId: null` ("Opponent TBC"). This PR
  *designs-and-backs* that (`CreateFixtureDto.teamBId` is optional; the
  fixture view returns `teamBId: null` / `teamB: null`). Confirm-or-add a
  nullable `opponentName` is still a founder call.
- **Decision Log #257** — the reused calendar component has no mobile
  variant and carries an inherited time row. `figma-design-system`.
- **Decision Log #258** — no browse screen / no nav entry point (above).
- **No team badge/photo field** on `GrassrootsTeam` — the Figma uses an
  initial monogram (the `ClubFanPage` fallback). A real badge needs a
  schema addition + image storage.
- **No `postponed` fixture status.** `cancelled` exists (terminal, via `POST /fixtures/:id/cancel`, accepted
  fixtures only; Decision Log #943); declining a waiting fixture deletes it instead.
- **`verified` is set by no endpoint** — an operations/trust decision, not
  self-service. `GrassrootsTeam.verified` stays at its `@default(false)`;
  the public page renders "Community team · Unverified".
- **`Result` is the final score only** — no half-time, goalscorers, cards
  or events (Section 3 has no such fields). Won/Drew/Lost is derived
  client-side from `scoreA`/`scoreB`, not stored.
- **`Fixture.teamAId`/`teamBId` and `Result.fixtureId` are still
  `RESTRICT`** against their parents (not `ON DELETE CASCADE` like the
  Decision Log #44 tables). Unchanged by this PR — the account-deletion
  hard-delete sweep is a separate concern; whoever revisits #44 cascade
  coverage should bring these under it then (a User who created a team
  with fixtures would otherwise hit the RESTRICT wall). Flagged in
  `schema.prisma`'s own comment on `GrassrootsTeam`.

---

## Files

```
grassroots.module.ts               — GrassrootsModule (imports AuthFoundationModule)
grassroots-teams.controller.ts     — POST /teams, GET /teams, GET /teams/:id, GET /teams/:id/fixtures
grassroots-fixtures.controller.ts  — POST /fixtures, GET /fixtures/:id, POST /fixtures/:id/result, PATCH /fixtures/:id/status
grassroots.service.ts              — all business logic + the permission model + the status machine + the result race
grassroots.constants.ts            — GRASSROOTS_LEAGUE_TYPES, FIXTURE_STATUSES, PATCHABLE_FIXTURE_STATUSES, page sizes
cursor.util.ts                     — two keyset cursors: { name, id } (teams) and { scheduledAt, id } (fixtures)
dto/                               — create-team, list-teams-query, create-fixture, log-result, update-fixture-status, list-fixtures-query
```

## Tests

- `grassroots.service.spec.ts` (mocked Prisma) — DTO-shaped inputs, the
  state-machine rejections, the 403 authz paths, the 404-vs-403 ordering,
  the two-tier "result already exists" 409s (fast path + inside the
  transaction), the P2002 -> 409 re-throw, cursor filter shapes,
  malformed-cursor 400.
- `grassroots.controller.http.spec.ts` (mocked service) — routing, guard
  wiring (both `JwtAuthGuard` and `GuardianConsentGuard` proven to run on
  the four writes), DTO validation (bad `leagueType`, non-UUID `teamAId`,
  non-ISO `scheduledAt`, negative/non-integer scores, `status: "scheduled"`
  rejected at the DTO layer), `forbidNonWhitelisted` stripping a
  body-supplied `createdById`, route ordering (`GET /teams` vs
  `GET /teams/:id` vs `GET /teams/:id/fixtures`), status-code propagation.
- `test/grassroots.e2e-spec.ts` (real Postgres, `npm run test:e2e`) — the
  permission checks against real rows; the full `scheduled -> PATCH live ->
  POST result -> full_time` machine verified against Postgres at each
  step; teamB-creator can drive the machine; a stranger gets 403 with
  nothing changed; illegal transitions 409 with the current+requested
  status named; the genuine concurrent race (`Promise.all` — exactly one
  200 + one 409, one consistent persisted `Result`); "first write is
  final" sequential (409, original score untouched); "Opponent TBC"
  `teamBId: null`; `GET /teams?city=` filter + keyset pagination;
  `GET /teams/:id/fixtures` teamA-or-teamB scope + newest-first keyset;
  no organiser PII on `GET /teams/:id`.

## Status update — dormant-team reclaim + dormant-team delete (`sprint-5/grassroots-team-dormant-reclaim`)

Consumes the nullable `GrassrootsTeam.createdById` introduced by the
account-anonymisation redesign (Decision Log #341): an anonymised organiser
leaves their team **dormant** (`createdById: null`), read-only via the existing
403 checks. No schema change, no account-deletion code touched.

- **`POST /teams` now matches before creating.** Identity key: trimmed,
  case-insensitive `name` + `city` (no stored/normalised column — Decision Log
  #342). Any **live** match (organiser set, including the caller's own) → `409`.
  A **dormant** match is reassigned to the caller instead of duplicated; the
  existing row's name/city/`leagueType`/`verified`/fixtures/results are kept
  (the request's `leagueType` is ignored on this path) and `User.isTeamOrganiser`
  is set as on any registration. The response gains `reclaimed: boolean` and,
  on a takeover, a `message` — status stays `201` — so the client can tell the
  user they took over an existing team rather than created a fresh one (the web
  register page does not surface this yet; a `figma-to-code` follow-up).
- **Concurrency.** A transaction-scoped `pg_advisory_xact_lock` on the
  (name, city) key serialises racing registrations, and the reassignment is an
  `updateMany` guarded on `createdById: null`; the loser of a race gets `409`,
  never a duplicate row. Proven against real Postgres.
- **`DELETE /teams/:id` (new, `204`).** The deletion is recorded: one `grassroots_team.deleted` audit row (target `grassroots_team`, the
  team id, notes `name "<team name>"`) written in the same transaction as the delete, so a deleted team always has its row.
  The smallest deletion capability: only
  a **dormant** team **with no fixtures** (as teamA or teamB) may be deleted;
  anything else is `409` (a live team is never end-user-deletable, under any
  framing), missing → `404`. **Admin-only (Decision Log #343, resolved):**
  `AdminJwtAuthGuard` + `AdminRolesGuard('moderator', 'superadmin')` — a dormant
  team has no organiser who could authorise its own deletion, so no regular
  caller may (a User token is a 401, an `editor` admin a 403). A registrant who
  does not want to inherit a dormant team no longer clears it themselves;
  `POST /teams` reclaims it. A dormant team *with* fixtures can only be taken
  over.
- **Tests.** Mocked: `grassroots.service.spec.ts` + `grassroots.controller.http.spec.ts`
  extended. e2e (`test/grassroots.e2e-spec.ts`): the full trace — organiser
  anonymised by the real `AccountDeletionSweepService` → new user registers the
  same name/city → reassigned not duplicated → new organiser creates
  fixtures/status/results, old organiser gets 403 — plus live-duplicate 409,
  both race cases, and every DELETE branch.

## Status update — pre-publication sensitive-content screen (`trust-safety/pre-publication-sensitive-content-screen`)

Opened following the #4/#203 legal-copy sign-off review. A 2026 CJEU ruling
(Russmedia) treats a platform publishing structured, distributed user
content as a joint controller with a duty to screen for special-category
disclosures **before** publication. Grassroots record-keeping is the only
live feature with that shape (a public, structured record, not chat), so
the screen is scoped here. Discover/scout-matching does not exist yet and
is **not** covered — see the Decision Log entry's forward requirement.

- **Screened fields** — every free-text field Grassroots accepts:
  `POST /teams` -> `name`, `city`; `POST /fixtures` -> `opponentName`,
  `venue`. (There are no fixture-notes, result-description or player
  fields; `Result` is a score pair only.) A dormant-team takeover is not
  screened — it republishes the already-public name/city unchanged.
- **Detector** — `sensitive-content/sensitive-content.util.ts`, a pure,
  deliberately low-precision keyword list over UK/EU GDPR Art. 9(1)
  categories (health, religion, ethnicity, sexual orientation, politics,
  trade union, biometric/genetic). False positives cost one click; false
  negatives are the risk. No pre-existing text-flagging utility existed to
  reuse (the Report queue is user-submitted, not content-scanned).
- **Friction** — a flagged submission with no `confirmSensitive: true` is
  a `422` `{ code: 'sensitive_content_review_required', message, flaggedFields:
  [{ field, categories }] }` and **nothing is saved** (checked before any
  write; after the 403, so a non-organiser learns nothing about the
  screen). The text itself is never echoed. The web pages show a
  confirm-or-edit step; editing a screened field withdraws it.
- **Logging for moderation** — a flagged-and-confirmed submission writes a
  `Report` in the **existing** Moderation Queue, in the same transaction as
  the record: `reporterId: null`, `reporterContactEmail: null` (the only
  report shape that is neither a user's nor a public reporter's, i.e.
  system-generated), `reason` prefixed `[Automated: pre-publication
  sensitive-content screen]` listing flagged field names + categories
  (never the text). `Report.targetType` gained `grassroots_team` and
  `fixture` (existence check + reported-user resolution added; they are
  also user-reportable via `POST /reports`).
- **Not built / flagged:** no schema change, so `Report` has no `source`
  column (the reason prefix is how a moderator tells these apart);
  `concernsMinor` stays `false` on these reports (inferring it from
  `leagueType` school/academy is a candidate, not decided); `actionTaken`
  `content_removed` on these reports is recorded, not enforced, like every
  other target type; the word list is English-only and not tuned.

---

## Rosters (CH-H35)

Players on a team. Code: `roster.service.ts`, `roster.controller.ts`, `roster.constants.ts`. Table: `GrassrootsTeamMember`, one row per (team, user). The organiser (`createdById`) is not a member row. No Figma frames exist for the roster screens or the guardian page.

### Endpoints

| Method & path | Guards | Purpose |
|---|---|---|
| `GET /teams/:id/members` | Jwt | Active roster and count. Keyset page on `{username, id}`. |
| `GET /teams/:id/members/me` | Jwt | The caller's own row, and whether a guardian would be asked. |
| `GET /teams/:id/members/pending` | Jwt, organiser | Invitations and requests. |
| `GET /users/me/teams` | Jwt | Teams run and played for, invitations, requests. |
| `POST /teams/:id/join-requests` | Jwt, GuardianConsent, EmailVerified | Ask to join. |
| `POST /teams/:id/join-requests/guardian-link` | same, 5 per 15 min | Email the guardian again; replaces the old link. |
| `POST /teams/:id/invitations` | same, organiser, 20 per hour | Invite an adult by username. |
| `POST /teams/:id/invitations/:invitationId/accept` | same | Accept. |
| `POST /teams/:id/invitations/:invitationId/decline` | Jwt, GuardianConsent | Decline. |
| `POST /teams/:id/members/:userId/approve` | Jwt, GuardianConsent, EmailVerified, organiser | Approve a request. |
| `POST /teams/:id/members/:userId/decline` | Jwt, GuardianConsent, organiser | Decline a request. |
| `PATCH /teams/:id/members/me` | Jwt, GuardianConsent, EmailVerified | Set own position. |
| `DELETE /teams/:id/members/:userId` | Jwt, GuardianConsent | Organiser removes; a person leaves or withdraws. |
| `GET` / `POST /public/grassroots/membership-approval` | none (single-use token), 20 per min | Guardian views, then approves or cancels. |

**Guardian link (roster).** New emails carry the token after `#` (`/guardian-consent/team#token=...`); the page reads it once, removes it from the address bar and sends it in the `X-Consent-Token` header on the GET (`?token=` is still accepted for links already sent; the header wins) and in the body on the POST. The GET stays `no-store`.

**Consent history and limits (roster).** Each guardian request (organiser approval of a minor's request, and the resend), the guardian's approval or "cancel" (recorded as `declined`), and the organiser declining or removing a request the guardian had not answered (`cancelled`) is written to `GuardianConsentEvent` in the same transaction as the change (kind `roster`, subject `teamId:userId`, because the membership row is deleted on a cancel and a new one gets a new id). The live row is deleted exactly as before; the history row stays. For 30 days after a guardian's "cancel" the organiser cannot approve that person's request again (409, "This guardian said no recently ..."), and a new request counts against the per-guardian-address daily cap shared with tournaments (5 per 24 hours, default; 429 with fixed words). The resend keeps its limit per client IP and adds 3 per membership per 24 hours (default) and the shared per-address cap. See `../guardian-consent-history/README.md`.

`ProfileCompleteGuard` is not used, the same as the other "join" writes.

### Permission matrix

| Action | Organiser | The person | Guardian link | Anyone else signed in |
|---|---|---|---|---|
| See active roster | yes | yes | no | yes |
| See a pending row | yes | own only | that one request | no |
| Invite, approve, decline a request | yes | no | no | no |
| Ask to join, accept or decline an invitation | no | yes | no | no |
| Leave / remove | any member | own row | cancel a pending request | no |
| Set position | no | own, active only | no | no |

Signed-out visitors see no roster.

### Status machine

- Adult: `invited` -> `active` (accept), or `requested` -> `active` (organiser approves).
- Under 18: `requested` -> `awaiting_guardian` (organiser approves) -> `active` (guardian approves).
- Decline, withdraw, cancel, leave and remove delete the row.
- An `awaiting_guardian` row past its 72 hours has lapsed: reads ignore it and the next roster write deletes it (no scheduled job).

Status changes are guarded `updateMany` / `deleteMany` inside a transaction holding a team lock then a user lock; caps are counted inside it.

### Under-18 flow

- Age source: the stored `User.isMinor`. A minor is never invited and cannot accept an invitation.
- Asking, approving, resending and answering all require a guardian with an address and `consentStatus = confirmed`, and no guardian-notice withhold (B-280). Otherwise it is refused.
- Link: `{membershipId}.{secret}`; only a hash of secret, guardian address and organiser id is stored. One live link per membership, 72 hours, cleared on use. A changed guardian or organiser kills it.
- Expired, used, replaced and unknown links all get the same 404 and page state.
- Opening the link changes nothing; only a button press does.
- A minor without `guardianApprovedAt`, or whose guardian consent is no longer confirmed, is never shown.
- The organiser sees public name, username and avatar only. The pending status reads `awaiting_confirmation`; from that an organiser can still infer the person is under 18.

### Decisions

- Members are accounts only. Position is optional (`goalkeeper`, `defender`, `midfielder`, `forward`), set by the member only.
- Limits: 50 active per team, 10 teams per user (active), 20 waiting invitations per team, 20 waiting requests per user, 20 invite attempts per organiser per hour.
- Unknown, inactive, under-18, blocked and self invites share one message.
- Blocks hide each side from the other and refuse invitations, requests and approvals. A new block deletes nothing.
- Only `active` accounts are shown. Anonymisation deletes the person's rows in the same transaction. An anonymised organiser leaves the team dormant: rows are kept, the roster is hidden, and reclaiming the team deletes them. Admin deletion of a dormant team deletes them first.
- Notifications are in-app only: `roster_invited`, `roster_request_received` (these two follow mute preferences), `roster_request_approved`, `roster_request_declined`, `roster_removed`. The guardian link is the only email.

### Out of scope

Lineups, squad numbers, per-player stats, ratings, transfers, free-text players, captains. Roster rows are not yet in "Download my data".

### Tournaments

Teams can enter a tournament; see `../tournaments/README.md`. A live entry blocks deleting a dormant team, and reclaiming one withdraws its entries.

### Organisers and join requests

`createTeam` refuses an under-18 caller with a 403. It is the only route that makes someone an organiser (a new team
or the takeover of a dormant one); existing teams are not changed. `POST /teams/:id/join-requests` gives the same 404
(`Team not found`) for a missing team, a team nobody runs, an organiser whose account is not open, and a block either
way.
