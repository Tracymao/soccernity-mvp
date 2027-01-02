// /competitions/:id/enter (R119b, R121; B-100 / B-052). Commentary: pick one of your own posts, confirm, done.
// A Prediction competition goes to its predict screen. "Write a new post" is the normal Community composer
// with ?forCompetition=<id>, which comes back here with ?post=<new id>.
//
// The picker reads GET /competitions/my-posts (R120): the caller's own posts, newest first, each with the API's
// check state (ready, checking, rejected) and whether it is already in a competition. The confirm step's own
// refusal stays as the fallback for a race.
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router";
import {
  createCompetitionEntry,
  listCompetitionOwnPosts,
  type CompetitionDetail,
  type CompetitionOwnPost,
} from "../../api/competitions";
import { getStoredAccessToken } from "../../lib/session";
import OpenPicture from "../../components/MediaViewer/OpenPicture";
import ViewerLauncher from "../../components/MediaViewer/ViewerLauncher";
import SensitiveMedia from "../community/SensitiveMedia";
import {
  COMPETITION_COPY as base,
  COMPETITION_PLAY_COPY as copy,
  NOT_ELIGIBLE_COPY,
  entriesLeftText,
} from "./competitionCopy";
import { refusalText } from "./competitionRefusal";
import {
  CompetitionError,
  CompetitionLoggedOut,
  CompetitionMessage,
  CompetitionShell,
  CompetitionSkeletons,
} from "./CompetitionScreen";
import { useCompetition } from "./useCompetition";

type Block = "checking" | "rejected" | "entered" | null;

const BLOCK_LABEL = { checking: copy.checking, rejected: copy.notApproved, entered: copy.inCompetition } as const;

// The API's state decides; nothing is read per file any more.
function blockFor(post: CompetitionOwnPost): Block {
  if (post.inCompetition) return "entered";
  if (post.mediaState === "rejected") return "rejected";
  return post.mediaState === "checking" ? "checking" : null;
}

// The address of the first file: the caller's own signed link for a file that is not public yet, else its
// public address.
function firstFile(post: CompetitionOwnPost) {
  const media = post.media[0];
  if (!media) return null;
  return { kind: post.mediaKinds[0] ?? media.kind, src: media.viewUrl ?? post.mediaUrls[0] };
}

// The file beside a post's text. A sensitive post (the author's setting) never gets a thumbnail: the list leaves
// the file out and the confirm step shows it only behind the feed's tap-to-view cover. A ready file opens in the
// media viewer; one still being checked or rejected does not.
function PostFile({ post, textId, confirm = false }: { post: CompetitionOwnPost; textId: string; confirm?: boolean }) {
  const file = firstFile(post);
  if (!file?.src) return null;
  const { kind, src } = file;
  const ready = post.mediaState === "ready";
  const label = kind === "video" ? copy.videoLabel : copy.imageAlt;

  if (post.mediaSensitive) {
    if (!confirm) return null;
    return (
      <ViewerLauncher item={{ kind, src, label, sensitive: true }}>
        {(open, revealed, setRevealed) => (
          <span className="competition-pick__sensitive">
            <SensitiveMedia
              kind={kind}
              src={src}
              onOpen={ready ? open : undefined}
              revealed={revealed}
              onRevealedChange={setRevealed}
            />
          </span>
        )}
      </ViewerLauncher>
    );
  }

  const thumb = (
    <span className="competition-pick__thumb">
      {kind === "video" ? (
        // A still first frame, not a player: it plays in the viewer.
        <video src={`${src}#t=0.1`} preload="metadata" muted playsInline aria-label={copy.videoLabel} />
      ) : (
        <img src={src} alt={copy.imageAlt} />
      )}
    </span>
  );
  if (!ready) return thumb;
  return (
    <ViewerLauncher item={{ kind, src, label }}>
      {(open) => (
        <span className="competition-pick__open">
          <OpenPicture onOpen={open} named label={kind === "video" ? "Open video" : undefined} describedBy={textId}>
            {thumb}
          </OpenPicture>
        </span>
      )}
    </ViewerLauncher>
  );
}

interface YoureInProps {
  competitionId: string;
  postId: string | null;
  onAnother?: () => void;
}

function YoureIn({ competitionId, postId, onAnother }: YoureInProps) {
  return (
    <div className="competition-done competition-stagger" role="status">
      <span className="competition-done__tick" aria-hidden="true">
        ✓
      </span>
      <h2 className="competition-section__title">{copy.youreIn}</h2>
      <p className="competition-body">{copy.youreInBody}</p>
      {postId && (
        <Link to={`/posts/${postId}`} className="competition-button competition-button--primary">
          {copy.viewEntry}
        </Link>
      )}
      {onAnother && (
        <button type="button" className="competition-button" onClick={onAnother}>
          {copy.enterAnother}
        </button>
      )}
      <Link to={`/competitions/${competitionId}`} className="competition-link">
        {copy.backToCompetition}
      </Link>
    </div>
  );
}

interface PickerProps {
  token: string;
  competition: CompetitionDetail;
  onEntered: (postId: string) => void;
}

function Picker({ token, competition, onEntered }: PickerProps) {
  const [searchParams] = useSearchParams();
  const preselect = searchParams.get("post");
  const [posts, setPosts] = useState<CompetitionOwnPost[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [load, setLoad] = useState<"loading" | "loaded" | "error">("loading");
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);
  const left = Math.max(0, competition.maxEntriesPerUser - competition.myEntries.length);

  const first = useCallback(async () => {
    setLoad("loading");
    try {
      const page = await listCompetitionOwnPosts(token);
      if (!alive.current) return;
      setPosts(page.items);
      setCursor(page.nextCursor);
      setLoad("loaded");
      if (page.items.some((p) => p.postId === preselect && !blockFor(p))) setSelected(preselect);
    } catch {
      if (alive.current) setLoad("error");
    }
  }, [token, preselect]);

  useEffect(() => {
    alive.current = true;
    void first();
    return () => {
      alive.current = false;
    };
  }, [first]);

  async function more() {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    setMoreError(false);
    try {
      const page = await listCompetitionOwnPosts(token, cursor);
      setPosts((all) => [...all, ...page.items.filter((i) => !all.some((a) => a.postId === i.postId))]);
      setCursor(page.nextCursor);
    } catch {
      setMoreError(true);
    } finally {
      setLoadingMore(false);
    }
  }

  async function submit(postId: string) {
    setSubmitting(true);
    setError(null);
    try {
      await createCompetitionEntry(token, competition.id, postId);
      onEntered(postId);
    } catch (err) {
      setError(refusalText(err));
      setSubmitting(false);
    }
  }

  const chosen = posts.find((p) => p.postId === selected && !blockFor(p));

  if (load === "loading") return <CompetitionSkeletons label={copy.loadingPosts} />;
  if (load === "error") return <CompetitionError message={copy.postsError} onRetry={() => void first()} />;

  if (confirming && chosen) {
    return (
      <section className="competition-section competition-fade" aria-labelledby="competition-confirm">
        <h2 className="competition-section__title" id="competition-confirm">
          {copy.confirmTitle}
        </h2>
        <div className="competition-pick competition-pick--static">
          <PostFile post={chosen} textId="competition-confirm-text" confirm />
          <span className="competition-pick__text" id="competition-confirm-text">
            {chosen.contentText}
          </span>
        </div>
        <p className="competition-note">{entriesLeftText(left)}</p>
        {error && (
          <p className="competition-error-line" role="alert">
            {error}
          </p>
        )}
        <div className="competition-play__actions">
          <button
            type="button"
            className="competition-button competition-button--primary"
            disabled={submitting}
            onClick={() => void submit(chosen.postId)}
          >
            {submitting ? copy.entering : copy.confirmAction}
          </button>
          <button
            type="button"
            className="competition-button"
            disabled={submitting}
            onClick={() => {
              setConfirming(false);
              setError(null);
            }}
          >
            {copy.chooseAnother}
          </button>
        </div>
      </section>
    );
  }

  return (
    <>
      {posts.length === 0 ? (
        <p className="competition-status" role="status">
          {copy.noPosts}
        </p>
      ) : (
        <fieldset className="competition-picks competition-fade">
          <legend className="competition-section__title">{copy.chooseLegend}</legend>
          {posts.map((post) => {
            const block = blockFor(post);
            const id = `competition-post-${post.postId}`;
            const textId = `${id}-text`;
            return (
              // The label stretches over the whole tile, so a tap anywhere but the file chooses the post.
              <div
                key={post.postId}
                className={`competition-pick${block ? " competition-pick--off" : ""}${
                  selected === post.postId ? " competition-pick--on" : ""
                }`}
              >
                <input
                  type="radio"
                  id={id}
                  name="competition-post"
                  value={post.postId}
                  checked={selected === post.postId}
                  disabled={block !== null}
                  onChange={() => setSelected(post.postId)}
                />
                <PostFile post={post} textId={textId} />
                <label className="competition-pick__label" htmlFor={id}>
                  <span className="competition-pick__text" id={textId}>
                    {post.contentText}
                  </span>
                  {block && <span className="competition-chip competition-chip--neutral">{BLOCK_LABEL[block]}</span>}
                </label>
              </div>
            );
          })}
        </fieldset>
      )}
      {cursor && (
        <button
          type="button"
          className="competition-button competition-button--quiet"
          disabled={loadingMore}
          onClick={() => void more()}
        >
          {loadingMore ? copy.loading : copy.olderPosts}
        </button>
      )}
      {moreError && (
        <p className="competition-error-line" role="alert">
          {copy.postsErrorMore}
        </p>
      )}
      <div className="competition-play__actions">
        <button
          type="button"
          className="competition-button competition-button--primary"
          disabled={!chosen}
          onClick={() => setConfirming(true)}
        >
          {copy.continueAction}
        </button>
        <Link to={`/community?forCompetition=${encodeURIComponent(competition.id)}`} className="competition-button">
          {copy.writeNew}
        </Link>
      </div>
    </>
  );
}

export default function CompetitionEnterPage() {
  const { id = "" } = useParams();
  const token = getStoredAccessToken();
  const { state, data, retry, refresh } = useCompetition(token, id);
  const [enteredPostId, setEnteredPostId] = useState<string | null>(null);

  if (!token) return <CompetitionLoggedOut />;
  if (state !== "loaded" || !data) {
    return (
      <CompetitionShell id={id}>
        {state === "not-found" ? (
          <CompetitionMessage id={id} message={base.notFound} />
        ) : state === "error" ? (
          <CompetitionError message={copy.loadError} onRetry={retry} />
        ) : (
          <CompetitionSkeletons label={copy.loading} />
        )}
      </CompetitionShell>
    );
  }
  if (data.type === "prediction") return <Navigate to={`/competitions/${id}/predict`} replace />;

  let body;
  if (enteredPostId) {
    body = (
      <YoureIn
        competitionId={id}
        postId={enteredPostId}
        onAnother={data.canEnter ? () => setEnteredPostId(null) : undefined}
      />
    );
  } else if (data.notEligibleBecause) {
    body = <CompetitionMessage id={id} message={NOT_ELIGIBLE_COPY[data.notEligibleBecause]} />;
  } else if (data.canEnter) {
    body = (
      <Picker
        token={token}
        competition={data}
        onEntered={(postId) => {
          setEnteredPostId(postId);
          void refresh().catch(() => undefined);
        }}
      />
    );
  } else if (data.cannotEnterReason === "limit_reached") {
    const latest = [...data.myEntries].reverse().find((e) => !e.removed);
    body = latest ? (
      <>
        <YoureIn competitionId={id} postId={latest.postId} />
        <p className="competition-note">{base.reasonLimit}</p>
      </>
    ) : (
      <CompetitionMessage id={id} message={base.reasonLimit} />
    );
  } else {
    body = (
      <CompetitionMessage
        id={id}
        message={data.cannotEnterReason === "not_open_yet" ? base.reasonNotOpenYet : base.reasonClosed}
      />
    );
  }

  return (
    <CompetitionShell id={id}>
      <header className="competition-header">
        <p className="competition-eyebrow">{copy.enterTitle}</p>
        <h1 className="competition-title">{data.name}</h1>
        <p className="competition-brief">{data.entryBrief}</p>
      </header>
      {body}
    </CompetitionShell>
  );
}
