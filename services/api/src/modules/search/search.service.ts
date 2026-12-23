import { escapeLike } from '../../db/escape-like';
import { postMediaVisibleTo } from '../post-media/post-media-visibility.util';
import { BadRequestException, Inject, Injectable, Optional } from '@nestjs/common';
import { MinorsSeenGate } from '../users/minors-seen-gate.service';
import { under18IdsToHide } from '../users/minors-seen-filter.util';
import { visibleAuthorWhere, visiblePostAuthorWhere } from '../users/visible-author';
import { Prisma } from '@prisma/client';
import { withStatementTimeout } from '../../db/statement-timeout';
import { openCursor, sealCursor } from '../../signed-cursor/signed-cursor';
import { APP_CLOCK, Clock, systemClock } from '../../clock/clock';
import { PrismaService } from '../../prisma/prisma.service';
import { findClubIdsByName } from '../clubs/club-name-search';
import { notBlockedWith } from '../block/block.util';
import {
  decodeSearchClubCursor,
  decodeSearchPostCursor,
  encodeSearchClubCursor,
  encodeSearchPostCursor,
} from './cursor.util';
import { SearchQueryDto } from './dto/search-query.dto';
import { SEARCH_DEFAULT_PAGE_SIZE, SEARCH_MAX_PAGE_SIZE } from './search.constants';
import { PUBLIC_NAME_SELECT, publicNameContains, toPublicUser } from '../users/public-name.util';
import { postProfileVisibleTo } from '../users/profile-visibility.util';
import { POST_NOT_REMOVED } from '../moderation/content-removal.util';
import {
  decodeUserNameCursor,
  USER_NAME_ORDER_BY,
  userNameAfterCursor,
  userNameCursorOf,
} from '../users/user-name-keyset.util';

// v1 simplification, disclosed rather than silently shipped: matching
// is Postgres ILIKE-equivalent substring matching (Prisma's `contains` +
// `mode: 'insensitive'`, the exact mechanism GET /banter-rooms/search?q=
// already uses — see banter/dto/list-banter-rooms-query.dto.ts's own
// comment), not full-text search. No `tsvector`/GIN full-text index and
// no unaccent extension exist anywhere in this codebase's migration
// history — building that infrastructure (a real schema migration, a
// ranking strategy, accent-folding) is a genuinely separate, larger
// piece of work and is explicitly out of scope for this PR. A search for
// "e" over a table with tens of thousands of rows does a sequential
// LIKE scan, same disclosed cost profile as every other `contains`
// filter already in this codebase (GET /banter-rooms?q=,
// GET /community-groups's city/positionPlayed/careerTrack filters, the
// GrassrootsPage server-side city filter). If/when this needs to scale
// past that, the natural next step is a `pg_trgm` GIN index per searched
// column, not a rewrite of this module's own query shape.

// Narrow, safe-to-expose field set for a User in a search result —
// mirrors feed.service.ts's own POST_AUTHOR_SELECT precedent exactly
// (id + displayName only; not re-imported, since POST_AUTHOR_SELECT
// isn't exported — small local duplicate, same convention
// blog/cursor.util.ts's header comment documents). In particular:
// isMinor is never selected, on purpose — that safeguarding-sensitive
// field must never appear in a payload any other user can read, and
// results carry { id, publicName } only (username if set, else displayName --
// users/public-name.util.ts), never the raw displayName.
const SEARCH_USER_SELECT = {
  id: true,
  ...PUBLIC_NAME_SELECT,
} as const;

type SearchUserRow = Prisma.UserGetPayload<{ select: typeof SEARCH_USER_SELECT }>;

// The people-search page also reads isMinor, only so the daily count of different under-18 people shown to one adult can
// be applied after the page is read (see limitUsersPage). It is never returned: toSearchUserResult keeps id and
// publicName only.
const SEARCH_USER_PAGE_SELECT = { ...SEARCH_USER_SELECT, isMinor: true } as const;

// A people-search page as read from the database, before the daily under-18 count is applied.
interface UsersPageRead {
  page: SearchResultPage<SearchUserResult>;
  rows: Array<{ id: string; isMinor: boolean }>;
}

export interface SearchUserResult {
  id: string;
  publicName: string;
}

// Every user-returning search result uses the one shared visible-author rule (users/visible-author.ts): an
// active account that is not a minor without confirmed guardian consent -- the same rule follower lists, member
// lists and suggestions use. An anonymised ('deleted') account's User row has nothing left worth finding by name,
// so people results are active-only; its posts stay searchable (see the post filter below).
//
// User-to-user Block (B-039, backend/w5-profile-block; Decision Log #396,
// #402 item 4): when the caller is LOGGED IN (GET /search stays public, but
// SearchController now reads the bearer token optionally), people and post
// results involving anyone they have blocked, or anyone who has blocked
// them, are hidden -- both directions. An anonymous caller has no blocks. The
// under-16 messaging restriction, the adult-cannot-message-minor rule and
// admin suspension are NOT per-pair blocks a search filter could apply. Those
// safeguarding rules are enforced at the point of ACTION (starting a conversation, sending
// a message — messaging.service.ts's own assertRecipientMessageable),
// not at the point of discovery — the same split GET /users/:id/followers
// already draws between "can this profile be found/listed at all" (this
// filter's job) and "am I specifically allowed to message this person"
// (a separate, later check the messaging module already owns). Search
// does not duplicate that second check.
const VISIBLE_SEARCH_USER_FILTER: Prisma.UserWhereInput = visibleAuthorWhere();

function toSearchUserResult(row: SearchUserRow): SearchUserResult {
  return toPublicUser(row);
}

// Same field set GET /clubs itself returns (clubs.service.ts's own
// CLUB_SELECT — not exported, so re-declared locally). No viewer-state
// (`joined`) is attached — GET /search carries no auth at all, so there
// is no calling user to compute a per-caller boolean against, unlike
// GET /clubs's own ClubSummaryWithViewerState (Decision Log #154).
const SEARCH_CLUB_SELECT = {
  id: true,
  name: true,
  league: true,
  country: true,
  logoUrl: true,
  memberCount: true,
} as const;

export type SearchClubResult = Prisma.ClubPageGetPayload<{ select: typeof SEARCH_CLUB_SELECT }>;

// Narrow author field set, mirroring SEARCH_USER_SELECT above (id +
// displayName only — never isMinor).
const SEARCH_POST_AUTHOR_SELECT = { id: true, ...PUBLIC_NAME_SELECT } as const;

const SEARCH_POST_SELECT = {
  id: true,
  contentText: true,
  author: { select: SEARCH_POST_AUTHOR_SELECT },
  createdAt: true,
  // Denormalized caches — same "safe to expose as plain ints on a lean
  // list payload" precedent as feed.service.ts's own POST_SELECT
  // comment.
  likeCount: true,
  commentCount: true,
} as const;

type SearchPostRow = Prisma.PostGetPayload<{ select: typeof SEARCH_POST_SELECT }>;

export interface SearchPostResult {
  id: string;
  contentText: string;
  author: SearchUserResult;
  createdAt: Date;
  likeCount: number;
  commentCount: number;
}

function toSearchPostResult(row: SearchPostRow): SearchPostResult {
  return {
    id: row.id,
    contentText: row.contentText,
    author: toSearchUserResult(row.author),
    createdAt: row.createdAt,
    likeCount: row.likeCount,
    commentCount: row.commentCount,
  };
}

// Post results use the same visible-author rule as the feed (active or anonymised author, never a minor without
// confirmed guardian consent). An anonymised author's content is kept, with the attribution already removed.
const ACTIVE_AUTHOR_SEARCH_FILTER: Prisma.PostWhereInput = visiblePostAuthorWhere();

export interface SearchResultPage<T> {
  items: T[];
  nextCursor: string | null;
}

// GET /search's response shape when `scope` is omitted — all three
// result types, each independently keyset-paginated (its own
// `nextCursor`). To page further into just one of the three, the client
// switches to a scoped request (`?scope=users&cursor=...`) using that
// group's own `nextCursor` — see search.service.ts's `search()` and
// SearchQueryDto's own header comment for why a single shared cursor
// across three differently-ordered result sets isn't offered.
export interface SearchAllResult {
  users: SearchResultPage<SearchUserResult>;
  clubs: SearchResultPage<SearchClubResult>;
  posts: SearchResultPage<SearchPostResult>;
}

// Build Plan Section 4.7 — GET /search. Resolves Decision Log #139's
// parked need: no people-search endpoint existed anywhere in
// services/api, so apps/web's NewConversationPage.tsx currently fakes
// person-search via a client-side filter over the caller's own
// GET /users/:id/following page (a real, disclosed limitation —
// see that file's own header comment). This module is backend-only;
// wiring the frontend to it is a separate, later PR.
//
// Genuinely public — no guard anywhere on SearchController, mirroring
// GET /sports/fixtures's own "no login gate" precedent (Build Plan
// Section 4.6) and GET /articles's (Section 4, sprint-4/public-blog-articles-feed):
// same category of read as Blog, not a private, caller-scoped feed like
// GET /posts/feed.
// What each search method reads through: the plain client, or the transaction that carries the time limit.
type SearchDb = Pick<Prisma.TransactionClient, 'user' | 'clubPage' | 'post' | '$queryRaw'>;

// Cursor scopes: a cursor made for one list is refused on another (signed-cursor/signed-cursor.ts).
const SCOPE_USERS = 'search:users';
const SCOPE_CLUBS = 'search:clubs';
const SCOPE_POSTS = 'search:posts';

// A search with no signed-in caller sees adults only: no minor appears as a person or as the author of a post, whatever
// their consent state. A signed-in caller can ask for the same on the people results (adultsOnly).
const ADULT_ONLY_USER_FILTER: Prisma.UserWhereInput = { isMinor: false };

@Injectable()
export class SearchService {
  constructor(
    private readonly prisma: PrismaService,
    // backend/w7-contest: the clock decides whether a final contest entry has been revealed yet.
    @Optional() @Inject(APP_CLOCK) private readonly clock: Clock = systemClock,
    // The daily count of different under-18 people one adult is shown (users/minors-seen-gate.service.ts). Optional so a
    // spec that builds this service without it keeps its shape; the module always provides it. Without it no under-18
    // person is listed to a signed-in adult (fail closed).
    @Optional() private readonly minorsSeenGate?: MinorsSeenGate,
  ) {}

  async search(
    query: SearchQueryDto,
    viewerId?: string,
  ): Promise<SearchResultPage<SearchUserResult> | SearchResultPage<SearchClubResult> | SearchResultPage<SearchPostResult> | SearchAllResult> {
    const q = this.normalizeQuery(query.q);
    const limit = Math.min(query.limit ?? SEARCH_DEFAULT_PAGE_SIZE, SEARCH_MAX_PAGE_SIZE);
    // Captured into a local const so the narrowing below (undefined vs.
    // each literal) is unambiguous regardless of what runs in between —
    // narrowing a local const is always preserved, unlike re-narrowing a
    // parameter's property on every access.
    const scope = query.scope;
    const adultsOnly = query.adultsOnly === 'true';

    if (!scope && query.cursor) {
      // See SearchQueryDto's own header comment — a single opaque
      // cursor can't disambiguate which of the three differently-
      // ordered lists it continues.
      throw new BadRequestException('cursor requires scope to be specified');
    }

    // One short transaction with a statement time limit around everything the search reads (db/statement-timeout.ts).
    // The daily under-18 count (Redis) is applied AFTER the transaction has finished, never inside it, so a slow Redis
    // cannot hold the transaction open.
    const read: { users?: UsersPageRead } = {};
    const result = await withStatementTimeout(this.prisma, 'search', async (tx) => {
      if (!scope) {
        const [users, clubs, posts] = await Promise.all([
          this.readUsersPage(q, undefined, limit, viewerId, tx, adultsOnly),
          this.searchClubs(q, undefined, limit, viewerId, tx),
          this.searchPosts(q, undefined, limit, viewerId, tx),
        ]);
        read.users = users;
        return { users: users.page, clubs, posts };
      }

      switch (scope) {
        case 'users': {
          const users = await this.readUsersPage(q, query.cursor, limit, viewerId, tx, adultsOnly);
          read.users = users;
          return users.page;
        }
        case 'clubs':
          return this.searchClubs(q, query.cursor, limit, viewerId, tx);
        case 'posts':
          return this.searchPosts(q, query.cursor, limit, viewerId, tx);
      }
    });

    if (!read.users) return result;
    const users = await this.limitUsersPage(read.users, viewerId);
    return scope ? users : { ...(result as SearchAllResult), users };
  }

  // Alphabetical by PUBLIC name (username asc, no-username last, id; B-034,
  // users/user-name-keyset.util.ts) -- never the real displayName. See
  // cursor.util.ts's header comment for why this differs from posts'
  // own newest-first order.
  async searchUsers(
    q: string,
    cursor: string | undefined,
    limit: number,
    viewerId?: string,
    db: SearchDb = this.prisma,
  ): Promise<SearchResultPage<SearchUserResult>> {
    return this.limitUsersPage(await this.readUsersPage(q, cursor, limit, viewerId, db), viewerId);
  }

  // The database half of people search: the page exactly as before, plus isMinor for each row (internal only).
  private async readUsersPage(
    q: string,
    cursor: string | undefined,
    limit: number,
    viewerId?: string,
    db: SearchDb = this.prisma,
    adultsOnly = false,
  ): Promise<UsersPageRead> {
    const opened = openCursor(cursor, SCOPE_USERS, !!viewerId);
    if (opened.exhausted) return { page: { items: [], nextCursor: null }, rows: [] };
    const filters: Prisma.UserWhereInput[] = [
      VISIBLE_SEARCH_USER_FILTER,
      ...(viewerId ? [notBlockedWith(viewerId)] : []),
      ...(!viewerId || adultsOnly ? [ADULT_ONLY_USER_FILTER] : []),
      // Matches the username only (B-027, #369): an account with no username has
      // only the shared placeholder as its public name, and a real name must not
      // be usable to find the account behind it.
      publicNameContains(q) as Prisma.UserWhereInput,
    ];
    if (opened.inner) filters.push(userNameAfterCursor(decodeUserNameCursor(opened.inner)));

    const rows = await db.user.findMany({
      where: { AND: filters },
      select: SEARCH_USER_PAGE_SELECT,
      orderBy: USER_NAME_ORDER_BY,
      take: limit + 1,
    });

    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const items = pageRows.map(toSearchUserResult);
    const last = pageRows[pageRows.length - 1];
    const nextCursor = hasMore && last ? sealCursor(userNameCursorOf(last), SCOPE_USERS, opened.pages + 1) : null;

    return { page: { items, nextCursor }, rows: pageRows.map((row) => ({ id: row.id, isMinor: row.isMinor === true })) };
  }

  // The other half: for a signed-in adult, under-18 people on the page the daily count does not allow are left out
  // (users/minors-seen-gate.service.ts). nextCursor is the one the full page had, so a page may come back shorter.
  // Signed-out search already returns adults only, so nothing is applied there. Runs outside the search transaction.
  private async limitUsersPage(read: UsersPageRead, viewerId?: string): Promise<SearchResultPage<SearchUserResult>> {
    const hidden = await under18IdsToHide({ prisma: this.prisma, gate: this.minorsSeenGate }, viewerId, read.rows);
    if (hidden.size === 0) return read.page;
    return { items: read.page.items.filter((item) => !hidden.has(item.id)), nextCursor: read.page.nextCursor };
  }

  // Alphabetical by name (name asc, id asc) — matches GET /clubs's own
  // ordering exactly (clubs/cursor.util.ts). Club names match by the word-start rule (R133).
  async searchClubs(
    q: string,
    cursor: string | undefined,
    limit: number,
    viewerId?: string,
    db: SearchDb = this.prisma,
  ): Promise<SearchResultPage<SearchClubResult>> {
    const opened = openCursor(cursor, SCOPE_CLUBS, !!viewerId);
    if (opened.exhausted) return { items: [], nextCursor: null };
    // R133: the same word-start rule as GET /clubs?q= (clubs/club-name-search.ts, Decision Log #662): case and
    // accent insensitive, q must start a word of the official name. No mid-word match any more ("ham" no longer
    // finds Fulham). Ids first, then the usual keyset query over them.
    const ids = await findClubIdsByName(db, q);
    // CH-H57: a disabled club is not a search result.
    const filters: Prisma.ClubPageWhereInput[] = [{ id: { in: ids } }, { disabledAt: null }];
    if (opened.inner) {
      const c = decodeSearchClubCursor(opened.inner);
      filters.push({
        OR: [{ name: { gt: c.name } }, { name: c.name, id: { gt: c.id } }],
      });
    }

    const rows = await db.clubPage.findMany({
      where: { AND: filters },
      select: SEARCH_CLUB_SELECT,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take: limit + 1,
    });

    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const last = pageRows[pageRows.length - 1];
    const nextCursor =
      hasMore && last ? sealCursor(encodeSearchClubCursor({ name: last.name, id: last.id }), SCOPE_CLUBS, opened.pages + 1) : null;

    return { items: pageRows, nextCursor };
  }

  // Newest-first (createdAt desc, id desc) — matches GET /posts/feed /
  // GET /clubs/:id/feed / GET /banter-rooms/:id/posts's own direction.
  async searchPosts(
    q: string,
    cursor: string | undefined,
    limit: number,
    viewerId?: string,
    db: SearchDb = this.prisma,
  ): Promise<SearchResultPage<SearchPostResult>> {
    const opened = openCursor(cursor, SCOPE_POSTS, !!viewerId);
    if (opened.exhausted) return { items: [], nextCursor: null };
    const now = this.clock.now();
    const filters: Prisma.PostWhereInput[] = [
      ACTIVE_AUTHOR_SEARCH_FILTER,
      // Signed in: not a blocked person either way. Signed out: posts by adults only (a minor's posts are not
      // searchable by someone with no account).
      ...(viewerId
        ? [{ author: { is: notBlockedWith(viewerId) } } as Prisma.PostWhereInput]
        : [{ author: { is: ADULT_ONLY_USER_FILTER } } as Prisma.PostWhereInput]),
      // A FINAL contest entry is invisible to everyone but its author until the reveal
      // (Post.visibleFrom, backend/w7-contest): search must not leak it either.
      {
        OR: [
          { visibleFrom: null },
          { visibleFrom: { lte: now } },
          ...(viewerId ? [{ authorId: viewerId }] : []),
        ],
      },
      // A post with uploaded media still under review is visible to its author only (Decision Log #419).
      postMediaVisibleTo(viewerId),
      // B-060 (Public profile toggle): a private author's posts are not searchable by a non-follower (an anonymous
      // searcher is a stranger to every private profile). Banter Room posts and Contest entries are exempt.
      postProfileVisibleTo(viewerId),
      // B-289 (Decision Log #483): a post a moderator removed is not searchable.
      POST_NOT_REMOVED,
      { contentText: { contains: escapeLike(q), mode: 'insensitive' } },
    ];
    if (opened.inner) {
      const c = decodeSearchPostCursor(opened.inner);
      filters.push({
        OR: [{ createdAt: { lt: c.createdAt } }, { createdAt: c.createdAt, id: { lt: c.id } }],
      });
    }

    const rows = await db.post.findMany({
      where: { AND: filters },
      select: SEARCH_POST_SELECT,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });

    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const items = pageRows.map(toSearchPostResult);
    const last = pageRows[pageRows.length - 1];
    const nextCursor =
      hasMore && last
        ? sealCursor(encodeSearchPostCursor({ createdAt: last.createdAt, id: last.id }), SCOPE_POSTS, opened.pages + 1)
        : null;

    return { items, nextCursor };
  }

  // `q` is validated at the DTO layer on its RAW length (2-100,
  // SearchQueryDto) — this re-checks the TRIMMED length, the same
  // cross-field/business-rule-lives-in-the-service pattern
  // GrassrootsService.createFixture uses for its own teamBId/opponentName
  // check. Covers the edge case a raw-length check alone can't: a query
  // like "  a" (raw length 3, passes MinLength(2)) trims to a 1-char "a".
  // Trimming matters for correctness, not just cosmetics — a leading or
  // trailing space embedded in an ILIKE pattern narrows the match
  // (`contains: ' chelsea'` would not match "Chelsea FC"), so this is the
  // one normalization every search method below actually depends on.
  private normalizeQuery(raw: string): string {
    const trimmed = raw.trim();
    if (trimmed.length < 2) {
      throw new BadRequestException('q must be at least 2 characters');
    }
    return trimmed;
  }
}
