// A single feed post, with its real like / comment / save / follow
// actions wired to Build Plan Section 4.3 (Feed) and 4.2 (Follow).
//
// The like / save / follow controls initialise from the real per-caller
// viewer-state the API returns on every post -- post.isLiked,
// post.isSaved, post.author.isFollowing (Decision Log #153, services/api
// PR #136). After the user acts in-session, the toggle endpoint's
// response (or, for follow, the known resulting state) keeps local
// component state in sync. The like/save endpoints are idempotent
// (feed.service.ts), so a redundant "re-like" is harmless; likeCount is
// always taken fresh from the server response, never re-derived
// client-side.
//
// (Historical note: PR #135 shipped this component before #136 existed,
// with these three hardcoded to false on mount and a documented
// session-local workaround. This is the follow-up #153 called out as
// "the separate follow-up this unblocks".)
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Link } from "react-router";
import {
  addComment,
  FeedApiError,
  getComments,
  likePost,
  recordViewHeartbeat,
  savePost,
  setCommentHidden,
  unlikePost,
  unsavePost,
  type CommentPermission,
  type CommentThreadItem,
  type FeedComment,
  isRemovedComment,
  type FeedPost,
} from "../../api/feed";
import { followUser, unfollowUser, UsersApiError } from "../../api/users";
import PostMedia from "./PostMedia";
import { useViewHeartbeat } from "../../lib/useViewHeartbeat";
import OwnPostMenu from "./OwnPostMenu";
import ReportAction from "./ReportAction";
import { classifyWriteRefusal, WriteRefusalNotice, type WriteRefusal } from "./writeRefusal";
import RemovedPlaceholder from "../../components/removed/RemovedPlaceholder";
import { REMOVED_COMMENT_TEXT } from "../../components/removed/removedContent";
import LoadingState from "../../components/loading/LoadingState";
import { usePopoverFlip } from "./usePopoverFlip";
import "../../styles/socialControls.css";

// How long the comments section stays mounted after you close it so its exit (opacity to 0, a 4px drop) can play.
// Matches --social-fast (150ms) in styles/socialControls.css. With reduced motion it closes at once.
const COMMENTS_EXIT_MS = 150;

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0][0]?.toUpperCase() ?? "?";
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

function relativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const secs = Math.round((Date.now() - then) / 1000);
  if (secs < 60) return "just now";
  if (secs < 3600) return `${Math.floor(secs / 60)}m`;
  if (secs < 86400) return `${Math.floor(secs / 3600)}h`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

interface PostCardProps {
  post: FeedPost;
  accessToken: string;
  currentUserId: string;
  /** Called after the author hard-deletes the post. The card also removes itself. */
  onDeleted?: (postId: string) => void;
  /** Called with the resulting state after the Save / Saved button succeeds (the profile's Saved tab drops an unsaved card). */
  onSavedChange?: (postId: string, saved: boolean) => void;
  /**
   * A final contest entry before the reveal: all engagement is locked (the server refuses a like,
   * comment or save with `contest_final_locked`, even from the author), so the controls are drawn
   * disabled, the counts are hidden and a note says why (Decision Log #404 item 15; Figma 6707:26727
   * / 6709:26922). The server stays the source of truth; this only stops offering what it refuses.
   */
  engagementLocked?: boolean;
  /** The standalone entry page opens the comment thread straight away (Figma 6836:29397). */
  initialCommentsOpen?: boolean;
  /** Show video media as a player instead of a bare link (the standalone entry page). */
  playVideo?: boolean;
  /**
   * Entrance motion, set only by the Community feed (look and feel, no behaviour): "first" is one of the
   * first posts on the first load of the feed (fade and rise, staggered by `enterIndex`), "own" is a post
   * the viewer just published. Every other card, and every other page that shows a card, has none.
   */
  enter?: "first" | "own";
  enterIndex?: number;
}

export default function PostCard({
  post,
  accessToken,
  currentUserId,
  onDeleted,
  onSavedChange,
  engagementLocked = false,
  initialCommentsOpen = false,
  playVideo = false,
  enter,
  enterIndex = 0,
}: PostCardProps) {
  const [deleted, setDeleted] = useState(false);
  const [commentPermission, setCommentPermission] = useState<CommentPermission>(post.commentPermission ?? "everyone");
  const [liked, setLiked] = useState(post.isLiked);
  const [likeCount, setLikeCount] = useState(post.likeCount);
  const [saved, setSaved] = useState(post.isSaved);
  const [likePending, setLikePending] = useState(false);
  const [savePending, setSavePending] = useState(false);
  // Counts the viewer's own like and save taps that succeeded; the icon remounts on each one so its 150ms
  // scale pop replays. Zero on first render, so nothing pops on load.
  const [likePops, setLikePops] = useState(0);
  const [savePops, setSavePops] = useState(0);
  const [actionError, setActionError] = useState<string | null>(null);

  const isOwnPost = post.authorId === currentUserId;
  const [following, setFollowing] = useState(post.author.isFollowing);
  const [followPending, setFollowPending] = useState(false);

  const [commentsOpen, setCommentsOpen] = useState(false);
  // The section is closing: still mounted for COMMENTS_EXIT_MS so it can fade out, then it unmounts.
  const [commentsExiting, setCommentsExiting] = useState(false);
  const exitTimer = useRef<number | null>(null);
  const commentsButtonRef = useRef<HTMLButtonElement | null>(null);
  const reportWrapRef = useRef<HTMLDivElement | null>(null);
  const flipPopover = usePopoverFlip(reportWrapRef);
  const autoOpened = useRef(false);
  const articleRef = useRef<HTMLElement | null>(null);
  const [comments, setComments] = useState<CommentThreadItem[]>([]);
  const [commentCursor, setCommentCursor] = useState<string | null>(null);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentCount, setCommentCount] = useState(post.commentCount);
  const [commentText, setCommentText] = useState("");
  const [commentSubmitting, setCommentSubmitting] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);
  // The first page of comments failed to load (so "Try again" is offered under the error), and a retry is running.
  const [commentsLoadFailed, setCommentsLoadFailed] = useState(false);
  const [commentsRetrying, setCommentsRetrying] = useState(false);
  const [commentRefusal, setCommentRefusal] = useState<WriteRefusal | null>(null);
  // Comments the viewer added in this session: they enter with the fade and rise; the ones that were
  // already there do not.
  const [ownCommentIds, setOwnCommentIds] = useState<string[]>([]);

  // The post author hides/unhides individual comments. A hidden comment
  // stays in their list (dimmed) and stops counting toward the total.
  async function toggleHidden(c: FeedComment) {
    setCommentError(null);
    try {
      const next = !c.hidden;
      await setCommentHidden(accessToken, post.id, c.id, next);
      setComments((prev) => prev.map((x) => (x.id === c.id && !isRemovedComment(x) ? { ...x, hidden: next } : x)));
      setCommentCount((n) => Math.max(0, n + (next ? -1 : 1)));
    } catch (err) {
      setCommentError(err instanceof FeedApiError ? err.message : "Couldn't update that comment.");
    }
  }

  async function toggleLike() {
    if (likePending) return;
    setLikePending(true);
    setActionError(null);
    try {
      const result = liked ? await unlikePost(accessToken, post.id) : await likePost(accessToken, post.id);
      setLiked(result.liked);
      setLikeCount(result.likeCount);
      setLikePops((n) => n + 1);
    } catch (err) {
      setActionError(err instanceof FeedApiError ? err.message : "Something went wrong.");
    } finally {
      setLikePending(false);
    }
  }

  async function toggleSave() {
    if (savePending) return;
    setSavePending(true);
    setActionError(null);
    try {
      const result = saved ? await unsavePost(accessToken, post.id) : await savePost(accessToken, post.id);
      setSaved(result.saved);
      setSavePops((n) => n + 1);
      onSavedChange?.(post.id, result.saved);
    } catch (err) {
      setActionError(err instanceof FeedApiError ? err.message : "Something went wrong.");
    } finally {
      setSavePending(false);
    }
  }

  async function toggleFollow() {
    if (followPending) return;
    setFollowPending(true);
    setActionError(null);
    try {
      const result = following
        ? await unfollowUser(accessToken, post.authorId)
        : await followUser(accessToken, post.authorId);
      setFollowing(result.following);
    } catch (err) {
      setActionError(err instanceof UsersApiError ? err.message : "Something went wrong.");
    } finally {
      setFollowPending(false);
    }
  }

  function clearExitTimer() {
    if (exitTimer.current !== null) {
      window.clearTimeout(exitTimer.current);
      exitTimer.current = null;
    }
  }

  // Closing keeps the section mounted for COMMENTS_EXIT_MS with the exit state, then unmounts it. Closing and
  // opening again quickly never stacks timers: every change clears the pending one first. Reduced motion closes
  // at once. Focus goes back to the comments button.
  function closeComments() {
    clearExitTimer();
    setCommentsOpen(false);
    if (!prefersReducedMotion()) {
      setCommentsExiting(true);
      exitTimer.current = window.setTimeout(() => {
        exitTimer.current = null;
        setCommentsExiting(false);
      }, COMMENTS_EXIT_MS);
    }
    commentsButtonRef.current?.focus();
  }

  useEffect(() => clearExitTimer, []);

  async function openComments() {
    clearExitTimer();
    setCommentsExiting(false);
    setCommentsOpen(true);
    if (comments.length > 0 || commentsLoading) return;
    setCommentsLoading(true);
    try {
      const page = await getComments(accessToken, post.id);
      setComments(page.items);
      setCommentCursor(page.nextCursor);
    } catch (err) {
      setCommentError(err instanceof FeedApiError ? err.message : "Couldn't load comments.");
      setCommentsLoadFailed(true);
    } finally {
      setCommentsLoading(false);
    }
  }

  // "Try again" under the comments load error: the same request. The error text stays (no loading state is shown)
  // until it succeeds; a second failure leaves it as it was.
  async function retryComments() {
    if (commentsRetrying) return;
    setCommentsRetrying(true);
    try {
      const page = await getComments(accessToken, post.id);
      setComments(page.items);
      setCommentCursor(page.nextCursor);
      setCommentError(null);
      setCommentsLoadFailed(false);
    } catch {
      /* the error text stays and the button can be pressed again */
    } finally {
      setCommentsRetrying(false);
    }
  }

  async function loadMoreComments() {
    if (!commentCursor || commentsLoading) return;
    setCommentsLoading(true);
    try {
      const page = await getComments(accessToken, post.id, commentCursor);
      setComments((prev) => [...prev, ...page.items]);
      setCommentCursor(page.nextCursor);
    } catch (err) {
      setCommentError(err instanceof FeedApiError ? err.message : "Couldn't load more comments.");
    } finally {
      setCommentsLoading(false);
    }
  }

  async function submitComment(e: FormEvent) {
    e.preventDefault();
    const body = commentText.trim();
    if (!body || commentSubmitting) return;
    setCommentSubmitting(true);
    setCommentError(null);
    setCommentsLoadFailed(false);
    setCommentRefusal(null);
    try {
      const created = await addComment(accessToken, post.id, body);
      // GET /posts/:id/comments is oldest-first, so a new comment appends.
      setComments((prev) => [...prev, created]);
      setOwnCommentIds((prev) => [...prev, created.id]);
      setCommentCount((n) => n + 1);
      setCommentText("");
    } catch (err) {
      const refused = classifyWriteRefusal(err);
      if (refused) {
        setCommentRefusal(refused);
      } else {
        setCommentError(err instanceof FeedApiError ? err.message : "Couldn't add that comment.");
      }
    } finally {
      setCommentSubmitting(false);
    }
  }

  useEffect(() => {
    if (initialCommentsOpen && !engagementLocked && !autoOpened.current) {
      autoOpened.current = true;
      void openComments();
    }
    // openComments is stable enough for a one-shot open on mount.
  }, [initialCommentsOpen, engagementLocked]);

  // View qualification (B-093): while this post is on screen the client reports that it is active, and
  // the server decides what counts. Not for a locked final entry (nothing is recorded before the reveal);
  // and only a real player counts for a video (see lib/useViewHeartbeat).
  // CH-H51 (docs/contest-spec.md 9a): the viewer's OWN post is reported ONLY when it is a contest entry (a
  // weekly entry, or a final entry once revealed), because the author's own engagement counts in the contest
  // tally. The server alone decides what that earns: a self-view never earns baseline points (it is excluded
  // there, view-qualification.service.ts `baselineApplies`), and a final entry records no view at all. Any
  // other post of the viewer's own is not reported.
  const countsAsOwnContestView = isOwnPost && post.contest != null;
  useViewHeartbeat(articleRef, {
    enabled: !deleted && !engagementLocked && (!isOwnPost || countsAsOwnContestView),
    hasVideo: post.media.some((m) => m.kind === "video"),
    send: (beat) => recordViewHeartbeat(accessToken, post.id, beat),
  });

  if (deleted) return null;

  return (
    <article
      className={enter ? `post post--enter-${enter}` : "post"}
      style={enter === "first" ? ({ "--enter-index": enterIndex } as CSSProperties) : undefined}
      ref={articleRef}
    >
      <div className="post__head">
        <div className="post__avatar" aria-hidden="true">
          {initialsFor(post.author.publicName)}
        </div>
        <div className="post__identity">
          {isOwnPost ? (
            <span className="post__author">{post.author.publicName}</span>
          ) : (
            // Opens their profile (B-082). A viewer a Block hides this author from
            // never sees the post at all, so the link never leads to a surprise.
            <Link to={`/users/${post.authorId}`} className="post__author post__author--link">
              {post.author.publicName}
            </Link>
          )}
          <span className="post__time">{relativeTime(post.createdAt)}</span>
          {post.contest && (
            <span className="post__contest-label" title="This post is a Contest entry">
              {post.contest.label}
            </span>
          )}
        </div>
        {!isOwnPost && (
          <button
            type="button"
            className={following ? "post__follow post__follow--following" : "post__follow"}
            onClick={toggleFollow}
            disabled={followPending}
          >
            {following ? "Following" : "Follow"}
          </button>
        )}
        {isOwnPost && (
          <div className={flipPopover ? "post__report post__report--flip" : "post__report"} ref={reportWrapRef}>
            <OwnPostMenu
              accessToken={accessToken}
              postId={post.id}
              hasVideo={post.media?.some((m) => m.kind === "video")}
              commentPermission={commentPermission}
              onCommentPermissionChange={setCommentPermission}
              onDeleted={() => {
                setDeleted(true);
                onDeleted?.(post.id);
              }}
            />
          </div>
        )}
        {!isOwnPost && (
          <div className={flipPopover ? "post__report post__report--flip" : "post__report"} ref={reportWrapRef}>
            <ReportAction
              accessToken={accessToken}
              triggerLabel="Report"
              targets={[
                { label: "Report post", targetType: "post", targetId: post.id },
                { label: "Report user", targetType: "user", targetId: post.authorId },
              ]}
            />
          </div>
        )}
      </div>

      <p className="post__body">{post.contentText}</p>

      <PostMedia
        media={post.media}
        urls={post.mediaUrls}
        accessToken={accessToken}
        postId={post.id}
        authorId={post.authorId}
        isOwn={isOwnPost}
        sensitive={post.mediaSensitive === true}
        playVideo={playVideo}
      />

      {post.clubPageId && <p className="post__context">Posted to a club page</p>}
      {post.banterRoomId && <p className="post__context">Posted in a Banter Room</p>}

      {engagementLocked ? (
        <>
          <p className="post__locked" role="status" data-testid="engagement-locked">
            Engagement is locked until the reveal. Only you can see this entry until then.
          </p>
          <div className="post__actions post__actions--locked">
            <button type="button" className="post__action" disabled aria-label="Comments (locked until the reveal)">
              &#128172;
            </button>
            <button type="button" className="post__action" disabled aria-label="Like (locked until the reveal)">
              &#9829;
            </button>
            <button type="button" className="post__action" disabled aria-label="Save (locked until the reveal)">
              &#128278;
            </button>
          </div>
        </>
      ) : (
        <div className="post__actions">
          <button
            type="button"
            className={liked ? "post__action post__action--active" : "post__action"}
            onClick={toggleLike}
            disabled={likePending}
            aria-pressed={liked}
          >
            <span
              key={likePops}
              className={likePops > 0 ? "post__action-icon post__action-icon--like post__action-icon--pop" : "post__action-icon post__action-icon--like"}
            >
              &#9829;
            </span>{" "}
            {likeCount} {likeCount === 1 ? "like" : "likes"}
          </button>
          <button
            type="button"
            className="post__action"
            onClick={() => (commentsOpen ? closeComments() : openComments())}
            aria-expanded={commentsOpen}
            ref={commentsButtonRef}
          >
            &#128172; {commentCount} {commentCount === 1 ? "comment" : "comments"}
          </button>
          <button
            type="button"
            className={saved ? "post__action post__action--active" : "post__action"}
            onClick={toggleSave}
            disabled={savePending}
            aria-pressed={saved}
          >
            <span key={savePops} className={savePops > 0 ? "post__action-icon post__action-icon--pop" : "post__action-icon"}>
              &#128278;
            </span>{" "}
            {saved ? "Saved" : "Save"}
          </button>
        </div>
      )}

      {actionError && (
        <p className="post__error" role="alert">
          {actionError}
        </p>
      )}

      {(commentsOpen || commentsExiting) && (
        <div className={commentsOpen ? "comments" : "comments comments--exit"}>
          {comments.map((c) =>
            isRemovedComment(c) ? (
              // B-289: a comment a moderator removed. No author, no text, nothing to hide or report.
              <RemovedPlaceholder key={c.id} text={REMOVED_COMMENT_TEXT} variant="row" className="comment--removed" />
            ) : (
            <div
              key={c.id}
              className={`${c.hidden ? "comment comment--hidden" : "comment"}${ownCommentIds.includes(c.id) ? " comment--enter-own" : ""}`}
              style={c.hidden ? { opacity: 0.6 } : undefined}
            >
              <div className="comment__avatar" aria-hidden="true">
                {initialsFor(c.author.publicName)}
              </div>
              <div className="comment__main">
                <span className="comment__author">
                  {c.author.publicName}
                  <span className="comment__time">{relativeTime(c.createdAt)}</span>
                </span>
                <p className="comment__body">{c.contentText}</p>
                {c.hidden && (
                  <p className="composer__note">
                    {isOwnPost ? "Hidden. Only you and the commenter can see this." : "Hidden by the post author. Only you can see this."}
                  </p>
                )}
                {(isOwnPost || c.authorId !== currentUserId) && (
                  <div className="comment__actions">
                    {isOwnPost && (
                      <button type="button" className="report-action__trigger" onClick={() => toggleHidden(c)}>
                        {c.hidden ? "Unhide" : "Hide"}
                      </button>
                    )}
                    {c.authorId !== currentUserId && (
                      <ReportAction
                        accessToken={accessToken}
                        targets={[{ label: "Report comment", targetType: "comment", targetId: c.id }]}
                        triggerLabel="Report"
                      />
                    )}
                  </div>
                )}
              </div>
            </div>
            ),
          )}
          {commentsLoading && <LoadingState variant="section" className="community-status" label="Loading comments…" />}
          {!commentsLoading && comments.length === 0 && !commentError && (
            <p className="composer__note">No comments yet. Be the first.</p>
          )}
          {commentCursor && !commentsLoading && (
            <button type="button" className="comments__more" onClick={loadMoreComments}>
              Load more comments
            </button>
          )}
          {commentError && (
            <p className="post__error" role="alert">
              {commentError}
            </p>
          )}
          {commentError && commentsLoadFailed && (
            <button
              type="button"
              className="community-retry community-retry--card"
              onClick={retryComments}
              disabled={commentsRetrying}
            >
              Try again
            </button>
          )}

          <form className="comment-form" onSubmit={submitComment}>
            <input
              className="comment-form__input"
              placeholder="Write a comment…"
              aria-label="Write a comment"
              value={commentText}
              maxLength={3000}
              onChange={(e) => setCommentText(e.target.value)}
            />
            <button type="submit" className="comment-form__submit" disabled={!commentText.trim() || commentSubmitting}>
              {commentSubmitting ? "…" : "Reply"}
            </button>
          </form>
          {commentPermission === "off" && (
            <p className="composer__note">Comments are turned off for this post.</p>
          )}
          {commentRefusal && <WriteRefusalNotice refusal={commentRefusal} verb="comment" className="post__error" />}
        </div>
      )}
    </article>
  );
}
