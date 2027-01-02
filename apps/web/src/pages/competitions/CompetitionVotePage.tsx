// /competitions/:id/vote (R119b, B-100 / B-052). One vote each, movable until voting closes; no counts and
// no standings. The tile and the shared VideoPlayer are the Contest voting page's; the list keeps the
// server's order (oldest entry first), which says nothing about the votes. A removed entry is not returned.
// R121: the file's kind comes from `mediaKinds`; a player's own file that is not public yet comes with a signed
// `viewUrl` and reads "still being checked"; `mediaSensitive` puts the feed's tap-to-view cover on the file.
import { useCallback, useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router";
import {
  CompetitionApiError,
  castCompetitionVote,
  listCompetitionEntries,
  retractCompetitionVote,
  type CompetitionEntryListItem,
} from "../../api/competitions";
import VideoPlayer from "../../components/VideoPlayer/VideoPlayer";
import OpenPicture from "../../components/MediaViewer/OpenPicture";
import ViewerLauncher from "../../components/MediaViewer/ViewerLauncher";
import { isVideoUrl } from "../../lib/media";
import { getStoredAccessToken } from "../../lib/session";
import SensitiveMedia from "../community/SensitiveMedia";
import VoteToggle from "../contest/VoteToggle";
import { COMPETITION_COPY as base, COMPETITION_PLAY_COPY as copy, NOT_ELIGIBLE_COPY } from "./competitionCopy";
import { refusalText } from "./competitionRefusal";
import {
  CompetitionError,
  CompetitionLoggedOut,
  CompetitionMessage,
  CompetitionShell,
  CompetitionSkeletons,
} from "./CompetitionScreen";
import { CompetitionTime } from "./competitionTime";
import { useCompetition } from "./useCompetition";
import "../contest/ContestVotingPage.css";

// Voting needs consent and a verified email, not a complete profile (the API's own guards).
const VOTE_BLOCKS = ["account_restricted", "guardian_consent_pending", "email_not_verified"];

// The file to show: the first video, else the first file. The address is the caller's own signed link while the
// file is not public yet (`viewUrl`), else its public address.
export function pickEntryFile(entry: CompetitionEntryListItem) {
  const urls = entry.post?.mediaUrls ?? [];
  const kinds = entry.mediaKinds ?? entry.media?.map((m) => m.kind) ?? [];
  const kindAt = (i: number) => kinds[i] ?? (urls[i] && isVideoUrl(urls[i]) ? "video" : "image");
  const count = Math.max(urls.length, kinds.length, entry.media?.length ?? 0);
  if (count === 0) return null;
  let index = 0;
  for (let i = 0; i < count; i += 1) {
    if (kindAt(i) === "video") {
      index = i;
      break;
    }
  }
  const viewUrl = entry.media?.[index]?.viewUrl;
  const src = viewUrl ?? urls[index];
  return src ? { kind: kindAt(index) as "image" | "video", src, checking: Boolean(viewUrl) } : null;
}

function EntryMedia({ entry }: { entry: CompetitionEntryListItem }) {
  const [failed, setFailed] = useState(false);
  const file = pickEntryFile(entry);
  if (!file) return null;
  // A file that is not public yet is the player's own and is still being looked at: say so, whether or not
  // the signed link loads.
  const checkingNote = file.checking ? <p className="competition-note">{copy.entryChecking}</p> : null;
  if (failed) return <p className="competition-note">{file.checking ? copy.entryChecking : copy.mediaUnavailable}</p>;
  // A file still being checked does not open in the viewer.
  const openable = !file.checking;
  const label = file.kind === "video" ? copy.videoLabel : copy.imageAlt;
  return (
    <ViewerLauncher item={{ kind: file.kind, src: file.src, label, sensitive: entry.mediaSensitive === true }}>
      {(open, revealed, setRevealed) => {
        const onOpen = openable ? open : undefined;
        if (entry.mediaSensitive) {
          return (
            <>
              <div className="voting-entry__media voting-entry__media--sensitive">
                <SensitiveMedia
                  kind={file.kind}
                  src={file.src}
                  onLoadError={() => setFailed(true)}
                  onOpen={onOpen}
                  revealed={revealed}
                  onRevealedChange={setRevealed}
                />
              </div>
              {checkingNote}
            </>
          );
        }
        if (file.kind === "video") {
          return (
            <>
              <div className="voting-entry__media">
                <VideoPlayer
                  src={file.src}
                  fill
                  videoLabel={copy.videoLabel}
                  onLoadError={() => setFailed(true)}
                  onOpen={onOpen}
                />
              </div>
              {checkingNote}
            </>
          );
        }
        const picture = (
          <img className="voting-entry__media" src={file.src} alt={copy.imageAlt} onError={() => setFailed(true)} />
        );
        return (
          <>
            {onOpen ? (
              <OpenPicture onOpen={onOpen} named fill>
                {picture}
              </OpenPicture>
            ) : (
              picture
            )}
            {checkingNote}
          </>
        );
      }}
    </ViewerLauncher>
  );
}

function Entries({ token, competitionId, onClosed }: { token: string; competitionId: string; onClosed: () => void }) {
  const [load, setLoad] = useState<"loading" | "loaded" | "error">("loading");
  const [entries, setEntries] = useState<CompetitionEntryListItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [vote, setVote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The entry the person tried to vote for while their vote was on another one.
  const [offer, setOffer] = useState<{ entryId: string; votedEntryId: string | null } | null>(null);
  const [error, setError] = useState<{ entryId: string; message: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState(false);

  const first = useCallback(async () => {
    setLoad("loading");
    try {
      const page = await listCompetitionEntries(token, competitionId);
      setEntries(page.items);
      setCursor(page.nextCursor);
      setVote(page.callerVote);
      setLoad("loaded");
      if (!page.votingOpen) onClosed();
    } catch {
      setLoad("error");
    }
  }, [token, competitionId, onClosed]);

  useEffect(() => {
    void first();
  }, [first]);

  async function more() {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    setMoreError(false);
    try {
      const page = await listCompetitionEntries(token, competitionId, cursor);
      setEntries((all) => [...all, ...page.items.filter((i) => !all.some((a) => a.entryId === i.entryId))]);
      setCursor(page.nextCursor);
    } catch {
      setMoreError(true);
    } finally {
      setLoadingMore(false);
    }
  }

  function refused(entryId: string, err: unknown) {
    const code = err instanceof CompetitionApiError ? err.code : undefined;
    if (code === "competition_voting_closed" || code === "competition_voting_not_open") {
      onClosed();
    } else if (code === "competition_entry_not_votable" || code === "competition_entry_not_found") {
      setEntries((all) => all.filter((e) => e.entryId !== entryId));
      setNotice(copy.notVotable);
    } else {
      setError({ entryId, message: refusalText(err, copy.voteError) });
    }
  }

  function clearMessages() {
    setOffer(null);
    setError(null);
    setNotice(null);
  }

  // Optimistic: the tile changes at once and goes back if the server refuses.
  async function toggle(entryId: string) {
    const before = vote;
    const removing = before === entryId;
    setBusy(true);
    clearMessages();
    setVote(removing ? null : entryId);
    try {
      const result = removing
        ? await retractCompetitionVote(token, competitionId, entryId)
        : await castCompetitionVote(token, competitionId, entryId);
      setVote(result.callerVote);
    } catch (err) {
      if (err instanceof CompetitionApiError && err.code === "competition_already_voted") {
        const held = err.votedEntryId ?? before;
        setVote(held);
        setOffer({ entryId, votedEntryId: held });
      } else {
        setVote(before);
        refused(entryId, err);
      }
    } finally {
      setBusy(false);
    }
  }

  // Moving is remove, then vote: the API keeps one vote and refuses a second.
  async function move(from: string, to: string) {
    setBusy(true);
    clearMessages();
    setVote(to);
    let removed = false;
    try {
      await retractCompetitionVote(token, competitionId, from);
      removed = true;
      const result = await castCompetitionVote(token, competitionId, to);
      setVote(result.callerVote);
    } catch (err) {
      setVote(removed ? null : from);
      refused(to, err);
      const code = err instanceof CompetitionApiError ? err.code : undefined;
      if (removed && code !== "competition_voting_closed") setNotice(copy.voteMovedHalf);
    } finally {
      setBusy(false);
    }
  }

  if (load === "loading") return <CompetitionSkeletons label={copy.loading} count={2} />;
  if (load === "error") return <CompetitionError message={copy.loadError} onRetry={() => void first()} />;

  // An entry without a post has nothing to show.
  const shown = entries.filter((e) => e.post);

  return (
    <>
      {notice && (
        <p className="competition-error-line" role="alert">
          {notice}
        </p>
      )}
      {shown.length === 0 && !cursor ? (
        <CompetitionMessage id={competitionId} message={copy.noEntries} />
      ) : (
        <ul className="voting-entries competition-fade">
          {shown.map((entry) => {
            const mine = vote === entry.entryId;
            const post = entry.post!;
            return (
              <li
                key={entry.entryId}
                className={`voting-entry competition-vote${mine ? " competition-vote--mine" : ""}`}
                aria-label={entry.entrant.publicName}
              >
                <EntryMedia entry={entry} />
                <div className="voting-entry__card">
                  {mine && (
                    <span className="competition-chip competition-chip--entered competition-fade">
                      <span aria-hidden="true">✓ </span>
                      {copy.yourVote}
                    </span>
                  )}
                  <Link to={`/users/${entry.entrant.userId}`} className="voting-entry__name">
                    {entry.entrant.publicName}
                  </Link>
                  {post.contentText && <p className="voting-entry__text">{post.contentText}</p>}
                  <VoteToggle
                    voted={mine}
                    busy={busy}
                    onToggle={() => void toggle(entry.entryId)}
                    entrantName={entry.entrant.publicName}
                  />
                  {offer?.entryId === entry.entryId && (
                    <div className="competition-offer competition-fade" role="alert">
                      <p>{copy.alreadyVoted}</p>
                      <div className="competition-play__actions">
                        {offer.votedEntryId && (
                          <button
                            type="button"
                            className="competition-button competition-button--small"
                            onClick={() => void move(offer.votedEntryId as string, entry.entryId)}
                          >
                            {copy.moveVote}
                          </button>
                        )}
                        <button
                          type="button"
                          className="competition-button competition-button--small"
                          onClick={() => setOffer(null)}
                        >
                          {copy.keepVote}
                        </button>
                      </div>
                    </div>
                  )}
                  {error?.entryId === entry.entryId && (
                    <p className="voting-entry__error" role="alert">
                      {error.message}
                    </p>
                  )}
                  {/* The post page carries the report action. */}
                  <Link to={`/posts/${post.id}`} className="competition-link">
                    {copy.viewPost}
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {cursor && (
        <button
          type="button"
          className="competition-button competition-button--quiet"
          disabled={loadingMore}
          onClick={() => void more()}
        >
          {loadingMore ? copy.loading : copy.showMore}
        </button>
      )}
      {moreError && (
        <p className="competition-error-line" role="alert">
          {copy.showMoreError}
        </p>
      )}
    </>
  );
}

export default function CompetitionVotePage() {
  const { id = "" } = useParams();
  const token = getStoredAccessToken();
  const { state, data, retry } = useCompetition(token, id);
  // Set when the server says voting is over while the page is open.
  const [closed, setClosed] = useState(false);
  const onClosed = useCallback(() => setClosed(true), []);

  if (!token) return <CompetitionLoggedOut />;
  if (state !== "loaded" || !data) {
    return (
      <CompetitionShell id={id}>
        {state === "not-found" ? (
          <CompetitionMessage id={id} message={base.notFound} />
        ) : state === "error" ? (
          <CompetitionError message={copy.loadError} onRetry={retry} />
        ) : (
          <CompetitionSkeletons label={copy.loading} count={2} />
        )}
      </CompetitionShell>
    );
  }
  if (data.type !== "commentary") return <Navigate to={`/competitions/${id}`} replace />;

  const open = data.votingOpen && !closed;
  const blocked = data.notEligibleBecause && VOTE_BLOCKS.includes(data.notEligibleBecause);

  let body;
  if (!open) {
    body = <CompetitionMessage id={id} message={data.status === "open" ? copy.votingNotOpen : copy.votingClosed} />;
  } else if (blocked) {
    body = <CompetitionMessage id={id} message={NOT_ELIGIBLE_COPY[data.notEligibleBecause!]} />;
  } else {
    body = <Entries token={token} competitionId={id} onClosed={onClosed} />;
  }

  return (
    <CompetitionShell id={id}>
      <header className="competition-header">
        <p className="competition-eyebrow">{data.name}</p>
        <h1 className="competition-title">{copy.voteTitle}</h1>
        {open && !blocked && (
          <p className="competition-note">
            {copy.voteIntro}
            {data.votingClosesAt && (
              <>
                {" "}
                {base.votingEnds} <CompetitionTime iso={data.votingClosesAt} />.
              </>
            )}
          </p>
        )}
      </header>
      {body}
    </CompetitionShell>
  );
}
