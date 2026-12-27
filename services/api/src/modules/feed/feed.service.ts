import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { assertBanterRoomActive } from '../banter/banter-room-active.util';
import { Prisma } from '@prisma/client';
import { APP_CLOCK, Clock, systemClock } from '../../clock/clock';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../../storage/storage.service';
import { blockedPairWhere, hasBlockBetween, notBlockedWith, relationFromRows } from '../block/block.util';
import {
  postProfileVisibleTo,
  profileVisibleTo,
  publicProfileUnavailable,
} from '../users/profile-visibility.util';
import { COMPETITION_POST_RELEASED } from '../competition/competition-visibility.filters';
import { POST_NOT_REMOVED } from '../moderation/content-removal.util';
import { notifiedWithinChurnWindow, shouldCreateNotification } from '../notifications/notification-policy.util';
import {
  assertFinalEntryUnlocked,
  commentCountsForContest,
  hasCountingComment,
  loadContestEntryForPost,
  recordEntryEngagement,
  removeEntryEngagement,
  syncCommentEngagement,
} from '../contest/contest-engagement.util';
import {
  awardEngagementPoints,
  revokeEngagementPoints,
  revokeEngagementPointsForPost,
} from '../points/engagement-points.util';
import { DEFAULT_POINTS_CAPS, PointsCaps, PointsConfig } from '../points/points-config.service';
import { attachMediaToPost, loadAttachableMedia } from '../post-media/post-media-attach.util';
import { collectPostMediaKeys, deleteStoredObjects } from '../post-media/post-media-cleanup.util';
import { POST_MEDIA_ALL_APPROVED, postMediaVisibleTo } from '../post-media/post-media-visibility.util';
import { PostMediaConfig } from '../post-media/post-media.config';
import { orderedPostMedia, ownMediaViewUrls } from '../post-media/own-media-view-urls.util';
import { DirectUploadStorageService } from '../../storage/direct-upload-storage.service';
import { recordPostHashtags } from '../search/hashtag.util';
import { PUBLIC_NAME_SELECT, toPublicUser } from '../users/public-name.util';
import { VISIBLE_ACTIVE_OR_DELETED, visibleAuthorWhere, visiblePostAuthorWhere } from '../users/visible-author';
import { ProfilePicture, loadProfilePictures } from '../users/profile-picture-visibility.util';
import { followRequestedAmong } from '../users/follow-request-state.util';
import { decodeFeedSequenceCursor, encodeFeedSequenceCursor } from './cursor.util';
import { CreateCommentDto } from './dto/create-comment.dto';
import { CreatePostDto } from './dto/create-post.dto';
import { UpdateCommentSettingsDto } from './dto/update-comment-settings.dto';
import { FEED_DEFAULT_PAGE_SIZE, FEED_MAX_PAGE_SIZE, FeedQueryDto } from './dto/feed-query.dto';

// Fields returned for a post's embedded author. Mirrors UsersService's
// OWN_PROFILE_SELECT precedent in one sense (a Prisma `select`, not a
// post-hoc field strip — passwordHash never leaves Postgres via this
// code path) but is deliberately narrower: OWN_PROFILE_SELECT is what
// the AUTHENTICATED OWNER sees about themselves; this is what ANY other
// user sees about a post's author. No `GET /users/:id/profile` (the
// public-facing view of another user, Section 4.2) exists yet to define
// a public field set — it's explicitly out of scope per
// users/users.controller.ts's own header comment — so `id` + `displayName`
// is the narrowest defensible set until that endpoint exists and settles
// the question properly. In particular: isMinor is never selected here,
// on purpose — there's no reason for that safeguarding-sensitive field
// to ever appear in another user's feed payload.
// profile/username-column-and-display-convention: the select pulls username +
// displayName, but the response only ever carries { id, publicName } (see
// toFeedPost / toFeedComment) -- the raw displayName is never sent to other
// users.
const POST_AUTHOR_SELECT = {
  id: true,
  ...PUBLIC_NAME_SELECT,
} as const;

// Decision Log #934: `picture` is `{ url }` (the public media URL, nothing else) ONLY when the viewer may see this
// author's picture on their profile page (users/profile-picture-visibility.util.ts), else null. The mappers below
// set null; withAuthorPictures fills it for the page in one batched query.
type PublicAuthor = { id: string; publicName: string; picture: ProfilePicture | null };

const POST_SELECT = {
  id: true,
  authorId: true,
  // B-061 (Decision Log #472 (d)): the AUTHOR's current 'mark my media as sensitive' toggle,
  // read with the post so a change also applies to posts already published. Pulled here, on
  // POST_SELECT's author only (not POST_AUTHOR_SELECT, which comments and others share), and
  // reduced to a post-level `mediaSensitive` boolean in toFeedPost; it is never left on author.
  author: { select: { ...POST_AUTHOR_SELECT, mediaSensitive: true } },
  contentText: true,
  mediaUrls: true,
  clubPageId: true,
  banterRoomId: true,
  // Denormalized caches, per schema.prisma's comment on Post.likeCount —
  // safe to expose as plain ints on a lean list payload. This slice
  // never creates a Like or Comment, so both stay at their schema
  // default of 0 on every post this code path creates; see
  // feed/README.md.
  likeCount: true,
  commentCount: true,
  // sprint-4/post-view-tracking's denormalized view-event counter (see
  // schema.prisma's comment on Post.viewCount). Exposed on the shared post
  // payload so a client can show the real count (e.g. the /search "Videos"
  // carousel) without first having to call POST /posts/:id/view.
  viewCount: true,
  // Who may add new comments (everyone | followers | off) -- exposed so the
  // post author's "Manage comment settings" control can show current state.
  commentPermission: true,
  createdAt: true,
  // backend/media-privacy-vetting-followups (B-259; Decision Log #430 item 4): the files attached to this
  // post. Reduced to { id, kind } in toFeedPost (publicUrl is read only to keep the order of mediaUrls).
  // No per-viewer filter is needed here: a post with any media the viewer may not see is already invisible
  // to them (post-media-visibility.util.ts), so every viewer who receives the post may see all its media.
  media: { select: { id: true, kind: true, publicUrl: true } },
  // backend/w7-contest (B-091): is this post a contest entry? Drives the "Contest post" label and
  // the pin. A left join on the unique ContestEntry.postId, so it costs one indexed probe per row.
  contestEntry: {
    select: {
      id: true,
      pinnedUntil: true,
      pinRemovedAt: true,
      round: { select: { weekNumber: true } },
    },
  },
} as const;

type RawFeedPost = Prisma.PostGetPayload<{ select: typeof POST_SELECT }>;

// backend/w7-contest (B-091, Decision Log #404 items 9/15, #405 item 1, #406 item 5). Present when
// the post is a contest entry. The LABEL is always "Contest post" and never changes; `pinned` is true
// from submission until 00:00 Europe/London on the 1st of the next month, when the pin is removed and
// the entry (a final one included) is an ordinary post.
export interface FeedPostContest {
  entryId: string;
  kind: 'weekly' | 'final';
  weekNumber: number;
  pinned: boolean;
  label: 'Contest post';
}

// One file attached to a post. `viewUrl` is present ONLY for the post's AUTHOR and ONLY for a file that is not
// publicly available yet (under review, held, or rejected): a short-lived signed link to the private object.
// Everyone else, and the author for an approved file, sees { id, kind } and reads the file from mediaUrls.
export interface FeedPostMedia {
  id: string;
  kind: 'image' | 'video';
  viewUrl?: string;
}

export type FeedPost = Omit<RawFeedPost, 'author' | 'contestEntry' | 'media'> & {
  author: PublicAuthor;
  // B-061: true only for a post that HAS media whose author currently has the toggle on. Returned to
  // every viewer including the author. A post with no media is always false.
  mediaSensitive: boolean;
  contest: FeedPostContest | null;
  media: FeedPostMedia[];
};

function toFeedPost(row: RawFeedPost, now: Date): FeedPost {
  const { contestEntry, media: rawMedia, ...rest } = row;
  // Same order as mediaUrls (the order the author listed the files), not upload order.
  const media: FeedPostMedia[] = orderedPostMedia(row.mediaUrls, rawMedia);
  const contest: FeedPostContest | null = contestEntry
    ? {
        entryId: contestEntry.id,
        kind: contestEntry.round.weekNumber === 4 ? 'final' : 'weekly',
        weekNumber: contestEntry.round.weekNumber,
        pinned:
          contestEntry.pinRemovedAt === null &&
          contestEntry.pinnedUntil !== null &&
          contestEntry.pinnedUntil.getTime() > now.getTime(),
        label: 'Contest post',
      }
    : null;
  const { mediaSensitive: authorMediaSensitive, ...authorName } = row.author;
  return {
    ...rest,
    author: { ...toPublicUser(authorName), picture: null },
    mediaSensitive: (media.length > 0 || rest.mediaUrls.length > 0) && authorMediaSensitive === true,
    contest,
    media,
  };
}

// backend/w7-contest (B-091, Decision Log #386, #400, #404). Two read gates for contest entries:
//
//  - visibleFrom: a FINAL entry is hidden from everyone except its author until the reveal. Applied
//    to EVERY post read for a known viewer (feeds, single post, comments, reactions): a hidden post
//    is a 404, exactly like a post that does not exist, so nobody learns an entry was uploaded.
//  - communityFeedFrom: GET /posts/feed omits a final entry until the pin is removed (it is "not also
//    a normal Community-feed post" during the contest month). Only getFeed applies this one.
//  - post media (backend/w14-post-media-pipeline, Decision Log #419 item 5): a post with ANY attached
//    media that is not 'approved' is visible to its author only (post-media-visibility.util.ts). ANDed
//    in here so every read path that already calls this inherits it.
//  - the author's Public profile toggle (B-060, postProfileVisibleTo): same ANDed-in treatment.
export function visibleToViewer(viewerId: string, now: Date): Prisma.PostWhereInput {
  return {
    AND: [
      { OR: [{ visibleFrom: null }, { visibleFrom: { lte: now } }, { authorId: viewerId }] },
      postMediaVisibleTo(viewerId),
      // B-060 (Public profile toggle): a post by an author whose profile is private to this viewer is a 404, like a
      // post that does not exist. Banter Room posts and Contest entries are exempt (profile-visibility.util.ts).
      postProfileVisibleTo(viewerId),
      // B-289 (Decision Log #483): a post a moderator removed is absent for EVERYONE, its author included (the
      // author only learns of it from the single-post stub, getPostById). Soft removal: the row stays for staff.
      POST_NOT_REMOVED,
    ],
  };
}

// R116: a Commentary competition entry is held back the same way, until its results are published or it is
// cancelled (competition-visibility.filters.ts).
// What an ANONYMOUS reader may see of a post (no viewer to be the author, no block, no private profile).
export function visibleToPublic(now: Date): Prisma.PostWhereInput {
  return {
    AND: [
      { OR: [{ visibleFrom: null }, { visibleFrom: { lte: now } }] },
      POST_MEDIA_ALL_APPROVED,
      postProfileVisibleTo(undefined),
      POST_NOT_REMOVED,
    ],
  };
}

function inCommunityFeed(now: Date): Prisma.PostWhereInput {
  return { AND: [{ OR: [{ communityFeedFrom: null }, { communityFeedFrom: { lte: now } }] }, COMPETITION_POST_RELEASED] };
}

// Options for createPost that only the contest uses (the final entry's upload).
export interface CreatePostOptions {
  /** Hide the post from everyone but its author until this instant (Post.visibleFrom). */
  visibleFrom?: Date;
  /** Keep the post out of GET /posts/feed until this instant (Post.communityFeedFrom). */
  communityFeedFrom?: Date;
  /** The final contest entry takes exactly one uploaded VIDEO (Decision Log #419 item 7). */
  singleVideoOnly?: boolean;
  /** Runs inside the post's own transaction, so a caller can add rows that must land atomically with it. */
  inTransaction?: (tx: Prisma.TransactionClient, post: { id: string; createdAt: Date }) => Promise<void>;
}

// Internal-only variant of POST_SELECT that additionally pulls
// Post.sequence — the monotonic keyset-pagination tiebreaker (see its
// own comment in schema.prisma). Used ONLY inside
// paginatePostsWithViewerState()'s own fetch, to build a correct
// nextCursor/WHERE filter; `sequence` is stripped back off every row
// before it's handed to attachViewerState() or returned to a caller, so
// FeedPost / the public API payload are completely unchanged by this —
// see paginatePostsWithViewerState() below.
const POST_SELECT_WITH_SEQUENCE = {
  ...POST_SELECT,
  sequence: true,
} as const;

// Every post-reading surface (GET /posts/feed, GET /clubs/:id/feed, GET /posts/:id, comments, saved posts) shows
// only posts whose author passes the one shared rule in users/visible-author.ts: an active (or anonymised) account
// that is not a minor without confirmed guardian consent. A deactivated, pending-deletion or suspended account's
// content is hidden while it is in that state, and reactivation brings it back with no backfill. An anonymised
// author's posts are kept with the attribution removed, so 'deleted' is allowed for content. The caller of
// getFeed()/getClubFeed()/getPostById() is always an active user, so this never hides the caller's OWN posts.
const VISIBLE_AUTHOR_POST_FILTER: Prisma.PostWhereInput = visiblePostAuthorWhere();

// What GET /posts/feed and GET /posts/:id actually return to a client:
// the raw post plus three per-request-user-computed booleans (Decision
// Log #153). None of them are stored columns — they're derived, per
// request, from the CALLING user's own Like / SavedPost / Follow rows:
//
//   - isLiked            — does a Like row exist for (callerId, postId)?
//   - isSaved            — does a SavedPost row exist for (callerId, postId)?
//   - author.isFollowing — does a Follow row exist for
//                          (followerId: callerId, followeeId: post.authorId)?
//   - author.followRequested — the caller (an adult) asked to follow this author (under 18) and the answer has not
//                          been a follow: the request is waiting, or was declined less than 30 days ago. The same
//                          yes/no GET /users/:id/public-profile gives (followRequested), from the same rule
//                          (users/follow-request-state.util.ts), so the Follow button reads "Requested" in the
//                          feed exactly as it does on the profile. A decline and a wait give the identical value;
//                          it never carries a status or a date. False when isFollowing is true and for the
//                          caller's own posts.
//
// isFollowing is a hard `false` — never a lookup result — for the
// caller's OWN posts: UsersService.followUser rejects a self-follow, so a
// Follow row where followerId === followeeId can never exist, and the
// frontend consumes a real `false` more simply than a null.
//
// These are computed WITHOUT an N+1: getFeed() resolves a whole page in
// three batched `findMany({ where: { …: { in: [...] } } })` queries;
// getPostById() resolves a single row with three unique-key existence
// checks. See attachViewerState() / getPostById().
export type FeedPostWithViewerState = FeedPost & {
  isLiked: boolean;
  isSaved: boolean;
  author: FeedPost['author'] & { isFollowing: boolean; followRequested: boolean };
};

export interface FeedPage {
  items: FeedPostWithViewerState[];
  nextCursor: string | null;
}

// Fields returned for a comment's embedded author — deliberately the
// same narrow set as POST_AUTHOR_SELECT, for the identical reason: no
// `GET /users/:id/profile` exists yet to define a public field set, so
// `id` + `displayName` is the narrowest defensible shape until it does.
const COMMENT_SELECT = {
  id: true,
  postId: true,
  authorId: true,
  author: { select: POST_AUTHOR_SELECT },
  contentText: true,
  // True when the POST's author hid this comment. Only the post's author
  // and the comment's own author ever receive a hidden row (getComments).
  hidden: true,
  // B-289: read only to turn a removed comment into a stub (toCommentThreadItem); never part of FeedComment.
  removedByModerationAt: true,
  createdAt: true,
} as const;

type RawFeedComment = Prisma.CommentGetPayload<{ select: typeof COMMENT_SELECT }>;
export type FeedComment = Omit<RawFeedComment, 'author' | 'removedByModerationAt'> & { author: PublicAuthor };

// B-289 (Decision Log #483): what a comment a moderator removed looks like in the thread -- a stub with no text and
// no author. It stays in place so replies and ordering still make sense, and is not counted toward commentCount.
export interface RemovedPostStub {
  id: string;
  removedByModeration: true;
}

export interface RemovedFeedComment {
  id: string;
  createdAt: Date;
  removedByModeration: true;
}

function toFeedComment(row: RawFeedComment): FeedComment {
  // removedByModerationAt is selected only for toCommentThreadItem; it is never part of FeedComment.
  const rest: Partial<RawFeedComment> = { ...row };
  delete rest.removedByModerationAt;
  return { ...(rest as Omit<RawFeedComment, 'removedByModerationAt'>), author: { ...toPublicUser(row.author), picture: null } };
}

function toCommentThreadItem(row: RawFeedComment): FeedComment | RemovedFeedComment {
  if (row.removedByModerationAt) {
    return { id: row.id, createdAt: row.createdAt, removedByModeration: true };
  }
  return toFeedComment(row);
}

// Internal-only variant of COMMENT_SELECT that additionally pulls
// Comment.sequence for the same reason POST_SELECT_WITH_SEQUENCE exists
// above — used only inside getComments()'s own fetch, stripped back off
// before the rows are returned, so FeedComment / the public API payload
// are unchanged.
const COMMENT_SELECT_WITH_SEQUENCE = {
  ...COMMENT_SELECT,
  sequence: true,
} as const;

export interface CommentPage {
  items: (FeedComment | RemovedFeedComment)[];
  nextCursor: string | null;
}

export interface LikeState {
  postId: string;
  liked: boolean;
  likeCount: number;
}

export interface SaveState {
  postId: string;
  saved: boolean;
}

export interface ViewState {
  postId: string;
  viewCount: number;
}

// Shape for a single GET /users/:id/saved-posts entry: the saved-at
// timestamp plus the full embedded post (reusing POST_SELECT, same
// field-minimization discipline as everywhere else in this module).
//
// The embedded `post` carries the same per-caller viewer state the feed does (isLiked / isSaved /
// author.isFollowing, Decision Log #153), attached in getSavedPosts() through the same
// attachViewerState() helper, so a saved post the caller already liked, or whose author they follow,
// shows that on first load. `isSaved` is true for every row by definition. createPost's response is
// still the raw shape (a freshly created post: all three are trivially false).
const SAVED_POST_SELECT = {
  postId: true,
  savedAt: true,
  post: { select: POST_SELECT },
} as const;

type RawSavedPostEntry = Prisma.SavedPostGetPayload<{ select: typeof SAVED_POST_SELECT }>;
export type SavedPostEntry = Omit<RawSavedPostEntry, 'post'> & { post: FeedPostWithViewerState };
type RawSavedPostEntryWithFeedPost = Omit<RawSavedPostEntry, 'post'> & { post: FeedPost };

function toSavedPostEntry(row: RawSavedPostEntry, now: Date): RawSavedPostEntryWithFeedPost {
  return { ...row, post: toFeedPost(row.post, now) };
}

// Internal-only variant of SAVED_POST_SELECT that additionally pulls
// SavedPost.sequence — same reason as POST_SELECT_WITH_SEQUENCE /
// COMMENT_SELECT_WITH_SEQUENCE above. Used only inside
// getSavedPosts()'s own fetch, stripped back off before the rows are
// returned.
const SAVED_POST_SELECT_WITH_SEQUENCE = {
  ...SAVED_POST_SELECT,
  sequence: true,
} as const;

export interface SavedPostPage {
  items: SavedPostEntry[];
  nextCursor: string | null;
}

// Drops the internal-only `sequence` field a *_SELECT_WITH_SEQUENCE
// query pulls in purely to build a correct keyset cursor (see
// POST_SELECT_WITH_SEQUENCE's own comment) — never part of any public
// response shape, so every pagination method strips it back off before
// the row reaches attachViewerState()/a caller.
function stripSequence<T extends { sequence: number }>(row: T): Omit<T, 'sequence'> {
  const rest: Omit<T, 'sequence'> & { sequence?: number } = { ...row };
  delete rest.sequence;
  return rest;
}

@Injectable()
export class FeedService {
  // The clock is optional so a unit test (or a module that does not import ClockModule) falls back to
  // the system clock; the Contest e2e overrides APP_CLOCK to drive a whole contest month.
  constructor(
    private readonly prisma: PrismaService,
    @Optional() @Inject(APP_CLOCK) private readonly clock: Clock = systemClock,
    // backend/w12-points (B-093): the two daily caps, held in configuration. Optional so a unit test or
    // a module that does not import PointsModule falls back to the spec's defaults (40 / 20).
    @Optional() private readonly pointsConfig?: PointsConfig,
    // backend/w14-post-media-pipeline: the per-post file limit (configuration) and the object store the
    // deleted post's files are removed from. Both optional for the same reason as the two above.
    @Optional() private readonly postMediaConfig?: PostMediaConfig,
    @Optional() private readonly storage?: StorageService,
    // backend/media-privacy-vetting-followups (B-257): signs the AUTHOR's own view links for files that are not
    // public yet. Optional for the same reason as the rest (a unit test needs no object store).
    @Optional() private readonly directStorage?: DirectUploadStorageService,
  ) {}

  /**
   * For posts the VIEWER wrote: adds a short-lived signed `viewUrl` to each attached file that is not publicly
   * available (pending, held by reports, or rejected), so the author can see their own file while it is under
   * review. Never touches anyone else's post. One query for all of the page's own media; a storage outage just
   * leaves the links off.
   */
  private async withAuthorMediaViewUrls<T extends FeedPost>(viewerId: string, posts: T[]): Promise<T[]> {
    const ownMediaIds = posts.filter((p) => p.authorId === viewerId).flatMap((p) => p.media.map((m) => m.id));
    const ttl = this.postMediaConfig?.viewUrlTtlSeconds ?? 300;
    const links = await ownMediaViewUrls(this.prisma, this.directStorage, ttl, viewerId, ownMediaIds);
    if (links.size === 0) return posts;
    return posts.map((p) =>
      p.authorId !== viewerId ? p : { ...p, media: p.media.map((m) => (links.has(m.id) ? { ...m, viewUrl: links.get(m.id) } : m)) },
    );
  }

  /**
   * Decision Log #934: puts each author's approved picture on the posts of a page, for what THIS viewer may see
   * (profile-picture-visibility.util.ts, the rule the profile page uses). ONE batched query for every author on
   * the page, none per post, and none at all for an empty page.
   */
  private async withAuthorPictures<T extends FeedPost>(viewerId: string, posts: T[]): Promise<T[]> {
    const pictures = await loadProfilePictures(this.prisma, viewerId, posts.map((p) => p.authorId));
    if (pictures.size === 0) return posts;
    return posts.map((p) => {
      const picture = pictures.get(p.authorId);
      return picture ? { ...p, author: { ...p.author, picture } } : p;
    });
  }

  /** Same for the authors of a page of comments. A removed-comment stub has no author and is left alone. */
  private async withCommentAuthorPictures(
    viewerId: string | undefined,
    items: Array<FeedComment | RemovedFeedComment>,
  ): Promise<Array<FeedComment | RemovedFeedComment>> {
    const comments = items.filter((c): c is FeedComment => 'author' in c);
    const pictures = await loadProfilePictures(this.prisma, viewerId, comments.map((c) => c.authorId));
    if (pictures.size === 0) return items;
    return items.map((c) => {
      if (!('author' in c)) return c;
      const picture = pictures.get(c.authorId);
      return picture ? { ...c, author: { ...c.author, picture } } : c;
    });
  }

  private readonly mediaLogger = new Logger('FeedService.media');

  private get pointsCaps(): PointsCaps {
    return this.pointsConfig?.caps ?? DEFAULT_POINTS_CAPS;
  }

  async createPost(authorId: string, dto: CreatePostDto, options: CreatePostOptions = {}): Promise<FeedPost> {
    // Cross-field rule ("at most one of clubPageId/banterRoomId"), so it
    // belongs in the service layer, not a static DTO decorator — same
    // precedent as RegistrationService enforcing "guardian required when
    // isMinor" instead of putting that logic on RegisterDto itself (see
    // registration.service.ts / register.dto.ts).
    if (dto.clubPageId && dto.banterRoomId) {
      throw new BadRequestException('A post cannot belong to both a club page and a Banter Room');
    }
    // A room that is not active takes no new posts from members (an unknown room is answered below, as before).
    if (dto.banterRoomId) await assertBanterRoomActive(this.prisma, dto.banterRoomId, 'ignore');

    // backend/w14-post-media-pipeline (Decision Log #419): media comes ONLY from the caller's own verified
    // uploads (mediaIds); a free URL is no longer accepted on any user route. The files must be the
    // author's, unattached, verified and not rejected. They need not be approved yet: a post with media
    // still under review is simply visible to its author only (post-media-visibility.util.ts).
    const mediaIds = dto.mediaIds ?? [];
    const media = await loadAttachableMedia(this.prisma, authorId, mediaIds, {
      singleVideoOnly: options.singleVideoOnly,
      maxPerPost: this.postMediaConfig?.limits.maxPerPost,
    });

    try {
      // Wrapped in a transaction (previously a bare create) so the
      // baseline-engagement points award lands atomically with the Post
      // — sprint-2/contest-data-model-backend, Decision Log #219. Same
      // "write the ledger row in the same tx as the thing it pays for"
      // discipline the like/follow/contest award sites use. refId is the
      // new post id (always unique, so the ledger @@unique never fires
      // here); occurredAt is the post's own createdAt, not write time.
      return await this.prisma.$transaction(async (tx) => {
        const post = await tx.post.create({
          data: {
            authorId,
            contentText: dto.contentText,
            mediaUrls: media.map((m) => m.publicUrl),
            clubPageId: dto.clubPageId,
            banterRoomId: dto.banterRoomId,
            visibleFrom: options.visibleFrom,
            communityFeedFrom: options.communityFeedFrom,
          },
          select: POST_SELECT,
        });
        // sprint-4/trending-topics-backend — same "land atomically with
        // the Post" discipline as the points award immediately above:
        // extracts every #hashtag in dto.contentText and records it
        // against this post (Hashtag upsert + PostHashtag row), all
        // inside this same transaction so a rolled-back post creation
        // never leaves an orphaned hashtag row behind. See
        // search/hashtag.util.ts and search/README.md's "Trending
        // topics" section.
        await recordPostHashtags(tx, post.id, dto.contentText, post.createdAt);
        await attachMediaToPost(tx, post.id, authorId, mediaIds);
        if (options.inTransaction) {
          await options.inTransaction(tx, { id: post.id, createdAt: post.createdAt });
        }
        if (options.inTransaction || mediaIds.length > 0) {
          // Re-read so the returned post carries the contest label the callback attached and the files that
          // were attached AFTER the create above (its select ran before the attach).
          const reread = await tx.post.findUniqueOrThrow({ where: { id: post.id }, select: POST_SELECT });
          return toFeedPost(reread, this.clock.now());
        }
        return toFeedPost(post, this.clock.now());
      }).then(async (created) => (await this.withAuthorMediaViewUrls(authorId, await this.withAuthorPictures(authorId, [created])))[0]);
    } catch (err) {
      // A clubPageId/banterRoomId that's well-formed at the DTO layer
      // (a non-empty string) but doesn't reference a real row fails at
      // the database as a foreign-key violation (Prisma P2003) — surface
      // that as a 400, not an unhandled 500.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
        throw new BadRequestException('clubPageId or banterRoomId does not reference a real record');
      }
      throw err;
    }
  }

  // Scope: the caller's own posts, plus posts by anyone the caller
  // follows (Follow model: followerId is the caller, followeeId is who
  // they follow — `author.followedBy` is the inverse side, Follow rows
  // where the post's author is the followee). Build Plan Section 4.3
  // lists the `GET /posts/feed` endpoint but does not define its scope
  // beyond that — this is a judgment call, flagged as a Decision Log
  // candidate in feed/README.md rather than invented silently. Club-page
  // and Banter-Room membership are deliberately NOT part of this scope
  // query on their own (a post from a club/room the caller belongs to,
  // by an author the caller doesn't follow, will not appear) — see the
  // README for why that's flagged too.
  async getFeed(userId: string, query: FeedQueryDto): Promise<FeedPage> {
    // Math.min is defense-in-depth: FeedQueryDto's own @Max(50) already
    // enforces this at the HTTP boundary, but getFeed() is also callable
    // directly (as it is in this module's own unit tests), so the
    // ceiling shouldn't rely solely on a decorator upstream of it.
    const limit = Math.min(query.limit ?? FEED_DEFAULT_PAGE_SIZE, FEED_MAX_PAGE_SIZE);

    const scopeFilter: Prisma.PostWhereInput = {
      AND: [
        VISIBLE_AUTHOR_POST_FILTER,
        { OR: [{ authorId: userId }, { author: { followedBy: { some: { followerId: userId } } } }] },
        // A final contest entry is not a normal Community-feed post until the pin is removed.
        inCommunityFeed(this.clock.now()),
      ],
    };

    const where: Prisma.PostWhereInput = query.cursor
      ? { AND: [scopeFilter, this.buildCursorFilter(query.cursor)] }
      : scopeFilter;

    return this.paginatePostsWithViewerState(where, limit, userId);
  }

  // GET /clubs/:id/feed (sprint-2/club-fan-page-backend) — the
  // club-scoped counterpart of getFeed(), closing the backend half of
  // Decision Log #157. Section 4.3's GET /posts/feed is scoped to the
  // caller's own posts + follows and deliberately never reads
  // Post.clubPageId (see getFeed()'s own scope comment / feed/README.md
  // point 2); this is the club fan-page feed — every Post whose
  // clubPageId matches, newest-first, regardless of whether the caller
  // follows the author.
  //
  // Lives on FeedService (not ClubsService) so it reuses POST_SELECT,
  // attachViewerState (Decision Log #153 — isLiked / isSaved /
  // author.isFollowing), buildCursorFilter, and the feed cursor util
  // as-is: the response is the exact same FeedPage /
  // FeedPostWithViewerState shape GET /posts/feed returns, which is what
  // "paginated consistently with GET /posts/feed" means in practice.
  // ClubsController owns the /clubs/:id/feed route and calls
  // ClubsService.assertClubExists(id) before this runs, so a
  // non-existent club is a 404 (matching GET /clubs/:id); this method
  // itself does not re-check and would simply return an empty page for
  // an unknown clubPageId.
  //
  // No restricted-pending-minor content leak on this feed: POST /posts
  // is GuardianConsentGuard-gated (Decision Log #21), so a
  // restricted-pending minor has no posts to surface here in the first
  // place — nothing analogous to ClubsService.getClubMembers's roster
  // filter is needed. Deactivated-author posts ARE filtered, though
  // (VISIBLE_AUTHOR_POST_FILTER, Decision Log #221) — a deactivated user
  // may well have posted to a club page while active.
  async getClubFeed(clubPageId: string, userId: string, query: FeedQueryDto): Promise<FeedPage> {
    const limit = Math.min(query.limit ?? FEED_DEFAULT_PAGE_SIZE, FEED_MAX_PAGE_SIZE);

    const scopeFilter: Prisma.PostWhereInput = { clubPageId, ...VISIBLE_AUTHOR_POST_FILTER };
    const where: Prisma.PostWhereInput = query.cursor
      ? { AND: [scopeFilter, this.buildCursorFilter(query.cursor)] }
      : scopeFilter;

    return this.paginatePostsWithViewerState(where, limit, userId);
  }

  // GET /banter-rooms/:id/posts (sprint-3/banter-rooms-backend) — the
  // Banter Room feed, the room-scoped counterpart of getClubFeed().
  // Every Post whose banterRoomId matches, newest-first, keyset-
  // paginated, identical FeedPage / FeedPostWithViewerState shape to GET
  // /posts/feed and GET /clubs/:id/feed. Section 4.3's GET /posts/feed
  // is scoped to the caller's own posts + follows and deliberately never
  // reads Post.banterRoomId (getFeed()'s own scope comment) — this is
  // the room's own feed.
  //
  // BanterController.roomFeed calls BanterService.assertRoomExists(id)
  // before this runs, so a non-existent room is a 404 (matching GET
  // /banter-rooms/:id); this method itself does not re-check and would
  // return an empty page for an unknown banterRoomId. No restricted-
  // pending-minor content leak: POST /banter-rooms/:id/posts is
  // GuardianConsentGuard-gated, so such a minor has no room posts to
  // surface. Deactivated-author posts ARE filtered
  // (VISIBLE_AUTHOR_POST_FILTER, Decision Log #221).
  async getBanterRoomFeed(
    banterRoomId: string,
    userId: string,
    query: FeedQueryDto,
  ): Promise<FeedPage> {
    const limit = Math.min(query.limit ?? FEED_DEFAULT_PAGE_SIZE, FEED_MAX_PAGE_SIZE);

    const scopeFilter: Prisma.PostWhereInput = { banterRoomId, ...VISIBLE_AUTHOR_POST_FILTER };
    const where: Prisma.PostWhereInput = query.cursor
      ? { AND: [scopeFilter, this.buildCursorFilter(query.cursor)] }
      : scopeFilter;

    return this.paginatePostsWithViewerState(where, limit, userId);
  }

  // GET /users/:id/posts and GET /users/:id/media (CH-H33): one person's posts, newest first, in the
  // same page shape as GET /posts/feed. Every post-level rule (block, removed, held media, hidden final
  // entry, private profile) is the shared pipeline's; only the scope is added here.
  //
  // `author: profileVisibleTo` is ANDed in ON TOP of visibleToViewer on purpose: that one lets Banter
  // Room posts and contest/competition entries through for a private author (they are public where they
  // were posted), but a private PROFILE lists nothing to a non-follower.
  //
  // getFeed's community-feed placement rule (inCommunityFeed) is not applied: like the single post, club,
  // room and saved lists, this is not the Community feed.
  async getUserPosts(
    profileId: string,
    viewerId: string,
    query: FeedQueryDto,
    options: { mediaOnly?: boolean } = {},
  ): Promise<FeedPage> {
    await this.assertProfileReadable(profileId, viewerId);
    const limit = Math.min(query.limit ?? FEED_DEFAULT_PAGE_SIZE, FEED_MAX_PAGE_SIZE);

    const scope: Prisma.PostWhereInput[] = [
      { authorId: profileId },
      VISIBLE_AUTHOR_POST_FILTER,
      { author: { is: profileVisibleTo(viewerId) } },
    ];
    if (options.mediaOnly) {
      // At least one APPROVED image or video, for the author too (a file still under review does not
      // put a post on the Media tab).
      scope.push({
        media: { some: { status: 'approved', hiddenPendingReview: false, kind: { in: ['image', 'video'] } } },
      });
    }
    if (query.cursor) scope.push(this.buildCursorFilter(query.cursor));

    return this.paginatePostsWithViewerState({ AND: scope }, limit, viewerId);
  }

  // The same plain 404 GET /users/:id/public-profile gives. A viewer who did the blocking is not
  // refused (they can still open the profile); the pipeline's block filter gives them an empty page.
  private async assertProfileReadable(profileId: string, viewerId: string): Promise<void> {
    const [user, blockRows] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: profileId },
        select: { accountStatus: true, isMinor: true, guardian: { select: { consentStatus: true } } },
      }),
      profileId === viewerId
        ? Promise.resolve([] as Array<{ blockerId: string; blockedId: string }>)
        : this.prisma.block.findMany({
            where: blockedPairWhere(viewerId, profileId),
            select: { blockerId: true, blockedId: true },
          }),
    ]);
    if (
      !user ||
      publicProfileUnavailable(user) ||
      relationFromRows(blockRows, viewerId, profileId) === 'other_blocked_viewer'
    ) {
      throw new NotFoundException('User not found');
    }
  }

  // Shared "fetch limit+1 posts newest-first, trim the lookahead row,
  // build nextCursor from the last kept row, attach viewer state"
  // pipeline — getFeed(), getClubFeed() and getBanterRoomFeed() differ
  // only in their WHERE clause. Factored once here for the same reason
  // UsersService.toFollowPage was (two callers, identical shape); the
  // per-caller inline repetition getComments()/getSavedPosts() still
  // use is fine for their single callers, this isn't a push to unify
  // those too.
  //
  // Keyset pagination (Section 5.5) ordered most-recent-first: createdAt
  // desc, sequence desc as the tiebreaker for rows sharing the same
  // createdAt timestamp — see cursor.util.ts, feed-query.dto.ts, and the
  // comment on Post.sequence in schema.prisma for why the tiebreaker is
  // a monotonic counter rather than the row's own (random-UUID) `id`.
  // take: limit + 1 is the standard "fetch one extra row" trick to know
  // whether a next page exists without a separate COUNT() query.
  private async paginatePostsWithViewerState(
    where: Prisma.PostWhereInput,
    limit: number,
    userId: string,
  ): Promise<FeedPage> {
    // B-039 (Decision Log #396, #402 item 4): a block hides the other user's
    // posts in BOTH directions, on every feed that goes through this pipeline
    // (own/follows feed, club feed, Banter room feed). Counts are untouched.
    const now = this.clock.now();
    const rows = await this.prisma.post.findMany({
      where: { AND: [where, { author: { is: notBlockedWith(userId) } }, visibleToViewer(userId, now)] },
      orderBy: [{ createdAt: 'desc' }, { sequence: 'desc' }],
      take: limit + 1,
      select: POST_SELECT_WITH_SEQUENCE,
    });

    const hasMore = rows.length > limit;
    const trimmedWithSequence = hasMore ? rows.slice(0, limit) : rows;
    const last = trimmedWithSequence[trimmedWithSequence.length - 1];
    const nextCursor =
      hasMore && last ? encodeFeedSequenceCursor({ createdAt: last.createdAt, sequence: last.sequence }) : null;

    // Strip `sequence` back off before this ever reaches
    // attachViewerState()/a caller — it exists only to build the cursor
    // above, and was never part of the public FeedPost shape (see
    // POST_SELECT_WITH_SEQUENCE's own comment).
    const trimmed: FeedPost[] = trimmedWithSequence.map((row) => toFeedPost(stripSequence(row), now));

    const items = await this.attachViewerState(userId, trimmed);
    return { items, nextCursor };
  }

  // Decision Log #153 — resolves isLiked / isSaved / author.isFollowing
  // for a whole feed page in THREE batched queries, never one lookup per
  // post (no N+1). Empty-page-safe: a page with no posts skips all three
  // lookups rather than issuing empty-IN queries. The follow lookup is
  // additionally scoped to authors OTHER than the caller — a self-follow
  // row never exists, so the caller's own posts get isFollowing: false
  // with nothing queried for them. author.followRequested comes from ONE more batched query over the same author
  // ids (users/follow-request-state.util.ts), run in the same Promise.all: no query per post, none for an empty page
  // or a page of only the caller's own posts.
  private async attachViewerState(userId: string, posts: FeedPost[]): Promise<FeedPostWithViewerState[]> {
    if (posts.length === 0) {
      return [];
    }

    const postIds = posts.map((p) => p.id);
    const otherAuthorIds = [
      ...new Set(posts.filter((p) => p.authorId !== userId).map((p) => p.authorId)),
    ];

    const [likedRows, savedRows, followedRows, requestedAuthorIds] = await Promise.all([
      this.prisma.like.findMany({
        where: { userId, postId: { in: postIds } },
        select: { postId: true },
      }),
      this.prisma.savedPost.findMany({
        where: { userId, postId: { in: postIds } },
        select: { postId: true },
      }),
      otherAuthorIds.length > 0
        ? this.prisma.follow.findMany({
            where: { followerId: userId, followeeId: { in: otherAuthorIds } },
            select: { followeeId: true },
          })
        : Promise.resolve([] as { followeeId: string }[]),
      followRequestedAmong(this.prisma, userId, otherAuthorIds, this.clock.now()),
    ]);

    const likedPostIds = new Set(likedRows.map((r) => r.postId));
    const savedPostIds = new Set(savedRows.map((r) => r.postId));
    const followedAuthorIds = new Set(followedRows.map((r) => r.followeeId));

    const withState = posts.map((post) => ({
      ...post,
      isLiked: likedPostIds.has(post.id),
      isSaved: savedPostIds.has(post.id),
      author: {
        ...post.author,
        isFollowing: post.authorId !== userId && followedAuthorIds.has(post.authorId),
        followRequested:
          post.authorId !== userId && !followedAuthorIds.has(post.authorId) && requestedAuthorIds.has(post.authorId),
      },
    }));
    return this.withAuthorMediaViewUrls(userId, await this.withAuthorPictures(userId, withState));
  }

  private buildCursorFilter(rawCursor: string): Prisma.PostWhereInput {
    const cursor = decodeFeedSequenceCursor(rawCursor);
    return {
      OR: [
        { createdAt: { lt: cursor.createdAt } },
        { createdAt: cursor.createdAt, sequence: { lt: cursor.sequence } },
      ],
    };
  }

  // GET /posts/:id — reuses POST_SELECT as-is (see feed/README.md: no
  // divergence needed, the fields a single-post view should show are the
  // same fields a feed-list view should show). A non-existent id is a
  // 404, never a silent null 200 — callers (including the like/comment/
  // save handlers below, via their own existence checks) should never
  // have to distinguish "post not found" from "post found but empty."
  //
  // Takes `userId` (the caller, from @CurrentUser() — a real controller-
  // signature change made alongside this, see feed.controller.ts) so it
  // can attach the same isLiked / isSaved / author.isFollowing viewer
  // state getFeed() does (Decision Log #153). One row, so three
  // unique-key existence checks — no batching needed. isFollowing is
  // forced false without a lookup for the caller's own post, same as
  // attachViewerState().
  async getPostById(postId: string, userId: string): Promise<FeedPostWithViewerState | RemovedPostStub> {
    // findFirst (not findUnique) so VISIBLE_AUTHOR_POST_FILTER (Decision
    // Log #221) applies: a post whose author is deactivated /
    // pending_deletion is treated as not-found here, exactly as it's
    // absent from GET /posts/feed — the "hide via 404" convention this
    // codebase already uses for restricted content.
    const now = this.clock.now();
    const rawPost = await this.prisma.post.findFirst({
      where: {
        AND: [
          { id: postId },
          VISIBLE_AUTHOR_POST_FILTER,
          { author: { is: notBlockedWith(userId) } },
          visibleToViewer(userId, now),
        ],
      },
      select: POST_SELECT,
    });
    if (!rawPost) {
      // B-289 (Decision Log #483): for everyone but the AUTHOR a removed post is exactly a post that does not
      // exist (this same 404). The author alone gets a stub that says it was removed, and nothing else.
      const removed = await this.prisma.post.findFirst({
        where: { id: postId, authorId: userId, removedByModerationAt: { not: null } },
        select: { id: true },
      });
      if (removed) {
        return { id: removed.id, removedByModeration: true };
      }
      throw new NotFoundException('Post not found');
    }
    const post = toFeedPost(rawPost, now);

    const isOwnPost = post.authorId === userId;
    const [likeRow, savedRow, followRow, requestedAuthorIds] = await Promise.all([
      this.prisma.like.findUnique({
        where: { userId_postId: { userId, postId } },
        select: { id: true },
      }),
      this.prisma.savedPost.findUnique({
        where: { userId_postId: { userId, postId } },
        select: { id: true },
      }),
      isOwnPost
        ? Promise.resolve(null)
        : this.prisma.follow.findUnique({
            where: { followerId_followeeId: { followerId: userId, followeeId: post.authorId } },
            select: { id: true },
          }),
      // The same yes/no the profile gives: this post's author (under 18) has a waiting, or recently declined,
      // follow request from the caller. One batched helper call (no query for the caller's own post).
      followRequestedAmong(this.prisma, userId, isOwnPost ? [] : [post.authorId], now),
    ]);

    const [withLinks] = await this.withAuthorMediaViewUrls(userId, await this.withAuthorPictures(userId, [post]));
    return {
      ...withLinks,
      isLiked: likeRow !== null,
      isSaved: savedRow !== null,
      author: {
        ...withLinks.author,
        isFollowing: followRow !== null,
        followRequested: !isOwnPost && followRow === null && requestedAuthorIds.has(post.authorId),
      },
    };
  }

  // Shared existence check for every action endpoint below (like/unlike,
  // comment, save/unsave) — all six need "does this postId reference a
  // real Post" as their first move, and all six must 404 (not a raw FK
  // violation surfaced as 400/500) when it doesn't.
  //
  // Returns { id, authorId } rather than void, as of the follow/
  // notification-wiring PR (sprint-2/follow-and-notifications): likePost
  // and addComment need the post's authorId to (a) determine the
  // Notification recipient and (b) suppress a self-notification when the
  // actor IS the post's author. unlikePost/savePost/unsavePost/
  // getComments still call this the same way as before and simply don't
  // use the returned value — a purely additive signature change, not a
  // restructuring of this shared check.
  //
  // B-039 (Decision Log #396, #402 item 4): when a `viewerId` is given and a
  // block exists between the viewer and the post's author, in EITHER direction,
  // the post is "not found" -- the same 404 as a post that does not exist, so a
  // blocked user learns nothing. Used by every action that READS or REACTS to
  // someone else's post (like, unlike, comment, view, comments list, save, unsave) and by the author's own
  // management routes (delete, comment settings, hide): every one of them passes the caller. Only the anonymous
  // reads pass no viewer (`publicOnly`).
  private async assertPostExists(
    postId: string,
    viewerId?: string,
    // An ANONYMOUS read (no viewer to be the author) must not see a hidden final contest entry
    // either.
    publicOnly = false,
    // The author's own delete stays open for their own post after a moderator removed it (Decision Log #483: the
    // author is shown a removal stub, and the post's files are kept for the report). Everyone else's lookup is
    // unchanged, and the query is the same for every caller.
    ownRemovedPostOpen = false,
  ): Promise<{ id: string; authorId: string; commentPermission: string }> {
    // findUnique with a relation filter next to the unique id (Prisma 5
    // extended-where-unique): still a primary-key lookup, now also requiring
    // "no block between the viewer and the author".
    // The author must pass the shared visible-author rule too (an active or anonymised account that is not a
    // minor without confirmed guardian consent): a post by anyone else is "not found" in the same single query,
    // so a missing post, a blocked author, a removed or still-hidden post and a restricted author all answer
    // alike, with the same database work.
    const post = await this.prisma.post.findUnique({
      where: viewerId
        ? {
            id: postId,
            author: { is: { AND: [notBlockedWith(viewerId), visibleAuthorWhere(VISIBLE_ACTIVE_OR_DELETED)] } },
            // A final contest entry is a 404 to everyone but its author until the reveal.
            AND: [
              ownRemovedPostOpen
                ? { OR: [visibleToViewer(viewerId, this.clock.now()), { authorId: viewerId }] }
                : visibleToViewer(viewerId, this.clock.now()),
            ],
          }
        : publicOnly
          ? {
              id: postId,
              author: { is: visibleAuthorWhere(VISIBLE_ACTIVE_OR_DELETED) },
              AND: [
                { OR: [{ visibleFrom: null }, { visibleFrom: { lte: this.clock.now() } }] },
                POST_MEDIA_ALL_APPROVED,
                // B-060: an anonymous reader is a stranger to every private profile.
                postProfileVisibleTo(undefined),
                // B-289: a removed post is absent for an anonymous reader too.
                POST_NOT_REMOVED,
              ],
            }
          : { id: postId, author: { is: visibleAuthorWhere(VISIBLE_ACTIVE_OR_DELETED) } },
      select: { id: true, authorId: true, commentPermission: true },
    });
    if (!post) {
      throw new NotFoundException('Post not found');
    }
    return post;
  }

  // POST /posts/:id/like. Like.@@unique([userId, postId]) is the
  // idempotency backstop: creating the Like row and incrementing
  // likeCount happen inside one interactive transaction
  // ($transaction(async (tx) => ...), not the array form getFeed's
  // sibling methods don't need here). Interactive, not array-form, is a
  // deliberate choice: the array form evaluates every operation eagerly
  // (each `prisma.model.method(...)` call is made — and, in a real
  // client, queued — before $transaction itself runs), so there is no
  // clean way to make the SECOND operation conditional on whether the
  // FIRST one actually happened. The callback form runs its body
  // top-to-bottom with normal `await`/throw semantics: if `tx.like.create`
  // throws (Postgres unique-constraint violation, Prisma P2002, because
  // this user already liked this post), `tx.post.update` never executes
  // at all — not even as a request — and the whole transaction rolls
  // back. That's caught below and treated as an idempotent success, not
  // a 500, and importantly NOT a double-increment of a count that was
  // already correct.
  //
  // Notification wiring (sprint-2/follow-and-notifications): a
  // Notification row (type: 'like', payloadRefId: postId, recipient
  // userId: the POST'S AUTHOR — never the actor) is created inside this
  // same transaction, immediately after the increment. Because it's
  // inside the same $transaction callback, if tx.like.create threw
  // P2002 above, execution never reaches this notification create at
  // all — the whole callback (increment included) already rolled back —
  // so a duplicate/idempotent like can never produce a duplicate
  // Notification. No self-notification: skipped entirely when the actor
  // IS the post's author (liking your own post is a real path through
  // this code today, tested explicitly).
  async likePost(userId: string, postId: string): Promise<LikeState> {
    const post = await this.assertPostExists(postId, userId);
    // backend/w7-contest: a final entry refuses engagement (even the author's) before the reveal.
    const now = this.clock.now();
    const contest = await loadContestEntryForPost(this.prisma, postId);
    assertFinalEntryUnlocked(contest, now);

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.like.create({ data: { userId, postId } });
        await tx.post.update({ where: { id: postId }, data: { likeCount: { increment: 1 } } });
        // The contest's own record of this like (a no-op unless the post is a contest entry and the
        // like falls inside its counting window). Same transaction as the Like, so a duplicate like
        // (P2002 above) rolls it back too.
        await recordEntryEngagement(tx, contest, { giverId: userId, kind: 'like', now });
        // B-062: the Block rule first (unchanged), then the recipient's notification preferences.
        if (
          post.authorId !== userId &&
          !(await hasBlockBetween(tx, userId, post.authorId)) &&
          (await shouldCreateNotification(tx, post.authorId, userId, 'like', now)) &&
          // Like, unlike, like again: one notification per (actor, post) in 24 hours.
          !(await notifiedWithinChurnWindow(tx, post.authorId, 'like', postId, userId, now))
        ) {
          await tx.notification.create({
            data: { userId: post.authorId, type: 'like', payloadRefId: postId, actorId: userId },
          });
        }
        // Baseline points (backend/w12-points, Decision Log #382/#383): the LIKER earns 1 point and the
        // post's creator 0.25, subject to self-exemption, eligibility and the daily caps. Only reached on
        // a genuine first like (a duplicate like throws P2002 on tx.like.create above and this whole
        // callback rolls back); a like -> unlike -> re-like restores the revoked rows, earning once.
        await awardEngagementPoints(tx, {
          kind: 'like',
          postId,
          postAuthorId: post.authorId,
          giverId: userId,
          now,
          caps: this.pointsCaps,
        });
      });
    } catch (err) {
      if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) {
        throw err;
      }
      // Already liked — fall through and report current state without
      // having touched likeCount a second time.
    }

    return { postId, liked: true, likeCount: await this.currentLikeCount(postId) };
  }

  // DELETE /posts/:id/like. Symmetric idempotency to likePost(): if no
  // Like row exists for this (userId, postId), this is a no-op success,
  // not a 404 — "you don't have this liked" and "you successfully
  // ensured this isn't liked" land on the same observable state, so
  // there's nothing to error about. When a row DOES exist, its deletion
  // and the likeCount decrement happen in the same interactive
  // transaction as likePost() above, for the identical
  // conditional-execution reason. The decrement itself additionally
  // guards against a race driving likeCount negative: it's expressed as
  // an `updateMany` scoped to `likeCount: { gt: 0 }`, so even if two
  // concurrent unlike requests both observed the Like row before either
  // deleted it, at most one of them can actually decrement once the row
  // (and, if it lost the race, the transaction itself) is gone. The
  // transaction is additionally wrapped to treat a concurrent-delete
  // race (Prisma P2025 — "record to delete does not exist," raised if a
  // second request's delete loses the race after this request's own
  // existence check passed) as the same idempotent success, rather than
  // a 500.
  async unlikePost(userId: string, postId: string): Promise<LikeState> {
    // The same visibility check as liking: a post the caller cannot see answers the same 404 (never a like count).
    const post = await this.assertPostExists(postId, userId);

    const existing = await this.prisma.like.findUnique({ where: { userId_postId: { userId, postId } } });
    if (existing) {
      const contest = await loadContestEntryForPost(this.prisma, postId);
      try {
        await this.prisma.$transaction(async (tx) => {
          await tx.like.delete({ where: { userId_postId: { userId, postId } } });
          await tx.post.updateMany({
            where: { id: postId, likeCount: { gt: 0 } },
            data: { likeCount: { decrement: 1 } },
          });
          // "Removed engagement excluded": an unlike takes the like out of the contest tally.
          await removeEntryEngagement(tx, contest, { giverId: userId, kind: 'like' });
          // Spec 9b: points are REVOKED when the engagement is removed (and the day's cap is freed).
          await revokeEngagementPoints(tx, {
            kind: 'like',
            postId,
            postAuthorId: post.authorId,
            giverId: userId,
            now: this.clock.now(),
          });
        });
      } catch (err) {
        if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025')) {
          throw err;
        }
        // Lost a race with a concurrent unlike — already gone, treat as
        // the same idempotent success.
      }
    }

    return { postId, liked: false, likeCount: await this.currentLikeCount(postId) };
  }

  private async currentLikeCount(postId: string): Promise<number> {
    const post = await this.prisma.post.findUnique({ where: { id: postId }, select: { likeCount: true } });
    return post?.likeCount ?? 0;
  }

  // POST /posts/:id/comments. Unlike likes/saves, a comment has no
  // uniqueness constraint to be idempotent about — two identical
  // comments from the same user are two distinct rows, same as two
  // identical posts would be. What DOES need atomicity is the Comment
  // row and the commentCount increment landing together: the same
  // interactive-transaction pattern as likePost/unlikePost above (see
  // their comments for why the callback form, not the array form, is
  // used throughout this module) — see the comment on Post.commentCount
  // in schema.prisma for the obligation this honors. There is no
  // decrement path here on purpose: Section 4.3 has no
  // DELETE /posts/:id/comments/:commentId, so nothing in this codebase
  // ever removes a Comment row — see schema.prisma and feed/README.md.
  //
  // Notification wiring (sprint-2/follow-and-notifications): same
  // pattern as likePost — a Notification row (type: 'comment',
  // payloadRefId: postId, recipient userId: the POST'S AUTHOR, i.e.
  // `post.authorId` below, never the commenter) is created inside this
  // same transaction, after the Comment row and the commentCount
  // increment. No self-notification when the commenter IS the post's
  // author (`post.authorId !== authorId`, where `authorId` here is the
  // COMMENT's author param, not to be confused with `post.authorId`).
  // Unlike likePost, there is no idempotency concern to guard against
  // here — every addComment call creates a genuinely new Comment row
  // (see the comment above), so there's no duplicate-notification case
  // analogous to the like P2002 path.
  async addComment(postId: string, authorId: string, dto: CreateCommentDto): Promise<FeedComment> {
    const post = await this.assertPostExists(postId, authorId);
    await this.assertMayComment(post, authorId);
    const now = this.clock.now();
    const contest = await loadContestEntryForPost(this.prisma, postId);
    assertFinalEntryUnlocked(contest, now);

    const created = await this.prisma.$transaction(async (tx) => {
      const comment = await tx.comment.create({
        data: { postId, authorId, contentText: dto.contentText },
        select: COMMENT_SELECT,
      });
      await tx.post.update({ where: { id: postId }, data: { commentCount: { increment: 1 } } });
      // The contest's record of this comment: ONE per account however many it writes, and only if it
      // passes the content screening (a seam, see contest-engagement.util).
      if (commentCountsForContest(dto.contentText)) {
        await recordEntryEngagement(tx, contest, { giverId: authorId, kind: 'comment', now });
        // The same screening decides the baseline points (spec 9b): ONE comment point per account per
        // post however many comments it writes (ten comments = 1); the creator earns 0.25 for it.
        await awardEngagementPoints(tx, {
          kind: 'comment',
          postId,
          postAuthorId: post.authorId,
          giverId: authorId,
          now,
          caps: this.pointsCaps,
        });
      }
      // B-062: the Block rule first (unchanged), then the recipient's notification preferences.
      if (
        post.authorId !== authorId &&
        !(await hasBlockBetween(tx, authorId, post.authorId)) &&
        (await shouldCreateNotification(tx, post.authorId, authorId, 'comment', now))
      ) {
        await tx.notification.create({
          data: { userId: post.authorId, type: 'comment', payloadRefId: postId, actorId: authorId },
        });
      }
      return toFeedComment(comment);
    });
    // The commenter's own approved picture, so the new comment looks like the same comment on a reload.
    return (await this.withCommentAuthorPictures(authorId, [created]))[0] as FeedComment;
  }

  // GET /posts/:id/comments. Same keyset-cursor pagination pattern as
  // getFeed() (Section 5.5), reusing cursor.util.ts's encode/decode
  // as-is — the envelope shape ({ createdAt, sequence }) is generic, so
  // no second cursor format is invented for comments. Ordering is
  // deliberately oldest-first (createdAt asc, sequence asc as the
  // tiebreaker — see the comment on Comment.sequence in schema.prisma
  // for why the tiebreaker is a monotonic counter rather than the row's
  // own (random-UUID) `id`), the opposite direction from the feed's
  // most-recent-first: Section 4.3 doesn't specify a comment-thread
  // order, and this is a documented judgment call (see feed/README.md),
  // not an oversight — a comment thread reads naturally top-to-bottom in
  // the order it was written, the same convention essentially every
  // comment UI (this codebase's own Figma-derived screens included)
  // follows.
  //
  // Hidden comments (Comment.hidden, set by the post's author): excluded
  // for every viewer EXCEPT (a) the post's author, who sees all of them
  // flagged `hidden: true` so they can unhide, and (b) the comment's own
  // author, who still sees their own hidden comment, also flagged, so it
  // doesn't vanish from their view without explanation.
  async getComments(postId: string, query: FeedQueryDto, viewerId?: string): Promise<CommentPage> {
    const post = await this.assertPostExists(postId, viewerId, !viewerId);

    const limit = Math.min(query.limit ?? FEED_DEFAULT_PAGE_SIZE, FEED_MAX_PAGE_SIZE);

    const visibility: Prisma.CommentWhereInput =
      viewerId && viewerId === post.authorId
        ? {}
        : viewerId
          ? { OR: [{ hidden: false }, { authorId: viewerId }] }
          : { hidden: false };

    // B-039: a comment by a user who is blocked in either direction with the
    // viewer is hidden from that viewer. commentCount is NOT adjusted (counts
    // are unchanged, #403 item 16). An anonymous viewer has no blocks.
    const notBlocked: Prisma.CommentWhereInput = viewerId ? { author: { is: notBlockedWith(viewerId) } } : {};
    const authorVisible: Prisma.CommentWhereInput = { author: { is: visibleAuthorWhere(VISIBLE_ACTIVE_OR_DELETED) } };

    const where: Prisma.CommentWhereInput = query.cursor
      ? { AND: [{ postId }, visibility, notBlocked, authorVisible, this.buildCommentsCursorFilter(query.cursor)] }
      : { AND: [{ postId }, visibility, notBlocked, authorVisible] };

    const rows = await this.prisma.comment.findMany({
      where,
      orderBy: [{ createdAt: 'asc' }, { sequence: 'asc' }],
      take: limit + 1,
      select: COMMENT_SELECT_WITH_SEQUENCE,
    });

    const hasMore = rows.length > limit;
    const rowsWithSequence = hasMore ? rows.slice(0, limit) : rows;
    const last = rowsWithSequence[rowsWithSequence.length - 1];
    const nextCursor =
      hasMore && last ? encodeFeedSequenceCursor({ createdAt: last.createdAt, sequence: last.sequence }) : null;

    // Strip `sequence` back off — see COMMENT_SELECT_WITH_SEQUENCE's own
    // comment; it was never part of the public FeedComment shape.
    const items = await this.withCommentAuthorPictures(
      viewerId,
      rowsWithSequence.map((row) => toCommentThreadItem(stripSequence(row))),
    );

    return { items, nextCursor };
  }

  private buildCommentsCursorFilter(rawCursor: string): Prisma.CommentWhereInput {
    const cursor = decodeFeedSequenceCursor(rawCursor);
    // Ascending-order counterpart of buildCursorFilter() above: "greater
    // than" instead of "less than," because comments page oldest-first
    // while the main feed pages newest-first.
    return {
      OR: [
        { createdAt: { gt: cursor.createdAt } },
        { createdAt: cursor.createdAt, sequence: { gt: cursor.sequence } },
      ],
    };
  }

  // DELETE /posts/:id/comments/:commentId. Deliberately NOT the
  // idempotent-200 pattern likePost/unlikePost/savePost/unsavePost use —
  // see feed/README.md's "Is comment deletion idempotent?" section. A
  // Comment has its own single-row primary-key identity (unlike a
  // Like/SavedPost's @@unique([userId, postId]) toggle relationship,
  // where "absent" is a normal, repeatedly-reachable resting state): once
  // a given commentId is deleted, a second DELETE on it is genuinely
  // indistinguishable from calling it on a commentId that never existed —
  // both are a real 404, not a synthesized 200.
  //
  // Existence-and-belongs-to-this-post is checked BEFORE authorization,
  // and both failure modes are 404, not 403 — a commentId that exists but
  // references a DIFFERENT postId than the URL's :id is a resource-
  // identity mismatch (the URL is simply wrong about where this comment
  // lives), not an authorization question, so it gets the same status as
  // "this commentId doesn't exist at all" rather than leaking that the id
  // is real via a 403.
  //
  // Authorization: the comment's own author, OR the post's author, may
  // delete it — there is no moderator/admin role anywhere in this
  // codebase yet, and this matches how comment moderation works on
  // comparable platforms (you can always delete your own comment; a post
  // author can remove comments left on their own post). Neither → 403
  // ForbiddenException, the same "authenticated but not authorized for
  // this resource" convention UsersController.assertSelf() /
  // SavedPostsController.assertSelf() already established (403, not 404,
  // once the resource's existence itself is settled).
  //
  // Atomic counter update: the Comment row's deletion and
  // Post.commentCount's decrement happen inside one interactive
  // $transaction, mirroring the create-side increment in addComment()
  // above and closing the decrement gap schema.prisma's own comment on
  // Post.commentCount has flagged since PR #54. The decrement itself
  // additionally uses updateMany with a commentCount: { gt: 0 }
  // where-clause floor guard — the same two-layer guard reasoning
  // leaveClub() uses for memberCount (a straightforward delete-then-
  // decrement shouldn't be able to double-fire here, since a Comment's
  // own primary key — not a toggle relationship — backs the existence
  // check above, but the floor guard is cheap, already-established
  // codebase precedent, and costs nothing to include as a second line of
  // defense).
  async deleteComment(postId: string, commentId: string, requestingUserId: string): Promise<void> {
    // The post must be visible to the caller first (the same 404 as every other post route), then the comment
    // must be one the caller can see (its author passes the visible-author rule and no block stands between).
    await this.assertPostExists(postId, requestingUserId);
    const comment = await this.prisma.comment.findUnique({
      where: {
        id: commentId,
        author: { is: { AND: [notBlockedWith(requestingUserId), visibleAuthorWhere(VISIBLE_ACTIVE_OR_DELETED)] } },
      },
      select: {
        id: true,
        postId: true,
        authorId: true,
        hidden: true,
        removedByModerationAt: true,
        post: { select: { authorId: true } },
      },
    });

    if (!comment || comment.postId !== postId) {
      throw new NotFoundException('Comment not found');
    }

    if (comment.authorId !== requestingUserId && comment.post.authorId !== requestingUserId) {
      throw new ForbiddenException('You may only delete your own comments, or comments on your own post');
    }

    const contest = await loadContestEntryForPost(this.prisma, postId);
    await this.prisma.$transaction(async (tx) => {
      await tx.comment.delete({ where: { id: commentId } });
      // A hidden comment was already subtracted from commentCount when it
      // was hidden, and a comment a moderator removed (B-289) when it was
      // removed, so deleting either must not subtract it a second time.
      if (!comment.hidden && !comment.removedByModerationAt) {
        await tx.post.updateMany({
          where: { id: postId, commentCount: { gt: 0 } },
          data: { commentCount: { decrement: 1 } },
        });
      }
      // The account's single contest comment point goes with its last visible comment.
      await syncCommentEngagement(tx, contest, { postId, commentAuthorId: comment.authorId });
      await this.syncCommentPoints(tx, {
        postId,
        postAuthorId: comment.post.authorId,
        commentAuthorId: comment.authorId,
      });
    });
  }

  // The baseline counterpart of syncCommentEngagement: the account's single comment point (and the
  // creator's 0.25 for it) stays while the account has ANY visible comment on the post, and is revoked
  // when its last one goes (deleted or hidden).
  private async syncCommentPoints(
    tx: Prisma.TransactionClient,
    input: { postId: string; postAuthorId: string; commentAuthorId: string },
  ): Promise<void> {
    // Same function as the contest side (CH-H51): a comment that failed the screen never earned the point.
    if (await hasCountingComment(tx, input)) return;
    await revokeEngagementPoints(tx, {
      kind: 'comment',
      postId: input.postId,
      postAuthorId: input.postAuthorId,
      giverId: input.commentAuthorId,
      now: this.clock.now(),
    });
  }

  // Enforces Post.commentPermission on NEW comments only (existing comments
  // are never touched by a settings change). The post's own author may
  // always comment. 'followers' = the commenter follows the post's author
  // (Follow.followerId = commenter, Follow.followeeId = author). A refusal
  // is a 403, the codebase's "authenticated but not allowed on this
  // resource" convention.
  private async assertMayComment(
    post: { id: string; authorId: string; commentPermission: string },
    commenterId: string,
  ): Promise<void> {
    if (post.authorId === commenterId) return;
    if (post.commentPermission === 'off') {
      throw new ForbiddenException('Comments are turned off for this post');
    }
    if (post.commentPermission !== 'followers') return; // 'everyone'
    const follow = await this.prisma.follow.findUnique({
      where: { followerId_followeeId: { followerId: commenterId, followeeId: post.authorId } },
      select: { id: true },
    });
    if (!follow) {
      throw new ForbiddenException('Follow this author to comment on this post');
    }
  }

  // PATCH /posts/:id/comment-settings. Author-only. 404 before 403.
  async updateCommentSettings(
    postId: string,
    callerId: string,
    dto: UpdateCommentSettingsDto,
  ): Promise<{ id: string; commentPermission: string }> {
    const post = await this.assertPostExists(postId, callerId);
    if (post.authorId !== callerId) {
      throw new ForbiddenException('You may only change comment settings on your own post');
    }
    return this.prisma.post.update({
      where: { id: postId },
      data: { commentPermission: dto.commentPermission },
      select: { id: true, commentPermission: true },
    });
  }

  // PATCH /posts/:id/comments/:commentId/hide and /unhide. Only the POST's
  // author may do either (not the comment's author). A hide is not a
  // delete: the row stays. Hidden comments do not count toward
  // Post.commentCount, so hide decrements and unhide increments, in the
  // same transaction as the flag flip. Both are idempotent: the flag flip
  // (updateMany guarded on the current value) is the guard, so only the
  // call that actually changes the row adjusts the counter.
  async setCommentHidden(
    postId: string,
    commentId: string,
    callerId: string,
    hidden: boolean,
  ): Promise<{ id: string; hidden: boolean }> {
    const post = await this.assertPostExists(postId, callerId);
    const comment = await this.prisma.comment.findUnique({
      where: {
        id: commentId,
        author: { is: { AND: [notBlockedWith(callerId), visibleAuthorWhere(VISIBLE_ACTIVE_OR_DELETED)] } },
      },
      select: { id: true, postId: true, authorId: true, contentText: true, removedByModerationAt: true },
    });
    if (!comment || comment.postId !== postId) {
      throw new NotFoundException('Comment not found');
    }
    if (post.authorId !== callerId) {
      throw new ForbiddenException('You may only hide or unhide comments on your own post');
    }
    const contest = await loadContestEntryForPost(this.prisma, postId);
    await this.prisma.$transaction(async (tx) => {
      const flipped = await tx.comment.updateMany({
        where: { id: commentId, hidden: !hidden },
        data: { hidden },
      });
      if (flipped.count === 0) return;
      // B-289: a comment a moderator removed is already out of commentCount (and shown only as a stub), so flipping
      // its hidden flag changes no counter and no points.
      if (comment.removedByModerationAt) return;
      if (hidden) {
        await tx.post.updateMany({
          where: { id: postId, commentCount: { gt: 0 } },
          data: { commentCount: { decrement: 1 } },
        });
      } else {
        await tx.post.update({ where: { id: postId }, data: { commentCount: { increment: 1 } } });
      }
      // A hidden comment does not count toward a contest: hiding the account's last visible comment
      // removes its point, and unhiding it records the point again (only inside the counting window,
      // and only once: the record is idempotent).
      if (hidden) {
        await syncCommentEngagement(tx, contest, { postId, commentAuthorId: comment.authorId });
        await this.syncCommentPoints(tx, {
          postId,
          postAuthorId: post.authorId,
          commentAuthorId: comment.authorId,
        });
      } else if (commentCountsForContest(comment.contentText)) {
        const now = this.clock.now();
        await recordEntryEngagement(tx, contest, { giverId: comment.authorId, kind: 'comment', now });
        // Unhiding restores the revoked comment point (earned once, never twice).
        await awardEngagementPoints(tx, {
          kind: 'comment',
          postId,
          postAuthorId: post.authorId,
          giverId: comment.authorId,
          now,
          caps: this.pointsCaps,
        });
      }
    });
    return { id: commentId, hidden };
  }

  // DELETE /posts/:id -- a real hard delete (founder decision, Decision Log
  // #361). Author-only; 404 before 403. Every FK pointing at Post.id is
  // onDelete: Cascade (Comment, SavedPost, Like, PostHashtag, PostView,
  // ContestEntry), so one Post delete also removes other users' comments,
  // likes and saves on it. The one denormalized counter on ANOTHER row that
  // depends on this post is Hashtag.postCount, decremented here (floor-
  // guarded) in the same transaction, before the cascade removes the
  // PostHashtag links it is read from. There is no per-user post-count
  // column anywhere. PointsLedgerEntry.refId and Notification.payloadRefId
  // are bare strings, deliberately left: the ledger is historical (Decision
  // Log #128) and notifications degrade to data: null once the post is gone.
  async deletePost(postId: string, callerId: string): Promise<void> {
    const post = await this.assertPostExists(postId, callerId, false, true);
    if (post.authorId !== callerId) {
      throw new ForbiddenException('You may only delete your own posts');
    }
    // The rows cascade with the post; the stored objects are removed by the application afterwards
    // (Decision Log #419 item 9), so read their keys first.
    let mediaKeys: string[] = [];
    await this.prisma.$transaction(async (tx) => {
      // B-283: a REJECTED file's private object is deleted too, unless the uploader is under an active hold or
      // this post has a report not yet closed; then a deferral record is written in this same transaction.
      mediaKeys = await collectPostMediaKeys(tx, postId, this.clock.now());
      const links = await tx.postHashtag.findMany({ where: { postId }, select: { hashtagId: true } });
      for (const { hashtagId } of links) {
        await tx.hashtag.updateMany({
          where: { id: hashtagId, postCount: { gt: 0 } },
          data: { postCount: { decrement: 1 } },
        });
      }
      // Spec 9b: a removed post revokes every baseline point anyone earned on it (the ledger rows stay,
      // marked, as the audit trail; PointsLedgerEntry has no foreign key to Post).
      await revokeEngagementPointsForPost(tx, postId, this.clock.now());
      await tx.post.delete({ where: { id: postId } });
    });
    await deleteStoredObjects(this.storage, this.mediaLogger, mediaKeys, `Delete of post ${postId}`);
  }

  // POST /posts/:id/save. SavedPost.@@unique([userId, postId]) backs the
  // same idempotency pattern as likePost(), but there is no denormalized
  // counter anywhere on SavedPost or Post for "save" — nothing to
  // increment. A duplicate save (P2002) is caught and treated as
  // success.
  async savePost(userId: string, postId: string): Promise<SaveState> {
    await this.assertPostExists(postId, userId);

    try {
      await this.prisma.savedPost.create({ data: { userId, postId } });
    } catch (err) {
      if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) {
        throw err;
      }
      // Already saved — idempotent success.
    }

    return { postId, saved: true };
  }

  // DELETE /posts/:id/save. Symmetric to unlikePost(), but simpler:
  // there's no counter to guard against going negative, so a plain
  // delete-and-catch-P2025 (unlike unlikePost's separate
  // findUnique-then-delete-then-updateMany dance, which exists only
  // because of likeCount) is sufficient here.
  async unsavePost(userId: string, postId: string): Promise<SaveState> {
    await this.assertPostExists(postId, userId);

    try {
      await this.prisma.savedPost.delete({ where: { userId_postId: { userId, postId } } });
    } catch (err) {
      if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025')) {
        throw err;
      }
      // Wasn't saved — idempotent success.
    }

    return { postId, saved: false };
  }

  // POST /posts/:id/view (sprint-4/post-view-tracking, Build Plan
  // Section 4.3) — allowed for both logged-in and anonymous callers, per
  // FeedController's OptionalJwtAuthGuard (not JwtAuthGuard). `userId` is
  // the caller's `sub` when a valid token was presented, `undefined`
  // otherwise — the controller passes it straight through as
  // PostView.viewerId (null for an anonymous call).
  //
  // Same interactive-transaction shape as likePost() (see that method's
  // own comment for why the callback form is required for the
  // create-then-increment pair to be conditional), and the identical
  // insert-then-catch-P2002 idempotency handling as likePost/savePost —
  // but see PostView's own schema.prisma comment for what that
  // idempotency actually buys here: it's real de-duplication for a
  // logged-in viewerId (PostView.@@unique([viewerId, postId])), but a
  // structural no-op for an anonymous one, since Postgres never treats
  // two NULLs as equal under a unique constraint. That's a deliberate,
  // disclosed v1 simplification, not a bug — building real
  // anonymous-session de-duplication (a cookie/fingerprint-keyed store)
  // is out of scope here. No notification, no points — a view is not a
  // safety-sensitive or content-generating action the way a like/comment
  // is, so neither of those two mechanisms applies.
  async recordView(userId: string | undefined, postId: string): Promise<ViewState> {
    await this.assertPostExists(postId, userId, !userId);

    // A signed-out view writes NO PostView row (there is no viewer to remember and, as above, nothing to de-duplicate
    // on), so signed-out traffic cannot grow the table without limit. The post's counter still counts the view.
    if (!userId) {
      await this.prisma.post.update({ where: { id: postId }, data: { viewCount: { increment: 1 } } });
      return { postId, viewCount: await this.currentViewCount(postId) };
    }

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.postView.create({ data: { viewerId: userId, postId } });
        await tx.post.update({ where: { id: postId }, data: { viewCount: { increment: 1 } } });
      });
    } catch (err) {
      if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) {
        throw err;
      }
      // Already viewed by this logged-in user — fall through and report
      // current state without having touched viewCount a second time.
      // (Never reached for an anonymous call — see the method comment.)
    }

    return { postId, viewCount: await this.currentViewCount(postId) };
  }

  private async currentViewCount(postId: string): Promise<number> {
    const post = await this.prisma.post.findUnique({ where: { id: postId }, select: { viewCount: true } });
    return post?.viewCount ?? 0;
  }

  // GET /users/:id/saved-posts. Scope (self-only, enforced by the
  // controller — see feed/README.md and users/README.md's precedent)
  // isn't this method's concern; by the time userId reaches here it's
  // already the caller's own id. Same keyset-cursor pattern again, most-
  // recently-saved-first (savedAt desc, sequence desc tiebreaker) — the
  // natural "what did I save recently" read, matching the feed's own
  // most-recent-first convention. The tiebreaker used to be `postId`
  // (SavedPost's own `id` wasn't selected here) — but postId is a
  // foreign key to Post.id, a random UUID with no relation to WHEN this
  // particular row was saved, so two posts saved in the same millisecond
  // tiebroke in an order unrelated to save order. SavedPost.sequence
  // (see its own comment in schema.prisma) is a genuinely monotonic
  // counter on THIS row, so ties now resolve in true
  // most-recently-saved-first order. Note the cursor envelope's
  // `createdAt` field is reused to carry SavedPost.savedAt here (see
  // cursor.util.ts — the envelope shape is a generic { timestamp,
  // sequence } pair despite its field being named for the feed's
  // original use; renaming it would touch every existing call site and
  // test for no behavioral gain, so this method instead documents the
  // reuse here).
  async getSavedPosts(userId: string, query: FeedQueryDto): Promise<SavedPostPage> {
    const limit = Math.min(query.limit ?? FEED_DEFAULT_PAGE_SIZE, FEED_MAX_PAGE_SIZE);

    // B-039: a saved post whose author is blocked (either direction) is hidden
    // from the saver's list; the SavedPost row itself is kept, so unblocking
    // brings it back.
    const notBlocked: Prisma.SavedPostWhereInput = {
      post: {
        is: {
          AND: [
            { author: { is: notBlockedWith(userId) } },
            VISIBLE_AUTHOR_POST_FILTER,
            visibleToViewer(userId, this.clock.now()),
          ],
        },
      },
    };
    const where: Prisma.SavedPostWhereInput = query.cursor
      ? { userId, ...notBlocked, ...this.buildSavedPostsCursorFilter(query.cursor) }
      : { userId, ...notBlocked };

    const rows = await this.prisma.savedPost.findMany({
      where,
      orderBy: [{ savedAt: 'desc' }, { sequence: 'desc' }],
      take: limit + 1,
      select: SAVED_POST_SELECT_WITH_SEQUENCE,
    });

    const hasMore = rows.length > limit;
    const rowsWithSequence = hasMore ? rows.slice(0, limit) : rows;
    const last = rowsWithSequence[rowsWithSequence.length - 1];
    const nextCursor =
      hasMore && last ? encodeFeedSequenceCursor({ createdAt: last.savedAt, sequence: last.sequence }) : null;

    // Strip `sequence` back off — see SAVED_POST_SELECT_WITH_SEQUENCE's
    // own comment; it was never part of the public SavedPostEntry shape.
    const now = this.clock.now();
    const entries = rowsWithSequence.map((row) => toSavedPostEntry(stripSequence(row), now));

    // Same enrichment as GET /posts/feed (Decision Log #153, one shared helper): three batched lookups for
    // the whole page, none per post, and none at all for an empty page. attachViewerState returns the posts
    // in the order it was given, so they are put back on their entries by position.
    const withState = await this.attachViewerState(
      userId,
      entries.map((e) => e.post),
    );
    const items: SavedPostEntry[] = entries.map((e, i) => ({ ...e, post: withState[i] }));

    return { items, nextCursor };
  }

  private buildSavedPostsCursorFilter(rawCursor: string): Prisma.SavedPostWhereInput {
    const cursor = decodeFeedSequenceCursor(rawCursor);
    return {
      OR: [
        { savedAt: { lt: cursor.createdAt } },
        { savedAt: cursor.createdAt, sequence: { lt: cursor.sequence } },
      ],
    };
  }
}
