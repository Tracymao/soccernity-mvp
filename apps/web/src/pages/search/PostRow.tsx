// One post in the search results (For you and Trending use the same row).
import type { SearchPostResult } from "../../api/search";
import DefaultAvatar from "../../components/DefaultAvatar/DefaultAvatar";

function relativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const secs = Math.round((Date.now() - then) / 1000);
  if (secs < 60) return "just now";
  if (secs < 3600) return `${Math.floor(secs / 60)}m`;
  if (secs < 86400) return `${Math.floor(secs / 3600)}h`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export default function PostRow({ post }: { post: SearchPostResult }) {
  return (
    <li className="search-page__post-row">
      <div className="search-page__post-header">
        <span className="search-page__avatar" aria-hidden="true">
          <DefaultAvatar />
        </span>
        <span className="search-page__post-author">{post.author.publicName}</span>
        <span className="search-page__post-time">{relativeTime(post.createdAt)}</span>
      </div>
      <p className="search-page__post-text">{post.contentText}</p>
      <div className="search-page__post-stats">
        <span>{post.commentCount} comments</span>
        <span>{post.likeCount} likes</span>
      </div>
    </li>
  );
}
