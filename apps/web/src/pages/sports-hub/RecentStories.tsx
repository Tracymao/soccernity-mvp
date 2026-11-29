// "Most Recent Stories": the latest three Blog articles (GET /articles), the same read
// the homepage's "Latest" block uses. Nothing shown is invented.
import { Link } from "react-router";
import type { ArticleSummary } from "../../api/blog";
import { formatDate } from "../../lib/formatDate";
import CoverMedia from "../blog/CoverMedia";
import Skeleton from "../../components/loading/Skeleton";

export const STORY_COUNT = 3;

export type StoriesState = { status: "loading" } | { status: "ready"; items: ArticleSummary[] } | { status: "error" };

export default function RecentStories({ state }: { state: StoriesState }) {
  return (
    <aside className="sh-stories" aria-labelledby="sh-stories-title">
      <h2 id="sh-stories-title" className="sh-sidebar__title">
        Most Recent Stories
      </h2>
      {state.status === "ready" ? (
        state.items.map((article) => (
          <Link key={article.id} to={`/blog/${article.id}`} className="sh-story">
            <CoverMedia coverImage={article.coverImage} className="sh-story__thumb" />
            <span className="sh-story__text">
              <span className="sh-story__title">{article.title}</span>
              <span className="sh-story__meta">{formatDate(article.publishedAt)}</span>
            </span>
          </Link>
        ))
      ) : (
        <div role="status" className="sh-stories__loading">
          <span className="sn-visually-hidden">Loading stories…</span>
          {Array.from({ length: STORY_COUNT }, (_, i) => (
            <div key={i} className="sh-story" aria-hidden="true">
              <Skeleton variant="block" className="sh-story__thumb" />
              <Skeleton width="60%" />
            </div>
          ))}
        </div>
      )}
    </aside>
  );
}
