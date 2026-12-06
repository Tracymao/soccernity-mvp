// "Post options" for a post the viewer authored: manage comment settings and
// delete. The own-post "Post options" menu, the comment settings and the
// delete confirmation are drawn as G2-1 to G2-9 (G2-1 7119:69271 trigger;
// G2-2 7119:69321 menu; G2-3 7119:69378 settings; G2-4 7119:69439 settings
// error; G2-5 7119:69503 confirm delete; G2-6 7119:69560 deleting; G2-7
// 7119:69617 delete error; G2-8 7119:69677 mobile menu; G2-9 7119:69734
// mobile confirm delete). It is built with the same inline disclosure
// pattern ReportAction uses, and the same inline two-step confirm
// apps/admin's Users screen uses for an irreversible action.
//
// Delete is a real hard delete: it removes the post AND every comment, like
// and save on it, other people's included -- the confirm copy says so.
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  deletePost,
  FeedApiError,
  updateCommentSettings,
  type CommentPermission,
} from "../../api/feed";
import FeatureOnHomeSetting from "../../components/talents/FeatureOnHomeSetting";
import "../../styles/socialControls.css";
import "./ReportAction.css";

interface OwnPostMenuProps {
  accessToken: string;
  postId: string;
  commentPermission: CommentPermission;
  onCommentPermissionChange: (next: CommentPermission) => void;
  onDeleted: () => void;
  /** Only a post with a video can be featured on the homepage. */
  hasVideo?: boolean;
}

type Stage = "closed" | "menu" | "settings" | "feature" | "confirm-delete";

export default function OwnPostMenu({
  accessToken,
  postId,
  commentPermission,
  onCommentPermissionChange,
  onDeleted,
  hasVideo = false,
}: OwnPostMenuProps) {
  const [stage, setStage] = useState<Stage>("closed");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const commentsOn = commentPermission !== "off";

  // Keyboard: opening the menu moves focus into it (the trigger it replaces had it), Escape closes any step, and
  // closing puts focus back on the "Post options" trigger. The delete confirmation takes focus on the dialog
  // itself, not on its destructive button.
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (stage === "closed") {
      if (wasOpen.current) triggerRef.current?.focus();
      wasOpen.current = false;
      return;
    }
    wasOpen.current = true;
    const root = popoverRef.current;
    if (!root) return;
    if (stage === "confirm-delete") root.focus();
    else root.querySelector<HTMLElement>("button, input, select")?.focus();
  }, [stage]);

  function onPopoverKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "Escape" || busy) return;
    e.preventDefault();
    setStage("closed");
  }

  async function save(next: CommentPermission) {
    if (busy || next === commentPermission) return;
    setBusy(true);
    setError(null);
    try {
      const result = await updateCommentSettings(accessToken, postId, next);
      onCommentPermissionChange(result.commentPermission);
    } catch (err) {
      setError(err instanceof FeedApiError ? err.message : "Couldn't update comment settings.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await deletePost(accessToken, postId);
      onDeleted();
    } catch (err) {
      setError(err instanceof FeedApiError ? err.message : "Couldn't delete that post.");
      setBusy(false);
    }
  }

  if (stage === "closed") {
    return (
      <button
        type="button"
        className="report-action__trigger"
        onClick={() => setStage("menu")}
        aria-haspopup="menu"
        ref={triggerRef}
      >
        Post options
      </button>
    );
  }

  if (stage === "menu") {
    return (
      <div className="report-action report-action__menu" role="menu" ref={popoverRef} onKeyDown={onPopoverKeyDown}>
        <button type="button" role="menuitem" className="report-action__menu-item" onClick={() => setStage("settings")}>
          Manage comment settings
        </button>
        {hasVideo && (
          <button type="button" role="menuitem" className="report-action__menu-item" onClick={() => setStage("feature")}>
            Feature on Home
          </button>
        )}
        <button
          type="button"
          role="menuitem"
          className="report-action__menu-item"
          onClick={() => setStage("confirm-delete")}
        >
          Delete post
        </button>
        <button type="button" className="report-action__menu-item report-action__menu-item--cancel" onClick={() => setStage("closed")}>
          Close
        </button>
      </div>
    );
  }

  if (stage === "feature") {
    return (
      <div className="report-action" ref={popoverRef} onKeyDown={onPopoverKeyDown}>
        <FeatureOnHomeSetting accessToken={accessToken} postId={postId} />
        <div className="report-action__buttons">
          <button type="button" className="report-action__cancel" onClick={() => setStage("closed")}>
            Done
          </button>
        </div>
      </div>
    );
  }

  if (stage === "settings") {
    return (
      <div className="report-action" ref={popoverRef} onKeyDown={onPopoverKeyDown}>
        <p className="report-action__target">Comment settings</p>
        <label>
          <input
            type="checkbox"
            checked={commentsOn}
            disabled={busy}
            onChange={(e) => save(e.target.checked ? "everyone" : "off")}
          />{" "}
          Allow comments
        </label>
        <label>
          Who can comment{" "}
          <select
            aria-label="Who can comment"
            value={commentsOn ? commentPermission : "everyone"}
            disabled={busy || !commentsOn}
            onChange={(e) => save(e.target.value as CommentPermission)}
          >
            <option value="everyone">Everyone</option>
            <option value="followers">People who follow me</option>
          </select>
        </label>
        <p className="report-action__target">
          Changes apply to new comments only. Existing comments stay put; hide individual ones from the comments list.
        </p>
        {error && (
          <p className="report-action__error" role="alert">
            {error}
          </p>
        )}
        <div className="report-action__buttons">
          <button type="button" className="report-action__cancel" onClick={() => setStage("closed")}>
            Done
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="report-action"
      role="alertdialog"
      aria-label="Confirm delete post"
      tabIndex={-1}
      ref={popoverRef}
      onKeyDown={onPopoverKeyDown}
    >
      <p className="report-action__target">
        Delete this post? This permanently removes it and every comment, like and save on it, including other
        people&rsquo;s. This can&rsquo;t be undone.
      </p>
      {error && (
        <p className="report-action__error" role="alert">
          {error}
        </p>
      )}
      <div className="report-action__buttons">
        <button type="button" className="report-action__submit" onClick={confirmDelete} disabled={busy}>
          {busy ? "Deleting…" : "Delete post"}
        </button>
        <button type="button" className="report-action__cancel" onClick={() => setStage("menu")} disabled={busy}>
          Cancel
        </button>
      </div>
    </div>
  );
}
