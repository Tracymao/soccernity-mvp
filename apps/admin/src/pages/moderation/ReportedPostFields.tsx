// The reported post or comment on Report Detail (Decision Log #1063): what was written, by whom, when, and the post's
// pictures or video. Read-only; removing it is the Remove Content action on the report. No Figma frame yet; it uses
// the field and text styles of ReportedMessageFields.
import type { ReactNode } from "react";
import { Link } from "react-router";
import type { ReportedComment, ReportedPost } from "../../api/moderation";
import { formatDateTime } from "./moderationShared";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="mod-field">
      <span className="mod-field__label">{label}</span>
      <span className="mod-field__value">{children}</span>
    </div>
  );
}

function TextBlock({ label, text }: { label: string; text: string }) {
  return (
    <div className="mod-field">
      <span className="mod-field__label">{label}</span>
      {text.trim() === "" ? <span className="mod-field__value">No text</span> : <p className="mod-message-text">{text}</p>}
    </div>
  );
}

const MEDIA_STATUS: Record<string, string> = {
  pending: "waiting for a check",
  approved: "approved",
  rejected: "rejected",
};

function PostMedia({ post }: { post: ReportedPost }) {
  if (post.mediaHidden) {
    return (
      <p className="mod-note">
        The author is under 18. Any pictures or video on this post are shown only to a child-safety-vetted admin.
      </p>
    );
  }
  if (post.media.length === 0) return null;
  return (
    <div className="mod-field">
      <span className="mod-field__label">Pictures and video</span>
      <ul className="mod-post-media">
        {post.media.map((file, index) => {
          const name = `${file.kind === "video" ? "Video" : "Picture"} ${index + 1} of ${post.media.length}`;
          return (
            <li key={file.id}>
              {file.viewUrl === null ? (
                <span className="mod-field__value">{name}: can&rsquo;t be opened right now.</span>
              ) : file.kind === "video" ? (
                <video className="mod-post-media__file" src={file.viewUrl} controls preload="metadata" aria-label={`${name} on the reported post`} />
              ) : (
                <img className="mod-post-media__file" src={file.viewUrl} alt={`${name} on the reported post`} />
              )}
              <span className="mod-post-media__note">
                {name}, {MEDIA_STATUS[file.status] ?? file.status}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// `undefined` while the single-report read that carries it has not answered yet; null when the content is gone or could
// not be read.
export function ReportedPostFields({ post }: { post: ReportedPost | null | undefined }) {
  if (post === undefined) return <p className="mod-loading">Loading the reported post…</p>;
  if (post === null) return <p className="mod-note">The reported post is no longer available.</p>;
  return (
    <>
      <Field label="Author">
        <Link to={`/users/${post.author.id}`}>{post.author.publicName}</Link>
      </Field>
      <Field label="Posted">{formatDateTime(post.createdAt)}</Field>
      <TextBlock label="Post text" text={post.contentText} />
      <PostMedia post={post} />
    </>
  );
}

export function ReportedCommentFields({ comment }: { comment: ReportedComment | null | undefined }) {
  if (comment === undefined) return <p className="mod-loading">Loading the reported comment…</p>;
  if (comment === null) return <p className="mod-note">The reported comment is no longer available.</p>;
  return (
    <>
      <Field label="Author">
        <Link to={`/users/${comment.author.id}`}>{comment.author.publicName}</Link>
      </Field>
      <Field label="Posted">{formatDateTime(comment.createdAt)}</Field>
      <TextBlock label="Comment text" text={comment.contentText} />
      <TextBlock label={`On a post by ${comment.post.author.publicName}`} text={comment.post.contentText} />
    </>
  );
}
