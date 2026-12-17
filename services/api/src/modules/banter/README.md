# banter module

Build target: **Sprint 3** — Section 4.4 of the MVP Build Plan (Club &
Banter Service), the `/banter-rooms` half. (The `/clubs` half shipped in
Sprint 2 on `ClubsModule`.) Built by `sprint-3/banter-rooms-backend`
(backend-api, 2026-09-09). Extended by `sprint-3/banter-room-topics`
(backend-api, 2026-09-29), which resolves **Decision Log #276** — the
`Topic`/`BanterRoomTopic` schema addition and `POST /banter-rooms/:id/topics`,
Section 4.4's originally-named but previously-unbuilt route.

Backs the "well-developed Figma Banter frames" (Log Book Section 23.1) and
`apps/web`'s existing disclosed-stub `BanterPage.tsx` — a later
`figma-to-code` pass wires that page to these endpoints; this PR is
backend only.

## Schema change — one new model, one migration

`BanterRoom` (Section 3) has `memberCount` but **no join table**, so
nothing recorded *which* users joined a room — and "My Bants" (Build Plan
Section 6, Sprint 3) requires exactly that. `sprint-3/banter-rooms-backend`
adds **`BanterRoomMember`** (migration
`20260909003336_add_banter_room_member`):

```prisma
model BanterRoomMember {
  id           String     @id @default(uuid())
  userId       String
  user         User       @relation(fields: [userId], references: [id], onDelete: Cascade)
  banterRoomId String
  banterRoom   BanterRoom @relation(fields: [banterRoomId], references: [id], onDelete: Cascade)
  joinedAt     DateTime   @default(now())

  @@unique([userId, banterRoomId])
}
```

**Why an explicit join model, not an implicit Prisma m2m** (like
`ClubPage.members` / `_ClubMembership`): the implicit route caused a real
silent-relation-merge bug on `ClubPage.members` (see `schema.prisma`'s
comment there) and forced `ClubsService.joinClub` into raw `$executeRaw`
for idempotency, because this Prisma version does **not** throw on a
duplicate implicit-m2m `connect`. An explicit model — the exact shape of
`Like` / `SavedPost` / `Follow` — gives `joinRoom` a plain **P2002-catch**
idempotency mechanism (identical to `FeedService.likePost`) and a real
`joinedAt` timestamp to keyset-paginate "My Bants" by. `joinedAt` is a
flagged addition beyond Section 3's literal field list — the same flag
`Like.likedAt` / `SavedPost.savedAt` / `Follow.createdAt` already carry,
for the same reason (Section 5.5 needs a column to order a list endpoint
by). **Decision Log #275.**

Both FKs are `onDelete: Cascade` per Decision Log #44 — a `User` delete
cascades these rows away with **no** change to
`AccountDeletionSweepService` (it relies on Postgres-level cascade; its
`P2003` catch stays a defensive fallback, never hit here).

`BanterRoom.createdBy` stays a bare `String` (not a `User` `@relation`),
exactly as Section 3 scaffolded it — making it a real FK would pull room
creation into the Decision Log #44 cascade scope for no MVP benefit.
Flagged, not changed.

`User` / `Guardian` safeguarding fields are **untouched** — the schema
diff is one new model plus two mechanical reverse-relation array fields
(`BanterRoom.members`, `User.banterRoomMemberships`) and tightened `//`
comments.

## Scope target (`sprint-3/banter-room-scope-ref`, resolves Decision Log #276 item b)

`BanterRoom` gains two nullable columns (migration
`20261003083646_banter_room_scope_ref`, additive):

- **`scopeRef`** — the id of the real entity the room is about. Not a
  foreign key: a polymorphic column can't carry one per `scopeType`, so
  the pairing is enforced in `BanterService.resolveScopeTarget`.
- **`scopeName`** — a denormalized snapshot of that entity's display name.

### What can be referenced — and why only clubs

The brief asked for club / league / country. The schema has **one**
entity table that fits: `ClubPage`. There is **no `League` or `Country`
table** — `ClubPage.league` and `ClubPage.country` are free text. Inventing
those tables here would be a schema decision for the founder, so:

| `scopeType` | `scopeRef` | Behaviour |
| --- | --- | --- |
| `club` | **required** | Must be a real `ClubPage` (404 otherwise), and the caller must be a member of it (403 otherwise). |
| `league` | rejected (400) | No League table exists yet. Stored `null`/`null`, as before. |
| `country` | rejected (400) | No Country table exists yet. Stored `null`/`null`, as before. |
| `topic` | rejected (400) | Never entity-scoped. |

A `scopeRef` that contradicts its `scopeType` is a **400, not silently
dropped**: a client that sends one has the wrong model of the room, and
the response should say so.

**Consequence worth knowing:** a club-scoped room now requires a club. Before
this PR `scopeType: 'club'` was a free-text category with no club behind it.
Any client that created club rooms without a `scopeRef` will now get a 400.

### Affiliation

"Affiliated" means a `ClubPage.members` row for the caller — the only
club-membership mechanism that is actually populated (`POST /clubs/:id/join`).
`User.clubAffiliationId` is **not** consulted: nothing writes it, so reading
it would make the check always fail. The brief asked to mirror the check used
for `BanterRoom.createdBy`, but there is none — `createdBy` is only the
caller's own id, with no ownership or affiliation test. This is therefore a
new check, not a copy of an existing one.

### Keeping `scopeName` honest

`scopeName` is written from the live `ClubPage.name` on create. On every
room read (`listRooms`, `getMyRooms`, `getRoomById`), `syncScopeNames`
re-resolves the names of the club-scoped rooms in one batched `ClubPage`
read. Any row whose stored snapshot disagrees is written back with one
`updateMany` per renamed club, and the fresh name is returned. This was
chosen over a periodic job: a stale label is only ever *seen* on a read,
and the write is idempotent and touches only rows that have actually drifted.

Caveats, flagged rather than solved:

- A room nobody reads keeps a stale snapshot until someone does. Nothing
  reads `scopeName` outside these endpoints, so this is cosmetic, but it is
  not a guarantee that every stored row is current.
- There is no club-rename endpoint. Renames happen out-of-band, which is
  exactly the case the sync exists for.
- A `ClubPage` with no matching row keeps its stored snapshot. No ClubPage
  deletion path exists today.

### Serialization

`scopeRef` and `scopeName` are in `ROOM_SELECT`, so they appear on every
room response. No admin surface selects `BanterRoom`, so there was no other
serialization to update.

### Still open

- A `League` or `Country` entity table, which would let those two scope
  types reference something real. A founder/schema decision.

## Topics (`sprint-3/banter-room-topics`, resolves Decision Log #276)

Decision Log #276 flagged two gaps in the original `sprint-3/banter-rooms-backend`
PR: (1) no `Topic` entity, so `POST /banter-rooms/:id/topics` could not be
built; (2) no `scopeRef`/`scopeName` target field on `BanterRoom`. **This
PR resolves (1) only** — (2) remains open, unchanged, still flagged below.

### Schema — two new models, one migration

Migration `20260929001933_add_banter_room_topics`, purely additive (two
`CREATE TABLE`s, two unique indexes, two foreign keys, zero `ALTER`/`DROP`
on any existing table):

```prisma
model Topic {
  id             String            @id @default(uuid())
  name           String
  nameNormalized String            @unique
  createdAt      DateTime          @default(now())
  rooms          BanterRoomTopic[]
}

model BanterRoomTopic {
  id           String     @id @default(uuid())
  banterRoomId String
  banterRoom   BanterRoom @relation(fields: [banterRoomId], references: [id], onDelete: Cascade)
  topicId      String
  topic        Topic      @relation(fields: [topicId], references: [id], onDelete: Cascade)
  createdAt    DateTime   @default(now())

  @@unique([banterRoomId, topicId])
}
```

Plus `BanterRoom.topics BanterRoomTopic[]`. A genuine addition beyond
Section 3's literal 20-entity list, flagged per CLAUDE.md's "the data
model is a fixed spec" rule — the same category of flagged addition
`CommunityGroup`/`BanterRoomMember` already made. `User`/`Guardian`
safeguarding fields are untouched — neither `Topic` nor `BanterRoomTopic`
references `User` at all.

**Checked, not assumed, that this is a genuinely different concept from
`Hashtag`/`PostHashtag`** (search module, `sprint-4/trending-topics-backend`)
before building a second, parallel model: `Hashtag` rows are auto-EXTRACTED
from free `Post.contentText` via a `#(\w+)` regex scan and exist purely to
power `GET /trending`'s windowed decay aggregation — a rolling popularity
signal over post text. A Banter Room Topic is a manually CURATED,
creator-attached categorization tag with a completely different lifecycle
(no decay/trending concept, no `postCount`). Reusing `Hashtag` here would
conflate two unrelated concerns; kept as two separate models.

### Cardinality — a real judgment call: many-to-many, not a single nullable FK

`BanterRoomTopic` is an **explicit join model** (never an implicit Prisma
m2m — see `ClubPage.members`'s own real silent-relation-merge-bug
precedent), mirroring `BanterRoomMember`/`CommunityGroupMember`/`Like`/
`SavedPost`/`Follow`'s exact shape: a surrogate `id` + `@@unique` composite
for P2002-catch idempotency.

**Many-to-many was chosen over a single nullable `BanterRoom.topicId` FK**,
argued explicitly rather than picked by default:

1. Section 4.4's own route is named `POST /banter-rooms/:id/topics` —
   **plural**, a collection-style sub-resource (the same shape this
   codebase already uses for a genuinely multi-valued relationship —
   compare `GET /banter-rooms/:id/posts`, a collection under a resource).
   A single-FK design would more naturally be expressed as
   `PATCH /banter-rooms/:id { topicId }`, which Section 4.4 does not name.
2. `scopeType` (`club | league | country | topic`) already IS the
   single-value categorization axis for a room. Topic is the orthogonal,
   genuinely multi-valued axis — a room built around a topic-scoped
   conversation ("Transfer Deadline Day Chat") plausibly touches more
   than one topical tag at once ("Transfers" + "Deadline Day"), and
   nothing in `scopeType`'s own four-value enum forces a 1:1 relationship.
3. The alternative (a single nullable `topicId` FK) was considered and
   rejected on both points above — it would need a different endpoint
   shape than the one Section 4.4 already names, and it would collapse a
   real multi-tag use case into a single label.

### `POST /banter-rooms/:id/topics` — find-or-create + attach, and a real bug found + fixed

Each `name` in the request body is **find-or-created** against `Topic` by
its normalized (trim + lowercase) form — the same
`CommunityGroup.nameNormalized` dedup concept `CommunityGroupsService.createGroup`
already establishes, but resolved via `upsert`, not create-then-catch (see
below for why). A `Topic` name collision is never a client-facing error
the way a duplicate `CommunityGroup` name is — `Topic` has no "who owns
this name" concept to protect.

**A real, reproduced bug, not a hypothetical one.** The first
implementation of `attachTopics` ran the whole batch's find-or-create +
attach inside **one shared** `$transaction`, catching a `P2002` from
`Topic.create` and then issuing a `findUnique` recovery read **on the
same transaction client**. `test/banter.e2e-spec.ts`'s own genuine
concurrent-attach test (two different rooms attaching the same brand-new
topic name at once, via `Promise.all`) caught this immediately: one of
the two requests failed with a real `500`, not the expected `200`. Root
cause, confirmed directly (not assumed): **Postgres aborts an entire
transaction the instant any query inside it fails** (a real
unique-constraint violation from a concurrent writer, here) — every
further command issued on that same transaction is then rejected until it
ends. Catching the error at the application layer and issuing a
*different* query on the *same* now-aborted transaction throws a second,
unrelated error on that very next query, which the original code's catch
block didn't handle.

**`upsert` alone is not sufficient either — also confirmed empirically,
not assumed safe.** Switching `Topic.create`/`findUnique` to a single
atomic `Topic.upsert` (an `INSERT ... ON CONFLICT DO UPDATE` at the SQL
level, the same pattern `hashtag.util.ts`'s own `recordPostHashtags`
already uses) removes most of the risk, but a standalone script run
directly against this project's real Postgres instance still hit a raw
`P2002` escaping `$transaction()` on 1 of 5 runs under genuine concurrent
load — a documented Postgres `ON CONFLICT` caveat (the conflict check can
still race a not-yet-committed concurrent transaction), not a Prisma bug.

**The actual fix**: each `name` gets its **own** transaction
(`attachOneTopic`), containing exactly one `Topic.upsert` + one
`BanterRoomTopic.upsert` (idempotent by construction — `update: {}`/`{
name }`, never a `create`-then-catch). If that whole transaction still
fails with `P2002` (the rare residual race above), the ENTIRE transaction
is retried from scratch, up to 3 times — a fresh transaction on retry
sees the now-committed winning row and completes normally via the
`upsert`'s own update branch. Proven fixed by re-running the exact e2e
test that caught the original bug, now passing reliably. The response
returns the room's **full current topic list** (not just the
newly-attached ones), read fresh after all per-name transactions commit,
so a client can simply replace its local state.

### Permission model — a real judgment call, argued explicitly

**Only the room's creator (`BanterRoom.createdBy`) may attach topics** —
not any member, and not any consent-confirmed authenticated user (403
otherwise, settled AFTER the standard 404-before-403 existence check).

- Mirrors `GrassrootsService.createFixture`'s own "you manage what you
  created" ownership model — the closest analogous precedent this
  codebase has for who may mutate a record's own metadata (Decision Log
  #255's own team-creator-only reasoning for fixture/result actions).
- Avoids compounding the spam/safeguarding concern this module's own
  README already flags (judgment call 1, below) about unbounded
  room-metadata mutation on a minors' platform — if any authenticated
  user could tag any room, the surface for abuse would be strictly
  larger than the already-flagged room-creation one.
- **"Any member may attach topics" was considered and rejected** — no
  analogous "shared metadata, editable by any member" precedent exists
  anywhere in this codebase (`CommunityGroup`/`ClubPage` don't have one
  either).
- **"Any authenticated, consent-confirmed user, even non-members" was
  considered and rejected** — an even weaker restriction than "any
  member," so a stronger case against it than the one above.

**Guard: `JwtAuthGuard` + `GuardianConsentGuard`** — a short confirmation
of `POST /banter-rooms`'s own "posting"-class reasoning (Decision Log
#21), not a fresh argument: attaching a topic tag changes a public-facing,
persistent room's own discoverability metadata (it's exactly what
`?topicId=` filters against), the same category of action room *creation*
already treats as consent-gated.

### Removing a topic — `DELETE /banter-rooms/:id/topics/:topicId` (`backend/banter-topic-remove`)

Built for the remove cross on the Bants topic chips (Figma frame `6999:56133`,
`docs/figma-w8-bants.md`, which marked it SCOPE OPEN because no endpoint existed).

- Same guards, same order and same creator-only rule as `POST .../topics` (`BanterService.detachTopic`):
  404 for a missing room, then 403 for a non-creator, then the topic id is looked up. A non-creator
  therefore learns nothing about which topic ids exist.
- `204`, no body. Deletes **only** the `BanterRoomTopic` junction row. The shared `Topic` row is never
  deleted: other rooms use it and the topics catalog keeps listing it.
- Idempotent: a `Topic` that exists but is not attached to the room (for example a repeat call) is a
  `204` no-op (`deleteMany`, never a P2025).
- No schema change. `:id` and `:topicId` are not format-validated anywhere in this controller, so a
  garbage id is simply "not found".
- **DEFAULT, founder-veto-able:** a `topicId` that matches no `Topic` row is a `404 Topic not found`.
- An inactive room takes no topic changes from its members (403); see "Inactive rooms" below. Staff manage rooms
  through the admin routes, which are unchanged.
- Under-16 accounts are blocked by the existing whole-controller guard, unchanged.

### `GET /banter-rooms/topics` — beyond Section 4.4's literal list, built anyway

Section 4.4 names only `POST /banter-rooms/:id/topics`. Without a topics
catalog endpoint, `GET /banter-rooms`'s new `?topicId=` filter (below)
would be effectively unusable from a client with no other rooms already
fetched to derive ids from — the same "a filterable dynamic resource
needs an enumeration endpoint" convention `GET /categories` already
establishes for `Article.categoryId`. `JwtAuthGuard` only, alphabetical by
`name`, keyset-paginated (reuses `BanterRoomCursor`'s own `{name, id}`
shape/functions directly — same module, same shape, no duplicate type).

### `?topicId=` filter on `GET /banter-rooms` / `GET /banter-rooms/search`

A plain equality condition against `BanterRoomTopic` (`{ topics: { some: {
topicId } } }`), ANDed alongside the existing `scopeType`/`q` filters. An
unknown/bad `topicId` is not a `400` — it simply matches zero rooms, the
same behavior a `q` that matches nothing already has.

## Room description (`backend/bants-room-description`, founder decision 2026-11-14)

A room is the thread and its posts are the comments (Decision Log #404 item 10), so the room
can now carry a short text-only description, as the Figma "Create a topic" frames draw it
(a Title and a Description).

- **Schema:** `BanterRoom.description String?` — nullable, no default, no backfill, one
  additive migration (`20261201090000_add_banter_room_description`). Every room created
  before the migration reads `null`.
- **Create:** `POST /banter-rooms` takes an optional `description`. It is trimmed before
  validation (`@Transform`, the `CreateContactEnquiryDto` approach); a blank or
  whitespace-only value is treated as absent and stored as `NULL`, never `""`; 1 to 500
  characters when present (**DEFAULT, founder-veto-able** — the Dev session chose 500, the
  founder did not state it; `BANTER_ROOM_DESCRIPTION_MAX_LENGTH`). `BanterService.createRoom`
  also trims, so a direct service caller cannot store spaces.
- **Read:** `description: string | null` is part of the shared `ROOM_SELECT`, so it is on the
  create response, `GET /banter-rooms`, `GET /banter-rooms/search`, `GET /banter-rooms/mine`
  and `GET /banter-rooms/:id`.
- **Screening:** none. The room `name` goes through no text screening of any kind in this
  module (no profanity, sensitive-content or moderation hook), so the description gets the
  same: none. Rooms are moderated after the fact through the `banter_room` report type.
- **Not built:** editing a description after creation (no edit path exists for the room
  `name` either — the only update routes are `PATCH .../status` and the topic attach/detach
  calls; adding one is not decided), attachments on a room, GIF, polls.
- **Deletion / retention:** a room survives its creator (`BanterRoom.createdBy` is a bare
  string with no FK; classified `'content'` in `anonymized-row-purge.references.ts`), so a
  room's `name` and `description` are not touched when the creator is anonymised or purged.
  No retention rule exists for the room name, so none was invented for the description
  (finding, not decided).
- **Admin / export:** no admin screen or endpoint returns a room's fields (moderation reads
  only `id` and `createdBy` of a `banter_room` target), and the personal-data export selects
  no room fields, so nothing else changed.

## Endpoints

Section 4.4 lists: `GET /banter-rooms`, `GET /banter-rooms/:id`, `POST
/banter-rooms`, `POST /banter-rooms/:id/topics`, `GET
/banter-rooms/search?q=`.

| Method & path | Guards | Notes |
|---|---|---|
| `POST /banter-rooms` | `JwtAuthGuard` + `GuardianConsentGuard` | Create. `{ name, scopeType, scopeRef?, description? }`; `scopeType` `@IsIn(['club','league','country','topic'])`. `createdBy` = caller. **Creator is auto-joined** (`memberCount` starts at 1). Default `201`. |
| `GET /banter-rooms` | `JwtAuthGuard` | List, keyset alphabetical by `name` (`id` tiebreak). Optional `?scopeType=` exact filter, optional `?q=` name substring (ILIKE). Per-caller `joined` boolean (batched — no N+1). |
| `GET /banter-rooms/search?q=` | `JwtAuthGuard` | Section 4.4's literal search route. **Shares `BanterService.listRooms`** with `GET /banter-rooms` — same `scopeType` + `q` mechanism (the `GrassrootsPage`/`?city=` server-side-filter precedent this task points at). Exists because Section 4.4 names it. |
| `GET /banter-rooms/mine` | `JwtAuthGuard` | "My Bants" — rooms the caller has joined, keyset by `joinedAt desc` (`banterRoomId` tiebreak). |
| `GET /banter-rooms/:id` | `JwtAuthGuard` | One room + per-caller `joined`. 404 if missing. |
| `POST /banter-rooms/:id/join` | `JwtAuthGuard` + `GuardianConsentGuard` | Join. `200`, idempotent (P2002-catch), `memberCount` incremented transactionally. `{ roomId, joined: true, memberCount }`. |
| `DELETE /banter-rooms/:id/join` | `JwtAuthGuard` + `GuardianConsentGuard` | Leave. `200`, idempotent (leaving a room you're not in is not a 404), `memberCount` decremented transactionally and floor-guarded `>= 0`. |
| `GET /banter-rooms/:id/posts` | `JwtAuthGuard` | Room feed. `assertRoomExists` (404) → `FeedService.getBanterRoomFeed`. Identical `FeedPage` / `FeedPostWithViewerState` shape to `GET /posts/feed`. |
| `POST /banter-rooms/:id/posts` | `JwtAuthGuard` + `GuardianConsentGuard` | Post into a room. `assertRoomExists` (404) → (no membership check since B-117) → `FeedService.createPost(userId, { ...dto, banterRoomId: id })` — the single post-creation path, never a parallel one. `{ contentText, mediaUrls? }`. |
| `GET /banter-rooms/topics` | `JwtAuthGuard` | The topics catalog. Alphabetical by `name`, keyset-paginated. `sprint-3/banter-room-topics`, Decision Log #276. |
| `POST /banter-rooms/:id/topics` | `JwtAuthGuard` + `GuardianConsentGuard` | Attach one or more topics to a room. **Room creator only** (403 otherwise). `{ names: string[] }`, max 5. Find-or-create + idempotent attach — see "Topics" above. `sprint-3/banter-room-topics`, resolves Decision Log #276. |
| `DELETE /banter-rooms/:id/topics/:topicId` | `JwtAuthGuard` + `GuardianConsentGuard` + `EmailVerifiedGuard` | Remove one topic tag from a room. **Room creator only**, same order as attach: 404 missing room, then 403 non-creator, then 404 unknown topic id. `204`, idempotent. Deletes only the `BanterRoomTopic` link, never the shared `Topic`. See "Removing a topic" below. |

### Not built

- ~~A `scopeRef` / `scopeName` target field on `BanterRoom`~~ — **resolved
  by `sprint-3/banter-room-scope-ref`, see the section below.** Only the
  club half can resolve today; league/country rooms still have no entity.
- **A room-delete / room-edit endpoint** — Section 4.4 lists neither;
  not invented.
- **Room-name moderation / a topic-name moderation queue** — an unbounded
  supply of user-named public rooms and topics on a minors' platform is a
  real spam/safeguarding surface, flagged (judgment call 1, below and in
  the Topics section above) but not built.

### Beyond Section 4.4's literal list, built anyway (flagged)

`POST`/`DELETE /banter-rooms/:id/join`, `GET /banter-rooms/mine`,
`POST`/`GET /banter-rooms/:id/posts`, and `GET /banter-rooms/topics` are
**not** in Section 4.4's literal five-endpoint list. The first three come
from Section 6's Sprint 3 description ("with search and a **'My Bants'
view**"), the `BanterRoomMember` table this PR had to add for that view,
and `Post.banterRoomId` existing in Section 3 specifically for room-scoped
posts. `GET /banter-rooms/topics` comes from `POST /banter-rooms/:id/topics`
itself needing a way for a client to discover topic ids at all (see the
Topics section above). Flagged here (and **Decision Log #275**/**#276**)
the same way `GrassrootsController` flagged `PATCH /fixtures/:id/status`
(Decision Log #254) — a real, reasoned addition, not a silent one.

## Permission model (Decision Log #275)

| Action | Who may do it | Guard |
|---|---|---|
| `POST /banter-rooms` (create a room) | **any authenticated, consent-confirmed user** — becomes `createdBy` | `JwtAuthGuard` + `GuardianConsentGuard` |
| `POST`/`DELETE /banter-rooms/:id/join` | any authenticated, consent-confirmed user | `JwtAuthGuard` + `GuardianConsentGuard` |
| `POST /banter-rooms/:id/posts` | any eligible user (B-117: **no room membership needed**) | `JwtAuthGuard` + `GuardianConsentGuard` |
| `POST /banter-rooms/:id/topics` | **the room's creator only** (`createdBy`) | `JwtAuthGuard` + `GuardianConsentGuard` |
| all GET reads (list / search / mine / :id / :id/posts / topics) | any authenticated user | `JwtAuthGuard` only |

### Judgment calls (stated, not built-around — same discipline as Grassroots #255)

1. **Room creation is open to any consent-confirmed user** (default),
   mirroring `POST /teams` (Decision Log #255): a room is a public-facing
   named record → "posting"-class under Section 5.7's broad reading
   (Decision Log #21) → consent-gated. There is **no admin/moderator role
   in the user-facing guards** to restrict creation to, and the Figma
   Banter frames show users creating rooms. **Flagged**: whether room
   creation should later be moderator-gated or rate-limited — an
   unbounded supply of user-named public rooms on a minors' platform is a
   real spam / safeguarding surface.

2. **Join / leave / post ARE consent-gated** (`GuardianConsentGuard`), a
   deliberate divergence from `POST /clubs/:id/join` (`JwtAuthGuard`
   only). Section 5.7 names "joining a **Banter Room** or Community
   Group" and Section 8.3 step 5 names "no participation in **Banter
   Rooms** beyond read-only" — this is the exact action both name
   *literally*, unlike a `ClubPage` fan-page join (which
   `clubs/README.md` argued is neither of those two things). A
   restricted-pending minor can browse rooms and read room feeds; they
   cannot join, leave, or post.

3. **Posting does NOT require room membership (B-117, Decision Log #403
   item 16, #404 item 10 — SUPERSEDES the original rule below).** A room
   is an open-forum thread and its room posts are the comments: anyone
   eligible posts or comments without joining; "join" stays only as the
   My Bants bookmark. Eligibility is unchanged: the controller's
   `Under16RestrictionGuard` (under-16 fully disabled, 16 and 17 have
   full access), `GuardianConsentGuard`, `EmailVerifiedGuard` and
   `ProfileCompleteGuard`. The original rule was: "Posting requires room
   membership (403 otherwise)", the alternative of letting any
   consent-confirmed user post without joining was considered, not chosen.

4. **The creator is auto-joined** on `POST /banter-rooms` (`memberCount`
   starts at 1, a `BanterRoomMember` row is written in the same
   transaction). "Create a group → you're in it" matches every
   comparable platform and keeps `memberCount` from being misleadingly 0
   for an active room. Alternative (creator must then explicitly join
   their own room) considered, not chosen.

5. **404 before 403** everywhere (`FeedService.deleteComment` /
   Grassroots convention): room existence is settled before any
   membership check, so a non-member never learns anything about a room
   that doesn't exist.

6. **`POST /banter-rooms/:id/topics` is creator-only, not member-or-broader**
   (`sprint-3/banter-room-topics`, Decision Log #276) — see the dedicated
   "Topics" section above for the full argument. Short version: mirrors
   `GrassrootsService.createFixture`'s "you manage what you created"
   model; "any member" and "any authenticated user" were both considered
   and rejected as compounding judgment call 1's already-flagged spam
   surface.

## `memberCount` discipline

`BanterRoom.memberCount` is a denormalized cache — same obligation as
`Post.likeCount` / `Post.commentCount` / `ClubPage.memberCount`. Every
`BanterRoomMember` create/delete is paired with the counter mutation
**inside one interactive `$transaction`**:

- `joinRoom` — `tx.banterRoomMember.create` + `tx.banterRoom.update({
  memberCount: { increment: 1 } })`. A duplicate join throws P2002 on the
  create, the increment never runs, the whole callback rolls back —
  caught as idempotent success (`FeedService.likePost` pattern exactly).
- `leaveRoom` — `findUnique` first (a never-joined caller is a no-op
  success, not a 404), then `tx.banterRoomMember.delete` +
  `tx.banterRoom.updateMany({ where: { memberCount: { gt: 0 } }, ...
  decrement })`. Two layered guards against negative `memberCount`: only
  enter the transaction when a row exists, AND the `gt: 0` floor on the
  decrement (`ClubsService.leaveClub` / `FeedService.unlikePost`
  pattern). A concurrent-delete P2025 is caught as idempotent success.
- `createRoom` — `memberCount: 1` literal + the creator's own
  `BanterRoomMember` row, one transaction.

`memberCount` is never authoritative in isolation — recomputable via
`BanterRoomMember.count({ where: { banterRoomId } })`.

## Delegation to FeedService (no parallel post CRUD)

`BanterService` injects `FeedService` (via `BanterModule` importing
`FeedModule`, which `exports: [FeedService]` — no cycle, `FeedModule`
imports neither). Two delegations, both the same pattern
`ClubsController` established for `GET /clubs/:id/feed`:

- `GET /banter-rooms/:id/posts` → `FeedService.getBanterRoomFeed` — a new
  method that adds exactly one WHERE clause (`banterRoomId`) to the
  shared `paginatePostsWithViewerState` pipeline `getFeed` / `getClubFeed`
  already use. Same `FeedPage` shape, same viewer state (`isLiked` /
  `isSaved` / `author.isFollowing`, Decision Log #153).
- `POST /banter-rooms/:id/posts` → `FeedService.createPost(userId, {
  contentText, mediaUrls, banterRoomId })` — the single post-creation
  path. Its `GuardianConsentGuard` is also on this route's controller;
  its P2003 catch, engagement-points award (Decision Log #219), and "at
  most one of clubPageId/banterRoomId" check all apply as-is. No
  `post.create` is written in this module.

## Verification

- **Mocked unit suite** — `banter.service.spec.ts` (`PrismaService` +
  `FeedService` mocked) covers: `scopeType` allow-list, the shared
  list/search filter + cursor, "My Bants" ordering, `joined`
  computation, join/leave idempotency (P2002/P2025) + the transactional
  `memberCount` pairing, the creator auto-join, the 404-then-403 ordering
  on `postToRoom`, and that `postToRoom` forwards to `FeedService.createPost`
  with `banterRoomId` set. `banter.controller.http.spec.ts` (mocked
  `BanterService`, guards overridden) covers routing, DTO validation
  (bad `scopeType` → 400, body-whitelist strips `createdBy`), route
  ordering (`search`/`mine` not shadowed by `:id`), and that
  `GuardianConsentGuard` runs on exactly the four write routes.
  `sprint-3/banter-room-topics` adds: the `?topicId=` filter (mocked),
  the raw-junction-to-`TopicSummary[]` flattening (`toRoomSummary`), and
  a full `attachTopics`/`listTopics` describe block covering 404-then-403
  ordering, the `upsert`-based attach (name normalization, per-name
  independence), the retry-on-`P2002` path (both "retries once and
  succeeds" and "exhausts 3 retries and rethrows"), rethrow-on-non-P2002
  without retrying, multi-name attach, and the topics catalog's ordering/
  cursor/malformed-cursor behavior — plus new controller-HTTP coverage
  for route ordering (`topics` not shadowed by `:id`), DTO validation
  (empty/oversized/too-short `names`), and that `GuardianConsentGuard`
  runs on the new write route too (now five write routes total, up from
  four). Note: the transaction-poisoning bug itself (see the "find-or-create
  + attach" section above) could NOT have been caught by this mocked
  suite — it only manifests against a real Postgres transaction's real
  abort semantics, which is exactly why `test/banter.e2e-spec.ts`'s own
  concurrent-attach test exists and is what actually found it.
- **e2e suite** — `test/banter.e2e-spec.ts`, real Postgres via
  docker-compose. Hits `test/README.md`'s e2e triggers: a **genuinely
  new Prisma relation/constraint** (`BanterRoomMember`, its `@@unique`,
  the `onDelete: Cascade` FKs) and **transaction reasoning** (the
  `memberCount` increment/decrement paired with the member row, proven
  never to drift or go negative across a real
  join/join/leave/leave/join cycle, and a concurrent double-join
  `Promise.all` asserting exactly one row + `memberCount` 1). Also: the
  real `GuardianConsentGuard` blocking a restricted-pending minor from
  creating/joining/posting while still allowing them to browse and read;
  "My Bants" against real rows; the room feed reading `Post.banterRoomId`
  (which `GET /posts/feed` never does); and a real `User` hard-delete
  cascading `BanterRoomMember` rows away.

  `sprint-3/banter-room-topics` adds its own dedicated describe block,
  hitting two MORE genuinely new real Prisma constraints (`Topic.nameNormalized`'s
  `@@unique` and `BanterRoomTopic`'s own `@@unique([banterRoomId, topicId])`
  — neither ever exercised against real Postgres before this PR): creator
  can attach / non-creator (even a room member) gets a real 403 with zero
  side effects; attached topics surfaced correctly on `GET /banter-rooms`,
  `GET /banter-rooms/:id`, AND `GET /banter-rooms/mine`; idempotent
  re-attach across a case/whitespace-different name resolving to the same
  real `Topic` row; the `?topicId=` filter against real rows; the topics
  catalog's real alphabetical keyset pagination; a **genuine concurrent
  double-attach of the same new topic name from two different rooms**
  (`Promise.all`) proving `Topic.nameNormalized`'s `@@unique` constraint
  resolves to exactly one row under a real race, not a mocked one; a
  restricted-pending minor genuinely blocked (403 `guardian_consent_pending`)
  from attaching topics to a room seeded directly via Prisma (since a
  minor can't create one through the real API); and 401/400/404 coverage.

  Before this PR, both suites' totals (mocked and e2e) are as recorded in
  CLAUDE.md's own Sprint 3 status bullet for `sprint-3/banter-rooms-backend`.
  Real before/after counts for `sprint-3/banter-room-topics` are recorded
  in CLAUDE.md's matching status bullet for this PR — check there rather
  than trusting a number written here going stale.

## Under-16 restriction (sprint-1/under-16-restrictions, Decision Log #346)

`isUnder16` accounts are fully blocked from Bants — every route,
including reads, joining and posting (`Under16RestrictionGuard` +
`@RestrictUnder16('banter')` at class level). Layered on top of
`GuardianConsentGuard`, which stays on the write routes unchanged.

## Post media (backend/w14-post-media-pipeline)

`POST /banter-rooms/:id/posts` takes `mediaIds` (uploaded files by id) instead of `mediaUrls`; it still delegates to
`FeedService.createPost`, so the ownership checks, the one-video rule and the "visible to the author only until approved" gate
are the same as for `POST /posts`. See `../post-media/README.md`.

## Inactive rooms

A room whose `status` is not `active` takes no joining, no new posts and no topic changes from members. Each
refuses with a 403 and one plain message (`BANTER_ROOM_INACTIVE_MESSAGE`). A missing room is still a 404. The
check is `assertBanterRoomActive` (`banter-room-active.util.ts`); `POST /posts` with a `banterRoomId` runs it too, so
both ways of posting into a room agree. Reading a room, its members and its posts is unchanged, and staff
management is unchanged. Comments, likes and saves on posts already in the room are not affected. The creator's own
status toggle is unchanged.

## Under-16 accounts

Every room route refuses an under-16 caller (`Under16RestrictionGuard`, whole controller). The routes that act on a
post in a room through the posts controller (`POST /posts` with `banterRoomId`, and like, unlike, comment, delete,
comment settings, hide, unhide, delete comment, save and unsave on a room post) carry `Under16RoomPostGuard`
(`feed/under-16-room-post.guard.ts`), which reads the caller's flag fresh from the database and returns the same
403. `write-route-guards.spec.ts` pins both guards on these routes.
