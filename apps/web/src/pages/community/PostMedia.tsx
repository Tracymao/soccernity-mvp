// The pictures and videos of a post, in a feed card (FC10, B-240; Decision Log #419; Figma pass Q frames
// "Author post card" 6849:29675-29813 and "Report on media" 6849:29863-30169).
//
//  - Ids and kinds come from the post payload's `media: [{ id, kind, viewUrl? }]` (B-259), in the order of
//    `mediaUrls`. Nothing is read out of a URL and the kind is never guessed from a file name.
//  - For everyone: an <img> or a <video controls>, never a bare URL.
//  - For the AUTHOR of the post: each file's own status, read from GET /media/uploads/:id. A file still
//    being checked shows a quiet progress bar and one line saying so; an approved one shows nothing extra
//    (CH-H13); a rejected file shows its reason and a Remove button.
//    A file that is not approved is drawn ONLY through the short-lived signed `viewUrl` (from the payload,
//    refreshed by the status read), never through its public address; if no signed link is available the
//    file is not drawn. Removing the file is DELETE /media/uploads/:id, which also takes it out of the post,
//    so the author can then choose another picture. The status polls while a file is still being checked.
//  - For anyone else: a Report control on each file (POST /media/:id/report) with an optional reason (up to
//    500 characters, shown to moderators only) and a clear state for the per-account daily report limit.
//
// The daily-limit sheet follows the Figma pass S frames 6858:30671 (desktop) and 6858:30747 (mobile): the
// server's own message and NO number, then the line "If this is urgent or involves a child, report the post or
// the person instead." and a secondary button "Report the post or person" (Decision Log #436, B-266). The button
// opens the EXISTING general report flow (ReportAction, POST /reports, the post and its author as targets, as
// the post card offers it); POST /reports has no per-account daily cap and stays open to a restricted-pending
// account, so it is the way out for someone at the media-report limit. It makes no request of its own.
//
// The media viewer (Decision Log #1068): a picture opens on a tap, a video from its "Open video" button. Only a
// file that is public opens (never one still being checked or rejected). The viewer offers the same Report
// control as the card, for the same files, and swiping stays inside this post.
//
// Strings that say who can see a file, or who sees a reporter's reason, were once tagged (Decision Log #412 item 5).
// Cleared by the founder's review of 2026-11-22 (R108), no counsel review needed.
import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  MEDIA_REPORT_REASON_MAX_LENGTH,
  POST_MEDIA_CODES,
  PostMediaApiError,
  deleteUpload,
  getUpload,
  reportMedia,
  type PostMediaView,
} from "../../api/postMedia";
import type { FeedPostMedia } from "../../api/feed";
import MediaElement from "./MediaElement";
import SensitiveMedia from "./SensitiveMedia";
import ReportAction from "./ReportAction";
import QuietProgress from "./QuietProgress";
import MediaViewer, { type ViewerItem } from "../../components/MediaViewer/MediaViewer";
import "../../styles/socialControls.css";
import "./MediaUpload.css";

const POLL_MS = 5000;
// How many times a file's signed link is re-fetched after the browser fails to load it (it lasts 5 minutes).
const MAX_LINK_REFRESHES = 2;

// One file: the bare element, or, when the author marked their media sensitive (B-061), the blurred wrapper.
function Media({
  kind,
  src,
  playVideo,
  sensitive,
  onLoadError,
  onOpen,
  revealed,
  onRevealedChange,
}: {
  kind: FeedPostMedia["kind"];
  src: string;
  playVideo?: boolean;
  sensitive?: boolean;
  onLoadError?: () => void;
  onOpen?: () => void;
  revealed: boolean;
  onRevealedChange: (revealed: boolean) => void;
}) {
  if (sensitive) {
    // Keyed by address so a refreshed signed link starts a fresh load state.
    return (
      <SensitiveMedia
        key={src}
        kind={kind}
        src={src}
        playVideo={playVideo}
        onLoadError={onLoadError}
        onOpen={onOpen}
        revealed={revealed}
        onRevealedChange={onRevealedChange}
      />
    );
  }
  // Only a plain feed card (not a post opened on its own page) autoplays in view; sensitive media never does.
  return (
    <MediaElement kind={kind} src={src} playVideo={playVideo} inFeed={!playVideo} onLoadError={onLoadError} onOpen={onOpen} />
  );
}

type ReportStage = "closed" | "confirm" | "done" | "limit" | "urgent";

function MediaReport({
  accessToken,
  item,
  postId,
  authorId,
  reported,
  onReported,
}: {
  accessToken: string;
  item: FeedPostMedia;
  postId: string;
  authorId: string;
  /** Already reported in this view, here or in the media viewer. */
  reported: boolean;
  onReported: () => void;
}) {
  const [stage, setStage] = useState<ReportStage>("closed");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [limitMessage, setLimitMessage] = useState<string | null>(null);
  const noun = item.kind === "video" ? "video" : "picture";
  const urgentButton = useRef<HTMLButtonElement>(null);
  const reasonId = useId();

  // "Report the post or person" is the first action of the limit sheet, so it takes focus when the sheet appears.
  useEffect(() => {
    if (stage === "limit") urgentButton.current?.focus();
  }, [stage]);

  async function submit() {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await reportMedia(accessToken, item.id, reason);
      setStage("done");
      onReported();
    } catch (err) {
      if (err instanceof PostMediaApiError && err.code === POST_MEDIA_CODES.reportDailyLimit) {
        setLimitMessage(err.message);
        setStage("limit");
      } else if (err instanceof PostMediaApiError && err.status === 404) {
        setError("That file isn’t available to report any more.");
      } else {
        setError(err instanceof PostMediaApiError ? err.message : "Couldn’t send that report.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (stage === "done" || reported) return <span className="media-report__done">Reported. Thanks, our team will review it.</span>;
  if (stage === "limit") {
    return (
      <div className="media-report">
        <div className="media-report__panel" role="status" aria-label="Report limit reached">
          <p className="media-report__limit-title">You’ve reached today’s report limit</p>
          {limitMessage && <p>{limitMessage}</p>}
          <p>If this is urgent or involves a child, report the post or the person instead.</p>
          <div className="media-report__buttons">
            <button type="button" className="media-item__action" onClick={() => setStage("closed")}>
              Close
            </button>
            <button ref={urgentButton} type="button" className="media-item__action" onClick={() => setStage("urgent")}>
              Report the post or person
            </button>
          </div>
        </div>
      </div>
    );
  }
  if (stage === "urgent") {
    return (
      <div className="media-report">
        <ReportAction
          accessToken={accessToken}
          startOpen
          onCancel={() => setStage("limit")}
          targets={[
            { label: "Report post", targetType: "post", targetId: postId },
            { label: "Report user", targetType: "user", targetId: authorId },
          ]}
        />
      </div>
    );
  }
  if (stage === "closed") {
    return (
      <div className="media-report">
        <button type="button" className="media-report__trigger" onClick={() => setStage("confirm")}>
          Report this {noun}
        </button>
      </div>
    );
  }
  return (
    <div className="media-report">
      <div className="media-report__panel" role="group" aria-label={`Report this ${noun}`}>
        <p>Report this {noun}? Our team will review it.</p>
        <label htmlFor={reasonId} className="media-report__label">
          Why are you reporting it? (optional)
        </label>
        <textarea
          id={reasonId}
          className="media-report__reason"
          value={reason}
          maxLength={MEDIA_REPORT_REASON_MAX_LENGTH}
          rows={3}
          onChange={(event) => setReason(event.target.value)}
          disabled={submitting}
        />
        <p className="media-report__hint">
          Only our moderators see your reason, not the person who posted this.
        </p>
        <p className="media-report__counter" aria-live="polite">
          {reason.length} / {MEDIA_REPORT_REASON_MAX_LENGTH}
        </p>
        {error && (
          <p role="alert" className="media-item__error">
            {error}
          </p>
        )}
        <div className="media-report__buttons">
          <button type="button" className="media-item__action media-item__action--primary" onClick={submit} disabled={submitting}>
            {submitting ? "Sending…" : "Submit report"}
          </button>
          <button type="button" className="media-item__action media-report__cancel" onClick={() => setStage("closed")} disabled={submitting}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

function OwnMedia({
  accessToken,
  item,
  publicUrl,
  sensitive,
  onRemoved,
  onSource,
  onOpen,
  revealed,
  onRevealedChange,
}: {
  accessToken: string;
  item: FeedPostMedia;
  publicUrl: string | null;
  sensitive: boolean;
  onRemoved: (id: string) => void;
  /** The address the media viewer may open this file with, or null while it may not open. */
  onSource: (id: string, src: string | null) => void;
  onOpen: () => void;
  revealed: boolean;
  onRevealedChange: (revealed: boolean) => void;
}) {
  const id = item.id;
  const [view, setView] = useState<PostMediaView | null>(null);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);
  const refreshes = useRef(0);

  const load = useCallback(async () => {
    try {
      const next = await getUpload(accessToken, id);
      if (alive.current) setView(next);
    } catch {
      /* a failed status read just leaves the file shown without a status */
    }
  }, [accessToken, id]);

  useEffect(() => {
    alive.current = true;
    void load();
    return () => {
      alive.current = false;
    };
  }, [load]);

  const pending = view?.status === "pending";
  useEffect(() => {
    if (!pending) return undefined;
    const timer = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(timer);
  }, [pending, load]);

  // The signed link lasts 5 minutes. If the browser cannot load the file (the link ran out), ask for a fresh
  // one, a couple of times at most.
  function refreshLink() {
    if (refreshes.current >= MAX_LINK_REFRESHES) return;
    refreshes.current += 1;
    void load();
  }

  async function remove() {
    if (removing) return;
    setRemoving(true);
    setError(null);
    try {
      await deleteUpload(accessToken, id);
      onRemoved(id);
    } catch (err) {
      setError(err instanceof PostMediaApiError ? err.message : "Couldn’t remove that file.");
      setRemoving(false);
    }
  }

  const noun = item.kind === "video" ? "video" : "picture";
  const status = view?.status ?? null;
  const pendingNow = status === "pending";
  const rejected = status === "rejected";

  // Which address to draw. An approved file is public: its public address. Anything not approved is drawn
  // ONLY through a signed link (the status read's, else the payload's). Before the status read arrives, the
  // payload decides: a file with a signed link is not public yet; a file without one is.
  const signed = view?.viewUrl ?? item.viewUrl ?? null;
  const notPublicYet = status ? status !== "approved" : Boolean(item.viewUrl);
  const src = notPublicYet ? signed : (view?.url ?? publicUrl);
  // A file still being checked, or rejected, does not open in the viewer.
  const openSrc = notPublicYet ? null : src;
  useEffect(() => {
    onSource(id, openSrc);
  }, [id, openSrc, onSource]);

  return (
    <div className="post__media-item" data-media-status={status ?? "unknown"} data-media-key={id}>
      {src && (
        <Media
          kind={item.kind}
          src={src}
          sensitive={sensitive}
          onLoadError={notPublicYet ? refreshLink : undefined}
          onOpen={openSrc ? onOpen : undefined}
          revealed={revealed}
          onRevealedChange={onRevealedChange}
        />
      )}
      {pendingNow && (
        <>
          <QuietProgress label={`Checking ${noun}`} />
          <p className="media-item__hint">
            This {noun} is still being checked. It will show on your post once it is approved.
          </p>
        </>
      )}
      {rejected && (
        <div className="post-media-author__row post-media-author__row--bad">
          <div className="media-item__body">
            <p className="media-item__name">
              <span className="media-chip media-chip--bad">{noun === "video" ? "Video not approved" : "Picture not approved"}</span>
            </p>
            <p className="media-item__title" role="alert">
              This {noun} wasn’t approved
            </p>
            {view?.rejectionReason && <p className="media-item__reason">{view.rejectionReason}</p>}
            <p className="media-item__hint">
              {noun === "video"
                ? "Your post stays hidden from other people until every video has been approved. Remove this video or choose another."
                : "Your post stays hidden from other people until every picture has been approved. Remove this picture or choose another."}
            </p>
            {error && (
              <p className="media-item__error" role="alert">
                {error}
              </p>
            )}
          </div>
          <button type="button" className="media-item__action" onClick={remove} disabled={removing}>
            {removing ? "Removing…" : `Remove ${noun}`}
          </button>
        </div>
      )}
    </div>
  );
}

interface Props {
  /** The post's `media` (ids, kinds, the author's signed links). */
  media: FeedPostMedia[];
  /** The post's `mediaUrls`: the public address of each file, in the same order as `media`. */
  urls: string[];
  accessToken: string;
  /** The post the files belong to and its author: the targets of the general report offered at the daily limit. */
  postId: string;
  authorId: string;
  isOwn: boolean;
  /** The post's `mediaSensitive` (the author's setting at read time): the files are blurred behind "Tap to view". */
  sensitive?: boolean;
  /** The standalone entry page shows the video player straight away. */
  playVideo?: boolean;
}

export default function PostMedia({ media, urls, accessToken, postId, authorId, isOwn, sensitive = false, playVideo }: Props) {
  const [removed, setRemoved] = useState<string[]>([]);
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(new Set());
  const [reported, setReported] = useState<ReadonlySet<string>>(new Set());
  const [ownSources, setOwnSources] = useState<Record<string, string | null>>({});
  const [opened, setOpened] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);

  const setReveal = useCallback((id: string, next: boolean) => {
    setRevealed((all) => {
      const copy = new Set(all);
      if (next) copy.add(id);
      else copy.delete(id);
      return copy;
    });
  }, []);
  const addReported = useCallback((id: string) => setReported((all) => new Set(all).add(id)), []);
  const setOwnSource = useCallback(
    (id: string, src: string | null) => setOwnSources((all) => (all[id] === src ? all : { ...all, [id]: src })),
    [],
  );
  const playerOf = (id: string) =>
    Array.from(root.current?.querySelectorAll<HTMLElement>("[data-media-key]") ?? [])
      .find((element) => element.dataset.mediaKey === id)
      ?.querySelector("video") ?? null;

  const shown = media
    .map((item, index) => ({ item, publicUrl: urls[index] ?? null }))
    .filter((m) => !removed.includes(m.item.id));
  if (shown.length === 0) return null;

  const report = (item: FeedPostMedia) => (
    <MediaReport
      accessToken={accessToken}
      item={item}
      postId={postId}
      authorId={authorId}
      reported={reported.has(item.id)}
      onReported={() => addReported(item.id)}
    />
  );
  // What the viewer can swipe between: this post's public files, in order.
  const viewable: ViewerItem[] = [];
  for (const { item, publicUrl } of shown) {
    const src = isOwn ? ownSources[item.id] : publicUrl;
    if (!src) continue;
    viewable.push({
      key: item.id,
      kind: item.kind,
      src,
      label: item.kind === "video" ? "Video attached to this post" : "Picture attached to this post",
      sensitive,
      player: () => playerOf(item.id),
      report: isOwn ? undefined : report(item),
    });
  }

  return (
    <div ref={root} className="post__media post-media-author">
      {shown.map(({ item, publicUrl }) =>
        isOwn ? (
          <OwnMedia
            key={item.id}
            accessToken={accessToken}
            item={item}
            publicUrl={publicUrl}
            sensitive={sensitive}
            onRemoved={(id) => setRemoved((r) => [...r, id])}
            onSource={setOwnSource}
            onOpen={() => setOpened(item.id)}
            revealed={revealed.has(item.id)}
            onRevealedChange={(next) => setReveal(item.id, next)}
          />
        ) : (
          <div key={item.id} className="post__media-item" data-media-key={item.id}>
            {publicUrl && (
              <Media
                kind={item.kind}
                src={publicUrl}
                playVideo={playVideo}
                sensitive={sensitive}
                onOpen={() => setOpened(item.id)}
                revealed={revealed.has(item.id)}
                onRevealedChange={(next) => setReveal(item.id, next)}
              />
            )}
            {report(item)}
          </div>
        ),
      )}
      {opened !== null && (
        <MediaViewer
          items={viewable}
          startKey={opened}
          revealed={revealed}
          onRevealChange={setReveal}
          owner={() => root.current}
          onClose={() => setOpened(null)}
        />
      )}
    </div>
  );
}
