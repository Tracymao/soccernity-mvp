// /competitions/:id/enter (R119b, B-100 / B-052). Commentary: pick one of your own posts, confirm, done.
// A Prediction competition goes to its predict screen. "Write a new post" is the normal Community composer
// with ?forCompetition=<id>, which comes back here with ?post=<new id>.
//
// There is no "my posts" endpoint: the picker pages GET /posts/feed (own posts and followed accounts) and
// keeps the caller's own. See docs/r119b-report.md.
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router";
import { createCompetitionEntry, type CompetitionDetail } from "../../api/competitions";
import { getFeed, type FeedPost } from "../../api/feed";
import { getUpload } from "../../api/postMedia";
import { decodeAccessToken, getStoredAccessToken } from "../../lib/session";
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

/** Feed pages read in one go while looking for the caller's own posts. */
const PAGES_PER_LOAD = 3;

type Block = "checking" | "rejected" | "contest" | null;

interface PickablePost {
  post: FeedPost;
  block: Block;
}

const BLOCK_LABEL = { checking: copy.checking, rejected: copy.notApproved, contest: copy.contestEntry } as const;

// Only a file that is not public yet carries `viewUrl`; its status says why.
async function blockFor(token: string, post: FeedPost): Promise<Block> {
  if (post.contest) return "contest";
  const waiting = (post.media ?? []).filter((m) => m.viewUrl);
  if (waiting.length === 0) return null;
  const statuses = await Promise.all(
    waiting.map((m) =>
      getUpload(token, m.id)
        .then((view) => view.status)
        .catch(() => "pending" as const),
    ),
  );
  if (statuses.includes("rejected")) return "rejected";
  return statuses.includes("pending") ? "checking" : null;
}

function PostPreview({ post }: { post: FeedPost }) {
  const media = post.media?.[0];
  const src = media ? (media.viewUrl ?? post.mediaUrls[0]) : undefined;
  return (
    <>
      {media && src && (
        <span className="competition-pick__thumb">
          {media.kind === "video" ? (
            // A still first frame, not a player: choosing the tile is the only action here.
            <video src={`${src}#t=0.1`} preload="metadata" muted playsInline aria-label={copy.videoLabel} />
          ) : (
            <img src={src} alt={copy.imageAlt} />
          )}
        </span>
      )}
      <span className="competition-pick__text">{post.contentText}</span>
    </>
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
  const userId = decodeAccessToken(token)?.sub;
  const [searchParams] = useSearchParams();
  const preselect = searchParams.get("post");
  const [posts, setPosts] = useState<PickablePost[]>([]);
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
  // The posts already entered here, as one stable string so a refresh does not reload the list.
  const enteredIds = competition.myEntries.map((e) => e.postId).join(",");

  const readOwn = useCallback(
    async (from?: string) => {
      const entered = new Set(enteredIds.split(","));
      const own: FeedPost[] = [];
      let next: string | undefined = from;
      for (let page = 0; page < PAGES_PER_LOAD; page += 1) {
        const result = await getFeed(token, next);
        own.push(...result.items.filter((p) => p.authorId === userId && !entered.has(p.id)));
        next = result.nextCursor ?? undefined;
        if (!next || own.length > 0) break;
      }
      const items = await Promise.all(own.map(async (post) => ({ post, block: await blockFor(token, post) })));
      return { items, cursor: next ?? null };
    },
    [token, userId, enteredIds],
  );

  const first = useCallback(async () => {
    setLoad("loading");
    try {
      const page = await readOwn();
      if (!alive.current) return;
      setPosts(page.items);
      setCursor(page.cursor);
      setLoad("loaded");
      if (page.items.some((p) => p.post.id === preselect && !p.block)) setSelected(preselect);
    } catch {
      if (alive.current) setLoad("error");
    }
  }, [readOwn, preselect]);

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
      const page = await readOwn(cursor);
      setPosts((all) => [...all, ...page.items]);
      setCursor(page.cursor);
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

  const chosen = posts.find((p) => p.post.id === selected && !p.block);

  if (load === "loading") return <CompetitionSkeletons label={copy.loadingPosts} />;
  if (load === "error") return <CompetitionError message={copy.postsError} onRetry={() => void first()} />;

  if (confirming && chosen) {
    return (
      <section className="competition-section competition-fade" aria-labelledby="competition-confirm">
        <h2 className="competition-section__title" id="competition-confirm">
          {copy.confirmTitle}
        </h2>
        <div className="competition-pick competition-pick--static">
          <PostPreview post={chosen.post} />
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
            onClick={() => void submit(chosen.post.id)}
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
          {posts.map(({ post, block }) => (
            <label
              key={post.id}
              className={`competition-pick${block ? " competition-pick--off" : ""}${
                selected === post.id ? " competition-pick--on" : ""
              }`}
            >
              <input
                type="radio"
                name="competition-post"
                value={post.id}
                checked={selected === post.id}
                disabled={block !== null}
                onChange={() => setSelected(post.id)}
              />
              <PostPreview post={post} />
              {block && <span className="competition-chip competition-chip--neutral">{BLOCK_LABEL[block]}</span>}
            </label>
          ))}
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
