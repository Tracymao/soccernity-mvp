// The "Posts" and "Media" tabs of a profile, own and other people's (CH-H33). Modelled on
// SavedPostsTab: same post cards as the feed, same states (loading, empty, load error with a retry,
// load more with its own error that keeps the list).
//
// Data: GET /users/:id/posts or /media. The server decides what this viewer may see (removed, blocked,
// unapproved media, private profile). A private profile's page never mounts this component.
//
// Media shows the same cards, filtered to posts with an approved photo or video. A grid layout is a
// Figma decision and is not drawn here.
//
// A 404 reads as "nothing to list": the page around this tab already settled that the profile exists,
// and the server also answers 404 for a restricted-pending minor's own list (they cannot post).
import { useCallback, useEffect, useRef, useState } from "react";
import { FeedApiError, getUserMedia, getUserPosts, type FeedPage, type FeedPost } from "../../api/feed";
import PostCard from "../community/PostCard";
import "../community/CommunityPage.css";
import LoadingState from "../../components/loading/LoadingState";

type LoadState = "loading" | "loaded" | "error";

const KINDS = {
  posts: { fetch: getUserPosts, noun: "posts", empty: "No posts yet." },
  media: { fetch: getUserMedia, noun: "photos and videos", empty: "No photos or videos yet." },
} as const;

interface Props {
  kind: keyof typeof KINDS;
  accessToken: string;
  // Whose profile is shown, and who is looking at it.
  userId: string;
  currentUserId: string;
}

export default function ProfilePostsTab({ kind, accessToken, userId, currentUserId }: Props) {
  const { fetch, noun, empty } = KINDS[kind];
  const [state, setState] = useState<LoadState>("loading");
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  // Ignores an answer that arrives after the tab was left or a newer request started.
  const requestId = useRef(0);

  const loadFirstPage = useCallback(async () => {
    const id = ++requestId.current;
    setState("loading");
    setPosts([]);
    setCursor(null);
    setLoadingMore(false);
    setMoreError(null);
    let page: FeedPage;
    try {
      page = await fetch(accessToken, userId);
    } catch (err) {
      if (id !== requestId.current) return;
      setState(err instanceof FeedApiError && err.status === 404 ? "loaded" : "error");
      return;
    }
    if (id !== requestId.current) return;
    setPosts(page.items);
    setCursor(page.nextCursor);
    setState("loaded");
  }, [fetch, accessToken, userId]);

  useEffect(() => {
    void loadFirstPage();
    return () => {
      requestId.current++;
    };
  }, [loadFirstPage]);

  async function loadMore() {
    if (!cursor || loadingMore) return;
    const id = requestId.current;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const page = await fetch(accessToken, userId, cursor);
      if (id !== requestId.current) return;
      setPosts((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...page.items.filter((p) => !seen.has(p.id))];
      });
      setCursor(page.nextCursor);
    } catch {
      if (id !== requestId.current) return;
      setMoreError(`Couldn’t load more ${noun}.`);
    } finally {
      if (id === requestId.current) setLoadingMore(false);
    }
  }

  if (state === "loading") {
    return <LoadingState variant="section" className="profile-empty-state" label={`Loading ${noun}…`} />;
  }

  if (state === "error") {
    return (
      <div className="profile-empty-state profile-post-tab__error" role="alert">
        <p>Couldn&rsquo;t load {noun}.</p>
        <button type="button" className="profile-load-more" onClick={() => void loadFirstPage()}>
          Try again
        </button>
      </div>
    );
  }

  if (posts.length === 0 && !cursor) {
    return (
      <p className="profile-empty-state" role="status">
        {empty}
      </p>
    );
  }

  return (
    <div className="profile-saved profile-post-tab">
      <div className="profile-saved__list">
        {posts.map((post) => (
          <PostCard
            key={post.id}
            post={post}
            accessToken={accessToken}
            currentUserId={currentUserId}
            onDeleted={(postId) => setPosts((prev) => prev.filter((p) => p.id !== postId))}
          />
        ))}
      </div>
      {moreError && (
        <p className="profile-status-message profile-status-message--error" role="alert">
          {moreError}
        </p>
      )}
      {cursor && (
        <button type="button" className="profile-load-more" onClick={() => void loadMore()} disabled={loadingMore}>
          {loadingMore ? "Loading…" : "Load more"}
        </button>
      )}
    </div>
  );
}
