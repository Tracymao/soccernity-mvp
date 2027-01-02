# notifications module

Build target: Sprint 3 — Section 4.7 of the MVP Build Plan
(`sprint-3/notifications-read-api`).

**Scope: the READ side only.** Every Notification row is already being
written by 7 trigger call sites elsewhere in this codebase
(`users.service.ts` for `follow`, `feed.service.ts` for `like`/`comment`,
`messaging.service.ts` for `message`, `grassroots.service.ts` for
`fixture_scheduled`/`result_logged`, `contest.service.ts` for
`contest_win` — see Decision Log #87/#278 and `schema.prisma`'s own
comment on `Notification.type`). This module builds `GET /notifications`,
`GET /notifications/unread-count`, `PATCH /notifications/:id/read`, and
`PATCH /notifications/read-all` — the endpoints needed to actually read,
acknowledge, and count that data. None of the 7 trigger sites are touched
by this PR.

## The design problem this module solves

`Notification.payloadRefId` is a bare, type-dependent string with **no
FK** and no stored actor or display text. A client cannot render "X liked
your post" from a `Notification` row alone — it needs to know what
`payloadRefId` actually refers to for that `type`, which varies:

| `type` | `payloadRefId` refers to | Actor resolvable from this alone? |
|---|---|---|
| `follow` | the **follower's own** `userId` | Yes — `payloadRefId` *is* the actor |
| `follow_request` | the **requester's** `userId` (an adult asking to follow an account under 18); `data.request` is the request the buttons act on | Yes — `payloadRefId` *is* the actor |
| `follow_request_approved` | the **minor's** `userId` (who approved) | Yes — `payloadRefId` *is* the actor |
| `like` | the `Post` that was liked | **No** — nothing stores who liked it |
| `comment` | the `Post` that was commented on | **No** — nothing stores who commented, or which comment |
| `message` | the `Conversation` (collapsed: one unread row per thread, not per message) | Yes, indirectly — a `Conversation` is always exactly 2 participants, so "the other one" is the sender |
| `fixture_scheduled` | the `Fixture` | Yes, via the fixture's other team |
| `fixture_accepted` | the `Fixture` | Yes, via the fixture's other team. Goes to the **creating** organiser when the second team's organiser accepts it (W3-H); once per fixture, none when a Block stands between the two organisers. Hidden at read time between a blocked pair like `fixture_scheduled`. |
| `fixture_cancelled` | the `Fixture` | Yes, via the fixture's other team. Goes to the **other** organiser when either team's organiser cancels an accepted fixture (`POST /fixtures/:id/cancel`); once per fixture; none for a free-text opponent, one person organising both teams, or a Block between the two. Hidden at read time between a blocked pair. |
| `fixture_declined` | `"<creating team id>:<declining team id>"`; the fixture itself has been deleted | Yes: the declining organiser is `actorId`. Goes to the **creating** organiser when the second team's organiser declines a waiting fixture; none when a Block stands between the two organisers or the creating team has no organiser. Resolves to `data: { fixtureDeclined: { decliningTeam, creatingTeam } }` from the two teams (one query); `data: null` if either team is gone. Hidden at read time between a blocked pair by `actorId`, like `like` / `comment`. |
| `fixture_withdrawn` | `"<creating team id>:<opposing team id>"`; the fixture itself has been deleted | Yes: the withdrawing organiser is `actorId`. Goes to the **opposing** organiser when the creating team's organiser withdraws a fixture still waiting for them (`POST /fixtures/:id/withdraw`); none when a Block stands between the two organisers, the opposing team has no organiser, or both teams have the same organiser. Resolves to `data: { fixtureWithdrawn: { creatingTeam, opposingTeam } }` from the two teams (the same one query as `fixture_declined`); `data: null` if either team is gone. Hidden at read time between a blocked pair by `actorId`. |
| `result_logged` | the `Fixture` | Yes, via the fixture's other team |
| `contest_win` | the `ContestCycle` (deliberately not `roundId`/`entryId` — `contest.service.ts`'s own comment says this is "the one single-resource read endpoint that exists today") | N/A — the recipient is already the actor |
| `match_kickoff` | the `MatchData` row, keyed by `externalRef` (sprint-4/match-kickoff-alerts, Decision Log #336 item 2) | N/A — the recipient subscribed to the match themselves |
| `username_review_decided` | the outcome, `'reinstated'` or `'declined'` (backend/b139-username-review, B-139 part (c), Decision Log #467) | N/A — the recipient owns the account. Resolves to `data: { usernameReview: { outcome } }` with no query (an unknown value degrades to `null`); the deciding admin's reason is **not** copied or returned anywhere the user can read it. Written after the decision commits, best effort. |
| `profile_image_rejected` | the image kind, `'avatar'` or `'cover'` (backend/w8-image-rejection-reason, B-214, Decision Log #412 item 2) | N/A — the recipient owns the image. Resolves to `data: { image }` with no query; the moderator's reason is **not** copied here, it is on the owner's own `GET /users/:id` (`avatar.rejectionReason` / `cover.rejectionReason`) |

**`fixture_scheduled` and where it opens.** The resolved `data.fixture` carries `waitingTeamId`: the second team's id while the fixture still waits for the *recipient* (that team's organiser) to accept it, otherwise `null` (accepted, no registered second team, or the recipient does not organise the second team). The client opens that team's page, where the waiting list is, while it is set, and the fixture page otherwise. The words of the notification are unchanged.

## Decision: option (a) — server-side resolution, denormalized

`GET /notifications` resolves and denormalizes each row server-side into
a `data` field, **batched by type** (one `findMany({ where: { id: { in:
[...] } } })` per referenced type per page, never one query per row —
the exact discipline `FeedService.attachViewerState` /
`MessagingService.toConversationViews` already use). At most **five**
extra queries per page regardless of page size (Posts, Conversations +
one combined User lookup covering both follow-actors and
message-other-participants, Fixtures, ContestCycles), and fewer if a page
doesn't contain every type.

This was chosen over option (b) (return raw `type` + `payloadRefId`, let
the frontend resolve per-type against `GET /users/:id`, `GET
/fixtures/:id`, etc.) because a 20-item page under option (b) could mean
up to 20 follow-up calls against 5 different endpoints with 5 different
auth/shape contracts, on every single page load of the Notification
Centre — exactly the kind of N+1-shaped cost this codebase has
consistently batched away everywhere else (feed viewer-state, club
membership, conversation previews).

**One refinement**: the backend resolves *referenced entities into
structured data*, not pre-rendered English strings. `data` is a
type-specific object (`{ actor }`, `{ post }`, `{ conversationId,
otherParticipant }`, `{ fixture }`, `{ cycle }`) — copy/templating
("X liked your post") stays a frontend concern, since DL #279 already
finalized exact per-type wording in Figma and baking English into this
API would fight that design, not help it.

**A real, disclosed limitation, not fixed here**: `like` and `comment`
notifications have **no actor anywhere** — `payloadRefId` is the post,
not the liker/commenter. No amount of server-side resolution can produce
"Jane liked your post" from current data; the best this endpoint can do
is resolve the *post* (`{ post: { id, contentText, authorId } }`), so the
frontend can render something like "New like on your post: '...'" with
no name attached. Adding an `actorId` column to `Notification` would fix
this, but requires editing the `like`/`comment` trigger call sites
(`feed.service.ts`), which was explicitly out of this PR's scope. **Since
resolved (Decision Log #412 item 1, build register B-213,
`backend/notification-actor-id`)**: `Notification.actorId String?` exists,
written by the `like`/`comment` trigger sites only. It is used only to hide
a blocked pair's rows at read time and is never returned in a payload, so
the response is still "who is not named" (the resolved `data` is the post).

**`payloadRefId` is not an FK, so a referenced row can be gone by the
time this reads it** (a hard account-deletion, Decision Log #44's
cascade, removes the `User`/`Post`/etc. row the notification points at,
but never the `Notification` row itself — there is no FK to cascade
through). Every resolved `data` field is nullable for exactly this
reason; a stale/orphaned notification degrades to `data: null` rather
than erroring. The `message` type additionally has its own narrower ghost
case (`otherParticipant: { id, displayName: null }`), mirroring
`MessagingService.OtherParticipant`'s own precedent.

**Deliberately not filtered**: a notification whose actor/other-
participant has since deactivated (not hard-deleted) is still shown —
consistent with Decision Log #221's existing precedent that an existing
DM thread with a deactivated participant isn't hidden either (a private
record, not public content). Same reasoning applies to a private
notification inbox.

## Endpoints

- **`GET /notifications`** — `JwtAuthGuard` only, implicitly self-scoped
  (no `:id`, always the caller — same shape as `GET /contest/current`).
  Keyset pagination, `(createdAt desc, id desc)` — the identical shape
  `feed/cursor.util.ts` uses, re-declared as this module's own copy per
  the established per-module-cursor convention (see `cursor.util.ts`'s
  own comment on why: `clubs`/`grassroots`/`banter`/`messaging` each
  carry their own copy of whichever cursor shape they need, even when
  it's byte-identical to another module's — modules don't couple their
  pagination contracts together just because two orderings happen to
  coincide). Default 20 / max 50 (Section 5.5). Response also carries
  `unreadCount` (see below).
- **`GET /notifications/unread-count`** — `JwtAuthGuard` only, a
  dedicated lightweight endpoint (`{ unreadCount }`, one `COUNT` query).
  Kept separate from the list endpoint specifically because the Navbar
  avatar/badge (Decision Log #87/#279's Figma work — the `Avatar`
  component's `Has Unread` boolean state, the account dropdown's numeric
  badge) renders on **every page** via `Header.tsx`, not just the
  Notification Centre. Fetching and resolving a full 20-item page just to
  paint a badge on every page load would be wasteful; this is a single
  `COUNT` query instead. `GET /notifications` *also* returns
  `unreadCount` (computed the same way, in parallel with the page query)
  so the Notification Centre page itself doesn't need a second
  round-trip when it's actually opened.
- **`PATCH /notifications/:id/read`** — marks one notification read.
  Not-found-or-not-owned → **404**, never 403 — the same "don't leak
  resource existence to a non-owner" convention as
  `UsersService.assertFollowGraphVisible` / `MessagingService.assertParticipant`
  (a notification id is only ever legitimately referenced by its own
  owner, so there's no "authenticated but not authorized" case distinct
  from "doesn't exist for you"). Idempotent — marking an already-read row
  read again is a 200 no-op, matching this codebase's "repeat action is
  not an error" philosophy for like/save/follow, applied here to a
  boolean flip rather than a toggle relationship. Returns the resolved
  item.
- **`PATCH /notifications/read-all`** — marks every unread row read for
  the caller. Returns `{ markedRead: number }`, mirroring
  `MessagingService.markConversationRead`'s own shape.

No route-ordering conflict: `read-all` (1 segment) and `unread-count`
(1 segment) are distinct static paths, and `:id/read` (2 segments) never
collides with either regardless of declaration order — declared
static-before-parameterized anyway, matching this codebase's convention
elsewhere (`GET /banter-rooms/mine` before `GET /banter-rooms/:id`).

## What this PR does NOT do

- Does not touch any of the 7 trigger call sites that write `Notification`
  rows.
- Does not touch Figma or `apps/web` — a `figma-to-code` pass converts the
  already-finalized Notification Centre design (Decision Log #279) against
  these endpoints as its own follow-up.
- `actorId` for `like`/`comment` was added later (B-213, see above); it is
  not exposed in any payload and the "Someone" wording is unchanged.
- Does not build `GET /notifications/:id` (a single-notification read) —
  nothing in Section 4.7 or the Figma design calls for one, and
  `PATCH /notifications/:id/read`'s own response already returns the
  resolved item.

## Block visibility (B-197, `backend/w6-username-cover-block`)

Decision Log #411 item 5. Existing rows between a blocked pair are **hidden at read time** from both sides' `GET /notifications`, `GET /notifications/unread-count`, `PATCH /notifications/read-all` (left unread, not counted) and `PATCH /notifications/:id/read` (the same 404 as a missing row). `block-visibility.util.ts` derives "between the pair" per type: `follow` from the follower id, `message` from the shared Conversation, `fixture_scheduled` / `result_logged` from a Fixture whose teams the two users manage. A user with no Block on either side pays one extra read and gets an empty fragment. `fixture_declined` rows (the fixture is deleted, so there is nothing to derive the pair from) are hidden by `Notification.actorId`, the decliner, in the same list as `like` / `comment`. `like` / `comment` rows are hidden by `Notification.actorId` (Decision Log #412 item 1, B-213): the filter requires a non-null actor (`actorId: { not: null, in: [...] }`), because the exclusion is wrapped in `NOT(...)` and SQL three-valued logic would otherwise hide every row whose `actorId` is NULL (rows written before the column). System notification types (`moderation_decision`, `contest_*`, `age_milestone`, `match_kickoff`) have no user actor and are never filtered by a block. (`moderation_decision` has its own read-time filter: the reported person never sees a dismissed report, Decision Log #997, see `moderation/README.md`.) New rows are suppressed at the six actor-based trigger sites (see `block/README.md`).

