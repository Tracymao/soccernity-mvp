// The Trending tab. With nothing searched: the trending topics (GET /trending), each of which searches for
// itself. With a search: recent posts that match it, most likes and comments first
// (GET /search?scope=posts&sort=trending).
import { useCallback } from "react";
import { searchTrendingPosts, SearchApiError, type SearchPostResult, type SearchResultPage } from "../../api/search";
import { getTrending, TrendingApiError, type TrendingHashtag } from "../../api/trending";
import LoadingState from "../../components/loading/LoadingState";
import PostRow from "./PostRow";
import TabError from "./TabError";
import { useTabData } from "./useTabData";

const TOPIC_LIMIT = 20;

function describeTopicsError(err: unknown): string {
  return err instanceof TrendingApiError ? err.message : "Couldn't load trends right now.";
}

function describePostsError(err: unknown): string {
  return err instanceof SearchApiError ? err.message : "Couldn't search right now.";
}

function Topics({ onPickTopic }: { onPickTopic: (query: string) => void }) {
  const load = useCallback(() => getTrending(TOPIC_LIMIT), []);
  const feed = useTabData<{ items: TrendingHashtag[] }>(load, describeTopicsError);

  if (feed.status === "loading") {
    return <LoadingState variant="section" className="search-page__status" label="Loading trends…" />;
  }
  if (feed.status === "error") {
    return <TabError message={feed.error ?? ""} retrying={feed.retrying} onRetry={feed.retry} />;
  }
  const items = feed.data?.items ?? [];
  if (items.length === 0) {
    return (
      <p className="search-page__status" role="status">
        No trends yet.
      </p>
    );
  }
  return (
    <section className="search-page__group">
      <h2 className="search-page__group-title">Trending topics</h2>
      <ul className="search-page__topic-list">
        {items.map((item) => (
          <li key={item.tag}>
            <button type="button" className="search-page__topic" onClick={() => onPickTopic(`#${item.tag}`)}>
              <span className="search-page__topic-name">#{item.tag}</span>
              <span className="search-page__topic-count">
                {item.postCount} {item.postCount === 1 ? "Post" : "Posts"}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Posts({ query }: { query: string }) {
  const load = useCallback(() => searchTrendingPosts(query), [query]);
  const feed = useTabData<SearchResultPage<SearchPostResult>>(load, describePostsError);

  if (feed.status === "loading") {
    return <LoadingState variant="section" className="search-page__status" label="Searching…" />;
  }
  if (feed.status === "error") {
    return <TabError message={feed.error ?? ""} retrying={feed.retrying} onRetry={feed.retry} />;
  }
  const items = feed.data?.items ?? [];
  if (items.length === 0) {
    return (
      <p className="search-page__status" role="status">
        No trending posts for &ldquo;{query}&rdquo; right now.
      </p>
    );
  }
  return (
    <section className="search-page__group">
      <h2 className="search-page__group-title">Trending posts</h2>
      <ul className="search-page__post-list">
        {items.map((post) => (
          <PostRow key={post.id} post={post} />
        ))}
      </ul>
    </section>
  );
}

export default function TrendingTab({ query, onPickTopic }: { query: string; onPickTopic: (query: string) => void }) {
  return query ? <Posts key={query} query={query} /> : <Topics onPickTopic={onPickTopic} />;
}
