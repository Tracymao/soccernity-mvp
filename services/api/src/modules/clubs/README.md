# clubs module

Build target: Sprint 2 (`sprint-2/club-pages`) — Section 4.4 of the MVP
Build Plan, **club subset only**.

## Status

Section 4.4 (Club & Banter Service) lists these endpoints:

```
GET    /clubs                — sprint-2/club-pages
GET    /clubs/:id            — sprint-2/club-pages
POST   /clubs/:id/join       — sprint-2/club-pages
DELETE /clubs/:id/join       — sprint-2/club-leave (not in Section 4.4's
                                literal text — closes the join-only, no-
                                leave gap flagged as a Decision Log
                                candidate by sprint-2/club-pages; see
                                below)
GET    /clubs/:id/feed       — sprint-2/club-fan-page-backend (not in
                                Section 4.4's literal text — the club
                                fan-page feed, closing the backend half of
                                Decision Log #157; delegates to
                                FeedService.getClubFeed, see below)
GET    /clubs/:id/members    — sprint-2/club-fan-page-backend (not in
                                Section 4.4's literal text — the club
                                fan-page roster, Decision Log #217; see
                                below)
GET    /banter-rooms         — not built, Sprint 3
POST   /banter-rooms/:id/... — not built, Sprint 3
```

`sprint-2/club-pages` built the three club endpoints Section 4.4
literally lists. `sprint-2/club-leave` adds the fourth,
`DELETE /clubs/:id/join`, closing a gap that PR flagged rather than
silently leaving open — see "The join-only, no-leave gap" below.
`/banter-rooms*` remains explicitly out of scope — deferred to Sprint 3
per `CLAUDE.md`, not touched by either branch.

---

## How clubs are created (R131, Decision Log #828)

Before R131 nothing created a club: `ClubPage` was filled only by test specs, so a fresh database had an empty
catalogue. Two ways now, both create a club with `memberCount` 0 and `logoUrl` null:

1. **The seed script** (`npm run seed:clubs`, `src/scripts/seed-clubs.ts`). Reads `prisma/seed-data/clubs.csv`
   (header `name,league,country`; where each league's list came from is in `clubs.sources.md` beside it).
   `-- --dry-run` prints how many would be created, skipped and invalid and writes nothing; a real run needs
   `-- --yes`. Every row is validated first and a bad or duplicate row stops the run with its line number before
   anything is written. A row is matched to an existing club by normalised name plus country in ANY league (so a
   league staff later corrected is never re-created); a match is left exactly as it is. The seed never updates and
   never deletes, so running it twice creates nothing the second time. Writes go in transactions of 100. The founder
   runs it on staging; it is never run from CI or on deploy.
2. **The admin endpoints** (`modules/admin-clubs`), for everything the list does not cover (grassroots clubs
   especially) and for corrections:
   `GET /admin/clubs` (search by name, substring, case and accent insensitive; filter by `country` and `league`;
   cursor pages of 20, at most 50), `POST /admin/clubs` and `PATCH /admin/clubs/:id` (`name`, `league`, `country`;
   2 to 80, 2 to 80 and 2 to 60 characters after trimming and collapsing spaces; `memberCount`, `members` and
   `logoUrl` are refused). Each write adds an Activity log entry (`club.created`, `club.updated` with old and new
   values). `GET /admin/clubs/filters` (R134) returns `{ countries, leagues: [{ name, country }] }`, the distinct values
   in the catalogue sorted case-insensitively, for the admin Clubs screen's two selects; same read gate as the list.

**Roles.** Write (create, edit): editor, superadmin and admin (the gate names `editor` and `superadmin`; the admin
passes any gate that names `superadmin`). View only (the list): moderator and tournament coordinator as well. A
moderator or a coordinator gets 403 on POST and PATCH. The list is the same for everyone (a club is not about any
child).

**The duplicate rule.** Same normalised name (lower case, no accents, letters and digits only), same country AND same
league: 409 "A club with that name already exists in <league>, <country>." The same name and country in a DIFFERENT
league is allowed. The service checks first (for the friendly message) and the unique index `ClubPage_name_country_league_key`
(migration `20261212090000`, an expression index on the same fold plus lower-cased country and league, so it is not in
`schema.prisma`) guarantees it: two requests at the same instant get the same 409.

**No delete endpoint, on purpose.** A club with members is never removed: removing one would orphan feeds, banter
posts, leaderboard filters and represented-club settings. A wrong club is renamed or moved with PATCH.

**Official names only.** No nicknames or aliases, and no crests or logos (typographic marks stay, B-189) until
Soccernity holds a licence.

---

## A pre-existing schema bug, found and fixed by this PR

Before writing any endpoint code, this PR's brief called for directly
verifying (not assuming) what Prisma's implicit many-to-many `connect`
does on a duplicate pair. That investigation surfaced something more
serious than the idempotency question it was looking for: **as
`schema.prisma` was written before this PR, `ClubPage.members` and
`User.clubAffiliation` were not two separate relations — they were the
exact same relation.**

Neither `ClubPage.members User[]` nor `User.clubAffiliation ClubPage?`
had an explicit `@relation(...)` name. Prisma resolves relation fields
between two models by matching up unnamed fields of the right shape —
and because `members` was the only `User[]`-typed field on `ClubPage`,
and `clubAffiliation` was the only `ClubPage?`-typed field on `User`,
Prisma silently paired them into one one-to-many relation, using
`User.clubAffiliationId` as its only backing column. There was no
separate `_ClubPageToUser`-style join table anywhere in the migration
history to back a genuine many-to-many.

This was verified directly against a live Prisma client and Postgres
instance, not inferred from reading the schema:

```js
// Before the fix in this PR:
await prisma.clubPage.update({
  where: { id: club.id },
  data: { members: { connect: { id: user.id } } },
});
const refetched = await prisma.user.findUnique({ where: { id: user.id } });
// refetched.clubAffiliationId === club.id  <-- writing to `members`
// silently set clubAffiliationId. Confirmed live.
```

Had `POST /clubs/:id/join` been built directly against the
pre-existing schema, "joining a club fan page" would have silently
overwritten a user's declared `clubAffiliationId` — exactly the field
this PR's own brief says must never be touched. That would have been a
much harder bug to catch after the fact than before.

**The fix** (`schema.prisma`, migration
`20260819204443_fix_club_membership_relation`): both relations now
have explicit, distinct names —
`@relation("ClubAffiliation", fields: [clubAffiliationId], ...)` on
`User.clubAffiliation`, and `@relation("ClubMembership")` on
`ClubPage.members`. Because Prisma requires both sides of every
relation to be declared, this also required adding two new relation
array fields that don't correspond to any literal field in Build Plan
Section 3, but are Prisma-mechanical necessities, not new business
data:

- `User.clubMemberships ClubPage[] @relation("ClubMembership")` — the
  reverse side of `ClubPage.members`, i.e. the many-to-many this module
  actually uses.
- `ClubPage.affiliatedPlayers User[] @relation("ClubAffiliation")` —
  the reverse side of `User.clubAffiliation`. Not exposed by any
  endpoint in this PR (Section 4.4 has no "list users declaring this as
  their club" route); it exists purely so the relation resolves.

This migration creates a genuine `_ClubMembership` join table for the
first time (confirmed in the generated migration SQL: `"A"` =
`ClubPage.id`, `"B"` = `User.id`, with a unique index on `("A", "B")`).
Re-running the same probe against the fixed schema confirms
`members.connect` no longer touches `clubAffiliationId` at all, and
that `User.clubAffiliationId` stays exactly what it was before this PR
— unread and unwritten by every line of code in this module.

**Flagged as a Decision Log candidate**: this is a real, if
mechanically necessary, addition to `User`/`ClubPage` beyond Section
3's literal field list (`CLAUDE.md`'s "the data model is a fixed
spec"). Unlike `Follow.createdAt` or `Like`/`SavedPost`'s own precedent
(genuine new business data needed for pagination), `clubMemberships`
and `affiliatedPlayers` carry no new information on their own — they're
the unavoidable mechanical cost of Prisma correctly modeling two
distinct relations that already existed in Section 3's intent
(`clubAffiliationId` and `ClubPage`'s member list) but were accidentally
merged by omission. Whoever reviews the Decision Log should confirm
this reasoning, not just the fact that a migration exists.

---

## Two real ambiguities, resolved explicitly

### 1. Auto-join on signup — RESOLVED, built by `sprint-2/auto-join-on-signup`

This section originally documented auto-join on signup as an
unbuilt gap in this PR (`sprint-2/club-pages`) — `RegisterDto` had no
club-selection field, and wiring one in speculatively, with no defined
trigger or Figma signal, would have risked regressing an already-shipped
registration flow for no real benefit at the time.

**That gap is now closed.** `RegisterDto.clubId?: string` (optional,
`@IsUUID()`, matching `ClubPage.id`'s real `@id @default(uuid())` type)
lets a registering user join exactly one club at signup time.
Omitting the field entirely is the "no club for now" path — not a
special sentinel value, just the natural absence of the field. When
provided, `RegistrationService.register()` calls the exact same
`ClubsService.joinClub` this PR built (imported via `ClubsModule`,
exported from `clubs.module.ts` for the first time so it resolves via
DI into `AuthRegistrationModule`) — no join logic was reinvented.

**Critical ordering, deliberately handled**: `RegistrationService`
calls `ClubsService.assertClubExists(dto.clubId)` (now a public method
— previously private, used only internally by `joinClub`) *before*
`prisma.user.create()` runs, not after. A bad `clubId` therefore 404s
the whole registration request before any `User` row is committed —
avoiding an orphaned, club-less `User` row that a subsequent retry with
the same email could never recover from (the pre-existing duplicate-
email check would block it). See
`test/registration-club-join.e2e-spec.ts` for the real-Postgres proof
of all three paths: real clubId (membership + `memberCount` +1), no
clubId (zero side effects on any club), bad clubId (404, and no `User`
row for that email — confirmed by querying directly, then confirming
the same email can genuinely register afterward).

**Closed by `sprint-2/club-picker-ui`** — with a real direction change
from what this bullet originally anticipated. A club-picker UI was
built in `apps/web`, but it does not call `RegisterDto.clubId`/this
module's auto-join path at all: `GET /clubs` is `JwtAuthGuard`-only
(this file's own guard reasoning below), and `apps/web`'s signup step
machine runs entirely before an account exists, so there's no JWT
available at the point a pre-account club-picker step would need one.
The picker was built as a new step *after* account creation instead
(`ClubPickerStep.tsx`, rendered from `RegisterStep.tsx`'s success view),
calling `GET /clubs` and `POST /clubs/:id/join` directly with the access
token registration already returns. `RegisterDto.clubId`'s auto-join
capability (this section, above) is therefore still real and tested,
just not exercised by the web client — see
`services/api/src/modules/auth/README.md`'s matching update and
CLAUDE.md's Sprint 2 status section for the full reasoning.

### 2. `POST /clubs/:id/join` uses `ClubPage.members`, not `clubAffiliationId`

Two different club-relationship concepts exist on `User`:
`clubAffiliationId` (a single nullable FK — "this is my club," a
narrower, player-identity-adjacent concept closer to grassroots-player
identity than fan-page membership) and `ClubPage.members` (now a
genuine many-to-many, post-fix above).

This PR uses `members` exclusively. Reasoning: "club fan pages" with
"members" and a `memberCount` counter is inherently a many-to-many
concept — a fan can plausibly follow/join multiple clubs' pages, the
same way a user can follow multiple other users (`Follow`) or save
multiple posts (`SavedPost`). `clubAffiliationId` reads as a narrower,
different concept that nothing in Section 4.4's contract references at
all — no endpoint in Section 4.4 reads or writes it.

**`clubAffiliationId` is never touched anywhere in this PR** — not read,
not written, not exposed on any response. `ClubsService`,
`ClubsController`, and `clubs.module.ts` have no code path that
references it. The only schema-level change touching it is the
`@relation("ClubAffiliation", ...)` name added in the bug-fix above,
which changes nothing about its meaning, only disambiguates its
relation from `members` at the Prisma layer.

---

## Guard reasoning, argued fresh per route (not inherited)

Per this PR's own brief: every guard choice below is argued
independently for this specific resource, not carried over from
`GET /posts/feed`'s or `GET /users/:id/followers`'s own conclusions,
even where the reasoning ends up similar.

### `GET /clubs`, `GET /clubs/:id` — `JwtAuthGuard` only

Browsing the club catalog isn't a safety-sensitive action under Section
5.7's list ("posting, messaging, joining a Banter Room or Community
Group") — that list is entirely action-verbs, and reading never
qualifies. Nothing in Section 8.3 step 5's restricted-pending
enumeration (no public profile visibility, no DMs from unverified
accounts, no Banter Room participation beyond read-only) mentions club
browsing either. `JwtAuthGuard` alone is required only because every
route in this codebase so far requires *some* authentication — there is
no public/logged-out route anywhere yet, and Section 4.4 gives no
signal that `GET /clubs` should be the first exception to that pattern.
This is a real judgment call, not a rule stated anywhere in the Build
Plan; flagged here for visibility, not flagged as a Decision Log
candidate — there's no real tension to resolve given the "every route
needs auth so far" precedent, unlike the questions below.

### `POST /clubs/:id/join` — `JwtAuthGuard` only, deliberately NOT `GuardianConsentGuard`

Argued fresh, not inherited from `POST /posts`'s guarded conclusion
(`feed/README.md` point 1) or `POST /users/:id/follow`'s unguarded one
(`users/README.md` point 1). Section 5.7's safety-sensitive-action list
names "joining a Banter Room or Community Group" explicitly — a
`ClubPage` fan-page join is neither of those two named things:

- It isn't a Banter Room. `BanterRoom` is a materially different model
  in `schema.prisma`, with its own `memberCount` and (eventually, Sprint
  3) its own membership/moderation concept. Section 8.3 step 5's own
  restricted-pending list separately names "no participation in Banter
  Rooms beyond read-only" — a rule specific to that model, not clubs.
- "Community Group" isn't a term this codebase's schema uses for
  anything. Reading it as covering `ClubPage` would be extending Section
  5.7's own language, not applying it.

A club join also produces no visible content of its own — only a
`memberCount` changing, the same category `feed/README.md` already put
liking and saving in (not "posting"), and `users/README.md` point 1
already put following in for the identical reason. Not flagged as a
Decision Log candidate for that reason — this reads unambiguous enough
that there's no real tension to resolve, the same category as those
three precedents, not the genuinely contested "is this posting?"
questions (`feed/README.md` points 1/4).

### `DELETE /clubs/:id/join` — `JwtAuthGuard` only (`sprint-2/club-leave`)

Unlike every route above, this one is **not** argued fresh — see "Guard
reasoning for `DELETE /clubs/:id/join` — short confirmation, not a fresh
argument" further down (in the "join-only, no-leave gap" section) for
the full statement of why a short confirmation of `POST :id/join`'s own
conclusion is the right call here, not a departure from this section's
own "argue every guard fresh" practice.

---

## Pagination — why alphabetical, not most-recent-first

Every other list endpoint in this codebase (`GET /posts/feed`,
`GET /posts/:id/comments`, `GET /users/:id/saved-posts`,
`GET /users/:id/followers`/`following`) orders by some timestamp
(`createdAt`, `savedAt`) because each underlying model has one.
`ClubPage` doesn't — Section 3's `ClubPage` fields are `id`, `name`,
`league`, `country`, `logoUrl`, `memberCount`, none of them a
timestamp, and this PR does not add one speculatively (unlike
`Follow.createdAt`, which `users/README.md` added because pagination
genuinely needed *some* chronological signal and none existed — here,
`name` already provides a natural, meaningful ordering that a
timestamp wouldn't improve on for a browsable catalog).

`GET /clubs` is a browsable catalog, not an activity feed — alphabetical
by `name` is the natural "let me find a club" ordering a user would
expect, the same way a phone contacts list or a dropdown of leagues
sorts alphabetically by default. `id` (a random UUID) is the keyset
tiebreaker for two clubs sharing an identical `name` — nothing makes
`ClubPage.name` unique in Section 3 or the schema, so a tiebreaker is
required for keyset correctness, same role `id` plays as a tiebreaker
everywhere else in this codebase.

`clubs/cursor.util.ts` is a small, deliberate adaptation of
`feed/cursor.util.ts` — same opaque-base64-JSON-envelope contract, same
encode/decode function shapes, but keyed on `{ name, id }` instead of
`{ createdAt, id }` (a `Date` doesn't fit this cursor's key type, so the
envelope itself couldn't be reused verbatim the way `getSavedPosts`
reused the feed cursor's `createdAt` field to carry `savedAt` — see
`feed/README.md`'s note on that reuse). This is the same
"small, deliberate duplicate over a forced cross-module fit" precedent
`FOLLOW_USER_SELECT` set in `users/README.md`, not a third pagination
scheme invented from scratch.

`?league=` and `?country=` optional filters are included — both already
exist on `ClubPage`, and adding them as plain `WHERE`-clause equality
conditions ANDed alongside the cursor filter doesn't complicate the
cursor's own correctness (they don't participate in ordering or
tiebreaking, only in which rows are eligible at all). Default page size
20, max 50 — the same deliberate numbers `feed/dto/feed-query.dto.ts`
chose, reused here for consistency across the codebase's list endpoints
rather than re-derived from scratch (Section 5.5 doesn't specify
numbers either way).

`GET /clubs` and `GET /clubs/:id` never select `members` (or the new
`affiliatedPlayers`) — same low-bandwidth discipline Section 5.5 already
applied to feed/comment lists in `feed.service.ts`'s `POST_SELECT`
comment. A club with thousands of members returned inline on every page
would be exactly the unbounded payload that discipline exists to
prevent. Member data is instead exposed by the dedicated, separately-
paginated `GET /clubs/:id/members` roster endpoint
(`sprint-2/club-fan-page-backend` — see "Club fan-page feed + roster"
below); it was never inline on `GET /clubs` / `GET /clubs/:id` and still
isn't.

---

## Verified Prisma behavior backing `joinClub`'s idempotency

This PR's brief required directly testing, not assuming, what Prisma's
implicit many-to-many `connect` does on a duplicate pair — see the
schema-bug section above for the first (more serious) thing that
investigation found. Once the relation was fixed to be a genuine
many-to-many, the same live probe was re-run against the corrected
schema:

```
Before connect. user.clubAffiliationId = null
After connect via ClubPage.members (fixed relation): user.clubAffiliationId = null (should be null)
Join-table rows after 1st connect: 1
Second connect: succeeded without throwing
Join-table rows after 2nd (duplicate) connect: 1 (should still be 1, not 2)
```

**Confirmed: Prisma's implicit-m2m `connect` does NOT throw on a
duplicate pair, and does not create a duplicate join-table row either.**
This is a real, meaningful difference from `Like`/`SavedPost`/`Follow`'s
own idempotency, all three of which rely on catching a genuine Postgres
`P2002` unique-constraint violation raised by an explicit model's
`create()` call. There is no equivalent exception to catch here — the
join table itself is implicit (no exposed Prisma model to call
`.create()`/`.findUnique()` on), and its underlying `connect` operation
is already silently idempotent at the row level.

That silence is exactly the problem for `memberCount`: a naive
"always increment on every successful `connect` call" would double-count
a repeat join, since `connect` itself gives no signal about whether it
inserted a new row or not.

**The guard `ClubsService.joinClub` actually uses**: a raw,
parameterized `INSERT INTO "_ClubMembership" ("A", "B") VALUES (...)
ON CONFLICT DO NOTHING` issued directly via `tx.$executeRaw` inside the
same interactive transaction as the conditional `memberCount` increment.
`$executeRaw` returns the number of affected rows — exactly 1 on a
genuine new insert, 0 on a duplicate — giving an atomic,
database-engine-enforced signal (backed by `_ClubMembership`'s own
unique index on `("A", "B")`) for whether this call actually created a
new membership. `memberCount` is only incremented when that count is
greater than 0.

An application-level `findFirst`-then-conditionally-`update` inside the
same transaction was considered and rejected: under Postgres's default
READ COMMITTED isolation, two concurrent `joinClub` calls for the same
`(userId, clubId)` could both observe "not yet a member" before either
commits, double-incrementing `memberCount` even though the join row
itself would stay singular (protected by the join table's own unique
index, independent of any transaction). The raw `INSERT ... ON CONFLICT
DO NOTHING` closes that exact race window by relying on the database
engine's own constraint enforcement, the same category of guarantee
`Like.@@unique([userId, postId])` gives `likePost` — just expressed
differently because there's no exposed model to raise `P2002` against
here.

This does rely on the exact generated join-table name (`_ClubMembership`)
and column order (`"A"` = `ClubPage.id`, `"B"` = `User.id`, alphabetized
by model name) — both confirmed directly against this PR's own migration
SQL (`20260819204443_fix_club_membership_relation/migration.sql`), not
guessed. If a future schema change ever renames the relation or either
model, this raw SQL would need updating alongside it — documented here
and in `clubs.service.ts`'s own comment so it isn't a silent trap.

---

## The join-only, no-leave gap — CLOSED by `sprint-2/club-leave`

Section 4.4 lists no `DELETE /clubs/:id/join` (or `/leave`) endpoint —
unlike `follow`/`like`/`save`, which are all `POST`+`DELETE` pairs in
their respective sections, club membership was `POST`-only in the Build
Plan as written. `sprint-2/club-pages` (this section originally) built
exactly `POST /clubs/:id/join` and nothing else, deliberately not adding
a symmetric `DELETE` speculatively — that would have been scope Section
4.4 didn't ask for at the time.

**That gap is now closed.** `DELETE /clubs/:id/join` (`ClubsService.
leaveClub`) is built, mirroring `joinClub`'s exact structure and
idempotency discipline: `assertClubExists` first (same 404 for a
non-existent `clubId`), a raw parameterized `DELETE FROM
"_ClubMembership" WHERE "A" = ... AND "B" = ...` issued via
`tx.$executeRaw` inside the same interactive transaction as a
conditional `memberCount` decrement, and idempotent success (never a
404) when leaving a club you're not a member of — the same reasoning
`unlikePost`/`unfollowUser`/`unsavePost` already established for their
own DELETE endpoints ("you don't have this membership" and "you
successfully ensured you don't have this membership" are the same
observable end state).

`memberCount`'s decrement is guarded two ways, deliberately layered:

1. The raw `DELETE`'s own affected-row count is checked first — the
   decrement is only attempted when `affected > 0`, exactly mirroring
   `joinClub`'s own "only mutate the counter when the row mutation
   actually did something" discipline for its `INSERT ... ON CONFLICT DO
   NOTHING`. This alone makes `leaveClub` idempotent.
2. The decrement itself uses `updateMany` with a `memberCount: { gt: 0
   }` where-clause guard — reusing `FeedService.unlikePost`'s exact
   `likeCount` floor-guard pattern (the Decision Log candidate that
   originally flagged this as the pattern to reuse), so `memberCount` can
   never go negative even in a hypothetical drift scenario.

**Verified against real Postgres** (`test/clubs.e2e-spec.ts`'s new
`DELETE /clubs/:id/join (leaveClub)` describe block, not just the mocked
unit suite): leaving a real membership removes the real `_ClubMembership`
row and decrements `memberCount` by exactly 1; leaving a club you were
never a member of is an idempotent 200 with `memberCount` unchanged,
confirmed never negative even across three repeated calls on a club
already at 0; a non-existent `clubId` still 404s; and a full `join ->
leave -> join -> leave` cycle lands both `memberCount` and the real
`_ClubMembership` row count back at their exact starting values after
each complete cycle, not just once at the end — proving `leaveClub`
leaves no residue that would prevent rejoining the same club.

### Guard reasoning for `DELETE /clubs/:id/join` — short confirmation, not a fresh argument

Unlike every other route in this module (each of which argues its guard
choice independently per this module's own stated practice), `DELETE
:id/join`'s guard choice is a short confirmation of `POST :id/join`'s
own conclusion above, not a genuinely new argument: every reason that
section gives for staying `JwtAuthGuard`-only — a `ClubPage` fan-page
membership is neither "a Banter Room" nor "a Community Group" under
Section 5.7's literal list, and it produces no visible content, only a
`memberCount` changing — applies at least as strongly to leaving as to
joining. If anything, leaving is more clearly non-safety-sensitive than
joining (it removes a relationship rather than creating one), so there's
no real tension here worth arguing fresh. `@UseGuards(JwtAuthGuard)`
only, no `GuardianConsentGuard`, same as `POST :id/join`.

---

## What's implemented

- **`GET /clubs`** — `@UseGuards(JwtAuthGuard)` only. Cursor-based
  (keyset) pagination, `{ cursor, limit, league, country }` query params,
  `{ items: ClubSummary[], nextCursor: string | null }` response.
  Ordered `name asc, id asc`. Each item:
  `{ id, name, league, country, logoUrl, memberCount }` — no `members`.
- **`GET /clubs/joined`** (CH-H59) — `@UseGuards(JwtAuthGuard)` only, same as
  `GET /clubs`. Exactly the clubs the caller is a member of, in one request:
  `{ items: [{ id, name, league, country, logoUrl, memberCount, joined: true, disabled }] }`,
  ordered `name asc, id asc`. No paging and no query parameters. It INCLUDES a club staff
  have disabled (members keep it, CH-H57), with `disabled: true` and never the date; it
  never returns a club the caller has not joined or has left. If one caller ever belongs to
  more than 200 clubs, only the first 200 by name come back (`JOINED_CLUBS_MAX` in
  `clubs.service.ts`). Declared BEFORE `GET /clubs/:id` in the controller so `joined` is never
  read as a club id. Why it exists: no client has to walk `GET /clubs` to find the caller's
  clubs (the old 20-page walk in Settings, Club representation missed any club past the 400th
  name). The web `listJoinedClubs` (Settings, Club representation; Bants "Create a room")
  calls it.
- **`GET /clubs/:id`** — `@UseGuards(JwtAuthGuard)` only. Same field
  shape as a list entry. 404 (`NotFoundException`) for a non-existent
  `:id`, never a silent null 200.
- **`POST /clubs/:id/join`** — `@UseGuards(JwtAuthGuard)` only.
  `HttpCode(200)` (idempotent toggle, same reasoning as
  `POST /posts/:id/like`/`/save` and `POST /users/:id/follow` — doesn't
  always "create a resource" on a given call). Response:
  `{ clubId, joined: true, memberCount }`. Idempotent (verified,
  see above): joining twice never double-increments `memberCount`,
  never errors. 404 for a non-existent `:id`, checked before any write.
  No `Notification` created — joining a club isn't on Sprint 2's
  notification-trigger list (follow/comment/like only, per `CLAUDE.md`).
- **`DELETE /clubs/:id/join`** (`sprint-2/club-leave`) —
  `@UseGuards(JwtAuthGuard)` only, same reasoning as `POST :id/join` (see
  the short-confirmation guard section above). `HttpCode(200)`. Response:
  `{ clubId, joined: false, memberCount }`. Idempotent: leaving a club
  you're not a member of is a 200 with `memberCount` unchanged, never a
  404 — same convention as `unlikePost`/`unfollowUser`/`unsavePost`. 404
  for a non-existent `:id`, identical to `POST :id/join`'s own case. No
  `Notification` created or removed — consistent with `POST :id/join`
  never creating one either.

---

## Verification

**Correction (`sprint-2/e2e-test-infrastructure`, superseding the
paragraph below):** this section originally claimed "real HTTP
verification against live Postgres/Redis via docker-compose, not
mocked." That claim was inaccurate. What this PR (`sprint-2/club-pages`)
actually built and ran was `clubs.controller.http.spec.ts` (HTTP-layer
routing/guard/DTO-validation coverage with `ClubsService` entirely
mocked — `{ provide: ClubsService, useValue: <mocked object> }`, no real
Prisma or Postgres involved) and `clubs.service.spec.ts` (service-logic
coverage against a hand-built mock `PrismaService`). No test file, script,
or committed artifact in this codebase ever actually connected to a real
Postgres instance before `sprint-2/e2e-test-infrastructure`. The
"Confirmed live, end to end" bullets below describe a real database
connection and real HTTP requests that, as far as this codebase's own
history can verify, never actually happened — treat them as an inaccurate
narrative, not evidence.
**What is newly, genuinely true as of `sprint-2/e2e-test-infrastructure`:**
`services/api/test/clubs.e2e-spec.ts` now provides real, passing coverage
(against a real Postgres instance, real HTTP requests via `supertest`, no
mocked `PrismaService` anywhere in its `TestingModule`) for exactly the
scenario this module's own raw-SQL risk centers on: `POST
/clubs/:id/join` called twice for the same (user, club) pair, asserting
against the real `_ClubMembership` table directly that exactly one row
exists and `ClubPage.memberCount` is exactly one higher than its starting
value, not two — plus two-different-users-joining, the unmocked
`JwtAuthGuard` 401 case, and a real 404 for a non-existent club. The
pagination-boundary and field-shape claims in the bullets below remain
**e2e-uncovered** — an intentionally deferred backlog item per
`test/README.md`'s guiding principle, not something this PR closes. See
`test/README.md` for the full explanation of what belongs in the mocked
unit suite versus the e2e layer.

**`sprint-2/club-leave` extends this same `test/clubs.e2e-spec.ts` file**
with a `DELETE /clubs/:id/join (leaveClub)` describe block, same
real-Postgres, no-mocked-`PrismaService` discipline as the `POST
:id/join` coverage above: leaving a real membership (row genuinely gone
from `_ClubMembership`, `memberCount` down by exactly 1, both checked
directly against Postgres, not inferred from the HTTP response);
idempotent leave-when-not-a-member (200, `memberCount` unchanged,
confirmed never negative across three repeated calls against a club
already at `memberCount: 0` — the specific boundary case the
`updateMany`-with-a-floor-guard decrement exists for); a 404 for a
non-existent `clubId`, matching `POST :id/join`'s own case; the unmocked
`JwtAuthGuard` 401 case; and a full `join -> leave -> join -> leave`
cycle asserting both `memberCount` and the real `_ClubMembership` row
count return to their exact starting values after each complete cycle
(not just once at the very end), the same "no drift across a real
operation sequence" proof `test/counters.e2e-spec.ts` established for
likes/comments, applied here for the first time to club membership. This
block deliberately does **not** reuse this file's own pre-existing
`registerAndLogin()` helper — four of its five scenarios need their own
distinct user, which would have pushed this file's total real `POST
/auth/register` calls past `AuthThrottlerGuard`'s hardcoded 5-requests/
60s limit (the same real, discovered gap `test/README.md` already
documents for `feed-reactions.e2e-spec.ts`/`follow.e2e-spec.ts`/
`counters.e2e-spec.ts`). Instead it adds its own `createUser()` helper,
identical in shape to those three files' own (seed a `User` row directly
via Prisma, mint a real access token via the real, unmocked
`TokenService` pulled from the test's own DI container) — see that
helper's own comment in `test/clubs.e2e-spec.ts` for the full reasoning,
including why the pre-existing `registerAndLogin()`-based tests above it
were left untouched rather than migrated too (their own 4 calls stay
comfortably under the limit on their own).

<details>
<summary>Original (inaccurate) verification narrative — kept for history, not to be trusted as evidence</summary>

Real HTTP verification against live Postgres/Redis via docker-compose,
not mocked — a real `dist/main.js` server, a real `User` row and five+
`ClubPage` rows inserted directly via Prisma (no `POST /clubs` endpoint
exists in Section 4.4 to create them through the API — same "seed
directly via Prisma" pattern this codebase already uses for every other
model with no create-endpoint), tokens minted with the `jsonwebtoken`
library against the real `JWT_SECRET`, matching `TokenService`'s exact
`{ sub, role }` payload shape. Confirmed live, end to end:

- `GET /clubs` with no bearer token → 401.
- Pagination at a real boundary: five seeded clubs (`Alpha FC` …
  `Zeta FC`, alphabetically), `limit=2` — page 1 returns exactly
  `[Alpha FC, Beta FC]` with a non-null `nextCursor`; page 2 (using that
  cursor) returns exactly `[Gamma FC, Mu FC]`; page 3 returns exactly
  `[Zeta FC]` with `nextCursor: null`. `?league=`/`?country=` filters
  correctly exclude a sixth seeded club in a different league/country.
- `GET /clubs/:id` returns the exact club; field set confirmed to be
  precisely `{country, id, league, logoUrl, memberCount, name}` — no
  `members` leak, nothing else. Non-existent `:id` → 404.
- `POST /clubs/:id/join` baseline `memberCount` confirmed 0 in Postgres
  before joining; 1st join → `200 { joined: true, memberCount: 1 }`;
  2nd and 3rd (duplicate) joins → still `200`, still `memberCount: 1`,
  read back directly from Postgres after each call, not inferred from
  HTTP responses alone. Exactly 1 row in `_ClubMembership` after three
  join calls (raw `SELECT COUNT(*)` against the join table). `User.
  clubAffiliationId` confirmed still `null` after joining — the exact
  regression the schema-bug fix above exists to prevent, checked live,
  not just asserted in a comment.
- `POST /clubs/:id/join` on a non-existent club → 404.
- `DELETE /clubs/:id/join` → 404 (no route exists — the join-only, no-
  leave gap documented above, confirmed live rather than just claimed).

</details>

Also covered by committed Jest suites:

- `clubs.service.spec.ts` — `listClubs` (ordering, lean-select
  discipline, cursor-filter shape combined with league/country filters,
  malformed-cursor rejection), `getClubById` (404), `joinClub`
  (404-before-any-write, the genuine-insert-increments case, the
  duplicate-insert-does-not-increment case, and a sequential
  double-join integration-style test asserting `memberCount` ends up
  exactly 1 higher than baseline, never 2 — using a stateful mock that
  tracks `memberCount` across calls the same way the real transaction
  would).
- `clubs.controller.http.spec.ts` — HTTP-layer coverage for all four
  routes (updated by `sprint-2/club-leave` — the "`DELETE
  /clubs/:id/join` 404s, no route registered" test from `sprint-2/
  club-pages` was replaced, not kept alongside the new route, since that
  route now genuinely exists): query-param pass-through, pagination
  validation (`limit` bounds), 404 propagation, route-ordering (`GET
  /clubs/:id` vs `POST /clubs/:id/join` — confirmed `getClubById` is
  never called when the request is actually a join), idempotent
  double-join and double-leave at the HTTP layer, and 404 propagation for
  both `POST` and `DELETE :id/join`.
- `clubs.service.spec.ts` (`sprint-2/club-leave` addition) — `leaveClub`:
  404-before-any-write (mirroring `joinClub`'s own first test), the
  genuine-delete-decrements case, the delete-affects-zero-rows-does-not-
  decrement (not-a-member) idempotency case, and a dedicated
  never-negative test that simulates a stale membership row existing
  even though `memberCount` is already 0 (the exact hypothetical drift
  scenario the `updateMany` floor guard defends against, mirroring
  `FeedService.unlikePost`'s own `likeCount` floor-guard test precedent).

Full `services/api` suite after `sprint-2/club-pages`: 32 suites / 327
tests, 0 failures. After `sprint-2/club-leave`'s changes: **34 suites /
344 tests, 0 failures** (mocked unit suite; re-measured directly, not
assumed — see `CLAUDE.md`'s Sprint 2 status bullet for the running
baseline). The real-Postgres e2e suite (`npm run test:e2e`) went from 6
suites / 25 tests to **6 suites / 30 tests, 0 failures** — same suite
count (this PR extends `test/clubs.e2e-spec.ts`, doesn't add a new file),
5 new passing tests for `leaveClub`.

---

## Club fan-page feed + roster (`sprint-2/club-fan-page-backend`, closes the backend half of Decision Log #157; Decision Log #217)

`sprint-2/club-fan-page-design` (PR I1) built the Club — Fan Page screen
with a club feed and a member roster, both on dummy data, flagged: no
backend reads `Post.clubPageId`, and there's no roster endpoint. This
branch builds both — two genuine additions beyond Section 4.4's literal
endpoint list, same category as `DELETE /clubs/:id/join` before them.

### `GET /clubs/:id/feed`

The club fan-page feed: every `Post` whose `clubPageId` matches,
newest-first, keyset-paginated. **Not** the same as `GET /posts/feed`
(Section 4.3), which is scoped to the caller's own posts + follows and
deliberately never reads `Post.clubPageId` (`feed/README.md` point 2).

- **Delegates to `FeedService.getClubFeed`**, not reimplemented in
  `ClubsService`. `ClubsModule` now imports `FeedModule` (which exports
  `FeedService` for the first time — no import cycle, `FeedModule` imports
  neither `ClubsModule` nor `AuthRegistrationModule`). This makes the
  response shape **identical to `GET /posts/feed`**:
  `{ items: FeedPostWithViewerState[], nextCursor }` — including the
  per-caller `isLiked` / `isSaved` / `author.isFollowing` viewer state
  (Decision Log #153). "Paginated consistently with `GET /posts/feed`"
  taken literally: same cursor util, same `createdAt desc, id desc`
  order, same 20/50 page size, same `POST_SELECT`. `getFeed` and
  `getClubFeed` now share a private `paginatePostsWithViewerState` helper
  (they differ only in the WHERE clause) — the same "two callers,
  identical shape, factor once" call `UsersService.toFollowPage` made.
- **`JwtAuthGuard` only** — reading a club's feed is no more
  safety-sensitive than `GET /clubs` or `GET /posts/feed`, both
  `JwtAuthGuard`-only. `ClubsController` calls
  `ClubsService.assertClubExists(id)` first, so a non-existent `:id` is a
  404 matching `GET /clubs/:id`.
- **No restricted-pending-minor content filter needed here.** `POST
  /posts` is `GuardianConsentGuard`-gated (Decision Log #21), so a
  restricted-pending minor has no posts to surface in any feed —
  club-scoped or otherwise.
- **Scope is `clubPageId` alone**, not intersected with club membership —
  a club's fan-page feed shows the club's posts to anyone who can open
  the page, the same as every other social platform's club/team page.
  `GET /posts/feed`'s own follow-scoping doesn't apply here (that's the
  personalized home feed; this is a place).

### `GET /clubs/:id/members` — the roster (Decision Log #217)

**Members only (Decision Log #953).** The roster is shown to members of that club: someone who has not joined gets a `403`
with code `club_members_only` and nothing from the list. For an adult caller, under-18 members on the page are also subject
to the daily limit on different under-18 people shown (`users/README.md`); a page may come back shorter.

Keyset-paginated list of the club's members, `{ id, displayName,
isFollowing }` per entry — the same narrow `{ id, displayName }` select
`UsersService.FOLLOW_USER_SELECT` / `FeedService.POST_AUTHOR_SELECT`
already use for "what any other user sees about someone else." No
`@handle` / avatar (no such `User` column — parked backend requirements,
Decision Log #58).

`isFollowing` is the caller's own follow state for each member
(Decision Log #224), resolved with one batched `Follow` lookup over the
page's member ids; the caller's own entry is never looked up and is
always `false`. Requires `@CurrentUser()` on the controller. Each entry also carries `followRequested`, the same
yes/no the profile gives (a waiting follow request to an under-18 member, or a decline under 30 days old; a wait and
a decline look the same), from one more batched lookup (`users/follow-request-state.util.ts`); false when
`isFollowing` is true and for the caller's own entry.

- **Schema judgment call — roster = `ClubPage.members`, NOT a
  "represented club" field.** The Fan Page design captions the roster
  "users whose represented club is this club," but confirmed live: there
  is **no represented-club field or endpoint**. Decision Log #74's
  selector is designed, not built; `User.clubAffiliationId` (the closest
  existing column) is a single nullable FK that **nothing in this
  codebase reads or writes**. `ClubPage.members` (the implicit
  `_ClubMembership` m2m that `POST /clubs/:id/join` populates and
  `memberCount` caches) is the only populated club-membership mechanism —
  it's what `memberCount` counts and what the Fan Page header shows — so
  the roster is fan-page membership. Flagged as a Decision Log candidate
  (#217): when represented-club lands, whether the roster should show
  fans vs. representers is a real open question, not pre-decided here.
- **Restricted-pending minors are excluded from the roster** (CLAUDE.md
  non-negotiable #1; Section 8.3 — a minor's profile isn't visible
  outside the guardian relationship before consent). A restricted-pending
  minor *can* join a club (`POST /clubs/:id/join` is `JwtAuthGuard`-only,
  not `GuardianConsentGuard`), so without this filter they'd surface by
  `displayName` to any authenticated caller — the same category of leak
  `UsersService.assertFollowGraphVisible` closes for a restricted-pending
  minor's own follower/following graph (Decision Log #31/#41). The filter
  is `OR: [{ isMinor: false }, { guardian: { consentStatus: 'confirmed' } }]`
  — a non-minor, or a minor with a confirmed Guardian row, is visible;
  everything else (pending guardian, or the data-invariant no-Guardian
  case) is excluded.
  - **Consequence, accepted and flagged:** the visible roster can be
    shorter than `ClubPage.memberCount` (which counts raw
    `_ClubMembership` rows). `memberCount` is explicitly "not
    authoritative in isolation" per its own `schema.prisma` comment, and
    restricted-pending minors joining clubs is an edge case — so this is
    documented rather than reconciled.
  - **Known inconsistency, flagged not fixed here:** `GET
    /users/:id/followers` / `/following` do **not** apply the same
    per-entry filter to their follower/followee list entries (they only
    hide the whole graph when the profile *owner* `:id` is a
    restricted-pending minor). Whether those list entries should get the
    same treatment as this roster is a real open question — out of scope
    for this branch, noted in Decision Log #217.
- **Pagination: alphabetical by `displayName`, `id` tiebreaker** — the
  same "no timestamp on the model, order by name" approach `GET /clubs`
  itself uses. `User` has `createdAt`, but that's account-creation time,
  not "joined this club" time; the implicit `_ClubMembership` table has
  only its `A`/`B` id columns, no `createdAt`. Reuses
  `clubs/cursor.util.ts`'s `{ name, id }` cursor envelope verbatim (name
  = displayName) — no third cursor shape invented.
- **`JwtAuthGuard` only**, same reasoning as `GET /clubs`. No
  `@CurrentUser()` — unlike `GET /clubs`, this endpoint carries no
  per-caller field in its response.

### Verification (`sprint-2/club-fan-page-backend`)

Mocked unit (`feed.service.spec.ts` +6 for `getClubFeed`,
`clubs.service.spec.ts` +6 for `getClubMembers`,
`clubs.controller.http.spec.ts` +7 for the two new routes — the HTTP spec
also now provides a mocked `FeedService`): scope-is-clubPageId-alone,
limit clamping, cursor filter shape ANDed with the club scope, viewer-state
passthrough, empty-page short-circuit; roster ordering + lean select +
restricted-pending exclusion `where` shape + cursor filter + malformed-cursor
400; and the controller wiring for both routes (404 propagation from
`assertClubExists` / `getClubMembers`, DTO validation, no route collision
with `GET /clubs/:id`).

Real e2e, against real Postgres (`test/clubs.e2e-spec.ts`'s new
`GET /clubs/:id/feed + GET /clubs/:id/members` describe block — this
exercises a Prisma relation filter over the implicit `_ClubMembership`
join table, category 3 of `test/README.md`'s guiding principle): the club
feed returns only `clubPageId`-matching posts newest-first with real
`isLiked`/`isFollowing` state and no `passwordHash`/`isMinor` leak on the
embedded author; keyset pagination through a real cursor; 404 + 401. The
roster returns adult members alphabetically, **excludes** a genuinely-seeded
restricted-pending minor member (with `memberCount` still counting all 3
raw rows), **includes** a minor whose guardian consent is `confirmed`, and
keyset-paginates + 404s.
Mocked suite: **42 suites / 508 tests, 0 failures** (up from 489). e2e
suite: **9 suites / 71 tests, 0 failures** (`test/clubs.e2e-spec.ts`:
13 → 19 tests; no new spec file — 71 is the directly-measured current
full-e2e total).

---

## Per-caller `joined` on `GET /clubs` + `GET /clubs/:id` (`sprint-2/clubs-joined-flag`, closes Decision Log #154)

`GET /clubs` and `GET /clubs/:id` now return one extra boolean per club,
telling the **calling user** whether they're already a member:

- `joined` — a `ClubPage.members` relation row exists for `(this club,
  the calling user)`

Not a stored column — computed per request. `CLUB_SELECT` / `ClubSummary`
are unchanged; the returned shape is the new intersection type
`ClubSummaryWithViewerState`.

### Why this was a real gap

`GET /clubs` could tell you a club's `memberCount` but not whether *you*
were one of those members — only `POST`/`DELETE /clubs/:id/join`'s own
`JoinState` response carries that. So `apps/web`'s club-picker / any
future "my clubs" surface had the identical problem the feed had before
Decision Log #153: no way to render a join button in the right state on
load. This is the exact sibling gap PR #136's report flagged (Decision
Log #153's own text names it: "GET /clubs (ClubSummary) has the identical
gap — no per-user 'joined' field").

### No N+1

`listClubs(query, userId)` → after the club page resolves and the
lookahead row is trimmed, one batched query:

```
clubPage.findMany({
  where: { id: { in: clubIds }, members: { some: { id: userId } } },
  select: { id: true },
})
```

returns exactly the subset of the page's ids the caller is a member of →
a `Set` → one `.map` over the page. A zero-club page skips the query
entirely (same short-circuit `feed.service.ts`'s `attachViewerState`
uses).

`getClubById(clubId, userId)` — one club, so one `findFirst` existence
check. The 404 for a missing club is still thrown **before** the
membership lookup.

**Plain Prisma relation filter, not raw SQL.** `joinClub`/`leaveClub`
need raw `$executeRaw` against `"_ClubMembership"` only for the atomicity
an `INSERT`/`DELETE` + `memberCount` update requires — a read-only
existence check has no such need, so `members: { some: { id } }` is the
right tool.

### Controller change

`clubs.controller.ts` — both `list` and `getById` gained `@CurrentUser()
user: AccessTokenPayload`, mirroring exactly what PR #136 did for
`feed.controller.ts`'s `getById`. `JwtAuthGuard` already attaches
`request.user`; no new guard wiring.

### `apps/web` not touched

Updating `apps/web/src/api/clubs.ts`'s `ClubSummary` type and wherever
club "joined" state is currently locally tracked is a separate follow-up
— the same two-PR split Decision Log #153 used.

## Status update — roster excludes inactive accounts (`sprint-2/account-deactivation-backend`, Decision Log #221)

`VISIBLE_CLUB_MEMBER_FILTER` (used by `GET /clubs/:id/members`) gains
`accountStatus: 'active'` alongside the existing restricted-pending-minor
`OR` clause. A user who joined a club fan page while active and then
deactivated no longer surfaces by `displayName` in the roster. Same
`memberCount`-can-exceed-the-visible-roster note as the restricted-pending
case (Decision Log #217); reverses on reactivation.

## Club name search (one rule everywhere, R133, Decision Log #829)

`findClubIdsByName` (`club-name-search.ts`) is the only club-name matcher used by people-facing search: the typed
text must start a word of the official name; case, accents, `&` and punctuation are ignored; no nicknames or
aliases. It is used by `GET /clubs?q=` (the web Clubs page, the sign-up club picker and the Leaderboard club filter
all call it, each debounced and server side across the whole catalogue) and by `GET /search` (clubs scope,
`SearchService.searchClubs`, same ids then the usual name/id keyset). The admin list (`GET /admin/clubs`) keeps
`'substring'` on purpose. Mid-word text ("ham" for Fulham) matches nothing in any of them.

## Disabled clubs (CH-H57, Decision Log #937)

`ClubPage.disabledAt` (nullable; null = enabled) is the switch staff use instead of deleting a club (founder decision
2026-12-16; there is still no delete route). It is written only by `PATCH /admin/clubs/:id/disable` and `/enable` and is
never touched by `scripts/seed-clubs.ts`. A disabled club is left out of `GET /clubs` (and so the sign-up and profile
pickers and the Leaderboard club filter), of `?q=` and of `GET /search`, and cannot be joined (`assertClubJoinable`, used by
join and sign-up, answers the same 404 as a missing club), picked as the Preferred Club or newly represented. Everything
for people who already belong keeps working (`assertClubExists`, `GET /clubs/:id`, the feed, the roster, leaving, the
Bants room, standings, `memberCount`). The admin list still returns it, and the duplicate rule still counts it.

### What a disabled club still shows, and what is refused (CH-H58, founder decision 2026-12-17)

- `GET /clubs/:id` also returns `disabled: boolean`: true when `disabledAt` is set, never the date. Everyone who can open the
  club page gets it (a link to a disabled club still resolves, for its members). `GET /clubs` never lists a disabled club, so
  its entries carry no such field. The web club page shows a non-member of a disabled club the line "This club isn't available
  right now." in the place of the Join button; a member sees the page as before and Leave still works.
- Creating a NEW club-scoped Bants room (`POST /banter-rooms` with `scopeType: 'club'`) for a disabled club is refused for
  everyone, members included, with the same `404 Club not found` as an unknown club (`BanterService.resolveScopeTarget`).
  Rooms made before the club was disabled keep working for their members.
- A sign-up that picked a club which is disabled by the time the emailed link is opened still makes the account without a
  club; `POST /auth/verify-email` then answers `clubUnavailable: true` and the confirmed screen says so (see the auth README).

