// The News tab: published articles, newest first (GET /articles), narrowed by the search when there is one.
import { useCallback, useState } from "react";
import { Link } from "react-router";
import { listArticles, BlogApiError, type ArticleListPage } from "../../api/blog";
import LoadingState from "../../components/loading/LoadingState";
import TabError from "./TabError";
import { useTabData } from "./useTabData";

const DATE_FMT = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" });

function describeError(err: unknown): string {
  return err instanceof BlogApiError ? err.message : "Couldn't load news right now.";
}

function News({ query }: { query: string }) {
  const load = useCallback(() => listArticles(query ? { q: query } : undefined), [query]);
  const feed = useTabData<ArticleListPage>(load, describeError);
  // Pages after the first, added by "Load more".
  const [more, setMore] = useState<ArticleListPage | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  if (feed.status === "loading") {
    return <LoadingState variant="section" className="search-page__status" label="Loading news…" />;
  }
  if (feed.status === "error") {
    return <TabError message={feed.error ?? ""} retrying={feed.retrying} onRetry={feed.retry} />;
  }
  const items = [...(feed.data?.items ?? []), ...(more?.items ?? [])];
  const nextCursor = more ? more.nextCursor : (feed.data?.nextCursor ?? null);

  if (items.length === 0) {
    return (
      <p className="search-page__status" role="status">
        {query ? `No news for “${query}”.` : "No news yet."}
      </p>
    );
  }

  async function loadMore(cursor: string) {
    if (loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await listArticles(query ? { q: query, cursor } : { cursor });
      setMore((prev) => ({ items: [...(prev?.items ?? []), ...page.items], nextCursor: page.nextCursor }));
    } catch {
      /* keep what we have; the button stays and can be retried */
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <section className="search-page__group">
      <h2 className="search-page__group-title">News</h2>
      <ul className="search-page__news-list">
        {items.map((article) => (
          <li key={article.id} className="news-card__row">
            <Link to={`/blog/${article.id}`} className="news-card__link">
              <span className="news-card__thumb" aria-hidden="true">
                {article.category.name.trim()[0]?.toUpperCase() ?? "?"}
              </span>
              <span className="news-card__text">
                <span className="news-card__headline">{article.title}</span>
                <span className="news-card__blurb">{article.excerpt}</span>
                <span className="news-card__date">{DATE_FMT.format(new Date(article.publishedAt))}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {nextCursor && (
        <button type="button" className="search-page__load-more" onClick={() => void loadMore(nextCursor)} disabled={loadingMore}>
          {loadingMore ? "Loading…" : "Load more news"}
        </button>
      )}
    </section>
  );
}

export default function NewsTab({ query }: { query: string }) {
  return <News key={query} query={query} />;
}
