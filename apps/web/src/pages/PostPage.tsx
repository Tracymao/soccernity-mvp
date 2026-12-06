// One post on its own page. Route: /posts/:postId. Figma: "Community - Final Entry - Opened from the
// Final week carousel", desktop 6836:29397 / mobile 6836:29312 (pass O), built from the pinned-entry
// card and the Post View frame 5779:8490 (back bar, post, comments, composer).
//
// Why it exists: a Final week carousel tile "opens the entry itself" (Decision Log #403 item 11,
// build register B-092). There was no single-post page; this is the destination, and it works for
// any post the caller may see (`GET /posts/:id`).
//
// What it shows: the post in the ordinary PostCard (real like / comment / save / follow / report,
// the "Contest post" label for an entry), with the comment thread open straight away and a video
// played inline. A final entry is a 404 for everyone but its author until the reveal, and a Block
// hides an author in both directions; both are the same generic 404 page (NotFoundPage), so nothing here
// distinguishes a hidden post from a missing one.
//
// Not here: any engagement count of a finalist video is a normal PostCard count (likes and comments
// are public once the entry is revealed; only IMPRESSIONS are never shown). The page itself never
// records an impression: only a carousel tile does (docs/contest-spec.md section 10b).
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { FeedApiError, getPostById, isRemovedPost, type FeedPost } from "../api/feed";
import RemovedPlaceholder from "../components/removed/RemovedPlaceholder";
import { REMOVED_POST_TEXT } from "../components/removed/removedContent";
import { decodeAccessToken, getStoredAccessToken } from "../lib/session";
import NotFoundPage from "./NotFoundPage";
import PostCard from "./community/PostCard";
import "../styles/socialControls.css";
import "./community/CommunityPage.css";
import "./PostPage.css";
import LoadingState from "../components/loading/LoadingState";

type LoadState = "loading" | "loaded" | "removed" | "not-found" | "error";

export default function PostPage() {
  const { postId } = useParams<{ postId: string }>();
  const navigate = useNavigate();
  const token = getStoredAccessToken();
  const myId = token ? decodeAccessToken(token)?.sub : undefined;

  const [state, setState] = useState<LoadState>("loading");
  const [post, setPost] = useState<FeedPost | null>(null);
  // A "Try again" press on the load error is running (the error text stays until it succeeds or fails again).
  const [retrying, setRetrying] = useState(false);

  // B-289: a post a moderator removed. Only its AUTHOR gets this stub (everyone else is the 404 below).
  function show(result: Awaited<ReturnType<typeof getPostById>>) {
    if (isRemovedPost(result)) {
      setPost(null);
      setState("removed");
      return;
    }
    setPost(result);
    setState("loaded");
  }

  // "Try again" under the load error: the same request (GET /posts/:id) with no loading state, so the error text
  // stays until it succeeds. A 404 on the second try is the same not-found page as on the first.
  async function retry() {
    if (!token || !postId || retrying) return;
    setRetrying(true);
    try {
      show(await getPostById(token, postId));
    } catch (err) {
      if (err instanceof FeedApiError && err.status === 404) setState("not-found");
    } finally {
      setRetrying(false);
    }
  }

  useEffect(() => {
    if (!token || !postId) return;
    let cancelled = false;
    setState("loading");
    getPostById(token, postId)
      .then((result) => {
        if (cancelled) return;
        show(result);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setState(err instanceof FeedApiError && err.status === 404 ? "not-found" : "error");
      });
    return () => {
      cancelled = true;
    };
  }, [token, postId]);

  if (!token || !myId) {
    return (
      <div className="community-status" role="status">
        Log in to see this post. <Link to="/login">Log in</Link>
      </div>
    );
  }

  return (
    <div className="post-page">
      <div className="post-page__bar">
        <button type="button" className="post-page__back" onClick={() => navigate(-1)} aria-label="Back">
          &larr;
        </button>
        <h1 className="post-page__title">Post</h1>
      </div>

      {state === "loading" && (
        <LoadingState variant="page" className="community-status" label="Loading…" />
      )}
      {state === "removed" && (
        <div className="post-page__removed" role="status">
          <RemovedPlaceholder text={REMOVED_POST_TEXT} variant="heading" />
          <Link to="/" className="post-page__removed-link">
            Back to home
          </Link>
        </div>
      )}
      {state === "not-found" && <NotFoundPage />}
      {state === "error" && (
        <div className="community-status community-status--error" role="alert">
          Couldn&rsquo;t load this post. Please try again shortly.
          <button type="button" className="community-retry" onClick={retry} disabled={retrying}>
            Try again
          </button>
        </div>
      )}
      {state === "loaded" && post && (
        <PostCard post={post} accessToken={token} currentUserId={myId} initialCommentsOpen playVideo />
      )}
    </div>
  );
}
